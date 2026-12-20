'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const LF = require('../telemetry/lib/lab-farm.js');
const LS = require('../telemetry/lib/lab-store.js');

const BUILD_A = { level: 50, jobId: 'ranger', skillId: 'q', skillLv: 10, runeId: 'focus', runeTier: 1, weaponName: 'w1', gear: { top: 't1', acc: 'a1' }, board: { dot: 0, runes: 1, rhythm: 0, pierce: 0 } };
const BUILD_B = { ...BUILD_A, gear: { top: 't2', acc: 'a1' } };

function sample(build, calcDps, actualDps, at = 1000, extra = {}) {
  return LF.makeSample({ build, calcDps, actualDps, at, map: 'ป่า', mode: 'farm', tabId: 1, ...extra });
}

test('buildKey is stable for same build and changes when gear changes', () => {
  const a1 = LF.buildKey(BUILD_A);
  const reordered = { board: BUILD_A.board, gear: { acc: 'a1', top: 't1' }, ...BUILD_A };
  const a2 = LF.buildKey(reordered);
  const b = LF.buildKey(BUILD_B);
  assert.equal(a1.key, a2.key);
  assert.notEqual(a1.key, b.key);
  assert.equal(a1.jobId, 'ranger');
  assert.equal(a1.skillId, 'q');
  assert.ok(a1.label.includes('ranger'));
  assert.ok(LF.buildKey(null).key.length > 0);
});

test('makeSample rejects invalid dps and normalizes fields', () => {
  assert.equal(LF.makeSample(null), null);
  assert.equal(sample(BUILD_A, 0, 100), null);
  assert.equal(sample(BUILD_A, 100, -5), null);
  assert.equal(sample(BUILD_A, NaN, 100), null);
  assert.equal(sample(BUILD_A, 100, Infinity), null);
  const s = sample(BUILD_A, 100.12345, 150.98765, 2000, { map: 'x'.repeat(200), mode: 'dummy', tabId: '2' });
  assert.equal(s.calcDps, 100.123);
  assert.equal(s.actualDps, 150.988);
  assert.equal(s.map.length, 80);
  assert.equal(s.mode, 'dummy');
  assert.equal(s.tabId, 2);
  assert.equal(s.jobId, 'ranger');
  assert.ok(s.id);
});

test('sanitizeFarmLog drops bad samples and caps at 300', () => {
  const good = sample(BUILD_A, 100, 120, 1000);
  const bads = [null, { id: 'x' }, { ...good, calcDps: 0 }, { ...good, actualDps: Infinity }, { ...good, buildKey: '' }, 'x'];
  const out = LF.sanitizeFarmLog({ samples: [good, ...bads] });
  assert.equal(out.version, 1);
  assert.equal(out.samples.length, 1);
  assert.equal(out.samples[0].id, good.id);
  assert.deepEqual(LF.sanitizeFarmLog(null), { version: 1, samples: [] });
  assert.deepEqual(LF.sanitizeFarmLog([]), { version: 1, samples: [] });
  const many = Array.from({ length: 350 }, (_, i) => sample(BUILD_A, 100, 100 + (i % 5), i));
  const capped = LF.sanitizeFarmLog({ samples: many });
  assert.equal(capped.samples.length, 300);
  assert.equal(capped.samples[299].at, 349);
});

test('appendSample keeps existing log and caps length', () => {
  let log = { version: 1, samples: [] };
  for (let i = 0; i < 305; i++) log = LF.appendSample(log, sample(BUILD_A, 100, 110 + (i % 3), i));
  assert.equal(log.samples.length, 300);
  assert.equal(log.samples[0].at, 5);
  assert.equal(LF.appendSample(log, null).samples.length, 300);
});

test('confidenceOf uses sample count and spread', () => {
  assert.equal(LF.confidenceOf([]).level, 'low');
  assert.equal(LF.confidenceOf([1.2, 1.21]).level, 'low');
  assert.equal(LF.confidenceOf([1.2, 1.21, 1.19, 1.2]).level, 'medium');
  assert.equal(LF.confidenceOf([1.2, 1.21, 1.19, 1.2, 1.2, 1.2, 1.2, 1.2, 1.2, 1.2]).level, 'high');
  assert.equal(LF.confidenceOf([1, 3, 1, 3]).level, 'low');
  assert.equal(LF.confidenceOf([1, 2, 1, 2, 1, 2]).level, 'medium');
  const conf = LF.confidenceOf([1.2, 1.2, 1.2, 1.2]);
  assert.equal(conf.count, 4);
  assert.equal(conf.label, 'กลาง');
  assert.equal(conf.spreadPct, 0);
});

