'use strict';

const { contextBridge, ipcRenderer } = require('electron');

const listeners = new Set();

ipcRenderer.on('telemetry:panel:msg', (_event, msg) => {
  for (const listener of listeners) {
    try { listener(msg); } catch { /* ignore */ }
  }
});

contextBridge.exposeInMainWorld('telemetryBridge', {
  send: (msg) => ipcRenderer.send('telemetry:panel:cmd', msg),
  closeWindow: () => ipcRenderer.send('telemetry:panel:closeWindow'),
  onMessage: (callback) => {
    if (typeof callback !== 'function') return () => {};
    listeners.add(callback);
    return () => listeners.delete(callback);
  }
});
