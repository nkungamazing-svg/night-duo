'use strict';
/**
 * NightCamp Dual — Night Camp Helper bridge
 * Copyright (c) 2026 Androidmodthai. All rights reserved.
 *
 * ฝังตัวช่วย Night Camp (ชุด nightcamp-helper-ours) ลงในจอเกมของ NightCamp Dual
 * ทำหน้าที่แทนสิ่งที่ Chrome ให้ในส่วนขยาย:
 *   1) chrome.runtime.getManifest() / getURL()  -> shim ที่ฉีดให้ตอนรัน
 *   2) แยก isolated world ของบอท ออกจาก main world ของเกม (เหมือน content_scripts)
 *   3) custom scheme nightcamp://assets/... สำหรับโลโก้ เสียง และหน้าไลเซนส์
 *      (ลงทะเบียนแยกตาม session เพราะแต่ละจอใช้ partition ของตัวเอง)
 *
 * อ่านค่าตั้ง/จุดฟาร์ม/ประวัติจาก localStorage ของเกม → ผูกกับ partition ของจอ
 *
 * ใช้ใน main.js:
 *   const helperBridge = require('./helper-bridge');   // ต้องมาก่อน app.whenReady()
 *   // ใน createSlot(): helperBridge.registerSession(slotSession); ... helperBridge.attach(wc);
 *   // ใน onReady():    helperBridge.registerAssets();
 */

const fs = require('node:fs');
const path = require('node:path');
const { protocol, session } = require('electron');

const SCHEME = 'nightcamp';
const HOST = 'assets';
const GAME_HOST = 'play.nightcamp.app';
const SKIP_PATH = '/wiki/';
const WORLD_ID = 1201;
const MOUNT_KEY = '__nightCampHelperMounted';
const HOOK_KEY = '__nightCampHelperHooks';
const ASSETS_DIR = path.join(__dirname, 'helper');

// ลำดับไฟล์ต้องตรงกับ manifest.json ของส่วนขยาย
const ISOLATED_FILES = [
  'license-gate.js',
  'mining-catalog.js',
  'mining-vision.js',
  'mining-spots.js',
  'mining.js',
  'thai-patterns.js',
  'farm-data.js',
  'farm-maps.js',
  'farm-shop.js',
  'farm-potions.js',
  'farm-loop.js',
  'farm-quest.js',
  'farm-mining-mode.js',
  'farm-history.js',
  'farm-travel.js',
  'farm-run.js',
  'farm.js'
];

// ไฟล์ที่ต้องรันใน main world เพื่อเข้าถึง window.NC ของเกม
const MAIN_FILES = ['camp-shield.js', 'farm-spot-page.js', 'farm-exp-page.js', 'farm-loot-page.js', 'farm-build-page.js', 'camp-page.js'];

const MIME = {
  png: 'image/png',
  wav: 'audio/wav',
  webp: 'image/webp',
  html: 'text/html; charset=utf-8',
  css: 'text/css; charset=utf-8'
};
// รูปมอนสเตอร์ของแถบสถานะ MR.Camp: อ่านจาก telemetry/assets/m ผ่านทางเข้าเดียว monsters/<id>.webp เท่านั้น
// (ไม่เปิด telemetry/assets ทั้งโฟลเดอร์ และไม่แตะ root หลักของ helper/)
const MONSTER_DIR = path.join(__dirname, 'telemetry', 'assets', 'm');
const MONSTER_NAME = /^monsters\/([a-z0-9_]+)\.webp$/;

const registeredSessions = new WeakSet();
const attachedContents = new WeakSet();
let assetsRoot = ASSETS_DIR;
let version = readVersion(ASSETS_DIR);

function readVersion(root) {
  try {
    const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
    return String(manifest.version || '0.0.0');
  } catch {
    return '0.0.0';
  }
}

// ต้องเรียกก่อน app ready — ทำตอน require module นี้
protocol.registerSchemesAsPrivileged([{
  scheme: SCHEME,
  privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true }
}]);

function handler(request) {
  let name;
  try {
    name = decodeURIComponent(new URL(request.url).pathname).replace(/^\/+/, '');
  } catch {
    return new Response('Bad request', { status: 400 });
  }
  const monster = MONSTER_NAME.exec(name);
  const file = monster ? path.join(MONSTER_DIR, monster[1] + '.webp') : path.join(assetsRoot, name);
  const type = MIME[path.extname(name).slice(1).toLowerCase()];
  if (!name || !type || (!monster && !file.startsWith(assetsRoot + path.sep))) {
    return new Response('Not found', { status: 404 });
  }
  try {
    return new Response(fs.readFileSync(file), { headers: { 'content-type': type } });
  } catch {
    return new Response('Not found', { status: 404 });
  }
}

/** ลงทะเบียน nightcamp:// ให้ session หนึ่ง ๆ (เรียกซ้ำได้ ไม่ลงซ้ำ) */
function registerSession(targetSession) {
  const target = targetSession || session.defaultSession;
  if (!target || target.isDestroyed?.()) return;
  if (registeredSessions.has(target)) return;
  registeredSessions.add(target);
  try {
    target.protocol.handle(SCHEME, handler);
  } catch (error) {
    console.error('[helper] register protocol failed:', error);
  }
}

/** ลงทะเบียนให้ session หลักของแอป (เรียกใน onReady ก่อนสร้างจอ) */
function registerAssets(root) {
  if (root) {
    assetsRoot = path.resolve(root);
    version = readVersion(assetsRoot);
  }
  registerSession(session.defaultSession);
}

