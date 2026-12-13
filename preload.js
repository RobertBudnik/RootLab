const { contextBridge, ipcRenderer } = require('electron');
const on = (channel) => (fn) => ipcRenderer.on(channel, (_e, d) => fn(d));
contextBridge.exposeInMainWorld('lab', {
  scenario: () => ipcRenderer.invoke('lab:scenario'),
  preflight: () => ipcRenderer.invoke('lab:preflight'),
  state: () => ipcRenderer.invoke('lab:state'),
  start: () => ipcRenderer.invoke('lab:start'),
  extend: () => ipcRenderer.invoke('lab:extend'),
  destroy: () => ipcRenderer.invoke('lab:destroy'),
  check: (id, answer) => ipcRenderer.invoke('lab:check', id, answer),
  onLog: on('lab:log'),
  onChange: on('lab:change'),
  termOpen: (cols, rows) => ipcRenderer.invoke('term:open', cols, rows),
  termInput: (d) => ipcRenderer.send('term:input', d),
  termResize: (cols, rows) => ipcRenderer.send('term:resize', cols, rows),
  onTermData: on('term:data'),
  onTermExit: on('term:exit'),
});
