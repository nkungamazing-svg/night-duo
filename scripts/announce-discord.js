'use strict';

// Announce a new NightCamp Dual release to a Discord channel.
// Usage: node scripts/announce-discord.js
// Config (env vars or files):
//   DISCORD_ANNOUNCE_WEBHOOK  - full webhook URL (preferred)
//   NIGHTCAMP_BOT_TOKEN        - bot token (fallback)
//   NIGHTCAMP_ANNOUNCE_CHANNEL - channel id (fallback, used with bot token)
//   .discord-webhook file in project root (single line) - webhook URL
//   .discord-announce-channel file in project root (single line) - channel id

const https = require('https');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');

const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const version = pkg.version;

// Release notes come from package.json (curated, Thai) instead of git log,
// so the announcement is always in Thai and matches the shipped release.
const releaseNotes = (pkg.build && pkg.build.releaseInfo && pkg.build.releaseInfo.releaseNotes) || '';
// เอาเฉพาะส่วนของเวอร์ชันปัจจุบัน (ขึ้นต้นด้วย "NightCamp Dual v{version}") ไม่เอาทั้งหมด
let notes = `NightCamp Dual v${version}`;
if (releaseNotes) {
  const header = 'NightCamp Dual v' + version;
  const idx = releaseNotes.indexOf(header);
  if (idx >= 0) {
    const rest = releaseNotes.slice(idx + header.length);
    // ข้าม \n\n แล้วตัดที่ \n\nNightCamp Dual v ถัดไป
    const bodyStart = rest.indexOf('\n\n');
    const body = bodyStart >= 0 ? rest.slice(bodyStart + 2) : '';
    const nextIdx = body.indexOf('\n\nNightCamp Dual v');
    const section = nextIdx >= 0 ? body.slice(0, nextIdx) : body;
    notes = header + (section.trim() ? '\n\n' + section.trim() : '');
  } else {
    notes = releaseNotes.split('\n\n').slice(0, 2).join('\n\n').trim() || notes;
  }
}

// Resolve webhook URL
let webhookUrl = process.env.DISCORD_ANNOUNCE_WEBHOOK || '';
if (!webhookUrl) {
  const f = path.join(ROOT, '.discord-webhook');
  if (fs.existsSync(f)) webhookUrl = fs.readFileSync(f, 'utf8').trim();
}
// Resolve bot token + channel
const botToken = process.env.NIGHTCAMP_BOT_TOKEN || '';
let channelId = process.env.NIGHTCAMP_ANNOUNCE_CHANNEL || '';
if (!channelId) {
  const f = path.join(ROOT, '.discord-announce-channel');
  if (fs.existsSync(f)) channelId = fs.readFileSync(f, 'utf8').trim();
}

function postJson(urlOrOpts, body) {
  return new Promise((resolve, reject) => {
    const extraHeaders = (urlOrOpts && urlOrOpts.headers) || {};
    const data = Buffer.from(JSON.stringify(body), 'utf8');
    const opts = Object.assign({}, urlOrOpts, {
      method: 'POST',
      headers: Object.assign({ 'Content-Type': 'application/json', 'Content-Length': data.length }, extraHeaders)
    });
    const req = https.request(opts, (res) => {
      let buf = '';
      res.on('data', (c) => (buf += c));
      res.on('end', () => {
        if (res.statusCode >= 200 && res.statusCode < 300) resolve({ ok: true, status: res.statusCode });
        else reject(new Error(`HTTP ${res.statusCode}: ${buf.slice(0, 300)}`));
      });
    });
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

const embed = {
  title: `🚀 NightCamp Dual v${version} ออกแล้ว!`,
  description: notes.slice(0, 4000),
  color: 0x6c5ce7,
  footer: { text: 'NightCamp Dual' },
  timestamp: new Date().toISOString()
};
const payload = {
  username: 'NightCamp Dual',
  embeds: [embed],
  content: `NightCamp Dual **v${version}** ออกแล้ว! ดาวน์โหลด: https://github.com/nkungamazing-svg/night-duo/releases/tag/v${version}`
};

(async () => {
  try {
    if (webhookUrl) {
      const u = new URL(webhookUrl);
      await postJson({ hostname: u.hostname, path: u.pathname + u.search, protocol: u.protocol }, payload);
      console.log(`Announced v${version} via webhook.`);
      return;
    }
    if (botToken && channelId) {
      await postJson({
        hostname: 'discord.com',
        path: `/api/v10/channels/${channelId}/messages`,
        protocol: 'https:',
        headers: { Authorization: `Bot ${botToken}` }
      }, payload);
      console.log(`Announced v${version} via bot to channel ${channelId}.`);
      return;
    }
    console.error('No announcement target configured.');
    console.error('Set DISCORD_ANNOUNCE_WEBHOOK (or create .discord-webhook file),');
    console.error('or set NIGHTCAMP_BOT_TOKEN + NIGHTCAMP_ANNOUNCE_CHANNEL (or .discord-announce-channel file).');
    process.exit(1);
  } catch (err) {
    console.error('Announce failed:', err.message);
    process.exit(1);
  }
})();