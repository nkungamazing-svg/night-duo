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
  getAppHotkeys: () => ipcRenderer.invoke('app:hotkeys:get'),
  setAppHotkey: (id, accelerator) => ipcRenderer.invoke('app:hotkeys:set', { id, accelerator }),

  setLayout: (rects) => ipcRenderer.send('layout:update', rects),
  showSnapPreview: (payload) => ipcRenderer.send('window:snap-preview', payload),
  hideSnapPreview: () => ipcRenderer.send('window:snap-preview-hide'),
  slotAction: (index, action) => ipcRenderer.send('slot:action', { index, action }),
  focusSlot: (index) => ipcRenderer.send('slot:focus', index),

  openTool: (tool) => ipcRenderer.send('tool:open', tool),
  showToolsMenu: () => ipcRenderer.send('tools:show-menu'),
  setToolVisible: (tool, visible) => ipcRenderer.send('tool:visible', { tool, visible }),
  closeTool: (tool) => ipcRenderer.send('tool:close', tool),
  focusTool: (tool) => ipcRenderer.send('tool:focus', tool),
  activateWorkspace: (workspace) => ipcRenderer.send('workspace:activate', workspace),

  setNightMode: (active) => ipcRenderer.send('night:set', active),
  setNightThrottle: (enabled) => ipcRenderer.send('night:throttle', enabled),
  setNightPowerScan: (enabled) => ipcRenderer.send('night:power-scan', enabled),
  nightEmergencyOff: () => ipcRenderer.send('night:emergency'),
  setPlannerPin: (pinned) => ipcRenderer.send('tool:pin', pinned),
  openExternal: (url) => ipcRenderer.send('external:open', url),
  wikiLookup: () => ipcRenderer.send('wiki:lookup:request'),

  checkForUpdates: () => ipcRenderer.send('update:check'),
  installUpdate: () => ipcRenderer.send('update:install'),

  botConfig: (index, config) => ipcRenderer.invoke('bot:config', { index, config }),
  botSetDryRun: (enabled) => ipcRenderer.invoke('bot:dry-run', enabled),
  botToggle: (index) => ipcRenderer.invoke('bot:toggle', index),
  botInspect: (index) => ipcRenderer.invoke('bot:inspect', index),
  botLoadMaps: (index) => ipcRenderer.invoke('bot:load-maps', index),
  botReadWeight: (index) => ipcRenderer.invoke('bot:read-weight', index),
  botTogglePanel: (index) => ipcRenderer.send('bot:panel-toggle', index),
  botClosePanel: (index) => ipcRenderer.send('bot:panel-close', index),
  botLog: () => ipcRenderer.invoke('bot:log'),

  processList: () => ipcRenderer.invoke('process:list'),
  openProcessWindow: () => ipcRenderer.invoke('process:open'),
  powerRefresh: () => ipcRenderer.invoke('power:refresh'),
  notifyGet: () => ipcRenderer.invoke('notify:get'),
  notifySet: (patch) => ipcRenderer.invoke('notify:set', patch),
  notifyTest: () => ipcRenderer.invoke('notify:test'),
  ocrGet: () => ipcRenderer.invoke('ocr:get'),
  ocrSet: (patch) => ipcRenderer.invoke('ocr:set', patch),
  ocrTest: () => ipcRenderer.invoke('ocr:test'),
  telemetryCaptureGet: () => ipcRenderer.invoke('telemetry:capture:get'),
  telemetryCaptureSet: (index, enabled) => ipcRenderer.invoke('telemetry:capture:set', { index, enabled }),

  readTimeline: () => ipcRenderer.invoke('logs:timeline'),
  openLogFolder: () => ipcRenderer.send('logs:open-folder'),
  showWindow: () => ipcRenderer.send('app:window-show'),
  hideWindow: () => ipcRenderer.send('app:window-hide'),
  showToast: (title, body) => ipcRenderer.invoke('toast:show', { title, body }),

  onSlots: (callback) => subscribe('slots:state', callback),
  onSlotFocus: (callback) => subscribe('slot:focus-state', callback),
  onSlotOverlayPointer: (callback) => subscribe('slot:overlay-pointer', callback),
  onSlotOverlayAction: (callback) => subscribe('slot:overlay-action', callback),
  onToastInline: (callback) => subscribe('toast:inline', callback),
  onToolOverlayPointer: (callback) => subscribe('tool:overlay-pointer', callback),
  onToolOverlayAction: (callback) => subscribe('tool:overlay-action', callback),
  onToolFocus: (callback) => subscribe('tool:focus-state', callback),
  onToolTabSelect: (callback) => subscribe('tool:tab-select', callback),
  onMetrics: (callback) => subscribe('metrics:state', callback),
  onUpdate: (callback) => subscribe('update:state', callback),
  onPin: (callback) => subscribe('tool:pin-state', callback),
  onWorkspace: (callback) => subscribe('workspace:state', callback),
  onNight: (callback) => subscribe('night:state', callback),
  onNightStats: (callback) => subscribe('night:stats', callback),
  onNightEmergency: (callback) => subscribe('night:emergency', callback),
  onTools: (callback) => subscribe('tools:state', callback),
  onWikiItemOpen: (callback) => subscribe('wiki:item-open', callback),
  onBot: (callback) => subscribe('bot:state', callback),
  onPower: (callback) => subscribe('power:state', callback),
  onNotifyState: (callback) => subscribe('notify:state', callback),
  onSlotRename: (callback) => subscribe('slot:rename', callback),
  onSlotVisibility: (callback) => subscribe('slot:visibility', callback),
  onTimelineOpen: (callback) => subscribe('timeline:open', callback)
});
