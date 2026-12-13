'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('slotHeader', {
  pointer: (index, phase, kind = 'move', edge = '') => ipcRenderer.send('slot-header:pointer', { index, phase, kind, edge }),
  action: (index, action) => ipcRenderer.send('slot-header:action', { index, action }),
  menu: (index) => ipcRenderer.send('slot-header:menu', { index }),
  rename: (index, name) => ipcRenderer.send('slot-header:rename', { index, name }),
  onState: (callback) => {
    if (typeof callback !== 'function') return;
    ipcRenderer.on('slot-header:state', (_event, state) => callback(state));
    ipcRenderer.send('slot-header:ready', new URLSearchParams(location.search).get('slot'));
  },
  onAlert: (callback) => {
    if (typeof callback !== 'function') return;
    ipcRenderer.on('slot-header:alert', (_event, payload) => callback(payload));
  }
});
