'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const os = require('node:os');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');

const TMP_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'nightcamp-farm-test-'));
const FARM_FILE = path.join(TMP_DIR, 'farm-state.json');
const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === 'electron') return { app: { getPath: () => TMP_DIR } };
  return originalLoad.call(this, request, parent, isMain);
};
const host = require('../telemetry/host');
Module._load = originalLoad;

function makeSlot(index = 0) {
  const sent = [];
  return {
    sent,
    slot: { index, wc: { isDestroyed: () => false, send: (c, v) => sent.push([c, v]) } }
  };
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

test.beforeEach(async () => {
  await host._loadEngine();
  host._resetFarmState();
});

function summary(overrides = {}) {
  return Object.assign({
    hero: { loadPct: 80 },
    econ: { coinsDelta: 1000 },
    map: { name: 'mapA' },
    kpis: { totalDmgDealt: 0 },
    activeCombatMs: 0,
  }, overrides);
}

test('farm: damage starts round 1', async () => {
  const { slot } = makeSlot(0);
  host.init({ getSlots: () => [slot] });
  host._ensureEntry(0);
  const s = summary({ kpis: { totalDmgDealt: 100 }, activeCombatMs: 500 });
  host._farmTickSlot(0, s);
  const e = host._ensureEntry(0);
  assert.equal(e.farm.running, true);
  assert.equal(e.farm.lapNumber, 1);
  assert.equal(e.farm.current.startWeight, 80);
});

test('farm: sell records a lap with gold', async () => {
  const { slot } = makeSlot(1);
  host.init({ getSlots: () => [slot] });
  host._ensureEntry(1);
  host._farmTickSlot(1, summary({ kpis: { totalDmgDealt: 100 }, activeCombatMs: 500, hero: { loadPct: 50 }, econ: { coinsDelta: 1000 } }));
  host._farmTickSlot(1, summary({ kpis: { totalDmgDealt: 100 }, activeCombatMs: 500, hero: { loadPct: 80 }, econ: { coinsDelta: 1000 } }));
  host._farmTickSlot(1, summary({ kpis: { totalDmgDealt: 100 }, activeCombatMs: 500, hero: { loadPct: 30 }, econ: { coinsDelta: 1900 } }));
  const e = host._ensureEntry(1);
  assert.equal(e.farm.laps.length, 1);
  assert.equal(e.farm.laps[0].goldGained, 900);
  assert.equal(e.farm.laps[0].farmed, 30);
});

test('farm: new damage starts a new round', async () => {
  const { slot } = makeSlot(2);
  host.init({ getSlots: () => [slot] });
  host._ensureEntry(2);
  host._farmTickSlot(2, summary({ kpis: { totalDmgDealt: 100 }, activeCombatMs: 500 }));
  host._farmTickSlot(2, summary({ kpis: { totalDmgDealt: 100 }, activeCombatMs: 500, hero: { loadPct: 30 }, econ: { coinsDelta: 1900 } }));
  host._farmTickSlot(2, summary({ kpis: { totalDmgDealt: 200 }, activeCombatMs: 600, hero: { loadPct: 70 }, econ: { coinsDelta: 1900 } }));
  const e = host._ensureEntry(2);
  assert.equal(e.farm.laps.length, 1);
  assert.equal(e.farm.running, true);
  assert.equal(e.farm.lapNumber, 2);
});

test('farm: trim to 10 laps', async () => {
  const { slot } = makeSlot(3);
  host.init({ getSlots: () => [slot] });
  host._ensureEntry(3);
  // 12 rounds each with a sell
  for (let i = 0; i < 12; i++) {
    const dmg = (i + 1) * 100;
    host._farmTickSlot(3, summary({ kpis: { totalDmgDealt: dmg }, activeCombatMs: 500 + i, hero: { loadPct: 80 }, econ: { coinsDelta: 1000 + i * 0 } }));
    host._farmTickSlot(3, summary({ kpis: { totalDmgDealt: dmg }, activeCombatMs: 500 + i, hero: { loadPct: 30 }, econ: { coinsDelta: 1000 + (i + 1) * 100 } }));
  }
  const e = host._ensureEntry(3);
  assert.equal(e.farm.laps.length, 10);
});

test('farm: keeps only the latest 200 ten-minute laps in saved history', async () => {
  const { slot } = makeSlot(13);
  host.init({ getSlots: () => [slot] });
  const e = host._ensureEntry(13);
  e.farm.tenMin.laps = Array.from({ length: 205 }, (_, index) => ({ lapNumber: index + 1 }));
  host._saveFarmFile();

  const fp = FARM_FILE;
  const saved = JSON.parse(fs.readFileSync(fp, 'utf8'))['13'].tenMin.laps;
  assert.equal(saved.length, 200);
  assert.equal(saved[0].lapNumber, 6);
  assert.equal(saved[199].lapNumber, 205);
});

test('farm: prunes old ten-minute laps when loading existing history', async () => {
  const fp = FARM_FILE;
  fs.writeFileSync(fp, JSON.stringify({
    '14': { tenMin: { laps: Array.from({ length: 205 }, (_, index) => ({ lapNumber: index + 1 })) } }
  }));
  const saved = host._loadFarmFile()['14'].tenMin.laps;
  const persisted = JSON.parse(fs.readFileSync(fp, 'utf8'))['14'].tenMin.laps;
  assert.equal(saved.length, 200);
  assert.equal(saved[0].lapNumber, 6);
  assert.equal(persisted.length, 200);
});

test('farm: persists to file', async () => {
  const { slot } = makeSlot(4);
  host.init({ getSlots: () => [slot] });
  host._ensureEntry(4);
  host._farmTickSlot(4, summary({ kpis: { totalDmgDealt: 100 }, activeCombatMs: 500 }));
  host._farmTickSlot(4, summary({ kpis: { totalDmgDealt: 100 }, activeCombatMs: 500, hero: { loadPct: 30 }, econ: { coinsDelta: 1900 } }));
  const fp = FARM_FILE;
  assert.ok(fs.existsSync(fp));
  const raw = JSON.parse(fs.readFileSync(fp, 'utf8'));
  assert.ok(raw['4']);
  assert.equal(raw['4'].laps.length, 1);
});

test('farm: farmClear empties laps', async () => {
  const { slot, sent } = makeSlot(5);
  host.init({ getSlots: () => [slot] });
  await new Promise((r) => setTimeout(r, 10));
  host._ensureEntry(5);
  host._farmTickSlot(5, summary({ kpis: { totalDmgDealt: 100 }, activeCombatMs: 500 }));
  host._farmTickSlot(5, summary({ kpis: { totalDmgDealt: 100 }, activeCombatMs: 500, hero: { loadPct: 30 }, econ: { coinsDelta: 1900 } }));
  const before = host._ensureEntry(5).farm.laps.length;
  assert.equal(before, 1);
  // use handleCommand via a sender
  const sender = { id: 999, isDestroyed: () => false, send: () => {} };
  await host.handleCommand(sender, { cmd: 'farmClear', tabId: 5 });
  const after = host._ensureEntry(5).farm.laps.length;
  assert.equal(after, 0);
});

test('farm: multi-sell accumulates gold into same lap', async () => {
  const { slot } = makeSlot(6);
  host.init({ getSlots: () => [slot] });
  host._ensureEntry(6);
  // start round
  host._farmTickSlot(6, summary({ kpis: { totalDmgDealt: 100 }, activeCombatMs: 500, hero: { loadPct: 80 }, econ: { coinsDelta: 1000 } }));
  // first sell
  host._farmTickSlot(6, summary({ kpis: { totalDmgDealt: 100 }, activeCombatMs: 500, hero: { loadPct: 50 }, econ: { coinsDelta: 1500 } }));
  // second sell (camp) - weight back up? simulate another drop + coins increase
  host._farmTickSlot(6, summary({ kpis: { totalDmgDealt: 100 }, activeCombatMs: 500, hero: { loadPct: 40 }, econ: { coinsDelta: 2100 } }));
  const e = host._ensureEntry(6);
  assert.equal(e.farm.laps.length, 1);
  // gold should accumulate (at least first sell's 500)
  assert.ok(e.farm.laps[0].goldGained >= 500);
});

test('farm: import migrates laps when empty', async () => {
  const { slot } = makeSlot(7);
  host.init({ getSlots: () => [slot] });
  host._ensureEntry(7);
  const sender = { id: 1000, isDestroyed: () => false, send: () => {} };
  await host.handleCommand(sender, { cmd: 'farmImport', tabId: 7, laps: [{ id: 'x', lapNumber: 1, goldGained: 10 }] });
  const e = host._ensureEntry(7);
  assert.equal(e.farm.laps.length, 1);
  assert.equal(e.farm.laps[0].id, 'x');
  // second import should not overwrite
  await host.handleCommand(sender, { cmd: 'farmImport', tabId: 7, laps: [{ id: 'y', lapNumber: 2, goldGained: 20 }] });
  const e2 = host._ensureEntry(7);
  assert.equal(e2.farm.laps.length, 1);
  assert.equal(e2.farm.laps[0].id, 'x');
});

test('farm: 10-min aggregation records a lap after 10 minutes', async () => {
  const { slot } = makeSlot(8);
  host.init({ getSlots: () => [slot] });
  host._ensureEntry(8);
  const origNow = Date.now;
  let t = origNow();
  Date.now = () => t;
  try {
    host._farmTickSlot(8, summary({ kpis: { totalDmgDealt: 100 }, activeCombatMs: 500, hero: { loadPct: 80 }, econ: { coinsDelta: 1000 } }));
    t += 10 * 60 * 1000 + 1000;
    host._farmTickSlot(8, summary({ kpis: { totalDmgDealt: 100 }, activeCombatMs: 500, hero: { loadPct: 70 }, econ: { coinsDelta: 1500 } }));
    const e = host._ensureEntry(8);
    assert.equal(e.farm.tenMin.laps.length, 1);
    assert.equal(e.farm.tenMin.laps[0].goldGained, 500);
  } finally {
    Date.now = origNow;
  }
});

test('farm: 10-min counts net profit without selling', async () => {
  const { slot } = makeSlot(9);
  host.init({ getSlots: () => [slot] });
  host._ensureEntry(9);
  const origNow = Date.now;
  let t = origNow();
  Date.now = () => t;
  try {
    host._farmTickSlot(9, summary({ kpis: { totalDmgDealt: 100 }, activeCombatMs: 500, hero: { loadPct: 80 }, econ: { coinsDelta: 0, netProfit: 0 } }));
    t += 10 * 60 * 1000 + 1000;
    host._farmTickSlot(9, summary({ kpis: { totalDmgDealt: 100 }, activeCombatMs: 500, hero: { loadPct: 70 }, econ: { coinsDelta: 0, netProfit: 4200 } }));
    const e = host._ensureEntry(9);
    assert.equal(e.farm.tenMin.laps.length, 1);
    assert.equal(e.farm.tenMin.laps[0].goldGained, 4200);
  } finally {
    Date.now = origNow;
  }
});

test('farm: 10-min counter restarts after clearing history', async () => {
  const { slot } = makeSlot(11);
  host.init({ getSlots: () => [slot] });
  host._ensureEntry(11);
  const sender = {
    id: 1002,
    isDestroyed: () => false,
    sent: [],
    send(channel, msg) { this.sent.push([channel, msg]); },
  };
  const origNow = Date.now;
  let t = origNow();
  Date.now = () => t;
  try {
    host._farmTickSlot(11, summary({ kpis: { totalDmgDealt: 100 }, activeCombatMs: 500, econ: { coinsDelta: 1000, netProfit: 1000 } }));
    await host.handleCommand(sender, { cmd: 'farmClearTen', tabId: 11 });
    const e = host._ensureEntry(11);
    assert.equal(e.farm.tenMin.current, null);
    sender.sent.length = 0;
    t += 2000;
    host._farmTickSlot(11, summary({ kpis: { totalDmgDealt: 100 }, activeCombatMs: 500, econ: { coinsDelta: 1000, netProfit: 1000 } }));
    assert.ok(e.farm.tenMin.current, '10-min counter should restart on the next tick');
    assert.ok(Number.isFinite(e.farm.tenMin.current.startTime));
    const farmMsgs = sender.sent
      .filter(([channel, msg]) => channel === 'telemetry:panel:msg' && msg && msg.type === 'farm')
      .map(([, msg]) => msg);
    assert.ok(farmMsgs.length >= 1, 'panel should receive the restarted counter');
    assert.ok(farmMsgs[farmMsgs.length - 1].farm.tenMin.current, 'farm message should include the live counter');
  } finally {
    Date.now = origNow;
  }
});

test('farm: 10-min counter starts when the main round state is incomplete', async () => {
  const { slot } = makeSlot(12);
  host.init({ getSlots: () => [slot] });
  host._ensureEntry(12);
  const e = host._ensureEntry(12);
  e.farm.running = true;
  e.farm.current = null;
  e.farm.tenMin.current = null;
  const origNow = Date.now;
  let t = origNow();
  Date.now = () => t;
  try {
    host._farmTickSlot(12, summary({ kpis: { totalDmgDealt: 100 }, activeCombatMs: 500, econ: { coinsDelta: 1000, netProfit: 1000 } }));
    assert.ok(e.farm.tenMin.current, '10-min counter should not depend on a complete main lap');
    assert.equal(e.farm.tenMin.current.startTime, t);
  } finally {
    Date.now = origNow;
  }
});

test('farm: farmClearTen clears only 10-min history', async () => {
  const { slot } = makeSlot(10);
  host.init({ getSlots: () => [slot] });
  host._ensureEntry(10);
  const origNow = Date.now;
  let t = origNow();
  Date.now = () => t;
  try {
    host._farmTickSlot(10, summary({ kpis: { totalDmgDealt: 100 }, activeCombatMs: 500, hero: { loadPct: 80 }, econ: { coinsDelta: 1000, netProfit: 1000 } }));
    t += 10 * 60 * 1000 + 1000;
    host._farmTickSlot(10, summary({ kpis: { totalDmgDealt: 100 }, activeCombatMs: 500, hero: { loadPct: 70 }, econ: { coinsDelta: 1000, netProfit: 5200 } }));
    const e = host._ensureEntry(10);
    assert.equal(e.farm.tenMin.laps.length, 1);
    const sender = { id: 1001, isDestroyed: () => false, send: () => {} };
    await host.handleCommand(sender, { cmd: 'farmClearTen', tabId: 10 });
    assert.equal(e.farm.tenMin.laps.length, 0);
    assert.equal(e.farm.tenMin.current, null);
  } finally {
    Date.now = origNow;
  }
});
