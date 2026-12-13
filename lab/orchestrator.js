'use strict';
// Orkiestrator laboratorium: Lima (vz) + dwie VM. Bez zależności, działa w Electronie i z CLI.
const { spawn } = require('child_process');
const { EventEmitter } = require('events');
const fs = require('fs');
const os = require('os');
const path = require('path');

const OWNER = 'pentest-academy';          // musi zgadzać się z param.paOwner w szablonach
const ROLES = ['target', 'attacker'];
const base = (role) => `pa-base-${role}`; // zbudowana raz, zostaje na dysku
const lab = (role) => `pa-lab-${role}`;   // kopia robocza, kasowana po labie
const HOUR = 60 * 60 * 1000;
const SESSION_MS = 2 * HOUR;
const EXTEND_MS = 1 * HOUR;
const MIN_FREE_GB = 20;

function findBin(name) {
  const dirs = ['/opt/homebrew/bin', '/usr/local/bin', ...(process.env.PATH || '').split(':')];
  return dirs.map((d) => path.join(d, name)).find((p) => fs.existsSync(p)) || null;
}

class Lab extends EventEmitter {
  constructor({ scenarioDir, dataDir, sessionMs = SESSION_MS } = {}) {
    super();
    this.scenarioDir = scenarioDir || path.join(__dirname, 'scenarios', 'web-dvwa');
    this.dataDir = dataDir || path.join(os.homedir(), 'Library', 'Application Support', 'pentest-academy-lab');
    this.sessionFile = path.join(this.dataDir, 'session.json');
    this.sessionMs = sessionMs;
    this.phase = 'idle'; // idle | building | starting | running | destroying
    this.error = null;
    this.children = new Set();
    this.cancelled = false;
    this.job = null;
    this.timer = null;
  }

