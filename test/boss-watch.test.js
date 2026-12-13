'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const panel = fs.readFileSync(path.join(__dirname, '..', 'telemetry', 'panel.js'), 'utf8');
const css = fs.readFileSync(path.join(__dirname, '..', 'telemetry', 'panel.css'), 'utf8');
const watchSrc = fs.readFileSync(path.join(__dirname, '..', 'telemetry', 'lib', 'boss-watch.js'), 'utf8');
const hookSrc = fs.readFileSync(path.join(__dirname, '..', 'telemetry', 'main-hook.js'), 'utf8');
const preloadSrc = fs.readFileSync(path.join(__dirname, '..', 'telemetry', 'game-preload.js'), 'utf8');

// ดึงฟังก์ชันล้วนจาก boss-watch.js มารันตรง (ไฟล์เป็น ES module แปลง export ออก)
const lib = new Function(watchSrc.replace(/^export /gm, '') + '\nreturn { bossWatchKey, bossIsWatched, bossIsSpawned, bossWatchName, bossEdgeNewlySpawned };')();

test('boss-watch: คีย์ตัวเดียวต่อบอส รูปบอสเป็นหลัก กันบอสอีกตัวที่มี key ร่วมชนกัน', () => {
  // ร่างแรก/ร่างสุดท้ายใช้ key เดียวกัน: ต้องได้คีย์ของตัวเองจาก art id เท่านั้น
  assert.equal(lib.bossWatchKey({ key: 'sb_x', finalKey: 'sb_x_f' }, 'art_a'), 'art_a');
  assert.equal(lib.bossWatchKey({ key: 'sb_x', finalKey: 'sb_x_f' }, ''), 'sb_x_f');
  assert.equal(lib.bossWatchKey({ key: 'sb_x' }, ''), 'sb_x');
  assert.equal(lib.bossWatchKey({}, ''), '');
  // ติดตาม art_a แล้ว บอสอีกตัวที่ key เดิมแต่รูปต่างกัน ต้องไม่เปิดติดตาม
  assert.equal(lib.bossIsWatched(new Set(['art_a']), { key: 'sb_x' }, 'art_b'), false);
  assert.equal(lib.bossIsWatched(new Set(['art_a']), { key: 'sb_x' }, 'art_a'), true);
  assert.equal(lib.bossIsWatched(new Set(), { key: 'sb_x' }, 'art_a'), false);
  assert.equal(lib.bossIsWatched(null, { key: 'sb_x' }, 'art_a'), false);
});

test('boss-watch: dead ชนะเสมอ seen สดชนะ live', () => {
  const now = 1700000000000;
  // toast ตาย → ไม่เกิด แม้ตารางบอก live และ seen บอก alive
  assert.equal(lib.bossIsSpawned({ live: true, end: now + 60000 }, { dead: true }, { alive: true, at: now }, now), false);
  // seen สด alive → เกิด แม้ตารางไม่ live
  assert.equal(lib.bossIsSpawned({ live: false }, null, { alive: true, at: now }, now), true);
  // seen สดตาย → ไม่เกิด แม้ตารางบอก live
  assert.equal(lib.bossIsSpawned({ live: true, end: now + 60000 }, null, { alive: false, at: now }, now), false);
  // seen เก่าเกิน 30 วิ → ไม่ใช้ ดู live แทน
  assert.equal(lib.bossIsSpawned({ live: true, end: now + 60000 }, null, { alive: false, at: now - 31000 }, now), true);
  // live หมดเวลาแล้ว → ไม่เกิด
  assert.equal(lib.bossIsSpawned({ live: true, end: now - 1000 }, null, null, now), false);
  // toast alive อย่างเดียว → เกิด
  assert.equal(lib.bossIsSpawned({ live: false }, { alive: true }, null, now), true);
  assert.equal(lib.bossIsSpawned(null, { alive: true }, null, now), false);
});

