'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
// อ่านไฟล์ฟาร์มตามลำดับ bridge (รวมทุกไฟล์ที่เกี่ยวงานฟาร์ม) ให้ข้อความตรงกับที่รันจริงในเกม
const readFarmSource = () => ['thai-patterns.js', 'farm-data.js', 'farm-maps.js', 'farm-shop.js', 'farm-potions.js', 'farm-loop.js', 'farm-quest.js', 'farm-mining-mode.js', 'farm-history.js', 'farm-travel.js', 'farm-run.js', 'farm.js']
  .map(name => fs.readFileSync(path.join(__dirname, '..', 'helper', name), 'utf8')).join('\n');

const source = readFarmSource();

test('ensureFarmAuto starts AUTO when the live map id matches the destination', () => {
  assert.match(source, /async function ensureFarmAuto\(arrivalZone, onPoll = assistBeforeAuto\)/);
  assert.match(source, /const targetMapId = maps\.get\(destination\)\?\.path\?\.\at\(-1\);/);
  assert.match(source, /const readArrivedByMapId = \(\) => \{/);
  assert.match(source, /return liveMapId === targetMapId;/);
  assert.match(source, /if \(readArrivedByMapId\(\) === false\) return false;/);
  assert.match(source, /if \(readArrivedByMapId\(\) !== true && !spot && zone && zone !== arrivalZone && !atDestination\(destination\)\) return false;/);
  assert.match(source, /say\('ถึง ' \+ mapLabel\(destination\) \+ ' แล้ว · กำลังเปิด AUTO'\);[\s\S]{0,120}await startFarming\(signal, onPoll, spot\);/);
});

test('ensureFarmAuto waits for the live map id before deciding arrival (new warp UI loads slowly)', () => {
  // วาร์ปแล้วไม่เปิดอะไรเลย: เช็กครั้งแรก map id ยังเป็นแมพเก่า/ชื่อโซนหัว HUD ค้าง
  // ทำให้เส้น not-arrived คืน false เงียบ ๆ ลูปหลัก continue ไม่เคยเปิดหน้าต่าง AUTO
  assert.match(source, /if \(!spot && readArrivedByMapId\(\) !== true && targetMapId\) \{/);
  assert.match(source, /await runStep\(\(\) => waitFor\(signal, \(\) => readArrivedByMapId\(\) === true, 8000,/);
  assert.match(source, /'ยังยืนยันแมพปลายทางไม่ได้'/);
  // ชื่อโซนหัว HUD ต้องอ่านหลังรอ map drop ไม่ใช่ค่าที่จับไว้ก่อนรอ (วาร์ป UI ใหม่หัวโซนเปลี่ยนช้า)
  const waitAt = source.indexOf('ยังยืนยันแมพปลายทางไม่ได้', source.indexOf('async function ensureFarmAuto'));
  const zoneAt = source.indexOf('const zone = currentZone();', source.indexOf('async function ensureFarmAuto'));
  assert.ok(waitAt > 0 && zoneAt > waitAt, 'currentZone must be read after the arrived wait');
});

test('main farm loop logs map-id arrival before opening AUTO', () => {
  assert.match(source, /map id ตรงปลายทาง · ถึง/);
  assert.match(source, /กำลังเปิด AUTO/);
});
