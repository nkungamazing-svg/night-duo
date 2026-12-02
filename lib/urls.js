'use strict';

// โดเมนของเกมที่อนุญาตให้เปลี่ยนหน้าได้ในจอเกม
const INTERNAL_HOSTS = new Set([
  'play.nightcamp.app',
  'nightcamp.app',
  'www.nightcamp.app'
]);

// โดเมนที่ใช้ตอนล็อกอิน (OAuth) ต้องเปิดในหน้าต่างเดิมเพื่อให้ cookie ต่อเนื่อง
const AUTH_HOSTS = new Set([
  'accounts.google.com',
  'accounts.youtube.com',
  'appleid.apple.com',
  'discord.com',
  'www.discord.com',
  'cdn.discordapp.com',
  'steamcommunity.com',
  'store.steampowered.com',
  'login.microsoftonline.com',
  'github.com',
  'api.github.com',
  'x.com',
  'twitter.com'
]);

function parseUrl(url) {
  try {
    return new URL(String(url));
  } catch {
    return null;
  }
}

function isHttpUrl(url) {
  const parsed = parseUrl(url);
  return Boolean(parsed && (parsed.protocol === 'http:' || parsed.protocol === 'https:'));
}

function isGameOrAuthUrl(url) {
  const parsed = parseUrl(url);
  if (!parsed) return false;
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
  const host = parsed.hostname.toLowerCase();
  return INTERNAL_HOSTS.has(host) || host.endsWith('.nightcamp.app') || AUTH_HOSTS.has(host);
}

module.exports = { INTERNAL_HOSTS, AUTH_HOSTS, parseUrl, isHttpUrl, isGameOrAuthUrl };
