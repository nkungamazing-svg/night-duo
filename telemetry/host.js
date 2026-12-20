'use strict';

/* NightCamp Dual: โฮสต์ของ Night Camp Telemetry
 * รัน TelemetryEngine (engine.js ตัวเดิมของส่วนขยาย) ต่อจอเกมใน main process
 * รับ batch จาก game-preload.js และเสิร์ฟสรุปให้แผงเทเลเมทรีที่โหลด panel.html
 * ทำงานเฉพาะเมื่อผู้ใช้กด "เปิด" ในแผง — ค่าเริ่มต้นคือสแตนด์บาย */

const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { app } = require('electron');
const { xpPctFor } = require('../lib/presence');
const { writeJsonAtomic } = require('../lib/atomic');

const HOOK_FILE = path.join(__dirname, 'main-hook.js');
const LAB_HOOK_FILE = path.join(__dirname, 'lab-hook.js');
const FARM_STATE_PATH = path.join(app.getPath('userData'), 'farm-state.json');
const MAX_SAVED_RUNS = 20;
const MAX_SAVED_RUN_BYTES = 5 * 1024 * 1024;
const MAX_FARM_TEN_MIN_LAPS = 200;

let hookSource = null;
let labHookSource = null;
let EngineClass = null;
let engineLoading = null;
let runtime = { getSlots: () => [] };
let logEvent = () => {};
let openPopout = null;
let onBossOnlyAlert = null;
let openLab = null;
let exportBuild = null;
let grabBuild = null;

const entries = new Map(); // slot index -> { engine, enabled, autoStopped, connected, lastSeen }
const autoWanted = new Set(); // จอที่ควรเปิดเก็บอัตโนมัติ (Rich Presence)
const panels = new Map(); // webContents.id -> { sender, selectedTabId, activeTab, visible }
const bossOnlySlots = new Map(); // index -> ชื่อบอสที่เลือกติดตาม (เล็กลง ใช้เขียนข้อความเตือนเมื่อบอสเกิดตอนปิดเทเลเมทรี)
// ขั้น 2: ตัวจับเวลาเดียวฝั่ง host ส่งคำสั่ง telemetry:bossOnly ซ้ำเป็นระยะแทนแผง (15 วิ) และแทนลูปหลายจังหวะใน resetSlot
let bossOnlyTimer = 0;
let bossOnlyTimerDelayIdx = 0;
const BOSS_ONLY_RESEND_DELAYS_MS = [500, 1500, 4000, 15000];
let ticker = 0;
let idleStopTimer = 0;
let savedRunsCache = null;
let farmFileCache = null;
let nightActive = false;
const IDLE_STOP_MS = 5 * 60 * 1000;

function loadEngine() {
  if (!engineLoading) {
    engineLoading = Promise.all([
      import(pathToFileURL(path.join(__dirname, 'lib', 'engine.js')).href),
      import(pathToFileURL(path.join(__dirname, 'lib', 'boss-art.js')).href).catch(() => null),
      import(pathToFileURL(path.join(__dirname, 'lib', 'boss-watch.js')).href).catch(() => null)
    ])
      .then(([mod, bossArt, bossWatch]) => {
        EngineClass = mod.TelemetryEngine;
        if (bossArt && typeof bossArt.bossArtOf === 'function') globalThis.__ncBossArtOf = bossArt.bossArtOf;
        if (bossWatch && typeof bossWatch.bossIsSpawned === 'function') globalThis.__ncBossIsSpawned = bossWatch.bossIsSpawned;
        if (bossWatch && typeof bossWatch.bossEdgeNewlySpawned === 'function') globalThis.__ncBossEdgeNewlySpawned = bossWatch.bossEdgeNewlySpawned;
        if (bossWatch && typeof bossWatch.bossToastDestMap === 'function') globalThis.__ncBossToastDestMap = bossWatch.bossToastDestMap;
        if (bossWatch && typeof bossWatch.bossToastIsDead === 'function') globalThis.__ncBossToastIsDead = bossWatch.bossToastIsDead;
        if (bossWatch && typeof bossWatch.bossToastDeathSegment === 'function') globalThis.__ncBossToastDeathSegment = bossWatch.bossToastDeathSegment;
        return EngineClass;
      });
  }
  return engineLoading;
}

function hookSourceText() {
  if (hookSource === null) hookSource = fs.readFileSync(HOOK_FILE, 'utf8');
  return hookSource;
}

function labHookSourceText() {
  if (labHookSource === null) labHookSource = fs.readFileSync(LAB_HOOK_FILE, 'utf8');
  return labHookSource;
}

function init(options = {}) {
  if (typeof options.getSlots === 'function') runtime = { getSlots: options.getSlots };
  if (typeof options.log === 'function') logEvent = options.log;
  if (typeof options.openPopout === 'function') openPopout = options.openPopout;
  if (typeof options.openLab === 'function') openLab = options.openLab;
  if (typeof options.exportBuild === 'function') exportBuild = options.exportBuild;
  if (typeof options.grabBuild === 'function') grabBuild = options.grabBuild;
  if (typeof options.onBossOnlyAlert === 'function') onBossOnlyAlert = options.onBossOnlyAlert;
  ensureFarmTicker();
}

function slots() {
  const list = runtime.getSlots() || [];
  return Array.from(list).filter(Boolean);
}

function slotForSender(sender) {
  if (!sender) return null;
  const id = typeof sender.id === 'number' ? sender.id : null;
  return slots().find((slot) => slot.wc
    && (slot.wc === sender || (id !== null && slot.wc.id === id))) || null;
}

function runsPath() {
  return path.join(app.getPath('userData'), 'telemetry-runs.json');
}

