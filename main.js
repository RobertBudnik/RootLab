const { app, BrowserWindow, Menu, nativeTheme, shell } = require('electron');
const path = require('path');
const os = require('os');
const registerLab = require('./lab/ipc');
const { Settings } = require('./lab/settings');
// One RootLab at a time: two copies would overwrite each other's progress and share the machines.
const first = app.requestSingleInstanceLock();
if (!first) app.quit();
function create() {
  const win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 1080, minHeight: 660,
    titleBarStyle: 'hiddenInset', backgroundColor: nativeTheme.shouldUseDarkColors ? '#12161D' : '#F4F5F7',
    webPreferences: { contextIsolation: true, sandbox: true, preload: path.join(__dirname, 'preload.js') }
  });
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.loadFile(path.join(__dirname, 'src', 'index.html'));
  // Only https links leave the app; file:, custom schemes and the like never reach the system.
  win.webContents.setWindowOpenHandler(({ url }) => {
    try { if (new URL(url).protocol === 'https:') shell.openExternal(url); } catch { /* not a URL */ }
    return { action: 'deny' };
  });
  // The window needs no camera, microphone, location or notification permission from the page.
  win.webContents.session.setPermissionRequestHandler((_wc, _permission, done) => done(false));
  win.webContents.on('will-attach-webview', (e) => e.preventDefault());
}
app.whenReady().then(() => {
  if (!first) return;
  // Theme from settings before the window opens, so that the wrong colour does not flash.
  nativeTheme.themeSource = new Settings(path.join(os.homedir(), 'Library', 'Application Support', 'pentest-academy-lab'), app.getLocale()).data.theme;
  if (process.platform === 'darwin' && app.dock) app.dock.setIcon(path.join(__dirname, 'build', 'icon.png'));
  // Menu without the system zoom: Cmd+plus/minus/0 changes the terminal font.
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { role: 'appMenu' },
    { role: 'editMenu' },
    { label: 'View', submenu: [{ role: 'togglefullscreen' }] },
    { role: 'windowMenu' },
  ]));
  create();
  registerLab();
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
app.on('activate', () => { if (first && app.isReady() && BrowserWindow.getAllWindows().length === 0) create(); });
app.on('second-instance', () => {
  const w = BrowserWindow.getAllWindows()[0];
  if (!w) { if (app.isReady()) create(); return; }
  if (w.isMinimized()) w.restore();
  w.show(); w.focus();
});
