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

test('boss-only mode warns while full capture stays off', async () => {
  const alerts = [];
  const sender = { id: 987700, isDestroyed: () => false, send: (_channel, msg) => alerts.push(msg) };
  const { sent, slot } = makeSlot(2);
  host.init({ getSlots: () => [slot], openPopout: () => {}, openLab: () => {}, exportBuild: () => {} });
  await host.handleCommand(sender, { cmd: 'init', preferTabId: 2 });
  host.setBossOnly(2, true, ['sb_boss']);
  await wait(50);
  assert.equal(host.slotCapture(2), false);
  assert.deepEqual(sent.at(-1), ['telemetry:bossOnly', true]);
  assert.equal(host.tabsSnapshot().find((t) => t.tabId === 2)?.bossOnly, true);
  const now = Date.now();
  const race = { ok: true, on: true, gapMinutes: [60, 120], roundMinutes: 30, weights: [0.6, 0.25, 0.15], bosses: [{ key: 'sb_boss', name: 'บอสทดสอบ', finalKey: 'sb_boss_final', finalName: 'บอสทดสอบร่างสุดท้าย', next: now + 60000, end: now + 60000, live: false, mapName: 'แมพทดสอบ' }] };
  host.handleBossOnlyBatch(2, [{ kind: 'bossRace', t: now, data: race }]);
  await wait(20);
  assert.equal(alerts.filter((m) => m.type === 'bossOnlyAlert').length, 0);
  const liveRace = { ...race, bosses: [{ ...race.bosses[0], live: true }] };
  host.handleBossOnlyBatch(2, [{ kind: 'bossRace', t: now + 1000, data: liveRace }]);
  const hits = alerts.filter((m) => m.type === 'bossOnlyAlert');
  assert.equal(hits.length, 1);
  assert.match(hits[0].title, /บอสเกิด/);
  host.handleBossOnlyBatch(2, [{ kind: 'bossRace', t: now + 2000, data: liveRace }]);
  assert.equal(alerts.filter((m) => m.type === 'bossOnlyAlert').length, 1);
  host.setBossOnly(2, false, []);
  host.detachPanel(sender);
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

test('boss-only cold start: setBossOnly ตั้งชุดติดตามและโหลด engine ก่อนสร้าง entry ไม่ throw', async () => {
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'telemetry', 'host.js'), 'utf8');
  const fn = src.slice(src.indexOf('function setBossOnly('), src.indexOf('function syncBossOnly('));
  const slotsAt = fn.indexOf('bossOnlySlots.set(index, wanted)');
  const ensureAt = fn.indexOf('ensureEntry(index)');
  assert.ok(slotsAt > -1 && ensureAt > slotsAt, 'ต้องตั้ง bossOnlySlots ก่อน ensureEntry');
  assert.match(fn, /loadEngine\(\)\.then\(\(\) => \{/);
});

test('boss-only: เพิ่งเกิดใน 2 นาทีตอนเข้าโหมด เตือนทันที ไม่เงียบเพราะเห็นครั้งแรก', async () => {
  const alerts2 = [];
  const sender2 = { id: 987701, isDestroyed: () => false, send: (_c, m) => alerts2.push(m) };
  const { slot: slot2 } = makeSlot(3);
  host.init({ getSlots: () => [slot2], openPopout: () => {}, openLab: () => {}, exportBuild: () => {} });
  await host.handleCommand(sender2, { cmd: 'init', preferTabId: 3 });
  await host.handleCommand(sender2, { cmd: 'setCapture', enabled: false, tabId: 3 });
  host.setBossOnly(3, true, ['sb_boss']);
  await wait(50);
  const now2 = Date.now();
  const race2 = { ok: true, on: true, gapMinutes: [60, 120], roundMinutes: 30, weights: [0.6, 0.25, 0.15], bosses: [{ key: 'sb_boss', name: 'บอสทดสอบ', finalKey: 'sb_boss_final', finalName: 'บอสทดสอบร่างสุดท้าย', next: now2 - 30000, end: now2 + 60000, live: true, mapName: 'แมพทดสอบ' }] };
  host.handleBossOnlyBatch(3, [{ kind: 'bossRace', t: now2, data: race2 }]);
  assert.equal(alerts2.filter((m) => m.type === 'bossOnlyAlert').length, 1);
  host.setBossOnly(3, false, []);
  host.detachPanel(sender2);
});

test('hook: เข้าโหมดบอสอย่างเดียวล้างลายเซ็นตารางบอส ให้ fetch แรกส่งเข้า host เสมอ', () => {
  const hook = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'telemetry', 'main-hook.js'), 'utf8');
  const fn = hook.slice(hook.indexOf('function setBossOnlyEnabled'), hook.indexOf('// Control messages'));
  assert.match(fn, /lastBossRaceSig = '';/);
  assert.ok(fn.indexOf("lastBossRaceSig = ''") < fn.indexOf('startBossRaceFetch()'));
});

