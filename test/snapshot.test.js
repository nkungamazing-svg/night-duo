'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
// อ่านไฟล์ฟาร์มตามลำดับ bridge (รวมทุกไฟล์ที่เกี่ยวงานฟาร์ม) ให้ข้อความตรงกับที่รันจริงในเกม
const readFarmSource = () => ['thai-patterns.js', 'farm-data.js', 'farm-maps.js', 'farm-shop.js', 'farm-potions.js', 'farm-loop.js', 'farm-quest.js', 'farm-mining-mode.js', 'farm-history.js', 'farm-travel.js', 'farm-run.js', 'farm.js']
  .map(name => fs.readFileSync(path.join(__dirname, '..', 'helper', name), 'utf8')).join('\n');


const farm = readFarmSource();
const main = fs.readFileSync(path.join(__dirname, '..', 'main.js'), 'utf8');

test('manual snapshot button exists in the test tab', () => {
  assert.match(farm, /data-test-snapshot/);
  assert.match(farm, /ถ่ายจอ/);
  assert.match(farm, /testSnapshotButton\.addEventListener\('click', \(\) => \{/);
  assert.match(farm, /requestSnapshot\('manual'\)/);
});

test('snapshot request carries paired context for the log line', () => {
  assert.match(farm, /__NIGHTCAMP_HELPER_SNAPSHOT__/);
  assert.match(farm, /reason: String\(reason \|\| 'manual'\)/);
  assert.match(farm, /status: String\(status\.textContent/);
  assert.match(farm, /windows: \[\.\.\.new Set\(visibleWindows\)\]/);
  // กันถ่ายรัว: อย่างน้อย 3 วินาทีต่อภาพจากจอเดียวกัน
  assert.match(farm, /now - snapshotLastAt < 3000/);
});

test('abnormal points request a snapshot automatically', () => {
  // หาปุ่มไม่เจอตอนขายอุปกรณ์
  assert.match(farm, /requestSnapshot\('equip-debug', stage\)/);
  // บอทหยุดเอง
  assert.match(farm, /if \(state === 'stopped'\) requestSnapshot\('stopped'/);
  // ปิดหน้าขายไม่สำเร็จ (กันหน้าค้างข้ามรอบ)
  assert.match(farm, /requestSnapshot\('close-failed'\)/);
  // เริ่มเดินไปแมพฟาร์มไม่สำเร็จ: ถ่ายเฉพาะทางฟาร์ม (travel ส่ง snapshotOnFailure)
  assert.match(farm, /requestSnapshot\('begin-walk-failed', stage \+ ' id=' \+ id\)/);
  assert.match(farm, /failSnapshot\('drops-not-found'\)/);
  assert.match(farm, /failSnapshot\('walk-not-found'\)/);
  // ตัดออกแล้ว: ถ่ายทุกครั้งที่ปุ่มทดสอบพัง (ซ้ำกับ log error ที่มีอยู่แล้ว)
  assert.doesNotMatch(farm, /requestSnapshot\('test-error'\)/);
});

test('packaged release builds never capture a snapshot (local test runs only)', () => {
  // ชั้นหลักในโปรแกรมหลัก: ปฏิเสธก่อน capturePage เสมอ ไม่สนว่าสัญญาณมาจากไหน
  assert.match(main, /if \(app\.isPackaged\) return;/);
  // ชั้นที่สองในตัวช่วย: ธงถูกตั้งในสคริปต์ isolated ชุดเดียวกันก่อน mount (ไม่ใช่ฉีดทีหลังคนละโลก)
  const bridge = fs.readFileSync(path.join(__dirname, '..', 'helper-bridge.js'), 'utf8');
  assert.match(bridge, /snapshotDisabled = false/);
  assert.match(bridge, /globalThis\.__NIGHTCAMP_SNAPSHOT_DISABLED__ = true/);
  assert.match(bridge, /code: snapshotFlag \+ isolatedScript/);
  assert.match(main, /snapshotDisabled: app\.isPackaged/);
  assert.match(farm, /globalThis\.__NIGHTCAMP_SNAPSHOT_DISABLED__\) return;/);
  assert.match(farm, /testSnapshotButton\.hidden = true/);
  // ห้ามกลับไปฉีดธงช้าตอน did-finish-load แบบ main world (ตั้งหลัง helper mount แล้ว ปุ่มโผล่ก่อน)
  assert.doesNotMatch(main, /did-finish-load[\s\S]{0,400}__NIGHTCAMP_SNAPSHOT_DISABLED__/);
});

test('snapshot uses the hidden-view capture path, not a bare capturePage', () => {
  // จอซ่อนใน Night Mode: capturePage ตรง ๆ ได้ภาพว่าง ต้องใช้ captureSlotImage
  // ที่ย้ายจอไปนอกหน้าต่างชั่วคราวแล้วคืนที่เดิมให้ (ใช้ร่วมกับ Night Mode อยู่แล้ว)
  assert.match(main, /captureSlotImage\(slot\)\.then\(image => \{/);
  assert.match(main, /if \(!image \|\| isBlankImage\(image\)\) throw new Error\('จับภาพจอไม่ได้หรือภาพว่าง'\);/);
  assert.doesNotMatch(main, /wc\.capturePage\(\)\.then\(image => \{/);
});

test('snapshot files are capped per slot so they cannot grow without limit', () => {
  assert.match(main, /SNAPSHOT_KEEP_PER_SLOT = 100;/);
  assert.match(main, /function pruneSnapshots\(slotNumber\)/);
  // เก็บเฉพาะไฟล์ของจอนั้นที่ลงท้าย .png เรียงตามชื่อ (มีเวลาในชื่อ) แล้วลบตัวเก่าสุด
  assert.match(main, /name\.startsWith\(prefix\) && name\.endsWith\('.png'\)/);
  assert.match(main, /files\.slice\(0, extra\)/);
  assert.match(main, /fs\.unlinkSync\(path\.join\(SNAPSHOT_DIRECTORY, name\)\)/);
  // ลบหลังเขียนไฟล์ใหม่สำเร็จเท่านั้น และจดจำนวนที่ลบลง log คู่กัน
  assert.match(main, /const pruned = pruneSnapshots\(slot\.index \+ 1\);/);
  assert.match(main, /pruned=\$\{pruned\}/);
});

test('main saves the page image next to a paired slots.log line', () => {
  assert.match(main, /SNAPSHOT_DIRECTORY = path\.join\(LOG_DIRECTORY, 'snapshots'\)/);
  assert.match(main, /__NIGHTCAMP_HELPER_SNAPSHOT__/);
  assert.match(main, /wc\.capturePage\(\)/);
  assert.match(main, /image\.toPNG\(\)/);
  assert.match(main, /slot\$\{slot\.index \+ 1\} snapshot \$\{fileName\} reason=/);
  assert.match(main, /appendLog\('slots\.log', `slot.*snapshot failed/);
});
