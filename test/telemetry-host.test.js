'use strict';

/* ทดสอบ host ของเทเลเมทรีโดยไม่ต้องเปิด Electron:
 * - autoStart เปิดเก็บให้เองและส่งคำสั่งไปหน้าเกม
 * - resetSlot (เกมโหลดใหม่) เปิดกลับให้อัตโนมัติ
 * - ผู้ใช้กดปิดเองแล้วจะไม่ถูก auto เปิดซ้ำ */

const test = require('node:test');
const assert = require('node:assert/strict');
const os = require('node:os');
const fs = require('node:fs');
const path = require('node:path');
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

test('auto capture stops with Rich Presence but manual capture stays', async () => {
  const auto = makeSlot(0);
  const manual = makeSlot(1);
  host.init({ getSlots: () => [auto.slot, manual.slot] });

  host.autoStart(0);
  await waitFor(() => host.slotCapture(0));
  assert.equal(host.slotCapture(0), true);

  host.setCapture(1, true);
  await waitFor(() => host.slotCapture(1));
  assert.equal(host.slotCapture(1), true);

  host.setAutoCaptureEnabled(false);
  await waitFor(() => !host.slotCapture(0));
  assert.equal(host.slotCapture(0), false);
  assert.equal(host.slotCapture(1), true, 'manual capture must survive Rich Presence off');

  host.setCapture(1, false);
  await waitFor(() => !host.slotCapture(1));
});

test('saved run normalization drops malformed records', () => {
  const runs = host.normalizeSavedRuns([
    { id: 'ok', label: '  run  ', createdAt: 'not-a-time', kpis: null, econ: 'bad', skills: 'bad', runes: [] },
    null,
    { id: '', label: 'empty id' },
    { id: 'two', label: 'x'.repeat(300), createdAt: 123, skills: Array.from({ length: 2100 }, (_, i) => ({ id: `skill-${i}` })) }
  ]);

  assert.equal(runs.length, 2);
  assert.equal(runs[0].id, 'ok');
  assert.equal(runs[0].label, '  run  ');
  assert.deepEqual(runs[0].kpis, {});
  assert.deepEqual(runs[0].econ, {});
  assert.deepEqual(runs[0].skills, []);
  assert.equal(runs[1].label.length, 160);
  assert.equal(runs[1].skills.length, 2000);
});

test('popout command reaches the host callback', async () => {
  let openedTab = null;
  const sender = { id: 987654, isDestroyed: () => false, send: () => {} };
  host.init({
    getSlots: () => [],
    openPopout: (tabId) => { openedTab = tabId; }
  });

  await host.handleCommand(sender, { cmd: 'openPopout', tabId: 2 });
  assert.equal(openedTab, 2);
  host.detachPanel(sender);
});

test('lab commands reach the host callbacks with the active tab id', async () => {
  const calls = [];
  const sender = { id: 987656, isDestroyed: () => false, send: () => {} };
  host.init({
    getSlots: () => [],
    openLab: (tabId) => calls.push(['openLab', tabId]),
    exportBuild: (tabId) => calls.push(['exportBuild', tabId])
  });

  await host.handleCommand(sender, { cmd: 'openLab', tabId: 1 });
  await host.handleCommand(sender, { cmd: 'exportBuild', tabId: 2 });
  assert.deepEqual(calls, [['openLab', 1], ['exportBuild', 2]]);
  host.detachPanel(sender);
});

test('visible panels receive a heartbeat without new metrics', async () => {
  const msgs = [];
  const sender = { id: 987655, isDestroyed: () => false, send: (_channel, msg) => msgs.push(msg) };
  host.init({ getSlots: () => [] });

  await host.handleCommand(sender, { cmd: 'init', visible: true });
  const gotHeartbeat = await waitFor(() => msgs.some((msg) => msg.type === 'heartbeat'), 2500);
  assert.equal(gotHeartbeat, true);
  host.detachPanel(sender);
});

test('saved runs are written through the atomic writer', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', 'telemetry', 'host.js'), 'utf8');
  assert.match(source, /writeJsonAtomic\(runsPath\(\), clean\)/);
  assert.doesNotMatch(source, /writeFileSync\(runsPath\(/);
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
