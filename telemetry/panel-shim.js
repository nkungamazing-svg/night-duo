/* NightCamp Dual: แปลง chrome.runtime.connect ของส่วนขยายเดิมให้วิ่งผ่าน IPC ของแอป
 * so the original panel.js runs unchanged inside our tool window. */
(function () {
  'use strict';
  const bridge = window.telemetryBridge;
  if (!bridge) return;

  const ports = new Set();
  let lastMessageAt = 0;

  bridge.onMessage(function (msg) {
    lastMessageAt = Date.now();
    for (const port of ports) port.deliver(msg);
  });

  function disconnectPort(port) {
    if (port.closed) return;
    port.closed = true;
    ports.delete(port);
    for (const listener of port.disconnectListeners.slice()) {
      try { listener(); } catch (error) { console.error('telemetry disconnect listener error', error); }
    }
  }

  // host ส่ง heartbeat ทุกวินาทีเมื่อแผงมองเห็นอยู่ ถ้าเงียบนานผิดปกติ
  // ให้แจ้ง panel.js เพื่อ reconnect แทนการค้างแบบไม่มีใครรู้
  setInterval(function () {
    if (document.visibilityState !== 'visible') return;
    if (!lastMessageAt || Date.now() - lastMessageAt < 8000) return;
    lastMessageAt = 0;
    for (const port of Array.from(ports)) disconnectPort(port);
  }, 2000);

  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') lastMessageAt = Date.now();
  });

  const runtime = (window.chrome && window.chrome.runtime) || {};
  runtime.connect = function connect() {
    const port = {
      closed: false,
      listeners: [],
      disconnectListeners: [],
      deliver: function (msg) {
        if (port.closed) return;
        for (const listener of port.listeners.slice()) {
          try { listener(msg); } catch (error) { console.error('telemetry listener error', error); }
        }
      }
    };
    ports.add(port);
    return {
      postMessage: function (msg) {
        if (!port.closed) bridge.send(msg);
      },
      onMessage: {
        addListener: function (fn) {
          if (typeof fn === 'function') port.listeners.push(fn);
        }
      },
      onDisconnect: {
        addListener: function (fn) {
          if (typeof fn === 'function') port.disconnectListeners.push(fn);
        }
      }
    };
  };
  runtime.getURL = function (file) { return file; };
  runtime.lastError = null;

  window.chrome = window.chrome || {};
  window.chrome.runtime = runtime;
})();