test('bossonly trace: เส้นทางปิดเทเลเมทรีเขียน bossonly: ลง log callback ทุกขั้น', async () => {
  const traceLines = [];
  const sender3 = { id: 987702, isDestroyed: () => false, send: () => {} };
  const { slot: slot3 } = makeSlot(4);
  host.init({ getSlots: () => [slot3], log: (_file, message) => traceLines.push(message) });
  await host.handleCommand(sender3, { cmd: 'init', preferTabId: 4 });
  await host.handleCommand(sender3, { cmd: 'setCapture', enabled: false, tabId: 4 });
  host.setBossOnly(4, true, ['sb_boss']);
  await wait(80);
  const now3 = Date.now();
  host.handleBossOnlyBatch(4, [
    { kind: 'bossTrace', t: now3, text: 'hook bossRace send bosses=1' },
    { kind: 'bossRace', t: now3, data: { ok: true, on: true, gapMinutes: [60, 120], roundMinutes: 30, weights: [0.6, 0.25, 0.15], bosses: [{ key: 'sb_boss', name: 'บอสทดสอบ', finalKey: 'sb_boss_final', finalName: 'บอสทดสอบร่างสุดท้าย', next: now3 - 30000, end: now3 + 60000, live: true, mapName: 'แมพทดสอบ' }] } },
  ]);
  const joined = traceLines.join(String.fromCharCode(10));
  assert.match(joined, /bossonly: slot5 setBossOnly enabled=true names=sb_boss/);
  assert.match(joined, /bossonly: slot5 syncBossOnly want=true sent/);
  assert.match(joined, /bossonly: slot5 hook bossRace send bosses=1/);
  assert.match(joined, /bossonly: slot5 boss sb_boss .*spawned=true/);
  assert.match(joined, /bossonly: slot5 boss edge newly=sb_boss/);
  assert.match(joined, /bossonly: slot5 alert key=sb_boss/);
  host.setBossOnly(4, false, []);
  host.detachPanel(sender3);
});

