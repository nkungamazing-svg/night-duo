/* NightCamp Dual: แปลง chrome.runtime.connect ของส่วนขยายเดิมให้วิ่งผ่าน IPC ของแอป
 * so the original panel.js runs unchanged inside our tool window. */
(function () {
  'use strict';
  const bridge = window.telemetryBridge;
  if (!bridge) return;

  const runtime = (window.chrome && window.chrome.runtime) || {};
  runtime.connect = function connect() {
    const listeners = [];
    bridge.onMessage(function (msg) {
      for (const listener of listeners.slice()) {
        try { listener(msg); } catch (error) { console.error('telemetry listener error', error); }
      }
    });
    return {
      postMessage: function (msg) { bridge.send(msg); },
      onMessage: { addListener: function (fn) { if (typeof fn === 'function') listeners.push(fn); } },
      onDisconnect: { addListener: function () {} }
    };
  };
  runtime.getURL = function (file) { return file; };
  runtime.lastError = null;

  window.chrome = window.chrome || {};
  window.chrome.runtime = runtime;
})();
