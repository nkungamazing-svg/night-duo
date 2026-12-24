'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { readFarmSource } = require('./farm-source.js');

const source = readFarmSource();

function fnSource(name) {
  const at = source.indexOf('function ' + name + '(');
  assert.ok(at >= 0, 'missing ' + name);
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
    if (source[j] === '}') { depth--; if (depth === 0) return source.slice(at, j + 1); }
  }
  throw new Error('unclosed ' + name);
}

function constSource(name) {
  const at = source.indexOf('const ' + name + ' =');
  assert.ok(at >= 0, 'missing const ' + name);
  return source.slice(at, source.indexOf(';', at) + 1);
}

// load the real shift helper + pausing/order wrappers with controllable base values
function loadHelpers(sandbox) {
  const code = [
    fnSource('shift'),
    fnSource('shiftPercent'),
    constSource('jitteredPotionOrder'),
    fnSource('rollRunThresholds'),
    'globalThis.__shift = shift;',
    'globalThis.__roll = rollRunThresholds;',
    'globalThis.__activeSellAt = () => runThresholds ? runThresholds.sellAt : sellAt;',
  ].join('\n');
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox);
}

function baseSandbox(overrides = {}) {
  return {
    Math, performance: { now: () => 0 }, checkAlive: () => {}, checkRunning: () => {},
    sellAt: 0.65, repairAt: 20, travelHealAt: 0.5, lowWarpAt: 0.2,
    hpPotion: 0.5, spPotion: 0.2, runThresholds: null,
    ...overrides,
  };
}

test('rolled thresholds stay within ±5 points of the user values', () => {
  const sandbox = baseSandbox();
  loadHelpers(sandbox);
  for (let i = 0; i < 2000; i++) {
    sandbox.__roll();
    const t = sandbox.runThresholds;
    assert.ok(t.sellAt >= 0.60 && t.sellAt <= 0.70, 'sellAt ' + t.sellAt);
    assert.ok(Number.isInteger(t.repairAt) && t.repairAt >= 15 && t.repairAt <= 25, 'repairAt ' + t.repairAt);
    assert.ok(t.travelHealAt >= 0.45 && t.travelHealAt <= 0.55, 'travelHealAt ' + t.travelHealAt);
    assert.ok(t.lowWarpAt >= 0.15 && t.lowWarpAt <= 0.25, 'lowWarpAt ' + t.lowWarpAt);
    assert.ok(t.hpPotion >= 0.45 && t.hpPotion <= 0.55, 'hpPotion ' + t.hpPotion);
    assert.ok(t.spPotion >= 0.15 && t.spPotion <= 0.25, 'spPotion ' + t.spPotion);
  }
  // edges clamp to the same ranges the settings allow
  const edge = baseSandbox({
    sellAt: 0.85, repairAt: 100, travelHealAt: 0.7, lowWarpAt: 0.1,
    hpPotion: 1, spPotion: 0,
  });
  loadHelpers(edge);
  for (let i = 0; i < 500; i++) {
    edge.__roll();
    const t = edge.runThresholds;
    // 85% → สุ่ม 80–89% เท่านั้น ห้ามถึง 90% เพราะเกมจะหยุดทุกอย่าง
    assert.ok(t.sellAt <= 0.89 && t.sellAt >= 0.8, 'sellAt edge ' + t.sellAt);
    assert.ok(t.repairAt <= 100 && t.repairAt >= 95, 'repairAt edge ' + t.repairAt);
    assert.ok(t.lowWarpAt >= 0.1 && t.lowWarpAt <= 0.15, 'lowWarpAt edge ' + t.lowWarpAt);
    assert.ok(t.hpPotion >= 0.95 && t.hpPotion <= 1, 'hpPotion edge ' + t.hpPotion);
    assert.ok(t.spPotion >= 0 && t.spPotion <= 0.05, 'spPotion edge ' + t.spPotion);
  }
});

test('bought quantities jitter ±5 and never below 1', () => {
  const sandbox = baseSandbox();
  loadHelpers(sandbox);
  for (let i = 0; i < 2000; i++) {
    const v = sandbox.__shift(300, 5, 1, 305);
    assert.ok(v >= 295 && v <= 305, '300 shifted to ' + v);
    const one = sandbox.__shift(1, 5, 1, 6);
    assert.ok(one >= 1 && one <= 6, '1 shifted to ' + one);
  }
});

