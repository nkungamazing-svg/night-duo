'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const LF = require('../telemetry/lib/lab-fit.js');

const defRec = (id, kind, rawDef, pierce, observed, extra = {}) => ({
  id, type: 'def',
  input: { defKind: kind, rawDef, pierce, before: 100, after: 100 - observed, ...extra },
  result: { ok: true, type: 'def', observedReductionPct: observed, expectedReductionPct: rawDef * (1 - pierce / 100), impliedDefPct: pierce < 100 ? observed / (1 - pierce / 100) : observed, diffPts: 0 },
});
const delayRec = (id, other, extra = {}) => ({ id, type: 'delay', input: { measuredSec: other + 1, baseCycleSec: 1 }, result: { ok: true, type: 'delay', otherDelaySec: other, measuredSec: other + 1, baseCycleSec: 1, ...extra } });
const rxRec = (id, reaction, gain, extra = {}) => ({ id, type: 'reaction', input: { reaction, before: 100, after: 100 + gain }, result: { ok: true, type: 'reaction', gainPct: gain, rawGainPct: gain, ...extra } });
const armorRec = (id, armor, dmgType, mult, extra = {}) => ({ id, type: 'armor', input: { armor, dmgType, before: 1000, after: 1000 * mult, expectedMult: 0.85 }, result: { ok: true, type: 'armor', measuredMult: mult, expectedMult: 0.85, diffPct: 0, ...extra } });

test('fitDef finds least-squares scale through origin across multiple points', () => {
  const recs = [
    defRec('1', 'phys', 20, 0, 15),
    defRec('2', 'phys', 40, 0, 30),
    defRec('3', 'phys', 30, 50, 11.25), // x = 15, y = 11.25 => ratio 0.75
  ];
  const f = LF.fitDef(recs, 'phys');
  assert.equal(f.type, 'def');
  assert.equal(f.defKind, 'phys');
  assert.equal(f.count, 3);
  assert.equal(f.value, 0.75);
  assert.equal(f.range[0], 0.75);
  assert.equal(f.range[1], 0.75);
  assert.equal(f.spreadPct, 0);
  assert.equal(LF.fitDef(recs, 'magic'), null);
});

test('fitDef averages noisy points and reports a 95% band', () => {
  const recs = [defRec('1', 'phys', 20, 0, 20), defRec('2', 'phys', 20, 0, 24)];
  const f = LF.fitDef(recs, 'phys');
  assert.equal(f.value, 1.1);
  assert.ok(f.range[0] < f.value && f.value < f.range[1]);
  assert.ok(f.range[0] >= 0.1 && f.range[1] <= 10);
  assert.ok(f.spreadPct > 0);
  // A third exact measurement pulls the fitted slope down toward 1.0.
  const f3 = LF.fitDef(recs.concat([defRec('3', 'phys', 40, 0, 40)]), 'phys');
  assert.ok(f3.value > 1 && f3.value < 1.1);
  assert.equal(f3.count, 3);
});

test('fitDef ignores zero rawDef, full pierce, saturated 100%, negative and non-finite values', () => {
  const recs = [
    defRec('zero', 'phys', 0, 0, 0),
    defRec('pierce100', 'phys', 20, 100, 15),
    defRec('sat', 'phys', 20, 0, 100),
    defRec('neg', 'phys', 20, 0, -5),
    { id: 'nan', type: 'def', input: { defKind: 'phys', rawDef: 20, pierce: 0 }, result: { ok: true, type: 'def', observedReductionPct: NaN } },
    { id: 'badok', type: 'def', input: { defKind: 'phys', rawDef: 20, pierce: 0 }, result: { ok: false, type: 'def', observedReductionPct: 10 } },
    { id: 'wrongtype', type: 'delay', input: { defKind: 'phys', rawDef: 20, pierce: 0 }, result: { ok: true, type: 'def', observedReductionPct: 10 } },
    null, {}, 'x',
    defRec('ok', 'phys', 40, 0, 30),
  ];
  const f = LF.fitDef(recs, 'phys');
  assert.equal(f.count, 1);
  assert.equal(f.value, 0.75);
  assert.deepEqual(f.range, [0.75, 0.75]);
});

test('fitDef rejects and clamps extreme scales', () => {
  const tiny = LF.fitDef([defRec('t', 'phys', 90, 0, 0.01)], 'phys');
  assert.equal(tiny.value, 0.1);
  assert.equal(tiny.range[0], 0.1);
  assert.equal(tiny.range[1], 0.1);
  const high = LF.fitDef([defRec('h', 'phys', 10, 0, 99.9)], 'phys');
  assert.equal(high.value, 9.99);
  const clamped = LF.fitDef([defRec('c', 'phys', 10, 0, 99.5), defRec('c2', 'phys', 11, 0, 99.5)], 'phys');
  assert.ok(clamped.value <= 10);
  assert.ok(clamped.range[0] >= 0.1 && clamped.range[1] <= 10);
  assert.equal(LF.fitDef([], 'phys'), null);
  assert.equal(LF.fitDef(null, 'phys'), null);
  assert.equal(LF.fitDef([{}], 'magic'), null);
});

