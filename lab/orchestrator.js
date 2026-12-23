'use strict';
// The lab orchestrator: Lima (vz) + two VMs. No dependencies, works in Electron and from the CLI.
const { spawn, spawnSync } = require('child_process');
const crypto = require('crypto');
const { EventEmitter } = require('events');
const fs = require('fs');
const os = require('os');
const path = require('path');
const MESSAGES = require('./messages');

const OWNER = 'pentest-academy';          // must match param.paOwner in the templates
const ROLES = ['target', 'attacker'];
const EXTRA = ['soc'];                     // built only when a room needs them
const ALL = [...ROLES, ...EXTRA];
const base = (role) => `pa-base-${role}`; // built once, stays on the disk
const lab = (role) => `pa-lab-${role}`;   // working copy, deleted after the lab
const HOUR = 60 * 60 * 1000;
const SESSION_MS = 2 * HOUR;
const EXTEND_MS = 1 * HOUR;
const MINUTE = 60 * 1000;
const WARN_MIN = [10, 2]; // warn this many minutes before the machines are removed
const MIN_FREE_GB = 20;
const MIN_RAM_GB = 8;
const MIN_MACOS = 13.5; // required by vmType vz
// Official Lima release, installed into the app folder, without Homebrew and without an administrator password.
const LIMA_VERSION = '2.3.1';
const LIMA_MIN_MAJOR = 2; // the templates need Lima 2
const LIMA_URL = `https://github.com/lima-vm/lima/releases/download/v${LIMA_VERSION}/lima-${LIMA_VERSION}-Darwin-arm64.tar.gz`;
const LIMA_SHA256 = '79d2b6c357cfd1c4a93ead440d7f545c5b5e159d1c2090c4a2b418cfa4198bc1';

// Servers remove older image releases. In that case we use the current one, with the checksum from the official list.
const FALLBACK_IMAGES = {
  target: { dir: 'https://cloud-images.ubuntu.com/releases/noble/release/', sums: 'SHA256SUMS', algo: 'sha256', file: 'ubuntu-24.04-server-cloudimg-arm64.img' },
  soc: { dir: 'https://cloud-images.ubuntu.com/releases/noble/release/', sums: 'SHA256SUMS', algo: 'sha256', file: 'ubuntu-24.04-server-cloudimg-arm64.img' },
  attacker: { dir: 'https://cloud.debian.org/images/cloud/trixie/latest/', sums: 'SHA512SUMS', algo: 'sha512', file: 'debian-13-genericcloud-arm64.qcow2' },
};

function findBins(name) {
  const dirs = ['/opt/homebrew/bin', '/usr/local/bin', ...(process.env.PATH || '').split(':').filter(Boolean)];
  return [...new Set(dirs.map((d) => path.join(d, name)))].filter((p) => fs.existsSync(p));
}

// False only for a Mach-O program without arm64 code. An Intel limactl (Homebrew moved from an old Mac)
// runs under Rosetta, but cannot start arm64 machines with vz.
function runsNatively(file) {
  const buf = Buffer.alloc(4096);
  const fd = fs.openSync(file, 'r');
  let size;
  try { size = fs.readSync(fd, buf, 0, buf.length, 0); } finally { fs.closeSync(fd); }
  const ARM64 = 0x0100000c;
  if (size >= 8 && buf.readUInt32LE(0) === 0xfeedfacf) return buf.readUInt32LE(4) === ARM64;
  if (size >= 8 && buf.readUInt32BE(0) === 0xcafebabe) {
    const slices = Math.min(buf.readUInt32BE(4), 20); // a universal program: 20 bytes about each architecture
    return Array.from({ length: slices }, (_, i) => buf.readUInt32BE(8 + i * 20)).includes(ARM64);
  }
  return true; // a script that starts the real program
}

