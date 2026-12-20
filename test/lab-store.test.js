'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const LS = require('../telemetry/lib/lab-store.js');

const BASE = { level: 50, str: 30, agi: 10, vit: 20, int: 50, dex: 30, luk: 10, jobId: 'traveler', skillId: 'q', skillLv: 10, runeId: '', runeTier: 0, weaponAtk: 0, weaponMatk: 0, weaponName: '', critDmgPct: 0, castRedPct: 0, gear: {}, cardIds: [], coating: '', targetEl: '', partyMode: 'single', board: { dot: 0, runes: 0, rhythm: 0, pierce: 0 }, relics: [], buffAtkPct: 0, buffMatkPct: 0, buffCastPct: 0, buffCritPct: 0, buffCritDmgPct: 0, targetDefPct: 0, targetMdefPct: 0, targetArmor: '', targetLv: 0, targetPreset: '', piercePct: 0, otherDelaySec: 0, reactionId: '', reactionPct: 0 };

const GOOD_DEF = { id: 'd1', type: 'def', input: { defKind: 'phys', rawDef: 20, pierce: 0 }, result: { ok: true, type: 'def', observedReductionPct: 15, expectedReductionPct: 20, impliedDefPct: 15, diffPts: -5 } };
const GOOD_DELAY = { id: 'd2', type: 'delay', input: { measuredSec: 2.5, baseCycleSec: 1 }, result: { ok: true, type: 'delay', otherDelaySec: 1.5, measuredSec: 2.5, baseCycleSec: 1 } };
const GOOD_REACTION = { id: 'd3', type: 'reaction', input: { reaction: 'melt', before: 100, after: 150 }, result: { ok: true, type: 'reaction', gainPct: 50, rawGainPct: 50 } };
const GOOD_ARMOR = { id: 'd4', type: 'armor', input: { armor: 'heavy', dmgType: 'slash', before: 1000, after: 900, expectedMult: 0.85 }, result: { ok: true, type: 'armor', measuredMult: 0.9, expectedMult: 0.85, diffPct: 5.88 } };

test('sanitizeLabCalc keeps valid values and rejects bad types', () => {
  const out = LS.sanitizeLabCalc({ str: 77, level: '60', jobId: 5, gear: { weapon: 'w1', bad: 9 }, board: { dot: 99, runes: -4, rhythm: '1' }, relics: ['a', 'b', 'c'], cardIds: ['x', 'y', 'z', 'w'], __proto__: { polluted: 1 }, unknown: 1 }, BASE);
  assert.equal(out.str, 77);
  assert.equal(out.level, BASE.level);
  assert.equal(out.jobId, 'traveler');
  assert.deepEqual(out.gear, { weapon: 'w1' });
  assert.deepEqual(out.board, { dot: 3, runes: 0, rhythm: 0, pierce: 0 });
  assert.deepEqual(out.relics, ['a', 'b']);
  assert.deepEqual(out.cardIds, ['x', 'y', 'z']);
  assert.equal(out.unknown, undefined);
  assert.equal({}.polluted, undefined);
});

test('sanitizeLabCalc returns base for null, array, or strings', () => {
  assert.deepEqual(LS.sanitizeLabCalc(null, BASE), BASE);
  assert.deepEqual(LS.sanitizeLabCalc([], BASE), BASE);
  assert.deepEqual(LS.sanitizeLabCalc('x', BASE), BASE);
});

test('sanitizeLabCalc rejects non-number values, clamps ranges, and whitelists gear slots', () => {
  const out = LS.sanitizeLabCalc({
    level: 999, str: -4, agi: 1e9, skillLv: 0, runeTier: 9, otherDelaySec: -3, piercePct: 150, reactionPct: 999,
    critDmgPct: '50', buffAtkPct: true, targetLv: null, weaponAtk: Infinity,
    jobId: 'x'.repeat(300), gear: { weapon: 'w1', evil: 'w2', top: 5, __proto__: { polluted: 1 } },
    cardIds: ['a', '', 5, 'b', 'c', 'd'], relics: ['r1', 2, 'r2', 'r3'],
  }, BASE);
  assert.equal(out.level, 100);
  assert.equal(out.str, 0);
  assert.equal(out.agi, 9999);
  assert.equal(out.skillLv, 1);
  assert.equal(out.runeTier, 3);
  assert.equal(out.otherDelaySec, 0);
  assert.equal(out.piercePct, 100);
  assert.equal(out.reactionPct, 500);
  assert.equal(out.critDmgPct, BASE.critDmgPct);
  assert.equal(out.buffAtkPct, BASE.buffAtkPct);
  assert.equal(out.targetLv, BASE.targetLv);
  assert.equal(out.weaponAtk, BASE.weaponAtk);
  assert.equal(out.jobId.length, 120);
  assert.deepEqual(out.gear, { weapon: 'w1' });
  assert.deepEqual(out.cardIds, ['a', 'b', 'c']);
  assert.deepEqual(out.relics, ['r1', 'r2']);
  assert.equal({}.polluted, undefined);
});

