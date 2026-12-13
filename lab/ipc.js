'use strict';
// Most między orkiestratorem a oknem: IPC, terminal (node-pty), zadania, sprzątanie przy wyjściu.
const { app, ipcMain, dialog, powerMonitor, shell, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');
const pty = require('node-pty');
const { Lab } = require('./orchestrator');
const { Store } = require('./store');
const { openSites, closeSites, siteUrls } = require('./browser');

const unpacked = (p) => p.replace('app.asar', 'app.asar.unpacked'); // limactl nie czyta z asar

module.exports = function registerLab() {
  const lab = new Lab({ scenarioDir: unpacked(path.join(__dirname, 'scenarios', 'poligon')) });
  const store = new Store(lab.dataDir);
  let term = null;
  let logLines = [];

  const send = (channel, data) => BrowserWindow.getAllWindows().forEach((w) => w.webContents.send(channel, data));
  const closeTerm = () => { const t = term; term = null; t?.kill(); };
  lab.on('log', (l) => { logLines = [...logLines, l].slice(-200); send('lab:log', l); });
  lab.on('change', () => {
    if (lab.phase !== 'running') { closeTerm(); closeSites(); }
    else openSites(lab).then(() => send('lab:change')).catch((e) => send('lab:log', e.message));
    send('lab:change');
  });
  app.on('will-quit', closeSites);

  const state = () => ({ phase: lab.phase, error: lab.error, session: lab.readSession(), log: logLines, sites: siteUrls() });

  // Konta: błędy walidacji wracają jako tekst, żeby pokazać je w formularzu.
  const account = () => ({ profile: store.profile(), paths: store.content() });
  const attempt = (fn) => { try { fn(); return account(); } catch (e) { return { error: e.message }; } };
  ipcMain.handle('user:get', account);
  ipcMain.handle('user:register', (_e, name, pass, tier) => attempt(() => store.register(name, pass, tier)));
  ipcMain.handle('user:login', (_e, name, pass) => attempt(() => store.login(name, pass)));
  ipcMain.handle('user:logout', () => attempt(() => store.logout()));
  ipcMain.handle('user:hint', (_e, id) => attempt(() => store.hint(id)));
  ipcMain.handle('user:answer', (_e, id, text) => ({ ...store.answer(id, text), ...account() }));
  ipcMain.handle('user:leaderboard', () => store.leaderboard());
  ipcMain.handle('user:export', async () => {
    const data = store.exportData();
    if (!data) return false;
    const { canceled, filePath } = await dialog.showSaveDialog({ defaultPath: `profil-${data.name}.json` });
    if (canceled) return false;
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2));
    return true;
  });
  ipcMain.handle('lab:browser', async (_e, port) => {
    try {
      const url = (await openSites(lab))?.[port];
      if (url) await shell.openExternal(url);
      return null;
    } catch (e) { return e.message; }
  });
  ipcMain.handle('lab:state', state);
  ipcMain.handle('lab:preflight', () => lab.preflight());
  ipcMain.handle('lab:start', async () => {
    logLines = [];
    try { await lab.start(); } catch (e) { send('lab:log', e.message); }
    return state();
  });
  ipcMain.handle('lab:extend', () => { lab.extend(); return state(); });
  ipcMain.handle('lab:destroy', async () => {
    closeTerm();
    try { await lab.destroy(); } catch (e) { lab.error = e.message; }
    send('lab:change');
    return state();
  });
  ipcMain.handle('term:open', (_e, cols, rows) => {
    if (lab.phase !== 'running') return false;
    closeTerm();
    const { file, args } = lab.terminalCommand();
    const t = pty.spawn(file, args, {
      name: 'xterm-256color', cols, rows, cwd: app.getPath('home'),
      env: { ...process.env, PATH: `/opt/homebrew/bin:/usr/local/bin:${process.env.PATH}`, LANG: 'C.UTF-8' },
    });
    term = t;
    t.onData((d) => { if (term === t) send('term:data', d); });
    t.onExit(() => { if (term === t) { term = null; send('term:exit'); } });
    return true;
  });
  ipcMain.on('term:input', (_e, data) => term?.write(String(data)));
  ipcMain.on('term:resize', (_e, cols, rows) => { if (cols > 0 && rows > 0) term?.resize(cols, rows); });

  // Po uśpieniu Maca licznik trzeba przeliczyć od nowa.
  powerMonitor.on('resume', () => { const s = lab.readSession(); if (s && lab.phase === 'running') lab.arm(s.expiresAt); });

  let quitting = false;
  app.on('before-quit', (e) => {
    if (quitting || (lab.phase === 'idle' && !lab.readSession())) return;
    e.preventDefault();
    const choice = dialog.showMessageBoxSync({
      type: 'question', buttons: ['Zakończ lab i usuń', 'Anuluj'], defaultId: 0, cancelId: 1,
      message: 'Laboratorium jest aktywne.', detail: 'Przed zamknięciem usunę maszyny robocze. Obrazy bazowe zostaną.',
    });
    if (choice !== 0) return;
    closeTerm();
    lab.destroy()
      .then(() => { quitting = true; app.quit(); })
      .catch((err) => dialog.showErrorBox('Sprzątanie nie powiodło się', err.message));
  });

  lab.recover().catch((e) => { lab.error = e.message; send('lab:change'); });
};
