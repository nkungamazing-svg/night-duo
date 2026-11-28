'use strict';

const { ipcRenderer } = require('electron');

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