test('bossonly: host ฟื้นโหมดเองเมื่อ batch บอสมาถึงแต่ bossOnlyActive ยัง false', async () => {
  const alerts = [];
  const sender = { id: 987710, isDestroyed: () => false, send: (_ch, msg) => alerts.push(msg) };
  const { slot } = makeSlot(5);
  host.init({ getSlots: () => [slot], openPopout: () => {}, openLab: () => {}, exportBuild: () => {} });
  await host.handleCommand(sender, { cmd: 'init', preferTabId: 5 });
  host.setBossOnly(5, true, ['sb_boss']);
  await wait(50);
  assert.equal(host.tabsSnapshot().find((t) => t.tabId === 5)?.bossOnly, true);
  // จำลองคำสั่งรอบแรกหลุด: ปิดสถานะโหมดบอสอย่างเดียวกลับ โดยชุดติดตามยังอยู่
  const entry5 = host._ensureEntry(5);
  entry5.bossOnlyActive = false;
  delete entry5.bossOnlyPrev;
  delete entry5.bossOnlyRace;
  delete entry5.bossOnlyToast;
  const now = Date.now();
  const race = { ok: true, on: true, gapMinutes: [60, 120], roundMinutes: 30, weights: [0.6, 0.25, 0.15], bosses: [{ key: 'sb_boss', name: 'บอสทดสอบ', finalKey: 'sb_boss_final', finalName: 'บอสทดสอบร่างสุดท้าย', next: now + 60000, end: now + 60000, live: false, mapName: 'แมพทดสอบ' }] };
  host.handleBossOnlyBatch(5, [{ kind: 'bossRace', t: now, data: race }]);
  assert.equal(host.tabsSnapshot().find((t) => t.tabId === 5)?.bossOnly, true, 'ต้องฟื้นโหมดบอสอย่างเดียวเอง ไม่ทิ้ง batch');
  host.handleBossOnlyBatch(5, [{ kind: 'bossRace', t: now + 1000, data: { ...race, bosses: [{ ...race.bosses[0], live: true }] } }]);
  assert.equal(alerts.filter((m) => m.type === 'bossOnlyAlert').length, 1);
  host.setBossOnly(5, false, []);
  host.detachPanel(sender);
});

test('bossonly: ingest รับ batch บอสแม้ entry ยังไม่เกิด (ไม่ทิ้งข้อมูล)', async () => {
  const alerts = [];
  const sender = { id: 987711, isDestroyed: () => false, send: (_ch, msg) => alerts.push(msg) };
  const { slot } = makeSlot(6);
  host.init({ getSlots: () => [slot], openPopout: () => {}, openLab: () => {}, exportBuild: () => {}, log: () => {} });
  await host.handleCommand(sender, { cmd: 'init', preferTabId: 6 });
  host.setBossOnly(6, true, ['sb_boss']);
  await wait(50);
  const now = Date.now();
  const makeRace = (live) => ({ ok: true, on: true, gapMinutes: [60, 120], roundMinutes: 30, weights: [0.6, 0.25, 0.15], bosses: [{ key: 'sb_boss', name: 'บอสทดสอบ', finalKey: 'sb_boss_final', finalName: 'บอสทดสอบร่างสุดท้าย', next: now - 30000, end: now + 60000, live, mapName: 'แมพทดสอบ' }] });
  host.ingest(6, [{ kind: 'bossRace', t: now, data: makeRace(false) }]);
  await wait(50);
  host.ingest(6, [{ kind: 'bossRace', t: now + 1000, data: makeRace(true) }]);
  await wait(50);
  const hits = alerts.filter((m) => m.type === 'bossOnlyAlert');
  assert.equal(hits.length, 1, 'batch แรกที่ entry ยังไม่เกิดต้องถูกเก็บไว้ตรวจขอบ ไม่ทิ้ง');
  host.setBossOnly(6, false, []);
  host.detachPanel(sender);
});

test('bossonly: syncBossOnly ส่งคำสั่งซ้ำทุกครั้ง ไม่กดไว้ว่าเคยส่งแล้ว', async () => {
  const { sent, slot } = makeSlot(7);
  host.init({ getSlots: () => [slot], log: () => {} });
  host.setBossOnly(7, true, ['sb_boss']);
  await wait(50);
  const before = sent.filter(([ch]) => ch === 'telemetry:bossOnly').length;
  assert.ok(before >= 1);
  host.syncBossOnly(7);
  host.syncBossOnly(7);
  const after = sent.filter(([ch]) => ch === 'telemetry:bossOnly').length;
  assert.equal(after, before + 2, 'syncBossOnly ต้องส่งคำสั่งทุกครั้งที่เรียก');
  assert.equal(host.tabsSnapshot().find((t) => t.tabId === 7)?.bossOnly, true);
  host.setBossOnly(7, false, []);
});