test('boss-watch: next ถึงแล้วแต่ตารางยังไม่ live ให้ถือว่าเกิดทันที', () => {
  const now = 1700000000000;
  // ตัวเลขค้าง 00:00: next ผ่านไปแล้ว ตารางยัง live=false (ดึงใหม่ทุก 60 วิ) → เตือนทันที
  assert.equal(lib.bossIsSpawned({ live: false, next: now - 1000, end: 0 }, null, null, now), true);
  assert.equal(lib.bossIsSpawned({ live: false, next: now, end: 0 }, null, null, now), true);
  // ยังไม่ถึงเวลาเกิด → ไม่เกิด
  assert.equal(lib.bossIsSpawned({ live: false, next: now + 1000, end: 0 }, null, null, now), false);
  // ไม่มีเวลาเกิด → ไม่เกิด
  assert.equal(lib.bossIsSpawned({ live: false, next: 0, end: 0 }, null, null, now), false);
  // end ผ่านไปแล้ว = รอบจบแล้ว แม้ next ก็ผ่าน → ไม่ใช่เกิดใหม่
  assert.equal(lib.bossIsSpawned({ live: false, next: now - 3600000, end: now - 1000 }, null, null, now), false);
  // dead ชนะ next ที่ถึงแล้วเสมอ
  assert.equal(lib.bossIsSpawned({ live: false, next: now - 1000, end: 0 }, { dead: true }, null, now), false);
  // seen สดบอกไม่เกิด ชนะ next ที่ถึงแล้ว
  assert.equal(lib.bossIsSpawned({ live: false, next: now - 1000, end: 0 }, null, { alive: false, at: now }, now), false);
  // next ผ่านมานานเกินหนึ่งรอบ (30 นาที) = ตารางค้างเก่า ห้ามถือว่าเกิดใหม่
  assert.equal(lib.bossIsSpawned({ live: false, next: now - 31 * 60000, end: 0 }, null, null, now), false);
  assert.equal(lib.bossIsSpawned({ live: false, next: now - 29 * 60000, end: 0 }, null, null, now), true);
  // toast alive เก่าเกินหนึ่งรอบก็ไม่นับว่าเกิด
  assert.equal(lib.bossIsSpawned({ live: false }, { alive: true, at: now - 31 * 60000 }, null, now), false);
  assert.equal(lib.bossIsSpawned({ live: false }, { alive: true, at: now - 29000 }, null, now), true);
  // roundMinutes ที่ส่งมาใช้บังคับขอบเขตจริง ไม่ใช่ค่าคงที่ 30
  assert.equal(lib.bossIsSpawned({ live: false, next: now - 20 * 60000, end: 0 }, null, null, now, 15), false);
});

test('boss-watch: ชื่อที่ผู้ใช้เห็น', () => {
  assert.equal(lib.bossWatchName({ finalName: 'ร่างสุดท้าย', name: 'ชื่อตาราง' }), 'ร่างสุดท้าย');
  assert.equal(lib.bossWatchName({ name: 'ชื่อตาราง' }), 'ชื่อตาราง');
  assert.equal(lib.bossWatchName({}), 'บอส');
});

test('panel: ปุ่มกระดิ่งบนแถวบอสผูกแล้ว กดแล้วไม่เปิดหน้ารายละเอียด', () => {
  assert.match(panel, /data-boss-watch-btn="1"/);
  assert.match(panel, /querySelectorAll\('\[data-boss-watch-btn\]'\)/);
  const bind = panel.slice(panel.indexOf("querySelectorAll('[data-boss-watch-btn]')"), panel.indexOf("querySelectorAll('[data-boss-map]')"));
  assert.match(bind, /e\.stopPropagation\(\)/);
  assert.match(bind, /state\.bossWatch\.add\(watchKey\)/);
  assert.match(bind, /state\.bossWatchNames\[watchKey\] = watchName/);
  // เพิ่งเลือกตัวที่เกิดอยู่แล้ว → จำสถานะขอบไว้ ไม่เตือนย้อนหลัง
  assert.match(bind, /bossSpawnPrev\.set/);
  assert.match(panel, /bossWatchNames: \{\}/);
  assert.match(panel, /raw\.bossWatchNames/);
});

