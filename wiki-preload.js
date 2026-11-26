'use strict';

const { contextBridge, ipcRenderer } = require('electron');

function subscribe(channel, callback) {
  const handler = (_event, payload) => {
    if (typeof callback === 'function') callback(payload);
  };
  ipcRenderer.on(channel, handler);
  return () => ipcRenderer.removeListener(channel, handler);
}

contextBridge.exposeInMainWorld('wikiApi', {
  initial: () => ipcRenderer.invoke('wiki:initial'),
  search: (query) => ipcRenderer.invoke('wiki:search', query),
  panel: (url, expect) => ipcRenderer.invoke('wiki:panel', url, expect),
  resize: (height) => ipcRenderer.send('wiki:resize', height),
  close: (reason) => ipcRenderer.send('wiki:popup-close', reason || 'unknown'),
  setPin: (pinned) => ipcRenderer.send('wiki:popup-pin', pinned),
  openPage: (url) => ipcRenderer.send('wiki:open-page', url),
  onLookup: (callback) => subscribe('wiki:lookup', callback),
  onPin: (callback) => subscribe('wiki:pin-state', callback)
});