test('bossonly ทำงานหลายจอ: setBossOnly จอเดียวเปิดให้ทุกจอที่มีชุดติดตาม', async () => {
  const alertsA = [];
  const alertsB = [];
  const senderA = { id: 987720, isDestroyed: () => false, send: (_ch, msg) => alertsA.push(msg) };
  const senderB = { id: 987721, isDestroyed: () => false, send: (_ch, msg) => alertsB.push(msg) };
  const { sent: sent8, slot: slot8 } = makeSlot(8);
  const { sent: sent9, slot: slot9 } = makeSlot(9);
  host.init({ getSlots: () => [slot8, slot9], openPopout: () => {}, openLab: () => {}, exportBuild: () => {}, log: () => {} });
  await host.handleCommand(senderA, { cmd: 'init', preferTabId: 8 });
  await host.handleCommand(senderB, { cmd: 'init', preferTabId: 9 });
  // ตั้งชุดติดตามให้จอ 9 ก่อน (เหมือนแผงส่งรายจอ) แล้วสั่งแค่จอ 8: host ต้องเปิดจอ 9 ให้ด้วย
  host.setBossOnly(9, true, ['sb_boss']);
  await wait(60);
  host.setBossOnly(8, true, ['sb_boss']);
  await wait(60);
  const tabs = host.tabsSnapshot();
  assert.equal(tabs.find((t) => t.tabId === 8)?.bossOnly, true);
  assert.equal(tabs.find((t) => t.tabId === 9)?.bossOnly, true, 'จอ 9 ต้องเปิดโหมดบอสอย่างเดียวด้วย แม้คำสั่งมาสั่งแค่จอ 8');
  assert.ok(sent9.some(([ch, v]) => ch === 'telemetry:bossOnly' && v === true));
  // บอสเกิดที่จอ 9: ต้องเตือนผ่านทุกแผงโดยระบุจอ 9
  const now = Date.now();
  const raceFor = (live) => ({ ok: true, on: true, gapMinutes: [60, 120], roundMinutes: 30, weights: [0.6, 0.25, 0.15], bosses: [{ key: 'sb_boss', name: 'บอสทดสอบ', finalKey: 'sb_boss_final', finalName: 'บอสทดสอบร่างสุดท้าย', next: now - 30000, end: now + 60000, live, mapName: 'แมพทดสอบ' }] });
  host.handleBossOnlyBatch(9, [{ kind: 'bossRace', t: now, data: raceFor(false) }]);
  host.handleBossOnlyBatch(9, [{ kind: 'bossRace', t: now + 1000, data: raceFor(true) }]);
  const hits9 = alertsA.concat(alertsB).filter((m) => m.type === 'bossOnlyAlert' && m.tabId === 9);
  assert.equal(hits9.length, 2, 'ต้องส่งเตือนให้ทุกแผง (2 แผง) โดยระบุ tabId=9');
  // ปิดชุดติดตามจอ 9 อย่างเดียว: จอ 8 ยังเปิดอยู่
  host.setBossOnly(9, false, []);
  await wait(30);
  assert.equal(host.tabsSnapshot().find((t) => t.tabId === 9)?.bossOnly, false);
  assert.equal(host.tabsSnapshot().find((t) => t.tabId === 8)?.bossOnly, true, 'ปิดจอ 9 ต้องไม่ปิดจอ 8');
  host.setBossOnly(8, false, []);
  host.detachPanel(senderA);
  host.detachPanel(senderB);
});

