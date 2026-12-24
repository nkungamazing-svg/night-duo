'use strict';

// Regression tests for code-review finding #6: at Night Mode the helper wrote
// every say()/debug message straight to slots.log with a synchronous
// mkdir+stat+append per line, stalling the main process. The fix batches
// lines in memory (flush by count/time/quit) and filters repeats/routine
// debug so the disk is touched once per batch, not once per message.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createLogger, createBatchLogger, createNightLogFilter } = require('../lib/logger');

const root = path.join(__dirname, '..');
const main = fs.readFileSync(path.join(root, 'main.js'), 'utf8');

function tempDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nightcamp-logbatch-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test('review #6: batch logger holds lines in memory until flush', (t) => {
  const dir = tempDir(t);
  const batch = createBatchLogger(dir);
  batch.log('slots.log', 'line one');
  batch.log('slots.log', 'line two');
  assert.equal(batch.pending('slots.log'), 2);
  assert.equal(fs.existsSync(path.join(dir, 'slots.log')), false, 'no disk write before flush');
  assert.equal(batch.flush(), 2);
  const text = fs.readFileSync(path.join(dir, 'slots.log'), 'utf8');
  assert.match(text, /line one/);
  assert.match(text, /line two/);
  assert.equal(batch.pending('slots.log'), 0);
});

test('review #6: batch logger writes once per N lines even without a timer flush', (t) => {
  const dir = tempDir(t);
  const writes = [];
  const batch = createBatchLogger(dir, {
    flushLines: 3,
    flushMs: 60000,
    appendLog: (file, message) => writes.push(`${file}:${message}`),
  });
  batch.log('slots.log', 'a');
  batch.log('slots.log', 'b');
  assert.equal(writes.length, 0, 'nothing written below the line threshold');
  batch.log('slots.log', 'c');
  // one stamp per flushed batch: the fake writer sees stamped lines, still one write batch
  assert.deepEqual(writes.map((w) => w.replace(/^slots\.log:\S+ /, 'slots.log:')), ['slots.log:a', 'slots.log:b', 'slots.log:c']);
  batch.flush();
});

test('review #6: batch queue is capped so a stuck flush cannot grow memory', () => {
  const batch = createBatchLogger(os.tmpdir(), {
    flushLines: 100000,
    flushMs: 60000,
    maxQueuedLines: 5,
    appendLog: () => {},
  });
  for (let i = 0; i < 50; i++) batch.log('slots.log', `line ${i}`);
  assert.equal(batch.pending('slots.log'), 5);
  batch.flush('slots.log');
});

test('review #6: plain createLogger still writes synchronously (non-Night paths unchanged)', (t) => {
  const dir = tempDir(t);
  const appendLog = createLogger(dir);
  appendLog('slots.log', 'immediate line');
  assert.match(fs.readFileSync(path.join(dir, 'slots.log'), 'utf8'), /immediate line/);
});

test('review #6: night filter passes alerts and first occurrences, collapses repeats', () => {
  let now = 1000000;
  const filter = createNightLogFilter({ repeatMs: 60000, now: () => now });
  assert.equal(filter.note('กำลังฟาร์มที่ แมพ A'), true, 'first routine message passes');
  assert.equal(filter.note('กำลังฟาร์มที่ แมพ A'), false, 'immediate repeat is collapsed');
  now += 30000;
  assert.equal(filter.note('กำลังฟาร์มที่ แมพ A'), false, 'repeat inside the window stays collapsed');
  now += 31000;
  assert.equal(filter.note('กำลังฟาร์มที่ แมพ A'), true, 'repeat after the window passes again');

  // alerts always pass, even repeated back to back
  assert.equal(filter.note('เตือน: ฟาร์มนิ่ง 90 วิ'), true);
  assert.equal(filter.note('เตือน: ฟาร์มนิ่ง 90 วิ'), true);
  assert.equal(filter.note('หยุดแล้ว'), true);
  assert.equal(filter.note('เกมหยุด AUTO · กำลังกู้การฟาร์ม'), true);
});

test('review #6: main wires Night say/debug through the batch, not per-line sync writes', () => {
  // helper say() path: filtered + batched
  assert.match(main, /nightHelperLogFilter\.note\(text\)/);
  assert.match(main, /nightLogBatch\.log\('slots\.log', `slot\$\{slot\.index \+ 1\} MR\.Camp: \$\{text\}`\)/);
  // debug path: filtered by stage/phase, still batched
  assert.match(main, /if \(nightDebugWorthLogging\(data\)\) nightLogBatch\.log\('slots\.log', logLine\);/);
  // quit flush so the last batch is not lost on exit
  assert.match(main, /nightLogBatch\.flush\(\)/);
  // no remaining per-message sync write on those two Night paths
  const sayBlock = main.slice(main.indexOf('function pushHelperHistory'), main.indexOf('function maybeNotifyHelperStop'));
  assert.doesNotMatch(sayBlock, /appendLog\('slots\.log'/);
  const debugAt = main.indexOf("message.startsWith('__NIGHTCAMP_HELPER_DEBUG__')");
  const debugBlock = main.slice(debugAt, main.indexOf("__NIGHTCAMP_HELPER_EVENT__", debugAt));
  assert.doesNotMatch(debugBlock, /appendLog\('slots\.log', logLine\)/);
});

test('send latest log button writes a manual dump to slots.log through the night batch logger', () => {
  const farm = fs.readFileSync(path.join(root, 'helper', 'farm.js'), 'utf8');
  assert.match(farm, /data-test-send-log/);
  assert.match(farm, />ส่ง log ล่าสุด<\/button>/);
  assert.match(farm, /__NIGHTCAMP_HELPER_LOG_DUMP__/);
  assert.match(main, /message\.startsWith\('__NIGHTCAMP_HELPER_LOG_DUMP__'\)/);
  const at = main.indexOf("__NIGHTCAMP_HELPER_LOG_DUMP__");
  const block = main.slice(at, at + 1400);
  assert.match(block, /nightLogBatch\.log\('slots\.log'/);
  assert.match(block, /nightLogBatch\.flush\('slots\.log'\)/);
  // จำกัดขนาดต่อครั้ง ไม่ให้ log บวม
  assert.match(block, /slice\(0, 8000\)/);
});

test('review #6: debug filter keeps important stages and every failure, drops routine chatter', () => {
  // stage list must cover the camp/sell/deposit/repair chain used by debugStep
  for (const stage of ['camp-start', 'warp-camp', 'open-shop', 'open-storage', 'sell-materials',
                       'deposit-confirmed', 'repair-shop', 'farm-heavy', 'farm-low-hp-warp']) {
    assert.match(main, new RegExp(`'${stage}'`), `stage ${stage} missing from keep list`);
  }
  assert.match(main, /data\.phase === 'fail'/);
  // on-screen Night label still updates from every debug line (unchanged line)
  assert.match(main, /slot\.helperDebug = logLine\.slice\(0, 500\);/);
});
