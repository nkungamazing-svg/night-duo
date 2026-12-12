'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
// อ่านไฟล์ฟาร์มตามลำดับ bridge (รวมทุกไฟล์ที่เกี่ยวงานฟาร์ม) ให้ข้อความตรงกับที่รันจริงในเกม
const readFarmSource = () => ['thai-patterns.js', 'farm-data.js', 'farm-maps.js', 'farm-shop.js', 'farm-potions.js', 'farm-loop.js', 'farm-quest.js', 'farm-mining-mode.js', 'farm-history.js', 'farm-travel.js', 'farm-run.js', 'farm.js']
  .map(name => fs.readFileSync(path.join(__dirname, '..', 'helper', name), 'utf8')).join('\n');

const source = readFarmSource();

// UI ใหม่ (2026-12-12): ตัวเปิดแผนที่ M เป็น div ใส่ canvas ไม่ใช่ button
// การ์ดรายละเอียดย้ายหัวชื่อแมพและป้าย Lv/EXP ไป [data-f="card"]
// เครื่องหมาย "เคยมาแล้ว · วาร์ปได้" ย้ายจาก data-nat-title ไป title ตรง ๆ
test('new map UI: map opener matches the div, card heading and tags are read, seen mark uses title', () => {
  assert.match(source, /const selector = `#sq button\[data-a="\$\{action\}"\], #sq \[data-a="\$\{action\}"\]`;/);
  assert.match(source, /const card = map\.querySelector\('\[data-f=.card.\]'\);/);
  assert.match(source, /const heading = card\?\.querySelector\('\.th'\)/);
  assert.match(source, /const tagRoot = map\.querySelector\('\[data-f=.card.\]'\)/);
  assert.match(source, /scope\.querySelectorAll\('i\.mw-seen'\)/);
  assert.match(source, /mark\.getAttribute\('data-nat-title'\) \|\| mark\.getAttribute\('title'\)/);
});

test('travel finds the nearest warpable ancestor before walking', () => {
  assert.match(source, /function nearestWarpAncestors\(entry\)/);
  assert.match(source, /function nearestWarpAncestor\(entry\)/);
  assert.match(source, /for \(let shared = path\.length - 1; shared >= 1; shared--\)/);
  assert.match(source, /path\[shared - 1\]/);
  assert.match(source, /remaining: path\.length - shared/);
});

test('nearest warp ancestors come from the destination path even when a parent has no catalog entry', () => {
  assert.match(source, /function nearestWarpAncestors\(entry\)/);
  assert.match(source, /const candidate = byId\.get\(ancestorId\) \|\| \{ name: ancestorId, region: entry\.region, path: path\.slice\(0, shared\) \}/);
  assert.match(source, /if \(cpath\.length && cpath\.length !== shared\) continue;/);
  assert.doesNotMatch(source, /if \(cpath\.length !== shared \|\| cpath\.at\(-1\) !== ancestorId\) continue;/);
});

test('nearest warp is only tried when direct warp is unavailable and spot is not pinned', () => {
  assert.match(source, /if \(preferWarp && !spot\)/);
  assert.match(source, /วาร์ปตรงไป .* ไม่ได้ · หาจุดวาร์ปใกล้สุด/);
  assert.match(source, /กำลังวาร์ปไปจุดใกล้สุด/);
  assert.match(source, /ถึงจุดวาร์ปใกล้สุดแล้ว · เดินต่อไป/);
  assert.match(source, /id = await selectMap\(signal, map, destination, entry\);[\s\S]{0,400}targetMap = id;/);
  // fallback: walk from current position, never fail travel just because nearest warp failed
  assert.match(source, /วาร์ปไปจุดใกล้สุดไม่สำเร็จ · เดินจากจุดปัจจุบัน/);
  assert.match(source, /จุดใกล้สุดวาร์ปไม่ได้ · เดินจากจุดปัจจุบัน/);
});

