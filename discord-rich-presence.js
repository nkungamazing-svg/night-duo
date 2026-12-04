'use strict';

/* Discord Rich Presence via raw named pipe (Windows) — หลีกเลี่ยง race condition ของ discord-rpc */

const net = require('net');

let socket = null;
let clientId = null;
let ready = false;
let currentActivity = null;
let reconnectTimer = null;
let connecting = false;
let lastConnectAttempt = 0;
const CONNECT_COOLDOWN_MS = 15000;
const PIPE_PATH = '\\\\.\\pipe\\discord-ipc-0';

function encode(op, data) {
  const json = JSON.stringify(data);
  const len = Buffer.byteLength(json);
  const packet = Buffer.alloc(8 + len);
  packet.writeInt32LE(op, 0);
  packet.writeInt32LE(len, 4);
  packet.write(json, 8, len);
  return packet;
}

function scheduleReconnect() {
  if (reconnectTimer) return;
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    if (clientId) connect(clientId);
  }, 30000);
}

let recvBuf = Buffer.alloc(0);
function handleData(chunk) {
  recvBuf = Buffer.concat([recvBuf, chunk]);
  while (recvBuf.length >= 8) {
    const op = recvBuf.readInt32LE(0);
    const len = recvBuf.readInt32LE(4);
    if (recvBuf.length < 8 + len) break;
    const json = recvBuf.slice(8, 8 + len).toString('utf8');
    recvBuf = recvBuf.slice(8 + len);
    let msg;
    try { msg = JSON.parse(json); } catch { continue; }
    if (msg.cmd === 'DISPATCH' && msg.evt === 'READY') {
      ready = true;
      connecting = false;
      console.log('[rich-presence] ready');
      if (currentActivity) sendActivity(currentActivity);
    }
  }
}

function sendActivity(activity) {
  if (!socket || !ready) return;
  const args = { pid: process.pid, activity: activity || {} };
  try { socket.write(encode(1, { cmd: 'SET_ACTIVITY', args, nonce: String(Date.now()) })); } catch { /* ignore */ }
}

function connect(id) {
  if (!id) return;
  const now = Date.now();
  if (connecting) return;
  if (now - lastConnectAttempt < CONNECT_COOLDOWN_MS && socket) return;
  lastConnectAttempt = now;
  connecting = true;
  ready = false;
  recvBuf = Buffer.alloc(0);

  if (socket) {
    try { socket.destroy(); } catch { /* ignore */ }
    socket = null;
  }

  clientId = id;
  const s = net.createConnection(PIPE_PATH);
  socket = s;
  s.on('connect', () => {
    const handshake = encode(0, { v: 1, client_id: id });
    try { s.write(handshake); } catch { /* ignore */ }
  });
  s.on('data', handleData);
  s.on('close', () => {
    ready = false;
    connecting = false;
    socket = null;
    scheduleReconnect();
  });
  s.on('error', (e) => {
    console.log('[rich-presence] pipe error:', e.code || e.message);
    ready = false;
    connecting = false;
  });
}

function setActivity(activity) {
  currentActivity = activity || null;
  if (!socket || !ready) return;
  sendActivity(activity);
}

function clearActivity() {
  currentActivity = null;
  if (!socket || !ready) return;
  try { socket.write(encode(1, { cmd: 'SET_ACTIVITY', args: { pid: process.pid, activity: null }, nonce: String(Date.now()) })); } catch { /* ignore */ }
}

function stop() {
  if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = null; }
  if (socket) {
    try { socket.destroy(); } catch { /* ignore */ }
    socket = null;
  }
  ready = false;
  connecting = false;
  clientId = null;
  currentActivity = null;
}

const DEFAULT_CLIENT_ID = '1576243950690242802';
module.exports = { connect, setActivity, clearActivity, stop, isReady: () => ready, DEFAULT_CLIENT_ID };