function isRecord(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

// ไฟล์ saved runs อาจมาจากเวอร์ชันเก่าหรือถูกแก้ด้วยมือ: เก็บเฉพาะรูปร่างที่ panel ใช้ได้
function normalizeSavedRun(raw) {
  if (!isRecord(raw) || typeof raw.id !== 'string' || !raw.id.trim()) return null;
  const createdAt = Number(raw.createdAt);
  const elapsedMs = Number(raw.elapsedMs);
  const activeCombatMs = Number(raw.activeCombatMs);
  const loadPct = Number(raw.loadPct);
  const hero = isRecord(raw.hero) ? raw.hero : {};
  return {
    id: raw.id.slice(0, 80),
    label: String(raw.label || '').slice(0, 160),
    createdAt: Number.isFinite(createdAt) ? createdAt : Date.now(),
    map: typeof raw.map === 'string' ? raw.map.slice(0, 120) : '',
    elapsedMs: Number.isFinite(elapsedMs) && elapsedMs >= 0 ? elapsedMs : 0,
    activeCombatMs: Number.isFinite(activeCombatMs) && activeCombatMs >= 0 ? activeCombatMs : 0,
    loadPct: Number.isFinite(loadPct) && loadPct >= 0 ? loadPct : 0,
    drops: Array.isArray(raw.drops) ? raw.drops.filter(isRecord).slice(0, 60) : [],
    hero: {
      name: typeof hero.name === 'string' ? hero.name.slice(0, 80) : '',
      lv: Number.isFinite(Number(hero.lv)) ? Number(hero.lv) : 0,
      job: typeof hero.job === 'string' ? hero.job.slice(0, 80) : '',
      weapon: typeof hero.weapon === 'string' ? hero.weapon.slice(0, 120) : '',
      pas: Array.isArray(hero.pas)
        ? hero.pas.filter(isRecord).slice(0, 20).map((p) => ({
            name: typeof p.name === 'string' ? p.name.slice(0, 80) : '',
            lv: Number.isFinite(Number(p.lv)) ? Number(p.lv) : 0
          }))
        : []
    },
    kpis: isRecord(raw.kpis) ? raw.kpis : {},
    econ: isRecord(raw.econ) ? raw.econ : {},
    skills: Array.isArray(raw.skills) ? raw.skills.filter(isRecord).slice(0, 2000) : [],
    runes: Array.isArray(raw.runes) ? raw.runes.filter(isRecord).slice(0, 2000) : [],
  };
}

function normalizeSavedRuns(list) {
  if (!Array.isArray(list)) return [];
  return list.map(normalizeSavedRun).filter(Boolean).slice(0, MAX_SAVED_RUNS);
}

function loadSavedRuns() {
  if (Array.isArray(savedRunsCache)) return savedRunsCache;
  savedRunsCache = [];
  try {
    if (fs.statSync(runsPath()).size > MAX_SAVED_RUN_BYTES) return savedRunsCache;
    const raw = JSON.parse(fs.readFileSync(runsPath(), 'utf8'));
    savedRunsCache = normalizeSavedRuns(raw);
  } catch {
    /* ยังไม่เคยบันทึก หรือไฟล์เสีย: เริ่มจากรายการว่าง */
  }
  return savedRunsCache;
}

function persistSavedRuns(list) {
  const clean = normalizeSavedRuns(list);
  savedRunsCache = clean;
  try {
    writeJsonAtomic(runsPath(), clean);
  } catch {
    /* เขียนไม่ได้: เก็บในหน่วยความจำ */
  }
}

function ensureEntry(index) {
  let entry = entries.get(index);
  if (!entry) {
    entry = {
      index,
      engine: new EngineClass({ tabId: index }),
      enabled: false,
      pinned: false,
      autoStopped: false,
      snapshot: null,
      connected: false,
      lastSeen: 0
    };
    entry.engine.setPaused(true);
    // ฟาร์ม: โหลดสถานะเดิมจากไฟล์ (ถ้ามี) เพื่อให้ทำงานต่อได้หลังปิดแผง/โหมดหลับ
    const _farmFile = loadFarmFile();
    const _savedFarm = _farmFile && (_farmFile[String(index)] || _farmFile[index]);
    const savedTenMin = _savedFarm?.tenMin && typeof _savedFarm.tenMin === 'object' ? _savedFarm.tenMin : null;
    entry.farm = _savedFarm ? {
      running: !!_savedFarm.running,
      lapNumber: Number(_savedFarm.lapNumber) || 0,
      current: _savedFarm.current || null,
      laps: Array.isArray(_savedFarm.laps) ? _savedFarm.laps.slice(-10) : [],
      prev: _savedFarm.prev || null,
      prevDmg: Number(_savedFarm.prevDmg) || 0,
      prevCombat: Number(_savedFarm.prevCombat) || 0,
      pendingSell: _savedFarm.pendingSell || null,
      tenMin: savedTenMin ? {
        ...savedTenMin,
        laps: Array.isArray(savedTenMin.laps) ? savedTenMin.laps.slice(-MAX_FARM_TEN_MIN_LAPS) : [],
      } : { lapNumber: 0, current: null, laps: [] },
    } : { running: false, lapNumber: 0, current: null, laps: [], prev: null, prevDmg: 0, prevCombat: 0, pendingSell: null, tenMin: { lapNumber: 0, current: null, laps: [] } };
    entries.set(index, entry);
  }
  return entry;
}

function slotHero(index) {
  const entry = entries.get(index);
  if (!entry || !entry.engine || !entry.engine.hero) return null;
  const h = entry.engine.hero;
  return {
    name: h.name || '',
    lv: h.lv || 0,
    lvMax: h.lvMax || 0,
    xp: h.xp || 0,
    xpNext: h.xpNext || 0,
    jobName: h.jobName || '',
    jobLv: h.jobLv || 0,
    jobMax: h.jobMax || 0,
    jobXp: h.jobXp || 0,
    jobXpNext: h.jobXpNext || 0,
    job: h.job || '',
    weaponName: h.weaponName || '',
    hp: h.hp || 0,
    maxHp: h.maxHp || 0,
    sp: h.sp || 0,
    maxSp: h.maxSp || 0,
    dead: h.dead || 0,
  };
}

function tabsSnapshot() {
  return slots().map((slot) => {
    const entry = entries.get(slot.index);
    const engine = entry ? entry.engine : null;
    return {
      tabId: slot.index,
      title: slot.headerName || `จอ #${slot.index + 1}`,
      connected: Boolean(entry && entry.connected),
      enabled: Boolean(entry && entry.enabled),
      helperEnabled: Boolean(slot.helperEnabled),
      helperRunning: Boolean(slot.helperRunning),
      autoStopped: Boolean(entry && entry.autoStopped),
      pinned: Boolean(entry && entry.pinned),
      bossOnly: Boolean(entry && !entry.enabled && entry.bossOnlyActive),
      lastSeen: entry ? entry.lastSeen : 0,
      heroName: engine && engine.hero ? engine.hero.name || '' : '',
      lv: engine && engine.hero ? engine.hero.lv || 0 : 0,
      jobName: engine && engine.hero ? engine.hero.jobName || '' : '',
      jobLv: engine && engine.hero ? engine.hero.jobLv || 0 : 0,
      job: engine && engine.hero ? engine.hero.job || '' : '',
      mapName: engine && engine.meta ? (engine.meta.maps[engine.mapId] || {}).name || engine.mapId || '' : '',
      mapId: engine ? engine.mapId || '' : '',
      channelId: engine ? engine.channelId || '' : '',
      paused: engine ? Boolean(engine.paused) : true
    };
  });
}

function post(panel, msg) {
  if (!panel || !panel.sender || panel.sender.isDestroyed()) return;
  try { panel.sender.send('telemetry:panel:msg', msg); } catch { /* ignore */ }
}

function broadcastTabs() {
  if (!panels.size) return;
  const tabs = tabsSnapshot();
  for (const panel of panels.values()) post(panel, { type: 'tabs', tabs });
}

function broadcastSavedRuns(justSavedId) {
  const savedRuns = loadSavedRuns();
  for (const panel of panels.values()) post(panel, { type: 'savedRuns', savedRuns, justSavedId });
}

function resolveSelected(panel) {
  const tabs = tabsSnapshot();
  let id = panel.selectedTabId;
  if (id === null || id === undefined || !tabs.some((tab) => tab.tabId === id)) {
    const preferred = tabs.find((tab) => tab.enabled) || tabs.find((tab) => tab.connected) || tabs[0];
    id = preferred ? preferred.tabId : null;
    panel.selectedTabId = id;
  }
  return id;
}

function sendSummary(panel, force = false) {
  const tabs = tabsSnapshot();
  const id = resolveSelected(panel);
  if (id === null) {
    if (force) post(panel, { type: 'summary', summary: null, tabs });
    return null;
  }
  const entry = entries.get(id);
  if (!entry) {
    if (force) post(panel, { type: 'summary', summary: null, tabs });
    return null;
  }
  const now = Date.now();
  const recentlyActive = now - (entry.engine.lastActivityAt || 0) < 65000;
  if (!force && !entry.enabled && !entry.bossOnlyActive && !recentlyActive) return null;
  let summary = null;
  try {
    summary = entry.engine.getSummary(now, { includeLog: panel.activeTab === 'compare' || panel.activeTab === 'party', includeMapRecs: panel.activeTab === 'maplv' });
  } catch {
    summary = null;
  }
  if (!summary) return null;
  summary.enabled = Boolean(entry.enabled);
  summary.autoStopped = Boolean(entry.autoStopped);
  if (!entry.enabled && entry.bossOnlyActive) {
    const race = bossOnlyRaceSummary(entry);
    if (race) summary.bossRaceLite = race;
  }
  post(panel, { type: 'summary', summary, tabs });
  return entry;
}

function ensureTicker() {
  if (ticker || !panels.size) return;
  ticker = setInterval(() => {
    if (!panels.size) {
      clearInterval(ticker);
      ticker = 0;
      return;
    }
    for (const [id, panel] of panels) {
      if (!panel.sender || panel.sender.isDestroyed()) {
        panels.delete(id);
        continue;
      }
      if (!panel.visible) continue;
      sendSummary(panel, false);
      // heartbeat ให้ panel รู้ว่า IPC ยังมีชีวิต แม้ยังไม่มีข้อมูลให้ส่ง
      post(panel, { type: 'heartbeat', at: Date.now() });
    }
    if (!panels.size) scheduleIdleStop();
  }, 500);
  // ไม่ให้ timer กัน process ของ test/สคริปต์ไม่ให้จบ (Electron ยังทำงานปกติ)
  ticker.unref?.();
}

function hasActiveCapture() {
  for (const entry of entries.values()) if (entry.enabled) return true;
  return false;
}

function cancelIdleStop() {
  if (!idleStopTimer) return;
  clearTimeout(idleStopTimer);
  idleStopTimer = 0;
}

// ปิดแผงทิ้งไว้ 5 นาที = หยุดเก็บอัตโนมัติ (คืน CPU/RAM) เหมือนส่วนขยายต้นฉบับ
// แต่ถ้า RP หรือ Night Mode เปิดอยู่ จะไม่หยุด (snapshot เบา ทำงาน realtime)
function scheduleIdleStop() {
  // ผู้ใช้ต้องการไม่หยุดอัตโนมัติ: ไม่ตั้งเวลาหยุดเลย
  return;
  if (nightActive) return;
  if (autoWanted.size > 0) return;
  idleStopTimer = setTimeout(() => {
    idleStopTimer = 0;
    if (panels.size || !hasActiveCapture()) return;
    if (nightActive) return;
    if (autoWanted.size > 0) return;
    for (const [index, entry] of entries) {
      // ช่องที่เปิดอัตโนมัติเพื่อ Rich Presence ไม่ถูกหยุดเพราะไม่มีแผงเปิดอยู่
      if (entry.enabled && !entry.pinned) setCapture(index, false);
    }
    broadcastTabs();
  }, IDLE_STOP_MS);
  idleStopTimer.unref?.();
}

function attachPanel(sender) {
  if (!panels.has(sender.id)) {
    panels.set(sender.id, { sender, selectedTabId: null, activeTab: 'overview', visible: true });
  }
  cancelIdleStop();
  ensureTicker();
  return panels.get(sender.id);
}

function detachPanel(sender) {
  panels.delete(sender.id);
  if (!panels.size && ticker) {
    clearInterval(ticker);
    ticker = 0;
  }
  scheduleIdleStop();
}


// บันทึกเส้นทางเตือนตอนเทเลเมทรีปิด: ทุกบรรทัดเริ่ม bossonly: ลง metrics.log ให้ไล่ดูว่าขาดขั้นไหน
// เขียนเฉพาะตอนมีชุดติดตามบอส (bossOnlySlots) หรือส่งคำสั่งตั้งชุด ไม่งั้นไม่รก log ปกติ
function bossTrace(message) {
  try { logEvent('metrics.log', `bossonly: ${message}`); } catch { /* ignore */ }
}
function bossTraceKeys(set) {
  return [...(set || [])].slice(0, 8).join(',');
}

function setCapture(index, enabled) {
  ensureFarmTicker();
  const next = Boolean(enabled);
  loadEngine().then(() => {
    const entry = ensureEntry(index);
    const changed = entry.enabled !== next;
    if (!next) { entry.pinned = false; autoWanted.delete(index); }
    entry.enabled = next;
    entry.autoStopped = false;
    entry.engine.setPaused(!next);
    entry.engine._dirty = true;
    const slot = slots().find((item) => item.index === index);
    if (slot && slot.wc && !slot.wc.isDestroyed()) {
      try { slot.wc.send('telemetry:capture', next); } catch { /* ignore */ }
    }
    if (!next) syncAllBossOnly('capture-off');
    if (changed) logEvent('metrics.log', `telemetry slot${index + 1} capture=${next ? 'on' : 'off'}${entry.pinned ? ' auto' : ''}`);
    if (!next) bossTrace(`slot${index + 1} capture=off bossOnlyActive=${entry.bossOnlyActive === true} watch=${bossTraceKeys(bossOnlySlots.get(index))}`);
  }).catch(() => {});
}

// โหมดบอสอย่างเดียว: เปิดเฉพาะตารางบอส + ข้อความประกาศในจอเกม (hook) โดย entry.enabled ยังเป็น false
// host รับเฉพาะ bossRace/toast แล้วทำ engine เบาให้แผงตรวจขอบการเกิดเอง (ไม่ ingest snapshot/event/meta)
function setBossOnly(index, enabled, names) {
  if (!Number.isFinite(index)) return;
  const wanted = new Set(Array.isArray(names) ? names.filter((n) => typeof n === 'string' && n.trim()).map((n) => n.trim()).slice(0, 200) : []);
  bossTrace(`slot${index + 1} setBossOnly enabled=${Boolean(enabled)} names=${bossTraceKeys(wanted)}`);
  if (enabled && wanted.size) bossOnlySlots.set(index, wanted);
  else if (!enabled) bossOnlySlots.delete(index);
  else { bossTrace(`slot${index + 1} setBossOnly STOP enabled without names`); return; }
  // engine ยังไม่โหลด (เปิดมาปิดเทเลเมทรี/ไม่เคยเปิดเก็บเต็ม): ensureEntry จะพังเพราะ EngineClass ยังว่าง
  // โหลดให้เสร็จก่อนสร้าง entry + ส่งคำสั่งลงจอ ไม่งั้นชุดติดตามจะไม่ถูกตั้งเลยและไม่มีเตือนตลอด
  loadEngine().then(() => {
    const entry = entries.get(index) || ensureEntry(index);
    if (entry.enabled) { bossTrace(`slot${index + 1} setBossOnly STOP capture on (full path handles alert)`); stopBossOnlyTimerIfIdle(); return; }
    // syncAllBossOnly ซิงก์ทุกจอรวมจอนี้ให้แล้ว (ชุดติดตามใช้ทุกจอ ไม่ใช่แค่จอนี้)
    syncAllBossOnly('setBossOnly');
    bossTrace(`slot${index + 1} setBossOnly done bossOnlyActive=${entry.bossOnlyActive === true}`);
  }).catch((e) => { bossTrace(`slot${index + 1} setBossOnly STOP loadEngine failed: ${(e && e.message) || e}`); });
}

function syncBossOnly(index) {
  const entry = entries.get(index);
  if (!entry) { bossTrace(`slot${index + 1} syncBossOnly STOP no entry`); return; }
  const want = !entry.enabled && bossOnlySlots.has(index) && bossOnlySlots.get(index).size > 0;
  const slot = slots().find((item) => item.index === index);
  let sendResult = 'no-slot';
  // ส่งคำสั่งทุกครั้งที่ถูกเรียก (ตัวจับเวลา host ส่งซ้ำเป็นระยะ + เหตุการณ์สำคัญส่งทันที):
  // คำสั่งรอบแรกอาจไปไม่ถึงตัวดักในเกม (hook ยังไม่พร้อม/เพิ่งโหลดใหม่) จึงห้ามกดไว้ว่า "ส่งแล้ว"
  if (slot && slot.wc && !slot.wc.isDestroyed()) {
    try { slot.wc.send('telemetry:bossOnly', want); sendResult = 'sent'; } catch (e) { sendResult = `send-failed:${(e && e.message) || e}`; }
  } else if (slot) sendResult = 'wc-destroyed';
  const wasActive = entry.bossOnlyActive === true;
  bossTrace(`slot${index + 1} syncBossOnly want=${want} ${sendResult} resend=${wasActive} watch=${bossTraceKeys(bossOnlySlots.get(index))}`);
  entry.bossOnlyActive = want;
  // ปิดโหมด หรือเริ่มรอบใหม่: ล้างขอบ/ตาราง/ข้อความเก่า ไม่งั้นค่าค้างจากรอบก่อนกดการเตือนครั้งแรก
  if (!want || !wasActive) {
    delete entry.bossOnlyPrev;
    delete entry.bossOnlyRace;
    delete entry.bossOnlyToast;
  }
}


// มีงานบอสอย่างเดียวให้ดูแลไหม: มีชุดติดตามอยู่ หรือมีจอที่ยังเปิดโหมดนี้ค้าง (ต้องส่งปิดให้)
function bossOnlyWorkExists() {
  for (const wanted of bossOnlySlots.values()) if (wanted && wanted.size > 0) return true;
  for (const entry of entries.values()) if (entry && entry.bossOnlyActive) return true;
  return false;
}

// ตัวจับเวลายิงหนึ่งรอบ: ส่งคำสั่งซ้ำให้ทุกจอ แล้วตั้งรอบถัดไป (ใช้ร่วม wake/schedule)
function fireBossOnlyTimer() {
  bossOnlyTimer = 0;
  syncAllBossOnly('timer');
  scheduleNextBossOnlyResend();
}

// ตั้งเวลารอบถัดไปของตัวจับเวลาส่งซ้ำ (ถี่ช่วงต้นสำหรับ cold start แล้วถ่างเป็น 15 วิคงที่)
function scheduleNextBossOnlyResend() {
  if (bossOnlyTimer) return;
  if (!bossOnlyWorkExists()) { bossOnlyTimerDelayIdx = 0; return; }
  const ms = BOSS_ONLY_RESEND_DELAYS_MS[Math.min(bossOnlyTimerDelayIdx, BOSS_ONLY_RESEND_DELAYS_MS.length - 1)];
  bossOnlyTimerDelayIdx += 1;
  bossOnlyTimer = setTimeout(() => {
    bossOnlyTimer = 0;
    fireBossOnlyTimer();
  }, ms);
  bossOnlyTimer.unref?.();
}

// ปลุกตัวจับเวลาทันทีพร้อมรีเซ็ตจังหวะถี่: ใช้ตอน init/ตั้งชุด/ปิดเก็บเต็ม/เกมโหลดใหม่ (cold start)
function wakeBossOnlyTimer() {
  if (bossOnlyTimer) { clearTimeout(bossOnlyTimer); bossOnlyTimer = 0; }
  bossOnlyTimerDelayIdx = 0;
  if (!bossOnlyWorkExists()) return;
  bossOnlyTimer = setTimeout(() => {
    bossOnlyTimer = 0;
    fireBossOnlyTimer();
  }, 0);
  bossOnlyTimer.unref?.();
}

// ไม่มีชุดติดตามและไม่มีจอเปิดค้างแล้ว ให้ยกเลิกตัวจับเวลาค้างทันที (กันส่ง telemetry:bossOnly ซ้ำโดยเปล่าประโยชน์)
function stopBossOnlyTimerIfIdle() {
  if (bossOnlyWorkExists()) return;
  if (bossOnlyTimer) { clearTimeout(bossOnlyTimer); bossOnlyTimer = 0; }
  bossOnlyTimerDelayIdx = 0;
}

// โหมดบอสอย่างเดียวต้องทำงานทุกจอที่มีชุดติดตาม ไม่ใช่แค่จอที่แผงกำลังเลือกอยู่
// host เป็นผู้ดูแลเอง: ส่งคำสั่งเปิด/ปิดให้ทุกจอที่รู้จักตามชุดติดตามของจอนั้น (ต่อจอ ไม่เหมารวม)
// เรียกตอน init/refreshTabs และทุกครั้งที่ชุดติดตามเปลี่ยนหรือปิดเก็บเต็มจอใดจอหนึ่ง
function syncAllBossOnly(reason) {
  const indexes = new Set([...bossOnlySlots.keys(), ...entries.keys()]);
  for (const slot of slots()) if (slot && Number.isFinite(slot.index)) indexes.add(slot.index);
  for (const index of indexes) {
    if (bossOnlySlots.has(index) && bossOnlySlots.get(index).size > 0) {
      loadEngine().then(() => {
        if (!entries.has(index)) { try { ensureEntry(index); } catch { return; } }
        syncBossOnly(index);
      }).catch(() => {});
    } else if (entries.has(index) && entries.get(index).bossOnlyActive) {
      syncBossOnly(index);
    }
  }
  if (reason) bossTrace(`syncAllBossOnly reason=${reason} slots=${[...indexes].join(',')}`);
  // รอบที่ไม่ได้มาจากตัวจับเวลาเอง: ปลุกตัวจับเวลาส่งซ้ำ (ส่งทันที + ถี่ช่วงต้น) กันคำสั่งแรกหลุด/เกมโหลดใหม่
  if (reason !== 'timer') wakeBossOnlyTimer();
}

function bossOnlyRaceSummary(entry) {
  if (!entry || !entry.bossOnlyRace) return null;
  const race = entry.bossOnlyRace;
  return {
    fetchedAt: race.fetchedAt || 0,
    on: race.on !== false,
    gapMinutes: race.gapMinutes || [60, 120],
    roundMinutes: race.roundMinutes || 30,
    weights: race.weights || [0.6, 0.25, 0.15],
    bosses: race.bosses || [],
    bossSeen: {},
    bossToast: entry.bossOnlyToast || {},
  };
}

function bossOnlyArtKey(b) {
  if (globalThis.__ncBossArtOf) {
    const hit = globalThis.__ncBossArtOf(b && b.finalKey, b && b.key, b && b.name, b && b.finalName);
    if (hit && hit.id) return String(hit.id);
  }
  return '';
}

function bossOnlyWatchKeyFor(b) {
  return bossOnlyArtKey(b) || String((b && b.finalKey) || (b && b.key) || '').trim();
}

function handleBossOnlyBatch(index, batch) {
  const entry = entries.get(index);
  const kinds = (batch || []).map((m) => (m && m.kind) || '?').join(',');
  if (!entry || entry.enabled) {
    bossTrace(`slot${index + 1} batch STOP entry=${entry ? 'yes' : 'no'} enabled=${entry ? entry.enabled === true : '?'} bossOnlyActive=${entry ? entry.bossOnlyActive === true : '?'} kinds=${kinds}`);
    return false;
  }
  if (!entry.bossOnlyActive) {
    // คำสั่งเปิดโหมดบอสอย่างเดียวอาจหลุดรอบแรก: ชุดติดตามยังอยู่ ให้เปิดใหม่และรับข้อมูลรอบนี้แทนทิ้ง
    if (!(bossOnlySlots.has(index) && bossOnlySlots.get(index).size > 0)) {
      bossTrace(`slot${index + 1} batch STOP bossOnlyActive=false no watch kinds=${kinds}`);
      return false;
    }
    bossTrace(`slot${index + 1} batch bossOnlyActive=false but watch set - reactivating kinds=${kinds}`);
    syncBossOnly(index);
    scheduleNextBossOnlyResend();
  }
  bossTrace(`slot${index + 1} batch kinds=${kinds}`);
  let changed = false;
  for (const msg of batch || []) {
    if (!msg || typeof msg !== 'object') continue;
    if (msg.kind === 'bossTrace' && typeof msg.text === 'string') {
      bossTrace(`slot${index + 1} ${msg.text.slice(0, 200)}`);
    } else if (msg.kind === 'bossRace' && msg.data && typeof msg.data === 'object') {
      entry.bossOnlyRace = {
        fetchedAt: Date.now(),
        on: msg.data.on !== false,
        gapMinutes: Array.isArray(msg.data.gapMinutes) ? msg.data.gapMinutes.map(Number) : [60, 120],
        roundMinutes: Number(msg.data.roundMinutes) || 30,
        weights: Array.isArray(msg.data.weights) ? msg.data.weights.map(Number) : [0.6, 0.25, 0.15],
        bosses: Array.isArray(msg.data.bosses) ? msg.data.bosses.filter(Boolean).map((b) => ({
          key: b.key || '',
          name: b.name || b.boss || b.key || 'บอส',
          lv: Number(b.lv) || 0,
          mapId: b.spawnMap || b.mapId || b.map || '',
          spawnMaps: Array.isArray(b.spawnMaps) ? b.spawnMaps.filter(Boolean).map(String) : [],
          mapName: b.mapName || '',
          area: b.area || '',
          areaName: b.areaName || '',
          finalKey: b.finalKey || '',
          finalName: b.finalName || '',
          next: Number(b.next) || 0,
          end: Number(b.end) || 0,
          live: !!b.live,
        })) : [],
      };
      changed = true;
    } else if (msg.kind === 'toast' && typeof msg.text === 'string' && msg.text.trim()) {
      const text = msg.text.trim().replace(/\s+/g, ' ').slice(0, 240);
      const at = Number(msg.t) || Date.now();
      const race = entry.bossOnlyRace;
      const bossRows = (race?.bosses || []).filter((b) => [b.finalName, b.name].filter(Boolean).some((n) => text.includes(n)));
      const bossKeys = bossRows.map((b) => b.key).filter(Boolean);
      // ตัดสินตายรายบอส: ชื่อต้องอยู่ในประโยคตาย (ส่วนหลังเครื่องหมายตาย) ไม่ใช่แค่โผล่ที่อื่นในข้อความ
      // กันช่อง #toast ที่มีหลายประโยคต่อกัน (ข่าวเกิดบอส A + ปราบบอส B) ทำ A ถูกตีเป็นตายด้วย
      const deathSeg = globalThis.__ncBossToastDeathSegment ? globalThis.__ncBossToastDeathSegment(text) : '';
      const deadKeys = bossRows.filter((b) => {
        const names = [b.finalName, b.name].filter(Boolean);
        if (!names.length) return false;
        if (deathSeg) return names.some((n) => deathSeg.includes(n));
        if (globalThis.__ncBossToastDeathSegment) return false;
        // ยังโหลดโมดูลไม่เสร็จ: ใช้ข้อความทั้งก้อนแบบเดิม
        return (text.includes('รากหลุดออกจากร่างของ') && text.includes('เขาได้หลับเสียที')) || (text.includes('ปราบ') && text.includes('สำเร็จ'));
      }).map((b) => b.key).filter(Boolean);
      const dead = deadKeys.length > 0;
      // ชื่อแมพที่รู้จักจากตารางแข่ง เรียงตามลำดับที่โผล่ในข้อความ + แมพปลายทาง (ชื่อสุดท้ายในวงเล็บสองแมพ)
      const knownNames = [...new Set((race?.bosses || []).flatMap((b) => [b.mapName, b.areaName]).filter(Boolean))];
      const mapNames = knownNames
        .map((n) => ({ n, at: text.indexOf(n) }))
        .filter((h) => h.at >= 0)
        .sort((a, c) => a.at - c.at)
        .map((h) => h.n);
      const destMap = globalThis.__ncBossToastDestMap ? globalThis.__ncBossToastDestMap(text, knownNames) : (mapNames[mapNames.length - 1] || '');
      const mapHit = mapNames.length > 0;
      const aliveOf = (key) => !deadKeys.includes(key) && mapHit;
      if (!bossKeys.length) {
        entry.bossOnlyToast = { __last: { at, text, mapNames, destMap, alive: false, dead } };
      } else {
        // เก็บข้อความล่าสุดของบอสตัวนั้นไว้ (engine ใช้ _toasts แบบเดียวกัน): ข้อความใหม่ทับข้อความเก่าของบอสเดียวกัน
        // ข้อความประกาศตอนบอสเกิดรอบก่อนยังอ่านได้จากตาราง (next/end/live) จึงไม่ต้องเก็บย้อนหลังหลายข้อความ
        const nextToast = {};
        for (const [k, v] of Object.entries(entry.bossOnlyToast || {})) {
          if (k === '__last' || bossKeys.includes(k)) continue;
          const row = (race?.bosses || []).find((b) => b.key === k || b.finalKey === k);
          if (row && bossRows.includes(row)) continue;
          nextToast[k] = v;
        }
        for (const b of bossRows) {
          if (!b.key) continue;
          const row = { at, text, mapNames, destMap, alive: aliveOf(b.key), dead: deadKeys.includes(b.key) };
          nextToast[b.key] = row;
          if (b.finalKey) nextToast[b.finalKey] = { ...row };
        }
        entry.bossOnlyToast = nextToast;
      }
      changed = true;
    }
  }
  if (!changed) return true;
  entry.connected = true;
  entry.lastSeen = Date.now();
  if (!entry.bossOnlyPrev) entry.bossOnlyPrev = {};
  const race = bossOnlyRaceSummary(entry);
  const names = bossOnlySlots.get(index) || new Set();
  const now = Date.now();
  const spawnedByKey = {};
  const spawnRowsByKey = {};
  let matchedAny = false;
  for (const b of race?.bosses || []) {
    const keys = [bossOnlyWatchKeyFor(b), b.finalKey, b.key].map((k) => String(k || '').trim()).filter(Boolean);
    const watchKey = keys.find((k) => names.has(k)) || '';
    if (!watchKey) continue;
    matchedAny = true;
    const toast = race.bossToast?.[b.finalKey] || race.bossToast?.[b.key] || null;
    // ใช้สูตรร่วม lib/boss-watch.js กับแผง (โหมดนี้ไม่มี seen สด) — ห้ามเขียนสูตรแยกอีก
    const spawned = globalThis.__ncBossIsSpawned ? globalThis.__ncBossIsSpawned(b, toast, null, now, Number(race.roundMinutes) || 30) : false;
    spawnedByKey[watchKey] = spawned;
    spawnRowsByKey[watchKey] = b;
    bossTrace(`slot${index + 1} boss ${watchKey} keys=${keys.join(',')} spawned=${spawned} live=${b.live === true} next=${Number(b.next) || 0} end=${Number(b.end) || 0} toast=${toast ? (toast.dead ? 'dead' : toast.alive ? 'alive' : 'seen') : 'none'} prev=${entry.bossOnlyPrev ? String(entry.bossOnlyPrev[watchKey]) : 'none'}`);
  }
  if (!matchedAny) bossTrace(`slot${index + 1} boss STOP no watched key matched (host watch=${bossTraceKeys(names)} artLoaded=${Boolean(globalThis.__ncBossArtOf)})`);
  // ทิ้งขอบของบอสที่เลิกติดตาม/หายจากตาราง: กันชุดเก่ากดเตือนครั้งแรกตอนกลับมาติดตามใหม่
  for (const k of Object.keys(entry.bossOnlyPrev)) if (!(k in spawnedByKey)) delete entry.bossOnlyPrev[k];
  const newly = [];
  for (const [k, spawned] of Object.entries(spawnedByKey)) {
    const row = spawnRowsByKey[k] || null;
    // เพิ่งเข้าโหมดบอสอย่างเดียวแล้วเห็นว่าเกิดอยู่: เตือนเฉพาะตัวที่เพิ่งเกิดใน 2 นาทีนี้ (next ผ่านมาไม่นาน)
    // บอสที่เกิดอยู่นานแล้วตอนเปิดโหมดไม่เตือนย้อนหลังตามเดิม
    let isNew = false;
    if (globalThis.__ncBossEdgeNewlySpawned) isNew = globalThis.__ncBossEdgeNewlySpawned(entry.bossOnlyPrev, k, spawned, row, now, { firstSeenMs: 120000 });
    else {
      const wasPrev = entry.bossOnlyPrev[k];
      entry.bossOnlyPrev[k] = spawned;
      isNew = spawned && wasPrev === false;
    }
    if (isNew) newly.push(k);
  }
  bossTrace(`slot${index + 1} boss edge newly=${newly.join(',') || 'none'}`);
  if (newly.length) {
    for (const k of newly) {
      const b = spawnRowsByKey[k] || null;
      const name = b?.finalName || b?.name || k || 'บอส';
      const bToast = race.bossToast?.[b?.finalKey] || race.bossToast?.[b?.key] || null;
      // แมพปลายทางในข่าว (ชื่อสุดท้ายในวงเล็บสองแมพ) ชนะชื่อแมพตาราง: แมพแรกในวงเล็บคือแมพที่จอของเราอยู่ตอนประกาศ ห้ามใช้
      const where = bToast?.destMap || (Array.isArray(bToast?.mapNames) && bToast.mapNames.length ? bToast.mapNames[bToast.mapNames.length - 1] : '') || b?.mapName || 'ยังไม่ทราบแมพ';
      postBossOnlyAlert(index, name, k, where);
    }
  }
  return true;
}

function postBossOnlyAlert(index, name, key, where) {
  const title = `บอสเกิด: ${name}`;
  const body = `${name} เกิดแล้วที่ ${where}`;
  let sent = false;
  let panelCount = 0;
  for (const panel of panels.values()) {
    if (!panel || !panel.sender || panel.sender.isDestroyed()) continue;
    panelCount += 1;
    // แผงส่งต่อเสียง/ข้อความผ่าน alertBridge ช่องเดิม
    post(panel, { type: 'bossOnlyAlert', tabId: index, key, title, body });
    sent = true;
  }
  bossTrace(`slot${index + 1} alert key=${key} panels=${panelCount} sentToPanel=${sent} fallback=${!sent && typeof onBossOnlyAlert === 'function'}`);
  if (!sent && typeof onBossOnlyAlert === 'function') {
    // ไม่มีแผงเปิดอยู่: ให้ main ยิงเสียง/ข้อความบนหัวจอตรงตามจอที่เตือน
    try { onBossOnlyAlert(index, key, title, body); } catch { /* ignore */ }
  }
}

function ingest(index, batch) {
  if (!Array.isArray(batch) || !batch.length) return;
  const existing = entries.get(index);
  const watchSet = bossOnlySlots.has(index) && bossOnlySlots.get(index).size > 0;
  if (existing && !existing.enabled && (existing.bossOnlyActive || watchSet)) {
    // boss-art อาจยังโหลดไม่เสร็จตอน batch แรกมาถึง: สั่งโหลดไว้ batch ถัดไป (10 วิ) จะจับคู่รูปบอสได้
    if (!globalThis.__ncBossArtOf || !globalThis.__ncBossIsSpawned) loadEngine().catch(() => {});
    if (handleBossOnlyBatch(index, batch)) return;
  } else if (!existing && watchSet) {
    bossTrace(`slot${index + 1} ingest STOP no entry yet (watch set) - creating entry`);
    // ชุดติดตามตั้งไว้แต่ entry ยังไม่เกิด (engine โหลดช้า): สร้าง entry เริ่มโหมดบอสอย่างเดียว และรับข้อมูลบอสของ batch นี้ด้วย (ไม่ทิ้ง)
    loadEngine().then(() => {
      if (!entries.has(index)) ensureEntry(index);
      syncBossOnly(index);
      scheduleNextBossOnlyResend();
      handleBossOnlyBatch(index, batch);
    }).catch(() => {});
    return;
  }
  loadEngine().then(() => {
    if (!entries.has(index)) ensureEntry(index);
    const entry = entries.get(index);
    if (!entry) return;
    if (!entry.enabled) {
      // ปิดเทเลเมทรีเต็มแต่มีชุดติดตามบอส: รับข้อมูลบอสของ batch นี้และฟื้นโหมดบอสอย่างเดียว แทนทิ้งเงียบ
      if (bossOnlySlots.has(index) && bossOnlySlots.get(index).size > 0 && batch.some((m) => m && (m.kind === 'bossRace' || m.kind === 'toast' || m.kind === 'bossTrace'))) {
        bossTrace(`slot${index + 1} ingest capture off but watch set - activating bossOnly (batch kept)`);
        syncBossOnly(index);
        scheduleNextBossOnlyResend();
        handleBossOnlyBatch(index, batch);
      } else {
        bossTrace(`slot${index + 1} ingest STOP capture off and bossOnlyActive=${entry.bossOnlyActive === true} (non-boss batch dropped)`);
      }
      return;
    }
    entry.connected = true;
    entry.lastSeen = Date.now();
    entry.engine.ingestBatch(batch);
    entry.engine._dirty = true;
    const hero = entry.engine.hero || null;
    const meta = entry.engine.meta || {};
    const maps = (meta && meta.maps) || {};
    entry.snapshot = hero
      ? {
          connected: true,
          name: hero.name || '',
          lv: hero.lv || 0,
          lvMax: hero.lvMax || 0,
          jobLv: hero.jobLv || 0,
          jobMax: hero.jobMax || 0,
          jobName: hero.jobName || '',
          xpPct: xpPctFor(hero, 'base'),
          jobXpPct: xpPctFor(hero, 'job'),
          hp: hero.hp || 0,
          maxHp: hero.maxHp || 0,
          sp: hero.sp || 0,
          maxSp: hero.maxSp || 0,
          dead: Boolean(hero.dead),
          mapName: (maps[entry.engine.mapId] && maps[entry.engine.mapId].name) || entry.engine.mapId || '',
          channelId: entry.engine.channelId || '',
          lastSeen: entry.lastSeen
        }
      : { connected: Boolean(entry.connected), name: '', mapName: '', channelId: '', lastSeen: entry.lastSeen };
  }).catch(() => {});
}

// เปิดเก็บอัตโนมัติเมื่อหน้าเกมพร้อม (ใช้กับ Rich Presence — ไม่ต้องกดเปิดเอง)
function autoStart(index) {
  autoWanted.add(index);
  ensureFarmTicker();
  loadEngine().then(() => {
    const entry = ensureEntry(index);
    // ถ้าผู้ใช้เปิด capture เองอยู่แล้ว อย่าตีตราว่าเป็น auto
    // เพื่อไม่ให้การปิด Rich Presence ไปหยุด capture ที่ผู้ใช้ตั้งใจเปิด
    if (!entry.enabled) entry.pinned = true;
    setCapture(index, true);
  }).catch(() => {});
}

// Rich Presence เปิด/ปิดแล้ว ต้องเปิด/หยุด capture อัตโนมัติตามไปด้วย
// แต่ต้องไม่แตะ capture ที่ผู้ใช้เปิดเอง
function setAutoCaptureEnabled(enabled) {
  const next = Boolean(enabled);
  if (!next) {
    autoWanted.clear();
    for (const [index, entry] of entries) {
      if (entry && entry.enabled && entry.pinned) setCapture(index, false);
    }
    setTimeout(broadcastTabs, 150);
    return;
  }
  for (const slot of slots()) {
    if (slot && slot.wc && !slot.wc.isDestroyed()) autoStart(slot.index);
  }
  setTimeout(broadcastTabs, 150);
}

// เรียกเมื่อจอเกมโหลดใหม่: กลับสู่สแตนด์บายและล้างสถิติเดิม
function resetSlot(index) {
  const entry = entries.get(index);
  if (entry && entry.farm) {
    // เก็บ laps ไว้ แต่รีเซ็ตรอบปัจจุบัน (เกมโหลดใหม่)
    entry.farm.running = false;
    entry.farm.current = null;
    entry.farm.prev = null;
    entry.farm.prevDmg = 0;
    entry.farm.prevCombat = 0;
    entry.farm.pendingSell = null;
    saveFarmFile();
  }
  if (!entry) return;
  const keepEntry = Boolean(entry.bossOnlyActive || bossOnlySlots.has(index));
  entry.enabled = false;
  entry.autoStopped = false;
  entry.connected = false;
  entry.engine.setPaused(true);
  delete entry.bossOnlyRace;
  delete entry.bossOnlyToast;
  delete entry.bossOnlyPrev;
  entry.bossOnlyActive = false;
  if (keepEntry) entries.set(index, entry);
  else entries.delete(index);
  broadcastTabs();
  // หน้าเกมโหลดใหม่: ถ้าเคยเปิดอัตโนมัติไว้ ให้กลับมาเก็บต่อ (ไม่ต้องกดซ้ำ)
  if (autoWanted.has(index)) setTimeout(() => autoStart(index), 0);
  else if (keepEntry) wakeBossOnlyTimer(); // เกมโหลดใหม่: ปลุกตัวจับเวลา host ให้ส่งซ้ำถี่ช่วงต้นแทนลูปหลายจังหวะเดิม
}

function targetEntry(panel, tabId) {
  const id = Number(tabId ?? panel.selectedTabId);
  return Number.isFinite(id) ? entries.get(id) || null : null;
}

async function handleCommand(sender, msg) {
  if (!msg || typeof msg !== 'object') return;
  const panel = attachPanel(sender);

  if (msg.cmd === 'init') {
    if (msg.activeTab) panel.activeTab = msg.activeTab;
    if (typeof msg.visible === 'boolean') panel.visible = msg.visible;
    panel.selectedTabId = msg.preferTabId ? Number(msg.preferTabId) : resolveSelected(panel);
    const _initSel = resolveSelected(panel);
    const _initEntry = _initSel !== null ? entries.get(_initSel) : null;
    if (_initEntry && !_initEntry.farm) ensureEntry(_initSel);
    post(panel, {
      type: 'init',
      tabs: tabsSnapshot(),
      selectedTabId: _initSel,
      savedRuns: loadSavedRuns(),
      farm: _initEntry ? _initEntry.farm : null
    });
    sendSummary(panel, true);
    syncAllBossOnly('init');
    return;
  }

  if (msg.cmd === 'openLab') {
    const tabId = msg.tabId ?? panel.selectedTabId;
    if (openLab) openLab(tabId === null || tabId === undefined ? null : Number(tabId));
    return;
  }

  if (msg.cmd === 'exportBuild') {
    const tabId = msg.tabId ?? panel.selectedTabId;
    if (exportBuild) exportBuild(tabId === null || tabId === undefined ? null : Number(tabId));
    return;
  }

  if (msg.cmd === 'grabBuild') {
    const tabId = msg.tabId ?? panel.selectedTabId;
    if (grabBuild) grabBuild(tabId === null || tabId === undefined ? null : Number(tabId), !!msg.auto);
    return;
  }

  if (msg.cmd === 'refreshTabs') {
    broadcastTabs();
    sendSummary(panel, true);
    syncAllBossOnly('refreshTabs');
    return;
  }

  if (msg.cmd === 'setActiveTab') {
    panel.activeTab = msg.activeTab || 'overview';
    sendSummary(panel, true);
    return;
  }

  if (msg.cmd === 'setVisible') {
    panel.visible = msg.visible !== false;
    if (panel.visible) sendSummary(panel, true);
    return;
  }

  if (msg.cmd === 'selectTab') {
    panel.selectedTabId = msg.tabId === null || msg.tabId === undefined ? null : Number(msg.tabId);
    const _selId = panel.selectedTabId;
    if (_selId !== null && !entries.has(_selId)) {
      await loadEngine().catch(() => {});
      if (!entries.has(_selId)) ensureEntry(_selId);
    }
    const _selEntry = _selId !== null ? entries.get(_selId) : null;
    post(panel, { type: 'farm', slotId: _selId, farm: _selEntry ? _selEntry.farm : null });
    sendSummary(panel, true);
    return;
  }

  if (msg.cmd === 'openPopout') {
    const popoutTab = Number(msg.tabId ?? panel.selectedTabId);
    if (openPopout) openPopout(Number.isFinite(popoutTab) ? popoutTab : panel.selectedTabId);
    return;
  }

  if (msg.cmd === 'farmClear') {
    const id = Number(msg.tabId ?? panel.selectedTabId);
    if (Number.isFinite(id)) {
      if (!entries.has(id)) { await loadEngine().catch(() => {}); if (!entries.has(id)) ensureEntry(id); }
      const e = entries.get(id);
      if (e && e.farm) {
        e.farm.laps = [];
        e.farm.running = false;
        e.farm.current = null;
        e.farm.prev = null;
        e.farm.pendingSell = null;
        e.farm.prevDmg = 0;
        e.farm.prevCombat = 0;
        e.farm.lapNumber = 0;
        saveFarmFile();
        broadcastFarm(id);
        post(panel, { type: 'farm', slotId: id, farm: e.farm });
      }
    }
    return;
  }

  if (msg.cmd === 'farmClearTen') {
    const id = Number(msg.tabId ?? panel.selectedTabId);
    if (Number.isFinite(id)) {
      if (!entries.has(id)) { await loadEngine().catch(() => {}); if (!entries.has(id)) ensureEntry(id); }
      const e = entries.get(id);
      if (e && e.farm) {
        e.farm.tenMin = { lapNumber: 0, current: null, laps: [] };
        saveFarmFile();
        broadcastFarm(id);
        post(panel, { type: 'farm', slotId: id, farm: e.farm });
      }
    }
    return;
  }

  if (msg.cmd === 'farmImport') {
    const id = Number(msg.tabId ?? panel.selectedTabId);
    if (Number.isFinite(id) && Array.isArray(msg.laps)) {
      if (!entries.has(id)) { await loadEngine().catch(() => {}); if (!entries.has(id)) ensureEntry(id); }
      const e = entries.get(id);
      if (e && e.farm && (!e.farm.laps || e.farm.laps.length === 0)) {
        e.farm.laps = msg.laps.slice(-10);
        saveFarmFile();
        broadcastFarm(id);
        post(panel, { type: 'farm', slotId: id, farm: e.farm });
      }
    }
    return;
  }

  await loadEngine().catch(() => {});
  const id = Number(msg.tabId ?? panel.selectedTabId);
  const entry = Number.isFinite(id) ? entries.get(id) || null : null;

  if (msg.cmd === 'reset' && entry) {
    entry.engine.reset();
    entry.engine.setPaused(!entry.enabled);
    sendSummary(panel, true);
    return;
  }

  if (msg.cmd === 'setCapture' && Number.isFinite(id)) {
    const next = msg.enabled === undefined ? !(entry && entry.enabled) : Boolean(msg.enabled);
    cancelIdleStop();
    setCapture(id, next);
    setTimeout(() => {
      sendSummary(panel, true);
      broadcastTabs();
    }, 120);
    return;
  }

  if (msg.cmd === 'setBossOnly' && Number.isFinite(id)) {
    setBossOnly(id, Boolean(msg.enabled), msg.names);
    return;
  }

  if (msg.cmd === 'setPinned' && Number.isFinite(id)) {
    loadEngine().then(() => {
      const entry = ensureEntry(id);
      entry.pinned = Boolean(msg.pinned);
      if (entry.pinned) cancelIdleStop();
      broadcastTabs();
    }).catch(() => {});
    return;
  }

  if (msg.cmd === 'setDpsMode' && entry) {
    entry.engine.setDpsMode(msg.mode);
    sendSummary(panel, true);
    return;
  }

  if (msg.cmd === 'saveRun' && entry) {
    const snapshot = entry.engine.createRunSnapshot(String(msg.label || '').trim().slice(0, 160));
    const list = normalizeSavedRuns([snapshot, ...loadSavedRuns()]);
    persistSavedRuns(list);
    broadcastSavedRuns(snapshot.id);
    return;
  }

  if (msg.cmd === 'deleteRun') {
    const list = loadSavedRuns().filter((run) => run.id !== msg.runId);
    persistSavedRuns(list);
    broadcastSavedRuns();
    return;
  }

  if (msg.cmd === 'exportData' && entry) {
    const isCsv = String(msg.format || '').toLowerCase().startsWith('csv');
    const format = isCsv ? 'csv' : 'json';
    const kind = isCsv && String(msg.format).includes(':')
      ? String(msg.format).split(':')[1]
      : (typeof msg.kind === 'string' ? msg.kind : undefined);
    const data = format === 'csv' ? entry.engine.exportCSV(kind) : entry.engine.exportJSON();
    const hero = String((entry.engine.hero && entry.engine.hero.name) || 'nightcamp')
      .replace(/[^a-zA-Z0-9ก-๙_-]/g, '_');
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    post(panel, {
      type: 'exportResult',
      format,
      filename: `nc_telemetry_${hero}_${stamp}.${format}`,
      data
    });
  }
}

function slotCapture(index) {
  const entry = entries.get(index);
  return Boolean(entry && entry.enabled);
}

// snapshot เบาสำหรับ RP และ Night Mode card (realtime เท่านั้น ไม่คำนวณ KPI/DPS/EXP/เงิน)
function slotSnapshot(index) {
  const entry = entries.get(index);
  if (!entry) return null;
  if (entry.snapshot) return entry.snapshot;
  return {
    connected: Boolean(entry.connected),
    name: '',
    mapName: '',
    channelId: '',
    lastSeen: entry.lastSeen || 0
  };
}

function farmMakeRound(lapNumber, map, loadPct, coinsDelta) {
  return {
    lapNumber,
    map,
    startWeight: loadPct,
    startCoinsDelta: coinsDelta,
    startTime: Date.now(),
    liveWeight: loadPct,
    liveFarmed: 0,
    sellWeight: null,
    selling: false,
    lapRecorded: false,
    lapId: null,
    sellEndTime: null,
  };
}

function farmCalcLap(l) {
  const minutes = Math.max(0.01, Number(l.minutes) || 0.01);
  const gold = Number(l.goldGained) || 0;
  const farmed = Number(l.farmed) || 0;
  return {
    ...l,
    gpm: gold / minutes,
    gph: (gold / minutes) * 60,
    gpw: farmed !== 0 ? gold / farmed : null,
    cleared: Math.abs((Number(l.afterWeight) || 0) - (Number(l.startWeight) || 0)) < 2,
  };
}

function resetFarmState() {
  farmFileCache = null;
  entries.clear();
  autoWanted.clear();
  panels.clear();
  try { fs.unlinkSync(FARM_STATE_PATH); } catch { /* ignore */ }
}

function loadFarmFile() {
  if (farmFileCache && typeof farmFileCache === 'object') return farmFileCache;
  farmFileCache = {};
  try {
    const raw = fs.readFileSync(FARM_STATE_PATH, 'utf8');
    const obj = JSON.parse(raw);
    if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
      farmFileCache = obj;
      let pruned = false;
      for (const farm of Object.values(farmFileCache)) {
        const tenMin = farm?.tenMin;
        if (!tenMin || !Array.isArray(tenMin.laps) || tenMin.laps.length <= MAX_FARM_TEN_MIN_LAPS) continue;
        tenMin.laps = tenMin.laps.slice(-MAX_FARM_TEN_MIN_LAPS);
        pruned = true;
      }
      if (pruned) {
        try { writeJsonAtomic(FARM_STATE_PATH, farmFileCache); } catch { /* เขียนคืนตอนบันทึกรอบถัดไป */ }
      }
    }
  } catch { /* ยังไม่เคยบันทึก */ }
  return farmFileCache;
}

