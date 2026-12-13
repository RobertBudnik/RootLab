'use strict';
// Strony celu w zwykłej przeglądarce na tym Macu: tunel SSH przez maszynę atakującą.
// Słucha wyłącznie na 127.0.0.1, więc z sieci lokalnej nie da się tu dostać.
const { spawn } = require('child_process');
const net = require('net');
const path = require('path');

// Port 80 na 127.0.0.1 wymaga uprawnień administratora, stąd 8080 dla DVWA.
const SITES = [{ target: 8000, local: 8000 }, { target: 80, local: 8080 }];

let tunnel = null, urls = null, pending = null;

const listenOn = (port) => new Promise((resolve) => {
  const s = net.createServer().once('error', () => resolve(0)).listen(port, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); });
});
const listening = (port) => new Promise((resolve) => {
  const s = net.connect(port, '127.0.0.1').once('connect', () => { s.destroy(); resolve(true); }).once('error', () => resolve(false));
});

async function start(lab) {
  const inst = await lab.find('pa-lab-attacker');
  const ip = lab.readSession()?.targetIp;
  if (!inst || !ip) return null;
  const sites = [];
  for (const s of SITES) sites.push({ ...s, local: (await listenOn(s.local)) || (await listenOn(0)) });
  const ssh = spawn('/usr/bin/ssh', ['-F', path.join(inst.dir, 'ssh.config'), '-o', 'ControlMaster=no', '-o', 'ControlPath=none',
    '-o', 'ExitOnForwardFailure=yes', '-N', ...sites.flatMap((s) => ['-L', `127.0.0.1:${s.local}:${ip}:${s.target}`]), `lima-${inst.name}`], { stdio: 'ignore' });
  tunnel = ssh;
  ssh.on('exit', () => { if (tunnel === ssh) { tunnel = null; urls = null; } });
  let up = false;
  for (let i = 0; i < 50 && !up && ssh.exitCode === null; i++) {
    await new Promise((r) => setTimeout(r, 100));
    up = await listening(sites[sites.length - 1].local);
  }
  if (!up || tunnel !== ssh) { ssh.kill(); throw new Error('Nie udało się otworzyć tunelu do laboratorium.'); }
  urls = Object.fromEntries(sites.map((s) => [s.target, `http://127.0.0.1:${s.local}/`]));
  return urls;
}

// Zwraca adresy { port celu: url }, a gdy trzeba, najpierw otwiera tunel.
function openSites(lab) {
  if (urls) return Promise.resolve(urls);
  if (lab.phase !== 'running') return Promise.resolve(null);
  pending ||= start(lab).finally(() => { pending = null; });
  return pending;
}

function closeSites() {
  const ssh = tunnel;
  tunnel = null; urls = null;
  ssh?.kill();
}

const siteUrls = () => urls;

module.exports = { openSites, closeSites, siteUrls };
