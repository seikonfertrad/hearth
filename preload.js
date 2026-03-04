const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  getIdeas: () => ipcRenderer.invoke('get-ideas'),
  getDrafts: () => ipcRenderer.invoke('get-drafts'),
  getTheme: (name) => ipcRenderer.invoke('get-theme', name),
  getSource: (name) => ipcRenderer.invoke('get-source', name),
  saveDraft: (data) => ipcRenderer.invoke('save-draft', data),
  loadDraft: (filename) => ipcRenderer.invoke('load-draft', filename),
  enterKiosk: () => ipcRenderer.invoke('enter-kiosk'),
  exitKiosk: () => ipcRenderer.invoke('exit-kiosk'),
  quitApp: () => ipcRenderer.invoke('quit-app'),
});