test('bossonly: syncAllBossOnly ส่งตรง ๆ ทุกครั้ง ไม่มีเครื่องหมายกันส่งซ้ำ (เกมโหลดใหม่ไม่ข้าม)', async () => {
  const { sent, slot } = makeSlot(10);
  host.init({ getSlots: () => [slot], log: () => {} });
  host.setBossOnly(10, true, ['sb_boss']);
  await wait(60);
  assert.equal(host.tabsSnapshot().find((x) => x.tabId === 10)?.bossOnly, true);
  const sendsBefore = sent.filter(([ch]) => ch === 'telemetry:bossOnly').length;
  assert.ok(sendsBefore >= 1);
  // ไม่มีเครื่องหมายกันส่งซ้ำแล้ว: syncAllBossOnly ต้องส่งตรง ๆ ทุกครั้ง แม้บอกรอบเดิม
  host.syncAllBossOnly('test-again');
  await wait(60);
  const sendsMid = sent.filter(([ch]) => ch === 'telemetry:bossOnly').length;
  assert.ok(sendsMid > sendsBefore, 'syncAllBossOnly ต้องส่งคำสั่งตรง ๆ ทุกครั้งที่เรียก');
  host.resetSlot(10);
  await wait(80);
  const sendsAfter = sent.filter(([ch]) => ch === 'telemetry:bossOnly').length;
  assert.ok(sendsAfter > sendsMid, 'หลังเกมโหลดใหม่ต้องส่งคำสั่งบอสอย่างเดียวซ้ำ');
  host.setBossOnly(10, false, []);
});

test('bossonly: ตัวจับเวลา host ส่งคำสั่งบอสอย่างเดียวซ้ำเอง และหยุดเมื่อไม่มีชุดติดตาม', async () => {
  const { sent, slot } = makeSlot(11);
  host.init({ getSlots: () => [slot], log: () => {} });
  host.setBossOnly(11, true, ['sb_boss']);
  await wait(60);
  const before = sent.filter(([ch]) => ch === 'telemetry:bossOnly').length;
  assert.ok(before >= 1);
  await wait(700); // ตัวจับเวลาต้องส่งซ้ำเอง (จังหวะ 500ms) โดยไม่มีใครเรียก sync ซ้ำ
  const afterTimer = sent.filter(([ch]) => ch === 'telemetry:bossOnly').length;
  assert.ok(afterTimer > before, 'ตัวจับเวลา host ต้องส่งคำสั่งบอสอย่างเดียวซ้ำเอง');
  host.setBossOnly(11, false, []);
  await wait(60);
  const stoppedAt = sent.filter(([ch]) => ch === 'telemetry:bossOnly').length;
  await wait(1700); // เกินจังหวะถัดไปเดิม (1500ms): ต้องเงียบแล้วเพราะไม่มีชุดติดตาม
  const afterStop = sent.filter(([ch]) => ch === 'telemetry:bossOnly').length;
  assert.equal(afterStop, stoppedAt, 'ไม่มีชุดติดตามแล้วตัวจับเวลาต้องหยุดส่ง');
});

test('bossonly: ลบชุดครบทุกจอ ปิดโหมด โหลดใหม่ ไม่มีคำสั่งค้าง (รวมตอนเปิดเก็บเต็มอยู่)', async () => {
  const a = makeSlot(12);
  const b = makeSlot(13);
  host.init({ getSlots: () => [a.slot, b.slot], log: () => {} });
  host.setBossOnly(12, true, ['sb_boss']);
  host.setBossOnly(13, true, ['sb_boss']);
  await wait(150);
  assert.ok(a.sent.some(([ch, v]) => ch === 'telemetry:bossOnly' && v === true));
  assert.ok(b.sent.some(([ch, v]) => ch === 'telemetry:bossOnly' && v === true));
  // ลบชุดทุกจอ (ปิดโหมด) แล้วจำลองเกมโหลดใหม่ทุกจอ: ตัวจับเวลาต้องเงียบสนิท
  host.setBossOnly(12, false, []);
  host.setBossOnly(13, false, []);
  await wait(120);
  const aAt = a.sent.filter(([ch]) => ch === 'telemetry:bossOnly').length;
  const bAt = b.sent.filter(([ch]) => ch === 'telemetry:bossOnly').length;
  host.resetSlot(12);
  host.resetSlot(13);
  await wait(1700); // เกินจังหวะถี่ 500/1500ms เดิม
  assert.equal(a.sent.filter(([ch]) => ch === 'telemetry:bossOnly').length, aAt, 'จอที่ลบชุดแล้วโหลดใหม่ต้องไม่ส่งซ้ำ');
  assert.equal(b.sent.filter(([ch]) => ch === 'telemetry:bossOnly').length, bAt, 'จอที่ลบชุดแล้วโหลดใหม่ต้องไม่ส่งซ้ำ');

  // เคส capture เปิดเต็มอยู่: setBossOnly(false) คืนก่อน syncAll เดิมปล่อยตัวจับเวลาค้างส่ง want=false ให้ทุกจอที่ยังเปิดค้าง
  const c = makeSlot(14);
  host.init({ getSlots: () => [c.slot], log: () => {} });
  host.setBossOnly(14, true, ['sb_boss']);
  await wait(120);
  host.setCapture(14, true);
  await wait(200);
  assert.equal(host.slotCapture(14), true);
  host.setBossOnly(14, false, []);
  await wait(120);
  const cAt = c.sent.filter(([ch]) => ch === 'telemetry:bossOnly').length;
  host.resetSlot(14);
  await wait(1700);
  assert.equal(c.sent.filter(([ch]) => ch === 'telemetry:bossOnly').length, cAt, 'ลบชุดตอน capture เปิดอยู่แล้วโหลดใหม่ต้องไม่ส่งซ้ำค้าง');
});