function saveFarmFile() {
  try {
    const out = {};
    for (const [idx, entry] of entries) {
      if (entry && entry.farm) {
        out[String(idx)] = {
          running: !!entry.farm.running,
          lapNumber: Number(entry.farm.lapNumber) || 0,
          current: entry.farm.current || null,
          laps: Array.isArray(entry.farm.laps) ? entry.farm.laps.slice(-10) : [],
          prev: entry.farm.prev || null,
          prevDmg: Number(entry.farm.prevDmg) || 0,
          prevCombat: Number(entry.farm.prevCombat) || 0,
          pendingSell: entry.farm.pendingSell || null,
          tenMin: entry.farm.tenMin ? {
            ...entry.farm.tenMin,
            laps: Array.isArray(entry.farm.tenMin.laps) ? entry.farm.tenMin.laps.slice(-MAX_FARM_TEN_MIN_LAPS) : [],
          } : { lapNumber: 0, current: null, laps: [] },
        };
      }
    }
    farmFileCache = out;
    writeJsonAtomic(FARM_STATE_PATH, out);
  } catch { /* เขียนไม่ได้: เก็บในหน่วยความจำ */ }
}

function broadcastFarm(index) {
  const entry = entries.get(index);
  if (!entry || !entry.farm) return;
  const msg = { type: 'farm', slotId: index, farm: entry.farm };
  for (const panel of panels.values()) post(panel, msg);
}

