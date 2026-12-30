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
    set: (p, k) => ipcRenderer.invoke('keys:set', String(p), String(k)),
    has: p => ipcRenderer.invoke('keys:has', String(p)),
    clear: p => ipcRenderer.invoke('keys:clear', String(p)),
  },
});
