'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { readFarmSource } = require('./farm-source.js');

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
  // วงกลมเลขไม่โดนลูกศรบัง: วงกลมชั้น 3 สูงกว่าลูกศรวิ่งชั้น 1 และสว่างเมื่อลูกศรผ่านด้วย keyframes 3.2s เดียวกัน
  assert.match(source, /\.camp-flow-arrow \{[^}]*z-index:1;/);
  assert.match(source, /\.camp-step::before \{[^}]*z-index:3;[^}]*animation:campNumGlow 3\.2s ease-in-out var\(--camp-glow-delay, 0s\) infinite paused;/);
  assert.match(source, /@keyframes campNumGlow \{/);
  assert.match(source, /0% \{ border-color:var\(--dash-gold\); background:#2a2113; color:var\(--dash-gold\); box-shadow:0 0 7px 1px #ffd18466; text-shadow:0 0 5px #ffd18488; \}/);
  assert.match(source, /8% \{ border-color:var\(--dash-line\); background:var\(--dash-panel\); color:var\(--dash-faint\); box-shadow:none; text-shadow:none; \}/);
  assert.match(source, /Math\.max\(0, Math\.min\(1, bt\)\) \* 0\.82 \* 3\.2 - 3\.2/);
  assert.match(source, /\.camp-step\.is-open::before \{ animation:none; \}/);
  assert.doesNotMatch(source, /\.camp-step--locked\)::before \{ animation:none/);
  assert.match(source, /const frac = lineH > 0 \? Math\.max\(0, Math\.min\(1, \(stepRel - startMid\) \/ lineH\)\) : 0;/);
  assert.match(source, /details:has\(> summary\.is-running\) \.settings \.camp-step::before,[\s\S]*?details:has\(\.camp-step\.dragging\) \.settings \.camp-step::before \{ animation-play-state:running; \}/);
  assert.doesNotMatch(source, /--camp-step-top/);  assert.match(source, /--camp-glow-delay/);
  assert.match(source, /animation:campNumGlow 3\.2s ease-in-out var\(--camp-glow-delay, 0s\) infinite paused;/);
  // เส้นแนวตั้งจาก "กลับค่าย" ผ่าน 1–5 ไปจบที่ขอบบน "กลับไปฟาร์ม" + เส้นทองประวิ่งลง + หัวลูกศรวิ่งลงเส้น (ลูกเล่นทิศทาง)
  assert.match(source, /\.camp-flow::before \{[^}]*left:9px; top:var\(--camp-line-top, 29px\); width:2px;\s*height:var\(--camp-line-h, 0px\); background:#54452a;/);
  assert.match(source, /\.camp-flow::after \{[^}]*background-image:linear-gradient\(to bottom, var\(--dash-gold\) 0 7px, transparent 7px 14px\);[^}]*animation:campDashFlow 1\.1s linear infinite;/);
  assert.match(source, /@keyframes campDashFlow \{ from \{ background-position:0 -14px; \} to \{ background-position:0 0; \} \}/);
  assert.match(source, /\.camp-flow-arrow \{[^}]*border-top:9px solid var\(--dash-gold\);[^}]*animation:campArrowRun 3\.2s ease-in-out infinite;/);
  assert.match(source, /@keyframes campArrowRun \{/);
  assert.doesNotMatch(source, /--camp-flow-p/);
  assert.match(source, /82% \{ transform:translateY\(calc\(var\(--camp-line-top, 29px\) \+ var\(--camp-line-h, 0px\) - 9px\)\); opacity:1; \}/);
  assert.doesNotMatch(source, /--camp-run/);
  assert.match(source, /0% \{ transform:translateY\(var\(--camp-line-top, 29px\)\); opacity:1; \}/);
  assert.match(source, /flow\.style\.setProperty\('--camp-line-top', Math\.round\(startMid\) \+ 'px'\);/);
  assert.match(source, /\.camp-endpoint:not\(\.camp-endpoint--start\)::before \{[^}]*position:absolute; left:-20px; top:-9px;[^}]*border-top:9px solid var\(--dash-gold\);/);
  assert.match(source, /\.camp-flow::before/);
  assert.match(source, /<span class="camp-flow-arrow" data-camp-flow-arrow aria-hidden="true"><\/span>/);
  assert.match(source, /const refreshCampLine = \(\) => \{/);
  assert.match(source, /flow\.style\.setProperty\('--camp-line-h', lineH \+ 'px'\);/);
  // ลูกเล่นเส้นวิ่งแม้ระบบลดการเคลื่อนไหว: ไม่ซ่อนลูกศร/ไม่หยุดเส้นประ-แสงวงกลม และกฎทั่วหน้า 365 ต้องยกเว้น 3 ตัวนี้
  assert.doesNotMatch(source, /\.camp-flow-arrow \{ display:none; \}/);
  assert.match(source, /\.settings \.camp-flow-arrow \{ animation-duration:3\.2s !important; animation-iteration-count:infinite !important; \}/);
  assert.match(source, /\.settings \.camp-flow::after \{ animation-duration:1\.1s !important; animation-iteration-count:infinite !important; \}/);
  assert.match(source, /\.settings \.camp-step::before \{ animation-duration:3\.2s !important; animation-iteration-count:infinite !important; \}/);
  // ลูกเล่นวิ่งเฉพาะสถานะ: ว่าง = หยุดนิ่ง (เส้นประ paused ลูกศรซ่อน วง paused) ทำงานจริง/ทดสอบ (summary.is-running) หรือกำลังลาก (.dragging) จึงวิ่ง
  assert.match(source, /\.camp-flow::after \{[^}]*animation:campDashFlow 1\.1s linear infinite; animation-play-state:paused; \}/);
  assert.match(source, /\.camp-flow-arrow \{[^}]*display:none;/);
  assert.match(source, /\.camp-step::before \{[^}]*animation:campNumGlow 3\.2s ease-in-out var\(--camp-glow-delay, 0s\) infinite paused;/);
  assert.match(source, /details:has\(> summary\.is-running\) \.settings \.camp-flow::after,[\s\S]*?details:has\(\.camp-step\.dragging\) \.settings \.camp-flow::after \{ animation-play-state:running; \}/);
  assert.match(source, /details:has\(> summary\.is-running\) \.settings \.camp-flow-arrow,[\s\S]*?details:has\(\.camp-step\.dragging\) \.settings \.camp-flow-arrow \{ display:block; \}/);
  // แสงรอบวงเฉพาะจังหวะสว่างสูงสุด
  assert.match(source, /0% \{[^}]*box-shadow:0 0 7px 1px #ffd18466; text-shadow:0 0 5px #ffd18488; \}/);
  assert.match(source, /8% \{[^}]*box-shadow:none; text-shadow:none; \}/);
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

test('camp steps can be reordered with keyboard arrow buttons', () => {
  assert.equal((source.match(/<button type="button" class="camp-step-move" data-camp-move="-1"/g) || []).length, 4, 'one move-up button per draggable step');
  assert.equal((source.match(/<button type="button" class="camp-step-move" data-camp-move="1"/g) || []).length, 4, 'one move-down button per draggable step');
  assert.match(source, /const moveCampStep = \(el, direction\) => \{/);
  assert.match(source, /refreshCampMoveButtons\(\);/);
  assert.match(source, /moveButton\.addEventListener\('click', event => \{[\s\S]{0,180}?moveCampStep\(el, Number\(moveButton\.dataset\.campMove\)\);/);
  assert.match(source, /\.settings \.camp-step-move \{ flex:none; width:26px; min-height:26px;/);
});
