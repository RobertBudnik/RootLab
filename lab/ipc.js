'use strict';
// The bridge between the orchestrator and the window: IPC, the terminal (node-pty), tasks, cleanup on exit.
const { app, ipcMain, safeStorage, dialog, powerMonitor, shell, nativeTheme, clipboard, Menu, BrowserWindow, Notification, net, session } = require('electron');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const pty = require('node-pty');
const { Lab } = require('./orchestrator');
const { Progress, rankOf } = require('./store');
const { Settings } = require('./settings');
const { UNLOCK_SHARE } = require('./map');
const placement = require('./placement');
const badges = require('./badges');
const reminder = require('./reminder');
const { Cloud } = require('./cloud');
const { Auth, Offline } = require('./auth');
const { weakReason } = require('../src/password');

const updater = require('./updater');
const { openSites, closeSites, siteUrls } = require('./browser');

const unpacked = (p) => p.replace('app.asar', 'app.asar.unpacked'); // limactl cannot read from asar

module.exports = function registerLab() {
  // Only the app's own page, in the main frame, may call the main process. Anything else
  // (another frame, a page that got loaded by mistake) is refused.
  const PAGE = pathToFileURL(path.join(__dirname, '..', 'src', 'index.html')).href;
  const trusted = (e) => e.senderFrame === e.sender.mainFrame && String(e.senderFrame?.url || '').split(/[?#]/)[0] === PAGE;
  const handle = (channel, fn) => ipcMain.handle(channel, (e, ...args) => {
    if (!trusted(e)) throw new Error('untrusted-sender');
    return fn(e, ...args);
  });
  const on = (channel, fn) => ipcMain.on(channel, (e, ...args) => { if (trusted(e)) fn(e, ...args); });
  // Requests go through Chromium, which knows the proxy and the certificates set in macOS (schools, companies).
  const fetchImpl = (url, opts) => net.fetch(url, { cache: 'no-store', credentials: 'omit', ...opts });
  const lab = new Lab({
    scenarioDir: unpacked(path.join(__dirname, 'scenarios', 'poligon')),
    fetchImpl,
    resolveProxy: (url) => session.defaultSession.resolveProxy(url),
  });
  const store = new Progress(lab.dataDir);
  const auth = new Auth({ dir: lab.dataDir, safe: safeStorage, fetchImpl });
  const settings = new Settings(lab.dataDir, app.getLocale());
  const applySettings = () => {
    lab.lang = settings.data.lang;
    lab.sessionMs = settings.data.sessionHours * 60 * 60 * 1000;
    nativeTheme.themeSource = settings.data.theme;
  };
  applySettings();
  // Click on the reminder: show the window (on macOS it may have been closed).
  const showWindow = () => {
    const w = BrowserWindow.getAllWindows()[0];
    if (w) { if (w.isMinimized()) w.restore(); w.show(); w.focus(); } else app.emit('activate');
  };
  reminder.start({ store, settings, Notification, onClick: showWindow });
  // The lab ends soon. The window has its own bar; the notification is for someone who is in another app.
  const notify = ([title, body]) => {
    if (BrowserWindow.getFocusedWindow() || !Notification.isSupported()) return;
    const n = new Notification({ title, body });
    n.on('click', showWindow);
    n.show();
  };
  lab.on('warn', (min) => notify(lab.m('ending', min)));
  // Cloud: the signed-in user's private progress and their public leaderboard row.
  // Local-first: progress is read/written locally and queued; this layer pushes it up
  // and reconciles with the cloud when the connection is available.
  const cloud = new Cloud({ fetchImpl });
  let syncTimer = null;
  let syncState = 'idle'; // idle | syncing | synced | offline | error
  const emitSync = (s) => { syncState = s; send('lab:sync', s); };
  // One cloud operation at a time, so a push and a read never race over the token.
  let queue = Promise.resolve();
  const inTurn = (fn) => { const p = queue.then(fn); queue = p.catch(() => {}); return p; };

  // Pull the cloud row, merge it into local progress (deterministic, non-destructive),
  // push the result back. Assumes a connection; throws Offline / errors to the caller.
  // NOT wrapped in inTurn — callers that need serialising wrap it themselves.
  const reconcile = async (user) => {
    const token = await auth.token();
    const row = await cloud.loadProgress(token, user.id);
    store.merge(user, row);
    const pushed = store.updatedAt;
    await cloud.saveProgress(token, user.id, store.snapshot());
    // A task solved while the push was on its way stays queued for the next one.
    if (store.updatedAt === pushed) { store.queued = false; store.dirty = false; store.save(); }
    // Outside the leaderboard the row is removed; repeated at every sync, so an offline choice is not lost.
    if (settings.data.ranking) await cloud.pushRanking(token, user.id, store.globalRow());
    else await cloud.leaveRanking(token, user.id);
  };
  // Load a freshly signed-in user into memory and reconcile with the cloud.
  const loadProgress = async (user) => { await reconcile(user); emitSync('synced'); };

  // The server ended the session. Progress stays on this Mac; the window asks for a new sign-in,
  // and signing in to the same account merges it.
  const expired = () => { emitSync('error'); send('auth:expired', account({ stage: 'login' })); };

  // Background sync: updates the indicator, never throws. Used after local changes and on
  // the reconnect retry timer.
  const sync = () => inTurn(async () => {
    if (!store.user || store.guest || !cloud.configured || !auth.saved) return; // a guest's progress stays on this Mac
    emitSync('syncing');
    const before = JSON.stringify(store.snapshot()), email = auth.user?.email;
    try {
      await reconcile({ id: store.user.id, nick: store.user.name });
      emitSync('synced');
      // The merge changed local data, or the session came back and the e-mail address is known now.
      if (JSON.stringify(store.snapshot()) !== before || auth.user?.email !== email) send('user:refresh', account());
    } catch (e) {
      if (e.message === 'noSession') expired();
      else emitSync(e instanceof Offline ? 'offline' : 'error');
    }
  });
  const syncSoon = () => { clearTimeout(syncTimer); syncTimer = setTimeout(() => sync(), 1500); };
  // Retry on a timer so changes made offline reach the cloud when the connection returns.
  const retry = setInterval(() => { if (store.user && (store.queued || syncState === 'offline' || syncState === 'error')) sync(); }, 30000);
  retry.unref?.();

  // The global leaderboard, tied to the authenticated user and their nick. Needs a
  // connection (it shows other players); offline it reports so.
  const globalView = async () => {
    if (store.guest) return { guest: true };
    if (!cloud.configured) return { configured: false };
    await sync(); // push our latest score first so "me" is current
    try {
      const data = await inTurn(async () => cloud.view(await auth.token()));
      const top = Array.isArray(data?.top) ? data.top : [];
      const meId = data?.me?.id;
      const rows = top.map((r) => ({ name: r.nick, xp: r.xp, pos: 1 + top.findIndex((o) => o.xp === r.xp), rank: rankOf(r.xp), me: r.id === meId }));
      const me = data?.me ? { name: data.me.nick, xp: data.me.xp, pos: data.me.pos, rank: rankOf(data.me.xp), me: true } : null;
      return { configured: true, joined: settings.data.ranking, rows, me, total: Number(data?.total) || 0, sync: syncState };
    } catch (e) { return { configured: true, error: e instanceof Offline ? 'offline' : e.message, sync: syncState }; }
  };

  // Turn an Auth/Cloud error into a short key the window maps to a message.
  const authError = (e) => {
    if (e instanceof Offline) return 'offline';
    const c = String(e.code || '').toLowerCase(), m = String(e.message || '').toLowerCase();
    if (c.includes('already') || m.includes('already registered') || m.includes('already been registered')) return 'emailTaken';
    if (c.includes('email_not_confirmed') || m.includes('not confirmed')) return 'notConfirmed';
    if (c.includes('invalid_credentials') || m.includes('invalid login')) return 'badLogin';
    if (c.includes('otp_expired') || (m.includes('token') && (m.includes('expired') || m.includes('invalid')))) return 'badCode';
    if (c.includes('rate') || m.includes('rate limit') || m.includes('security purposes')) return 'tooMany';
    if (c.includes('same_password')) return 'samePass';
    if (c.includes('weak_password')) return 'passShort';
    if (m === 'nosession') { expired(); return 'noSession'; }
    if (m === 'badpass') return 'badPass';
    return e.message || 'authFail';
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

  const state = () => ({ phase: lab.phase, preparing: lab.preparing, step: lab.step, socBusy: !!lab.socBusy, error: lab.error, session: lab.readSession(), log: logLines, sites: siteUrls() });

  // The whole screen payload for the window. profile is null when nobody is signed in.
  const profile = () => (store.guest ? { ...store.profile(), name: settings.data.lang === 'en' ? 'Guest' : 'Gość', guest: true } : store.profile());
  const account = (extra = {}) => ({
    profile: profile(), paths: store.content(settings.data.lang), unlockShare: UNLOCK_SHARE,
    badgeDefs: badges.list(settings.data.lang), settings: settings.data, version: app.getVersion(),
    email: auth.user?.email || null, saveFailed: store.saveFailed, ...extra,
  });
  store.onSave = (failed) => send('store:save', failed); // the disk is full, or there is room again
  const attempt = (fn) => { try { fn(); return account(); } catch (e) { return { error: e.message }; } };
  handle('user:get', () => account());

  // --- Cloud authentication (Supabase Auth) ---
  // Decide the first screen. Local-first: a cached session plus a local progress cache
  // means we open straight into the app (works OFFLINE) and reconcile in the background.
  handle('auth:boot', async () => {
    // A guest. With a saved session as well, the last sign-in was cut off: finish it below.
    if (store.guest && !(auth.configured && auth.saved?.refresh)) return account({ stage: 'app', sync: 'idle' });
    if (!auth.configured) return account({ stage: 'unconfigured' });
    if (auth.saved?.refresh && store.hasCache && !store.guest) {
      sync(); // background; the window follows the sync indicator
      return account({ stage: 'app', sync: 'syncing' });
    }
    // No local cache yet (brand-new install, or progress cache missing): needs a connection.
    try {
      const user = await inTurn(() => auth.restore());
      if (!user) return account({ stage: store.guest ? 'app' : 'login' });
      await inTurn(() => loadProgress(user));
      return account({ stage: 'app' });
    } catch (e) {
      if (e instanceof Offline) return account({ stage: store.hasCache ? 'app' : 'offline', sync: 'offline' });
      return account({ stage: store.guest ? 'app' : 'login' });
    }
  });
  // Learning without an account. A later sign-up or sign-in takes this progress over (store.merge).
  handle('auth:guest', () => {
    if (!store.hasCache) store.loadGuest();
    return account({ stage: store.guest ? 'app' : 'login', sync: 'idle' });
  });
  handle('auth:sync', async () => { await sync(); return { sync: syncState }; });
  handle('auth:signup', async (_e, email, pass, nick, tier) => {
    nick = String(nick || '').trim();
    if (!/^[\p{L}\p{N}_-]{3,20}$/u.test(nick)) return { error: 'nickFormat' };
    const weak = weakReason(pass, { email, nick });
    if (weak) return { error: weak };
    try {
      if (await inTurn(() => cloud.nickTaken(nick))) return { error: 'nickTaken' };
      const res = await auth.signUp(String(email).trim(), pass, nick, tier);
      if (res.verify || res.created) return res;
      // The account exists from here on: after a lost connection the user signs in, not up again.
      try { await inTurn(() => loadProgress(res.user)); } catch (e) { if (e instanceof Offline) return { created: true }; throw e; }
      return account({ stage: 'app' });
    } catch (e) { return { error: authError(e) }; }
  });
  handle('auth:verify', async (_e, email, code) => {
    try {
      const res = await auth.verifySignup(String(email).trim(), String(code).trim());
      await inTurn(() => loadProgress(res.user));
      return account({ stage: 'app' });
    } catch (e) { return { error: authError(e) }; }
  });
  handle('auth:resend', async (_e, email) => {
    try { await auth.resend(String(email).trim()); return { ok: true }; } catch (e) { return { error: authError(e) }; }
  });
  handle('auth:signin', async (_e, email, pass) => {
    try {
      const res = await auth.signIn(String(email).trim(), pass);
      await inTurn(() => loadProgress(res.user));
      return account({ stage: 'app' });
    } catch (e) {
      const key = authError(e);
      if (key === 'notConfirmed') return { verify: true }; // send them to the code screen
      return { error: key };
    }
  });
  handle('auth:recover', async (_e, email) => {
    try { await auth.recover(String(email).trim()); return { ok: true }; } catch (e) { return { error: authError(e) }; }
  });
  handle('auth:reset', async (_e, email, code, pass) => {
    const weak = weakReason(pass, { email });
    if (weak) return { error: weak };
    try {
      const res = await auth.resetPassword(String(email).trim(), String(code).trim(), pass);
      await inTurn(() => loadProgress(res.user));
      return account({ stage: 'app' });
    } catch (e) { return { error: authError(e) }; }
  });
  // Signing out removes the progress from this Mac. When it could not be sent, the window asks first
  // and calls again with force = true.
  handle('auth:logout', async (_e, force) => {
    clearTimeout(syncTimer);
    if (force !== true) {
      await sync(); // push anything queued before clearing the local cache
      if (store.user && !store.guest && store.queued) return { unsynced: true };
    }
    await inTurn(async () => {
      try { await auth.signOut(); } catch { /* sign out locally anyway */ }
      store.clear();
    });
    emitSync('idle');
    return account({ stage: 'login' });
  });

  handle('user:hint', (_e, id) => { store.hint(id); syncSoon(); return account(); });
  handle('user:answer', (_e, id, text) => { const r = store.answer(id, text); if (store.dirty) syncSoon(); return { ...r, ...account() }; });
  handle('review:get', () => store.review(settings.data.lang));
  handle('review:answer', (_e, id, text) => { const r = store.reviewAnswer(id, text, settings.data.lang); if (store.dirty) syncSoon(); return { ...r, ...account() }; });
  handle('review:show', (_e, id) => { const r = store.reviewShow(id, settings.data.lang); if (store.dirty) syncSoon(); return { ...r, ...account() }; });
  handle('user:leaderboard', async () => ({ global: await globalView() }));
  on('user:activity', () => { if (lab.phase === 'running') { store.activity(); syncSoon(); } });
  handle('user:password', async (_e, oldPass, newPass) => {
    const weak = weakReason(newPass, { email: auth.user?.email, nick: store.user?.name });
    if (weak) return { error: weak };
    try { await inTurn(() => auth.changePassword(oldPass, newPass)); return { ok: true }; } catch (e) { return { error: authError(e) }; }
  });
  handle('user:delete', async (_e, pass) => {
    try {
      await inTurn(async () => { await auth.deleteAccount(pass); store.clear(); });
      clearTimeout(syncTimer);
      emitSync('idle');
      return account({ stage: 'login' });
    } catch (e) { return { error: authError(e) }; }
  });
  handle('placement:get', () => placement.questions(settings.data.lang));
  handle('placement:submit', (_e, answers) => {
    const result = placement.grade(answers, settings.data.lang);
    if (result.passed) { store.skip('podstawy'); syncSoon(); }
    return { ...result, ...account() };
  });
  handle('user:onboarded', () => { store.onboarded(); syncSoon(); return account(); });
  // Do not return the whole account: the window saves while the user types and should not be drawn again.
  handle('user:note', (_e, roomId, text) => { try { store.note(roomId, text); syncSoon(); return store.saveFailed ? { error: 'saveFailed' } : { ok: true }; } catch (e) { return { error: e.message }; } });
  handle('user:import', async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog({ filters: [{ name: 'JSON', extensions: ['json'] }], properties: ['openFile'] });
    if (canceled) return null;
    const r = attempt(() => {
      let data;
      try { data = JSON.parse(fs.readFileSync(filePaths[0], 'utf8')); } catch { throw new Error('badBackup'); }
      store.importData(data);
    });
    if (store.dirty) syncSoon();
    return r;
  });
  handle('settings:set', (_e, patch) => {
    const before = settings.data.ranking;
    settings.set(patch); applySettings();
    if (settings.data.ranking !== before) sync();
    return account();
  });
  handle('app:update', async () => {
    try { return await updater.check(); } catch { return null; } // no internet: no message
  });
  handle('app:updateDownload', async () => {
    try { return { version: await updater.download((pct) => send('app:updateProgress', pct)) }; } catch (e) { return { error: e.message }; }
  });
  handle('app:updateRestart', () => updater.restart());
  handle('app:open', (_e, url) => { if (/^https:\/\/github\.com\/RobertBudnik\//.test(url)) shell.openExternal(url); });
  // Returns null when the user cancels the dialog.
  handle('user:export', async () => {
    const data = store.exportData();
    if (!data) return null;
    const { canceled, filePath } = await dialog.showSaveDialog({ defaultPath: `profil-${data.name}.json` });
    if (canceled) return null;
    try { fs.writeFileSync(filePath, JSON.stringify(data, null, 2)); } catch { return { error: 'saveFail' }; }
    return { file: path.basename(filePath) };
  });
  handle('lab:browser', async (_e, port) => {
    try {
      const url = (await openSites(lab))?.[port];
      if (url) await shell.openExternal(url);
      return null;
    } catch (e) { return e.message; }
  });
  handle('lab:state', state);
  handle('lab:preflight', () => lab.preflight());
  // Builds the machines. Only after the user agreed to the download; the choice is remembered, so an
  // interrupted build goes on at the next start of the app.
  const prepareLab = async () => {
    await lab.prepare();
    if ((await lab.preflight()).built) notify(lab.m('preparedNote'));
  };
  handle('lab:prepare', async () => {
    settings.set({ labDownload: true });
    logLines = [];
    try { await prepareLab(); } catch (e) { send('lab:log', e.message); }
    send('lab:change');
    return state();
  });
  handle('lab:start', async () => {
    logLines = [];
    try { await lab.start(); } catch (e) { send('lab:log', e.message); }
    return state();
  });
  handle('lab:soc', async () => {
    try { await lab.enableSoc(); } catch (e) { send('lab:log', e.message); }
    send('lab:change');
    return state();
  });
  handle('lab:extend', () => { try { lab.extend(); } catch (e) { lab.error = e.message; } return state(); });
  handle('lab:repair', async (_e, full) => {
    logLines = [];
    try { await lab.repair(!!full); } catch (e) { lab.error = e.message; send('lab:log', e.message); }
    send('lab:change');
    return state();
  });
  handle('lab:disk', () => lab.diskUsage().catch(() => null));
  handle('lab:removeAll', async () => {
    closeTerm();
    settings.set({ labDownload: false }); // do not download everything again without asking
    try { await lab.removeAll(); } catch (e) { lab.error = e.message; }
    send('lab:change');
    return state();
  });
  handle('lab:destroy', async () => {
    closeTerm();
    if (lab.preparing) settings.set({ labDownload: false }); // the user stopped the download
    try { await lab.destroy(); } catch (e) { lab.error = e.message; }
    send('lab:change');
    return state();
  });
  handle('term:open', (_e, id, cols, rows) => {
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
  on('term:input', (_e, id, data) => terms.get(id)?.write(String(data)));
  on('term:resize', (_e, id, cols, rows) => { if (cols > 0 && rows > 0) terms.get(id)?.resize(cols, rows); });
  on('term:close', (_e, id) => closeTerm(id));
  handle('clip:read', () => clipboard.readText());
  handle('clip:write', (_e, text) => { clipboard.writeText(String(text)); });
  // The right-click menu in the terminal; returns the chosen action.
  handle('term:menu', (e, labels, canCopy) => new Promise((resolve) => {
    let picked = null;
    const item = (key, extra = {}) => ({ label: labels[key], click: () => { picked = key; }, ...extra });
    Menu.buildFromTemplate([item('copy', { enabled: !!canCopy }), item('paste'), { type: 'separator' }, item('selectAll'), item('find'), item('clear')])
      .popup({ window: BrowserWindow.fromWebContents(e.sender), callback: () => resolve(picked) });
  }));

  // After the Mac wakes up, the timer has to be calculated again.
  powerMonitor.on('resume', () => { const s = lab.readSession(); if (s && lab.phase === 'running') lab.arm(s.expiresAt); });

  let quitting = false;
  app.on('before-quit', (e) => {
    if (store.queued) sync(); // best effort: push any queued progress before closing
    if (quitting || (lab.phase === 'idle' && !lab.readSession())) return;
    e.preventDefault();
    const [message, detail, button] = lab.m(lab.preparing ? 'quitBuild' : 'quitLab');
    const choice = dialog.showMessageBoxSync({ type: 'question', buttons: [button, lab.m('cancel')], defaultId: 0, cancelId: 1, message, detail });
    if (choice !== 0) { updater.cancelRestart(); return; }
    closeTerm();
    lab.destroy()
      .then(() => { quitting = true; app.quit(); })
      .catch((err) => {
        // The machines that are left are removed at the next start of the app.
        const stay = dialog.showMessageBoxSync({ type: 'error', buttons: [lab.m('cancel'), lab.m('quitAnyway')], defaultId: 0, cancelId: 0, message: lab.m('cleanupFail'), detail: err.message });
        if (stay === 0) { updater.cancelRestart(); return; }
        quitting = true;
        app.quit();
      });
  });

  // After the start: clean up after a crash, and go on with a build the user agreed to.
  lab.recover()
    .then(() => lab.preflight())
    .then((pre) => { if (settings.data.labDownload && !process.env.ROOTLAB_NO_PREPARE && pre.ok && !(pre.built && pre.limactl) && lab.phase === 'idle') prepareLab().catch(() => send('lab:change')); })
    .catch((e) => { lab.error = e.message; send('lab:change'); });
};