const limaChecked = new Map(); // path and date of a limactl -> does it fit
function limaFits(bin) {
  try {
    const real = fs.realpathSync(bin), key = `${real}:${fs.statSync(real).mtimeMs}`;
    if (!limaChecked.has(key)) {
      const { status, stdout, error } = spawnSync(bin, ['--version'], { encoding: 'utf8', timeout: 5000 });
      // Slow right after the Mac starts, not wrong: rejecting it would make recover() lose a running lab.
      if (error?.code === 'ETIMEDOUT') { limaChecked.set(key, runsNatively(real)); return limaChecked.get(key); }
      const major = String(stdout).match(/version v?(\d+)\./)?.[1];
      // A build from source may have no number; such a version is newer than the minimum.
      limaChecked.set(key, status === 0 && (major === undefined || Number(major) >= LIMA_MIN_MAJOR) && runsNatively(real));
    }
    return limaChecked.get(key);
  } catch { return false; }
}

class Lab extends EventEmitter {
  constructor({ scenarioDir, dataDir, sessionMs = SESSION_MS, fetchImpl = (...args) => fetch(...args), resolveProxy = null } = {}) {
    super();
    this.fetch = fetchImpl;
    this.resolveProxy = resolveProxy; // (url) => 'PROXY host:port; DIRECT', from the macOS settings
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
    this.step = null; // what is being built now: { key: 'lima' | role, at }
  }

  // Lima installed in the system comes first, if it is new enough and made for this processor;
  // otherwise the one downloaded by the app.
  limaBin() {
    const own = path.join(this.dataDir, 'lima', 'bin', 'limactl');
    return findBins('limactl').find(limaFits) || (fs.existsSync(own) ? own : null);
  }

  // limactl downloads the images by itself and knows only the proxy from environment variables.
  async proxyEnv(url) {
    if (!this.resolveProxy || process.env.HTTPS_PROXY || process.env.https_proxy) return {};
    const answer = await this.resolveProxy(url).catch(() => '');
    const [, kind, host] = String(answer).split(';')[0].trim().match(/^(PROXY|HTTPS|SOCKS5?)\s+(\S+)$/) || [];
    if (!host) return {};
    const proxy = `${{ PROXY: 'http', HTTPS: 'https' }[kind] || 'socks5'}://${host}`;
    return { HTTPS_PROXY: proxy, HTTP_PROXY: proxy };
  }

  log(line) { this.emit('log', line); }
  m(key, ...args) { const v = (MESSAGES[this.lang] || MESSAGES.pl)[key]; return typeof v === 'function' ? v(...args) : v; }
  setPhase(p) { this.phase = p; if (p !== 'building') this.step = null; this.emit('change'); }
  setStep(key) { this.step = { key, at: Date.now() }; this.emit('change'); }

