'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('helpApi', {
  version: () => ipcRenderer.invoke('app:version'),
  exportDiagnostics: () => ipcRenderer.invoke('logs:export'),
  hotkeys: () => ipcRenderer.invoke('app:hotkeys:get'),
  setHotkey: (id, accelerator) => ipcRenderer.invoke('app:hotkeys:set', { id, accelerator }),
  notifyGet: () => ipcRenderer.invoke('notify:get'),
  notifySet: (patch) => ipcRenderer.invoke('notify:set', patch),
  ocrGet: () => ipcRenderer.invoke('ocr:get'),
  ocrSet: (patch) => ipcRenderer.invoke('ocr:set', patch),
  themeGet: () => ipcRenderer.invoke('theme:get'),
  themeSet: (name) => ipcRenderer.invoke('theme:set', { name })
});

// ขอบหน้าต่าง: ลากปรับขนาดได้เหมือนหน้าต่างเครื่องมืออื่น
let resizePointer = null;

window.addEventListener('pointerdown', (event) => {
  if (!event.isTrusted || event.button !== 0) return;
  const edgeSize = 8;
  const nearTop = event.clientY <= edgeSize;
  const nearBottom = window.innerHeight - event.clientY <= edgeSize;
  const nearLeft = event.clientX <= edgeSize;
  const nearRight = window.innerWidth - event.clientX <= edgeSize;
  const edge = `${nearTop ? 'n' : nearBottom ? 's' : ''}${nearLeft ? 'w' : nearRight ? 'e' : ''}`;
  if (!edge) return;

  resizePointer = event.pointerId;
  try { event.target.setPointerCapture(event.pointerId); } catch { /* บางพื้นที่จับ pointer ไม่ได้ */ }
  event.preventDefault();
  event.stopImmediatePropagation();
  ipcRenderer.send('tool-content:pointer', { phase: 'start', edge });
}, true);

window.addEventListener('pointermove', (event) => {
  if (resizePointer !== event.pointerId) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  ipcRenderer.send('tool-content:pointer', { phase: 'move' });
}, true);

const finishResize = (event) => {
  if (resizePointer !== event.pointerId) return;
  resizePointer = null;
  event.preventDefault();
  event.stopImmediatePropagation();
  ipcRenderer.send('tool-content:pointer', { phase: 'stop' });
};

window.addEventListener('pointerup', finishResize, true);
window.addEventListener('pointercancel', finishResize, true);