function farmTickSlot(index, s) {
  const entry = entries.get(index);
  if (!entry) return;
  if (!entry.farm) ensureEntry(index);
  const f = entry.farm;
  if (!f || !s) return;
  if (!f.tenMin) f.tenMin = { lapNumber: 0, current: null, laps: [] };
  const tm = f.tenMin;
  const loadPct = Number(s.hero?.loadPct ?? s.loadPct) || 0;
  const coinsDelta = Number(s.econ?.coinsDelta) || 0;
  // 10-min profit counts loot value too, so it works without selling.
  const netProfit = Number.isFinite(Number(s.econ?.netProfit)) ? Number(s.econ.netProfit) : coinsDelta;
  const map = (s.map && typeof s.map === 'object') ? (s.map.name || '\u2014') : (s.map || s.mapName || '\u2014');

  // 10-minute counter is independent of the main lap. If farm tracking is already
  // running but the counter is missing (cleared history, restored state from an
  // older build, or an incomplete current lap) start it right away and notify the
  // panel. Without the broadcast the farm tab stays on "รอเริ่มนับ" forever.
  if (f.running) {
    if (!tm.current || !Number.isFinite(Number(tm.current.startTime))) {
      const lastNum = tm.laps.length ? Number(tm.laps[tm.laps.length - 1].lapNumber) || 0 : 0;
      const nextNum = Math.max(lastNum, Number(tm.current?.lapNumber) || 0, Number(tm.lapNumber) || 0) + 1;
      tm.lapNumber = nextNum;
      tm.current = {
        lapNumber: nextNum,
        map,
        startWeight: loadPct,
        startCoinsDelta: coinsDelta,
        startNetProfit: netProfit,
        startTime: Date.now(),
      };
      saveFarmFile();
      broadcastFarm(index);
    }
  } else if (tm.current) {
    tm.current = null;
  }

  if (!f.running) {
    const dmg = Number(s.kpis?.totalDmgDealt || s.totalDmgDealt || 0);
    const combatMs = Number(s.activeCombatMs || 0);
    const prevDmg = f.prevDmg || 0;
    const prevCombat = f.prevCombat || 0;
    const damaged = dmg > prevDmg || combatMs > prevCombat;
    f.prevDmg = dmg;
    f.prevCombat = combatMs;
    if (damaged && (dmg > 0 || combatMs > 0)) {
      f.running = true;
      const nextNum = f.laps.length ? (f.laps[f.laps.length - 1].lapNumber + 1) : 1;
      f.lapNumber = nextNum;
      f.current = farmMakeRound(nextNum, map, loadPct, coinsDelta);
      if (!tm.current) {
        const tmNum = tm.laps.length ? (tm.laps[tm.laps.length - 1].lapNumber + 1) : 1;
        tm.lapNumber = tmNum;
        tm.current = { lapNumber: tmNum, map, startWeight: loadPct, startCoinsDelta: coinsDelta, startNetProfit: netProfit, startTime: Date.now() };
      }
      f.prev = { loadPct, coinsDelta, map };
      saveFarmFile();
      broadcastFarm(index);
      return;
    }
    f.prev = { loadPct, coinsDelta, map };
    return;
  }
  if (!f.current) {
    f.prev = { loadPct, coinsDelta, map };
    return;
  }
  const cur = f.current;
  cur.liveWeight = loadPct;
  cur.liveFarmed = loadPct - cur.startWeight;

  const dmg = Number(s.kpis?.totalDmgDealt || s.totalDmgDealt || 0);
  const combatMs = Number(s.activeCombatMs || 0);
  const prevDmg2 = f.prevDmg || 0;
  const prevCombat2 = f.prevCombat || 0;
  const damaged = dmg > prevDmg2 || combatMs > prevCombat2;
  f.prevDmg = dmg;
  f.prevCombat = combatMs;

  if (damaged && (dmg > 0 || combatMs > 0) && cur.lapRecorded) {
    const baseNum = f.laps.length ? (f.laps[f.laps.length - 1].lapNumber + 1) : (cur.lapNumber + 1);
    const newNum = Math.max(baseNum, cur.lapNumber + 1);
    f.lapNumber = newNum;
    f.current = farmMakeRound(newNum, map, loadPct, coinsDelta);
    if (!tm.current) {
      const tmNum = tm.laps.length ? (tm.laps[tm.laps.length - 1].lapNumber + 1) : (tm.lapNumber || 0) + 1;
      tm.lapNumber = tmNum;
      tm.current = { lapNumber: tmNum, map, startWeight: loadPct, startCoinsDelta: coinsDelta, startNetProfit: netProfit, startTime: Date.now() };
    }
    f.prev = { loadPct, coinsDelta, map };
    saveFarmFile();
    broadcastFarm(index);
    return;
  }
  if (damaged && (dmg > 0 || combatMs > 0) && !cur.startTime) {
    cur.startTime = Date.now();
  }

  const prev = f.prev;
  const isCamp = /\u0e04\u0e48\u0e32\u0e22|camp/i.test(String(map || ''));
  const weightDropped = !!(prev && (prev.loadPct - loadPct) >= 2);
  const coinsIncreased = !!(prev && coinsDelta > prev.coinsDelta);
  const bigGoldGain = !!(prev && (coinsDelta - prev.coinsDelta) >= 100);
  const anyDrop = !!(prev && loadPct < prev.loadPct);
  const sellingSignal = weightDropped || bigGoldGain || coinsIncreased || (isCamp && anyDrop);

  function recordSell(candidateSellWeight) {
    if (cur.sellWeight == null) cur.sellWeight = candidateSellWeight;
    const sw = cur.sellWeight;
    cur.selling = true;
    const afterWeight = loadPct;
    cur.afterWeight = afterWeight;
    cur.sellEndTime = Date.now();
    const endTime = cur.sellEndTime;
    const minutes = Math.max(0.01, (endTime - (cur.startTime || endTime)) / 60000);
    const goldGained = Math.max(0, coinsDelta - cur.startCoinsDelta);
    const farmed = sw - cur.startWeight;
    const lap = farmCalcLap({
      id: cur.lapId || (Date.now() + '-' + Math.random().toString(36).slice(2, 7)),
      lapNumber: cur.lapNumber,
      map: cur.map,
      startWeight: cur.startWeight,
      sellWeight: sw,
      afterWeight,
      startCoinsDelta: cur.startCoinsDelta,
      endCoinsDelta: coinsDelta,
      goldGained,
      startTime: cur.startTime,
      endTime,
      minutes,
      farmed,
    });
    if (!cur.lapId) cur.lapId = lap.id;
    if (!cur.lapRecorded) {
      f.laps.push(lap);
      while (f.laps.length > 10) f.laps.shift();
      cur.lapRecorded = true;
    } else {
      const idx = f.laps.findIndex((l) => l.id === cur.lapId);
      if (idx >= 0) f.laps[idx] = lap;
    }
    saveFarmFile();
  }

  let pendingRecorded = false;
  let soldThisTick = false;
  if (f.pendingSell) {
    const ps = f.pendingSell;
    if (loadPct >= ps.prevLoadPct - 2) {
      f.pendingSell = null;
    } else if (coinsDelta > ps.startCoinsDelta || (Date.now() - ps.since) > 8000) {
      recordSell(ps.prevLoadPct);
      f.pendingSell = null;
      pendingRecorded = true;
      soldThisTick = true;
    }
  }

  if (!pendingRecorded && !f.pendingSell && loadPct < (prev?.loadPct || 0) && sellingSignal) {
    if (coinsIncreased || bigGoldGain) {
      recordSell(prev.loadPct);
      soldThisTick = true;
    } else if ((prev.loadPct - loadPct) >= 5 || (isCamp && anyDrop)) {
      f.pendingSell = { prevLoadPct: prev.loadPct, startCoinsDelta: cur.startCoinsDelta, since: Date.now() };
    }
  }

  if (cur.selling && coinsIncreased && !pendingRecorded && !f.pendingSell && !soldThisTick) {
    recordSell(cur.sellWeight);
  }

  // 10-min aggregation (profit every 10 minutes, no need to sell)
  if (f.running) {
    if (!tm.current) {
      const nextNum = tm.laps.length ? (tm.laps[tm.laps.length - 1].lapNumber + 1) : 1;
      tm.lapNumber = nextNum;
      tm.current = { lapNumber: nextNum, map, startWeight: loadPct, startCoinsDelta: coinsDelta, startNetProfit: netProfit, startTime: Date.now() };
      saveFarmFile();
      broadcastFarm(index);
    } else {
      tm.current.map = map;
      const elapsed = Date.now() - tm.current.startTime;
      if (elapsed >= 10 * 60 * 1000) {
        const c = tm.current;
        const minutes = Math.max(0.01, elapsed / 60000);
        const baseProfit = c.startNetProfit != null ? c.startNetProfit : (c.startCoinsDelta || 0);
        const goldGained = Math.max(0, netProfit - baseProfit);
        const lap = farmCalcLap({
          id: Date.now() + '-' + Math.random().toString(36).slice(2, 7),
          lapNumber: c.lapNumber,
          map: c.map,
          startWeight: c.startWeight,
          sellWeight: null,
          afterWeight: loadPct,
          startCoinsDelta: c.startCoinsDelta,
          endCoinsDelta: coinsDelta,
          goldGained,
          startTime: c.startTime,
          endTime: Date.now(),
          minutes,
          farmed: loadPct - c.startWeight,
        });
        tm.laps.push(lap);
        if (tm.laps.length > MAX_FARM_TEN_MIN_LAPS) tm.laps.splice(0, tm.laps.length - MAX_FARM_TEN_MIN_LAPS);
        const nextNum = tm.laps.length ? (tm.laps[tm.laps.length - 1].lapNumber + 1) : (c.lapNumber + 1);
        tm.lapNumber = nextNum;
        tm.current = { lapNumber: nextNum, map, startWeight: loadPct, startCoinsDelta: coinsDelta, startNetProfit: netProfit, startTime: Date.now() };
        saveFarmFile();
        broadcastFarm(index);
      }
    }
  } else {
    tm.current = null;
  }

  f.prev = { loadPct, coinsDelta, map };
}

