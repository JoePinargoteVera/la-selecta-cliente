const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desktopMail', Object.freeze({
  getStatus: () => ipcRenderer.invoke('desktop-mail:get-status'),
  save: (settings) => ipcRenderer.invoke('desktop-mail:save', settings),
}));
