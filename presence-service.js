// NightCamp Dual — Discord presence service
// รันด้วย Node (ไม่ต้องเปิดแอป) เพื่อให้บอทขึ้นสถานะออนไลน์ค้างไว้ 24 ชม.
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const DIR = __dirname;
const LOG_PATH = path.join(DIR, 'presence.log');
const TOKEN_PATH = path.join(DIR, 'token.json');

function log(message) {
  const line = `${new Date().toISOString()} ${message}\n`;
  try {
    if (fs.existsSync(LOG_PATH) && fs.statSync(LOG_PATH).size > 1024 * 1024) fs.rmSync(LOG_PATH);
    fs.appendFileSync(LOG_PATH, line, 'utf8');
  } catch {
    /* เขียน log ไม่ได้ก็ไม่เป็นไร */
  }
}

let token = '';
try {
  token = String(JSON.parse(fs.readFileSync(TOKEN_PATH, 'utf8')).token || '').trim();
} catch {
  token = String(process.env.NIGHTCAMP_BOT_TOKEN || '').trim();
}
if (!token) {
  log('no token: ปิดบริการ');
  process.exit(1);
}

let socket = null;
let heartbeat = null;
let reconnectTimer = null;
let sequence = null;
let status = 'offline';
let failures = 0;
let stopped = false;

function setStatus(next) {
  if (status === next) return;
  status = next;
  log(`status ${next}`);
}

function clearTimers() {
  if (heartbeat) clearInterval(heartbeat);
  heartbeat = null;
  if (reconnectTimer) clearTimeout(reconnectTimer);
  reconnectTimer = null;
}

function scheduleReconnect(delay) {
  if (stopped) return;
  if (reconnectTimer) return;
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    connect();
  }, delay);
  log(`reconnect in ${Math.round(delay / 1000)}s`);
}

function connect() {
  clearTimers();
  setStatus('connecting');
  let current;
  try {
    current = new WebSocket('wss://gateway.discord.gg/?v=10&encoding=json');
  } catch (error) {
    scheduleReconnect(15000);
    return;
  }
  socket = current;

  current.addEventListener('message', (event) => {
    let payload;
    try {
      payload = JSON.parse(event.data);
    } catch {
      return;
    }
    if (payload.s !== null && payload.s !== undefined) sequence = payload.s;
    const data = payload.d || {};

    if (payload.op === 10) {
      const interval = Number(data.heartbeat_interval) || 41250;
      heartbeat = setInterval(() => {
        if (current.readyState !== 1) return;
        current.send(JSON.stringify({ op: 1, d: sequence }));
      }, Math.max(interval * 0.9, 5000));
      current.send(JSON.stringify({
        op: 2,
        d: {
          token,
          intents: 0,
          properties: { os: process.platform, browser: 'NightCamp Dual', device: 'NightCamp Dual' },
          presence: { status: 'online', since: null, afk: false, activities: [{ name: 'NightCamp Dual', type: 0 }] }
        }
      }));
      return;
    }

    if (payload.op === 0 && payload.t === 'READY') {
      failures = 0;
      setStatus('online');
      return;
    }

    if (payload.op === 9) {
      log(`invalid session (${data === true ? 'resumable' : 'not resumable'})`);
      try {
        current.close();
      } catch {
        /* ปิดไม่ได้ */
      }
      return;
    }

    if (payload.op === 7) {
      try {
        current.close();
      } catch {
        /* ปิดไม่ได้ */
      }
    }
  });

  current.addEventListener('close', (event) => {
    if (socket !== current) return;
    socket = null;
    clearTimers();
    setStatus('offline');
    const code = event && event.code;
    if (code === 4004) {
      log('token ไม่ถูกต้อง (4004) — หยุดบริการ');
      stopped = true;
      return;
    }
    failures += 1;
    const delay = Math.min(15000 * failures, 120000);
    scheduleReconnect(delay);
  });

  current.addEventListener('error', () => {
    try {
      current.close();
    } catch {
      /* ปิดไม่ได้ */
    }
  });
}

process.on('SIGTERM', () => {
  stopped = true;
  clearTimers();
  if (socket) {
    try {
      socket.close();
    } catch {
      /* ปิดไม่ได้ */
    }
  }
  process.exit(0);
});

log('start');
connect();
