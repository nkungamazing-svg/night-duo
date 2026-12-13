'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { readFarmSource } = require('./farm-source.js');

const source = readFarmSource();

function bodyOf(startNeedle, endNeedle) {
  const start = source.indexOf(startNeedle);
  assert.ok(start >= 0, 'missing: ' + startNeedle);
  const end = source.indexOf(endNeedle, start);
  assert.ok(end > start, 'missing end after: ' + startNeedle);
  return source.slice(start, end);
}

test('walk heal: shared poll delegates to travelHealPoll and skips the camp shops', () => {
  const body = bodyOf('const walkHealPoll = signal => {', 'async function sellMaterials');
  // ทางเดียวเท่านั้น: ติ๊ก+เกณฑ์+จังหวะเว้น 1 วินาที+เงื่อนไขค่ายอยู่ใน travelHealPoll/useTravelPotion ตัวเดิม
  assert.match(body, /const heal = travelHealPoll\(signal\);/);
  assert.match(body, /heal\(\);/);
  assert.doesNotMatch(body, /travelHealToggl|nextTravelPotionAt =|useTravelPotion\(signal\)/);
  assert.doesNotMatch(body, /checkFarmNeeds/);
  // นอกค่ายเท่านั้น (หน้าร้านในค่ายไม่กินยาเหมือนตัวลองใหม่เดิม) และกดยาไม่ได้ต้องไม่หยุดรอบเดิน
  assert.match(body, /if \(forestCampZone\.test\(currentZone\(\) \|\| ''\)\) return;/);
  assert.match(body, /try \{/);
  assert.match(body, /\} catch \{/);
  // ค่าเริ่มต้นเดิมคงอยู่: ไม่ติ๊ก = ไม่กินยา, เกณฑ์ผ่าน activeTravelHealAt ตัวเดิม
  assert.match(source, /travelHealToggle\.checked = preferences\.travelHeal === true;/);
  assert.match(source, /function useTravelPotion\(signal, threshold = activeTravelHealAt\(\)\) \{/);
  assert.match(source, /if \(autoOn\(\)\) return false;/);
});

test('walk heal: travelHealPoll is the only 1-second cooldown and defines both polls', () => {
  const travel = bodyOf('const travelHealPoll = signal => () => {', 'const walkHealPoll = signal => {');
  assert.match(travel, /travelHealToggle\.checked && performance\.now\(\) >= nextTravelPotionAt/);
  assert.match(travel, /nextTravelPotionAt = performance\.now\(\) \+ 1000;/);
  // walkHealPoll ห้ามมีตัวจับเวลา/คูลดาวน์แยกของตัวเอง
  const walk = bodyOf('const walkHealPoll = signal => {', 'async function sellMaterials');
  assert.doesNotMatch(walk, /nextTravelPotionAt =|performance\.now\(\) \+ 1000/);
  // ตัวรันลองใหม่ต้องใช้ travelHealPoll ตัวเดียวกัน ไม่มี let nextPotionAt แยกอีก
  const runner = bodyOf('function farmStepRunner(signal) {', 'async function verifyGameAction');
  assert.match(runner, /const retryHeal = travelHealPoll\(signal\);/);
  assert.match(runner, /if \(!allowDefeated\) retryHeal\(\);/);
  assert.doesNotMatch(runner, /nextPotionAt|let nextPotionAt/);
});

test('walk heal: travel() falls back to the heal poll when caller sends no assist', () => {
  const body = bodyOf('async function travel(signal, destination, assistBeforeAuto, warpPlan, spot) {',
    'async function waitForFarmArrival');
  assert.match(body, /assistBeforeAuto = assistBeforeAuto \|\| walkHealPoll\(signal\);/);
  // ผู้เรียกเดิมที่ส่ง assist มา (สายฟาร์ม) ต้องไม่ถูกเปลี่ยนพฤติกรรม
  assert.match(source, /await runStep\(\(\) => travel\(signal, destination, assistBeforeAuto, warpPlan, spot\)\);/);
  // ผู้เรียกที่เคยส่ง null (แมพบอส/หนีบอส) ไม่ต้องแก้จุดเรียก
  assert.match(source, /travel\(signal, spareName, null, warpPlan, null\)/);
  assert.match(source, /travel\(controller\.signal, destination, null, warpPlan, null\)/);
  // รอเดินจริงต้องได้ poll นี้ผ่าน waitForFarmArrival เดิม
  assert.match(body, /await waitForFarmArrival\(signal, destination, departure, assistBeforeAuto, spot, id\);/);
});

test('walk heal: mining and saved-spot walks poll the heal; camp walks do not', () => {
  const mining = bodyOf('async function miningTravel(signal, destination, useWarp) {',
    'async function mine(signal, shouldSell) {');
  assert.equal((mining.match(/walkHealPoll\(signal\)/g) || []).length, 3,
    'mining walk waits (yard, main walk, entrance) must all heal');
  assert.doesNotMatch(mining, /checkFarmNeeds/);

  const spot = bodyOf('async function walkToSavedFarmSpot(signal, spot, onPoll) {',
    'function renderMapSearch()');
  assert.match(spot, /const poll = onPoll \|\| walkHealPoll\(signal\);/);
  // ทั้งสองจังหวะรอ (ยืนยันแมพ + เดินเข้าจุด) ต้องใช้ poll เดียวกัน
  assert.equal((spot.match(/false, poll\)/g) || []).length, 2,
    'saved-spot confirm and walk waits must both use the shared poll');

  // เดินในค่ายไปร้านลุงโกโก้/ช่างตีเหล็ก: walkHealPoll เว้นโซนค่ายอยู่แล้ว ใส่ heal ไปก็ไม่ทำงาน
  const coco = bodyOf('async function walkToCocoViaCamp(signal, runStep) {',
    'async function returnToShop');
  assert.match(coco, /\}, 60000, 'ยังเดินไปถึงร้านลุงโกโก้ไม่ได้', 300\);/);
  assert.doesNotMatch(coco, /walkHealPoll/);

  const smith = bodyOf('async function walkToSmithAndWait(signal, button) {',
    '// ซ่อมตอนอยู่ที่ร้านแล้ว');
  assert.match(smith, /'ยังเดินไปไม่ถึงช่างตีเหล็ก', 150\);/);
  assert.doesNotMatch(smith, /walkHealPoll/);
  // รอเดินช่างตีเหล็กยังห้ามผ่าน runStep เหมือนเดิม (กันวนกู้ไม่จบ)
  assert.doesNotMatch(smith, /await runStep\(/);
});