test('telemetry panel: grouped navigation, build lab, compact empty states and readable text', () => {
  const read = (name) => fs.readFileSync(path.join(__dirname, '..', 'telemetry', name), 'utf8').replace(/\r\n/g, '\n');
  const html = read('panel.html');
  const js = read('panel.js');
  const css = read('panel.css');
  // overview hides zero-only cards and empty charts; compact hint explains what to do next
  assert.match(html, /id="overviewHint" class="empty-card compact hidden"/);
  assert.match(html, /id="overviewSparkCard"/);
  assert.doesNotMatch(html, /id="overviewCompCard"/);
  assert.match(html, /id="navPagesPlan"[^>]*data-nav-pages="plan"/);
  assert.match(html, /id="tab-lab"[^>]*role="tabpanel"/);
  assert.doesNotMatch(html, /id="overviewTopSkillsCard"/);
  assert.match(js, /function renderOverview\(\)/);
  assert.match(js, /const activity = hasCombatData\(s\)/);
  assert.match(js, /\$\('overviewHint'\)\?\.classList\.toggle\('hidden', activity\)/);
  // combat and party show one compact empty state instead of empty tables/filters
  assert.match(html, /id="combatEmpty" class="empty-card compact hidden"/);
  assert.match(html, /id="partyEmpty" class="empty-card compact hidden"/);
  assert.match(js, /function hasCombatData\(s\)/);
  assert.match(js, /function hasPartyData\(s\)/);
  assert.match(js, /const emptyCombat = !hasCombatData\(s\)/);
  assert.match(js, /const emptyParty = !hasPartyData\(s\)/);
  // action is labelled as stop collecting, not close window; RTT moves into row 1
  assert.match(js, /btn\.innerHTML = stopIcon \+ 'หยุดเก็บ'/);
  assert.match(js, /btn\.className = 'btn active-pause'/);
  const rttAt = html.indexOf('id="rttBadge"');
  const metaAt = html.indexOf('id="heroMetaBar"');
  assert.ok(rttAt > 0 && metaAt > rttAt, 'RTT badge sits in row 1 before the standby meta bar');
  assert.match(js, /\$\('heroMetaBar'\)\?\.classList\.toggle\('hidden', hasData\)/);
  // readable base sizes and compact empty-state layout
  assert.match(css, /html, body \{ font-size: 13px; line-height: 1\.45; \}/);
  assert.match(css, /\.nav-tab \{ min-height: 30px; padding: 5px 9px; font-size: 11\.5px; \}/);
  assert.match(css, /\.empty-card\.compact \{ display: flex;/);
});
