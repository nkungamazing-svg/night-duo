'use strict';
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('processApi', {
  refresh: () => ipcRenderer.invoke('process:list'),
  clearCache: () => ipcRenderer.invoke('process:clear-cache'),
});