test('panel: เตือนครั้งเดียวต่อรอบ แยกคีย์ตามตัวบอส และไม่เตือนเมื่อปิด bossspawn', () => {
  assert.match(panel, /bridgeKey: `bossspawn:\$\{watchKey\}`/);
  // แผงใช้ตัวตรวจขอบร่วมกับ host ใน lib/boss-watch.js ไม่เขียนเงื่อนไขขอบแยกเอง
  assert.match(panel, /bossEdgeNewlySpawned\(state\.bossSpawnPrev, watchKey, spawned, b, now\)/);
  assert.doesNotMatch(panel, /wasSpawned/);
  assert.match(panel, /bossToastSeenFor/);
  // ตัวนับถึงเวลาเกิดแล้วสั่งตรวจการเตือนทันที ไม่รอ snapshot ถัดไป
  assert.match(panel, /if \(dueSpawn && state\.summary\)/);
  assert.match(panel, /enabled\?\.bossspawn !== false/);
  assert.match(panel, /'bossspawn'/);
  assert.match(panel, /key: 'bossspawn', name: 'บอสที่เลือกเกิด'/);
  // ไม่เกิดแล้วสถานะขอบกลับเป็น false ให้รอบหน้าเตือนใหม่ได้ (ฟังก์ชันร่วมจำสถานะให้)
  assert.match(panel, /bossEdgeNewlySpawned\(state\.bossSpawnPrev/);
});

test('panel: รายชื่อที่ติดตามในหน้าตั้งค่า ถอดออกได้ด้วยปุ่ม ×', () => {
  assert.match(panel, /data-boss-unwatch=/);
  assert.match(panel, /state\.bossWatchNames\?\.\[k\] \|\| k/);
  const unwatch = panel.slice(panel.indexOf('[data-boss-unwatch]'), panel.indexOf('[data-boss-unwatch]') + 500);
  assert.match(unwatch, /state\.bossWatch\.delete/);
  assert.match(unwatch, /delete state\.bossWatchNames/);
  assert.match(panel, /bossWatchNames/);
});

test('panel: โหมดบอสอย่างเดียวตอนปิดเทเลเมทรี เปิดเฉพาะตาราง/ประกาศ ไม่เปิดเก็บเต็ม', () => {
  assert.match(hookSrc, /let bossOnlyEnabled = false;/);
  assert.match(hookSrc, /function setBossOnlyEnabled/);
  assert.match(hookSrc, /__ncTelBossOnly === 1/);
  assert.match(hookSrc, /if \(!captureEnabled && !bossOnlyEnabled\) return;/);
  assert.match(preloadSrc, /telemetry:bossOnly/);
  assert.match(preloadSrc, /telemetry:bossTrace/);
  assert.match(panel, /syncBossOnlyWatch\(\)/);
  assert.match(panel, /msg\.type === 'bossOnlyAlert'/);
  assert.match(panel, /s\.bossRace \|\| s\.bossRaceLite/);
  assert.match(hookSrc, /เปิดเฉพาะตารางบอส \+ ข้อความประกาศ/);
  assert.match(hookSrc, /if \(en === bossOnlyEnabled\) \{[\s\S]{0,400}?return;/);
});

test('css: ปุ่มกระดิ่งและชิปบอสที่ติดตามมีสไตล์', () => {
  assert.match(css, /\.boss-watch-btn \{/);
  assert.match(css, /\.boss-watch-btn\.is-on \{/);
  assert.match(css, /\.boss-watch-chip \{/);
  assert.match(css, /\.boss-race-actions \{/);
});

test('หน้าบอส: ลายเซ็นเท่าเดิมไม่สร้างรายการใหม่ ตัวนับใช้ ticker แยก', () => {
  assert.match(panel, /if \(sig === state\.bossRaceSig && container\.querySelector\('\.boss-race-list'\)\) \{/);
  assert.match(panel, /tickBossCountdowns\(\);\s*return;/);
  assert.doesNotMatch(panel, /\(no early return: always re-render/);
});

test('ปิดเทเลเมทรี: แผงต้องอ่านตารางบอสจาก bossRaceLite ทั้งตอนสั่งติดตามและวาดหน้าบอส', () => {
  assert.match(panel, /state\.summary\?\.bossRace \|\| state\.summary\?\.bossRaceLite/);
  assert.match(panel, /const race = s\?\.bossRace \|\| s\?\.bossRaceLite;/);
});

test('ปุ่มบอสใหญ่ขึ้นกดง่าย: กระดิ่ง/แผนที่ 34px', () => {
  assert.match(css, /\.boss-watch-btn \{[\s\S]*?width: 34px; height: 34px;/);
  assert.match(css, /\.boss-race-map-btn \{[\s\S]*?width: 34px; height: 34px;/);
});

test('ลายเซ็นหน้าบอสครอบค่าที่วาดแถว: แมพปัจจุบัน HP สด ชื่อบอส', () => {
  assert.match(panel, /race\?\.currentMapId \|\| ''/);
  assert.match(panel, /v\.hp \|\| 0.*v\.maxHp \|\| 0/);
  assert.match(panel, /b\.finalName \|\| ''.*b\.lv \|\| ''.*b\.mapName \|\| ''/);
});

test('เตือนบอสตรงเมื่อไม่มีแผง: นับเฉพาะแผงที่ยังไม่ถูกทำลาย', () => {
  const host = fs.readFileSync(path.join(__dirname, '..', 'telemetry', 'host.js'), 'utf8');
  assert.match(host, /panel\.sender\.isDestroyed\(\)\) continue/);
  assert.match(host, /onBossOnlyAlert = options\.onBossOnlyAlert/);
});

test('panel: เตือนบอสข้ามจอ ส่งเสียง/หัวจอไปจอที่บอสเกิด ไม่ทิ้งเพราะดูคนละจอ', () => {
  assert.doesNotMatch(panel, /STOP wrong tab/);
  const handler = panel.slice(panel.indexOf("msg.type === 'bossOnlyAlert'"), panel.indexOf("msg.type === 'bossOnlyAlert'") + 1600);
  assert.match(handler, /alertBridge\(`bossspawn:\$\{alertTabId\}:\$\{key\}`, title,[\s\S]{0,200}alertTabId\)/);
});

test('panel: syncBossOnlyWatch ส่งเฉพาะตอนค่าเปลี่ยน ไม่ส่งซ้ำเองแล้ว (host ส่งซ้ำแทน)', () => {
  const fn = panel.slice(panel.indexOf('function syncBossOnlyWatch()'), panel.indexOf('function renderAlerts'));
  assert.doesNotMatch(fn, /15000/);
  assert.doesNotMatch(fn, /_bossOnlyBySlot/);
  assert.doesNotMatch(fn, /sentAt/);
  assert.match(fn, /_bossOnlySigBySlot/);
  assert.match(fn, /prevSig === sig/);
});

test('host: ส่งคำสั่งบอสอย่างเดียวซ้ำอยู่ที่ตัวจับเวลาเดียว ไม่เหลือลูปหลายจังหวะใน resetSlot', () => {
  const host = fs.readFileSync(path.join(__dirname, '..', 'telemetry', 'host.js'), 'utf8');
  assert.match(host, /BOSS_ONLY_RESEND_DELAYS_MS/);
  assert.match(host, /function wakeBossOnlyTimer\(\)/);
  assert.match(host, /function scheduleNextBossOnlyResend\(\)/);
  assert.doesNotMatch(host, /for \(const delay of \[0, 500, 1500, 4000\]\)/);
});

test('hook: รับคำสั่งบอสอย่างเดียวซ้ำ (ค่าเท่าเดิม) ให้ดึงตารางใหม่ ไม่คืนเงียบ', () => {
  assert.match(hookSrc, /bossOnly resend restart/);
  const same = hookSrc.slice(hookSrc.indexOf('hook bossOnly resend restart') - 400, hookSrc.indexOf('hook bossOnly resend restart'));
  assert.match(same, /lastBossRaceSig = ''/);
  assert.match(same, /startBossRaceFetch\(\)/);
});

test('panel+host: โหมดบอสอย่างเดียวทำงานทุกจอ ไม่ใช่แค่จอที่เลือกอยู่', () => {
  // แผง: ส่ง setBossOnly รายจอให้ state.tabs ทุกจอ (ไม่ใช่แค่ selectedTabId)
  assert.match(panel, /state\.tabs/);
  assert.match(panel, /\{[\s\S]{0,120}cmd: 'setBossOnly', tabId,[\s\S]{0,80}enabled: want/);
  assert.match(panel, /_bossOnlySigBySlot/);
  // host: มี syncAllBossOnly ที่ดูแลทุกจอและถูกเรียกตอน init/refreshTabs/ตั้งชุด/ปิดเก็บเต็ม
  const host = fs.readFileSync(path.join(__dirname, '..', 'telemetry', 'host.js'), 'utf8');
  assert.match(host, /function syncAllBossOnly\(reason\)/);
  assert.match(host, /syncAllBossOnly\('init'\)/);
  assert.match(host, /syncAllBossOnly\('refreshTabs'\)/);
  assert.match(host, /syncAllBossOnly\('setBossOnly'\)/);
  assert.match(host, /syncAllBossOnly\('capture-off'\)/);
});

test('panel: คีย์ cooldown ของเตือนบอสแยกต่อจอ กันสองจอกดกันเอง 5 นาที', () => {
  assert.match(panel, /bossspawn:\$\{alertTabId\}:\$\{key\}/);
});

test('boss-watch: ตัวตรวจขอบร่วม เตือนเฉพาะเปลี่ยนไม่เกิด -> เกิด ทั้ง Map และออบเจ็กต์', () => {
  const now = 1700000000000;
  // Map แบบแผง: ครั้งแรกที่เห็นว่าเกิดอยู่แล้วไม่เตือนย้อนหลัง
  const m = new Map();
  assert.equal(lib.bossEdgeNewlySpawned(m, 'b1', true, { next: now - 1000 }, now), false);
  assert.equal(m.get('b1'), true);
  // ยังเกิดต่อ ไม่เตือนซ้ำ
  assert.equal(lib.bossEdgeNewlySpawned(m, 'b1', true, { next: now - 1000 }, now), false);
  // ตาย/ไม่เกิด แล้วเกิดใหม่ -> เตือนครั้งเดียว
  assert.equal(lib.bossEdgeNewlySpawned(m, 'b1', false, {}, now), false);
  assert.equal(lib.bossEdgeNewlySpawned(m, 'b1', true, { next: now }, now), true);
  assert.equal(lib.bossEdgeNewlySpawned(m, 'b1', true, { next: now }, now), false);
  // ออบเจ็กต์ธรรมดาแบบ host: พฤติกรรมเดียวกัน
  const o = {};
  assert.equal(lib.bossEdgeNewlySpawned(o, 'b2', false, {}, now), false);
  assert.equal(lib.bossEdgeNewlySpawned(o, 'b2', true, { next: now }, now), true);
  // ครั้งแรกเห็นเกิดอยู่ + หน้าต่าง 2 นาที (host): เพิ่งเกิดใน 2 นาที -> เตือนทันที
  const o2 = {};
  assert.equal(lib.bossEdgeNewlySpawned(o2, 'b3', true, { next: now - 30000 }, now, { firstSeenMs: 120000 }), true);
  // ครั้งแรกเห็นเกิดอยู่แต่เกิดมานานเกิน 2 นาที -> ไม่เตือนย้อนหลัง
  const o3 = {};
  assert.equal(lib.bossEdgeNewlySpawned(o3, 'b4', true, { next: now - 121000 }, now, { firstSeenMs: 120000 }), false);
  // ครั้งแรกเห็นเกิดอยู่แต่ไม่มีเวลาเกิด (next=0) -> ไม่เตือน แม้มีหน้าต่าง
  const o4 = {};
  assert.equal(lib.bossEdgeNewlySpawned(o4, 'b5', true, { next: 0 }, now, { firstSeenMs: 120000 }), false);
});

test('panel+host: ใช้ตัวตรวจขอบและสูตรเกิดร่วมจาก lib/boss-watch.js ไม่เขียนซ้ำแยก', () => {
  const host = fs.readFileSync(path.join(__dirname, '..', 'telemetry', 'host.js'), 'utf8');
  // แผง import และใช้ฟังก์ชันร่วม
  assert.match(panel, /bossEdgeNewlySpawned/);
  // host โหลดไฟล์ร่วมใน loadEngine แบบเดียวกับ boss-art และใช้ทั้งสองฟังก์ชัน
  assert.match(host, /lib', 'boss-watch\.js'/);
  assert.match(host, /__ncBossIsSpawned/);
  assert.match(host, /__ncBossEdgeNewlySpawned/);
  // ห้ามสูตร spawned ซ้ำกลับมาใน host (roundLive / เงื่อนไข live-next-toast แยกเขียน)
  assert.doesNotMatch(host, /roundLive/);
  assert.doesNotMatch(host, /b\.live && roundLive/);
  // host ส่งหน้าต่าง 2 นาทีเดิมผ่าน opts ให้ฟังก์ชันร่วม
  assert.match(host, /firstSeenMs: 120000/);
});

test('host cleanup: ตัวจับเวลามีทางยิงครั้งเดียว ไม่มี ensure wrapper และทิ้งขอบบอสที่เลิกติดตาม', () => {
  const host = fs.readFileSync(path.join(__dirname, '..', 'telemetry', 'host.js'), 'utf8');
  // ทางยิงตัวจับเวลาเหลือจุดเดียว ใช้ร่วม wake/schedule
  assert.doesNotMatch(host, /function ensureBossOnlyTimer\(\)/);
  assert.equal((host.match(/function fireBossOnlyTimer\(\)/g) || []).length, 1);
  assert.match(host, /fireBossOnlyTimer\(\);\s*\}, ms\);/);
  assert.match(host, /fireBossOnlyTimer\(\);\s*\}, 0\);/);
  // ทิ้งขอบเก่าของบอสที่ไม่อยู่ในรอบนี้แล้ว (เลิกติดตาม/หายจากตาราง) กันกดเตือนครั้งแรก
  assert.match(host, /for \(const k of Object\.keys\(entry\.bossOnlyPrev\)\) if \(!\(k in spawnedByKey\)\) delete entry\.bossOnlyPrev\[k\];/);
  // แถวบอสสำหรับเตือนใช้แถวที่จับคู่แล้วตรง ๆ ไม่ค้นใหม่ด้วยคีย์คนละชุด
  assert.match(host, /spawnRowsByKey\[watchKey\] = b;/);
});
