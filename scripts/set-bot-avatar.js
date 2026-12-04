'use strict';

// Set the Discord bot's avatar (profile picture) used for release announcements.
// Usage: NIGHTCAMP_BOT_TOKEN=xxx node scripts/set-bot-avatar.js [imagePath]
// Default image: assets/bot-avatar.jpg

const https = require('https');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const token = process.env.NIGHTCAMP_BOT_TOKEN || '';
if (!token) {
  console.error('Missing NIGHTCAMP_BOT_TOKEN env var.');
  console.error('Set it first: $env:NIGHTCAMP_BOT_TOKEN="your-bot-token" (PowerShell) or export NIGHTCAMP_BOT_TOKEN=... (bash)');
  process.exit(1);
}

const imgPath = process.argv[2] || path.join(ROOT, 'assets', 'bot-avatar.jpg');
if (!fs.existsSync(imgPath)) {
  console.error('Image file not found:', imgPath);
  process.exit(1);
}

const buf = fs.readFileSync(imgPath);
const ext = path.extname(imgPath).toLowerCase();
const mime = ext === '.png' ? 'image/png' : ext === '.gif' ? 'image/gif' : 'image/jpeg';
const dataUri = `data:${mime};base64,${buf.toString('base64')}`;

const body = JSON.stringify({ avatar: dataUri });
const opts = {
  hostname: 'discord.com',
  path: '/api/v10/users/@me',
  method: 'PATCH',
  headers: {
    'Authorization': `Bot ${token}`,
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(body)
  }
};

const req = https.request(opts, (res) => {
  let buf = '';
  res.on('data', (c) => (buf += c));
  res.on('end', () => {
    if (res.statusCode >= 200 && res.statusCode < 300) {
      console.log('Bot avatar updated successfully.');
    } else {
      console.error(`Failed (HTTP ${res.statusCode}):`, buf.slice(0, 500));
      process.exit(1);
    }
  });
});
req.on('error', (e) => { console.error('Network error:', e.message); process.exit(1); });
req.write(body);
req.end();