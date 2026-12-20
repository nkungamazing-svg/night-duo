'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const LC = require('../telemetry/lib/lab-consts.js');
const Calc = require('../telemetry/lib/lab-calc.js');
const LS = require('../telemetry/lib/lab-store.js');

const storeWith = (overrides) => ({ version: 1, overrides });

test('default constants are complete, unique, and inside their own limits', () => {
  const keys = LC.CONST_DEFS.map((d) => d.key);
  assert.equal(new Set(keys).size, keys.length);
  for (const d of LC.CONST_DEFS) {
    assert.ok(typeof d.def === 'number' && Number.isFinite(d.def), d.key);
    assert.ok(d.def >= d.min && d.def <= d.max, d.key);
    assert.ok(d.label && d.group && d.source && /^\d{4}-\d{2}-\d{2}$/.test(d.date), d.key);
  }
  const vals = LC.resolveConsts(null);
  for (const d of LC.CONST_DEFS) assert.equal(vals[d.key], d.def);
  assert.equal(LC.resolveConsts(undefined).statCapBase, 30);
  assert.equal(LC.resolveConsts('garbage').accuracyBasePct, 88);
  assert.equal(LC.resolveConsts([]).critBase, 1.4);
});

test('sanitizeLabConsts rejects bad values, keys, and metadata', () => {
  const out = LC.sanitizeLabConsts({
    overrides: {
      atkPerStat: { value: 2, source: 'ทดสอบ', date: '2026-12-01' },
      attackSpeedMax: { value: 99, source: 'x'.repeat(300), date: 'bad-date' },
      critBase: { value: '1.8', source: 's', date: '2026-12-01' },
      accuracyBasePct: { value: Infinity, source: 's', date: '2026-12-01' },
      unknownKey: { value: 5, source: 's', date: '2026-12-01' },
      statCapBase: null,
      comboAvg: 5,
      __proto__: { value: 1, source: 's', date: '2026-12-01' },
    },
  });
  assert.equal(out.version, 1);
  assert.deepEqual(out.overrides.atkPerStat, { value: 2, source: 'ทดสอบ', date: '2026-12-01' });
  assert.equal(out.overrides.attackSpeedMax.value, 10);
  assert.equal(out.overrides.attackSpeedMax.source.length, 120);
  assert.equal(out.overrides.attackSpeedMax.date, LC.DEFAULT_DATE);
  assert.equal(out.overrides.critBase, undefined);
  assert.equal(out.overrides.accuracyBasePct, undefined);
  assert.equal(out.overrides.unknownKey, undefined);
  assert.equal(out.overrides.statCapBase, undefined);
  assert.equal(out.overrides.comboAvg, undefined);
  assert.equal({}.polluted, undefined);
  for (const bad of [null, undefined, 'x', 5, [], { overrides: [] }, { overrides: 'x' }]) {
    assert.deepEqual(LC.sanitizeLabConsts(bad), { version: 1, overrides: {} });
  }
});

test('values equal to defaults with default source/date are dropped from storage', () => {
  const out = LC.sanitizeLabConsts({ overrides: { atkPerStat: { value: 1.6, source: LC.DEFAULT_SOURCE, date: LC.DEFAULT_DATE } } });
  assert.deepEqual(out.overrides, {});
  const keep = LC.sanitizeLabConsts({ overrides: { atkPerStat: { value: 1.6, source: 'เกมแพตช์ใหม่', date: '2026-12-19' } } });
  assert.equal(keep.overrides.atkPerStat.source, 'เกมแพตช์ใหม่');
});

test('records returns defaults until overridden', () => {
  const r0 = LC.records(null);
  assert.equal(r0.atkPerStat.value, 1.6);
  assert.equal(r0.atkPerStat.overridden, false);
  assert.equal(r0.atkPerStat.source, LC.DEFAULT_SOURCE);
  const r1 = LC.records(storeWith({ atkPerStat: { value: 2, source: 'patch', date: '2026-12-02' } }));
  assert.equal(r1.atkPerStat.value, 2);
  assert.equal(r1.atkPerStat.overridden, true);
  assert.equal(r1.atkPerStat.source, 'patch');
  assert.equal(r1.atkPerStat.date, '2026-12-02');
  assert.equal(r1.critBase.overridden, false);
});

test('updateConst validates values, clamps range, and records source and date', () => {
  assert.equal(LC.updateConst(null, 'nope', { value: 1 }).ok, false);
  assert.equal(LC.updateConst(null, 'atkPerStat', { value: NaN }).ok, false);
  assert.equal(LC.updateConst(null, 'atkPerStat', { value: '2' }).ok, false);
  assert.equal(LC.updateConst(null, 'atkPerStat', { value: Infinity }).ok, false);
  assert.equal(LC.updateConst(null, 'atkPerStat', { source: 5 }).ok, false);
  assert.equal(LC.updateConst(null, 'atkPerStat', { value: 2, date: '2026-02-30' }).ok, false);
  assert.equal(LC.updateConst(null, 'atkPerStat', { value: 2, date: '19/12/2026' }).ok, false);
  assert.equal(LC.updateConst(null, 'atkPerStat', { value: 2, date: '' }).ok, false);
  const r = LC.updateConst(null, 'atkPerStat', { value: 2, source: '  wiki  ', date: '2026-12-05' });
  assert.equal(r.ok, true);
  assert.equal(r.clamped, false);
  assert.deepEqual(r.consts.overrides.atkPerStat, { value: 2, source: 'wiki', date: '2026-12-05' });
  const hi = LC.updateConst(null, 'atkPerStat', { value: 999 });
  assert.equal(hi.ok, true);
  assert.equal(hi.clamped, true);
  assert.equal(hi.consts.overrides.atkPerStat.value, 20);
  const lo = LC.updateConst(null, 'atkPerStat', { value: -5 });
  assert.equal(lo.consts.overrides.atkPerStat.value, 0);
  // Metadata-only update keeps the value.
  const base = storeWith({ atkPerStat: { value: 2, source: 'wiki', date: '2026-12-05' } });
  const meta = LC.updateConst(base, 'atkPerStat', { source: 'patch note' });
  assert.equal(meta.ok, true);
  assert.equal(meta.consts.overrides.atkPerStat.value, 2);
  assert.equal(meta.consts.overrides.atkPerStat.source, 'patch note');
  assert.equal(meta.consts.overrides.atkPerStat.date, '2026-12-05');
});

