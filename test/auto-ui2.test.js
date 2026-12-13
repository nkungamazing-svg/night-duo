'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { readFarmSource } = require('./farm-source.js');

const source = readFarmSource();

test('auto settings button: hudAuto stays autoT and auto settings are found via autoS then auto', () => {
  // ปุ่ม AUTO หลักบน HUD ยังเป็น data-a="autoT" (เปิด/หยุดฟาร์ม) ห้ามแก้ selector นี้
  assert.match(source, /const hudAuto = \(\) => visible\('#sq button\[data-a="autoT"\]'\);/);
  // ปุ่มตั้งค่า AUTO รุ่นใหม่เป็นเฟือง data-a="autoS" บน HUD; รุ่นเดิมอยู่ในเมนูเป็น data-a="auto"
  assert.match(source, /const autoSettingsButton = \(\) => visible\('#sq button\[data-a="autoS"\]'\) \|\| visible\('#sq button\[data-a="auto"\]'\)/);
});

test('openWindow uses autoSettingsButton as the only auto opener', () => {
  const startAt = source.indexOf('async function openWindow');
  assert.ok(startAt >= 0, 'expected openWindow');
  const body = source.slice(startAt, startAt + 1400);
  assert.match(body, /const findOpener = \(\) => action === 'auto' \? autoSettingsButton\(\) : visible\(selector\);/);
  assert.match(body, /if \(!findOpener\(\)\) \{/);
  assert.match(body, /\(\) => findOpener\(\) \|\| null/);
  assert.doesNotMatch(body, /data-a=.autoS/);
  assert.doesNotMatch(body, /candidates/);
  // selector ของปุ่มตั้งค่า AUTO อยู่เฉพาะที่นิยาม autoSettingsButton ใน farm.js
  assert.match(source, /const autoSettingsButton = \(\) => visible\('#sq button\[data-a="autoS"\]'\) \|\| visible\('#sq button\[data-a="auto"\]'\);/);
});

test('auto panel: range/all controls are spans now, not buttons', () => {
  // ทางระยะเป็น span[data-af] (ไม่มี :enabled) แต่ปุ่ม "ทั้งหมด" บนหน้าใหม่เป็น button จริง ใช้ :enabled ได้
  assert.match(source, /const rangeSelector = `\[data-af\]\[data-range="\$\{spot \? 'near' : 'map'\}"\]`;/);
  assert.match(source, /const range = spot \? 'Radius Around You' : 'Whole Map';/);
  assert.match(source, /controls\('\.aw-empty'\)\.some/);
  assert.match(source, /control\('\[data-af\]\[data-all="on"\]:enabled'\)/);
  assert.doesNotMatch(source, /button\[data-af\]\[data-range/);
});

test('auto panel: real-map monster list is label.mo[data-mon] with .ck.on and header all button', () => {
  // HTML จริงไร่ฟักทอง: รายชื่อ label.mo[data-mon] ใน .aw-mons[data-f="mons"]
  // ปุ่มทั้งหมด button[data-af][data-all="on"] และตัวเลือกครบ = ทุกตัวมี .ck.on
  assert.match(source, /const monstersShown = \(\) => controls\('\[data-mon\]'\);/);
  assert.match(source, /const emptyMapShown = \(\) => !controls\('\[data-mon\]'\)\.length/);
  assert.match(source, /controls\('\.aw-empty'\)\.some\(el => \/ไม่มีมอน\|No monsters\/i/);
  assert.match(source, /const allSelected = monsters => monsters\.length && monsters\.every\(m => m\.querySelector\('\.ck\.on'\)\)/);
  // แมพว่างต้องผ่านได้แม้ไม่มีปุ่มทั้งหมด: ทางรอต้องยอมรับ emptyMapShown อย่างเดียวด้วย
  assert.match(source, /emptyMapShown\(\) \|\| \(controls\('\[data-mon\]'\)\.length && control\('\[data-af\]\[data-all="on"\]:enabled'\)\)/);
  // เลือกครบอยู่แล้ว (หรือแมพว่าง) ห้ามกด "ทั้งหมด" ซ้ำ: กดเฉพาะตอนมีมอนและยังเลือกไม่ครบ
  assert.match(source, /if \(!emptyMapShown\(\) && !allSelected\(monstersShown\(\)\)\)/);
  // ยืนยันครบจากตัวที่มองเห็นบนหน้าจอจริงเท่านั้น ไม่นับตัวในสำเนา HTML ที่ซ่อนอยู่ (data-h)
  assert.doesNotMatch(source, /querySelectorAll\('\[data-mon\]'\)/);
  assert.doesNotMatch(source, /allSeenAt/);
  assert.doesNotMatch(source, /monsterListReady/);
  assert.doesNotMatch(source, /เกมยังไม่แสดงรายการมอนสเตอร์ให้เลือก/);
});

test('auto panel: new monster list without selector throws instead of faking success', () => {
  // เหลือเฉพาะทางหน้าเก่า/แมพว่าง: ถ้าไม่มี [data-mon] และไม่มีข้อความว่าง ชื่อเดิมต้องโยน
  assert.match(source, /'เกมยังไม่แสดงรายการมอนสเตอร์'/);
  // หน้าเดิมที่ยืนยันรายชื่อ [data-mon] ได้ ต้องยังกดทุกตัวและรอ .ck.on ทุกตัวตามเดิม
  assert.match(source, /monsters\.length && monsters\.every\(m => m\.querySelector\('\.ck\.on'\)\)/);
});

test('auto panel: start flag is set only after autoOn is confirmed', () => {
  assert.match(source, /press\(signal, start, 'กดปุ่มเริ่มฟาร์มไม่ได้'\);[\s\S]{0,200}await waitForAuto\(autoOn, 3500,[\s\S]{0,200}startedAuto = true;/);
  assert.doesNotMatch(source, /press\(signal, start, 'กดปุ่มเริ่มฟาร์มไม่ได้'\);\s*startedAuto = true;/);
});

test('auto panel: spot anchor failure still closes the panel if stopping AUTO fails', () => {
  const startAt = source.indexOf("if (spot && !farmSpotGame('anchor', spot))");
  assert.ok(startAt >= 0, 'expected spot anchor check');
  const body = source.slice(startAt, startAt + 600);
  assert.match(body, /try \{ press\(signal, hudAuto\(\), 'หยุด AUTO ไม่ได้'\); \} catch/);
  assert.match(body, /try \{ closeWindow\(signal, 'auto'\); \} catch/);
  assert.match(body, /throw new Error\('เกมยังล็อกรัศมีที่จุดฟาร์มไม่ได้'\);/);
});

test('auto panel: start button is still data-p3 go and the fold check is guarded', () => {
  assert.match(source, /const start = await waitForAuto\(\(\) => control\('button\[data-p3="go"\]:enabled'\),/);
  assert.doesNotMatch(source, /controls\('\[data-p3/);
  assert.match(source, /panel\.querySelector\('\[data-f="cols"\]'\)/);
});
