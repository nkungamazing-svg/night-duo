'use strict';

// Second review pass (2026-12-14) fixes:
//  R1 farm-exp-page answered twice for one request (null, then the real value)
//     when the request was filtered out before the action check.
//  R2 batch logger flushed with one stat+appendFileSync per line — the very
//     cost batching was supposed to remove. One combined write per flush.
//  R3 probeElementChart re-ran on every snapshot calling game functions dozens
//     of times. The real chart is now built in; the probe is removed entirely.
//  R4 warpToForestCamp wrapper added a debugStep duplicate around the same
//     step; removed so 'warp-camp' timing comes from one place only.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { createBatchLogger, createLogger } = require('../lib/logger');

const root = path.join(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8').replace(/\r\n/g, '\n');

class FakeCustomEvent extends Event {
  constructor(type, init) { super(type); this.detail = init?.detail; }
}

function loadExpPage() {
  const listeners = {};
  const document = {
    addEventListener(type, fn) { (listeners[type] ||= []).push(fn); },
    dispatchEvent(event) { expResults.push(event); return true; },
  };
  const expResults = [];
  const sandbox = { document, CustomEvent: FakeCustomEvent, JSON, Number, window: { NC: null } };
  vm.runInNewContext(read('helper/farm-exp-page.js'), sandbox, { filename: 'farm-exp-page.js' });
  function fire(detail) {
    const ev = new FakeCustomEvent('nightcamp-helper:farm-spot', { detail });
    Object.defineProperty(ev, 'target', { value: document });
    for (const fn of listeners['nightcamp-helper:farm-spot'] || []) fn(ev);
  }
  return { fire, expResults, sandbox };
}

test('R1: farm-exp-page answers exactly once per map-exp request', () => {
  const { fire, expResults, sandbox } = loadExpPage();
  sandbox.window.NC = { JobFit: { mapExp: () => 7.5 } };
  fire(JSON.stringify({ action: 'map-exp', map: 'm1', level: 35 }));
  assert.equal(expResults.length, 1, 'one answer for one request');
  assert.equal(expResults[0].detail, '7.5');
});

test('R1: farm-exp-page stays silent for other actions (no stray nulls)', () => {
  const { fire, expResults } = loadExpPage();
  fire(JSON.stringify({ action: 'boss' }));
  fire(JSON.stringify({ action: 'travel' }));
  fire('not json');
  assert.equal(expResults.length, 0, 'no event dispatched for non map-exp requests');
});

test('R1: a null answer is still sent once when the game has no formula', () => {
  const { fire, expResults, sandbox } = loadExpPage();
  sandbox.window.NC = {};
  fire(JSON.stringify({ action: 'map-exp', map: 'm1', level: 35 }));
  assert.equal(expResults.length, 1);
  assert.equal(expResults[0].detail, 'null');
});

test('R2: batch flush writes all lines in one combined append', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nightcamp-batch-r2-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const batch = createBatchLogger(dir, { flushLines: 3, flushMs: 60000 });
  batch.log('slots.log', 'first');
  batch.log('slots.log', 'second');
  batch.log('slots.log', 'third');
  const text = fs.readFileSync(path.join(dir, 'slots.log'), 'utf8');
  assert.match(text, /first/);
  assert.match(text, /second/);
  assert.match(text, /third/);
  const stamps = text.trim().split('\n').map((l) => l.slice(0, 24));
  assert.ok(stamps.every((s) => s === stamps[0]), 'one stamp per flushed batch');
});

test('R2: createLogger writeLines appends many lines with one stat', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nightcamp-writeLines-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const appendLog = createLogger(dir);
  appendLog('slots.log', 'single line');
  appendLog.writeLines('slots.log', ['batch a', 'batch b']);
  const text = fs.readFileSync(path.join(dir, 'slots.log'), 'utf8');
  assert.match(text, /single line/);
  assert.match(text, /batch a/);
  assert.match(text, /batch b/);
});

test('R3: element chart probe removed; built-in real chart needs no game probing', () => {
  const hook = read('telemetry/main-hook.js');
  assert.doesNotMatch(hook, /probeElementChart/);
  assert.doesNotMatch(hook, /sentMeta\.elementChartAt/);
  const engine = read('telemetry/lib/engine.js');
  assert.match(engine, /builtinElementChart/);
});

test('R4: warpToForestCamp does not wrap itself in a duplicate debugStep', () => {
  const travel = read('helper/farm-travel.js');
  assert.doesNotMatch(travel, /warpToForestCampInner/);
  assert.match(travel, /async function warpToForestCamp\(signal/);
  // the loop still marks the low-HP warp explicitly; travel no longer wraps itself
  const loop = read('helper/farm-loop.js');
  assert.match(loop, /farm-low-hp-warp/);
  assert.equal((travel.match(/debugStep\('warp-camp'/g) || []).length, 0, 'travel no longer wraps itself');
});