test('fitDelay averages points, clamps, and rejects bad records', () => {
  const f = LF.fitDelay([delayRec('1', 1.5), delayRec('2', 2.5), delayRec('3', NaN), delayRec('4', -2), delayRec('5', 1e9), null, { type: 'delay', input: {}, result: { ok: false, type: 'delay' } }]);
  assert.equal(f.count, 2);
  assert.equal(f.value, 2);
  assert.ok(f.range[0] <= 2 && 2 <= f.range[1]);
  assert.ok(f.range[0] >= 0 && f.range[1] <= 60);
  assert.equal(LF.fitDelay([delayRec('x', 99)]).value, 60);
  assert.equal(LF.fitDelay([]), null);
  assert.equal(LF.fitDelay([delayRec('neg', -1)]), null);
});

test('fitReaction groups by reaction id and rejects bad values', () => {
  const recs = [
    rxRec('1', 'melt', 40), rxRec('2', 'melt', 60), rxRec('3', 'steam', 20),
    rxRec('4', 'melt', NaN), rxRec('5', 'melt', -3), rxRec('6', 'melt', 999), null,
  ];
  const melt = LF.fitReaction(recs, 'melt');
  assert.equal(melt.reactionId, 'melt');
  assert.equal(melt.count, 2);
  assert.equal(melt.value, 50);
  assert.ok(melt.range[0] < 50 && melt.range[1] > 50);
  const steam = LF.fitReaction(recs, 'steam');
  assert.equal(steam.value, 20);
  const unknown = LF.fitReaction(recs, '');
  assert.equal(unknown, null);
  assert.equal(LF.fitReaction(null, 'melt'), null);
  assert.equal(LF.fitReaction([rxRec('x', 'melt', 500)], 'melt').value, 500);
});

test('fitArmorKey fits matching armor and damage type only', () => {
  const recs = [
    armorRec('1', 'heavy', 'slash', 0.9), armorRec('2', 'heavy', 'slash', 1.1),
    armorRec('3', 'heavy', 'blunt', 1.25), armorRec('4', 'bad', 'slash', 0.9),
    armorRec('5', 'heavy', 'slash', NaN), armorRec('6', 'heavy', 'slash', -1), null,
  ];
  const f = LF.fitArmorKey(recs, 'heavy', 'slash');
  assert.equal(f.key, 'heavy|slash');
  assert.equal(f.count, 2);
  assert.equal(f.value, 1);
  assert.ok(f.range[0] <= 1 && 1 <= f.range[1]);
  assert.equal(LF.fitArmorKey(recs, 'heavy', 'blunt').value, 1.25);
  assert.equal(LF.fitArmorKey(recs, 'bad', 'slash'), null);
  assert.equal(LF.fitArmorKey(recs, 'heavy', 'nope'), null);
  assert.equal(LF.fitArmorKey([armorRec('x', 'heavy', 'slash', 0.01)], 'heavy', 'slash').value, 0.1);
  assert.equal(LF.fitArmorKey([armorRec('x', 'heavy', 'slash', 99)], 'heavy', 'slash').value, 5);
});

test('fitAllCalibration summarizes every type and survives garbage input', () => {
  const recs = [
    defRec('d1', 'phys', 20, 0, 15), defRec('d2', 'phys', 40, 0, 30), defRec('d3', 'magic', 20, 0, 10),
    delayRec('t1', 1.5), rxRec('r1', 'melt', 50), rxRec('r2', 'steam', 20),
    armorRec('a1', 'heavy', 'slash', 0.9),
  ];
  const all = LF.fitAllCalibration(recs);
  assert.equal(all.def.phys.value, 0.75);
  assert.equal(all.def.magic.value, 0.5);
  assert.equal(all.delay.value, 1.5);
  assert.deepEqual(all.reaction.map((x) => x.reactionId).sort(), ['melt', 'steam']);
  assert.equal(all.armor.length, 1);
  assert.equal(all.armor[0].key, 'heavy|slash');
  const empty = LF.fitAllCalibration(null);
  assert.deepEqual(empty, { def: { phys: null, magic: null }, delay: null, reaction: [], armor: [] });
  assert.deepEqual(LF.fitAllCalibration([null, {}, 'x']), empty);
});
