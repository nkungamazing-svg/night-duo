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

function makeSlot() {
  const sent = [];
  return {
    sent,
    slot: {
      index: 0,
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

test('slotSnapshot returns realtime-only data and setNightMode is available', () => {
  const { slot } = makeSlot();
  host.init({ getSlots: () => [slot] });
  assert.equal(typeof host.slotSnapshot, 'function');
  assert.equal(typeof host.setNightMode, 'function');
  host.setNightMode(true);
  const snap = host.slotSnapshot(0);
  // ยังไม่เคย ingest → snapshot เป็น null หรือ object เบา (ไม่มี KPI/DPS/EXP/เงิน)
  if (snap) {
    for (const k of ['xpPct', 'dps5', 'coinsDelta', 'netProfitPerHr']) {
      assert.equal(snap[k], undefined, `snapshot must not carry ${k}`);
    }
  }
  host.setNightMode(false);
});
