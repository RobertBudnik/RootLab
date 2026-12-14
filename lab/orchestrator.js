'use strict';
// Orkiestrator laboratorium: Lima (vz) + dwie VM. Bez zależności, działa w Electronie i z CLI.
const { spawn } = require('child_process');
const crypto = require('crypto');
const { EventEmitter } = require('events');
const fs = require('fs');
const os = require('os');
const path = require('path');
const MESSAGES = require('./messages');

const OWNER = 'pentest-academy';          // musi zgadzać się z param.paOwner w szablonach
const ROLES = ['target', 'attacker'];
const EXTRA = ['soc'];                     // budowane dopiero, gdy pokój ich potrzebuje
const ALL = [...ROLES, ...EXTRA];
const base = (role) => `pa-base-${role}`; // zbudowana raz, zostaje na dysku
const lab = (role) => `pa-lab-${role}`;   // kopia robocza, kasowana po labie
const HOUR = 60 * 60 * 1000;
const SESSION_MS = 2 * HOUR;
const EXTEND_MS = 1 * HOUR;
const MIN_FREE_GB = 20;
const MIN_RAM_GB = 8;
const MIN_MACOS = 13.5; // wymagane przez vmType vz
// Oficjalne wydanie Limy - instalowane do folderu aplikacji, bez Homebrew i bez hasła administratora.
const LIMA_VERSION = '2.3.1';
const LIMA_URL = `https://github.com/lima-vm/lima/releases/download/v${LIMA_VERSION}/lima-${LIMA_VERSION}-Darwin-arm64.tar.gz`;
const LIMA_SHA256 = '79d2b6c357cfd1c4a93ead440d7f545c5b5e159d1c2090c4a2b418cfa4198bc1';

// Serwery usuwają starsze wydania obrazów. Wtedy bierzemy aktualny, z sumą z oficjalnej listy.
const FALLBACK_IMAGES = {
  target: { dir: 'https://cloud-images.ubuntu.com/releases/noble/release/', sums: 'SHA256SUMS', algo: 'sha256', file: 'ubuntu-24.04-server-cloudimg-arm64.img' },
  soc: { dir: 'https://cloud-images.ubuntu.com/releases/noble/release/', sums: 'SHA256SUMS', algo: 'sha256', file: 'ubuntu-24.04-server-cloudimg-arm64.img' },
  attacker: { dir: 'https://cloud.debian.org/images/cloud/trixie/latest/', sums: 'SHA512SUMS', algo: 'sha512', file: 'debian-13-genericcloud-arm64.qcow2' },
};

function findBin(name, extra = []) {
  const dirs = [...extra, '/opt/homebrew/bin', '/usr/local/bin', ...(process.env.PATH || '').split(':')];
  return dirs.map((d) => path.join(d, name)).find((p) => fs.existsSync(p)) || null;
}

class Lab extends EventEmitter {
  constructor({ scenarioDir, dataDir, sessionMs = SESSION_MS } = {}) {
    super();
    this.lang = 'pl';
    this.preparing = false;
    this.scenarioDir = scenarioDir || path.join(__dirname, 'scenarios', 'poligon');
    this.dataDir = dataDir || path.join(os.homedir(), 'Library', 'Application Support', 'pentest-academy-lab');
    this.sessionFile = path.join(this.dataDir, 'session.json');
    this.sessionMs = sessionMs;
    this.phase = 'idle'; // idle | building | starting | running | destroying
    this.error = null;
    this.children = new Set();
    this.cancelled = false;
    this.job = null;
    this.timer = null;
    this.socJob = null;
  }

  // Systemowa Lima ma pierwszeństwo; inaczej ta pobrana przez aplikację.
  limaBin() {
    return findBin('limactl') || findBin('limactl', [path.join(this.dataDir, 'lima', 'bin')]);
  }

  log(line) { this.emit('log', line); }
  m(key, ...args) { const v = (MESSAGES[this.lang] || MESSAGES.pl)[key]; return typeof v === 'function' ? v(...args) : v; }
  setPhase(p) { this.phase = p; this.emit('change'); }

  run(cmd, args, { quiet = false, allowFail = false } = {}) {
    return new Promise((resolve, reject) => {
      const env = { ...process.env, PATH: `/opt/homebrew/bin:/usr/local/bin:${process.env.PATH}` };
      const child = spawn(cmd, args, { env, stdio: ['ignore', 'pipe', 'pipe'] });
      this.children.add(child);
      let stdout = '', stderr = '';
      child.stdout.on('data', (d) => { stdout += d; });
      child.stderr.on('data', (d) => {
        stderr = (stderr + d).slice(-8000);
        if (!quiet) String(d).split('\n').filter(Boolean).forEach((l) => this.log(l));
      });
      child.on('error', reject);
      child.on('close', (code) => {
        this.children.delete(child);
        if (code === 0 || allowFail) return resolve({ code, stdout, stderr });
        reject(new Error(`${path.basename(cmd)} ${args.join(' ')} → kod ${code}\n${stderr.trim()}`));
      });
    });
  }

