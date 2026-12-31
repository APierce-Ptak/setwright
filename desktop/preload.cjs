// The only bridge between the page and the computer. Keep it small. main.mjs checks every call
// again.
const { contextBridge, ipcRenderer } = require('electron');
let menu = null;
ipcRenderer.on('menu', (_, cmd, arg) => menu?.(cmd, arg));
contextBridge.exposeInMainWorld('setstage', {
  saveFile: (name, bytes) => ipcRenderer.invoke('file:save', String(name), bytes),
  openFile: () => ipcRenderer.invoke('project:open'),
  adopt: () => ipcRenderer.invoke('project:adopt'),
  saveProject: as => ipcRenderer.invoke('project:save', !!as),
  changed: (json, fresh) => ipcRenderer.send('project:changed', String(json), !!fresh),
  ready: () => ipcRenderer.send('app:ready'),
  onMenu: fn => {
    menu = fn;
  },
  draft: (provider, rows, stage) => ipcRenderer.invoke('ai:draft', String(provider), rows, stage),
  cancelDraft: () => ipcRenderer.invoke('ai:cancel'),
  printPdf: (kind, project) => ipcRenderer.invoke('print:pdf', String(kind), project),
  repair: (provider, scene, stage) =>
    ipcRenderer.invoke('ai:repair', String(provider), scene, stage),
  keys: {
    set: (provider, key) => ipcRenderer.invoke('keys:set', String(provider), String(key)),
    has: provider => ipcRenderer.invoke('keys:has', String(provider)),
    clear: provider => ipcRenderer.invoke('keys:clear', String(provider)),
  },
  signIn: {
    start: () => ipcRenderer.invoke('signin:start'),
    status: () => ipcRenderer.invoke('signin:status'),
    out: () => ipcRenderer.invoke('signin:out'),
    inBrowser: () => ipcRenderer.invoke('signin:browser'),
    code: text => ipcRenderer.invoke('signin:code', String(text)),
  },
});
