'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
// อ่านไฟล์ฟาร์มตามลำดับ bridge (รวมทุกไฟล์ที่เกี่ยวงานฟาร์ม) ให้ข้อความตรงกับที่รันจริงในเกม
const readFarmSource = () => ['thai-patterns.js', 'farm-data.js', 'farm-maps.js', 'farm-shop.js', 'farm-potions.js', 'farm-loop.js', 'farm-quest.js', 'farm-mining-mode.js', 'farm-history.js', 'farm-travel.js', 'farm-run.js', 'farm.js']
  .map(name => fs.readFileSync(path.join(__dirname, '..', 'helper', name), 'utf8')).join('\n');

const source = readFarmSource();

test('camp flow has fixed start and end blocks, a locked sell-materials block, and draggable middle steps', () => {
  assert.match(source, /data-camp-flow/);
  assert.match(source, /class="camp-endpoint camp-endpoint--start"[^>]*>[\s\S]{0,200}?<span>กลับค่าย<\/span><button[^>]*data-camp-start-caret[^>]*>\+<\/button><button[^>]*data-camp-reset[^>]*>ค่าเริ่มต้น<\/button>/);
// ปุ่ม + ในแถบกลับค่าย: กาง/พับรายการเหตุที่ทำให้กลับค่ายได้ โดยไม่แตะลำดับจิ๊กซอ
assert.match(source, /campStartCaret\?\.addEventListener\('click'/);
assert.match(source, /campStart\.classList\.toggle\('is-open'\)/);
assert.match(source, /กระเป๋าหนักถึงเกณฑ์ขาย/);
assert.match(source, /ยาหมดหรือยาใกล้หมด/);
assert.match(source, /เลือดต่ำตอนเปิดวาร์ปหนีตาย/);
assert.match(source, /ความทนต่ำ ต้องซ่อม/);
// ตัวเลขที่ผู้เล่นตั้งต้องโผล่ในรายการกลับค่าย และเปลี่ยนตามทันทีที่เปลี่ยน % ขาย/ซ่อม/เลือดต่ำ
assert.match(source, /data-camp-start-sellat/);
assert.match(source, /data-camp-start-repairat/);
assert.match(source, /data-camp-start-lowwarpat/);
assert.match(source, /const refreshCampStartNumbers = \(\) => \{/);
assert.match(source, /sellAtSelect\.addEventListener\('change'[\s\S]{0,160}?refreshCampStartNumbers\(\);/);
assert.doesNotMatch(source, /data-camp-start-lowwarp-state/);
assert.doesNotMatch(source, /const campStartSellAt =/);
assert.match(source, /const campStartNumbers = \{/);
assert.match(source, /data-camp-start-sellat><\/b>/);
assert.doesNotMatch(source, /data-camp-start-sellat>\$\{/);
assert.match(source, /repairAtSelect\.addEventListener\('change'[\s\S]{0,160}?refreshCampStartNumbers\(\);/);
assert.match(source, /lowWarpAtSelect\.addEventListener\('change'[\s\S]{0,160}?refreshCampStartNumbers\(\);/);
  assert.match(source, /class="camp-endpoint"[^>]*><span>กลับไปฟาร์ม<\/span><button[^>]*data-camp-test[^>]*>ทดสอบ<\/button>/);
  // ปุ่มทดสอบในแถบกลับไปฟาร์มต้องชิดขวา: แถบปลายเป็น flex แถวเดียวและปุ่มมี margin-left:auto
  assert.match(source, /\.camp-endpoint:not\(\.camp-endpoint--start\) \{ display:flex; align-items:center; \}/);
  assert.match(source, /\.camp-endpoint \[data-camp-test\] \{ margin-left:auto; \}/);
  const startAt = source.indexOf('>กลับค่าย<');
  const lockedAt = source.indexOf('data-camp-fixed="sellMaterials"');
  const stepsAt = source.indexOf('data-camp-steps');
  const endAt = source.indexOf('>กลับไปฟาร์ม<');
  assert.ok(startAt >= 0 && lockedAt > startAt && stepsAt > lockedAt && endAt > stepsAt,
    'locked sell-materials block must sit between start and draggable steps');
  // ขายวัสดุล็อก: ห้ามลาก ห้ามอยู่ในกล่องลำดับที่ลากได้ และต้องบอกเหตุผลในหน้า UI
  assert.match(source, /data-camp-fixed="sellMaterials"/);
  assert.doesNotMatch(source, /data-camp-step="sellMaterials"/);
  assert.doesNotMatch(source, /data-camp-fixed="sellMaterials"[^>]*draggable/);
  assert.match(source, /ล็อกไว้เป็นขั้นแรก ย้ายลำดับไม่ได้/);
  assert.match(source, /ต้องเปิดร้านลุงโกโก้และอ่านยอดเงินก่อน/);
  assert.match(source, /camp-step--locked/);
  for (const id of ['sellEquip', 'depositEquip', 'depositMaterials', 'repair']) {
    assert.match(source, new RegExp(`data-camp-step="${id}" draggable="true"`), id + ' must be a draggable step');
  }
});

test('camp order is saved, validated, and read back on load (locked sell-materials excluded)', () => {
  assert.match(source, /const campStepIds = \['sellEquip', 'depositEquip', 'depositMaterials', 'repair'\];/);
  assert.doesNotMatch(source, /const campFixedStepId/);
  assert.doesNotMatch(source, /const campStepIds = \[[^\]]*'sellMaterials'/);
  assert.match(source, /const campStepOrder = \(saved\) => \{/);
  assert.match(source, /\.filter\(id => campStepIds\.includes\(id\)\)/);
  assert.match(source, /let campOrder = campStepOrder\(preferences\.campOrder\);/);
  assert.match(source, /sellAt, sellCoinLimit, campOrder,/);
  // ลากจบแล้วต้องอ่านลำดับจาก DOM ปัจจุบัน ไม่ใช่จากรายการเดิม
  assert.match(source, /campOrder = campStepOrder\(\s*\[\.\.\.campStepsBox\.querySelectorAll\('\[data-camp-step\]'\)\]/);
});

test('each jigsaw block carries its own numbers', () => {
  // ขายวัสดุ: เกณฑ์น้ำหนัก + เกณฑ์เงินสดฝากแทนขาย อยู่ในบล็อกเดียวกัน
  assert.match(source, /data-sell-at/);
  assert.match(source, /data-sell-coin-limit/);
  // ขายอุปกรณ์: เกรด + เก็บชิ้นดีสุด + รวมชิ้นตีบวก
  assert.match(source, /data-sell-equip-grades/);
  assert.match(source, /data-sell-equip-keepbest/);
  assert.match(source, /data-sell-equip-enhanced/);
  // ซ่อม: เกณฑ์ความทน + ติ๊กซ่อมทุกครั้งที่กลับค่าย
  assert.match(source, /data-auto-repair/);
  assert.match(source, /data-repair-at/);
  assert.match(source, /data-repair-every>/);
  assert.match(source, /ซ่อมทุกครั้งที่กลับค่าย/);
});

test('each step shows only its heading first and expands one at a time', () => {
  // ทุกขั้นมีปุ่ม + / − สำหรับเปิดรายละเอียด ค่าอยู่ในตัวบล็อกที่จะแสดงเมื่อกางเท่านั้น
  const carets = source.match(/class="camp-step-caret"[^>]*data-camp-caret/g) || [];
  assert.equal(carets.length, 5, 'expected a + / − caret button on every camp step');
  assert.doesNotMatch(source, /data-camp-head/);
  assert.match(source, /el\.querySelector\('\[data-camp-caret\]'\)\?\.addEventListener\('click'/);
  assert.match(source, /\.camp-step-body \{ display:none/);
  assert.match(source, /\.camp-step\.is-open \.camp-step-body \{ display:block/);
  assert.match(source, /const setCampStepOpen = \(stepEl, open\) => \{/);
  assert.match(source, /for \(const other of campAllStepEls\(\)\) setCampStepOpen\(other, false\);/);
  assert.match(source, /if \(willOpen\) setCampStepOpen\(el, true\);/);
  assert.match(source, /aria-expanded/);
  // เลขลำดับตามตำแหน่งจริงและเส้นเชื่อมเส้นทาง กลับค่าย -> ... -> กลับไปฟาร์ม
  assert.match(source, /const refreshCampNumbers = \(\) => \{/);
  assert.match(source, /refreshCampNumbers\(\);/);
  assert.match(source, /content:attr\(data-camp-num\)/);
  assert.match(source, /\.camp-flow::before/);
  assert.doesNotMatch(source, /\.camp-steps \.camp-step--locked \{ display:none/);
  assert.match(source, /\.camp-steps \{ display:grid; gap:8px;/);
  assert.doesNotMatch(source, /\.camp-steps \{[^}]*border-left:2px solid/);
  // แบบจากรูปตัวอย่าง: ป้าย + / − บนหัวขั้น และแถบสรุปเส้นทางเป็นชิปด้านล่าง
  assert.match(source, /class="camp-step-caret"[^>]*>\+</);
  assert.match(source, /caret\.textContent = open \? '−' : '\+'/);
  assert.match(source, /data-camp-path-chips/);
  assert.match(source, /เส้นทางปัจจุบัน/);
  assert.match(source, /const refreshCampPath = \(\) => \{/);
  assert.match(source, /dataset\.campChip/);
  assert.match(source, /camp-path-chip\.is-running/);
  assert.match(source, /camp-path-chip\.is-done/);
  assert.match(source, /camp-path-chip\.is-skipped/);
  assert.match(source, /const setCampRunStep = /);
  assert.match(source, /const doneCampRunStep = /);
  assert.match(source, /const skippedCampRunStep = /);
  // ฝากไม่มีของ ('empty') และฝากแล้วน้ำหนักไม่ลด ('skipped') = ข้าม (is-skipped) ไม่ใช่เสร็จ (is-done เขียว)
  assert.match(source, /if \(outcome === 'empty' \|\| outcome === 'skipped'\) skippedCampRunStep\(id\);/);
  assert.match(source, /else doneCampRunStep\(id\);/);
  assert.match(source, /run === 'skipped' \? ' is-skipped'/);
  assert.match(source, /run === 'running' \? ' is-running'/);
  assert.match(source, /clearStep\('ขายอุปกรณ์',[\s\S]{0,120}?\), 'sellEquip'\);/);
  assert.match(source, /clearStep\('ฝากอุปกรณ์',[\s\S]{0,120}?\), 'depositEquip'\);/);
  assert.match(source, /clearStep\('ฝากวัสดุ',[\s\S]{0,120}?\), 'depositMaterials'\);/);
  assert.match(source, /clearStep\('ซ่อม',[\s\S]{0,120}?\), 'repair'\);/);
  assert.match(source, /if \(sellMaterialsToo\) setCampRunStep\('sellMaterials'\);/);
  // ปุ่มค่าเริ่มต้นในแถบกลับค่าย: คืนลำดับเดิมและบันทึกลง preferences ทันที
  assert.match(source, /data-camp-reset/);
  assert.match(source, /campOrder = campStepOrder\(campStepIds\);\s*applyCampOrder\(\);\s*saveSettings\(\);/);
  // ปุ่มทดสอบในแถบกลับไปฟาร์ม: รัน sellMaterials ด้วย campOrder ปัจจุบัน ไม่คืนลำดับ
  assert.match(source, /data-camp-test/);
  assert.match(source, /action: 'campFlow'/);
  assert.match(source, /sellMaterials\(signal, runStep, \{ warpBeforeSale: true, onTravelPoll: travelHealPoll\(signal\), sellMaterialsToo: sellToggle\.checked \}\)/);
  // ลากได้ทั้งแถบหัวข้อของขั้น ไม่มีจุดจับ ⋮⋮ แล้ว · ยกเว้นปุ่ม + / − และช่องตั้งค่าข้างใน
  assert.doesNotMatch(source, /data-camp-grip/);
  assert.doesNotMatch(source, /camp-step-grip/);
  assert.match(source, /ลากทั้งแถบของขั้นเพื่อสลับลำดับ/);
  assert.match(source, /ลากทั้งแถบเพื่อสลับลำดับ/);
  assert.match(source, /closest\('input, select, textarea, label, button'\)/);
  assert.match(source, /el\.draggable = !event\.target\.closest/);
  // ส่วนเกินรอบลากทั้งแถบ: gate ต้องยังใช้ได้หลังตัดตัวซ้ำออก
  assert.match(source, /el\.addEventListener\('pointerdown'/);
  assert.doesNotMatch(source, /closest\('input, select, textarea, label, button, \[data-camp-caret\]'\)/);
  assert.doesNotMatch(source, /camp-step-mainwrap/);
  assert.doesNotMatch(source, /path-label[^>]*data-camp-path-label/);
  assert.match(source, /aria-label="เปิดรายละเอียด ขายวัสดุ"/);
  assert.doesNotMatch(source, /_campDragTimer/);
  assert.doesNotMatch(source, /campDragMoved/);
  // ปุ่มทดสอบต้องไม่เปิดร้านซ้ำก่อนเรียก sellMaterials (sellMaterials เปิดร้านเองข้างในแล้ว)
  const campFlowAt = source.indexOf("action: 'campFlow'");
  const campFlowSrc = source.slice(campFlowAt, campFlowAt + 700);
  assert.doesNotMatch(campFlowSrc, /openUncleCocoShop/);
  assert.doesNotMatch(campFlowSrc, /warpToForestCamp/);
  assert.doesNotMatch(campFlowSrc, /stopAutoBefore/);
});

test('runner walks campOrder after the locked sell-materials step, with no hidden skip', () => {
  assert.doesNotMatch(source, /if \(id === 'sellMaterials'\) continue;/);
  assert.match(source, /for \(const id of campOrder\) \{/);
  assert.match(source, /id === 'sellEquip' && sellEquipToggle\.checked/);
  assert.match(source, /id === 'depositEquip' && depositEquipToggle\.checked/);
  // ซ่อมทุกครั้งต้องข้ามเกณฑ์ % แต่ยังต้องติ๊กเปิดซ่อมอยู่
  assert.match(source, /id === 'repair' && autoRepairToggle\.checked &&\s*\(\(repairEveryToggle && repairEveryToggle\.checked\) \|\| weaponRepairWarning\(\)\)/);
  assert.match(source, /repairEvery: !!\(repairEveryToggle && repairEveryToggle\.checked\)/);
  assert.match(source, /preferences\.repairEvery === true/);
  // เส้นทางซ่อมเดิมตอนฟาร์มยังอยู่ครบ ไม่ถูกแทนที่ด้วยขั้นจิ๊กซอ
  assert.match(source, /await repairAtCamp\(signal, runStep\);/);
  assert.match(source, /async function repairAtCampFromShop\(signal, runStep\) \{/);
});