  limactl(args, opts) {
    const bin = this.limaBin();
    if (!bin) return Promise.reject(new Error(this.m('noLima')));
    return this.run(bin, ['--tty=false', ...args], opts);
  }

  shell(name, script, opts) {
    return this.limactl(['shell', '--workdir', '/', name, 'bash', '-c', script], { quiet: true, ...opts });
  }

  async preflight() {
    const stat = fs.statfsSync(os.homedir());
    const freeGb = (stat.bavail * stat.bsize) / 1e9;
    const ramGb = Math.round(os.totalmem() / 2 ** 30);
    const { stdout } = await this.run('/usr/bin/sw_vers', ['-productVersion'], { quiet: true });
    const macos = parseFloat(stdout);
    const built = ROLES.every((r) => this.baseReady(r));
    const checks = [
      { ok: os.arch() === 'arm64', label: this.m('reqArch') },
      { ok: macos >= MIN_MACOS, label: this.m('reqMacos', MIN_MACOS, stdout.trim()) },
      { ok: ramGb >= MIN_RAM_GB, label: this.m('reqRam', MIN_RAM_GB, ramGb) },
      { ok: built || freeGb >= MIN_FREE_GB, label: this.m('reqDisk', MIN_FREE_GB, freeGb.toFixed(0)) },
    ];
    return { ok: checks.every((c) => c.ok), checks, built, limactl: this.limaBin(), ramGb, freeGb };
  }

  async installLima() {
    this.log(this.m('limaGet', LIMA_VERSION));
    const res = await fetch(LIMA_URL).catch(() => null);
    if (!res?.ok) throw new Error(this.m('limaFail'));
    const buf = Buffer.from(await res.arrayBuffer());
    if (crypto.createHash('sha256').update(buf).digest('hex') !== LIMA_SHA256) {
      throw new Error(this.m('limaSum'));
    }
    const dir = path.join(this.dataDir, 'lima');
    const archive = path.join(this.dataDir, 'lima.tar.gz');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(archive, buf);
    try { await this.run('/usr/bin/tar', ['-xzf', archive, '-C', dir]); } finally { fs.rmSync(archive, { force: true }); }
    this.log(this.m('limaDone'));
  }

  async list() {
    const { stdout } = await this.limactl(['list', '--json'], { quiet: true });
    return stdout.split('\n').filter((l) => l.startsWith('{')).map((l) => JSON.parse(l));
  }

  // Kasować wolno tylko instancje z naszą nazwą ORAZ naszym znacznikiem w konfiguracji.
  isOwned(inst) {
    return /^pa-(base|lab)-/.test(inst.name) && inst.config?.param?.paOwner === OWNER;
  }

  async find(name) {
    const inst = (await this.list()).find((i) => i.name === name);
    if (inst && !this.isOwned(inst)) throw new Error(this.m('foreign', name));
    return inst || null;
  }

  async remove(name) {
    if (!(await this.find(name))) return;
    await this.limactl(['delete', '--force', name]);
  }

  checkCancel() { if (this.cancelled) throw new Error(this.m('cancelled')); }

  readSession() {
    try { return JSON.parse(fs.readFileSync(this.sessionFile, 'utf8')); } catch { return null; }
  }

  writeSession(s) {
    fs.mkdirSync(this.dataDir, { recursive: true });
    fs.writeFileSync(this.sessionFile, JSON.stringify(s));
  }

  clearSession() {
    clearTimeout(this.timer);
    fs.rmSync(this.sessionFile, { force: true });
  }

