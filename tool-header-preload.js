'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('toolHeader', {
  pointer: (tool, phase, kind = 'move', edge = '') => ipcRenderer.send('tool-header:pointer', { tool, phase, kind, edge }),
  action: (tool, action) => ipcRenderer.send('tool-header:action', { tool, action })
});