  run(cmd, args, { quiet = false, allowFail = false, env: extraEnv = {} } = {}) {
    return new Promise((resolve, reject) => {
      const env = { ...process.env, ...extraEnv, PATH: `/opt/homebrew/bin:/usr/local/bin:${process.env.PATH}` };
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
        reject(new Error(`${path.basename(cmd)} ${args.join(' ')} → code ${code}\n${stderr.trim()}`));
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
    this.setStep('lima');
    this.log(this.m('limaGet', LIMA_VERSION));
    const res = await this.fetch(LIMA_URL).catch(() => null);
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

  // We may delete only instances with our name AND our mark in the configuration.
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

  // Returns the path of the template: the original, or a copy with the current image when the pinned one is gone.
  async template(role) {
    const original = path.join(this.scenarioDir, `${role}.yaml`);
    const text = fs.readFileSync(original, 'utf8');
    const url = text.match(/location: "(https:[^"]+)"/)[1];
    const head = await this.fetch(url, { method: 'HEAD' }).catch(() => null);
    if (head?.status !== 404) return original; // no network: Lima may have the image in its cache
    const f = FALLBACK_IMAGES[role];
    const res = await this.fetch(f.dir + f.sums);
    const sum = res.ok && (await res.text()).split('\n').map((l) => l.trim().split(/\s+\*?/)).find(([, name]) => name === f.file)?.[0];
    if (!sum) throw new Error(this.m('noImage', role, f.dir));
    this.log(this.m('imageMoved', role, f.dir));
    fs.mkdirSync(this.dataDir, { recursive: true });
    const patched = path.join(this.dataDir, `${role}.yaml`);
    const absolute = text.replace(/^( {2}file: )(\S+)$/gm, (_m, key, file) => key + JSON.stringify(path.join(this.scenarioDir, file)));
    fs.writeFileSync(patched, absolute.replace(url, f.dir + f.file).replace(/digest: "[^"]+"/, `digest: "${f.algo}:${sum}"`));
    return patched;
  }

  // A base image is ready only when provisioning has left its mark and the VM has been stopped.
  baseReadyFile(role) { return path.join(this.dataDir, `${base(role)}.ready`); }

  // Fingerprint of the template and the files it includes: after an app update the base is built again if it changed.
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
    await this.remove(lab(role)); // a copy of the old base
    if (inst) await this.remove(name); // unfinished or out of date: start from zero
    this.checkCancel();
    if (this.phase === 'building') this.setStep(role);
    this.log(this.m('building', role));
    const t0 = Date.now();
    await this.limactl(['start', `--name=${name}`, '--timeout=45m', await this.template(role)], { env: await this.proxyEnv(FALLBACK_IMAGES[role].dir) });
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

  // Builds the base machines in the background, without starting the lab.
  prepare() {
    if (this.job) return this.job;
    this.cancelled = false;
    this.error = null;
    this.preparing = true;
    this.job = this.doPrepare()
      .catch(async (e) => { await this.stopLeftovers(); if (!this.cancelled) this.error = e.message; throw e; })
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

  // After a failed start or build: no machine may keep running without a timer, behind a screen that
  // says the lab is off. Nothing is deleted. After “Stop”, destroy() does the cleaning, and it waits for
  // this job, so it must not be called here.
  async stopLeftovers() {
    if (this.cancelled || !this.limaBin()) return;
    const unfinished = ROLES.filter((r) => !this.baseReady(r)).map(base);
    try {
      for (const i of await this.list()) {
        if (this.cancelled) return;
        if (i.status === 'Stopped' || !this.isOwned(i) || !(i.name.startsWith('pa-lab-') || unfinished.includes(i.name))) continue;
        await this.limactl(['stop', '--force', i.name], { quiet: true, allowFail: true });
      }
    } catch { /* the first error is the one to show */ }
  }

  // Cleans up and starts again; a full repair also rebuilds the base machines.
  async repair(full) {
    if (full && !(await this.fetch(LIMA_URL, { method: 'HEAD' }).catch(() => null))) throw new Error(this.m('offline'));
    if (full) await this.removeAll(); else await this.destroy();
    return this.start();
  }

  // Removes all machines of this app (copies and bases). Does not touch other people's machines.
  async removeAll() {
    await this.destroy();
    if (!this.limaBin()) return;
    for (const role of ALL) {
      await this.remove(base(role));
      fs.rmSync(this.baseReadyFile(role), { force: true });
    }
    this.emit('change');
  }

  // Space used by the app's machines and by the Lima it downloaded, in GB.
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
        .catch(async (e) => {
          await this.stopLeftovers();
          if (!this.cancelled) { this.error = e.message; this.setPhase('idle'); }
          throw e;
        })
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
      // On Macs with 8 GB the machines get less memory.
      const small = pre.ramGb < 12 ? [`--memory=${role === 'attacker' ? 2 : 1}`] : [];
      if (!existing) await this.limactl(['clone', ...small, base(role), lab(role)]);
      if (existing?.status !== 'Running') await this.limactl(['start', '--timeout=10m', lab(role)]);
    }
    this.checkCancel();
    const targetIp = await this.verify();
    await this.shell(lab('attacker'), 'touch ~/.hushlogin'); // no English banner in the terminal
    await this.attackerTools();
    await this.targetTools().catch((e) => this.log(this.m('toolsFail', e.message))); // only the room about patching needs it
    await this.nmapHint('target');
    const prev = this.readSession();
    const session = prev?.expiresAt > Date.now() ? { ...prev, targetIp } : { startedAt: Date.now(), expiresAt: Date.now() + this.sessionMs, targetIp };
    this.writeSession(session);
    this.arm(session.expiresAt);
    this.setPhase('running');
    this.log(this.m('ready', Math.round((Date.now() - t0) / 1000), targetIp));
    return session;
  }

  // Course tools on the attacker machine. Copied at every start, so that one script does not force
  // a rebuild of the image with Kali tools (several GB).
  async attackerTools() {
    const name = lab('attacker');
    const tools = ['raport-testu', 'lata-testu'];
    for (const f of tools) await this.limactl(['copy', path.join(this.scenarioDir, `${f}.py`), `${name}:/tmp/${f}.py`], { quiet: true });
    await this.shell(name, tools.map((f) => `sudo install -m 755 /tmp/${f}.py /usr/local/bin/${f} && rm -f /tmp/${f}.py`).join(' && ')
      + ' && mkdir -p ~/raport && raport-testu --szablon > ~/raport/szablon.md');
  }

  // The learner's own copy of the shop (port 8001) for the room about patching a hole. Copied at every start without
  // touching the base. An existing copy is kept, so restarting the lab does not erase the learner's patch.
  async targetTools() {
    const name = lab('target');
    for (const f of ['sklep-kursanta.py', 'sklep-start.sh']) await this.limactl(['copy', path.join(this.scenarioDir, f), `${name}:/tmp/${f}`], { quiet: true });
    await this.shell(name, 'sudo install -m 755 /tmp/sklep-start.sh /usr/local/bin/sklep-start'
      + ' && sudo install -d -o kursant -g kursant /home/kursant/sklep'
      + ' && { sudo test -e /home/kursant/sklep/sklep.py || sudo install -m 644 -o kursant -g kursant /tmp/sklep-kursanta.py /home/kursant/sklep/sklep.py; }'
      + ' && rm -f /tmp/sklep-kursanta.py /tmp/sklep-start.sh'
      + ' && sudo -u kursant -H sklep-start >/dev/null');
  }

  // The target and SOC do not have nmap. A learner who stays there after SSH gets a hint where to scan,
  // instead of "command not found" and the advice "sudo apt install nmap", which asks for a password
  // they do not know. Also copied at every start, so that the bases are not rebuilt.
  async nmapHint(role) {
    const name = lab(role);
    for (const f of ['nmap-wskazowka.sh', 'nmap-wskazowka-sudo.sh']) {
      await this.limactl(['copy', path.join(this.scenarioDir, f), `${name}:/tmp/${f}`], { quiet: true });
    }
    await this.shell(name, 'sudo install -m 755 /tmp/nmap-wskazowka.sh /usr/local/bin/nmap'
      + ' && sudo install -m 644 /tmp/nmap-wskazowka-sudo.sh /etc/profile.d/pa-nmap-sudo.sh'
      + ' && rm -f /tmp/nmap-wskazowka.sh /tmp/nmap-wskazowka-sudo.sh');
  }

  // The SOC server: added to a running lab. The first time it builds the base (a few minutes).
  enableSoc() {
    if (this.phase !== 'running') return Promise.reject(new Error(this.m('noLab')));
    if (!this.socJob) {
      this.socBusy = true;
      this.error = null; // the message about an earlier try
      this.emit('change');
      this.socJob = this.doSoc()
        .catch((e) => { if (!this.cancelled) this.error = e.message; throw e; })
        .finally(() => { this.socJob = null; this.socBusy = false; this.emit('change'); });
    }
    return this.socJob;
  }

  async doSoc() {
    const t0 = Date.now();
    // The address in the session is not enough: the machine may have stopped or disappeared.
    if (this.readSession()?.socIp && (await this.find(lab('soc')))?.status === 'Running') return this.readSession();
    await this.ensureBase('soc');
    this.checkCancel();
    const existing = await this.find(lab('soc'));
    if (!existing) await this.limactl(['clone', base('soc'), lab('soc')]);
    if (existing?.status !== 'Running') await this.limactl(['start', '--timeout=10m', lab('soc')]);
    this.checkCancel();
    const socIp = await this.labIp('soc');
    await this.nmapHint('soc');
    // The target sends all its logs to SOC (TCP 514): this way learners see their own traces.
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

  // Checks from the attacker machine that DVWA answers on the target.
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
    (this.warnTimers || []).forEach(clearTimeout);
    const left = expiresAt - Date.now();
    const warn = () => { if (this.phase === 'running') this.emit('warn', Math.max(1, Math.round((expiresAt - Date.now()) / MINUTE))); };
    // Less than the first limit left already (for example after sleep): warn now.
    const waits = WARN_MIN.map((m) => left - m * MINUTE).filter((w) => w > 0);
    if (left > 0 && left <= WARN_MIN[0] * MINUTE) waits.push(0);
    this.warnTimers = waits.map((w) => setTimeout(warn, w));
    this.warnTimers.forEach((w) => w.unref?.());
    this.timer = setTimeout(() => this.expire(expiresAt), Math.max(0, left));
    this.timer.unref?.();
  }

  // The session time is over. If the Mac slept through it, nobody saw the warnings:
  // the lab stays for a few more minutes, so that the learner can extend it.
  expire(expiresAt) {
    const s = this.readSession();
    if (s && this.phase === 'running' && Date.now() - expiresAt > MINUTE) {
      s.expiresAt = Date.now() + WARN_MIN[0] * MINUTE;
      this.writeSession(s);
      this.arm(s.expiresAt);
      this.emit('change');
      return;
    }
    this.log(this.m('expired'));
    this.destroy().catch((e) => this.log(e.message));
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

  // "End and remove": working copies (and unfinished bases). Finished bases stay.
  async destroy() {
    this.cancelled = true;
    this.error = null;
    for (const c of this.children) c.kill('SIGINT');
    if (this.job) await this.job.catch(() => {});
    if (this.socJob) await this.socJob.catch(() => {});
    this.setPhase('destroying');
    try {
      // Without Lima there is nothing to remove, and an error here would never let the app close.
      if (this.limaBin()) {
        for (const role of ALL) {
          await this.remove(lab(role));
          if (!this.baseReady(role)) await this.remove(base(role));
        }
      }
      this.clearSession();
    } finally {
      this.cancelled = false;
      this.setPhase('idle');
    }
  }

  // After the app starts: bring back the timer, or clean up after a crash or when the time is up.
  async recover() {
    if (!this.limaBin()) { this.clearSession(); return; }
    const s = this.readSession();
    const labs = (await this.list()).filter((i) => this.isOwned(i) && i.name.startsWith('pa-lab-'));
    if (!labs.length) { this.clearSession(); return; }
    if (s && s.expiresAt > Date.now() && ROLES.every((r) => this.baseReady(r)) && ROLES.every((r) => labs.some((i) => i.name === lab(r) && i.status === 'Running')) && labs.every((i) => i.status === 'Running')) {
      this.arm(s.expiresAt);
      this.setPhase('running');
    } else {
      // Only the lab copies: another process may be building a base right now, and ensureBase rebuilds an unfinished one anyway.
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

  // The command for the SSH terminal to the attacker machine.
  terminalCommand() {
    // cd in the guest: the home folder in Lima is e.g. /home/student.guest, not /home/student.
    return { file: this.limaBin(), args: ['shell', '--workdir', '/', lab('attacker'), 'bash', '-c', 'cd && exec bash -l'] };
  }
}

module.exports = { Lab, OWNER, limaFits };
