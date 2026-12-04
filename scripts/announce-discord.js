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
const { execSync } = require('child_process');

const ROOT = path.join(__dirname, '..');

function git(cmd) {
  try { return execSync(cmd, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); }
  catch { return ''; }
}

const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const version = pkg.version;

// Previous tag
const tags = git('git tag --sort=-creatordate').split('\n').filter(Boolean);
const currentTag = `v${version}`;
const prevTag = tags.find((t) => t !== currentTag) || tags[1] || '';
const range = prevTag ? `${prevTag}..HEAD` : '';
const logRaw = range ? git(`git log ${range} --pretty=format:"- %s"`) : git('git log -10 --pretty=format:"- %s"');
const notes = logRaw.split('\n').filter(Boolean).slice(0, 20).join('\n') || '- (no changes listed)';

// Resolve webhook URL
let webhookUrl = process.env.DISCORD_ANNOUNCE_WEBHOOK || '';
// Resolve optional cover image URL
let coverImage = process.env.DISCORD_COVER_IMAGE || '';
if (!coverImage) {
  const f = path.join(ROOT, '.discord-cover-image');
  if (fs.existsSync(f)) coverImage = fs.readFileSync(f, 'utf8').trim();
}
// Resolve optional local cover image file to attach
let coverFile = process.env.DISCORD_COVER_FILE || '';
if (!coverFile) {
  const f = path.join(ROOT, '.discord-cover-file');
  if (fs.existsSync(f)) coverFile = fs.readFileSync(f, 'utf8').trim();
}
if (!coverFile) {
  const def = path.join(ROOT, 'assets', 'cover.jpg');
  if (fs.existsSync(def)) coverFile = def;
}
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

function postJson(urlOrOpts, body, attach) {
  return new Promise((resolve, reject) => {
    const extraHeaders = (urlOrOpts && urlOrOpts.headers) || {};
    let opts, data, boundary;
    if (attach) {
      boundary = '----NightCampBoundary' + Date.now().toString(16);
      const fileBuf = fs.readFileSync(attach.path);
      const filename = attach.filename || path.basename(attach.path);
      const ext = path.extname(filename).toLowerCase();
      const mime = ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' : ext === '.gif' ? 'image/gif' : ext === '.webp' ? 'image/webp' : 'image/png';
      const jsonPart = `--${boundary}\r\nContent-Disposition: form-data; name="payload_json"\r\nContent-Type: application/json\r\n\r\n${JSON.stringify(body)}\r\n`;
      const fileHeader = `--${boundary}\r\nContent-Disposition: form-data; name="files[0]"; filename="${filename}"\r\nContent-Type: ${mime}\r\n\r\n`;
      const ending = `\r\n--${boundary}--\r\n`;
      data = Buffer.concat([
        Buffer.from(jsonPart, 'utf8'),
        Buffer.from(fileHeader, 'utf8'),
        fileBuf,
        Buffer.from(ending, 'utf8')
      ]);
      opts = Object.assign({}, urlOrOpts, {
        method: 'POST',
        headers: Object.assign({
          'Content-Type': `multipart/form-data; boundary=${boundary}`,
          'Content-Length': data.length
        }, extraHeaders)
      });
    } else {
      data = Buffer.from(JSON.stringify(body), 'utf8');
      opts = Object.assign({}, urlOrOpts, {
        method: 'POST',
        headers: Object.assign({ 'Content-Type': 'application/json', 'Content-Length': data.length }, extraHeaders)
      });
    }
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
let attach = null;
if (coverImage) {
  embed.image = { url: coverImage };
} else if (coverFile) {
  embed.image = { url: 'attachment://cover.jpg' };
  attach = { path: coverFile, filename: 'cover.jpg' };
}
const payload = {
  username: 'NightCamp Dual',
  embeds: [embed],
  content: `NightCamp Dual **v${version}** ออกแล้ว! ดาวน์โหลด: https://github.com/nkungamazing-svg/night-duo/releases/tag/v${version}`
};

(async () => {
  try {
    if (webhookUrl) {
      const u = new URL(webhookUrl);
      await postJson({ hostname: u.hostname, path: u.pathname + u.search, protocol: u.protocol }, payload, attach);
      console.log(`Announced v${version} via webhook.`);
      return;
    }
    if (botToken && channelId) {
      await postJson({
        hostname: 'discord.com',
        path: `/api/v10/channels/${channelId}/messages`,
        protocol: 'https:',
        headers: { Authorization: `Bot ${botToken}` }
      }, payload, attach);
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
