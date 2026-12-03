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
  ipcRenderer.send('telemetry:batch', data.batch);
});

ipcRenderer.on('telemetry:capture', (_event, enabled) => {
  try {
    window.postMessage({ __ncTelCapture: 1, enabled: Boolean(enabled) }, location.origin);
  } catch {
    /* ignore */
  }
});
