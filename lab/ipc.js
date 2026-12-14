'use strict';
// Most między orkiestratorem a oknem: IPC, terminal (node-pty), zadania, sprzątanie przy wyjściu.
const { app, ipcMain, dialog, powerMonitor, shell, nativeTheme, clipboard, Menu, BrowserWindow, Notification } = require('electron');
const fs = require('fs');
const path = require('path');
const pty = require('node-pty');
const { Lab } = require('./orchestrator');
const { Store } = require('./store');
const { Settings } = require('./settings');
const { UNLOCK_SHARE } = require('./map');
const placement = require('./placement');
const badges = require('./badges');
const reminder = require('./reminder');

const RELEASES = 'https://api.github.com/repos/RobertBudnik/try_hack_me_for_beginners/releases/latest';
const newer = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };
const { openSites, closeSites, siteUrls } = require('./browser');

const unpacked = (p) => p.replace('app.asar', 'app.asar.unpacked'); // limactl nie czyta z asar

module.exports = function registerLab() {
  const lab = new Lab({ scenarioDir: unpacked(path.join(__dirname, 'scenarios', 'poligon')) });
  const store = new Store(lab.dataDir);
  const settings = new Settings(lab.dataDir, app.getLocale());
  const applySettings = () => {
    lab.lang = settings.data.lang;
    lab.sessionMs = settings.data.sessionHours * 60 * 60 * 1000;
    nativeTheme.themeSource = settings.data.theme;
  };
  applySettings();
  // Kliknięcie w przypomnienie: pokaż okno (na macOS mogło zostać zamknięte).
  reminder.start({ store, settings, Notification, onClick: () => {
    const w = BrowserWindow.getAllWindows()[0];
    if (w) { if (w.isMinimized()) w.restore(); w.show(); w.focus(); } else app.emit('activate');
  } });
  const terms = new Map(); // id karty -> proces terminala
  let logLines = [];

  const send = (channel, data) => BrowserWindow.getAllWindows().forEach((w) => w.webContents.send(channel, data));
  const closeTerm = (id) => {
    for (const [k, t] of terms) if (id === undefined || k === id) { terms.delete(k); t.kill(); }
  };
  lab.on('log', (l) => { logLines = [...logLines, l].slice(-200); send('lab:log', l); });
  lab.on('change', () => {
    if (lab.phase !== 'running') { closeTerm(); closeSites(); }
    else openSites(lab).then(() => send('lab:change')).catch((e) => send('lab:log', e.message));
    send('lab:change');
  });
  app.on('will-quit', closeSites);

  const state = () => ({ phase: lab.phase, preparing: lab.preparing, socBusy: !!lab.socBusy, error: lab.error, session: lab.readSession(), log: logLines, sites: siteUrls() });

  // Konta: błędy walidacji wracają jako tekst, żeby pokazać je w formularzu.
  const account = () => ({ profile: store.profile(), paths: store.content(settings.data.lang), unlockShare: UNLOCK_SHARE, badgeDefs: badges.list(settings.data.lang), settings: settings.data, version: app.getVersion() });
  const attempt = (fn) => { try { fn(); return account(); } catch (e) { return { error: e.message }; } };
  ipcMain.handle('user:get', account);
  ipcMain.handle('user:register', (_e, name, pass, tier) => attempt(() => store.register(name, pass, tier)));
  ipcMain.handle('user:login', (_e, name, pass) => attempt(() => store.login(name, pass)));
  ipcMain.handle('user:logout', () => attempt(() => store.logout()));
  ipcMain.handle('user:hint', (_e, id) => attempt(() => store.hint(id)));
  ipcMain.handle('user:answer', (_e, id, text) => ({ ...store.answer(id, text), ...account() }));
  ipcMain.handle('user:leaderboard', () => store.leaderboard());
  ipcMain.on('user:activity', () => { if (lab.phase === 'running') store.activity(); });
  ipcMain.handle('user:password', (_e, oldPass, newPass) => attempt(() => store.changePassword(oldPass, newPass)));
  ipcMain.handle('user:delete', (_e, pass) => attempt(() => store.deleteAccount(pass)));
  ipcMain.handle('placement:get', () => placement.questions(settings.data.lang));
  ipcMain.handle('placement:submit', (_e, answers) => {
    const result = placement.grade(answers, settings.data.lang);
    if (result.passed) store.skip('podstawy');
    return { ...result, ...account() };
  });
  ipcMain.handle('user:onboarded', () => attempt(() => store.onboarded()));
  // Bez zwracania całego konta: okno zapisuje w trakcie pisania i nie powinno się przerysować.
  ipcMain.handle('user:note', (_e, roomId, text) => { try { store.note(roomId, text); return { ok: true }; } catch (e) { return { error: e.message }; } });
  ipcMain.handle('user:import', async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog({ filters: [{ name: 'JSON', extensions: ['json'] }], properties: ['openFile'] });
    if (canceled) return account();
    return attempt(() => store.importData(JSON.parse(fs.readFileSync(filePaths[0], 'utf8'))));
  });
  ipcMain.handle('settings:set', (_e, patch) => { settings.set(patch); applySettings(); return account(); });
  ipcMain.handle('app:update', async () => {
    try {
      const res = await fetch(RELEASES, { headers: { Accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(5000) });
      if (!res.ok) return null;
      const { tag_name: tag, html_url: url } = await res.json();
      return newer(String(tag).replace(/^v/, ''), app.getVersion()) ? { version: String(tag).replace(/^v/, ''), url } : null;
    } catch { return null; } // brak internetu: bez komunikatu
  });
  ipcMain.handle('app:open', (_e, url) => { if (/^https:\/\/github\.com\/RobertBudnik\//.test(url)) shell.openExternal(url); });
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
  ipcMain.handle('lab:soc', async () => {
    try { await lab.enableSoc(); } catch (e) { send('lab:log', e.message); }
    send('lab:change');
    return state();
  });
  ipcMain.handle('lab:extend', () => { try { lab.extend(); } catch (e) { lab.error = e.message; } return state(); });
  ipcMain.handle('lab:repair', async (_e, full) => {
    logLines = [];
    try { await lab.repair(!!full); } catch (e) { lab.error = e.message; send('lab:log', e.message); }
    send('lab:change');
    return state();
  });
  ipcMain.handle('lab:disk', () => lab.diskUsage().catch(() => null));
  ipcMain.handle('lab:removeAll', async () => {
    closeTerm();
    try { await lab.removeAll(); } catch (e) { lab.error = e.message; }
    send('lab:change');
    return state();
  });
  ipcMain.handle('lab:destroy', async () => {
    closeTerm();
    try { await lab.destroy(); } catch (e) { lab.error = e.message; }
    send('lab:change');
    return state();
  });
  ipcMain.handle('term:open', (_e, id, cols, rows) => {
    if (lab.phase !== 'running' || typeof id !== 'number') return false;
    closeTerm(id);
    if (terms.size >= 4) return false;
    const { file, args } = lab.terminalCommand();
    const t = pty.spawn(file, args, {
      name: 'xterm-256color', cols, rows, cwd: app.getPath('home'),
      env: { ...process.env, PATH: `/opt/homebrew/bin:/usr/local/bin:${process.env.PATH}`, LANG: 'C.UTF-8' },
    });
    terms.set(id, t);
    t.onData((d) => { if (terms.get(id) === t) send('term:data', { id, d }); });
    t.onExit(() => { if (terms.get(id) === t) { terms.delete(id); send('term:exit', id); } });
    return true;
  });
  ipcMain.on('term:input', (_e, id, data) => terms.get(id)?.write(String(data)));
  ipcMain.on('term:resize', (_e, id, cols, rows) => { if (cols > 0 && rows > 0) terms.get(id)?.resize(cols, rows); });
  ipcMain.on('term:close', (_e, id) => closeTerm(id));
  ipcMain.handle('clip:read', () => clipboard.readText());
  ipcMain.handle('clip:write', (_e, text) => { clipboard.writeText(String(text)); });
  // Menu pod prawym przyciskiem w terminalu; zwraca wybraną akcję.
  ipcMain.handle('term:menu', (e, labels, canCopy) => new Promise((resolve) => {
    let picked = null;
    const item = (key, extra = {}) => ({ label: labels[key], click: () => { picked = key; }, ...extra });
    Menu.buildFromTemplate([item('copy', { enabled: !!canCopy }), item('paste'), { type: 'separator' }, item('selectAll'), item('find'), item('clear')])
      .popup({ window: BrowserWindow.fromWebContents(e.sender), callback: () => resolve(picked) });
  }));

  // Po uśpieniu Maca licznik trzeba przeliczyć od nowa.
  powerMonitor.on('resume', () => { const s = lab.readSession(); if (s && lab.phase === 'running') lab.arm(s.expiresAt); });

  let quitting = false;
  app.on('before-quit', (e) => {
    if (quitting || (lab.phase === 'idle' && !lab.readSession())) return;
    e.preventDefault();
    const [message, detail, button] = lab.m(lab.preparing ? 'quitBuild' : 'quitLab');
    const choice = dialog.showMessageBoxSync({ type: 'question', buttons: [button, lab.m('cancel')], defaultId: 0, cancelId: 1, message, detail });
    if (choice !== 0) return;
    closeTerm();
    lab.destroy()
      .then(() => { quitting = true; app.quit(); })
      .catch((err) => dialog.showErrorBox(lab.m('cleanupFail'), err.message));
  });

  // Po starcie: posprzątaj po awarii, a na nowym komputerze buduj maszyny w tle.
  lab.recover()
    .then(() => lab.preflight())
    .then((pre) => { if (!process.env.ROOTLAB_NO_PREPARE && pre.ok && !(pre.built && pre.limactl) && lab.phase === 'idle') lab.prepare().catch(() => send('lab:change')); })
    .catch((e) => { lab.error = e.message; send('lab:change'); });
};