// ธง Night Mode ใน isolated world เดียวกับตัวช่วย: farm.js อ่านค่านี้เพื่อหยุดเฉพาะอัปเดตหน้าต่างถี่
function nightModeFlag(active) {
  return `globalThis.__NIGHTCAMP_HELPER_NIGHT_MODE__ = ${active ? 'true' : 'false'};`;
}

// แทน chrome.runtime ของส่วนขยาย (บอทเรียก getManifest().version และ getURL())
function shimScript() {
  return `(() => {
  const runtime = {
    id: 'nightcamp-dual',
    getManifest: () => ({ version: ${JSON.stringify(version)} }),
    getURL: name => ${JSON.stringify(SCHEME + '://' + HOST + '/')} + name,
    sendMessage: async () => ({ active: true })
  };
  const storage = { local: { get: async () => ({}), set: async () => {}, remove: async () => {} } };
  const target = globalThis.chrome || (globalThis.chrome = {});
  target.runtime ||= runtime;
  target.storage ||= storage;
})();`;
}

// รวมไฟล์เป็นสคริปต์เดียวใน IIFE เพื่อให้ประกาศ const ใช้ร่วมกันได้
// และกัน inject ซ้ำ (กดรีโหลด/SVelte route เปลี่ยนหน้า) ไม่ให้แผงขึ้นสองอัน
function bundle(files, guardKey) {
  const body = files
    .map(name => `// ---- ${name} ----\n${fs.readFileSync(path.join(assetsRoot, name), 'utf8')}`)
    .join('\n');
  return `(() => {
  if (globalThis[${JSON.stringify(guardKey)}]) return;
  ${body}
  globalThis[${JSON.stringify(guardKey)}] = true;
})();`;
}

function isGameUrl(rawUrl) {
  let url;
  try {
    url = new URL(rawUrl);
  } catch {
    return false;
  }
  return url.protocol === 'https:' && url.hostname === GAME_HOST && !url.pathname.startsWith(SKIP_PATH);
}

/**
 * ฉีดตัวช่วยลง webContents ของจอเกม
 * - main world: farm-spot-page.js, farm-loot-page.js (แตะ window.NC)
 * - isolated world: ตัวบอททั้งหมด
 * คืนฟังก์ชันสำหรับถอด listener
 */
function attach(contents, { enabled = () => true, snapshotDisabled = false, nightMode = () => false } = {}) {
  if (!contents || contents.isDestroyed?.() || attachedContents.has(contents)) {
    return { run: () => {}, detach: () => {}, setNightMode: () => {} };
  }
  attachedContents.add(contents);

  const run = () => {
    // เกมเริ่มโดยไม่มี MR.Camp จริง ๆ: ฉีดเฉพาะเมื่อผู้ใช้ยืนยันเปิดแล้วเท่านั้น
    if (!enabled() || contents.isDestroyed() || !isGameUrl(contents.getURL())) return;
    let mainScript;
    let isolatedScript;
    try {
      mainScript = bundle(MAIN_FILES, HOOK_KEY);
      isolatedScript = shimScript() + '\n' + bundle(ISOLATED_FILES, MOUNT_KEY);
    } catch (error) {
      console.error('[helper] read assets failed:', error);
      return;
    }
    contents.executeJavaScript(mainScript, true)
      .catch(error => console.error('[helper] main world:', error));
    // ธงปิดถ่ายจอต้องอยู่ในสคริปต์ isolated ชุดเดียวกันกับ farm.js และตั้งก่อน mount เสมอ
    // (ตัวปล่อยจริง: ธง=true ตั้งแต่ก่อนแผงวาด ปุ่มถ่ายจอจึงไม่โผล่ให้เห็นเลย)
    const snapshotFlag = snapshotDisabled ? 'globalThis.__NIGHTCAMP_SNAPSHOT_DISABLED__ = true;' : '';
    // ธง Night Mode อยู่ในสคริปต์ isolated ชุดเดียวกันก่อน mount (ค่าล่าสุดตอนฉีด) เพื่อให้ farm.js หยุดอัปเดตหน้าต่างถี่
    contents.executeJavaScriptInIsolatedWorld(WORLD_ID, [{ code: snapshotFlag + nightModeFlag(nightMode()) + isolatedScript }])
      .catch(error => console.error('[helper] isolated world:', error));
  };

  // dom-ready = จุดที่ตรงกับ run_at: "document_idle" ของส่วนขยาย
  contents.on('dom-ready', run);
  // เกมเปลี่ยนหน้าด้วย history API (ไม่โหลดใหม่) จึงดักอีกจุด — guard กัน mount ซ้ำ
  contents.on('did-navigate-in-page', run);

  return {
    run,
    // สลับ Night Mode หลังตัวช่วย mount แล้ว: ตั้งธงใน world เดิมเท่านั้น ไม่แตะพฤติกรรมฟาร์ม
    setNightMode: (active) => {
      if (!contents || contents.isDestroyed()) return;
      contents.executeJavaScriptInIsolatedWorld(WORLD_ID, [{ code: nightModeFlag(active) }])
        .catch(error => console.error('[helper] night mode flag:', error));
    },
    detach: () => {
      contents.off('dom-ready', run);
      contents.off('did-navigate-in-page', run);
      attachedContents.delete(contents);
    }
  };
}

module.exports = { attach, registerAssets, registerSession, SCHEME, ISOLATED_FILES, MAIN_FILES };
