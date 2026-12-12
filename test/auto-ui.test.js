'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
// อ่านไฟล์ฟาร์มตามลำดับ bridge (รวมทุกไฟล์ที่เกี่ยวงานฟาร์ม) ให้ข้อความตรงกับที่รันจริงในเกม
const readFarmSource = () => ['thai-patterns.js', 'farm-data.js', 'farm-maps.js', 'farm-shop.js', 'farm-potions.js', 'farm-loop.js', 'farm-quest.js', 'farm-mining-mode.js', 'farm-history.js', 'farm-travel.js', 'farm-run.js', 'farm.js']
  .map(name => fs.readFileSync(path.join(__dirname, '..', 'helper', name), 'utf8')).join('\n');

const source = readFarmSource();

test('new AUTO button UI: autoOn reads the on class and still falls back to the ON label', () => {
  assert.match(source, /const hudAuto = \(\) => visible\('#sq button\[data-a="autoT"\]'\);/);
  assert.match(source, /if \(button\.classList\.contains\('on'\)\) return true;/);
  assert.match(source, /button\.querySelector\('\[data-f="afon"\]'\)/);
});

test('startFarming presses the HUD AUTO button first for whole-map farm (new UI)', () => {
  // HTML จริง: ปิด = class "ghost ay" + [data-f="afon" hidden] · เปิด = class "ghost ay on" + afon โชว์
  // ทางแผงเดิมอาศัย [data-a="auto"] เปิดแผง + data-p3="go" ซึ่ง UI ใหม่ไม่มีให้เป็นทางหลักแล้ว
  const startAt = source.indexOf('async function startFarming');
  assert.ok(startAt >= 0, 'expected startFarming');
  const head = source.slice(startAt, startAt + 1800);
  assert.match(head, /if \(!spot\) \{/);
  assert.match(head, /const hud = !autoOn\(\) && hudAuto\(\);/);
  assert.match(head, /press\(signal, hud, 'กดปุ่ม AUTO บนหน้าจอไม่ได้'\);/);
  assert.match(head, /await waitForAuto\(autoOn, 2500/);
  assert.match(head, /startedAuto = true;/);
  // กด HUD ไม่ติด (เกมเปิดแผงแทน) ให้ไหลลงทางแผงเดิม ไม่โยนทิ้งรอบ
  assert.match(head, /เกมเปิดแผงแทน: ไปทางแผงเดิมต่อด้านล่าง/);
  assert.match(head, /const panel = await openWindow\(signal, 'auto', autoWindow, assistBeforeAuto\);/);
  // จุดปักหมุดห้ามใช้ทาง HUD: ต้องตั้งรัศมี near ในแผงก่อน
  assert.doesNotMatch(head, /if \(spot\) \{[\s\S]{0,200}press\(signal, hud/);
});