test('nearest warp verifies the live map id after warping', () => {
  // one shared checker for all three nearest-warp sites (route hint, nearby pin, ancestor)
  assert.match(source, /const arrivedNearWarp = \(nearId, name, departure\) => \(\) => \{/);
  assert.match(source, /return live \? live === nearId : atDestination\(name, departure\)/);
  assert.match(source, /arrivedNearWarp\(nearId, routeCand\.entry\.name, dep\)/);
  assert.match(source, /arrivedNearWarp\(nearId, nearPin\.entry\.name, dep\)/);
  assert.match(source, /arrivedNearWarp\(nearId, near\.entry\.name, dep\)/);
  assert.doesNotMatch(source, /const arrivedNear = \(\) => \{/);
});

test('nearest warp waits for the ancestor warp button instead of one instant check', () => {
  assert.match(source, /function nearestWarpButton\(signal, map, nearId, assistBeforeAuto\)/);
  assert.match(source, /nearOffer = await nearestWarpButton\(signal, map, nearId, assistBeforeAuto\);/);
  assert.match(source, /await waitForWarpCooldown\(\);/);
  assert.match(source, /walkButtonWaitMs = 12000/);
});

test('nearest warp says why it cannot try when no ancestor path is known', () => {
  assert.match(source, /if \(!ancestors\.length\) \{/);
  assert.match(source, /ไม่รู้จักเส้นทางพ่อของแมพนี้ · ไม่ลองจุดวาร์ปใกล้สุด/);
  assert.match(source, /await loadMaps\(signal\);/);
});

test('nearest warp uses the visited-and-warpable pin mark before falling back to the warp button', () => {
  assert.match(source, /function warpablePinIds\(map\)/);
  assert.match(source, /i\.mw-seen/);
  assert.match(source, /data-nat-title/);
  assert.match(source, /เคยมาแล้ว/);
  assert.match(source, /วาร์ปได้/);
  assert.match(source, /seenById\.has\(near\.id\)/);
  assert.match(source, /ตัวหมายวาร์ปได้/);
});

test('nearest warp falls back to nearby warpable pins beside a top-level map', () => {
  assert.match(source, /function nearbyWarpablePins\(map, targetId, seenById\)/);
  assert.match(source, /getBoundingClientRect\(\)/);
  assert.match(source, /Math\.hypot\(rect\.left \+ rect\.width \/ 2 - targetRect\.left - targetRect\.width \/ 2/);
  assert.match(source, /\.sort\(\(a, b\) => a\.distance - b\.distance\)/);
  assert.match(source, /const nearby = nearbyWarpablePins\(mapWindow\(\) \|\| map, id, seenById\);/);
  assert.match(source, /if \(!ancestors\.length && !nearby\.length && !routeNear\) \{[\s\S]{0,200}ไม่รู้จักเส้นทางพ่อ/);
  assert.match(source, /mapLabel\(nearby\[0\]\.entry\.name\)/);
});

test('nearest warp tries ancestors from closest to farther, then reselects the destination to walk', () => {
  assert.match(source, /function nearestWarpAncestors\(entry\)/);
  assert.match(source, /byId\.get\(ancestorId\)/);
  assert.match(source, /\.sort\(\(a, b\) => b\.shared - a\.shared\)/);
  assert.match(source, /const ancestors = nearestWarpAncestors\(liveEntry\)/);
  assert.match(source, /\.sort\(\(a, b\) => \(seenById\.has\(b\.id\) \? 1 : 0\) - \(seenById\.has\(a\.id\) \? 1 : 0\)\)/);
  assert.match(source, /for \(const near of ancestors\)/);
  assert.match(source, /อีกจุดที่ใกล้กว่าวาร์ปไม่ได้ · ลองจุดถัดไป/);
  assert.match(source, /map = await openWindow\(signal, 'M', mapWindow, assistBeforeAuto\);[\s\S]{0,200}id = await selectMap\(signal, map, destination, entry\);[\s\S]{0,80}targetMap = id;/);
});
