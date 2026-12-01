// NightCamp Dual — Discord presence service
// รันด้วย Node (ไม่ต้องเปิดแอป) เพื่อให้บอทขึ้นสถานะออนไลน์ค้างไว้ 24 ชม.
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const DIR = __dirname;
const LOG_PATH = path.join(DIR, 'presence.log');
const TOKEN_PATH = path.join(DIR, 'token.json');
let VERSION = '';
try { VERSION = String(JSON.parse(fs.readFileSync(path.join(DIR, 'package.json'), 'utf8')).version || '').trim(); } catch { VERSION = ''; }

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


let applicationId = '';

async function discordApi(method, endpoint, body) {
  const response = await fetch('https://discord.com/api/v10' + endpoint, {
    method,
    headers: { Authorization: 'Bot ' + token, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  if (!response.ok) throw new Error(`${method} ${endpoint} -> ${response.status}`);
  if (response.status === 204) return null;
  return response.json();
}

// ลงทะเบียนคำสั่ง /disid แบบ guild command (ขึ้นทันที ไม่ต้องรอ ~1 ชม.เหมือน global)
async function ensureSlashCommands() {
  if (!applicationId) return;
  const commands = [
    { name: 'disid', description: 'บอก Discord User ID ของคุณ (เอาไปใส่ใน NightCamp Dual)', type: 1 },
    { name: 'help', description: 'วิธีตั้งค่าแจ้งเตือน DM ของ NightCamp Dual', type: 1 }
  ];
  let guilds = [];
  try {
    guilds = await discordApi('GET', '/users/@me/guilds');
  } catch (error) {
    log('read guilds failed: ' + error.message);
    return;
  }
  for (const guild of guilds) {
    try {
      await discordApi('PUT', `/applications/${applicationId}/guilds/${guild.id}/commands`, commands);
      log(`slash commands /disid /help ready in ${guild.name || guild.id}`);
    } catch (error) {
      log(`register commands failed in ${guild.name || guild.id}: ${error.message} (ต้องเชิญบอทด้วย scope applications.commands)`);
    }
  }
}

async function replyToInteraction(interaction, content) {
  try {
    const response = await fetch(`https://discord.com/api/v10/interactions/${interaction.id}/${interaction.token}/callback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 4, data: { flags: 64, content } })
    });
    if (!response.ok) log(`interaction reply ${response.status} (มีอีกเครื่องตอบไปก่อน)`);
  } catch (error) {
    log('interaction reply error: ' + error.message);
  }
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
          presence: { status: 'online', since: null, afk: false, activities: [{ name: `/disid · /help${VERSION ? ` · v${VERSION}` : ''}`.slice(0, 128), type: 2 }] }
        }
      }));
      return;
    }

    if (payload.op === 0 && payload.t === 'READY') {
      failures = 0;
      setStatus('online');
      applicationId = (data.application && data.application.id) || applicationId;
      ensureSlashCommands();
      return;
    }

    if (payload.op === 0 && payload.t === 'INTERACTION_CREATE') {
      const interaction = data;
      if (!interaction || interaction.type !== 2) return;
      const name = interaction.data && interaction.data.name;
      const user = (interaction.member && interaction.member.user) || interaction.user || {};
      if (name === 'disid') {
        log(`/disid used by ${user.id || 'unknown'}`);
        replyToInteraction(interaction, [
          `🆔 Discord User ID ของคุณ: \`${user.id || ''}\``,
          '',
          'เอาไปใส่ใน NightCamp Dual → เปิด Night Mode → กาง “แจ้งเตือน Discord” → ช่อง User ID → กดบันทึก',
          'แล้วกด “ทดสอบส่งข้อความ” เพื่อเช็กว่าบอททักได้จริง — ไม่ต้องเปิด Developer Mode ให้ยุ่งยาก'
        ].join('\n'));
      } else if (name === 'help') {
        log(`/help used by ${user.id || 'unknown'}`);
        replyToInteraction(interaction, [
          `📖 NightCamp Dual${VERSION ? ` v${VERSION}` : ''} — วิธีใช้`,
          '',
          '**/disid** — ขอ User ID ของคุณ เอาไปใส่ในช่อง “User ID” ของแอป',
          '**/help** — แสดงข้อความนี้',
          '',
          'วิธีตั้งค่าแจ้งเตือน DM:',
          '1) เปิดแอป NightCamp Dual แล้วกด Night Mode',
          '2) กาง “แจ้งเตือน Discord เมื่อ AUTO ไม่ได้ฟาร์ม” แล้วเปิดสวิตช์',
          '3) ใส่ User ID ของคุณ (ใช้ /disid ขอได้) — token บอทมีมาให้แล้ว',
          '4) กด “บันทึก” แล้ว “ทดสอบส่งข้อความ”',
          '',
          'บอทจะ DM เมื่อสถานะ AUTO ไม่ใช่ “กำลังฟาร์ม”'
        ].join('\n'));
      } else {
        replyToInteraction(interaction, `ไม่รู้จักคำสั่ง /${name || ''} — ลอง /disid หรือ /help`);
      }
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