test('summarizeFarmLog groups by build and job with median suggestion', () => {
  const log = { version: 1, samples: [
    sample(BUILD_A, 100, 130, 1000),
    sample(BUILD_A, 100, 120, 2000),
    sample(BUILD_A, 100, 500, 3000), // outlier must not move the median
    sample(BUILD_B, 200, 300, 4000),
    sample({ ...BUILD_A, jobId: 'mage' }, 100, 80, 5000),
  ] };
  const sum = LF.summarizeFarmLog(log);
  assert.equal(sum.total, 5);
  assert.equal(sum.byBuild.length, 3);
  assert.equal(sum.byJob.length, 2);
  const a = sum.byBuild.find((x) => x.key === LF.buildKey(BUILD_A).key);
  assert.equal(a.count, 3);
  assert.equal(a.medianRatio, 1.3);
  assert.equal(a.suggestedFactor, 1.3);
  assert.equal(a.confidence.level, 'low');
  assert.equal(a.latestAt, 3000);
  const b = sum.byBuild.find((x) => x.jobId === 'ranger' && x.key !== a.key);
  assert.equal(b.suggestedFactor, 1.5);
  const ranger = sum.byJob.find((x) => x.jobId === 'ranger');
  assert.equal(ranger.count, 4);
  const mage = sum.byJob.find((x) => x.jobId === 'mage');
  assert.equal(mage.suggestedFactor, 0.8);
  assert.equal(sum.byBuild[0].latestAt, 5000);
  assert.deepEqual(LF.summarizeFarmLog(null), { byBuild: [], byJob: [], total: 0 });
});

test('summarizeFarmLog clamps suggestion factor and ignores corrupt samples', () => {
  const log = { samples: [sample(BUILD_A, 1, 100, 1), { buildKey: 'x', jobId: 'ranger', calcDps: 0, actualDps: 1, at: 1 }] };
  const sum = LF.summarizeFarmLog(log);
  assert.equal(sum.total, 1);
  assert.equal(sum.byBuild[0].suggestedFactor, 10);
});

test('pruneFarmFactors keeps valid keys and values only', () => {
  const out = LF.pruneFarmFactors({ ranger: 1.25, mage: 0, bad: NaN, str: '1.5', inf: Infinity, big: 99, low: 0.01 });
  assert.deepEqual(out, { ranger: 1.25, big: 10, low: 0.1 });
  assert.deepEqual(LF.pruneFarmFactors(null), {});
  assert.deepEqual(LF.pruneFarmFactors([1, 2]), {});
  const many = {};
  for (let i = 0; i < 80; i++) many[`job${i}`] = 1;
  assert.equal(Object.keys(LF.pruneFarmFactors(many)).length, 64);
});

test('lab store backup keeps farm log and farm factors, drops bad ones', () => {
  const calib = { defPhysScale: 0.75, farmByJob: { ranger: 1.25, bad: 0 }, farmByBuild: { [LF.buildKey(BUILD_A).key]: 1.3 }, applied: [{ type: 'farm', label: 'farm', at: 1 }] };
  const backup = LS.makeLabBackup({ labCalc: { level: 50, jobId: 'ranger' }, labCalib: calib, labFarmLog: { samples: [sample(BUILD_A, 100, 125, 10), { bad: true }] } });
  assert.equal(backup.labFarmLog.samples.length, 1);
  assert.equal(backup.labCalib.farmByJob.ranger, 1.25);
  assert.equal(backup.labCalib.applied[0].type, 'farm');
  const parsed = LS.parseLabBackup(JSON.parse(JSON.stringify(backup)), { level: 50, jobId: 'traveler' });
  assert.equal(parsed.ok, true);
  assert.equal(parsed.labFarmLog.samples.length, 1);
  assert.equal(parsed.labFarmLog.samples[0].actualDps, 125);
  assert.deepEqual(parsed.labCalib.farmByJob, { ranger: 1.25 });
  assert.deepEqual(parsed.labCalib.farmByBuild, { [LF.buildKey(BUILD_A).key]: 1.3 });
});