  // Zwraca ścieżkę szablonu: oryginał, a gdy przypiętego obrazu już nie ma - kopię z aktualnym.
  async template(role) {
    const original = path.join(this.scenarioDir, `${role}.yaml`);
    const text = fs.readFileSync(original, 'utf8');
    const url = text.match(/location: "(https:[^"]+)"/)[1];
    const head = await fetch(url, { method: 'HEAD' }).catch(() => null);
    if (head?.status !== 404) return original; // brak sieci: Lima może mieć obraz w cache
    const f = FALLBACK_IMAGES[role];
    const res = await fetch(f.dir + f.sums);
    const sum = res.ok && (await res.text()).split('\n').map((l) => l.trim().split(/\s+\*?/)).find(([, name]) => name === f.file)?.[0];
    if (!sum) throw new Error(this.m('noImage', role, f.dir));
    this.log(this.m('imageMoved', role, f.dir));
    fs.mkdirSync(this.dataDir, { recursive: true });
    const patched = path.join(this.dataDir, `${role}.yaml`);
    const absolute = text.replace(/^( {2}file: )(\S+)$/gm, (_m, key, file) => key + JSON.stringify(path.join(this.scenarioDir, file)));
    fs.writeFileSync(patched, absolute.replace(url, f.dir + f.file).replace(/digest: "[^"]+"/, `digest: "${f.algo}:${sum}"`));
    return patched;
  }

  // Obraz bazowy jest gotowy dopiero, gdy provisioning zostawił znacznik i VM została zatrzymana.
  baseReadyFile(role) { return path.join(this.dataDir, `${base(role)}.ready`); }

  // Odcisk szablonu i dołączonych plików: po aktualizacji aplikacji baza budowana jest od nowa.
  fingerprint(role) {
    const text = fs.readFileSync(path.join(this.scenarioDir, `${role}.yaml`), 'utf8');
    const hash = crypto.createHash('sha256').update(text);
    for (const [, file] of text.matchAll(/^ {2}file: (\S+)$/gm)) hash.update(fs.readFileSync(path.join(this.scenarioDir, file)));
    return hash.digest('hex');
  }

  baseReady(role) {
    try { return fs.readFileSync(this.baseReadyFile(role), 'utf8') === this.fingerprint(role); } catch { return false; }
  }

  async ensureBase(role) {
    const name = base(role);
    const inst = await this.find(name);
    if (inst && this.baseReady(role)) return;
    await this.remove(lab(role)); // kopia ze starej bazy
    if (inst) await this.remove(name); // niedokończona albo nieaktualna - od zera
    this.checkCancel();
    this.log(this.m('building', role));
    const t0 = Date.now();
    await this.limactl(['start', `--name=${name}`, '--timeout=45m', await this.template(role)]);
    const check = await this.shell(name, 'test -f /var/lib/pa-provisioned', { allowFail: true });
    if (check.code !== 0) {
      const out = await this.shell(name, 'sudo tail -n 40 /var/log/cloud-init-output.log', { allowFail: true });
      throw new Error(this.m('provisioning', role, out.stdout));
    }
    await this.limactl(['stop', name]);
    fs.mkdirSync(this.dataDir, { recursive: true });
    fs.writeFileSync(this.baseReadyFile(role), this.fingerprint(role));
    this.log(this.m('baseReady', role, Math.round((Date.now() - t0) / 1000)));
  }

  // Buduje maszyny bazowe w tle, bez uruchamiania labu.
  prepare() {
    if (this.job) return this.job;
    this.cancelled = false;
    this.error = null;
    this.preparing = true;
    this.job = this.doPrepare()
      .catch((e) => { if (!this.cancelled) this.error = e.message; throw e; })
      .finally(() => { this.job = null; this.preparing = false; if (this.phase === 'building') this.setPhase('idle'); });
    return this.job;
  }

  async doPrepare() {
    const pre = await this.preflight();
    if (!pre.ok || (pre.built && pre.limactl)) return;
    this.setPhase('building');
    if (!pre.limactl) await this.installLima();
    for (const role of ROLES) await this.ensureBase(role);
    this.log(this.m('prepared'));
  }

  // Sprząta i startuje od nowa; pełna naprawa przebudowuje też maszyny bazowe.
  async repair(full) {
    if (full && !(await fetch(LIMA_URL, { method: 'HEAD' }).catch(() => null))) throw new Error(this.m('offline'));
    if (full) await this.removeAll(); else await this.destroy();
    return this.start();
  }

  // Usuwa wszystkie maszyny tej aplikacji (kopie i bazy). Cudzych nie rusza.
  async removeAll() {
    await this.destroy();
    if (!this.limaBin()) return;
    for (const role of ALL) {
      await this.remove(base(role));
      fs.rmSync(this.baseReadyFile(role), { force: true });
    }
    this.emit('change');
  }

  // Miejsce zajęte przez maszyny aplikacji i pobraną przez nią Limę, w GB.
  async diskUsage() {
    const dirs = this.limaBin() ? (await this.list()).filter((i) => this.isOwned(i)).map((i) => i.dir) : [];
    dirs.push(path.join(this.dataDir, 'lima'));
    let kb = 0;
    for (const dir of dirs.filter((d) => fs.existsSync(d))) kb += parseInt((await this.run('/usr/bin/du', ['-sk', dir], { quiet: true })).stdout, 10) || 0;
    return kb / 1024 / 1024;
  }