function ensureFarmTicker() {
  if (farmTicker) return;
  farmTicker = setInterval(() => {
    for (const [index, entry] of entries) {
      if (!entry || !entry.enabled) continue;
      try {
        const now = Date.now();
        const summary = entry.engine.getSummary(now, { includeLog: false });
        if (summary && summary.hero) farmTickSlot(index, summary);
      } catch { /* ignore */ }
    }
  }, 2000);
  farmTicker.unref?.();
}

let farmTicker = 0;

function setNightMode(active) {
  nightActive = Boolean(active);
}

module.exports = {
  init,
  hookSourceText,
  labHookSourceText,
  slotForSender,
  ingest,
  resetSlot,
  setCapture,
  autoStart,
  setAutoCaptureEnabled,
  setBossOnly,
  syncBossOnly,
  syncAllBossOnly,
  wakeBossOnlyTimer,
  ensureBossOnlyTimer: scheduleNextBossOnlyResend,
  stopBossOnlyTimerIfIdle,
  handleBossOnlyBatch,
  normalizeSavedRuns,
  handleCommand,
  detachPanel,
  tabsSnapshot,
  slotHero,
  slotSnapshot,
  slotCapture,
  setNightMode,
  // test helpers (not part of public API)
  _ensureEntry: ensureEntry,
  _farmTickSlot: farmTickSlot,
  _loadFarmFile: loadFarmFile,
  _saveFarmFile: saveFarmFile,
  _loadEngine: loadEngine,
  _resetFarmState: resetFarmState
};
