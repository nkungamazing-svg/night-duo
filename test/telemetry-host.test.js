'use strict';

/* ทดสอบ host ของเทเลเมทรีโดยไม่ต้องเปิด Electron:
 * - autoStart เปิดเก็บให้เองและส่งคำสั่งไปหน้าเกม
 * - resetSlot (เกมโหลดใหม่) เปิดกลับให้อัตโนมัติ
 * - ผู้ใช้กดปิดเองแล้วจะไม่ถูก auto เปิดซ้ำ */

const test = require('node:test');
const assert = require('node:assert/strict');
const os = require('node:os');
const Module = require('node:module');

// mock electron ก่อน require host (host เรียก app.getPath ตอนโหลด saved runs)
const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === 'electron') return { app: { getPath: () => os.tmpdir() } };
  return originalLoad.call(this, request, parent, isMain);
};
const host = require('../telemetry/host');
Module._load = originalLoad;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function waitFor(predicate, timeout = 3000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if (predicate()) return true;
    await wait(25);
  }
  return predicate();
}

function makeSlot(index = 0) {
  const sent = [];
  return {
    sent,
    slot: {
      index,
      wc: {
        isDestroyed: () => false,
        send: (channel, value) => sent.push([channel, value])
      }
    }
  };
}

test('autoStart enables capture and resetSlot re-enables it', async () => {
  const { sent, slot } = makeSlot();
  host.init({ getSlots: () => [slot] });

  assert.equal(host.slotCapture(0), false);
  host.autoStart(0);
  await waitFor(() => host.slotCapture(0));

  assert.equal(host.slotCapture(0), true);
  assert.deepEqual(sent.at(-1), ['telemetry:capture', true]);

  host.resetSlot(0);
  assert.equal(host.slotCapture(0), false);

  await waitFor(() => host.slotCapture(0));
  assert.equal(host.slotCapture(0), true);
});

test('manual capture off is not re-enabled by resetSlot', async () => {
  const { slot } = makeSlot();
  host.init({ getSlots: () => [slot] });

  host.autoStart(0);
  await waitFor(() => host.slotCapture(0));
  assert.equal(host.slotCapture(0), true);

  host.setCapture(0, false);
  await waitFor(() => !host.slotCapture(0));
  assert.equal(host.slotCapture(0), false);

  host.resetSlot(0);
  await wait(150);
  assert.equal(host.slotCapture(0), false);
});

test('slotSnapshot carries EXP percentages but not DPS or economy data', async () => {
  const { slot } = makeSlot(2);
  host.init({ getSlots: () => [slot] });
  assert.equal(typeof host.slotSnapshot, 'function');
  assert.equal(typeof host.setNightMode, 'function');
  host.setNightMode(true);
  host.autoStart(2);
  await waitFor(() => host.slotCapture(2));
  host.ingest(2, [{
    kind: 'snap',
    t: Date.now(),
    snap: {
      mapId: 'canyon',
      channelId: '7',
      self: {
        name: 'EXP Test',
        lv: 50,
        lvMax: 99,
        xp: 4200,
        xpNext: 10000,
        job: 'knight',
        jobLv: 17,
        jobMax: 50,
        jobXp: 1700,
        jobXpNext: 2000,
        hp: 800,
        maxHp: 1000,
        sp: 200,
        maxSp: 300
      }
    }
  }]);
  await waitFor(() => host.slotSnapshot(2) && host.slotSnapshot(2).name === 'EXP Test');
  const snap = host.slotSnapshot(2);
  assert.equal(snap.xpPct, 42);
  assert.equal(snap.jobXpPct, 85);
  for (const k of ['dps5', 'coinsDelta', 'netProfitPerHr']) {
    assert.equal(snap[k], undefined, `snapshot must not carry ${k}`);
  }
  host.resetSlot(2);
  host.setNightMode(false);
});
