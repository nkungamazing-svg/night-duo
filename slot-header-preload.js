'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('slotHeader', {
  pointer: (index, phase) => ipcRenderer.send('slot-header:pointer', { index, phase }),
  action: (index, action) => ipcRenderer.send('slot-header:action', { index, action }),
  onState: (callback) => {
    if (typeof callback !== 'function') return;
    ipcRenderer.on('slot-header:state', (_event, state) => callback(state));
    ipcRenderer.send('slot-header:ready', new URLSearchParams(location.search).get('slot'));
  }
});
