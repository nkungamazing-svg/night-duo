'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('toolHeader', {
  pointer: (tool, phase) => ipcRenderer.send('tool-header:pointer', { tool, phase }),
  action: (tool, action) => ipcRenderer.send('tool-header:action', { tool, action })
});