test('sanitizeCalib rejects string and boolean numbers', () => {
  const out = LS.sanitizeCalib({
    defPhysScale: '0.5', defMagicScale: true,
    armorOverrides: { 'heavy|slash': '0.9', 'spirit|magic': true, 'hide|pierce': 0.8 },
    applied: [{ type: 'def', label: 'ok', at: '5' }, { type: 'x', label: 'second', at: 7 }],
  });
  assert.equal(out.defPhysScale, 1);
  assert.equal(out.defMagicScale, 1);
  assert.deepEqual(out.armorOverrides, { 'hide|pierce': 0.8 });
  assert.equal(out.applied[0].at, 0);
  assert.equal(out.applied[1].at, 7);
  assert.equal(out.applied[1].type, 'def');
});

test('sanitizeBoardSteps clamps and ignores extra keys', () => {
  const out = LS.sanitizeBoardSteps({ dot: 99, runes: -2, pierce: 2, hacker: 3 }, { dot: 0, runes: 0, rhythm: 0, pierce: 0 });
  assert.deepEqual(out, { dot: 3, runes: 0, rhythm: 0, pierce: 2 });
  assert.deepEqual(LS.sanitizeBoardSteps({ dot: '3', runes: true, rhythm: 1.6, pierce: null }, { dot: 0, runes: 0, rhythm: 0, pierce: 0 }), { dot: 0, runes: 0, rhythm: 2, pierce: 0 });
  assert.deepEqual(LS.sanitizeBoardSteps(null, { dot: 1, runes: 0, rhythm: 0, pierce: 0 }), { dot: 1, runes: 0, rhythm: 0, pierce: 0 });
});

test('sanitizeLabAb accepts only objects or null', () => {
  assert.deepEqual(LS.sanitizeLabAb({ a: { str: 1 }, b: 'bad' }), { a: { str: 1 }, b: null });
  assert.deepEqual(LS.sanitizeLabAb(null), { a: null, b: null });
  assert.deepEqual(LS.sanitizeLabAb({ a: [1], b: 2 }), { a: null, b: null });
});

test('sanitizeCalib clamps scales, validates armor keys, and trims applied list', () => {
  const out = LS.sanitizeCalib({
    defPhysScale: 0.75, defMagicScale: 999, armorOverrides: { 'heavy|slash': 0.9, 'bad|slash': 1, 'heavy|bad': 1, 'flesh|magic': -3, 'hide|pierce': 9 },
    applied: Array.from({ length: 12 }, (_, i) => ({ type: 'def', label: `L${i}`, at: i })),
  });
  assert.equal(out.defPhysScale, 0.75);
  assert.equal(out.defMagicScale, 10);
  assert.equal(out.armorOverrides['heavy|slash'], 0.9);
  assert.equal(out.armorOverrides['hide|pierce'], 5);
  assert.equal(out.armorOverrides['bad|slash'], undefined);
  assert.equal(out.armorOverrides['heavy|bad'], undefined);
  assert.equal(out.armorOverrides['flesh|magic'], undefined);
  assert.equal(out.applied.length, 8);
  assert.equal(out.applied[0].label, 'L0');
});

test('sanitizeCalib defaults on garbage and keeps fallback arrays safe', () => {
  const d = LS.defaultCalib();
  assert.deepEqual(LS.sanitizeCalib(null), d);
  assert.deepEqual(LS.sanitizeCalib('x'), d);
  const out = LS.sanitizeCalib({ defPhysScale: NaN, armorOverrides: 'x', applied: [{ type: 'nope', label: 'ok' }, { label: '' }, null] });
  assert.equal(out.defPhysScale, 1);
  assert.deepEqual(out.armorOverrides, {});
  assert.equal(out.applied.length, 1);
  assert.equal(out.applied[0].type, 'def');
});

test('isValidMeasureRecord accepts all four good types and rejects broken records', () => {
  for (const rec of [GOOD_DEF, GOOD_DELAY, GOOD_REACTION, GOOD_ARMOR]) assert.equal(LS.isValidMeasureRecord(rec), true);
  assert.equal(LS.isValidMeasureRecord(null), false);
  assert.equal(LS.isValidMeasureRecord({ ...GOOD_DEF, id: 5 }), false);
  assert.equal(LS.isValidMeasureRecord({ ...GOOD_DEF, type: 'nope' }), false);
  assert.equal(LS.isValidMeasureRecord({ ...GOOD_DEF, result: { ...GOOD_DEF.result, type: 'armor' } }), false);
  assert.equal(LS.isValidMeasureRecord({ ...GOOD_DEF, result: { ...GOOD_DEF.result, ok: false } }), false);
  assert.equal(LS.isValidMeasureRecord({ ...GOOD_DEF, input: { defKind: 'bad', rawDef: 1 } }), false);
  assert.equal(LS.isValidMeasureRecord({ ...GOOD_DEF, result: { ...GOOD_DEF.result, diffPts: Infinity } }), false);
  assert.equal(LS.isValidMeasureRecord({ ...GOOD_DELAY, result: { ...GOOD_DELAY.result, otherDelaySec: NaN } }), false);
  assert.equal(LS.isValidMeasureRecord({ ...GOOD_REACTION, result: { ...GOOD_REACTION.result, gainPct: '50' } }), false);
  assert.equal(LS.isValidMeasureRecord({ ...GOOD_ARMOR, result: { ...GOOD_ARMOR.result, measuredMult: Infinity } }), false);
});

