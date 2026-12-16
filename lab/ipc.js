'use strict';
// The bridge between the orchestrator and the window: IPC, the terminal (node-pty), tasks, cleanup on exit.
const { app, ipcMain, dialog, powerMonitor, shell, nativeTheme, clipboard, Menu, BrowserWindow, Notification } = require('electron');
const fs = require('fs');
const path = require('path');
const pty = require('node-pty');
const { Lab } = require('./orchestrator');
const { Store, rankOf } = require('./store');
const { Settings } = require('./settings');
const { UNLOCK_SHARE } = require('./map');
const placement = require('./placement');
const badges = require('./badges');
const reminder = require('./reminder');
const { Cloud } = require('./cloud');

const updater = require('./updater');
const { openSites, closeSites, siteUrls } = require('./browser');

const unpacked = (p) => p.replace('app.asar', 'app.asar.unpacked'); // limactl cannot read from asar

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
  // Click on the reminder: show the window (on macOS it may have been closed).
  reminder.start({ store, settings, Notification, onClick: () => {
    const w = BrowserWindow.getAllWindows()[0];
    if (w) { if (w.isMinimized()) w.restore(); w.show(); w.focus(); } else app.emit('activate');
  } });
  // Global leaderboard: send after XP changes (with a delay), read when the leaderboard screen opens.
  const cloud = new Cloud();
  let syncTimer = null;
  // One operation at a time: parallel requests could create two identities for one account.
  let queue = Promise.resolve();
  const inTurn = (fn) => { const p = queue.then(fn); queue = p.catch(() => {}); return p; };
  // u is the account for which the operation started; someone may have switched accounts since then.
  const keepIdentity = (u, identity) => { if (u.cloud && identity) store.setCloud({ ...u.cloud, ...identity }, u); };
  const pushNow = async () => {
    const u = store.user;
    if (!cloud.configured || !u?.cloud?.joined) return;
    const row = store.globalRow();
    // Save the identity first: the refresh token works only once, and the sending itself may fail.
    keepIdentity(u, (await cloud.session(u.cloud)).identity);
    await cloud.push(u.cloud, row);
  };
  const pushGlobal = () => inTurn(pushNow);
  const syncSoon = () => { clearTimeout(syncTimer); syncTimer = setTimeout(() => pushGlobal().catch(() => {}), 3000); };
  const globalView = async () => {
    const c = store.cloud;
    if (!cloud.configured) return { configured: false };
    if (!c?.joined) return { configured: true, joined: false };
    try {
      const data = await inTurn(async () => {
        const u = store.user;
        await pushNow();
        const seen = await cloud.view(u.cloud);
        keepIdentity(u, seen.identity);
        return seen.data;
      });
      const top = Array.isArray(data?.top) ? data.top : [];
      const meId = data?.me?.id;
      const rows = top.map((r) => ({ name: r.nick, xp: r.xp, pos: 1 + top.findIndex((o) => o.xp === r.xp), rank: rankOf(r.xp), me: r.id === meId }));
      const me = data?.me ? { name: data.me.nick, xp: data.me.xp, pos: data.me.pos, rank: rankOf(data.me.xp), me: true } : null;
      return { configured: true, joined: true, rows, me, total: Number(data?.total) || 0 };
    } catch (e) { return { configured: true, joined: true, error: e.message }; }
  };
  const terms = new Map(); // tab id -> terminal process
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

  // Accounts: validation errors come back as text, so that the form can show them.
  const account = () => ({ profile: store.profile(), paths: store.content(settings.data.lang), unlockShare: UNLOCK_SHARE, badgeDefs: badges.list(settings.data.lang), settings: settings.data, version: app.getVersion() });
  const attempt = (fn) => { try { fn(); return account(); } catch (e) { return { error: e.message }; } };
  ipcMain.handle('user:get', account);
  ipcMain.handle('user:register', (_e, name, pass, tier) => attempt(() => store.register(name, pass, tier)));
  ipcMain.handle('user:login', (_e, name, pass) => { const r = attempt(() => store.login(name, pass)); syncSoon(); return r; });
  ipcMain.handle('user:logout', () => attempt(() => store.logout()));
  ipcMain.handle('user:hint', (_e, id) => attempt(() => store.hint(id)));
  ipcMain.handle('user:answer', (_e, id, text) => { const r = store.answer(id, text); if (r.xp) syncSoon(); return { ...r, ...account() }; });
  ipcMain.handle('user:leaderboard', async () => ({ local: store.leaderboard(), global: await globalView() }));
  ipcMain.handle('user:global', async (_e, on) => {
    if (!store.user || !cloud.configured) return { error: 'cloudOff' };
    const u = store.user;
    try {
      if (on) { store.setCloud({ ...u.cloud, joined: true }, u); await pushGlobal(); }
      else await inTurn(async () => { await cloud.remove(u.cloud); store.setCloud(null, u); });
      return { ok: true };
    } catch (e) {
      if (on) store.setCloud({ ...u.cloud, joined: false }, u);
      return { error: e.message };
    }
  });
  ipcMain.on('user:activity', () => { if (lab.phase === 'running') store.activity(); });
  ipcMain.handle('user:password', (_e, oldPass, newPass) => attempt(() => store.changePassword(oldPass, newPass)));
  ipcMain.handle('user:delete', (_e, pass) => {
    const c = store.cloud;
    const r = attempt(() => store.deleteAccount(pass));
    if (!r.error && c?.id && cloud.configured) inTurn(() => cloud.remove(c)).catch(() => {}); // also remove the entry from the global leaderboard
    return r;
  });
  ipcMain.handle('placement:get', () => placement.questions(settings.data.lang));
  ipcMain.handle('placement:submit', (_e, answers) => {
    const result = placement.grade(answers, settings.data.lang);
    if (result.passed) store.skip('podstawy');
    return { ...result, ...account() };
  });
  ipcMain.handle('user:onboarded', () => attempt(() => store.onboarded()));
  // Do not return the whole account: the window saves while the user types and should not be drawn again.
  ipcMain.handle('user:note', (_e, roomId, text) => { try { store.note(roomId, text); return { ok: true }; } catch (e) { return { error: e.message }; } });
  ipcMain.handle('user:import', async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog({ filters: [{ name: 'JSON', extensions: ['json'] }], properties: ['openFile'] });
    if (canceled) return account();
    const r = attempt(() => store.importData(JSON.parse(fs.readFileSync(filePaths[0], 'utf8'))));
    syncSoon();
    return r;
  });
  ipcMain.handle('settings:set', (_e, patch) => { settings.set(patch); applySettings(); return account(); });
  ipcMain.handle('app:update', async () => {
    try { return await updater.check(); } catch { return null; } // no internet: no message
  });
  ipcMain.handle('app:updateDownload', async () => {
    try { return { version: await updater.download((pct) => send('app:updateProgress', pct)) }; } catch (e) { return { error: e.message }; }
  });
  ipcMain.handle('app:updateRestart', () => updater.restart());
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
  // The right-click menu in the terminal; returns the chosen action.
  ipcMain.handle('term:menu', (e, labels, canCopy) => new Promise((resolve) => {
    let picked = null;
    const item = (key, extra = {}) => ({ label: labels[key], click: () => { picked = key; }, ...extra });
    Menu.buildFromTemplate([item('copy', { enabled: !!canCopy }), item('paste'), { type: 'separator' }, item('selectAll'), item('find'), item('clear')])
      .popup({ window: BrowserWindow.fromWebContents(e.sender), callback: () => resolve(picked) });
  }));

  // After the Mac wakes up, the timer has to be calculated again.
  powerMonitor.on('resume', () => { const s = lab.readSession(); if (s && lab.phase === 'running') lab.arm(s.expiresAt); });

  let quitting = false;
  app.on('before-quit', (e) => {
    if (quitting || (lab.phase === 'idle' && !lab.readSession())) return;
    e.preventDefault();
    const [message, detail, button] = lab.m(lab.preparing ? 'quitBuild' : 'quitLab');
    const choice = dialog.showMessageBoxSync({ type: 'question', buttons: [button, lab.m('cancel')], defaultId: 0, cancelId: 1, message, detail });
    if (choice !== 0) { updater.cancelRestart(); return; }
    closeTerm();
    lab.destroy()
      .then(() => { quitting = true; app.quit(); })
      .catch((err) => dialog.showErrorBox(lab.m('cleanupFail'), err.message));
  });

  // After the start: clean up after a crash, and on a new computer build the machines in the background.
  lab.recover()
    .then(() => lab.preflight())
    .then((pre) => { if (!process.env.ROOTLAB_NO_PREPARE && pre.ok && !(pre.built && pre.limactl) && lab.phase === 'idle') lab.prepare().catch(() => send('lab:change')); })
    .catch((e) => { lab.error = e.message; send('lab:change'); });
};
