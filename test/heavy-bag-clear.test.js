'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '..', 'helper', 'farm.js'), 'utf8');

test('sell before buying still clears equipment when material sale is zero', () => {
  // log 17:20: bag heavy with equipment only, material sale was 0 -> old code
  // returned before sell/deposit equipment, then bought potions and stopped full
  assert.match(source, /if \(forPurchase && amount === 0\) \{[\s\S]{0,520}sellEquipment\(signal, runStep, onTravelPoll\)\.catch/);
  assert.match(source, /if \(forPurchase && amount === 0\) \{[\s\S]{0,700}depositEquipment\(signal, runStep, onTravelPoll\)\.catch/);
  assert.match(source, /กระเป๋าอาจหนักด้วยอุปกรณ์ล้วน/);
});

test('sell materials exposes a shared clear pass and tolerates optional step failures for purchase', () => {
  assert.match(source, /const clearHeavyBag = async \(\) => \{/);
  assert.match(source, /ฝากวัสดุไม่สำเร็จ · ข้ามไปขั้นต่อไป/);
  assert.match(source, /ขายอุปกรณ์ไม่สำเร็จ · ข้ามไปขั้นต่อไป/);
  assert.match(source, /ฝากอุปกรณ์ไม่สำเร็จ · ข้ามไปขั้นต่อไป/);
  assert.match(source, /return clearHeavyBag;/);
  // the plain (non-purchase) sale path must still fail loudly when still heavy
  assert.match(source, /if \(!forPurchase && \(weight\(\) \?\? 0\) >= sellAt\)/);
});

test('buying potions retries the clear pass when still heavy after purchase', () => {
  // both bridge and DOM buy paths: retry once when toggles on, then stop message
  const hits = source.match(/ซื้อยาแล้วยังหนักเกิน · กำลังลองล้างกระเป๋าอีกครั้ง/g) || [];
  assert.equal(hits.length, 2);
  assert.match(source, /clearHeavyBag = await sellMaterials\(signal, runStep, \{ forPurchase: true \}\)/);
  // bridge path: buyPotionsViaCampBridge itself returns a stop string when heavy,
  // so the retry must accept that string as "heavy" — a falsy check would never fire
  assert.match(source, /const stoppedHeavy = typeof result === 'string' && \/กระเป๋าถึง\/\.test\(result\)/);
  assert.match(source, /\(stoppedHeavy \|\| !result\)/);
  assert.match(source, /if \(stoppedHeavy && \(weight\(\) \?\? 0\) < sellAt\) result = undefined/);
  assert.match(source, /if \(stoppedHeavy && \(weight\(\) \?\? 0\) >= sellAt\) return result/);
});
