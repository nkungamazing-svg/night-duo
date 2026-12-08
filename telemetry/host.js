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

let hookSource = null;
let labHookSource = null;
let EngineClass = null;
let engineLoading = null;
let runtime = { getSlots: () => [] };
let logEvent = () => {};
let openPopout = null;
let openLab = null;
let exportBuild = null;

const entries = new Map(); // slot index -> { engine, enabled, autoStopped, connected, lastSeen }
const autoWanted = new Set(); // จอที่ควรเปิดเก็บอัตโนมัติ (Rich Presence)
const panels = new Map(); // webContents.id -> { sender, selectedTabId, activeTab, visible }
let ticker = 0;
let idleStopTimer = 0;
let savedRunsCache = null;
let farmFileCache = null;
let nightActive = false;
const IDLE_STOP_MS = 5 * 60 * 1000;

function loadEngine() {
  if (!engineLoading) {
    engineLoading = import(pathToFileURL(path.join(__dirname, 'lib', 'engine.js')).href)
      .then((mod) => {
        EngineClass = mod.TelemetryEngine;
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
    entry.farm = _savedFarm ? {
      running: !!_savedFarm.running,
      lapNumber: Number(_savedFarm.lapNumber) || 0,
      current: _savedFarm.current || null,
      laps: Array.isArray(_savedFarm.laps) ? _savedFarm.laps.slice(-10) : [],
      prev: _savedFarm.prev || null,
      prevDmg: Number(_savedFarm.prevDmg) || 0,
      prevCombat: Number(_savedFarm.prevCombat) || 0,
      pendingSell: _savedFarm.pendingSell || null,
                tenMin: _savedFarm.tenMin || { lapNumber: 0, current: null, laps: [] },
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
      autoStopped: Boolean(entry && entry.autoStopped),
      pinned: Boolean(entry && entry.pinned),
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
  if (!force && !entry.enabled && !recentlyActive) return null;
  let summary = null;
  try {
    summary = entry.engine.getSummary(now, { includeLog: panel.activeTab === 'compare' || panel.activeTab === 'party' });
  } catch {
    summary = null;
  }
  if (!summary) return null;
  summary.enabled = Boolean(entry.enabled);
  summary.autoStopped = Boolean(entry.autoStopped);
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
  }, 1000);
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
    if (changed) logEvent('metrics.log', `telemetry slot${index + 1} capture=${next ? 'on' : 'off'}${entry.pinned ? ' auto' : ''}`);
  }).catch(() => {});
}

function ingest(index, batch) {
  if (!Array.isArray(batch) || !batch.length) return;
  loadEngine().then(() => {
    if (!entries.has(index)) ensureEntry(index);
    const entry = entries.get(index);
    if (!entry || !entry.enabled) return;
    entry.connected = true;
    entry.lastSeen = Date.now();
    entry.engine.ingestBatch(batch);
    entry.engine._dirty = true;
    // ฟาร์ม: ติดตามหลังบ้าน (ทำงานแม้ไม่เปิดแผง/โหมดหลับ)
    try {
      const _now = Date.now();
      const _summary = entry.engine.getSummary(_now, { includeLog: false });
      if (_summary && _summary.hero) farmTickSlot(index, _summary);
    } catch { /* ignore */ }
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
  entry.enabled = false;
  entry.autoStopped = false;
  entry.connected = false;
  entry.engine.setPaused(true);
  entries.delete(index);
  broadcastTabs();
  // หน้าเกมโหลดใหม่: ถ้าเคยเปิดอัตโนมัติไว้ ให้กลับมาเก็บต่อ (ไม่ต้องกดซ้ำ)
  if (autoWanted.has(index)) setTimeout(() => autoStart(index), 0);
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

  if (msg.cmd === 'refreshTabs') {
    broadcastTabs();
    sendSummary(panel, true);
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

// ข้อมูลย่อสำหรับ์การ์ด Night Mode (เบา: คำนวณสดเฉพาะตอนเรียก และไม่สร้าง log)
function slotCapture(index) {
  const entry = entries.get(index);
  return Boolean(entry && entry.enabled);
}

function slotStats(index) {
  const entry = entries.get(index);
  if (!entry || !entry.engine) return null;
  const engine = entry.engine;
  const hero = engine.hero || null;
  if (!hero) return { connected: Boolean(entry.connected), name: '', mapName: '', channelId: '' };
  const summary = engine.getSummary(Date.now(), { includeLog: false });
  const k = summary.kpis || {};
  const ec = summary.econ || {};
  return {
    connected: Boolean(entry.connected),
    name: hero.name || '',
    lv: hero.lv || 0,
    lvMax: hero.lvMax || 0,
    jobLv: hero.jobLv || 0,
    jobMax: hero.jobMax || 0,
    jobName: hero.jobName || '',
    hp: hero.hp || 0,
    maxHp: hero.maxHp || 0,
    sp: hero.sp || 0,
    maxSp: hero.maxSp || 0,
    dead: Boolean(hero.dead),
    mapName: (summary.map && summary.map.name) || '',
    channelId: (summary.map && summary.map.channelId) || '',
    xpPct: Math.round(k.xpPct || 0),
    jobXpPct: Math.round(k.jobXpPct || 0),
    dps5: Math.round(k.dps5 || 0),
    dpsTotal: Math.round(k.dpsTotal || 0),
    xpPerHr: Math.round(k.xpPerHr || 0),
    jobXpPerHr: Math.round(k.jobXpPerHr || 0),
    kills: k.kills || 0,
    killsPerMin: Math.round((k.killsPerMin || 0) * 10) / 10,
    coinsDelta: Math.round(ec.coinsDelta || 0),
    netProfitPerHr: Math.round(ec.netProfitPerHr || 0)
  };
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
    if (obj && typeof obj === 'object' && !Array.isArray(obj)) farmFileCache = obj;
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
          tenMin: entry.farm.tenMin || { lapNumber: 0, current: null, laps: [] },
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
        while (tm.laps.length > 10) tm.laps.shift();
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
  normalizeSavedRuns,
  handleCommand,
  detachPanel,
  tabsSnapshot,
  slotHero,
  slotStats,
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
