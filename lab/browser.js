'use strict';
// "Przeglądarka labu": tunel SSH przez maszynę atakującą, słucha tylko na 127.0.0.1.
const { BrowserWindow, session } = require('electron');
const { spawn } = require('child_process');
const net = require('net');
const path = require('path');

const open = new Set();

const freePort = () => new Promise((resolve, reject) => {
  const s = net.createServer().once('error', reject).listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)); });
});
const listening = (port) => new Promise((resolve) => {
  const s = net.connect(port, '127.0.0.1').once('connect', () => { s.destroy(); resolve(true); }).once('error', () => resolve(false));
});

async function openBrowser(lab, targetPort) {
  if (![80, 8000].includes(targetPort) || lab.phase !== 'running') return;
  const inst = await lab.find('pa-lab-attacker');
  const ip = lab.readSession()?.targetIp;
  if (!inst || !ip) return;
  const port = await freePort();
  const ssh = spawn('/usr/bin/ssh', ['-F', path.join(inst.dir, 'ssh.config'), '-o', 'ControlMaster=no', '-o', 'ControlPath=none',
    '-o', 'ExitOnForwardFailure=yes', '-N', '-L', `127.0.0.1:${port}:${ip}:${targetPort}`, `lima-${inst.name}`], { stdio: 'ignore' });
  let up = false;
  for (let i = 0; i < 50 && !up && ssh.exitCode === null; i++) {
    await new Promise((r) => setTimeout(r, 100));
    up = await listening(port);
  }
  if (!up) { ssh.kill(); throw new Error('Nie udało się otworzyć tunelu do laboratorium.'); }

  const origin = `http://127.0.0.1:${port}`;
  const partition = `lab-${port}`; // osobne ciasteczka, bez dostępu do reszty aplikacji i internetu
  session.fromPartition(partition).webRequest.onBeforeRequest((d, cb) => cb({ cancel: !d.url.startsWith(`${origin}/`) && !d.url.startsWith('devtools:') }));
  const win = new BrowserWindow({ width: 1100, height: 780, title: `Przeglądarka labu - cel ${ip}:${targetPort}`, webPreferences: { partition, sandbox: true, contextIsolation: true } });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.on('page-title-updated', (e) => e.preventDefault());
  const entry = { win, ssh };
  open.add(entry);
  win.on('closed', () => { ssh.kill(); open.delete(entry); });
  win.loadURL(`${origin}/`);
}

function closeBrowsers() {
  for (const { win, ssh } of open) { ssh.kill(); if (!win.isDestroyed()) win.destroy(); }
  open.clear();
}

module.exports = { openBrowser, closeBrowsers };
