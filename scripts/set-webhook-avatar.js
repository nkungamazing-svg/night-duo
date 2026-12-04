'use strict';

// Set the Discord webhook's avatar (profile picture shown for release announcements).
// Usage: node scripts/set-webhook-avatar.js [imagePath]
// Webhook URL is read from env DISCORD_ANNOUNCE_WEBHOOK or .discord-webhook.
// Default image: assets/bot-avatar.jpg

const https = require('https');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');

let webhookUrl = process.env.DISCORD_ANNOUNCE_WEBHOOK || '';
if (!webhookUrl) {
  const f = path.join(ROOT, '.discord-webhook');
  if (fs.existsSync(f)) webhookUrl = fs.readFileSync(f, 'utf8').trim();
}
if (!webhookUrl) {
  console.error('Missing webhook URL. Set DISCORD_ANNOUNCE_WEBHOOK or create .discord-webhook.');
  process.exit(1);
}

// Extract /api/webhooks/{id}/{token}
let u;
try { u = new URL(webhookUrl); } catch { console.error('Invalid webhook URL.'); process.exit(1); }
const m = u.pathname.match(/\/api\/webhooks\/(\d+)\/([^/]+)/);
if (!m) { console.error('URL does not look like a Discord webhook URL.'); process.exit(1); }
const webhookPath = `/api/webhooks/${m[1]}/${m[2]}`;

const imgPath = process.argv[2] || path.join(ROOT, 'assets', 'bot-avatar.jpg');
if (!fs.existsSync(imgPath)) { console.error('Image file not found:', imgPath); process.exit(1); }
const buf = fs.readFileSync(imgPath);
const ext = path.extname(imgPath).toLowerCase();
const mime = ext === '.png' ? 'image/png' : ext === '.gif' ? 'image/gif' : 'image/jpeg';
const dataUri = `data:${mime};base64,${buf.toString('base64')}`;

const body = JSON.stringify({ avatar: dataUri });
const opts = {
  hostname: 'discord.com',
  path: webhookPath,
  method: 'PATCH',
  headers: {
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(body)
  }
};

const req = https.request(opts, (res) => {
  let b = '';
  res.on('data', (c) => (b += c));
  res.on('end', () => {
    if (res.statusCode >= 200 && res.statusCode < 300) {
      console.log('Webhook avatar updated successfully.');
    } else {
      console.error(`Failed (HTTP ${res.statusCode}):`, b.slice(0, 500));
      process.exit(1);
    }
  });
});
req.on('error', (e) => { console.error('Network error:', e.message); process.exit(1); });
req.write(body);
req.end();