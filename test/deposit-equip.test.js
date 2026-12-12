'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
// อ่านไฟล์ฟาร์มตามลำดับ bridge (รวมทุกไฟล์ที่เกี่ยวงานฟาร์ม) ให้ข้อความตรงกับที่รันจริงในเกม
const readFarmSource = () => ['thai-patterns.js', 'farm-data.js', 'farm-maps.js', 'farm-shop.js', 'farm-potions.js', 'farm-loop.js', 'farm-quest.js', 'farm-mining-mode.js', 'farm-history.js', 'farm-travel.js', 'farm-run.js', 'farm.js']
  .map(name => fs.readFileSync(path.join(__dirname, '..', 'helper', name), 'utf8')).join('\n');

const source = readFarmSource();

test('equipment deposit tab is matched by its own label', () => {
  assert.match(source, /depositEquipTabLabel = \/\^\(\?:อุปกรณ์\|คลังอุปกรณ์\|Equipment\)\$\//);
  assert.match(source, /const depositEquipTab = \(\) => storageButtons\(\)\.find/);
});

test('deposit primary button accepts the equipment-all label', () => {
  assert.match(source, /ฝาก\(\?:วัสดุ\|อุปกรณ์\)\?ทั้งหมด/);
});

test('equipment deposit reuses the shared confirm flow after selecting its tab', () => {
  assert.match(source, /async function depositEquipment\(signal, runStep = runOnce, onPoll\)/);
  assert.match(source, /findTab: depositEquipTab, kind: 'อุปกรณ์'/);
  // the tab is looked up after the storage window is opened, and deposit only
  // runs once that tab carries the active marker (class 'on')
  assert.match(source, /const targetTab = findTab\(\);/);
  assert.match(source, /waitFor\(signal, \(\) => findTab\(\)\?\.classList\.contains\('on'\) && findTab\(\), 4000,/);
});

test('equipment deposit runs after selling on every camp trip when the option is on (no weight gate)', () => {
  const clearAt = source.indexOf('const clearHeavyBag = async ({ forceDepositMaterials = false } = {}) =>');
  assert.ok(clearAt >= 0, 'expected shared clearHeavyBag');
  const clearSrc = source.slice(clearAt, clearAt + 1800);
  assert.match(clearSrc, /depositEquipToggle\.checked/);
  assert.match(clearSrc, /depositEquipment\(signal, runStep, onTravelPoll\)/);
  assert.doesNotMatch(clearSrc, /depositEquipToggle\.checked && \(weight/);
});

test('deposit waits until the weight settles before finishing (items land one by one)', () => {
  assert.match(source, /function depositSettleRead\(before\)/);
  assert.match(source, /stableSince/);
  assert.match(source, /verifyGameAction\(signal, runStep, depositSettleRead\(before\)/);
});

test('deposit skips to the next step when weight does not drop within 3 seconds', () => {
  // กดยืนยันฝากแล้วน้ำหนักต้องลดภายใน 3 วินาที ไม่ลดให้ข้ามไปขั้นถัดไปเลย
  // เดิมรอ verifyGameAction 90000 แล้ววนลองซ้ำจนรอบค้าง
  assert.match(source, /}, 3000, 'น้ำหนักหลังฝากยังไม่ลด', 100, false, onPoll\)/);
  assert.match(source, /return before !== null && load !== null && load < before;/);
  assert.match(source, /say\('ฝาก' \+ kind \+ 'แล้วน้ำหนักไม่ลดภายใน 3 วินาที · ข้ามไปขั้นต่อไป'\);/);
  assert.match(source, /return 'skipped';/);
  assert.doesNotMatch(source, /throw new Error\('ฝาก' \+ kind \+ 'เข้าคลังไม่สำเร็จ · น้ำหนักยังไม่ลด'\);/);
  // ลดแล้วแต่ยังไม่นิ่ง: ชุดเวลาต้องสั้น (8000) ไม่ใช่ 90000 แบบเดิม
  assert.doesNotMatch(source, /depositSettleRead\(before\),\s*90000/);
  assert.match(source, /depositSettleRead\(before\),\s*8000,/);
});

test('deposit equipment setting is persisted and has a test button', () => {
  assert.match(source, /data-deposit-equip/);
  assert.match(source, /depositEquip: depositEquipToggle\.checked/);
  assert.match(source, /data-test-deposit-equip/);
  assert.match(source, /action: 'depositEquip'/);
});

test('camp trip sells before depositing: sell equipment, deposit equipment, deposit remaining materials last', () => {
  // ขายวัสดุล็อกเป็นขั้นแรก · ลำดับที่เหลือในจิ๊กซอเรียงตาม campStepIds
  assert.match(source, /const campStepIds = \['sellEquip', 'depositEquip', 'depositMaterials', 'repair'\];/);
  const clearAt = source.indexOf('const clearHeavyBag = async ({ forceDepositMaterials = false } = {}) =>');
  assert.ok(clearAt >= 0, 'expected shared clearHeavyBag');
  const clearSrc = source.slice(clearAt, clearAt + 2400);
  const sellEquipAt = clearSrc.indexOf('sellEquipment(signal, runStep, onTravelPoll)');
  const depositEquipAt = clearSrc.indexOf('depositEquipment(signal, runStep, onTravelPoll)');
  const depositMatAt = clearSrc.indexOf('depositMaterials(signal, runStep, onTravelPoll)');
  assert.ok(sellEquipAt >= 0 && depositEquipAt >= 0 && depositMatAt >= 0);
  assert.ok(sellEquipAt < depositEquipAt && depositEquipAt < depositMatAt,
    'expected sell -> deposit equip -> deposit materials last');
  // ฝากวัสดุ: ต้องติ๊กฝากวัสดุเอง + ผูกเกณฑ์น้ำหนักไว้เหมือนเดิม (หรือบังคับตอนเงินสดถึงเกณฑ์) ไม่ฝากมั่วทุกครั้ง
  assert.match(clearSrc, /id === 'depositMaterials' && depositMaterialsToggle\.checked &&\s*\(forceDepositMaterials \|\| \(weight\(\) \?\? 0\) >= activeSellAt\(\)\)/);
  assert.match(source, /data-deposit-materials>/);
  assert.match(source, /depositMaterialsToggle\.checked = preferences\.depositMaterials !== false/);
  assert.match(source, /depositMaterials: depositMaterialsToggle\.checked,/);
});
