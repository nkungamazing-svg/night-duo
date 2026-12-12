'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { readFarmSource } = require('./farm-source.js');

const source = readFarmSource();

// กรณีจริง 12/12/2569 20:31: หน้าซ่อมเปิดค้างอยู่แล้ว เห็นของต้องซ่อม 1 ชิ้น
// (คทาเบ้าหลอม 74% ปุ่ม ซ่อมทั้งหมด • 1 ชิ้น • 1,235 เหรียญ) แต่ bridge ยังบอก
// ว่าไม่ใกล้โรงตีเหล็ก repairViaCampBridge รอเดิน 45 วินาทีด้วย runStep
// -> farmStepRunner ลองใหม่ 3/3 -> GameWaitTimeout หลุดออกมาทั้งก้อน
// -> catch ใน repairAtCamp รับแค่ signal.aborted แล้วโยนต่อ จึงไม่เคยตกไป
//    หน้า Repair ที่เปิดอยู่ ปุ่มซ่อมไม่ถูกกด รอบค้างวนที่ข้อความเดิม
// แก้: ใน repairViaCampBridge เวลาเดินไม่ถึงให้ดัก GameWaitTimeout ภายใน
// แล้วคืน false ให้สองฟังก์ชันซ่อมไปต่อที่หน้า Repair เหมือนทางอื่น
test('repair walk: forge-walk timeout falls through to the Repair page', () => {
  const bridgeAt = source.indexOf('async function repairViaCampBridge');
  assert.ok(bridgeAt >= 0, 'repairViaCampBridge must exist');
  const bridgeBody = source.slice(bridgeAt, bridgeAt + 3600);

  // รอเดินอยู่ใน try ที่ดัก GameWaitTimeout แล้วคืน false ทันที (ไม่ผ่าน runStep/runOnce ครอบ)
  assert.match(bridgeBody, /catch \(error\) \{\s*if \(signal\.aborted \|\| !\(error instanceof GameWaitTimeout\)\) throw error;\s*return false;\s*\}/);
  assert.doesNotMatch(bridgeBody, /runStep\(\(\) => waitFor\(signal, \(\) => \{/);
  assert.doesNotMatch(bridgeBody, /await runOnce\(async/);

  // ทางตกต่อยังอยู่: สองฟังก์ชันซ่อมรับ false แล้วไปหน้า Repair ต่อ
  assert.match(source, /ลองซ่อมผ่านหน้า Repair/);
});

// HTML จริงหน้าซ่อม: <button data-durwalk="1">พาเดินไปหาป๋าหมูหริ่ง</button>
// ปุ่มนี้มีอยู่เฉพาะตอนยังเดินไม่ถึงโรงตีเหล็ก เดินถึงแล้วปุ่มหาย
// เดิมทางหน้า Repair รอปุ่มหาย 25 วินาทีแบบไม่ดัก timeout
// เดินไม่ถึงปุ่มยังอยู่ ข้อผิดพลาดหลุดทั้งก้อน ทั้งที่กดปุ่มเดิมซ้ำได้
// แก้: ครบเวลาแล้วยังเห็นปุ่ม ให้กดปุ่มเดิมอีกครั้งแล้วรอต่อหนึ่งรอบ
// ถ้ายังไม่ถึงให้โยนข้อความเดิมจบ ไม่วนซ้ำไม่จบ
test('repair walk: still-not-there button is pressed once more, then stops', () => {
  // รวมตรรกะสองจุดให้เป็นฟังก์ชันเดียว: walkToSmithAndWait
  // ตรวจว่ามีฟังก์ชันเดียว และสองจุดเดิมเรียกใช้ (ไม่เหลือสำเนาตรรกะซ้ำ)
  const fnAt = source.indexOf('async function walkToSmithAndWait');
  assert.ok(fnAt >= 0, 'walkToSmithAndWait must exist');
  assert.equal((source.match(/async function walkToSmithAndWait/g) || []).length, 1,
    'walkToSmithAndWait must be defined once');
  const fnEnd = source.indexOf('async function repairAtCampFromShop', fnAt);
  const fnBody = source.slice(fnAt, fnEnd > fnAt ? fnEnd : fnAt + 2600);
  // ปุ่มจริง data-durwalk="1" อ่านผ่าน walkToSmith() ที่นิยามแยกไว้
  assert.match(source, /const walkToSmith = \(\) => craftControl\('button\[data-durwalk="1"\]'\)/);
  assert.match(fnBody, /ยังเดินไม่ถึงป๋าหมูหริ่ง · กดปุ่มพาเดินอีกครั้ง/);
  assert.match(fnBody, /const again = walkToSmith\(\);\s*if \(!again\) throw error;/);
  assert.match(fnBody, /press\(signal, again, 'กดเดินไปหาช่างตีเหล็กไม่ได้'\);/);
  // รอเดินโดยตรง ไม่ผ่านตัวครอบหรือตัวรันลองใหม่วน (รอกู้การทำงานต่อไม่จบ)
  assert.doesNotMatch(fnBody, /runOnce\(async/);
  assert.doesNotMatch(fnBody, /await runStep\(/);
  // รอหายต้องอยู่ใน try ที่ดัก GameWaitTimeout ไม่หลุดลอยแบบเดิม
  assert.match(fnBody, /catch \(error\) \{\s*if \(signal\.aborted \|\| !\(error instanceof GameWaitTimeout\) \|\| attempt >= 1\) throw error;/);
  assert.match(fnBody, /ยังเดินไปไม่ถึงช่างตีเหล็ก/);
  // เงื่อนไขคืนปุ่มเดิมทันที (ไม่มีปุ่ม / ไม่มีอะไรต้องซ่อม) ต้องยังอยู่
  assert.match(fnBody, /if \(!walk \|\| nothingToRepair\(button\)\) return button;/);

  // สองจุดเดิมเรียกฟังก์ชันกลาง และไม่มีสำเนาตรรกะกดปุ่มเดินเหลืออยู่
  const calls = [...source.matchAll(/button = await walkToSmithAndWait\(signal, button\);/g)];
  assert.equal(calls.length, 2, 'both Repair-page fallbacks must call walkToSmithAndWait');
  // ไม่ส่ง runStep เข้าฟังก์ชันเดินอีก: ตัวรันลองใหม่วนเคยทำให้วนกู้การทำงานไม่จบ
  assert.doesNotMatch(source, /walkToSmithAndWait\(signal, runStep/);
  const sayWalkCount = (source.match(/กดปุ่มพาเดินอีกครั้ง/g) || []).length;
  assert.equal(sayWalkCount, 1, 'walk-again logic must live in one place only');
  assert.doesNotMatch(source, /const walk = walkToSmith\(\);\s*if \(walk && !nothingToRepair\(button\)\)/);
});

test('shop walk: bridge walk is re-issued on every retry via one shared helper (log 20:46-20:58)', () => {
  // shared helper is the only place that orders the walk inside the retried action
  const helperAt = source.indexOf('async function walkToCocoViaCamp');
  assert.ok(helperAt >= 0, 'walkToCocoViaCamp must exist');
  assert.equal((source.match(/async function walkToCocoViaCamp/g) || []).length, 1,
    'walkToCocoViaCamp must be defined once');
  const helperBody = source.slice(helperAt, source.indexOf('async function returnToShop', helperAt));
  assert.match(helperBody, /await runStep\(async \(\) => \{/);
  assert.match(helperBody, /let retryWalk = false;/);
  assert.match(helperBody, /if \(retryWalk\) \{/);
  assert.match(helperBody, /campBridge\(\{ action: 'walk-shop' \}\)/);
  assert.match(helperBody, /retryWalk = true;/);
  assert.match(helperBody, /60000, 'ยังเดินไปถึงร้านลุงโกโก้ไม่ได้', 300/);
  // both direct-walk callers go through the helper; no duplicated retry block remains
  assert.equal((source.match(/await walkToCocoViaCamp\(signal,/g) || []).length, 2,
    'both direct-walk sites must call walkToCocoViaCamp');
  assert.equal((source.match(/action: 'walk-shop'/g) || []).length, 3,
    'walk-shop orders: helper retry plus the two first orders in returnToShop and ensureCocoForBuy');
  assert.doesNotMatch(source, /await runStep\(\(\) => waitFor\(signal, \(\) => \{\s*const current = campState\(\);/);
});
