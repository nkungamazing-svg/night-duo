'use strict';

/* NightCamp Dual: สะพานของ Night Camp Telemetry ในจอเกม
 * - main-hook.js ถูกฉีดเข้า MAIN world โดย main process ตอน dom-ready
 * - preload นี้ทำหน้าที่รับ batch ที่ hook postMessage ออกมา แล้วส่งต่อ main process
 * - รับคำสั่งเปิด/ปิดการเก็บจากแผงเทเลเมทรีในแอป */

const { ipcRenderer } = require('electron');

window.addEventListener('message', (event) => {
  if (event.source !== window || event.origin !== location.origin) return;
  const data = event.data;
  if (!data || data.__ncTel !== 1 || !Array.isArray(data.batch)) return;
  try {
    const kinds = data.batch.filter((m) => m && (m.kind === 'bossRace' || m.kind === 'toast' || m.kind === 'bossTrace')).map((m) => m.kind);
    if (kinds.length) ipcRenderer.send('telemetry:bossTrace', `preload batch kinds=${kinds.join(',')}`);
  } catch { /* ignore */ }
  ipcRenderer.send('telemetry:batch', data.batch);
});

// Lab measurement: capture __ncLab messages from the bookmarklet wrapper
window.addEventListener('message', (event) => {
  if (event.source !== window || event.origin !== location.origin) return;
  const data = event.data;
  if (!data || data.__ncLab !== 1) return;
  try {
    ipcRenderer.send('lab:data', {
      url: data.url || '',
      hash: data.hash || '',
      type: data.type || 'unknown'
    });
  } catch {
    /* ignore */
  }
});

// Ctrl+D = เปิด Wiki Lookup จากในเกม (ดักที่ DOM โดยตรง กันเกมรับ D ไปเดิน)
window.addEventListener('keydown', (event) => {
  if (event.isComposing) return;
  if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return;
  if (String(event.key || '').toLowerCase() !== 'd') return;
  const target = event.target;
  const tag = target && target.tagName ? target.tagName.toLowerCase() : '';
  if (tag === 'input' || tag === 'textarea' || (target && target.isContentEditable)) return;
  event.preventDefault();
  event.stopPropagation();
  event.stopImmediatePropagation();
  ipcRenderer.send('wiki:lookup:request');
}, true);

ipcRenderer.on('telemetry:capture', (_event, enabled) => {
  try {
    window.postMessage({ __ncTelCapture: 1, enabled: Boolean(enabled) }, location.origin);
  } catch {
    /* ignore */
  }
});

// โหมดบอสอย่างเดียว: ปิดเทเลเมทรีเต็มแต่ยังต้องส่งตารางบอส/ข้อความประกาศเพื่อเตือนบอสที่เลือก
ipcRenderer.on('telemetry:bossOnly', (_event, enabled) => {
  try { ipcRenderer.send('telemetry:bossTrace', `preload bossOnly cmd enabled=${Boolean(enabled)}`); } catch { /* ignore */ }
  try {
    window.postMessage({ __ncTelBossOnly: 1, enabled: Boolean(enabled) }, location.origin);
  } catch {
    /* ignore */
  }
});