  start() {
    if (this.preparing) return this.job.catch(() => {}).then(() => this.start());
    if (!this.job) {
      this.cancelled = false;
      this.error = null;
      this.job = this.doStart()
        .catch((e) => { if (!this.cancelled) { this.error = e.message; this.setPhase('idle'); } throw e; })
        .finally(() => { this.job = null; });
    }
    return this.job;
  }

  async doStart() {
    const pre = await this.preflight();
    const missing = pre.checks.filter((c) => !c.ok);
    if (missing.length) throw new Error(this.m('requirements', missing.map((c) => c.label).join('; ')));
    if (!pre.limactl) { this.setPhase('building'); await this.installLima(); }
    const t0 = Date.now();
    this.setPhase('building');
    for (const role of ROLES) await this.ensureBase(role);
    this.setPhase('starting');
    for (const role of ROLES) {
      this.checkCancel();
      const existing = await this.find(lab(role));
      // Na Macach z 8 GB maszyny dostają mniej pamięci.
      const small = pre.ramGb < 12 ? [`--memory=${role === 'attacker' ? 2 : 1}`] : [];
      if (!existing) await this.limactl(['clone', ...small, base(role), lab(role)]);
      if (existing?.status !== 'Running') await this.limactl(['start', '--timeout=10m', lab(role)]);
    }
    this.checkCancel();
    const targetIp = await this.verify();
    await this.shell(lab('attacker'), 'touch ~/.hushlogin'); // bez angielskiego banera w terminalu
    await this.attackerTools();
    await this.nmapHint('target');
    const prev = this.readSession();
    const session = prev?.expiresAt > Date.now() ? { ...prev, targetIp } : { startedAt: Date.now(), expiresAt: Date.now() + this.sessionMs, targetIp };
    this.writeSession(session);
    this.arm(session.expiresAt);
    this.setPhase('running');
    this.log(this.m('ready', Math.round((Date.now() - t0) / 1000), targetIp));
    return session;
  }

  // Narzędzia kursu na maszynie atakującej. Kopiowane przy każdym starcie, żeby nie przebudowywać
  // obrazu z narzędziami Kali (kilka GB) dla jednego skryptu.
  async attackerTools() {
    const name = lab('attacker');
    await this.limactl(['copy', path.join(this.scenarioDir, 'raport-testu.py'), `${name}:/tmp/raport-testu.py`], { quiet: true });
    await this.shell(name, 'sudo install -m 755 /tmp/raport-testu.py /usr/local/bin/raport-testu && rm -f /tmp/raport-testu.py'
      + ' && mkdir -p ~/raport && raport-testu --szablon > ~/raport/szablon.md');
  }

  // Cel i SOC nie mają nmapa. Kto zostanie tam po SSH, dostaje wskazówkę, gdzie skanować, zamiast
  // "command not found" i rady "sudo apt install nmap" z hasłem, którego nie zna. Też przy każdym
  // starcie, żeby nie przebudowywać baz.
  async nmapHint(role) {
    const name = lab(role);
    for (const f of ['nmap-wskazowka.sh', 'nmap-wskazowka-sudo.sh']) {
      await this.limactl(['copy', path.join(this.scenarioDir, f), `${name}:/tmp/${f}`], { quiet: true });
    }
    await this.shell(name, 'sudo install -m 755 /tmp/nmap-wskazowka.sh /usr/local/bin/nmap'
      + ' && sudo install -m 644 /tmp/nmap-wskazowka-sudo.sh /etc/profile.d/pa-nmap-sudo.sh'
      + ' && rm -f /tmp/nmap-wskazowka.sh /tmp/nmap-wskazowka-sudo.sh');
  }

  // Serwer SOC: dokładany do działającego labu. Pierwszy raz buduje bazę (kilka minut).
  enableSoc() {
    if (this.phase !== 'running') return Promise.reject(new Error(this.m('noLab')));
    if (!this.socJob) {
      this.socBusy = true;
      this.emit('change');
      this.socJob = this.doSoc()
        .catch((e) => { if (!this.cancelled) this.error = e.message; throw e; })
        .finally(() => { this.socJob = null; this.socBusy = false; this.emit('change'); });
    }
    return this.socJob;
  }

