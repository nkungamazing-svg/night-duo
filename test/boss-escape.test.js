'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

// อ่านไฟล์ฟาร์มตามลำดับ bridge (รวมทุกไฟล์ที่เกี่ยวงานฟาร์ม) ให้ข้อความตรงกับที่รันจริงในเกม
const readFarmSource = () => ['thai-patterns.js', 'farm-data.js', 'farm-maps.js', 'farm-shop.js', 'farm-potions.js', 'farm-loop.js', 'farm-quest.js', 'farm-mining-mode.js', 'farm-history.js', 'farm-travel.js', 'farm-run.js', 'farm.js']
  .map(name => fs.readFileSync(path.join(__dirname, '..', 'helper', name), 'utf8')).join('\n')
  .replace(/\r\n/g, '\n');

const farm = readFarmSource();
const main = fs.readFileSync(path.join(__dirname, '..', 'main.js'), 'utf8')
  .replace(/\r\n/g, '\n');
const spot = fs.readFileSync(path.join(__dirname, '..', 'helper', 'farm-spot-page.js'), 'utf8')
  .replace(/\r\n/g, '\n');

test('boss escape toggle and spare map select exist and save to preferences', () => {
  assert.match(farm, /data-boss-escape/);
  assert.match(farm, /data-boss-escape-map/);
  assert.match(farm, /bossEscape: bossEscapeToggle\.checked/);
  assert.match(farm, /bossEscapeMap: bossEscapeMapSelect\.value/);
});

test('spare map candidates require positive EXP, suitable fit, not camp, not deep dungeon path', () => {
  assert.match(farm, /function bossEscapeCandidate\(entry\)/);
  assert.match(farm, /entry\.fit === 'hard' \|\| entry\.fit === 'easy'/);
  assert.match(farm, /Number\(entry\.exp\) > 0/);
  assert.match(farm, /entry\.path\.length > 3/);
  assert.match(farm, /Forest Camp/);
});

test('boss detection in spot page excludes elite/champ and uses game boss flags only', () => {
  assert.match(spot, /request\.action === 'boss'/);
  assert.match(spot, /m\.elite \|\| m\.champ/);
  assert.match(spot, /NC\?\.BOSSES\?\.\[type\]|nc\?\.BOSSES\?\.\[type\]/);
  assert.match(spot, /m\.rootBoss \|\| m\.storyBoss/);
  assert.doesNotMatch(spot, /isKnownBoss\(/);
});

test('farm loop throws BossEscapeNeeded only when enabled, spare chosen, AUTO on, not already escaping', () => {
  assert.match(farm, /class BossEscapeNeeded/);
  assert.match(farm, /bossEscapeEnabled\(\) && autoOn\(\) && !bossEscapeState/);
  assert.match(farm, /liveBossHere\(\)/);
  assert.match(farm, /throw new BossEscapeNeeded\(boss\)/);
});

test('escape travel stops AUTO, warps in same channel via travel(), then opens AUTO at spare map', () => {
  assert.match(farm, /travelToBossEscape/);
  assert.match(farm, /press\(signal, hudAuto\(\), 'หยุด AUTO ไม่ได้'\)/);
  assert.match(farm, /travel\(signal, spareName/);
  assert.match(farm, /startFarming\(signal, null, null\)/);
});

test('while waiting at spare map, errors return to main farm loop instead of escaping the catch', () => {
  assert.match(farm, /catch \(waitError\)/);
  assert.match(farm, /if \(waitError instanceof BossEscapeNeeded\) continue;\s+\/\/ ระหว่างรอที่แมพสำรองเลือดต่ำ\/ตาย\/ยาหมด: ส่งกลับวงหลักจัดการแบบเดิม\s+nextBossEscapeAt = performance\.now\(\) \+ 60000;\s+throw waitError;/);
  // หนีไม่สำเร็จหรือกลับจุดเดิมแล้ว ต้องรอ 60 วินาทีก่อนหนีอีก กันวนวาร์ปไปมาสลับแมพ
  assert.match(farm, /let nextBossEscapeAt = 0/);
  assert.match(farm, /nextBossEscapeAt = performance\.now\(\) \+ 60000/);
  assert.match(farm, /if \(bossEscapeEnabled\(\) && autoOn\(\) && !bossEscapeState &&\s+performance\.now\(\) >= nextBossEscapeAt\)/);
});

test('boss check requires fresh online snapshot of this map, not a stale snapshot', () => {
  // ใช้ธงที่ telemetry/main-hook.js ใช้จริง (Online.enabled/status + snap.self) ไม่พึ่ง OnlineWorld.ready ซึ่ง main-hook.js ไม่ได้ใช้
  assert.match(spot, /nc\?\.Online\?\.enabled/);
  assert.match(spot, /Online\.status === 'online'/);
  assert.match(spot, /snap\.self\.dead <= 0 && snap\.self\.hp > 0/);
  assert.match(spot, /snap\.mapId === game\.mapId/);
  assert.match(spot, /Array\.isArray\(snap\.monsters\)/);
  assert.doesNotMatch(spot.slice(spot.indexOf("request.action === 'boss'")), /OnlineWorld\?\.ready/);
});

test('escape travel must confirm the spare map id before opening AUTO', () => {
  assert.match(farm, /if \(!spareId\) throw new Error\('แมพสำรองไม่มีรหัสแมพจริง/);
  assert.match(farm, /if \(!live\?\.map\) throw new Error\('ยังยืนยันแมพปัจจุบันไม่ได้หลังวาร์ปหนีบอส'\)/);
  assert.match(farm, /throw new BossEscapeNeeded\(boss\)/);
  assert.match(farm, /if \(boss && boss\.map === hereId\)/);
});

test('return to original map is timed by boss respawn window, not by camping', () => {
  assert.match(farm, /8 \* 60 \* 1000/);
  assert.match(farm, /บอสหมดเวลาแล้ว · กลับไปฟาร์มที่จุดเดิม/);
});

test('spare map is stored once in main and broadcast to every helper slot', () => {
  assert.match(main, /boss-escape-map\.json/);
  assert.match(main, /__NIGHTCAMP_HELPER_BOSS_ESCAPE_SET__/);
  assert.match(main, /__NIGHTCAMP_HELPER_BOSS_ESCAPE_GET__/);
  assert.match(main, /broadcastBossEscapeMap\(\)/);
  assert.match(main, /nightcamp-helper:boss-escape-map/);
  assert.match(farm, /nightcamp-helper:boss-escape-map/);
  assert.match(farm, /__NIGHTCAMP_HELPER_BOSS_ESCAPE_GET__/);
});
