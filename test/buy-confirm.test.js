'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
// อ่านไฟล์ฟาร์มตามลำดับ bridge (รวมทุกไฟล์ที่เกี่ยวงานฟาร์ม) ให้ข้อความตรงกับที่รันจริงในเกม
const readFarmSource = () => ['thai-patterns.js', 'farm-data.js', 'farm-maps.js', 'farm-shop.js', 'farm-potions.js', 'farm-loop.js', 'farm-quest.js', 'farm-mining-mode.js', 'farm-history.js', 'farm-travel.js', 'farm-run.js', 'farm.js']
  .map(name => fs.readFileSync(path.join(__dirname, '..', 'helper', name), 'utf8')).join('\n');

const source = readFarmSource();

function fnBody(name) {
  const at = source.indexOf('function ' + name + '(');
  assert.ok(at >= 0, 'missing ' + name);
  // skip the parameter list (may contain destructuring braces) to the body brace
  let parens = 0;
  let i = source.indexOf('(', at);
  for (; i < source.length; i++) {
    if (source[i] === '(') parens++;
    if (source[i] === ')') { parens--; if (parens === 0) { i++; break; } }
  }
  const open = source.indexOf('{', i);
  let depth = 0;
  for (let j = open; j < source.length; j++) {
    if (source[j] === '{') depth++;
    if (source[j] === '}') { depth--; if (depth === 0) return source.slice(open, j + 1); }
  }
  throw new Error('unclosed ' + name);
}

test('buyConfirmState requires both delivered count and spent coins', () => {
  const delivered = fnBody('buyDelivered');
  const spentFn = fnBody('buyCoinSpent');
  const state = fnBody('buyConfirmState');
  assert.match(delivered, /have - beforeHave/);
  assert.match(spentFn, /beforeCoins - coins/);
  assert.match(state, /delivered >= chunk/);
  assert.match(state, /spent >= cost/);
  assert.match(state, /done: haveDone && coinDone/);
  // a single symptom alone must not mark done
  assert.doesNotMatch(state, /done: haveDone \|\| coinDone/);
  assert.doesNotMatch(state, /done: haveDone \?|done: coinDone \?/);
});

test('bridge buy waits staged and never re-buys while one symptom is seen', () => {
  assert.match(source, /const BUY_CONFIRM_WAIT_MS = 30000/);
  assert.match(source, /let sawHave = false/);
  assert.match(source, /let sawCoins = false/);
  assert.match(source, /if \(s\.haveDone\) sawHave = true/);
  assert.match(source, /if \(s\.coinDone\) sawCoins = true/);
  assert.match(source, /if \(!sawHave && !sawCoins\) return false/);
  assert.match(source, /เกมยืนยันบางส่วน/);
  // the old both-at-once 12s wait is gone from the bridge path
  const bridgeAt = source.indexOf('async function buyPotionsViaCampBridge');
  const bridgeSrc = source.slice(bridgeAt, bridgeAt + 7000);
  assert.doesNotMatch(bridgeSrc, /q\.have >= beforeHave \+ chunk && now\.coins <= beforeCoins/);
  assert.doesNotMatch(bridgeSrc, /12000, 'เกมยังไม่ยืนยันยอดซื้อยา/);
  // timeout keeps the original stop message, no resend inside the wait
  assert.match(bridgeSrc, /BUY_CONFIRM_WAIT_MS, 'เกมยังไม่ยืนยันยอดซื้อยา · ตรวจตะกร้าและกระเป๋า'/);
});

test('DOM buy path still requires cart empty plus both symptoms', () => {
  const progress = fnBody('domBuyProgress');
  assert.match(progress, /deliveredTotal >= totalQuantity/);
  assert.match(progress, /spent >= totalCost/);
  assert.match(progress, /done: haveDone && coinDone && cartEmpty === true/);
  assert.match(source, /const progress = domBuyProgress\(\{/);
  assert.match(source, /if \(progress\.done\) return 'done'/);
  // rejection-retry logic must stay: partial resend only after a fresh rejection
  assert.match(source, /เกมปฏิเสธรายการก่อนหน้า/);
  assert.match(source, /shopCartMatches\(pending\)/);
});

test('buy potions stops AUTO before warp to camp (log 22:31)', () => {
  const at = source.indexOf('async function buyPotionsAtCamp');
  assert.ok(at >= 0, 'expected buyPotionsAtCamp');
  const body = source.slice(at, at + 900);
  const stopAt = body.indexOf("await stopAutoBefore(signal, runStep, 'เกมยังไม่หยุด AUTO ก่อนซื้อยา')");
  const warpAt = body.indexOf('await warpToForestCamp(signal, { runStep })');
  assert.ok(stopAt >= 0 && warpAt >= 0 && stopAt < warpAt, 'expected stop AUTO before warp');
});

test('heavy bag clear still runs before and after buying', () => {
  assert.match(source, /const clearHeavyBag = async \(\{ forceDepositMaterials = false \} = \{\}\) => \{/);
  assert.match(source, /ซื้อยาแล้วยังหนักเกิน · กำลังลองล้างกระเป๋าอีกครั้ง/);
  // amount-0 path uses the shared clear pass; trip runs when either equipment toggle is on
  assert.match(source, /if \(amount === 0\) \{[\s\S]{0,120}await clearHeavyBag\(\);/);
  assert.doesNotMatch(source, /if \(forPurchase && !sellMaterialsToo\)/);
  assert.match(source, /let clearHeavyBag = null;\s*const shopTrip = sellToggle\.checked \|\| sellEquipToggle\.checked \|\| depositEquipToggle\.checked \|\| depositMaterialsToggle\.checked;/);
});