  async doSoc() {
    const t0 = Date.now();
    // Adres w sesji nie wystarczy: maszyna mogła się zatrzymać albo zniknąć.
    if (this.readSession()?.socIp && (await this.find(lab('soc')))?.status === 'Running') return this.readSession();
    await this.ensureBase('soc');
    this.checkCancel();
    const existing = await this.find(lab('soc'));
    if (!existing) await this.limactl(['clone', base('soc'), lab('soc')]);
    if (existing?.status !== 'Running') await this.limactl(['start', '--timeout=10m', lab('soc')]);
    this.checkCancel();
    const socIp = await this.labIp('soc');
    await this.nmapHint('soc');
    // Cel wysyła wszystkie swoje logi do SOC (TCP 514): tak kursant widzi własne ślady.
    await this.shell(lab('target'), `echo '*.* @@${socIp}:514' | sudo tee /etc/rsyslog.d/90-pa-soc.conf >/dev/null && sudo systemctl restart rsyslog`);
    const s = { ...this.readSession(), socIp };
    this.writeSession(s);
    this.log(this.m('socReady', Math.round((Date.now() - t0) / 1000), socIp));
    return s;
  }

  async labIp(role) {
    const { stdout } = await this.shell(lab(role), "ip -4 -o addr show scope global | awk '{print $4}' | cut -d/ -f1 | grep '^192\\.168\\.104\\.'");
    return stdout.trim().split('\n')[0];
  }

  // Sprawdza z maszyny atakującej, że DVWA odpowiada na celu.
  async verify() {
    const ip = await this.labIp('target');
    for (let i = 0; i < 30; i++) {
      this.checkCancel();
      const r = await this.shell(lab('attacker'), `curl -fsS -m 3 -o /dev/null http://${ip}/login.php && curl -fsS -m 3 -o /dev/null http://${ip}:8000/`, { allowFail: true });
      if (r.code === 0) return ip;
      await new Promise((res) => setTimeout(res, 2000));
    }
    throw new Error(this.m('silent', ip));
  }

  arm(expiresAt) {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.log(this.m('expired'));
      this.destroy().catch((e) => this.log(e.message));
    }, Math.max(0, expiresAt - Date.now()));
    this.timer.unref?.();
  }

  extend() {
    const s = this.readSession();
    if (!s || this.phase !== 'running') throw new Error(this.m('noLab'));
    s.expiresAt += EXTEND_MS;
    this.writeSession(s);
    this.arm(s.expiresAt);
    this.emit('change');
    return s;
  }

  // "Zakończ i usuń": kopie robocze (i niedokończone bazy). Gotowe bazy zostają.
  async destroy() {
    this.cancelled = true;
    for (const c of this.children) c.kill('SIGINT');
    if (this.job) await this.job.catch(() => {});
    if (this.socJob) await this.socJob.catch(() => {});
    this.setPhase('destroying');
    try {
      for (const role of ALL) {
        await this.remove(lab(role));
        if (!this.baseReady(role)) await this.remove(base(role));
      }
      this.clearSession();
    } finally {
      this.cancelled = false;
      this.setPhase('idle');
    }
  }

  // Po starcie aplikacji: przywróć licznik albo posprzątaj po awarii / upływie czasu.
  async recover() {
    if (!this.limaBin()) return;
    const s = this.readSession();
    const labs = (await this.list()).filter((i) => this.isOwned(i) && i.name.startsWith('pa-lab-'));
    if (!labs.length) { this.clearSession(); return; }
    if (s && s.expiresAt > Date.now() && ROLES.every((r) => this.baseReady(r)) && ROLES.every((r) => labs.some((i) => i.name === lab(r) && i.status === 'Running')) && labs.every((i) => i.status === 'Running')) {
      this.arm(s.expiresAt);
      this.setPhase('running');
    } else {
      // Tylko kopie labu: bazę może właśnie budować inny proces, a niedokończoną i tak przebuduje ensureBase.
      for (const role of ALL) await this.remove(lab(role));
      this.clearSession();
    }
  }

  async status() {
    const instances = this.limaBin() ? (await this.list()).filter((i) => this.isOwned(i)) : [];
    return {
      phase: this.phase,
      error: this.error,
      session: this.readSession(),
      instances: instances.map((i) => ({ name: i.name, status: i.status, cpus: i.cpus, memory: i.memory, disk: i.disk, dir: i.dir })),
    };
  }

  // Polecenie dla terminala SSH do maszyny atakującej.
  terminalCommand() {
    // cd w gościu: katalog domowy w Limie to np. /home/student.guest, nie /home/student.
    return { file: this.limaBin(), args: ['shell', '--workdir', '/', lab('attacker'), 'bash', '-c', 'cd && exec bash -l'] };
  }
}

module.exports = { Lab, OWNER };
