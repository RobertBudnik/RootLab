const { app, BrowserWindow, Menu, nativeTheme, shell } = require('electron');
const path = require('path');
const os = require('os');
const registerLab = require('./lab/ipc');
const { Settings } = require('./lab/settings');
function create() {
  const win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 1080, minHeight: 660,
    titleBarStyle: 'hiddenInset', backgroundColor: nativeTheme.shouldUseDarkColors ? '#141b2b' : '#f3f5f9',
    webPreferences: { contextIsolation: true, sandbox: true, preload: path.join(__dirname, 'preload.js') }
  });
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.loadFile(path.join(__dirname, 'src', 'index.html'));
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
}
app.whenReady().then(() => {
  // Motyw z ustawień przed otwarciem okna, żeby nie mignął zły kolor.
  nativeTheme.themeSource = new Settings(path.join(os.homedir(), 'Library', 'Application Support', 'pentest-academy-lab'), app.getLocale()).data.theme;
  if (process.platform === 'darwin' && app.dock) app.dock.setIcon(path.join(__dirname, 'build', 'icon.png'));
  // Menu bez systemowego powiększania: Cmd+plus/minus/0 zmienia czcionkę terminala.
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
app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) create(); });
