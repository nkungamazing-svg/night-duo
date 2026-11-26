'use strict';

const { contextBridge, ipcRenderer } = require('electron');

function subscribe(channel, callback) {
  const handler = (_event, payload) => {
    if (typeof callback === 'function') callback(payload);
  };
  ipcRenderer.on(channel, handler);
  return () => ipcRenderer.removeListener(channel, handler);
}

contextBridge.exposeInMainWorld('api', {
  initial: () => ipcRenderer.invoke('app:initial'),

  setLayout: (rects) => ipcRenderer.send('layout:update', rects),
  slotAction: (index, action) => ipcRenderer.send('slot:action', { index, action }),
  sleepAll: (sleeping) => ipcRenderer.send('slots:sleep-all', sleeping),

  openTool: (tool) => ipcRenderer.send('tool:open', tool),
  setPlannerPin: (pinned) => ipcRenderer.send('tool:pin', pinned),
  openExternal: (url) => ipcRenderer.send('external:open', url),

  checkForUpdates: () => ipcRenderer.send('update:check'),
  installUpdate: () => ipcRenderer.send('update:install'),

  onSlots: (callback) => subscribe('slots:state', callback),
  onMetrics: (callback) => subscribe('metrics:state', callback),
  onUpdate: (callback) => subscribe('update:state', callback),
  onPin: (callback) => subscribe('tool:pin-state', callback)
});