test('thresholds roll once per run and clear afterwards, saved values untouched', () => {
  const startAt = source.indexOf('function startHelper');
  const startSrc = source.slice(startAt, startAt + 2200);
  assert.match(startSrc, /rollRunThresholds\(\);/);
  assert.ok(startSrc.indexOf('rollRunThresholds();') < startSrc.indexOf('applyAutoPotionLines();'),
    'roll must happen before AUTO potion lines are applied');
  assert.match(source, /finally \{[\s\S]{0,200}runThresholds = null;/);
  // every live percent check reads the rolled snapshot, not the raw setting
  assert.match(source, /const activeSellAt = \(\) => runThresholds \? runThresholds\.sellAt : sellAt;/);
  assert.match(source, /percent <= activeRepairAt\(\)/);
  assert.match(source, /health <= activeLowWarpAt\(\)/);
  assert.match(source, /threshold = activeTravelHealAt\(\)/);
  // bottle thresholds are used as set (no re-roll on every poll)
  assert.match(source, /stock <= potion\.threshold/);
  assert.match(source, /stock < minimumPotionsBeforeSale/);
  assert.doesNotMatch(source, /jitteredPotionThreshold/);
  // UI + saved settings still show/write the user values
  assert.match(source, /sellAtSelect\.value = String\(sellAt\);/);
  assert.match(source, /sellAt = ratioPref\(sellAtSelect\.value, sellAt, 0\.4, 0\.85\);/);
  assert.doesNotMatch(source, /sellAtSelect\.value = String\(activeSellAt/);
});

test('default sell weight threshold is 85% and never above (game stops AUTO at 90%)', () => {
  // ที่ 90% เกมบังคับหยุด AUTO: เพดานตั้งไว้ 85% สุ่ม +5% สูงสุด 90% พอดีจึงกลับค่ายทัน
  assert.match(source, /let sellAt = ratioPref\(preferences\.sellAt, 0\.85, 0\.4, 0\.85\);/);
  assert.match(source, /sellAt = ratioPref\(sellAtSelect\.value, sellAt, 0\.4, 0\.85\);/);
  assert.match(source, /\[0\.4, 0\.45, 0\.5, 0\.55, 0\.6, 0\.65, 0\.7, 0\.75, 0\.8, 0\.85\]/);
  assert.doesNotMatch(source, /sellAtOptions[^\n]*0\.9/);
  // สุ่มจริง ±5 จุดเปอร์เซ็นต์ แต่อัดเพดานไว้ที่ 0.89: 85% → 80–89% ไม่มีทางถึง 90%
  assert.match(source, /sellAt: shiftPercent\(sellAt, 5, 0\.4, 0\.89\),/);
  assert.doesNotMatch(source, /sellAt: shift\(sellAt/);
});

test('every rolled sell threshold for 85% stays in 80–89% and varies per run', () => {
  const sandbox = baseSandbox({ sellAt: 0.85 });
  loadHelpers(sandbox);
  const seen = new Set();
  for (let i = 0; i < 4000; i++) {
    sandbox.__roll();
    const v = sandbox.runThresholds.sellAt;
    assert.ok(v >= 0.8 && v <= 0.89, '85% rolled to ' + v);
    seen.add(v);
  }
  assert.ok(seen.size > 3, 'expected varied thresholds, got ' + [...seen].join(','));
  assert.equal(seen.has(0.9), false, 'must never reach 90%');
  // percent thresholds are whole percentage points
  for (const v of seen) assert.equal(Math.round(v * 100), v * 100, 'not a whole percent: ' + v);
});

test('buy and brew trips randomize before acting and pause between buys', () => {
  const buyAt = source.indexOf('async function buyPotionsAtCamp');
  const buySrc = source.slice(buyAt, buyAt + 4000);
  const jitterAt = buySrc.indexOf('potions = jitteredPotionOrder(potions);');
  assert.ok(jitterAt >= 0, 'expected jittered order in buyPotionsAtCamp');
  assert.ok(jitterAt < buySrc.indexOf('await warpToForestCamp(signal, { runStep })'),
    'jitter must precede the warp');
  assert.ok(jitterAt < buySrc.indexOf('const order = potions.map'), 'jitter must precede order building');
  assert.match(source, /กำลังวาร์ปกลับค่าย 20 เหรียญเพื่อซื้อยา'\);\s*await jitterPause\(signal, 3000, 8000\)/);
  assert.match(source, /await jitterPause\(signal, 800, 2000\);\s*await fillPotionCart/);
  assert.match(source, /await jitterPause\(signal, 800, 2000\);\s*await confirmPotionOrder/);
  const bridgeAt = source.indexOf('async function buyPotionsViaCampBridge');
  const bridgeSrc = source.slice(bridgeAt, bridgeAt + 9000);
  assert.match(bridgeSrc, /await jitterPause\(signal, 800, 2000\)/);
  assert.doesNotMatch(bridgeSrc, /setTimeout\(resolve, 300\)/);
  assert.match(source, /const potions = jitteredPotionOrder\(request\.potions\);/);
  assert.match(source, /กำลังวาร์ปกลับค่ายกลางป่าเพื่อไปจุดคราฟยา'\);\s*await jitterPause\(signal, 3000, 8000\)/);
  assert.match(source, /await jitterPause\(signal, 600, 1600\);\s*await exchangePotion/);
});

test('saved potion settings are never rewritten by the jitter', () => {
  assert.match(source, /for \(const \[name, field\] of Object\.entries\(fields\)\) field\.value = String\(purchaseSettings\[index\]\[name\]\);/);
  assert.doesNotMatch(source, /purchaseSettings\[index\]\.quantity = shift/);
  assert.doesNotMatch(source, /restockSettings\[index\]\.quantity = shift/);
});
