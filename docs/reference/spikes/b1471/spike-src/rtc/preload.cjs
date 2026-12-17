const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('spike', {
  signal: (to, message) => ipcRenderer.send('signal', to, message),
  onSignal: (callback) => ipcRenderer.on('signal', (_event, message) => callback(message)),
  done: (name, result) => ipcRenderer.send('done', name, result),
});