test('sanitizeMeasureLog filters invalid entries and caps at 100', () => {
  const arr = [GOOD_DEF, null, { id: 'bad', type: 'def', input: {}, result: { ok: true, type: 'def' } }, GOOD_DELAY];
  assert.deepEqual(LS.sanitizeMeasureLog(arr).map((r) => r.id), ['d1', 'd2']);
  assert.deepEqual(LS.sanitizeMeasureLog(null), []);
  assert.deepEqual(LS.sanitizeMeasureLog({}), []);
  const many = Array.from({ length: 130 }, (_, i) => ({ ...GOOD_DEF, id: `r${i}` }));
  assert.equal(LS.sanitizeMeasureLog(many).length, 100);
});

test('backup export and parse roundtrip restores values and drops bad parts', () => {
  const backup = LS.makeLabBackup({
    labCalc: { ...BASE, str: 77 }, labCalib: { defPhysScale: 0.75, armorOverrides: { 'heavy|slash': 0.9 }, applied: [{ type: 'def', label: 'DEF 20%', at: 1 }] },
    labAb: { a: { str: 10 }, b: null }, labBoardSteps: { dot: 2, runes: 1 }, labTab: 'measure', labMeasureLog: [GOOD_DEF, { id: 'bad' }],
  });
  assert.equal(backup.kind, 'lab-backup');
  assert.equal(backup.labMeasureLog.length, 1);
  const parsed = LS.parseLabBackup(JSON.parse(JSON.stringify(backup)), BASE);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.labCalc.str, 77);
  assert.equal(parsed.labCalib.defPhysScale, 0.75);
  assert.equal(parsed.labCalib.armorOverrides['heavy|slash'], 0.9);
  assert.equal(parsed.labCalib.applied[0].label, 'DEF 20%');
  assert.deepEqual(parsed.labAb, { a: { str: 10 }, b: null });
  assert.deepEqual(parsed.labBoardSteps, { dot: 2, runes: 1, rhythm: 0, pierce: 0 });
  assert.equal(parsed.labTab, 'measure');
  assert.deepEqual(parsed.labMeasureLog.map((r) => r.id), ['d1']);
});

test('parseLabBackup rejects wrong kind, missing calc, and garbage', () => {
  assert.equal(LS.parseLabBackup(null, BASE).ok, false);
  assert.equal(LS.parseLabBackup('x', BASE).ok, false);
  assert.equal(LS.parseLabBackup({ kind: 'other', labCalc: {} }, BASE).ok, false);
  assert.equal(LS.parseLabBackup({ kind: 'lab-backup' }, BASE).ok, false);
  assert.equal(LS.parseLabBackup({ kind: 'lab-backup', labCalc: 'x' }, BASE).ok, false);
});

test('parseLabBackup sanitizes malicious imported calc and calib', () => {
  const parsed = LS.parseLabBackup({
    kind: 'lab-backup', labCalc: { str: 'abc', level: -5, gear: [1], board: { dot: 99 }, relics: ['a', 'b', 'c'], __proto__: { polluted: 1 } },
    labCalib: { defPhysScale: 0, armorOverrides: { 'evil|x': 999, 'heavy|slash': 99 }, applied: [{ type: 'x', label: 5 }] },
    labAb: { a: 'bad' }, labBoardSteps: { dot: 99, runes: -1 }, labMeasureLog: [null, GOOD_DEF],
  }, BASE);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.labCalc.str, BASE.str);
  assert.equal(parsed.labCalc.level, 1);
  assert.deepEqual(parsed.labCalc.gear, {});
  assert.deepEqual(parsed.labCalc.board, { dot: 3, runes: 0, rhythm: 0, pierce: 0 });
  assert.deepEqual(parsed.labCalc.relics, ['a', 'b']);
  assert.equal(parsed.labCalib.defPhysScale, 0.1);
  assert.equal(parsed.labCalib.armorOverrides['evil|x'], undefined);
  assert.equal(parsed.labCalib.armorOverrides['heavy|slash'], 5);
  assert.deepEqual(parsed.labCalib.applied, []);
  assert.deepEqual(parsed.labAb, { a: null, b: null });
  assert.deepEqual(parsed.labBoardSteps, { dot: 3, runes: 0, rhythm: 0, pierce: 0 });
  assert.equal(parsed.labMeasureLog.length, 1);
  assert.equal({}.polluted, undefined);
});