  log(line) { this.emit('log', line); }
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
    const bin = findBin('limactl');
    if (!bin) return Promise.reject(new Error('Brak Limy (limactl).'));
    return this.run(bin, ['--tty=false', ...args], opts);
  }

  shell(name, script, opts) {
    return this.limactl(['shell', '--workdir', '/', name, 'bash', '-c', script], { quiet: true, ...opts });
  }

  async preflight() {
    const stat = fs.statfsSync(os.homedir());
    const freeGb = (stat.bavail * stat.bsize) / 1e9;
    return { arm64: os.arch() === 'arm64', limactl: findBin('limactl'), brew: findBin('brew'), freeGb, totalRamGb: os.totalmem() / 2 ** 30 };
  }

  async installLima() {
    const brew = findBin('brew');
    if (!brew) throw new Error('Brak Homebrew. Zainstaluj Limę ręcznie: https://lima-vm.io/docs/installation/');
    await this.run(brew, ['install', 'lima']);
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
    if (inst && !this.isOwned(inst)) throw new Error(`Instancja "${name}" istnieje, ale nie utworzyła jej ta aplikacja. Nie ruszam jej.`);
    return inst || null;
  }

  async remove(name) {
    if (!(await this.find(name))) return;
    await this.limactl(['delete', '--force', name]);
  }

  checkCancel() { if (this.cancelled) throw new Error('Przerwano.'); }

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

  // Obraz bazowy jest gotowy dopiero, gdy provisioning zostawił znacznik i VM została zatrzymana.
  baseReadyFile(role) { return path.join(this.dataDir, `${base(role)}.ready`); }

  async ensureBase(role) {
    const name = base(role);
    const inst = await this.find(name);
    if (inst && fs.existsSync(this.baseReadyFile(role))) return;
    if (inst) await this.remove(name); // niedokończona budowa - od zera
    this.checkCancel();
    this.log(`Buduję maszynę bazową "${role}" (tylko przy pierwszym uruchomieniu)...`);
    const t0 = Date.now();
    await this.limactl(['start', `--name=${name}`, '--timeout=45m', path.join(this.scenarioDir, `${role}.yaml`)]);
    const check = await this.shell(name, 'test -f /var/lib/pa-provisioned', { allowFail: true });
    if (check.code !== 0) {
      const out = await this.shell(name, 'sudo tail -n 40 /var/log/cloud-init-output.log', { allowFail: true });
      throw new Error(`Provisioning "${role}" nie powiódł się. Koniec logu cloud-init:\n${out.stdout}`);
    }
    await this.limactl(['stop', name]);
    fs.mkdirSync(this.dataDir, { recursive: true });
    fs.writeFileSync(this.baseReadyFile(role), new Date().toISOString());
    this.log(`Baza "${role}" gotowa w ${Math.round((Date.now() - t0) / 1000)} s.`);
  }

  start() {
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
    if (!pre.arm64) throw new Error('Wymagany Mac z Apple Silicon (arm64).');
    if (!pre.limactl) { this.setPhase('building'); await this.installLima(); }
    const needBase = !ROLES.every((r) => fs.existsSync(this.baseReadyFile(r)));
    if (needBase && pre.freeGb < MIN_FREE_GB) throw new Error(`Za mało miejsca: ${pre.freeGb.toFixed(0)} GB, potrzeba ${MIN_FREE_GB} GB.`);
    const t0 = Date.now();
    this.setPhase('building');
    for (const role of ROLES) await this.ensureBase(role);
    this.setPhase('starting');
    for (const role of ROLES) {
      this.checkCancel();
      const existing = await this.find(lab(role));
      if (!existing) await this.limactl(['clone', base(role), lab(role)]);
      if (existing?.status !== 'Running') await this.limactl(['start', '--timeout=10m', lab(role)]);
    }
    this.checkCancel();
    const targetIp = await this.verify();
    const prev = this.readSession();
    const session = prev?.expiresAt > Date.now() ? { ...prev, targetIp } : { startedAt: Date.now(), expiresAt: Date.now() + this.sessionMs, targetIp };
    this.writeSession(session);
    this.arm(session.expiresAt);
    this.setPhase('running');
    this.log(`Lab gotowy w ${Math.round((Date.now() - t0) / 1000)} s. Cel: ${targetIp}`);
    return session;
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
      const r = await this.shell(lab('attacker'), `curl -fsS -m 3 -o /dev/null http://${ip}/login.php`, { allowFail: true });
      if (r.code === 0) return ip;
      await new Promise((res) => setTimeout(res, 2000));
    }
    throw new Error(`DVWA na ${ip} nie odpowiada z maszyny atakującej.`);
  }

  arm(expiresAt) {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.log('Czas laboratorium minął - sprzątam.');
      this.destroy().catch((e) => this.log(e.message));
    }, Math.max(0, expiresAt - Date.now()));
    this.timer.unref?.();
  }

  extend() {
    const s = this.readSession();
    if (!s || this.phase !== 'running') throw new Error('Brak aktywnego laboratorium.');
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
    this.setPhase('destroying');
    try {
      for (const role of ROLES) {
        await this.remove(lab(role));
        if (!fs.existsSync(this.baseReadyFile(role))) await this.remove(base(role));
      }
      this.clearSession();
    } finally {
      this.cancelled = false;
      this.setPhase('idle');
    }
  }

  // Po starcie aplikacji: przywróć licznik albo posprzątaj po awarii / upływie czasu.
  async recover() {
    if (!findBin('limactl')) return;
    const s = this.readSession();
    const labs = (await this.list()).filter((i) => this.isOwned(i) && i.name.startsWith('pa-lab-'));
    if (!labs.length) { this.clearSession(); return; }
    if (s && s.expiresAt > Date.now() && labs.length === ROLES.length && labs.every((i) => i.status === 'Running')) {
      this.arm(s.expiresAt);
      this.setPhase('running');
    } else {
      await this.destroy();
    }
  }

  async status() {
    const instances = findBin('limactl') ? (await this.list()).filter((i) => this.isOwned(i)) : [];
    return {
      phase: this.phase,
      error: this.error,
      session: this.readSession(),
      instances: instances.map((i) => ({ name: i.name, status: i.status, cpus: i.cpus, memory: i.memory, disk: i.disk, dir: i.dir })),
    };
  }

  // Polecenie dla terminala SSH do maszyny atakującej.
  terminalCommand() {
    return { file: findBin('limactl'), args: ['shell', '--workdir', '/home/student', lab('attacker')] };
  }
}

module.exports = { Lab, OWNER };
