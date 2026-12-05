'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('marketApi', {
  snapshot: () => ipcRenderer.invoke('market:snapshot'),
  watchGet: () => ipcRenderer.invoke('market:watch:get'),
  watchSet: (rows) => ipcRenderer.invoke('market:watch:set', rows),
  prices: (keys) => ipcRenderer.invoke('market:prices', keys),
  sales: (key) => ipcRenderer.invoke('market:sales', key),
  icons: (ids) => ipcRenderer.invoke('market:icons', ids),
  wiki: (expect) => ipcRenderer.invoke('market:wiki', expect),
  notify: (title, body) => ipcRenderer.send('market:notify', { title, body })
});