test('resetConst and resetAllConsts restore defaults without touching other keys', () => {
  const s = storeWith({
    atkPerStat: { value: 2, source: 'a', date: '2026-12-01' },
    critBase: { value: 1.8, source: 'b', date: '2026-12-02' },
  });
  const one = LC.resetConst(s, 'atkPerStat');
  assert.equal(one.overrides.atkPerStat, undefined);
  assert.equal(one.overrides.critBase.value, 1.8);
  assert.equal(LC.resetConst(s, 'unknown').overrides.critBase.value, 1.8);
  assert.deepEqual(LC.resetAllConsts().overrides, {});
  // Equal-to-default after reset removes override.
  const back = LC.updateConst(s, 'critBase', { value: 1.4, source: LC.DEFAULT_SOURCE, date: LC.DEFAULT_DATE });
  assert.equal(back.ok, true);
  assert.equal(back.consts.overrides.critBase, undefined);
});

test('calcStats uses edited constants and ignores malformed constants', () => {
  const base = { level: 50, str: 100, agi: 50, int: 100, vit: 50, dex: 50, luk: 50, jobId: 'traveler' };
  const d = Calc.calcStats(base);
  const atkEdited = Calc.calcStats({ ...base, consts: storeWith({ atkPerStat: { value: 2, source: 's', date: '2026-12-01' } }) });
  assert.ok(atkEdited.atk > d.atk);
  const edited = Calc.calcStats({ ...base, consts: storeWith({ statCapBase: { value: 10, source: 's', date: '2026-12-01' }, statCapMax: { value: 40, source: 's', date: '2026-12-01' }, overCapEffect: { value: 0, source: 's', date: '2026-12-01' } }) });
  assert.ok(edited.effStr <= 40);
  assert.equal(edited.effStr, 37.5);
  assert.equal(edited.effAgi, 37.5);
  // Malformed values in consts never produce NaN or Infinity.
  const bad = Calc.calcStats({ ...base, consts: { overrides: { atkPerStat: { value: NaN }, critBase: { value: 'x' }, statCapBase: { value: 99999 } } } });
  for (const v of [bad.atk, bad.matk, bad.hp, bad.critRate, bad.effStr, bad.effDex]) assert.ok(Number.isFinite(v));
  assert.equal(bad.critRate, d.critRate);
  assert.ok(bad.atk > 0);
});

test('calcDps responds to edited accuracy, attack speed, combo, and crit constants', () => {
  const base = { level: 50, str: 30, agi: 20, dex: 30, luk: 10, skillId: 'q', skillLv: 10 };
  const d = Calc.calcDps(base);
  const acc = Calc.calcDps({ ...base, consts: storeWith({ accuracyBasePct: { value: 50, source: 's', date: '2026-12-01' } }) });
  assert.ok(acc.dps < d.dps);
  assert.equal(acc.accuracyPct, 50 + 0.15 * 30);
  const fast = Calc.calcDps({ ...base, consts: storeWith({ attackSpeedPerAgiPct: { value: 1, source: 's', date: '2026-12-01' }, attackSpeedMax: { value: 3, source: 's', date: '2026-12-01' } }) });
  assert.ok(fast.normalDps > d.normalDps);
  assert.ok(fast.attackSpeedMult > d.attackSpeedMult);
  const combo = Calc.calcDps({ ...base, consts: storeWith({ comboAvg: { value: 2, source: 's', date: '2026-12-01' } }) });
  assert.ok(combo.normalDps > d.normalDps);
  assert.equal(combo.comboAvg, 2);
  const crit = Calc.calcDps({ ...base, consts: storeWith({ critBase: { value: 2, source: 's', date: '2026-12-01' } }) });
  assert.ok(crit.dps > d.dps);
  assert.ok(crit.critMult > d.critMult);
});

test('lab store backup roundtrip keeps valid constants and drops bad ones', () => {
  const backup = LS.makeLabBackup({
    labCalc: { level: 50, jobId: 'traveler' },
    labConsts: storeWith({ atkPerStat: { value: 2, source: 'wiki', date: '2026-12-05' }, critBase: { value: 'bad', source: 'x', date: '2026-12-05' } }),
  });
  assert.equal(backup.labConsts.overrides.atkPerStat.value, 2);
  assert.equal(backup.labConsts.overrides.critBase, undefined);
  const parsed = LS.parseLabBackup(JSON.parse(JSON.stringify(backup)), { level: 50, jobId: 'traveler' });
  assert.equal(parsed.ok, true);
  assert.deepEqual(parsed.labConsts.overrides.atkPerStat, { value: 2, source: 'wiki', date: '2026-12-05' });
  assert.deepEqual(parsed.labConsts.overrides.critBase, undefined);
  const evil = LS.parseLabBackup({ kind: 'lab-backup', labCalc: { level: 50 }, labConsts: { overrides: { atkPerStat: { value: Infinity }, hack: { value: 1 } } } }, { level: 50 });
  assert.equal(evil.ok, true);
  assert.deepEqual(evil.labConsts, { version: 1, overrides: {} });
});
