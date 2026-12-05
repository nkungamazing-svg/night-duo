'use strict';

const { contextBridge, ipcRenderer } = require('electron');

const slot = Number(new URLSearchParams(location.search).get('slot')) || 0;

contextBridge.exposeInMainWorld('launcher', {
  open: () => ipcRenderer.send('launcher:open', slot)
});
