'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
// อ่านไฟล์ฟาร์มตามลำดับ bridge (รวมทุกไฟล์ที่เกี่ยวงานฟาร์ม) ให้ข้อความตรงกับที่รันจริงในเกม
const readFarmSource = () => ['thai-patterns.js', 'farm-data.js', 'farm-maps.js', 'farm-shop.js', 'farm-potions.js', 'farm-loop.js', 'farm-quest.js', 'farm-mining-mode.js', 'farm-history.js', 'farm-travel.js', 'farm-run.js', 'farm.js']
  .map(name => fs.readFileSync(path.join(__dirname, '..', 'helper', name), 'utf8')).join('\n');

const source = readFarmSource();

test('travel reads the in-game ทางไป label from the HUD', () => {
  assert.match(source, /function routeHintText\(\)/);
  assert.match(source, /#sq \[data-a="w-map"\] \.xl/);
  assert.match(source, /\.xl/);
  assert.match(source, /i\.qi/);
  assert.match(source, /function routeHintChain\(\)/);
  assert.match(source, /ทางไป\\s\*\\d\+\\s\*วาร์ป/);
  assert.match(source, /split\(\/\[>›»\]\/\)/);
  assert.match(source, /function routeHintEntries\(\)/);
  assert.doesNotMatch(source, /routeHintChain\(mapWindow\(\) \|\| map\)/);
});

test('travel presses นำทาง before reading the route label', () => {
  assert.match(source, /let routeChain = routeHintChain\(\);/);
  assert.match(source, /if \(!routeChain\.length\) \{[\s\S]{0,600}button\[data-route="/);
  assert.match(source, /press\(signal, routeBtn, 'กดปุ่มนำทางไปที่นี่ไม่ได้'\)/);
  assert.match(source, /กดนำทางก่อนดูเส้นทาง/);
  assert.match(source, /await waitFor\(signal, \(\) => routeHintChain\(\)\.length \? true : null, 4000/);
  assert.match(source, /กดนำทางแล้วแต่ป้ายทางไปยังไม่ขึ้น/);
  const pressIdx = source.indexOf("press(signal, routeBtn, 'กดปุ่มนำทางไปที่นี่ไม่ได้')");
  const routeNearIdx = source.indexOf('const routeNear = routeCandidates[0]');
  assert.ok(pressIdx > 0 && routeNearIdx > pressIdx, 'route press must precede routeNear');
});

test('route hint picks the last chain entry before the destination as nearest warp', () => {
  assert.match(source, /const routeNear = routeCandidates\[0\]/);
  assert.match(source, /ป้ายทางไปบอกจุดใกล้สุด/);
  assert.match(source, /ใช้จุดใกล้สุดตามป้ายทางไป/);
  assert.match(source, /กำลังวาร์ปไปจุดใกล้สุด[\s\S]{0,200}ตามป้ายทางไป/);
  assert.match(source, /if \(!ancestors\.length && !nearby\.length && !routeNear\)/);
});

test('route hint tries every chain candidate before walking', () => {
  assert.match(source, /const routeCandidates = routeEntries\.slice\(\)\.reverse\(\)/);
  assert.match(source, /arr\.findIndex\(other => other\.id === item\.id\) === index/);
  assert.match(source, /for \(let ci = 0; ci < routeCandidates\.length; ci\+\+\)/);
  assert.match(source, /const routeCand = routeCandidates\[ci\];/);
  assert.match(source, /selectMap\(signal, map, routeCand\.entry\.name, routeCand\.entry\)/);
  assert.match(source, /ลองจุดถัดไปตามป้ายทางไป/);
  assert.match(source, /จุดใกล้สุดตามป้ายทางไปทุกจุดวาร์ปไม่ได้ · เดินจากจุดปัจจุบัน/);
  assert.doesNotMatch(source, /จุดตามป้ายทางไป [\s\S]{0,80} วาร์ปไม่ได้ · เดินจากจุดปัจจุบัน/);
});

test('route hint example chain parses to the map before the destination', () => {
  const text = 'ทางไป 4 วาร์ป: เนินสุสานโบสถ์ร้าง  สวนรูปปั้นร้องไห้  หุบหมอกโลงศพ';
  const m = text.match(/ทางไป\s*\d+\s*วาร์ป\s*:\s*(.+)/i);
  assert.ok(m, 'label should match');
  const parts = m[1].split(/\s{2,}/).map(s => s.trim()).filter(Boolean);
  assert.deepEqual(parts, ['เนินสุสานโบสถ์ร้าง', 'สวนรูปปั้นร้องไห้', 'หุบหมอกโลงศพ']);
});
