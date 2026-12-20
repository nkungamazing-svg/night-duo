'use strict';

// จำนวนจอเกม (ต้องประกาศก่อนใช้ในตัวแปรด้านล่าง)
const SLOT_COUNT = 3;

const bridge = window.api;
const helperQuery = new URLSearchParams(location.search);
const helperPanelMode = helperQuery.get('helper') === '1';
const helperPanelIndex = Math.max(0, Math.min(SLOT_COUNT - 1, Number(helperQuery.get('slot')) || 0));
const TOOL_KEYS = ['wiki', 'planner', 'manual', 'help', 'telemetry', 'pricebook', 'lab', 'lab2', 'lab3'];

function toolLabel(name) {
  if (name === 'telemetry') return 'เทเลเมทรี';
  if (name === 'pricebook') return 'สมุดราคา';
  if (name === 'lab') return 'แล็บ 1';
  if (name === 'lab2') return 'แล็บ 2';
  if (name === 'lab3') return 'แล็บ 3';
  return name === 'wiki' ? 'วิกิ' : name === 'planner' ? 'จำลองบิ้ว' : name === 'help' ? 'คู่มือการใช้งาน' : 'คู่มือ';
}

/* ------------------------------------------------------------------ */
/* สถานะฝั่งหน้าจอ                                                      */
/* ------------------------------------------------------------------ */

function createSlotState(index) {
  return {
    index,
    partition: `persist:slot${index + 1}`,
    loading: true,
    muted: false,
    sleeping: false,
    sleepingSince: 0,
    ram: 0,
    error: null
  };
}

const UI_KEY = 'nightcamp-dual:ui';

function loadUi() {
  try {
    const raw = JSON.parse(localStorage.getItem(UI_KEY) || '{}');
    // ตำแหน่งหน้าต่างจากเวอร์ชันก่อน (จำนวนจอไม่เท่ากัน) ใช้ไม่ได้ — เริ่มจากการแบ่งเท่ากันแทน
    const layoutMatches = Number(raw.slots) === SLOT_COUNT;
    const windows = layoutMatches && Array.isArray(raw.windows) && raw.windows.length >= SLOT_COUNT
      ? raw.windows.slice(0, SLOT_COUNT).map((box) => ({
          x: Math.max(0, Math.min(0.9, Number(box.x) || 0)),
          y: Math.max(0, Math.min(0.9, Number(box.y) || 0)),
          w: Math.max(0.25, Math.min(1, Number(box.w) || 0.5)),
          h: Math.max(0.3, Math.min(1, Number(box.h) || 1))
        }))
      : null;
    return {
      names: Array.from({ length: SLOT_COUNT }, (_, i) => String(raw.names?.[i] || `จอ #${i + 1}`)),
      closed: Array.from({ length: SLOT_COUNT }, (_, i) => Boolean(raw.closed?.[i])),
      hidden: Array.from({ length: SLOT_COUNT }, (_, i) => Boolean(raw.hidden?.[i])),
      swapped: Boolean(raw.swapped),
      split: Number(raw.split) >= 20 && Number(raw.split) <= 80 ? Number(raw.split) : 50,
      windows,
      mode: ['split', 'left', 'right', 'free'].includes(raw.mode) ? raw.mode : 'split',
      muted: Array.from({ length: SLOT_COUNT }, (_, i) => Boolean(raw.muted?.[i])),
      selectedTool: ['wiki', 'planner', 'manual', 'help', 'telemetry', 'pricebook'].includes(raw.selectedTool) ? raw.selectedTool : 'telemetry',
      detachedTools: { wiki: Boolean(raw.detachedTools?.wiki), planner: Boolean(raw.detachedTools?.planner), manual: Boolean(raw.detachedTools?.manual), help: Boolean(raw.detachedTools?.help), telemetry: Boolean(raw.detachedTools?.telemetry), pricebook: Boolean(raw.detachedTools?.pricebook) },
      toolWindows: raw.toolWindows && typeof raw.toolWindows === 'object' ? raw.toolWindows : null,
      initialized: raw.initialized === true,
      screenLayoutVersion: raw.screenLayoutVersion === 2 ? 2 : 1
    };
  } catch {
    return {
      names: Array.from({ length: SLOT_COUNT }, (_, i) => `จอ #${i + 1}`),
      closed: Array.from({ length: SLOT_COUNT }, () => false),
      hidden: Array.from({ length: SLOT_COUNT }, () => false),
      swapped: false, split: 50, mode: 'split',
      muted: Array.from({ length: SLOT_COUNT }, () => false),
      windows: null, toolWindows: null
    };
  }
}

const savedUi = loadUi();
// อัปเดตครั้งนี้เริ่มด้วยจอเดียวเพื่อประหยัดแรม — คนที่ใช้หลายจอกด + เพิ่มได้ตามเดิม
if (savedUi.screenLayoutVersion !== 2) {
  savedUi.closed = [false, true, true];
  savedUi.hidden = Array.from({ length: SLOT_COUNT }, () => false);
  savedUi.mode = 'split';
}

const state = {
  mode: savedUi.mode || 'split',
  slots: Array.from({ length: SLOT_COUNT }, (_, index) => createSlotState(index)),
  totalRam: 0,
  power: Array.from({ length: SLOT_COUNT }, () => null),
  version: '',
  closed: savedUi.closed,
  hidden: savedUi.hidden,
  swapped: savedUi.swapped,
  split: savedUi.split,
  names: savedUi.names,
  muted: savedUi.muted,
  windows: savedUi.windows || Array.from({ length: SLOT_COUNT }, (_, index) => ({
    x: index / SLOT_COUNT, y: 0, w: 1 / SLOT_COUNT, h: 1
  })),
  restoreWindows: Array.from({ length: SLOT_COUNT }, () => null),
  frontWindow: 0,
  timelineOpen: false,
  helpOpen: false,
  overlayDrag: null,
  tools: { wiki: false, planner: false, manual: false, help: false, telemetry: false, pricebook: false },
  // เปิดหน้าต่างหลักด้วยเทเลเมทรีเสมอ ไม่ให้ค่าที่บันทึกจากรุ่นเก่าพากลับไปวิกิ
  selectedTool: 'telemetry',
  detachedTools: { wiki: false, planner: false, manual: false, help: false, telemetry: false, pricebook: false, ...(savedUi.detachedTools || {}) },
  toolWindows: {
    wiki: { x: 0.08, y: 0.08, w: 0.48, h: 0.72 },
    planner: { x: 0.28, y: 0.13, w: 0.6, h: 0.7 },
    manual: { x: 0.18, y: 0.08, w: 0.64, h: 0.82 },
    help: { x: 0.14, y: 0.08, w: 0.56, h: 0.76 },
    telemetry: { x: 0.06, y: 0.06, w: 0.5, h: 0.86 },
    pricebook: { x: 0.08, y: 0.06, w: 0.6, h: 0.86 },
    ...(savedUi.toolWindows || {})
  },
  frontTool: 'telemetry',
  toolOverlayDrag: null,
  pin: false,
  update: {
    status: 'idle',
    message: '',
    percent: 0,
    version: '',
    availableVersion: ''
  },
  updateHidden: false,
  lastUpdateStatus: 'idle',
  bot: null,
  workspace: 'games',
  openTools: [],
  tabOrder: Array.isArray(savedUi.tabOrder) ? savedUi.tabOrder : [],
  night: { active: false, throttle: false, powerScan: true, metricsIntervalMs: 10000 },
     nightStats: {},
   telemetryCapture: {}
};
// การเปิดครั้งแรกใช้จอเดียวเป็นค่าเริ่มต้น หลังจากนั้นจำตามครั้งล่าสุด
if (!savedUi.initialized) {
  state.closed = Array.from({ length: SLOT_COUNT }, (_value, index) => index > 0);
  state.hidden = Array.from({ length: SLOT_COUNT }, () => false);
  state.mode = 'split';
}

const els = {
  ramTotal: document.getElementById('ram-total'),
  version: document.getElementById('version-chip'),
  swap: document.getElementById('btn-swap'),
  screenChips: Array.from(document.querySelectorAll('.screen-chip')),
  screenMinus: document.getElementById('btn-screen-minus'),
  screenPlus: document.getElementById('btn-screen-plus'),
  names: Array.from(document.querySelectorAll('[data-role="name"]')),
  footerVersion: document.getElementById('footer-version'),
  nightButton: document.getElementById('btn-night-mode'),
  nightIcon: document.querySelector('#btn-night-mode use'),
  nightLabel: document.getElementById('night-mode-label'),
  nightPanel: document.getElementById('night-panel'),
  emptyState: document.getElementById('empty-state'),
  nightCard: document.querySelector('.night-card'),
  nightExit: document.getElementById('btn-night-exit'),
  nightToggle: document.getElementById('night-throttle'),
  nightPowerScan: document.getElementById('night-ocr-scan'),
  nightThrottleOff: document.getElementById('btn-night-throttle-off'),
  nightNote: document.getElementById('night-note'),
  checkUpdate: document.getElementById('btn-check-update'),
  updateLabel: document.getElementById('update-label'),
  slotsRoot: document.getElementById('slots'),
  toolHost: document.getElementById('tool-host'),
  workspaceTabs: document.getElementById('workspace-tabs'),
  toolWindows: Object.fromEntries(Array.from(document.querySelectorAll('[data-tool-window]')).map((element) => [element.dataset.toolWindow, element])),
  toolContents: Object.fromEntries(Array.from(document.querySelectorAll('[data-tool-content]')).map((element) => [element.dataset.toolContent, element])),
  slots: Array.from(document.querySelectorAll('.slot')).map((root) => ({
    root,
    host: root.querySelector('[data-role="host"]'),
    ram: root.querySelector('[data-role="ram"]'),
    statusText: root.querySelector('[data-role="status-text"]'),
    mute: root.querySelector('[data-role="mute"]'),
    muteIcon: root.querySelector('[data-role="mute-icon"] use'),
    sleep: root.querySelector('[data-role="sleep"]'),
    sleepIcon: root.querySelector('[data-role="sleep-icon"] use'),
    sleepLabel: root.querySelector('[data-role="sleep-label"]'),
    reload: root.querySelector('[data-role="reload"]'),
    sleepTag: root.querySelector('[data-role="sleep-tag"]'),
    sleepTagText: root.querySelector('[data-role="sleep-tag-text"]'),
    sleepOverlay: root.querySelector('[data-role="sleep-overlay"]'),
    sleepTime: root.querySelector('[data-role="sleep-time"]'),
    errorOverlay: root.querySelector('[data-role="error-overlay"]'),
    errorMsg: root.querySelector('[data-role="error-msg"]'),
    errorCode: root.querySelector('[data-role="error-code"]')
  }))
};

/* ------------------------------------------------------------------ */
/* ตัวช่วย                                                             */
/* ------------------------------------------------------------------ */

function formatDuration(ms) {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const h = String(Math.floor(totalSeconds / 3600)).padStart(2, '0');
  const m = String(Math.floor((totalSeconds % 3600) / 60)).padStart(2, '0');
  const s = String(totalSeconds % 60).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

function formatMb(value) {
  return Math.round(Number(value) || 0).toLocaleString('en-US');
}
function formatCpu(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n.toFixed(1).replace(/\.0$/, '') : '–';
}
function shortHelperDebug(line) {
  const text = String(line || '');
  if (!text) return '';
  const field = (k) => {
    const mm = text.match(new RegExp('\\b' + k + '=([^\\s]+)'));
    return mm ? mm[1] : '';
  };
  const phase = field('phase');
  const stageRaw = field('stage');
  const stage = stageRaw || (text.match(/MR\.Camp debug\s+\S+\s+(\S+)/)?.[1] || '');
  const ms = field('ms');
  const result = field('result');
  const err = (() => { const mm = text.match(/\berror=(.*?) throttleNow=/); return mm ? mm[1] : ''; })();
  const parts = [];
  if (stage) parts.push(stage.replace(/-/g, ' '));
  if (phase) parts.push(phase === 'start' ? 'เริ่ม' : phase === 'end' ? 'จบ' : phase === 'fail' ? 'พลาด' : phase === 'already-off' ? 'ปิดอยู่แล้ว' : phase);
  const kind = field('kind');
  if (kind) parts.push(kind);
  if (result && result !== 'ok') parts.push(result);
  if (ms) parts.push((Number(ms) / 1000).toFixed(1).replace(/\.0$/, '') + ' วิ');
  const w = field('weight');
  if (w) parts.push('หนัก ' + w);
  const thr = field('throttleNow');
  if (thr) parts.push('throttle ' + (thr === 'on' ? 'เปิด' : 'ปิด'));
  if (err) parts.push(err.slice(0, 60));
  return parts.filter(Boolean).join(' · ') || text.slice(0, 90);
}

function statusInfo(slot) {
  if (slot.sleeping) return 'หลับอยู่';
  if (slot.error) return 'โหลดไม่สำเร็จ';
  if (slot.unresponsive) return 'ตอบสนองช้า…';
  if (slot.loading) return 'กำลังโหลด…';
  return 'ออนไลน์';
}

/* ------------------------------------------------------------------ */
/* วาดสถานะ                                                            */
/* ------------------------------------------------------------------ */

function updateSleepText(index) {
  const slot = state.slots[index];
  const dom = els.slots[index];
  if (!slot || !dom || !slot.sleeping) return;
  const text = formatDuration(Date.now() - (slot.sleepingSince || Date.now()));
  dom.sleepTime.textContent = text;
  if (dom.sleepTagText) dom.sleepTagText.textContent = text;
}

// ปุ่มสถานะจอบนแถบบน: ไอคอน + ข้อความ (ออนไลน์ / หลับนับเวลา / ปิดอยู่)
function screenChipInfo(index) {
  const slot = state.slots[index] || {};
  if (state.closed[index]) return { cls: 'off', text: 'ปิดอยู่', icon: '#i-power' };
  if (slot.error) return { cls: 'error', text: 'มีปัญหา', icon: '#i-alert' };
  if (slot.sleeping || state.hidden[index]) {
    const since = Number(slot.sleepingSince) || 0;
    return { cls: 'sleeping', text: since ? `หลับ ${formatDuration(Date.now() - since)}` : 'หลับ', icon: '#i-moon' };
  }
  if (slot.unresponsive) return { cls: 'loading', text: 'ตอบสนองช้า', icon: '#i-sun' };
  if (slot.loading) return { cls: 'loading', text: 'กำลังโหลด', icon: '#i-sun' };
  return { cls: 'online', text: 'ออนไลน์', icon: '#i-sun' };
}

function renderScreenChip(index) {
  const chip = els.screenChips[index];
  if (!chip) return;
  const info = screenChipInfo(index);
  const isClosed = Boolean(state.closed[index]);
  const isHidden = Boolean(state.hidden[index]);
  // จอที่ปิดอยู่ไม่ต้องมีชิบค้างบนแถบหัว (เปิดจอใหม่แล้วชิบกลับมาเอง)
  chip.hidden = isClosed;
  chip.classList.toggle('active', !isHidden && !isClosed);
  for (const name of ['is-online', 'is-loading', 'is-sleeping', 'is-error', 'is-off']) chip.classList.remove(name);
  chip.classList.add(`is-${info.cls}`);
  const label = chip.querySelector('[data-role="chip-status"]');
  if (label) label.textContent = info.text;
  chip.title = isClosed
    ? `เปิดจอ #${index + 1}`
    : info.cls === 'sleeping'
      ? `ปลุกจอ #${index + 1} (หลับอยู่)`
      : `หลับจอ #${index + 1} (ซ่อน + ลดงานเบื้องหลัง)`;
  const icon = chip.querySelector('use');
  if (icon) icon.setAttribute('href', info.icon);
}

function slotRamSplitText(slot) {
  if (!slot.ram) return 'ยังไม่มีข้อมูล RAM';
  return 'หน้าเกม ' + formatMb(slot.ramOwn) + ' MB + ส่วนแบ่ง GPU/utility ' + formatMb(slot.ramShared) + ' MB'
    + ' (' + (slot.ramProcesses || 1) + ' process ของจอ)';
}

function paintSlotRam(dom, slot) {
  if (!dom || !dom.ram) return;
  dom.ram.textContent = `RAM ${slot.ram ? formatMb(slot.ram) : '–'} MB`;
  const own = Number(slot.ramOwn || 0);
  const high = own >= 2600;
  const tier = slot.ramTier
    || (own >= 4200 ? 'critical' : own >= 3400 ? 'high' : high ? 'warn' : '');
  dom.ram.classList.toggle('is-high', high);
  dom.ram.classList.toggle('is-critical', tier === 'critical');
  dom.ram.title = high
    ? 'RAM ของจอนี้สูงมาก — ' + slotRamSplitText(slot) + ' · ถ้าเกมสะดุด ให้หลับหรือปิดจอนี้แล้วเปิดใหม่เพื่อคืนแรม'
    : 'RAM ของจอนี้ = ' + slotRamSplitText(slot);
}

function renderSlot(index) {
  const slot = state.slots[index];
  const dom = els.slots[index];
  if (!slot || !dom) return;

  dom.root.classList.toggle('is-sleeping', Boolean(slot.sleeping));
  const isHidden = Boolean(state.hidden[index]);
  dom.root.classList.toggle('is-hidden', isHidden);
  dom.root.classList.toggle('is-error', Boolean(slot.error));
  dom.root.classList.toggle('is-loading', Boolean(slot.loading) && !slot.sleeping && !slot.error);
  dom.root.classList.toggle('is-ready', !slot.loading && !slot.error && !slot.sleeping);
  dom.root.classList.toggle('is-unresponsive', Boolean(slot.unresponsive) && !slot.error && !slot.sleeping);

  dom.statusText.textContent = statusInfo(slot);
  paintSlotRam(dom, slot);

  renderScreenChip(index);

  const effectivelyMuted = Boolean(slot.sleeping || slot.muted);
  if (dom.muteIcon) {
    dom.muteIcon.setAttribute('href', effectivelyMuted ? '#i-volume-x' : '#i-volume');
  }
  dom.mute.title = slot.sleeping
    ? 'โหมดหลับปิดเสียงอัตโนมัติ'
    : slot.muted
      ? 'เปิดเสียง'
      : 'ปิดเสียง';
  dom.mute.disabled = Boolean(slot.sleeping);

  dom.reload.disabled = Boolean(slot.sleeping);

  // ปุ่มหลับถูกเอาออกจากแถบหัวจอแล้ว — การซ่อนจอคือการหลับ
  if (dom.sleep) {
    if (dom.sleepIcon) dom.sleepIcon.setAttribute('href', slot.sleeping ? '#i-sun' : '#i-moon');
    if (dom.sleepLabel) dom.sleepLabel.textContent = slot.sleeping ? 'ปลุก' : 'หลับ';
    dom.sleep.title = slot.sleeping ? 'ปลุกจอนี้' : 'หลับจอนี้และลดงานเบื้องหลัง (ตัวจับเวลาเกมอาจช้าลง)';
  }

  dom.sleepTag.hidden = !slot.sleeping;
  dom.sleepOverlay.hidden = !slot.sleeping;
  dom.errorOverlay.hidden = !slot.error;

  if (slot.error) {
    dom.errorMsg.textContent = slot.error.description || 'ไม่สามารถเชื่อมต่อกับเซิร์ฟเวอร์เกมได้';
    dom.errorCode.textContent = slot.error.code ? `รหัส: ${slot.error.code}` : '';
  }

  updateSleepText(index);
}

function renderTopbar() {
  if (els.version) els.version.textContent = `v${state.version || '1.0.0'}`;
  if (els.footerVersion) els.footerVersion.textContent = `v${state.version || '1.0.0'}`;
  els.ramTotal.textContent = state.totalRam ? formatMb(state.totalRam) : '–';

  renderUpdateButton();
  renderWorkspaceTabs();
}

const TOOL_LABELS = { wiki: 'วิกิเกม', planner: 'จำลองบิ้ว', manual: 'คู่มือ by JAMESMER', help: 'คู่มือการใช้งาน', telemetry: 'เทเลเมทรี', pricebook: 'สมุดราคาตลาด', lab: 'แล็บ 1', lab2: 'แล็บ 2', lab3: 'แล็บ 3' };

function renderWorkspaceTabs() {
  const root = els.workspaceTabs;
  if (!root) return;
  const tabs = [];
  // จอเกม: แท็บอยู่ที่เดิม (ไม่เลื่อนไปหลัง) — สถานะหลับ/ตื่นแสดงด้วยข้อความ/สไตล์
  for (let index = 0; index < state.closed.length; index += 1) {
    if (state.closed[index]) continue;
    const slot = state.slots[index];
    const sleeping = Boolean(state.hidden[index] || (slot && slot.sleeping));
    tabs.push({ id: `game${index + 1}`, label: `จอ #${index + 1}`, closable: true, sleeping });
  }
  // แท็บเครื่องมือแสดงตาม state.tools (renderer-owned) เท่านั้น
  // เพื่อไม่ให้ main ส่ง workspace:state ที่ค้าง (stale) ทำให้แท็บกลับมาหลังกด ×
  // แท็บเครื่องมือต้องอยู่ตราบใดที่เครื่องมือยังเปิดอยู่จริง (opened) ไม่ใช่แค่กำลังแสดง (visible)
  // ซ่อนด้วยปุ่มย่อหน้าต่างต้องไม่ทำให้แท็บหาย เพราะผู้ใช้กลับมาเปิดจากแท็บนั้นได้
  const anyToolOpen = Object.values(state.tools).some(Boolean)
    || (Array.isArray(state.openTools) && state.openTools.some((name) => TOOL_KEYS.includes(name)));
  if (anyToolOpen) {
    tabs.push({ id: 'tools', label: '⚙ เครื่องมือ', closable: true, sleeping: false });
  }
  const order = state.tabOrder;
  tabs.sort((a, b) => {
    const ia = order.indexOf(a.id);
    const ib = order.indexOf(b.id);
    return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib);
  });
  root.replaceChildren(...tabs.map((tab) => {
    const toolOpen = Object.entries(state.tools).some(([name, open]) => open && (state.detachedTools[name] || name === state.selectedTool));
    let isActive;
    if (tab.id.startsWith('game')) {
      const idx = Number(tab.id.slice(4)) - 1;
      const slot = state.slots[idx];
      const sleeping = Boolean(tab.sleeping || state.hidden[idx] || (slot && slot.sleeping));
      const awakeCount = tabs.filter((t) => t.id.startsWith('game') && !t.sleeping).length;
      isActive = !sleeping && !toolOpen && (state.workspace === tab.id || (state.workspace === 'games' && awakeCount === 1));
    } else if (tab.id === 'tools') {
      isActive = Object.values(state.tools).some(Boolean);
    } else {
      isActive = Boolean(state.tools[tab.id]) && (state.detachedTools[tab.id] || state.selectedTool === tab.id);
    }
    const item = document.createElement('div');
    item.className = 'ws-tab' + (isActive ? ' is-active' : '') + (tab.sleeping ? ' is-sleeping' : '') + (tab.id === 'tools' ? ' is-tool' : '');
    item.dataset.tabId = tab.id;
    item.draggable = true;
    item.setAttribute('role', 'button');
    item.setAttribute('tabindex', '0');
    item.setAttribute('aria-pressed', isActive ? 'true' : 'false');
    if (tab.sleeping) {
      const dot = document.createElement('span');
      dot.className = 'ws-tab-dot is-sleeping';
      item.append(dot);
    } else {
      const dot = document.createElement('span');
      dot.className = 'ws-tab-dot' + (tab.id === 'tools' ? ' is-tool' : ' is-awake');
      item.append(dot);
    }
    const label = document.createElement('span');
    label.textContent = tab.label;
    item.append(label);
    // ปุ่ม หลับ (เฉพาะแท็บจอเกม) — อยู่ซ้ายของกากบาท
    if (tab.id.startsWith('game')) {
      const idx = Number(tab.id.slice(4)) - 1;
      const sleepBtn = document.createElement('button');
      sleepBtn.type = 'button';
      sleepBtn.className = 'ws-tab-sleep' + (tab.sleeping ? ' is-sleeping' : ' is-awake');
      sleepBtn.dataset.tabSleep = tab.id;
      sleepBtn.setAttribute('aria-label', tab.sleeping ? `ปลุกจอ #${idx + 1}` : `หลับจอ #${idx + 1}`);
      const defIcon = document.createElement('span');
      defIcon.className = 'ws-tab-sleep-default';
      defIcon.textContent = tab.sleeping ? '☾' : '☀';
      const hovIcon = document.createElement('span');
      hovIcon.className = 'ws-tab-sleep-hover';
      hovIcon.textContent = tab.sleeping ? '☀' : '☾';
      sleepBtn.append(defIcon, hovIcon);
      item.append(sleepBtn);
    }
    if (tab.closable) {
      const close = document.createElement('button');
      close.type = 'button';
      close.className = 'ws-tab-close';
      close.dataset.tabClose = tab.id;
      close.setAttribute('aria-label', `ปิด ${tab.label}`);
      close.textContent = '✕';
      item.append(close);
    }
    const activate = () => {
      if (tab.id.startsWith('game')) {
        const idx = Number(tab.id.slice(4)) - 1;
        if (!Number.isInteger(idx) || idx < 0) return;
        const slot = state.slots[idx];
        const sleeping = Boolean(state.hidden[idx] || (slot && slot.sleeping));
        if (sleeping) {
          state.hidden[idx] = false;
          state.closed[idx] = false;
          if (state.slots[idx]) state.slots[idx].sleeping = false;
          bridge.slotAction(idx, 'wake');
          // ปลุกแล้วต้องคงมุมมองรวม (games) เพื่อให้จออื่นที่เปิดอยู่ยังเห็นได้
          // ไม่ใช่สลับไปจอเดียว (gameN) ซึ่งทำให้จออื่นหาย
          state.workspace = 'games';
          els.slotsRoot.hidden = false;
          els.toolHost.hidden = true;
          bridge.activateWorkspace('games');
          setTimeout(() => { try { scheduleLayout(); } catch {} }, 120);
        } else {
          // แท็บ = นำจอนั้นมาบนสุด (ไม่ซ่อน) — ซ่อนทำผ่านปุ่ม หลับ บนหัวจอ
          state.frontWindow = idx;
          if (state.workspace !== 'games' && state.workspace !== 'free') {
            state.workspace = 'games';
            els.slotsRoot.hidden = false;
            els.toolHost.hidden = true;
            bridge.activateWorkspace('games');
          }
          focusGameWindow(idx);
        }
        syncScreens();
        return;
      }
      if (tab.id === 'tools') {
        const anyVisible = Object.values(state.tools).some(Boolean);
        if (anyVisible) {
          // นำเครื่องมือที่เปิดอยู่มาบนสุด (ไม่ซ่อน) — ซ่อนทำผ่านปุ่ม หลับ บนหัวหน้าต่าง
          const front = state.frontTool && state.tools[state.frontTool] ? state.frontTool
            : (Object.keys(state.tools).find((n) => state.tools[n]) || null);
          if (front) {
            state.frontTool = front;
            state.frontWindow = -1;
            applyWindowZ();
            bridge.focusTool(front);
          }
        } else {
          const target = state.selectedTool && Array.isArray(state.openTools) && state.openTools.includes(state.selectedTool)
            ? state.selectedTool
            : (Array.isArray(state.openTools) ? state.openTools.find((n) => TOOL_KEYS.includes(n)) : null);
          if (target) {
            for (const other of TOOL_KEYS) if (other !== target && !state.detachedTools[other]) state.tools[other] = false;
            state.tools[target] = true;
            state.selectedTool = target;
            bridge.setToolVisible(target, true);
          }
        }
        renderToolWindows();
        updateToolsButton();
        saveUi();
        return;
      }
      selectToolTab(tab.id);
    };
    item.addEventListener('click', (event) => {
      const sleepTarget = event.target.closest('[data-tab-sleep]');
      if (sleepTarget) {
          event.stopPropagation();
          const sleepId = sleepTarget.dataset.tabSleep;
          if (sleepId && sleepId.startsWith('game')) {
            const idx = Number(sleepId.slice(4)) - 1;
            if (Number.isInteger(idx) && idx >= 0) {
              const slot = state.slots[idx];
              const sleeping = Boolean(state.hidden[idx] || (slot && slot.sleeping));
              if (sleeping) {
                state.hidden[idx] = false;
                state.closed[idx] = false;
                if (state.slots[idx]) state.slots[idx].sleeping = false;
                bridge.slotAction(idx, 'wake');
                state.workspace = 'games';
                els.slotsRoot.hidden = false;
                els.toolHost.hidden = true;
                bridge.activateWorkspace('games');
                showToast(`ปลุกจอ #${idx + 1} แล้ว`, 'success', 1200);
              } else {
                state.hidden[idx] = true;
                state.closed[idx] = false;
                if (state.slots[idx]) state.slots[idx].sleeping = true;
                bridge.slotAction(idx, 'hide');
                if (state.workspace === `game${idx + 1}`) bridge.activateWorkspace('games');
                showToast(`หลับจอ #${idx + 1} แล้ว`, 'info', 1200);
              }
              setTimeout(() => { try { scheduleLayout(); } catch {} }, 120);
              syncScreens();
            }
          }
          return;
        }
      const closeTarget = event.target.closest('[data-tab-close]');
      if (closeTarget) {
        event.stopPropagation();
        const closeId = closeTarget.dataset.tabClose;
        if (closeId === 'tools') {
          closeAllTools();
          return;
        }

        if (closeId && closeId.startsWith('game')) {
          const idx = Number(closeId.slice(4)) - 1;
          if (Number.isInteger(idx) && idx >= 0) {
            state.closed[idx] = true;
            state.hidden[idx] = false;
            bridge.slotAction(idx, 'close');
            syncScreens();
          }
        }
        return;
      }
      activate();
    });
    item.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        const closeTarget = event.target.closest('[data-tab-close]');
        if (!closeTarget) activate();
      }
    });
    item.addEventListener('dragstart', (event) => {
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', tab.id);
      item.classList.add('dragging');
    });
    item.addEventListener('dragend', () => {
      item.classList.remove('dragging');
      document.querySelectorAll('.ws-tab.drag-over').forEach((el) => el.classList.remove('drag-over'));
    });
    item.addEventListener('dragover', (event) => {
      event.preventDefault();
      event.dataTransfer.dropEffect = 'move';
      item.classList.add('drag-over');
    });
    item.addEventListener('dragleave', () => item.classList.remove('drag-over'));
    item.addEventListener('drop', (event) => {
      event.preventDefault();
      item.classList.remove('drag-over');
      const draggedId = event.dataTransfer.getData('text/plain');
      if (draggedId && draggedId !== tab.id) reorderTab(draggedId, tab.id);
    });
    return item;
  }));
  // ปุ่ม + เพิ่มจอ (เหมือนแท็บเว็บจริง)
  const plusBtn = document.createElement('button');
  plusBtn.type = 'button';
  plusBtn.className = 'ws-tab ws-tab-add';
  plusBtn.textContent = '+';
  plusBtn.title = openScreenCount() >= SLOT_COUNT ? `เปิดครบ ${SLOT_COUNT} จอแล้ว` : `เพิ่มจอ (${openScreenCount() + 1} จาก ${SLOT_COUNT})`;
  plusBtn.disabled = openScreenCount() >= SLOT_COUNT;
  plusBtn.addEventListener('click', () => {
    if (openScreenCount() < SLOT_COUNT) setScreenCount(openScreenCount() + 1);
  });
  root.appendChild(plusBtn);
  renderEmptyState();
}

function reorderTab(draggedId, targetId) {
  const current = [];
  const seen = new Set();
  const push = (id) => { if (id && !seen.has(id)) { seen.add(id); current.push(id); } };
  for (const id of state.tabOrder) push(id);
  for (let index = 0; index < state.closed.length; index += 1) {
    if (state.closed[index]) continue;
    push(`game${index + 1}`);
  }
  if (Object.values(state.tools).some(Boolean)) push('tools');
  const from = current.indexOf(draggedId);
  const to = current.indexOf(targetId);
  if (from < 0 || to < 0) return;
  current.splice(from, 1);
  current.splice(to, 0, draggedId);
  state.tabOrder = current;
  saveUi();
  renderWorkspaceTabs();
}

function renderPower(index) {
  const card = document.querySelector(`[data-night-slot="${index}"]`);
  if (!card) return;
  const block = card.querySelector('[data-night-power]');
  if (!block) return;
  const slot = state.slots[index];
  const scanning = !(state.night && state.night.powerScan === false);
  // MR.Camp กำลังทำงาน = OCR อัตโนมัติถูกพัก: ให้เห็นข้อมูลของ MR.Camp แทน
  const helperActive = state.slots.some((other, i) => other && !state.closed[i] && other.helperRunning);
  // ใช้ OCR อยู่ = แสดงการ์ดนี้ (รอผลลัพธ์ได้); ปิด OCR / MR.Camp ทำงาน / จอมีปัญหา = ไม่แสดง
  if (!scanning || helperActive || state.closed[index] || (slot && slot.error)) {
    block.hidden = true;
    return;
  }
  block.hidden = false;
  const entry = state.power[index];
  const data = entry && entry.data;
  const put = (selector, text) => {
    const element = card.querySelector(selector);
    if (element) element.textContent = text;
  };
  // ยังไม่มีข้อมูล OCR = ไม่ได้ใช้ OCR กับจอนี้ จึงไม่ต้องแสดงการ์ดว่าง
  if (!data) {
    block.hidden = true;
    return;
  }
  put('[data-power-name]', data.name ? `${data.name}${data.level ? ` · Lv ${data.level}` : ''}` : 'โหมดประหยัดพลังงาน');
  put('[data-power-auto]', data.autoText || '—');
  const autoElement = card.querySelector('[data-power-auto]');
  const stopped = data.autoKind ? data.autoKind === 'stopped' : Boolean(data.autoText) && !data.farming;
  if (autoElement) autoElement.classList.toggle('is-bad', stopped);
  put('[data-power-hp]', data.hp ? `${data.hp.cur}/${data.hp.max}` : '–');
  put('[data-power-sp]', data.sp ? `${data.sp.cur}/${data.sp.max}` : '–');
  put('[data-power-exp]', data.expPercent == null ? '–' : `${data.expPercent}%${data.expGain ? ` (+${data.expGain}%)` : ''}`);
  const potions = [];
  if (data.potionRed != null) potions.push(`แดง ${data.potionRed}`);
  if (data.potionBlue != null) potions.push(`ฟ้า ${data.potionBlue}`);
  put('[data-power-pot]', potions.join(' · ') || '–');
  const meta = card.querySelector('[data-power-ocr]');
  if (meta) {
    const at = entry && entry.at ? new Date(entry.at) : null;
    const engine = data.engine === 'online'
      ? `Typhoon OCR${data.engineModel ? ` (${data.engineModel})` : ''}`
      : 'OCR ในเครื่อง';
    meta.hidden = !at;
    meta.textContent = at ? `อ่านล่าสุด ${at.toLocaleTimeString('th-TH', { hour12: false })} · ${engine}` : '';
  }
  const stay = card.querySelector('[data-power-stay]');
  if (stay) {
    stay.hidden = !data.stayText;
    stay.textContent = data.stayText ? `อยู่ในโหมดนี้ ${data.stayText}` : '';
  }
}

function renderAllPower() {
  state.power.forEach((_entry, index) => renderPower(index));
}

function renderHelper(index, slot) {
  const card = document.querySelector(`[data-night-slot="${index}"]`);
  if (!card) return;
  const block = card.querySelector('[data-night-helper]');
  if (!block) return;
  const history = Array.isArray(slot.helperHistory) ? slot.helperHistory : [];
  // ไม่ได้ใช้ MR.Camp และไม่เคยมีประวัติ = ไม่ต้องแสดงการ์ด
  if (!slot.helperRunning && !history.length) {
    block.hidden = true;
    return;
  }
  block.hidden = false;
  const status = card.querySelector('[data-night-helper-status]');
  if (status) {
    status.textContent = slot.helperRunning ? 'กำลังทำงาน' : 'หยุด';
    status.classList.toggle('is-bad', !slot.helperRunning);
  }
  const cpuEl = card.querySelector('[data-night-cpu]');
  if (cpuEl) cpuEl.textContent = `CPU ${slot.cpu ? formatCpu(slot.cpu) : '–'}%`;
  const thrEl = card.querySelector('[data-night-throttle]');
  if (thrEl) {
    thrEl.textContent = slot.throttled ? 'throttle เปิด' : 'throttle ปิด';
    thrEl.classList.toggle('is-on', Boolean(slot.throttled));
  }
  const ramEl = card.querySelector('[data-night-helper-ram]');
  if (ramEl) ramEl.textContent = `RAM ${slot.ram ? formatMb(slot.ram) : '–'} MB`;
  const debugBlock = card.querySelector('[data-night-helper-debug]');
  const debugText = card.querySelector('[data-night-helper-debug-text]');
  const debugLine = slot.helperDebug || '';
  if (debugBlock) debugBlock.hidden = !debugLine;
  if (debugText) {
    debugText.textContent = shortHelperDebug(debugLine);
    debugText.title = debugLine;
  }
  const list = card.querySelector('[data-night-helper-history]');
  if (!list) return;
  if (!history.length) {
    const empty = document.createElement('li');
    empty.className = 'night-helper-empty';
    empty.textContent = 'ยังไม่มีประวัติ — MR.Camp จะบันทึกเมื่อทำงาน';
    list.replaceChildren(empty);
    return;
  }
  // Night Mode: โชว์แค่ 2 เหตุการณ์ล่าสุด ให้เห็นสถานะโดยไม่ทำให้การ์ดรก
  list.replaceChildren(...history.slice(0, 2).map((entry) => {
    const item = document.createElement('li');
    const time = document.createElement('time');
    const at = entry && entry.at ? new Date(entry.at) : null;
    time.textContent = at ? at.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', hour12: false }) : '';
    const text = document.createElement('span');
    text.textContent = String(entry && entry.message || '');
    text.title = String(entry && entry.message || '');
    item.append(time, text);
    return item;
  }));
}

// Night Mode: ซ่อนหน้าต่างเกม/เครื่องมือ หยุด animation แล้วแสดงสรุปสถานะแทน
function formatCompact(value) {
  const n = Number(value) || 0;
  if (Math.abs(n) >= 1e9) return `${(n / 1e9).toFixed(1)}B`;
  if (Math.abs(n) >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
  if (Math.abs(n) >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
  return String(Math.round(n));
}

function escapeText(value) {
  return String(value).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

// สถิติต่อจอในการ์ด Night Mode (มาจากเทเลเมทรี ไม่ใช้ OCR ไม่สร้างหน้าต่างใหม่)
function renderNightStats(index) {
  const card = document.querySelector(`[data-night-slot="${index}"]`);
  if (!card) return;
  const host = card.querySelector('[data-night-stats]');
  if (!host) return;
  const stats = state.nightStats[index];
  if (!stats || !stats.name) {
    host.hidden = true;
    host.textContent = '';
    return;
  }
  const hpPct = stats.maxHp > 0 ? Math.max(0, Math.min(100, Math.round((stats.hp / stats.maxHp) * 100))) : 0;
  const spPct = stats.maxSp > 0 ? Math.max(0, Math.min(100, Math.round((stats.sp / stats.maxSp) * 100))) : 0;
  const meta = [stats.name, stats.mapName, stats.channelId ? `CH ${stats.channelId}` : '', stats.jobName].filter(Boolean).join(' · ');
  // snapshot เบา: ข้อมูล realtime + % EXP สำหรับ Night Mode
  const xpBar = Number.isFinite(stats.xpPct) ? Math.max(0, Math.min(100, stats.xpPct)) : null;
  const jobXpBar = Number.isFinite(stats.jobXpPct) ? Math.max(0, Math.min(100, stats.jobXpPct)) : null;
  const cells = [
    { k: 'Level', v: `${stats.lv || '?'}`, sub: stats.lvMax ? `/${stats.lvMax}` : '' },
    { k: 'Job', v: `${stats.jobLv || '?'}`, sub: stats.jobMax ? `/${stats.jobMax}` : '' },
    { k: 'HP', v: formatCompact(stats.hp), sub: `/${formatCompact(stats.maxHp)}`, bar: hpPct },
    { k: 'SP', v: formatCompact(stats.sp), sub: `/${formatCompact(stats.maxSp)}`, bar: spPct },
    { k: 'EXP Lv', v: xpBar === null ? '–' : `${Math.round(xpBar)}%`, sub: '', bar: xpBar },
    { k: 'EXP Job', v: jobXpBar === null ? '–' : `${Math.round(jobXpBar)}%`, sub: '', bar: jobXpBar }
  ];
  host.hidden = false;
  host.innerHTML = (meta ? `<div class="night-stats-head">${escapeText(meta)}</div>` : '') + cells.map((cell) => `
    <div class="night-stat-cell">
      <span class="night-stat-k">${cell.k}</span>
      <b class="night-stat-v${cell.tone ? ` is-${cell.tone}` : ''}">${cell.v}${cell.sub ? `<small>${cell.sub}</small>` : ''}</b>
      ${typeof cell.bar === 'number' ? `<span class="night-stat-bar"><i style="width:${cell.bar}%"></i></span>` : ''}
    </div>`).join('');
}

async function loadTelemetryCapture() {
  try {
    const data = await bridge.telemetryCaptureGet();
    if (data && typeof data === 'object') state.telemetryCapture = data;
  } catch { /* ignore */ }
  updateTelemetryCaptureButtons();
}

function updateTelemetryCaptureButtons() {
  document.querySelectorAll('.night-capture-btn').forEach((btn) => {
    const card = btn.closest('[data-night-slot]');
    const index = card ? Number(card.getAttribute('data-night-slot')) : NaN;
    const on = Number.isFinite(index) ? (state.telemetryCapture[index] === true) : false;
    btn.classList.toggle('is-on', on);
    btn.textContent = on ? '📊 เปิดอยู่' : '📊 เทเลเมทรี';
    btn.title = on
      ? 'กำลังจับข้อมูลเทเลเมทรี — กดเพื่อปิด (สถิติจะหยุดอัปเดต)'
      : 'ยังไม่ได้จับข้อมูล — กดเพื่อเปิด (Level/HP/EXP/DPS/เงิน จะขึ้นในการ์ด)';
  });
}

// คลิกปุ่มเปิด/ปิดเทเลเมทรีในการ์ด Night Mode
document.addEventListener('click', async (event) => {
  const btn = event.target && event.target.closest ? event.target.closest('.night-capture-btn') : null;
  if (!btn) return;
  const card = btn.closest('[data-night-slot]');
  const index = card ? Number(card.getAttribute('data-night-slot')) : NaN;
  if (!Number.isFinite(index)) return;
  const next = !(state.telemetryCapture[index] === true);
  btn.disabled = true;
  try {
    const res = await bridge.telemetryCaptureSet(index, next);
    if (res && res.ok) {
      state.telemetryCapture[index] = next;
      if (next) showToast(`เปิดเทเลเมทรี จอ #${index + 1} แล้ว — สถิติจะขึ้นในการ์ด`, 'info');
      else showToast(`ปิดเทเลเมทรี จอ #${index + 1} แล้ว`, 'info');
    } else {
      showToast((res && res.message) || 'ตั้งค่าเทเลเมทรีไม่สำเร็จ', 'error');
    }
  } catch {
    showToast('ตั้งค่าเทเลเมทรีไม่สำเร็จ', 'error');
  } finally {
    btn.disabled = false;
    updateTelemetryCaptureButtons();
    if (state.night.active) renderNight();
  }
});

function renderNight() {
  const night = state.night || { active: false, throttle: false };
  document.body.classList.toggle('night-mode', Boolean(night.active));
  if (els.nightPanel) els.nightPanel.hidden = !night.active;
  if (els.nightButton) els.nightButton.classList.toggle('is-on', Boolean(night.active));
  if (els.nightLabel) els.nightLabel.textContent = night.active ? 'ออกจาก Night Mode' : 'Night Mode';
  if (els.nightIcon) els.nightIcon.setAttribute('href', night.active ? '#i-sun' : '#i-moon');
  if (els.nightToggle) {
    els.nightToggle.checked = Boolean(night.throttle);
    els.nightToggle.disabled = !night.active;
  }
  if (els.nightThrottleOff) {
    els.nightThrottleOff.disabled = !night.throttle;
    els.nightThrottleOff.textContent = night.throttle ? 'ปิดทันที (Ctrl+Alt+T)' : 'throttle ปิดอยู่';
  }
  const anyThrottled = state.slots.some((slot) => slot && slot.throttled);
  const globalThr = document.querySelector('[data-night-throttle-global]');
  if (globalThr) {
    const setting = Boolean(night.throttle);
    globalThr.textContent = !setting
      ? 'throttle ปิดอยู่ (ตั้งค่าปิด)'
      : anyThrottled
        ? 'throttle เปิดอยู่ตอนนี้ (AUTO ฟาร์ม)'
        : 'throttle รอเปิดตอน AUTO ฟาร์ม';
    globalThr.classList.toggle('is-on', Boolean(anyThrottled));
  }
  const helperActive = state.slots.some((slot, index) =>
    slot && !state.closed[index] && slot.helperRunning);
  if (els.nightPowerScan) {
    els.nightPowerScan.checked = night.powerScan !== false;
    els.nightPowerScan.disabled = !night.active || helperActive;
    els.nightPowerScan.title = helperActive
      ? 'MR.Camp กำลังทำงานอยู่ — OCR อัตโนมัติปิดชั่วคราว'
      : 'ปิด = ไม่จับภาพและไม่ OCR เลย';
  }
  renderEmptyState();
  if (night.active && Object.keys(state.telemetryCapture).length === 0) loadTelemetryCapture();
  if (!night.active) return;

  // แสดงการ์ดเฉพาะจอที่เปิดอยู่ (เปิด 1 จอ = 1 การ์ด, 2 = 2, 3 = 3)
  const openCount = state.closed.reduce((total, closed) => total + (closed ? 0 : 1), 0);
  const grid = document.querySelector('.night-slots');
  if (grid) grid.style.setProperty('--night-cols', String(Math.max(1, openCount)));
  if (els.nightCard) {
    els.nightCard.style.width = `min(${openCount >= 3 ? 1040 : openCount === 2 ? 820 : 560}px, 100%)`;
  }

  state.slots.forEach((slot, index) => {
    const card = document.querySelector(`[data-night-slot="${index}"]`);
    if (!card) return;
    card.hidden = Boolean(state.closed[index]);
    if (card.hidden) return;
    const name = card.querySelector('[data-night-name]');
    const status = card.querySelector('[data-night-status]');
    const ram = card.querySelector('[data-night-ram]');
    if (name) name.textContent = state.names[index];
    if (status) {
      status.textContent = state.closed[index]
        ? 'ปิดอยู่'
        : slot.error
          ? 'มีปัญหา'
          : slot.sleeping
            ? 'หลับ'
            : slot.loading
              ? 'กำลังโหลด…'
              : 'ออนไลน์';
      status.title = slot.error ? (slot.error.description || slot.error.code || '') : '';
      status.classList.toggle('is-bad', Boolean(slot.error));
    }
    if (ram) ram.textContent = `RAM ${slot.ram ? formatMb(slot.ram) : '–'} MB · CPU ${slot.cpu ? formatCpu(slot.cpu) : '–'}%`;
    renderPower(index);
    renderHelper(index, slot);
    renderNightStats(index);
    const emptyInfo = card.querySelector('[data-night-empty]');
    if (emptyInfo) {
      const hasTelemetry = card.querySelector('[data-night-stats]') && !card.querySelector('[data-night-stats]').hidden;
      const hasPower = card.querySelector('[data-night-power]') && !card.querySelector('[data-night-power]').hidden;
      const hasHelper = card.querySelector('[data-night-helper]') && !card.querySelector('[data-night-helper]').hidden;
      emptyInfo.hidden = hasTelemetry || hasPower || hasHelper;
    }
  });
  updateTelemetryCaptureButtons();

  if (els.nightNote) {
    els.nightNote.textContent = helperActive
      ? 'MR.Camp กำลังทำงาน · OCR อัตโนมัติปิดชั่วคราว · RAM อัปเดตทุก 30 วิ'
      : night.powerScan === false
        ? 'OCR ปิดอยู่ · RAM อัปเดตทุก 30 วิ'
        : 'OCR ทุก 5 นาทีทีละจอ · RAM อัปเดตทุก 30 วิ';
    els.nightNote.title = night.throttle
      ? 'ลดงานเบื้องหลังเปิดอยู่ · เกมไม่รีโหลด · ถ้าเกมสะดุดให้กด “ปิดทันที” หรือ Ctrl+Alt+T'
      : 'ลดงานเบื้องหลังปิดอยู่ · เกมและเซสชันทำงานปกติ · เกมไม่รีโหลด';
  }
}

function renderUpdateButton() {
  const update = state.update;
  const busy = update.status === 'checking' || update.status === 'downloading';
  els.checkUpdate.disabled = busy;
  els.checkUpdate.classList.toggle('is-busy', busy);
  els.checkUpdate.classList.toggle('is-ready', update.status === 'downloaded');

  const version = `V ${state.version || '1.0.0'}`;
  let label = version;
  if (update.status === 'checking') label = 'กำลังตรวจสอบ…';
  else if (update.status === 'available') label = `อัปเดต v${update.availableVersion || ''}`.trim();
  else if (update.status === 'downloading') label = `ดาวน์โหลด ${Math.round(update.percent || 0)}%`;
  else if (update.status === 'downloaded') label = 'ติดตั้งอัปเดต';
  else if (update.status === 'not-available') label = `${version} ล่าสุดแล้ว`;
  else if (update.status === 'error') label = 'อัปเดตไม่สำเร็จ';
  else if (update.status === 'dev') label = 'โหมดพัฒนา';
  else if (update.status === 'disabled') label = 'ยังไม่ตั้งค่าอัปเดต';

  els.updateLabel.textContent = label;
  els.checkUpdate.title =
    update.status === 'downloaded'
      ? 'รีสตาร์ทและติดตั้งอัปเดต'
      : update.status === 'error'
        ? update.message || 'ตรวจสอบอัปเดตไม่สำเร็จ'
        : label;
}

function renderUpdate() {
  if (state.update.status !== state.lastUpdateStatus) {
    state.lastUpdateStatus = state.update.status;
  }
  renderUpdateButton();
}

function renderAll() {
  renderNight();
  renderTopbar();
  renderUpdate();
  renderSlot(0);
  renderSlot(1);
  renderEmptyState();
}

function renderBot(bot) {
  if (!bot || !Array.isArray(bot.slots)) return;
  state.bot = bot;
  document.querySelectorAll('[data-bot-panel]').forEach((panel) => {
    const index = Number(panel.dataset.botPanel);
    const slot = bot.slots[index];
    if (!slot) return;
    const status = panel.querySelector('[data-bot-status]');
    const message = panel.querySelector('[data-bot-message]');
    const toggle = panel.querySelector('[data-bot-toggle]');
    const dryRun = panel.querySelector('[data-bot-dry-run]');
    const version = panel.querySelector('.bot-version');
    const windowBar = panel.closest('.slot')?.querySelector('[data-bot-window-bar]');
    if (status) status.textContent = slot.status || 'หยุด';
    if (message) message.textContent = `${slot.message || ''}${slot.gameKind ? ` · ${slot.gameKind}` : ''}`;
    if (toggle) toggle.textContent = slot.enabled ? 'หยุด' : 'เริ่ม';
    if (dryRun) dryRun.checked = Boolean(bot.dryRun);
    if (version) version.textContent = `v${state.version || '1.0.0'}`;
    if (windowBar) {
      const titleStatus = windowBar.querySelector('[data-bot-status]');
      const titleVersion = windowBar.querySelector('.bot-version');
      if (titleStatus) titleStatus.textContent = slot.status || 'หยุด';
      if (titleVersion) titleVersion.textContent = `v${state.version || '1.0.0'}`;
    }
    const mapSelects = panel.querySelectorAll('[data-bot-map-select]');
    if (mapSelects.length) {
      const query = String(panel.querySelector('[data-bot-map-search]')?.value || '').trim().toLocaleLowerCase();
      const maps = (bot.maps || []).filter((map) => `${map.name} ${map.tab || ''}`.toLocaleLowerCase().includes(query));
      for (const mapSelect of mapSelects) {
        const key = mapSelect.dataset.botProp;
        const selected = slot.config && slot.config[key] || '';
        mapSelect.replaceChildren();
        const empty = document.createElement('option');
        empty.value = '';
        empty.textContent = maps.length ? 'เลือกแผนที่' : (bot.maps || []).length ? 'ไม่พบแมพที่ค้นหา' : 'ยังไม่มีข้อมูลแมพ';
        mapSelect.append(empty);
        for (const map of maps) {
          const option = document.createElement('option');
          option.value = map.id;
          option.textContent = map.tab ? `${map.name} · ${map.tab}` : map.name;
          mapSelect.append(option);
        }
        mapSelect.value = selected;
      }
    }
    panel.querySelectorAll('[data-bot-prop]').forEach((control) => {
      const key = control.dataset.botProp;
      if (key === 'mode') return;
      if (document.activeElement === control) return;
      const value = slot.config && slot.config[key];
      if (control.type === 'checkbox') control.checked = Boolean(value);
      else if (value !== undefined) control.value = String(value);
    });
  });
}

function setupBotPanels(panelRoots = Array.from(document.querySelectorAll('[data-bot-panel]'))) {
  panelRoots.forEach((panel) => {
    const index = Number(panel.dataset.botPanel);
    panel.addEventListener('change', async (event) => {
      const control = event.target;
      if (control.matches('[data-bot-dry-run]')) {
        const result = await bridge.botSetDryRun(control.checked);
        renderBot(result);
        return;
      }
      if (!control.matches('[data-bot-prop]') || control.dataset.botProp === 'mode') return;
      const key = control.dataset.botProp;
      const value = control.type === 'checkbox' ? control.checked : control.value;
      renderBot(await bridge.botConfig(index, { [key]: value }));
    });
    panel.querySelector('[data-bot-toggle]').addEventListener('click', async () => renderBot(await bridge.botToggle(index)));
    panel.querySelector('[data-bot-inspect]').addEventListener('click', async () => {
      const result = await bridge.botInspect(index);
      const message = panel.querySelector('[data-bot-message]');
      if (message && result && !result.ok) message.textContent = result.message;
      else if (result && result.ok) renderBot(state.bot);
    });
    panel.querySelector('[data-bot-load-maps]').addEventListener('click', async () => {
      const button = panel.querySelector('[data-bot-load-maps]');
      button.disabled = true;
      try {
        const result = await bridge.botLoadMaps(index);
        const message = panel.querySelector('[data-bot-message]');
        if (message && result && !result.ok) message.textContent = result.message;
      } finally {
        button.disabled = false;
      }
    });
    panel.querySelector('[data-bot-read-weight]').addEventListener('click', async () => {
      const result = await bridge.botReadWeight(index);
      const message = panel.querySelector('[data-bot-message]');
      if (message && result) message.textContent = result.message;
    });
    panel.querySelector('[data-bot-map-search]').addEventListener('input', () => {
      if (state.bot) renderBot(state.bot);
    });
    panel.querySelector('[data-bot-log]').addEventListener('click', async () => {
      document.getElementById('bot-log-content').textContent = await bridge.botLog();
      document.getElementById('bot-log-dialog').showModal();
    });
  });
}

async function initializeHelperPanel() {
  document.body.classList.add('helper-window');
  document.body.dataset.helperSlot = String(helperPanelIndex);
  const panel = document.querySelector(`[data-bot-panel="${helperPanelIndex}"]`);
  const slotRoot = panel && panel.closest('.slot');
  if (!panel || !slotRoot) return;
  panel.open = true;
  setupBotPanels([panel]);
  const closeButton = slotRoot.querySelector('[data-bot-window-close]');
  if (closeButton) closeButton.addEventListener('click', () => bridge.botClosePanel(helperPanelIndex));
  bridge.onBot(renderBot);
  try {
    const initial = await bridge.initial();
    if (initial) {
      state.version = initial.version || '';
      if (initial.bot) renderBot(initial.bot);
    }
  } catch (error) {
    const message = panel.querySelector('[data-bot-message]');
    if (message) message.textContent = 'โหลดสถานะตัวช่วยไม่สำเร็จ';
  }
}

/* ------------------------------------------------------------------ */
/* Layout: บอกตำแหน่งของพื้นที่เกมให้ main process                     */
/* ------------------------------------------------------------------ */

let layoutScheduled = false;
let lastLayoutSignature = '';

function pushLayout() {
  const rects = els.slots.map((dom, index) => {
    if (state.timelineOpen || state.helpOpen) return null;
    const slot = state.slots[index];
    if (TOOL_KEYS.includes(state.workspace)
      || !dom || !slot || state.closed[index] || slot.sleeping || slot.error) return null;
    const rect = dom.host.getBoundingClientRect();
    if (rect.width < 40 || rect.height < 40) return null;
    return { x: rect.left, y: rect.top, width: rect.width, height: rect.height };
  });
  const headers = els.slots.map((dom, index) => {
    if (state.timelineOpen || state.helpOpen) return null;
    // แสดงแถบหัวต่อแม้จอหลับ เพื่อให้กดซ่อน/ขยาย/ปิดได้ระหว่างหลับ
    if (!dom || state.closed[index] || state.hidden[index]) return null;
    const head = dom.root.querySelector('.slot-head');
    const rect = head && head.getBoundingClientRect();
    if (!rect || rect.width < 40 || rect.height < 12) return null;
    return { x: rect.left, y: rect.top, width: rect.width, height: rect.height, name: state.names[index] };
  });
  const toolRects = {};
  const toolHeaders = {};
  if (!state.timelineOpen && !state.helpOpen) {
  for (const [name, content] of Object.entries(els.toolContents)) {
    if (!state.tools[name]) continue;
    const rect = content.getBoundingClientRect();
    const head = els.toolWindows[name].querySelector('[data-tool-drag]');
    const headRect = head && head.getBoundingClientRect();
    if (headRect && headRect.width > 40 && headRect.height > 12) {
      toolHeaders[name] = { x: headRect.left, y: headRect.top, width: headRect.width, height: headRect.height };
    }
    if (rect.width > 40 && rect.height > 40) {
      toolRects[name] = { x: rect.left, y: rect.top, width: rect.width, height: rect.height };
    }
  }
  }
  bridge.setLayout({ slots: rects, headers, tools: toolRects, toolHeaders });
}

function renderWorkspace(workspace) {
  const active = workspace && ['games', 'game1', 'game2', 'game3', 'game4', ...TOOL_KEYS].includes(workspace.active) ? workspace.active : 'games';
  state.workspace = active;
  if (workspace && Array.isArray(workspace.opened)) {
    state.openTools = workspace.opened;
    // sync renderer-owned tool state from main so the tools tab reflects reality
    // "visible" = กำลังแสดงอยู่จริง (ถ้า main ส่งมา) ไม่ใช่แค่มี WebContents ค้างอยู่
    if (Array.isArray(workspace.visible)) {
      for (const name of TOOL_KEYS) state.tools[name] = workspace.visible.includes(name);
    } else {
      state.tools.wiki = workspace.opened.includes('wiki');
      state.tools.planner = workspace.opened.includes('planner');
      state.tools.manual = workspace.opened.includes('manual');
      state.tools.help = workspace.opened.includes('help');
      state.tools.telemetry = workspace.opened.includes('telemetry');
    }
    if (!state.selectedTool && (state.tools.wiki || state.tools.help || state.tools.telemetry)) {
      state.selectedTool = state.tools.wiki ? 'wiki' : (state.tools.help ? 'help' : 'telemetry');
    }
  }
  const gameWorkspace = active === 'games' || /^game[1-4]$/.test(active);
  els.slotsRoot.hidden = !gameWorkspace;
  renderToolWindows();
  applyMode();
  scheduleLayout();
  renderWorkspaceTabs();
  renderEmptyState();
}

function scheduleLayout() {
  if (layoutScheduled) return;
  layoutScheduled = true;
  requestAnimationFrame(() => {
    layoutScheduled = false;
    pushLayout();
  });
}

function saveUi() {
  try {
    localStorage.setItem(
      UI_KEY,
      JSON.stringify({
        slots: SLOT_COUNT,
        names: state.names,
        mode: state.mode,
        muted: state.muted,
        closed: state.closed,
        hidden: state.hidden,
        swapped: state.swapped,
        split: state.split,
        windows: state.windows,
        toolWindows: state.toolWindows,
        selectedTool: state.selectedTool,
        detachedTools: state.detachedTools,
        tabOrder: state.tabOrder,
        initialized: true,
        screenLayoutVersion: 2
      })
    );
  } catch {
    /* ignore */
  }
}

function applyToolWindowBox(name, box) {
  const element = els.toolWindows[name];
  if (!element) return;
  const area = els.toolHost.getBoundingClientRect();
  const w = Math.max(area.width ? Math.min(330 / area.width, 1) : 0.25, Math.min(1, Number(box.w) || 0.5));
  const h = Math.max(area.height ? Math.min(180 / area.height, 1) : 0.3, Math.min(1, Number(box.h) || 0.7));
  state.toolWindows[name] = {
    x: Math.max(0, Math.min(1 - w, Number(box.x) || 0)),
    y: Math.max(0, Math.min(1 - h, Number(box.y) || 0)),
    w,
    h
  };
  element.style.left = `${state.toolWindows[name].x * 100}%`;
  element.style.top = `${state.toolWindows[name].y * 100}%`;
  element.style.width = `${w * 100}%`;
  element.style.height = `${h * 100}%`;
  element.style.zIndex = name === state.frontTool ? '3' : '1';
}

const toolRestoreBoxes = {};

// ขยายหน้าต่างเครื่องมือ (วิกิ/จำลองบิ้ว/คู่มือ) เต็มพื้นที่ แล้วกดอีกครั้งเพื่อคืนขนาดเดิม
function toggleToolMaximize(name) {
  if (!Object.hasOwn(state.tools, name) || !state.toolWindows[name]) return;
  const box = state.toolWindows[name];
  const isMaximized = box.x <= 0.002 && box.y <= 0.002 && box.w >= 0.998 && box.h >= 0.998;
  if (isMaximized) {
    const restore = toolRestoreBoxes[name];
    state.toolWindows[name] = restore ? { ...restore } : { x: 0.08, y: 0.08, w: 0.48, h: 0.72 };
    toolRestoreBoxes[name] = null;
  } else {
    toolRestoreBoxes[name] = { ...box };
    state.toolWindows[name] = { x: 0, y: 0, w: 1, h: 1 };
  }
  state.frontTool = name;
  state.frontWindow = -1;
  renderToolWindows();
  scheduleLayout();
  saveUi();
}

function resizeToolWindowFromRect(name, operation, dx, dy) {
  const { area, rect, edge } = operation;
  const minWidth = Math.min(330, area.width);
  const minHeight = Math.min(180, area.height);
  const startLeft = rect.left - area.left;
  const startTop = rect.top - area.top;
  let left = startLeft;
  let top = startTop;
  let width = rect.width;
  let height = rect.height;
  if (edge.includes('e')) width = Math.max(minWidth, rect.width + dx);
  if (edge.includes('s')) height = Math.max(minHeight, rect.height + dy);
  if (edge.includes('w')) {
    width = Math.max(minWidth, rect.width - dx);
    left = startLeft + rect.width - width;
  }
  if (edge.includes('n')) {
    height = Math.max(minHeight, rect.height - dy);
    top = startTop + rect.height - height;
  }
  applyToolWindowBox(name, { ...state.toolWindows[name], x: left / area.width, y: top / area.height, w: width / area.width, h: height / area.height });
}

function renderToolWindows() {
  const anyOpen = Object.entries(state.tools).some(([name, open]) => open && (state.detachedTools[name] || name === state.selectedTool));
  els.toolHost.hidden = !anyOpen;
  for (const [name, element] of Object.entries(els.toolWindows)) {
    const visible = state.tools[name] && (state.detachedTools[name] || name === state.selectedTool);
    element.hidden = !visible;
    element.classList.toggle('is-front', name === state.frontTool);
    if (visible && state.toolWindows[name]) applyToolWindowBox(name, state.toolWindows[name]);
  }
  const toolsButton = document.getElementById('btn-tools');

  if (toolsButton) toolsButton.classList.toggle('active', anyOpen);
  renderWorkspaceTabs();
  scheduleLayout();
}

function selectToolTab(name) {
  if (!Object.hasOwn(state.tools, name)) return;
  if (state.detachedTools[name] && state.tools[name]) {
    state.frontTool = name;
    bridge.focusTool(name);
    return;
  }
  const previous = state.selectedTool;
  if (state.tools[previous] && !state.detachedTools[previous] && state.toolWindows[previous]) {
    state.toolWindows[name] = { ...state.toolWindows[previous] };
  }
  state.selectedTool = name;
  state.tools[name] = true;
  placeToolInFreeSpace(name);
  for (const other of TOOL_KEYS) {
    if (other !== name && !state.detachedTools[other]) state.tools[other] = false;
    bridge.setToolVisible(other, Boolean(state.tools[other]));
  }
  state.frontTool = name;
  state.frontWindow = -1;
  renderToolWindows();
  updateToolsButton();
  saveUi();
}

function setToolOpen(name, open, focus = true) {
  if (!Object.hasOwn(state.tools, name)) return;
  if (open && focus && !state.detachedTools[name]) {
    selectToolTab(name);
    return;
  }
  state.tools[name] = Boolean(open);
  if (!open) state.detachedTools[name] = false;
  if (open && focus) {
    state.frontTool = name;
    state.frontWindow = -1;
  }
  bridge.setToolVisible(name, Boolean(open));
  // ซ่อนเครื่องมือสุดท้าย = ต้องกลับไปโชว์จอเกม ไม่ให้เหลือจอว่าง
  if (!open && !Object.values(state.tools).some(Boolean)) {
    state.workspace = 'games';
    // ซ่อนเฉย ๆ ห้ามล้าง selectedTool: แท็บเครื่องมือยังอยู่ ผู้ใช้กดแท็บกลับมาเปิดเครื่องมือเดิมได้
    if (els.slotsRoot) els.slotsRoot.hidden = false;
    if (els.toolHost) els.toolHost.hidden = true;
    bridge.activateWorkspace('games');
  }
  renderToolWindows();
  updateToolsButton();
  saveUi();
}

// ปิดเครื่องมือทั้งหมด (ทุก view) ให้แท็บ "เครื่องมือ" หายไปด้วย
function closeAllTools() {
  for (const name of TOOL_KEYS) {
    bridge.closeTool(name);
  }
  for (const k of TOOL_KEYS) state.tools[k] = false;
  state.selectedTool = null;
  state.openTools = [];
  renderToolWindows();
  renderWorkspaceTabs();
  renderEmptyState();
  updateToolsButton();
  saveUi();
}

function rectOverlapArea(a, b) {
  if (!a || !b) return 0;
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? w * h : 0;
}

// หาที่ว่างให้หน้าต่างขนาด size — คืน null เมื่อไม่มีที่ว่างจริง (จะได้ซ้อนได้ตามเดิม)
function findFreeBox(size, occupied) {
  const box = { w: Math.min(1, size.w), h: Math.min(1, size.h) };
  const step = 0.02;
  for (let y = 0; y <= 1 - box.h + 1e-6; y += step) {
    for (let x = 0; x <= 1 - box.w + 1e-6; x += step) {
      const candidate = { x, y, w: box.w, h: box.h };
      let overlap = 0;
      for (const other of occupied) overlap += rectOverlapArea(candidate, other);
      if (overlap <= 1e-9) return candidate;
    }
  }
  return null;
}

function visibleSlotBoxes() {
  return state.windows
    .map((box, index) => (!state.closed[index] && !state.hidden[index] ? box : null))
    .filter(Boolean);
}

// เปิดจอใหม่ (ปลุก) ในโหมดอิสระ: ลงช่องว่างก่อน ถ้าเต็มจริงค่อยซ้อน
function separateSlotWindows() {
  if (state.mode !== 'free') return;
  const visible = state.windows
    .map((_box, index) => (!state.closed[index] && !state.hidden[index] ? index : -1))
    .filter((index) => index >= 0);
  for (let n = 1; n < visible.length; n += 1) {
    const index = visible[n];
    const box = state.windows[index];
    const others = visible.slice(0, n).map((i) => state.windows[i]);
    if (!others.some((other) => rectOverlapArea(box, other) > 0.02)) continue;
    const free = findFreeBox(box, others);
    if (free) {
      state.windows[index] = { ...box, x: free.x, y: free.y };
      continue;
    }
    const right = Math.max(...others.map((other) => other.x + other.w));
    state.windows[index] = { ...box, x: Math.max(0, Math.min(1 - box.w, right)) };
  }
}

function placeToolInFreeSpace(name) {
  const box = state.toolWindows[name];
  if (!box || !els.toolHost) return;
  const occupied = [];
  for (const [other, open] of Object.entries(state.tools)) {
    if (other === name || !open || !state.toolWindows[other]) continue;
    if (!state.detachedTools[other] && other !== state.selectedTool) continue;
    occupied.push(state.toolWindows[other]);
  }
  occupied.push(...visibleSlotBoxes());
  if (!occupied.some((other) => rectOverlapArea(box, other) > 0.004)) return;
  const free = findFreeBox(box, occupied);
  if (free) state.toolWindows[name] = { ...box, x: free.x, y: free.y };
}

function applySplit() {
  separateSlotWindows();
  const open = state.closed
    .map((closed, index) => (closed || state.hidden[index]) ? -1 : index)
    .filter((index) => index >= 0);
  if (state.mode === 'split' && open.length >= 3) {
    const each = 1 / open.length;
    open.forEach((index, position) => {
      state.windows[index] = { x: each * position, y: 0, w: each, h: 1 };
    });
  } else if (state.mode === 'split' && open.length >= 2) {
    const ratio = Math.max(0.3, Math.min(0.7, state.split / 100));
    open.slice(0, 2).forEach((index, position) => {
      state.windows[index] = position === 0 ? { x: 0, y: 0, w: ratio, h: 1 } : { x: ratio, y: 0, w: 1 - ratio, h: 1 };
    });
  } else if (state.mode === 'left' || state.mode === 'right') {
    const selected = state.mode === 'left' ? 0 : 1;
    state.windows[selected] = { x: 0, y: 0, w: 1, h: 1 };
  } else if (open.length === 1 && state.mode !== 'free') {
    const selected = open[0];
    state.windows[selected] = { x: 0, y: 0, w: 1, h: 1 };
  }
  els.slots.forEach((dom, index) => {
    // เหลือจอเดียวในโหมดแบ่งจอ = เต็มพื้นที่; โหมดอิสระยังย่อ/ย้าย/ปรับขนาดได้
    const box = open.length === 1 && open[0] === index && state.mode !== 'free'
      ? { x: 0, y: 0, w: 1, h: 1 }
      : state.windows[index];
    if (!box) return;
    dom.root.style.left = `${box.x * 100}%`;
    dom.root.style.top = `${box.y * 100}%`;
    dom.root.style.width = `${box.w * 100}%`;
    dom.root.style.height = `${box.h * 100}%`;
    dom.root.style.zIndex = index === state.frontWindow ? '2' : '1';
  });
}

function openScreenCount() {
  return state.closed.reduce((total, closed) => total + (closed ? 0 : 1), 0);
}

function renderScreenSteps() {
  const count = openScreenCount();
  if (els.screenMinus) {
    els.screenMinus.disabled = count <= 1;
    els.screenMinus.title = count <= 1 ? 'เหลือจอเดียว — ลดอีกไม่ได้' : `ลดจอ (เหลือ ${count - 1} จาก ${SLOT_COUNT})`;
  }
  if (els.screenPlus) {
    els.screenPlus.disabled = count >= SLOT_COUNT;
    els.screenPlus.title = count >= SLOT_COUNT ? `เปิดครบ ${SLOT_COUNT} จอแล้ว` : `เพิ่มจอ (${count + 1} จาก ${SLOT_COUNT})`;
  }
}

// เปิด/ปิดจอตามลำดับ: 1 จอ → 2 จอ → 3 จอ (มากสุด SLOT_COUNT)
function setScreenCount(target) {
  const next = Math.max(1, Math.min(SLOT_COUNT, Number(target) || 1));
  const prevOpen = openScreenCount();
  for (let index = 0; index < SLOT_COUNT; index += 1) {
    const shouldOpen = index < next;
    if (shouldOpen) {
      // เฉพาะจอที่ "ปิดจริง" (closed) หรือจอที่เพิ่งเพิ่มเข้ามา (index >= prevOpen) เท่านั้นที่ปลุก
      // จอที่ "หลับ" (hidden) อยู่แล้วต้องคงสถานะหลับ ไม่บังคับตื่น
      const newlyAdded = index >= prevOpen;
      if (state.closed[index] || (state.hidden[index] && newlyAdded)) {
        state.closed[index] = false;
        state.hidden[index] = false;
        if (state.slots[index]) state.slots[index].sleeping = false;
        bridge.slotAction(index, 'wake');
      } else if (state.hidden[index] && !newlyAdded) {
        // จอหลับอยู่แล้ว: คงหลับ แต่ sync state.slots ให้ตรง
        if (state.slots[index]) state.slots[index].sleeping = true;
      } else {
        if (state.slots[index]) state.slots[index].sleeping = false;
      }
    } else if (!state.closed[index]) {
      state.closed[index] = true;
      state.hidden[index] = false;
      if (state.slots[index]) state.slots[index].sleeping = false;
      bridge.slotAction(index, 'close');
    }
  }
  syncScreens();
  // บังคับ push layout ซ้ำหลัง wake (async) เพื่อให้จอใหม่ได้ bounds แน่นอน
  setTimeout(() => { try { scheduleLayout(); } catch {} }, 120);
  setTimeout(() => { try { scheduleLayout(); } catch {} }, 400);
  if (next > prevOpen) {
    showToast(`เปิดจอเพิ่มเป็น ${next} จอ`, 'success', 1200);
  } else if (next < prevOpen) {
    showToast(`ลดเหลือ ${next} จอ`, 'info', 1200);
  }
}

function syncScreens() {
  els.slots.forEach((dom, index) => {
    if (!dom) return;
    dom.root.classList.toggle('closed', Boolean(state.closed[index]));
  });
  els.screenChips.forEach((_chip, index) => renderScreenChip(index));
  renderScreenSteps();
  els.slotsRoot.classList.toggle('single', state.closed.filter((closed, index) => closed || state.hidden[index]).length === state.closed.length - 1);
  applySplit();
  scheduleLayout();
  saveUi();
  renderWorkspaceTabs();
  renderEmptyState();
  // ปิด/เปิดจอระหว่าง Night Mode: การ์ดต้องอัปเดตตามจำนวนจอที่เปิด
  if (state.night.active) renderNight();
  renderWorkspaceTabs();
  renderEmptyState();
}

function renderEmptyState() {
  if (!els.emptyState) return;
  // แสดงเมื่อไม่มีจอเกมเปิดอยู่ (ทุก slot ถูกปิด/ซ่อน) และไม่ได้อยู่ใน Night Mode
  const anyToolOpen = Object.values(state.tools).some(Boolean);
  const awakeExists = state.closed.some((closed, i) => !closed && !state.hidden[i]);
  const sleepingIndices = state.closed.map((c, i) => (!c && state.hidden[i]) ? i : -1).filter((i) => i >= 0);
  const anyOpen = anyToolOpen || awakeExists;
  const night = state.night && state.night.active;
  els.emptyState.hidden = anyOpen || night;
  if (els.slotsRoot && !night) {
    const gameWorkspace = state.workspace === 'games' || /^game[1-4]$/.test(state.workspace);
    els.slotsRoot.hidden = !gameWorkspace || !awakeExists;
  }
  const screenActions = document.getElementById('empty-screen-actions');
  const subtitle = els.emptyState ? els.emptyState.querySelector('.empty-subtitle') : null;
  if (screenActions) {
    Array.from(screenActions.querySelectorAll('[data-empty-screen]')).forEach((btn) => {
      const idx = Number(btn.dataset.emptyScreen);
      if (!Number.isInteger(idx) || idx < 0 || idx >= SLOT_COUNT) return;
      const sleeping = !state.closed[idx] && state.hidden[idx];
      const closed = state.closed[idx];
      const awake = !closed && !state.hidden[idx];
      btn.disabled = false;
      btn.classList.remove('primary', 'wake', 'opened');
      if (awake) {
        btn.classList.add('opened');
        btn.textContent = `● เปิดแล้ว · จอ ${idx + 1}`;
        btn.disabled = true;
      } else if (sleeping) {
        btn.classList.add('wake');
        btn.textContent = `☀ ปลุกจอ ${idx + 1}`;
      } else {
        btn.classList.add('primary');
        btn.textContent = `เปิดจอ ${idx + 1}`;
      }
    });
    if (subtitle) {
      if (sleepingIndices.length > 0) subtitle.textContent = 'มีจอที่หลับอยู่ — ปลุกเพื่อเล่นต่อ';
      else subtitle.textContent = 'ยังไม่มีจอเกมที่เปิดอยู่';
    }
  }
}

function setName(index, name) {
  const clean = String(name || '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 24);
  state.names[index] = clean || `จอ #${index + 1}`;
  const label = els.names[index];
  if (label) label.textContent = state.names[index];
  saveUi();
  showToast(`เปลี่ยนชื่อเป็น "${state.names[index]}"`, 'info');
}

function startRename(index) {
  const label = els.names[index];
  if (!label || label.dataset.editing === '1') return;
  label.dataset.editing = '1';
  const input = document.createElement('input');
  input.className = 'slot-name-input';
  input.maxLength = 24;
  input.value = state.names[index];
  label.hidden = true;
  label.after(input);
  input.focus();
  input.select();
  const finish = (commit) => {
    if (input.dataset.done === '1') return;
    input.dataset.done = '1';
    if (commit) setName(index, input.value);
    input.remove();
    label.hidden = false;
    label.dataset.editing = '0';
  };
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') finish(true);
    if (event.key === 'Escape') finish(false);
  });
  input.addEventListener('blur', () => finish(true));
}

function applyMode() {
  els.slotsRoot.classList.remove('mode-split', 'mode-left', 'mode-right');
  els.slotsRoot.classList.add(`mode-${state.mode}`);

  document.querySelectorAll('.segmented [data-mode]').forEach((button) => {
    button.classList.toggle('active', button.dataset.mode === state.mode);
  });

  applySplit();
  scheduleLayout();
}

// หน้าต่างที่อยู่หน้าสุดมีได้บานเดียวเท่านั้น (เกม หรือ วิกิ/บิ้ว)
// จึงต้องเคลียร์อีกฝั่งทุกครั้งที่ยกบานหนึ่งขึ้นมา
function applyWindowZ() {
  els.slots.forEach((slot, index) => {
    slot.root.classList.toggle('is-front', index === state.frontWindow);
    slot.root.style.zIndex = index === state.frontWindow ? '2' : '1';
  });
  for (const [name, element] of Object.entries(els.toolWindows)) {
    element.classList.toggle('is-front', name === state.frontTool);
    element.style.zIndex = name === state.frontTool ? '3' : '1';
  }
}

function focusGameWindow(index) {
  state.frontWindow = index;
  state.frontTool = '';
  applyWindowZ();
  bridge.focusSlot(index);
}

function applyWindowBox(index, box) {
  const bounds = els.slotsRoot.getBoundingClientRect();
  const minW = bounds.width ? Math.min(330 / bounds.width, 1) : 0.25;
  const minH = bounds.height ? Math.min(180 / bounds.height, 1) : 0.3;
  const w = Math.max(minW, Math.min(1, box.w));
  const h = Math.max(minH, Math.min(1, box.h));
  state.windows[index] = {
    x: Math.max(0, Math.min(1 - w, box.x)),
    y: Math.max(0, Math.min(1 - h, box.y)),
    w,
    h
  };
  state.mode = 'free';
  applyMode();
}

// คำนวณกรอบใหม่จากขอบที่กำลังลาก โดยไม่ขยับหน้าต่างเกมอีกจอ
function resizeWindowFromRect(index, operation, dx, dy) {
  const { area, rect, edge } = operation;
  const minWidth = Math.min(330, area.width);
  const minHeight = Math.min(180, area.height);
  const startLeft = rect.left - area.left;
  const startTop = rect.top - area.top;
  let left = startLeft;
  let top = startTop;
  let width = rect.width;
  let height = rect.height;
  if (edge.includes('e')) width = Math.max(minWidth, rect.width + dx);
  if (edge.includes('s')) height = Math.max(minHeight, rect.height + dy);
  if (edge.includes('w')) {
    width = Math.max(minWidth, rect.width - dx);
    left = startLeft + rect.width - width;
  }
  if (edge.includes('n')) {
    height = Math.max(minHeight, rect.height - dy);
    top = startTop + rect.height - height;
  }
  applyWindowBox(index, {
    ...state.windows[index],
    x: left / area.width,
    y: top / area.height,
    w: width / area.width,
    h: height / area.height
  });
}

function previewRect(area, box, label) {
  return {
    x: area.left + box.x * area.width,
    y: area.top + box.y * area.height,
    width: box.w * area.width,
    height: box.h * area.height,
    label
  };
}

function getSnapPlacement(pointerX, pointerY, area) {
  const edge = 24;
  const left = pointerX - area.left <= edge;
  const right = area.right - pointerX <= edge;
  const top = pointerY - area.top <= edge;
  const bottom = area.bottom - pointerY <= edge;

  // มุม = หนึ่งส่วนสี่ของพื้นที่สำหรับหน้าต่างที่ลากเท่านั้น
  if (top && left) return { zone: 'top-left', box: { x: 0, y: 0, w: 0.5, h: 0.5 }, partner: { x: 0, y: 0.5, w: 0.5, h: 0.5 } };
  if (top && right) return { zone: 'top-right', box: { x: 0.5, y: 0, w: 0.5, h: 0.5 }, partner: { x: 0.5, y: 0.5, w: 0.5, h: 0.5 } };
  if (bottom && left) return { zone: 'bottom-left', box: { x: 0, y: 0.5, w: 0.5, h: 0.5 }, partner: { x: 0, y: 0, w: 0.5, h: 0.5 } };
  if (bottom && right) return { zone: 'bottom-right', box: { x: 0.5, y: 0.5, w: 0.5, h: 0.5 }, partner: { x: 0.5, y: 0, w: 0.5, h: 0.5 } };

  // กลางขอบบน/ล่าง = ขยายจอที่ลากให้เต็มพื้นที่
  if (top) return { zone: 'top-center', box: { x: 0, y: 0, w: 1, h: 1 }, partner: null };
  if (bottom) return { zone: 'bottom-center', box: { x: 0, y: 0, w: 1, h: 1 }, partner: null };
  if (left) return { zone: 'middle-left', box: { x: 0, y: 0, w: 0.5, h: 1 }, partner: { x: 0.5, y: 0, w: 0.5, h: 1 } };
  if (right) return { zone: 'middle-right', box: { x: 0.5, y: 0, w: 0.5, h: 1 }, partner: { x: 0, y: 0, w: 0.5, h: 1 } };
  return null;
}

function gamePreviewRects(index, pointerX, pointerY, area) {
  const placement = getSnapPlacement(pointerX, pointerY, area);
  if (placement) {
    return [previewRect(area, placement.box, `จอ ${index + 1}`)];
  }
  const box = state.windows[index];
  return box ? [previewRect(area, box, `จอ ${index + 1}`)] : [];
}

function toolPreviewRects(name, area, box, pointerX, pointerY) {
  const placement = getSnapPlacement(pointerX, pointerY, area);
  const current = placement ? placement.box : box;
  const otherName = TOOL_KEYS.find((tool) => tool !== name && state.tools[tool] && state.detachedTools[tool]);
  const rects = [previewRect(area, current, toolLabel(name))];
  if (placement && placement.partner && otherName) rects.push(previewRect(area, placement.partner, toolLabel(otherName)));
  return rects;
}

function updateDragPreview(operation, rects) {
  const key = JSON.stringify(rects.map(({ x, y, width, height, label }) => [Math.round(x), Math.round(y), Math.round(width), Math.round(height), label]));
  if (operation.previewKey === key) return;
  operation.previewKey = key;
  bridge.showSnapPreview({ rects });
}

function snapGameWindow(index, pointerX, pointerY) {
  const bounds = els.slotsRoot.getBoundingClientRect();
  if (!bounds.width || !bounds.height) return;
  const placement = getSnapPlacement(pointerX, pointerY, bounds);
  if (!placement) return;
  state.windows[index] = placement.box;
  state.mode = 'free';
  applyMode();
}

function placeNewGameWindow(index) {
  const occupiedIndex = state.closed.findIndex((closed, slotIndex) => !closed && slotIndex !== index);
  if (occupiedIndex < 0) return;
  const occupied = state.windows[occupiedIndex];
  const right = occupied.x + occupied.w;
  const bottom = occupied.y + occupied.h;
  const candidates = [
    { x: 0, y: 0, w: occupied.x, h: 1 },
    { x: right, y: 0, w: 1 - right, h: 1 },
    { x: 0, y: 0, w: 1, h: occupied.y },
    { x: 0, y: bottom, w: 1, h: 1 - bottom }
  ].filter((box) => box.w >= 0.25 && box.h >= 0.3)
    .sort((a, b) => b.w * b.h - a.w * a.h);
  if (candidates.length) {
    state.windows[index] = candidates[0];
  } else {
    const occupiedIsLeft = occupiedIndex === 0;
    state.windows[occupiedIndex] = occupiedIsLeft
      ? { x: 0, y: 0, w: 0.5, h: 1 }
      : { x: 0.5, y: 0, w: 0.5, h: 1 };
    state.windows[index] = occupiedIsLeft
      ? { x: 0.5, y: 0, w: 0.5, h: 1 }
      : { x: 0, y: 0, w: 0.5, h: 1 };
  }
  state.mode = 'free';
  applyMode();
}

// ขยายเต็มพื้นที่ / คืนขนาดเดิม — ไม่ต้องลากไปชิดขอบบน
function toggleMaximize(index) {
  const box = state.windows[index];
  if (!box) return;
  const isMaximized = box.x === 0 && box.y === 0 && box.w === 1 && box.h === 1;
  if (isMaximized && state.restoreWindows[index]) {
    state.windows[index] = state.restoreWindows[index];
    state.restoreWindows[index] = null;
  } else {
    state.restoreWindows[index] = { ...box };
    state.windows[index] = { x: 0, y: 0, w: 1, h: 1 };
  }
  state.mode = 'free';
  focusGameWindow(index);
  applyMode();
  saveUi();
}

function setupGameWindowControls() {
  els.slots.forEach((dom, index) => {
    const head = dom.root.querySelector('.slot-head');
    const resizeHandles = Array.from(dom.root.querySelectorAll(`[data-resize-slot="${index}"]`));
    let operation = null;
    const start = (event, kind) => {
      if (event.button !== 0 || (kind === 'move' && event.target.closest('button,input,[data-role="name"]'))) return;
      event.preventDefault();
      if (state.workspace !== 'games') {
        state.workspace = 'games';
        els.slotsRoot.hidden = false;
        els.toolHost.hidden = true;
        bridge.activateWorkspace('games');
      }
      focusGameWindow(index);
      const rect = dom.root.getBoundingClientRect();
      const area = els.slotsRoot.getBoundingClientRect();
      operation = { kind, edge: event.currentTarget.dataset.edge || '', pointer: event.pointerId, x: event.clientX, y: event.clientY, rect, area, moved: false, previewKey: '' };
      (kind === 'move' ? head : event.currentTarget).setPointerCapture(event.pointerId);
      dom.root.classList.add('is-dragging');
      document.body.style.cursor = kind === 'move' ? 'grabbing' : 'nwse-resize';
    };
    const move = (event) => {
      if (!operation || event.pointerId !== operation.pointer) return;
      const dx = event.clientX - operation.x;
      const dy = event.clientY - operation.y;
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) operation.moved = true;
      const area = operation.area;
      const box = state.windows[index];
      if (operation.kind === 'move') {
        applyWindowBox(index, {
          ...box,
          x: (operation.rect.left - area.left + dx) / area.width,
          y: (operation.rect.top - area.top + dy) / area.height
        });
      } else {
        resizeWindowFromRect(index, operation, dx, dy);
      }
      const preview = operation.kind === 'move'
        ? gamePreviewRects(index, event.clientX, event.clientY, area)
        : [previewRect(area, state.windows[index], `ปรับขนาดจอ ${index + 1}`)];
      updateDragPreview(operation, preview);
      scheduleLayout();
    };
    const stop = (event) => {
      if (!operation || event.pointerId !== operation.pointer) return;
      if (operation.kind === 'move' && operation.moved) snapGameWindow(index, event.clientX, event.clientY);
      operation = null;
      bridge.hideSnapPreview();
      dom.root.classList.remove('is-dragging');
      document.body.style.cursor = '';
      saveUi();
      scheduleLayout();
    };
    head.addEventListener('pointerdown', (event) => start(event, 'move'));
    head.addEventListener('pointermove', move);
    head.addEventListener('pointerup', stop);
    head.addEventListener('pointercancel', stop);
    head.addEventListener('dblclick', (event) => {
      if (event.target.closest('button,input,[data-role="name"]')) return;
      toggleMaximize(index);
    });
    resizeHandles.forEach((resize) => {
      resize.addEventListener('pointerdown', (event) => start(event, 'resize'));
      resize.addEventListener('pointermove', move);
      resize.addEventListener('pointerup', stop);
      resize.addEventListener('pointercancel', stop);
    });
  });
}

function setupToolWindowControls() {
  for (const name of Object.keys(els.toolWindows)) {
    const element = els.toolWindows[name];
    const head = element.querySelector('[data-tool-drag]');
    const resizeHandles = Array.from(element.querySelectorAll('[data-tool-resize]'));
    let operation = null;
    const focus = () => {
      state.frontTool = name;
      renderToolWindows();
      bridge.focusTool(name);
    };
    const start = (event, kind) => {
      if (event.button !== 0 || (kind === 'move' && event.target.closest('button,input'))) return;
      event.preventDefault();
      focus();
      const rect = element.getBoundingClientRect();
      const area = els.toolHost.getBoundingClientRect();
      operation = { kind, edge: event.currentTarget.dataset.edge || '', pointer: event.pointerId, x: event.clientX, y: event.clientY, rect, area, moved: false, previewKey: '' };
      (kind === 'move' ? head : event.currentTarget).setPointerCapture(event.pointerId);
      element.classList.add('is-dragging');
      document.body.style.cursor = kind === 'move' ? 'grabbing' : 'nwse-resize';
    };
    const move = (event) => {
      if (!operation || event.pointerId !== operation.pointer) return;
      const dx = event.clientX - operation.x;
      const dy = event.clientY - operation.y;
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) operation.moved = true;
      const box = state.toolWindows[name];
      if (operation.kind === 'move') applyToolWindowBox(name, { ...box, x: (operation.rect.left - operation.area.left + dx) / operation.area.width, y: (operation.rect.top - operation.area.top + dy) / operation.area.height });
      else resizeToolWindowFromRect(name, operation, dx, dy);
      const updatedBox = state.toolWindows[name];
      const preview = operation.kind === 'move'
        ? toolPreviewRects(name, operation.area, updatedBox, event.clientX, event.clientY)
        : [previewRect(operation.area, updatedBox, `ปรับขนาด${toolLabel(name)}`)];
      updateDragPreview(operation, preview);
      scheduleLayout();
    };
    const stop = (event) => {
      if (!operation || event.pointerId !== operation.pointer) return;
      const area = operation.area;
      if (operation.kind === 'move' && operation.moved) {
        const placement = getSnapPlacement(event.clientX, event.clientY, area);
        if (placement) {
          applyToolWindowBox(name, placement.box);
          const partner = TOOL_KEYS.find((candidate) => candidate !== name && state.tools[candidate] && state.detachedTools[candidate]);
          if (placement.partner && partner) applyToolWindowBox(partner, placement.partner);
        }
      }
      operation = null;
      bridge.hideSnapPreview();
      element.classList.remove('is-dragging');
      document.body.style.cursor = '';
      saveUi();
      scheduleLayout();
    };
    head.addEventListener('pointerdown', (event) => start(event, 'move'));
    head.addEventListener('pointermove', move);
    head.addEventListener('pointerup', stop);
    head.addEventListener('pointercancel', stop);
    resizeHandles.forEach((resize) => {
      resize.addEventListener('pointerdown', (event) => start(event, 'resize'));
      resize.addEventListener('pointermove', move);
      resize.addEventListener('pointerup', stop);
      resize.addEventListener('pointercancel', stop);
    });
  }
  document.querySelectorAll('[data-tool-hide]').forEach((button) => {
    button.addEventListener('click', () => setToolOpen(button.dataset.toolHide, false));
  });
  document.querySelectorAll('[data-tool-close]').forEach((button) => {
    button.addEventListener('click', () => {
      // ปุ่ม ✕ = ปิดเครื่องมือทั้งหมด (แท็บหายไปด้วย)
      closeAllTools();
    });
  });
  document.querySelectorAll('[data-tool-maximize]').forEach((button) => {
    button.addEventListener('click', () => toggleToolMaximize(button.dataset.toolMaximize));
  });
}

/* ------------------------------------------------------------------ */
/* เหตุการณ์จากผู้ใช้                                                   */
/* ------------------------------------------------------------------ */

if (helperPanelMode) {
  initializeHelperPanel();
} else {

document.querySelectorAll('.segmented [data-mode]').forEach((button) => {
  button.addEventListener('click', () => {
    state.mode = button.dataset.mode;
    if (state.mode === 'split') state.split = 50;
    bridge.activateWorkspace(state.mode === 'split' ? 'games' : state.mode === 'left' ? 'game1' : 'game2');
    applyMode();
    saveUi();
  });
});

document.querySelectorAll('[data-bot-open]').forEach((button) => {
  button.addEventListener('click', () => bridge.botTogglePanel(Number(button.dataset.botOpen)));
});

els.slots.forEach((dom, index) => {
  if (!dom) return;
  dom.root.addEventListener('click', (event) => {
    const button = event.target.closest('[data-action]');
    if (!button || button.disabled) return;

    const action = button.dataset.action;
    if (action === 'sleep') {
      bridge.slotAction(index, state.slots[index].sleeping ? 'wake' : 'sleep');
    } else if (action === 'wake') {
      state.hidden[index] = false;
      bridge.slotAction(index, 'wake');
      applySplit();
      scheduleLayout();
      showToast(`ปลุกจอ #${index + 1} แล้ว`, 'info', 1200);
    } else if (action === 'close') {
      state.closed[index] = true;
      state.hidden[index] = false;
      bridge.slotAction(index, 'close');
      syncScreens();
      showToast(`ปิดจอ #${index + 1} แล้ว`, 'success', 1200);
    } else if (action === 'maximize') {
      toggleMaximize(index);
    } else if (action === 'hide') {
      state.hidden[index] = true;
      applySplit();
      scheduleLayout();
      bridge.slotAction(index, 'hide');
      showToast(`หลับจอ #${index + 1} แล้ว`, 'info', 1200);
    } else {
      bridge.slotAction(index, action);
    }
  });
});

const toolsButton = document.getElementById('btn-tools');

// เปิดเมนูเครื่องมือจากปุ่มบน top bar
if (toolsButton) {
  toolsButton.addEventListener('click', (event) => {
    event.stopPropagation();
    const target = state.selectedTool && Array.isArray(state.openTools) && state.openTools.includes(state.selectedTool)
      ? state.selectedTool
      : 'telemetry';
    bridge.openTool(target);
  });
}

if (els.swap) {
  els.swap.addEventListener('click', () => {
    state.swapped = !state.swapped;
    if (state.mode === 'split') state.split = 100 - state.split;
    else if (state.mode === 'free') state.windows = [state.windows[1], state.windows[0]];
    applySplit();
    syncScreens();
  });
}

els.screenChips.forEach((chip, index) => {
  chip.addEventListener('click', () => {
    const isInactive = Boolean(state.closed[index] || state.hidden[index]);
    if (state.closed[index]) state.closed[index] = false;
    state.hidden[index] = !isInactive;
    bridge.slotAction(index, isInactive ? 'wake' : 'hide');
    renderSlot(index);
    applySplit();
    scheduleLayout();
    if (isInactive) {
      state.closed[index] = false;
      syncScreens();
      focusGameWindow(index);
    }
  });
});

if (els.screenMinus) {
  els.screenMinus.addEventListener('click', () => setScreenCount(openScreenCount() - 1));
}
if (els.screenPlus) {
  els.screenPlus.addEventListener('click', () => setScreenCount(openScreenCount() + 1));
}

// Empty state: เปิดจอ #1
Array.from(document.querySelectorAll('[data-empty-screen]')).forEach((btn) => {
  btn.addEventListener('click', () => {
    const idx = Number(btn.dataset.emptyScreen);
    if (!Number.isInteger(idx) || idx < 0 || idx >= SLOT_COUNT) return;
    if (state.closed[idx]) {
      // เปิดจอเดียว (ไม่ปิดจออื่น)
      state.closed[idx] = false;
      state.hidden[idx] = false;
      if (state.slots[idx]) state.slots[idx].sleeping = false;
      bridge.slotAction(idx, 'wake');
      showToast(`เปิดจอ ${idx + 1}`, 'success', 1200);
    } else if (state.hidden[idx]) {
      state.hidden[idx] = false;
      state.closed[idx] = false;
      if (state.slots[idx]) state.slots[idx].sleeping = false;
      bridge.slotAction(idx, 'wake');
      showToast(`ปลุกจอ ${idx + 1}`, 'success', 1200);
    }
    state.workspace = 'games';
    els.slotsRoot.hidden = false;
    els.toolHost.hidden = true;
    bridge.activateWorkspace('games');
    setTimeout(() => { try { scheduleLayout(); } catch {} }, 120);
    syncScreens();
  });
});
// Empty state: เปิดเครื่องมือ
Array.from(document.querySelectorAll('[data-empty-tool]')).forEach((button) => {
  button.addEventListener('click', () => {
    const name = button.dataset.emptyTool;
    if (!name) return;
    bridge.openTool(name);
  });
});

els.names.forEach((label, index) => {
  if (!label) return;
  label.addEventListener('click', (event) => {
    event.preventDefault();
    startRename(index);
  });
});

if (els.nightButton) {
  els.nightButton.addEventListener('click', () => {
    bridge.setNightMode(!state.night.active);
  });
}
if (els.nightExit) {
  els.nightExit.addEventListener('click', () => bridge.setNightMode(false));
}
if (els.nightToggle) {
  els.nightToggle.addEventListener('change', () => {
    bridge.setNightThrottle(Boolean(els.nightToggle.checked));
  });
}
if (els.nightThrottleOff) {
  els.nightThrottleOff.addEventListener('click', () => bridge.nightEmergencyOff());
}
if (els.nightPowerScan) {
  els.nightPowerScan.addEventListener('change', () => {
    bridge.setNightPowerScan(Boolean(els.nightPowerScan.checked));
  });
}
const nightPowerButton = document.getElementById('btn-night-power');
if (nightPowerButton) {
  nightPowerButton.addEventListener('click', async () => {
    nightPowerButton.disabled = true;
    try {
      await bridge.powerRefresh();
    } catch {
      /* อ่านไม่สำเร็จ: ปล่อยให้การ์ดคงค่าเดิม */
    } finally {
      nightPowerButton.disabled = false;
    }
  });
}

const notifyToggle = document.getElementById('night-notify-enabled');
const notifyUser = document.getElementById('night-notify-user');
const notifyToken = document.getElementById('night-notify-token');
const notifySave = document.getElementById('btn-night-notify-save');
const notifyStatus = document.getElementById('night-notify-status');
const notifyBotStatus = document.getElementById('night-bot-status');
if (notifyToggle && notifyUser && notifyToken && notifySave) {
  const paintBotStatus = (online) => {
    if (!notifyBotStatus) return;
    notifyBotStatus.textContent = online
      ? 'สถานะบอท: ออนไลน์ใน Discord (มีจุดเขียวที่ชื่อบอท)'
      : 'สถานะบอท: ออฟไลน์ (ประหยัดแรม) — ยังส่ง DM แจ้งเตือนได้ปกติ';
  };
  bridge.onNotifyState((state) => paintBotStatus(Boolean(state && state.botOnline)));
  bridge.notifyGet().then((config) => {
    if (!config) return;
    paintBotStatus(Boolean(config.botOnline));
    notifyToggle.checked = Boolean(config.enabled);
    notifyUser.value = config.userId || '';
    if (config.sharedToken) {
      notifyToken.placeholder = 'ใช้ token จาก environment ของเครื่องนี้';
      notifyToken.disabled = true;
      if (notifyStatus) {
        notifyStatus.textContent = config.userId
          ? 'เครื่องนี้มี token จาก environment — ใส่แค่ Discord User ID ของคุณ'
          : 'ใส่ Discord User ID ของคุณแล้วกดบันทึก';
      }
    } else if (config.hasToken) {
      notifyToken.placeholder = 'Bot Token ถูกบันทึกไว้แล้ว (เว้นว่างเพื่อไม่เปลี่ยน)';
      if (notifyStatus) notifyStatus.textContent = 'บันทึก token ไว้แล้วในเครื่อง (เข้ารหัสด้วยระบบของ Windows)';
    }
  }).catch(() => {});
  notifySave.addEventListener('click', async () => {
    notifySave.disabled = true;
    try {
      const patch = { enabled: Boolean(notifyToggle.checked), userId: notifyUser.value };
      if (notifyToken.value.trim()) patch.token = notifyToken.value.trim();
      const config = await bridge.notifySet(patch);
      notifyToken.value = '';
      if (notifyStatus) {
        if (!config || !config.hasToken) {
          notifyStatus.textContent = 'ยังไม่มี token — ต้องใส่ Bot Token ก่อนจึงจะส่ง DM ได้';
        } else if (config.sharedToken && !config.userId) {
          notifyStatus.textContent = 'บันทึกแล้ว — ใส่ Discord User ID ของคุณเพื่อให้ DM ไปถึง';
        } else if (config.sharedToken) {
          notifyStatus.textContent = 'บันทึกแล้ว — ใช้ token จาก environment ของเครื่องนี้ ลองกด “ทดสอบส่งข้อความ” ได้เลย';
        } else if (config.enabled) {
          notifyStatus.textContent = 'เปิดแจ้งเตือนแล้ว — จะ DM เมื่อ AUTO ไม่ใช่ “กำลังฟาร์ม”';
        } else {
          notifyStatus.textContent = 'บันทึกแล้ว แต่ยังปิดแจ้งเตือนอยู่';
        }
      }
    } catch {
      if (notifyStatus) notifyStatus.textContent = 'บันทึกไม่สำเร็จ';
    } finally {
      notifySave.disabled = false;
    }
  });

  const notifyTest = document.getElementById('btn-night-notify-test');
  if (notifyTest) {
    notifyTest.addEventListener('click', async () => {
      notifyTest.disabled = true;
      if (notifyStatus) notifyStatus.textContent = 'กำลังส่งข้อความทดสอบ…';
      try {
        const result = await bridge.notifyTest();
        if (notifyStatus) {
          notifyStatus.textContent = result && result.ok
            ? 'ส่งแล้ว — เช็ค DM ใน Discord'
            : `ส่งไม่สำเร็จ: ${(result && result.message) || 'ไม่ทราบสาเหตุ'}`;
        }
      } catch {
        if (notifyStatus) notifyStatus.textContent = 'ส่งไม่สำเร็จ: เชื่อมต่อไม่ได้';
      } finally {
        notifyTest.disabled = false;
      }
    });
  }
}

const ocrToggle = document.getElementById('night-ocr-enabled');
const ocrKey = document.getElementById('night-ocr-key');
const ocrSave = document.getElementById('btn-night-ocr-save');
const ocrStatus = document.getElementById('night-ocr-status');
const ocrTestButton = document.getElementById('btn-night-ocr-test');
if (ocrToggle && ocrKey && ocrSave) {
  bridge.ocrGet().then((config) => {
    if (!config) return;
    ocrToggle.checked = Boolean(config.enabled);
    if (config.sharedKey) {
      ocrKey.placeholder = 'ใช้ key จาก environment ของเครื่องนี้';
      ocrKey.disabled = true;
      if (ocrStatus) {
        ocrStatus.textContent = config.enabled
          ? 'ใช้ OCR ออนไลน์ด้วย key จาก environment ของเครื่องนี้'
          : 'มี key จาก environment แล้ว — เปิดสวิตช์เพื่อใช้ OCR ออนไลน์';
      }
    } else if (config.hasKey) {
      ocrKey.placeholder = 'API key ถูกบันทึกไว้แล้ว (เว้นว่างเพื่อไม่เปลี่ยน)';
      if (ocrStatus) {
        ocrStatus.textContent = config.enabled
          ? 'ใช้ OCR ออนไลน์อยู่ — ถ้าอ่านไม่สำเร็จจะกลับไปใช้ OCR ในเครื่อง'
          : 'บันทึก key ไว้แล้ว แต่ยังปิดอยู่ (ยังใช้ OCR ในเครื่อง)';
      }
    }
  }).catch(() => {});
  ocrSave.addEventListener('click', async () => {
    ocrSave.disabled = true;
    try {
      const patch = { enabled: Boolean(ocrToggle.checked) };
      if (ocrKey.value.trim()) patch.apiKey = ocrKey.value.trim();
      const config = await bridge.ocrSet(patch);
      ocrKey.value = '';
      if (ocrStatus) {
        if (!config || !config.hasKey) ocrStatus.textContent = 'ยังไม่มี API key — ต้องใส่ก่อนจึงจะใช้ OCR ออนไลน์ได้';
        else if (config.enabled) ocrStatus.textContent = 'เปิด OCR ออนไลน์แล้ว — รอรอบอ่านถัดไป หรือกด “อ่านสถานะเกม”';
        else ocrStatus.textContent = 'บันทึกแล้ว แต่ยังปิด OCR ออนไลน์อยู่ (ใช้ OCR ในเครื่อง)';
      }
    } catch {
      if (ocrStatus) ocrStatus.textContent = 'บันทึกไม่สำเร็จ';
    } finally {
      ocrSave.disabled = false;
    }
  });
  if (ocrTestButton) {
    ocrTestButton.addEventListener('click', async () => {
      ocrTestButton.disabled = true;
      if (ocrStatus) ocrStatus.textContent = 'กำลังส่งภาพไปอ่านด้วย API…';
      try {
        const result = await bridge.ocrTest();
        if (ocrStatus) {
          if (result && result.ok) {
            const preview = String(result.text || '').replace(/\s+/g, ' ').slice(0, 140);
            ocrStatus.textContent = `API อ่านได้ ${result.lines ? result.lines.length : 0} บรรทัด: ${preview}`;
          } else {
            ocrStatus.textContent = `อ่านไม่สำเร็จ: ${(result && result.message) || 'ไม่ทราบสาเหตุ'}`;
          }
        }
      } catch {
        if (ocrStatus) ocrStatus.textContent = 'อ่านไม่สำเร็จ: เชื่อมต่อไม่ได้';
      } finally {
        ocrTestButton.disabled = false;
      }
    });
  }
}

async function openTimeline() {
  const dialog = document.getElementById('log-dialog');
  const content = document.getElementById('log-timeline');
  if (!dialog || !content) return;
  content.textContent = 'กำลังอ่าน log…';
  state.timelineOpen = true;
  pushLayout();
  if (!dialog.open) dialog.showModal();
  try {
    const rows = await bridge.readTimeline();
    content.textContent = (rows || []).map((row) => {
      const time = row.at ? new Date(row.at).toLocaleString('th-TH', { hour12: false }) : '—';
      return time + '  [' + String(row.file || '').replace('.log', '') + ']  ' + row.text;
    }).join('\n') || 'ยังไม่มีบันทึก';
  } catch (error) {
    content.textContent = 'อ่าน log ไม่สำเร็จ';
  }
}
bridge.onTimelineOpen(openTimeline);
const timelineDialog = document.getElementById('log-dialog');
if (timelineDialog) timelineDialog.addEventListener('close', () => {
  state.timelineOpen = false;
  scheduleLayout();
});
const openLogFolder = document.getElementById('btn-open-log-folder');
if (openLogFolder) openLogFolder.addEventListener('click', () => bridge.openLogFolder());

const helpDialog = document.getElementById('help-dialog');
const appHotkeyRoot = document.getElementById('app-hotkey-list');
let hotkeyCaptureId = '';
let currentAppHotkeys = {};
function formatAppAccelerator(accelerator) {
  return String(accelerator || '').replace('CommandOrControl', 'Ctrl').replaceAll('+', ' + ');
}
async function loadAppHotkeys() {
  if (!appHotkeyRoot) return;
  try {
    currentAppHotkeys = await bridge.getAppHotkeys() || {};
    const wikiKey = document.getElementById('wiki-lookup-current');
    if (wikiKey) wikiKey.textContent = formatAppAccelerator(currentAppHotkeys.wikiLookup?.accelerator);
    appHotkeyRoot.replaceChildren();
    for (const [id, item] of Object.entries(currentAppHotkeys)) {
      const row = document.createElement('div');
      row.className = 'app-hotkey-row';
      const label = document.createElement('span');
      label.textContent = item.label;
      const key = document.createElement('kbd');
      key.textContent = formatAppAccelerator(item.accelerator);
      const edit = document.createElement('button');
      edit.type = 'button';
      edit.className = 'btn small';
      edit.dataset.hotkeyEdit = id;
      edit.textContent = hotkeyCaptureId === id ? 'กดปุ่มใหม่…' : 'เปลี่ยน';
      row.append(label, key, edit);
      appHotkeyRoot.append(row);
    }
  } catch {
    appHotkeyRoot.textContent = 'อ่านคีย์ลัดไม่สำเร็จ';
  }
}
appHotkeyRoot?.addEventListener('click', (event) => {
  const button = event.target.closest('[data-hotkey-edit]');
  if (!button) return;
  hotkeyCaptureId = button.dataset.hotkeyEdit;
  loadAppHotkeys();
});
document.addEventListener('keydown', async (event) => {
  if (!hotkeyCaptureId || !helpDialog?.open) return;
  event.preventDefault();
  event.stopPropagation();
  if (['Control', 'Alt', 'Shift', 'Meta'].includes(event.key)) return;
  const key = event.key.length === 1 ? event.key.toUpperCase() : '';
  if (!/^[A-Z0-9]$/.test(key)) {
    appHotkeyRoot.dataset.message = 'ใช้ปุ่มตัวอักษรหรือเลข 0–9 ได้';
    return;
  }
  const editingWikiKey = hotkeyCaptureId === 'wikiLookup';
  if (editingWikiKey && (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey)) {
    appHotkeyRoot.dataset.message = 'คีย์ค้นหาไอเทมใช้ Ctrl + ปุ่มตัวอักษร/เลข เพื่อไม่ชนปุ่มเดี่ยวในเกม';
    return;
  }
  if (!editingWikiKey && !(event.ctrlKey && event.altKey) && !(event.ctrlKey && event.shiftKey) && !(event.altKey && event.shiftKey)) {
    appHotkeyRoot.dataset.message = 'ต้องมีปุ่มประกอบอย่างน้อย 2 ปุ่ม เช่น Ctrl + Alt + K เพื่อไม่ชนปุ่มควบคุมในเกม';
    return;
  }
  const parts = [];
  if (event.ctrlKey || event.metaKey) parts.push('CommandOrControl');
  if (event.altKey) parts.push('Alt');
  if (event.shiftKey) parts.push('Shift');
  parts.push(key);
  const accelerator = parts.join('+');
  const duplicate = Object.entries(currentAppHotkeys).find(([id, item]) => id !== hotkeyCaptureId && item.accelerator === accelerator);
  if (duplicate) {
    appHotkeyRoot.dataset.message = `ปุ่มนี้ซ้ำกับ “${duplicate[1].label}”`;
    return;
  }
  const result = await bridge.setAppHotkey(hotkeyCaptureId, accelerator);
  if (!result?.ok) {
    appHotkeyRoot.dataset.message = result?.reason || 'ตั้งคีย์ลัดไม่สำเร็จ';
    return;
  }
  appHotkeyRoot.dataset.message = `บันทึก ${formatAppAccelerator(accelerator)} แล้ว`;
  hotkeyCaptureId = '';
  await loadAppHotkeys();
});
loadAppHotkeys();
if (helpDialog) helpDialog.addEventListener('close', () => {
  state.helpOpen = false;
  scheduleLayout();
});

els.checkUpdate.addEventListener('click', () => {
  if (state.update.status === 'downloaded') bridge.installUpdate();
  else bridge.checkForUpdates();
});

const ramPill = document.getElementById('ram-pill');
if (ramPill) {
  const openProcesses = () => bridge.openProcessWindow();
  ramPill.addEventListener('click', openProcesses);
  ramPill.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      openProcesses();
    }
  });
}

window.addEventListener('resize', scheduleLayout);

const resizeObserver = new ResizeObserver(() => scheduleLayout());
els.slots.forEach((dom) => {
  if (!dom) return;
  resizeObserver.observe(dom.root);
  resizeObserver.observe(dom.host);
});

/* ------------------------------------------------------------------ */
/* รับข้อมูลจาก main process                                           */
/* ------------------------------------------------------------------ */

bridge.onSlots((list) => {
  if (!Array.isArray(list)) return;
  for (const incoming of list) {
    if (!incoming || typeof incoming.index !== 'number') continue;
    const slot = state.slots[incoming.index];
    if (!slot) continue;
    Object.assign(slot, incoming);
    state.muted[incoming.index] = Boolean(slot.muted);
    renderSlot(incoming.index);
  }
  if (state.night.active) renderNight();
  renderTopbar();
  saveUi();
  scheduleLayout();
});

bridge.onSlotRename((payload) => {
  if (!payload || !Number.isInteger(payload.index)) return;
  setName(payload.index, payload.name);
});

// เปลี่ยนจากถาดระบบ: ให้ UI ซ่อน/แสดงตรงกับ main
bridge.onSlotVisibility((payload) => {
  if (!payload || !Number.isInteger(payload.index)) return;
  const index = payload.index;
  if (index < 0 || index >= state.hidden.length) return;
  state.hidden[index] = Boolean(payload.hidden);
  if (!state.hidden[index]) state.closed[index] = false;
  renderSlot(index);
  syncScreens();
  renderEmptyState();
});

bridge.onSlotFocus((index) => {
  if (!Number.isInteger(index) || !els.slots[index]) return;
  state.frontWindow = index;
  state.frontTool = '';
  applyWindowZ();
});

bridge.onSlotOverlayPointer((payload) => {
  if (!payload || !Number.isInteger(payload.index) || !els.slots[payload.index]) return;
  const { index, phase, x, y } = payload;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return;
  if (phase === 'start') {
    const area = els.slotsRoot.getBoundingClientRect();
    if (area.width < 1 || area.height < 1) return;
    focusGameWindow(index);
    const edge = String(payload.edge || '');
    const kind = payload.kind === 'resize' && edge ? 'resize' : 'move';
    const rect = els.slots[index].root.getBoundingClientRect();
    state.overlayDrag = { index, kind, edge, x, y, area, rect, box: { ...state.windows[index] }, moved: false, previewKey: '' };
    return;
  }
  const operation = state.overlayDrag;
  if (!operation || operation.index !== index) return;
  if (phase === 'move') {
    const dx = x - operation.x;
    const dy = y - operation.y;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) operation.moved = true;
    if (!operation.moved) return;
    if (operation.kind === 'resize') resizeWindowFromRect(index, operation, dx, dy);
    else applyWindowBox(index, {
      ...operation.box,
      x: (operation.area.width * operation.box.x + dx) / operation.area.width,
      y: (operation.area.height * operation.box.y + dy) / operation.area.height
    });
    const preview = operation.kind === 'resize'
      ? [previewRect(operation.area, state.windows[index], `ปรับขนาดจอ ${index + 1}`)]
      : gamePreviewRects(index, x, y, operation.area);
    updateDragPreview(operation, preview);
    return;
  }
  if (phase === 'stop') {
    if (operation.moved) {
      if (operation.kind === 'move') snapGameWindow(index, x, y);
      saveUi();
    }
    state.overlayDrag = null;
    bridge.hideSnapPreview();
    scheduleLayout();
  }
});
bridge.onSlotOverlayAction((payload) => {
  if (!payload || !Number.isInteger(payload.index) || !els.slots[payload.index]) return;
  const { index, action } = payload;
    if (action === 'close') {
    state.closed[index] = true;
    state.hidden[index] = false;
    bridge.slotAction(index, 'close');
    syncScreens();
    showToast(`ปิดจอ #${index + 1} แล้ว`, 'success', 1200);
    return;
  }
  if (action === 'maximize') {
    toggleMaximize(index);
    return;
  }
  if (action === 'hide') {
    state.hidden[index] = true;
    applySplit();
    scheduleLayout();
    bridge.slotAction(index, 'hide');
    return;
  }
  if (action === 'sleep') {
    bridge.slotAction(index, state.slots[index].sleeping ? 'wake' : 'sleep');
  } else   if (action === 'reload') {
    bridge.slotAction(index, 'reload');
    showToast(`รีเฟรชจอ #${index + 1} แล้ว`, 'info');
  } else if (action === 'mute') {
    const wasMuted = state.slots[index]?.muted;
    bridge.slotAction(index, 'mute');
    showToast((wasMuted ? 'เปิดเสียง' : 'ปิดเสียง') + `จอ #${index + 1} แล้ว`, 'info');
  } else if (action === 'helper') {
    bridge.slotAction(index, 'helper');
  }
});

bridge.onNight((night) => {
  if (!night || typeof night !== 'object') return;
  const wasActive = state.night.active;
  state.night = { ...state.night, ...night };
  renderNight();
  if (state.night.active !== wasActive) {
    showToast(state.night.active ? 'เปิด Night Mode แล้ว' : 'ปิด Night Mode แล้ว', 'info');
    if (state.night.active && Object.keys(state.telemetryCapture).length === 0) loadTelemetryCapture();
  }
  if (!state.night.active) scheduleLayout();
});

bridge.onNightStats((payload) => {
  if (!payload || !Array.isArray(payload.slots)) return;
  for (const entry of payload.slots) {
    if (entry && typeof entry.index === 'number') state.nightStats[entry.index] = entry.stats || null;
  }
  if (state.night.active) renderNight();
});

bridge.onNightEmergency(() => {
  state.night = { ...state.night, throttle: false };
  renderNight();
  if (els.nightNote) els.nightNote.textContent = 'ปิด Night throttling แล้ว; จอที่หลับแยกจอยังคงลดงานเบื้องหลัง · เกมและเซสชันไม่รีโหลด';
});

bridge.onMetrics((metrics) => {
  if (!metrics) return;
  state.totalRam = metrics.total || 0;
  els.ramTotal.textContent = state.totalRam ? formatMb(state.totalRam) : '–';
  if (Array.isArray(metrics.slots)) {
    state.slots.forEach((slot, index) => {
      slot.ram = metrics.slots[index] || 0;
      slot.ramOwn = Array.isArray(metrics.own) ? metrics.own[index] || 0 : slot.ram;
      slot.ramShared = Array.isArray(metrics.shared) ? metrics.shared[index] || 0 : 0;
      slot.cpu = Array.isArray(metrics.cpu) ? metrics.cpu[index] || 0 : 0;
      paintSlotRam(els.slots[index], slot);
    });
  }
  if (state.night.active) renderNight();
});

bridge.onPower((list) => {
  if (!Array.isArray(list)) return;
  list.forEach((entry) => {
    if (!entry || typeof entry.index !== 'number') return;
    state.power[entry.index] = entry;
  });
  if (state.night.active) renderAllPower();
});

bridge.onUpdate((update) => {
  if (!update) return;
  state.update = { ...state.update, ...update };
  renderUpdate();
  renderTopbar();
});

bridge.onBot(renderBot);
bridge.onWorkspace(renderWorkspace);
bridge.onToastInline((msg) => {
  if (!msg) return;
  if (typeof msg === 'string') { showToast(msg, 'info'); return; }
  showToast(String(msg.message || msg.text || ''), msg.type || 'info', msg.duration || 3000);
});
bridge.onTools((tools) => {
  const open = new Set((tools && tools.open) || []);
  state.tools = Object.fromEntries(TOOL_KEYS.map((name) => [name, open.has(name)]));
  renderToolWindows();
  renderWorkspaceTabs();
});
bridge.onToolTabSelect((tool) => selectToolTab(tool));
bridge.onWikiItemOpen(() => {
  state.tools.wiki = true;
  for (const other of TOOL_KEYS) if (other !== 'wiki' && !state.detachedTools[other]) state.tools[other] = false;
  if (state.tools[state.selectedTool] && !state.detachedTools[state.selectedTool] && state.toolWindows[state.selectedTool]) {
    state.toolWindows.wiki = { ...state.toolWindows[state.selectedTool] };
  }
  state.selectedTool = 'wiki';
  state.frontTool = 'wiki';
  state.frontWindow = -1;
  state.toolWindows.wiki = { x: 0.02, y: 0.04, w: 0.4, h: 0.8 };
  renderToolWindows();
  saveUi();
});
bridge.onToolFocus((tool) => {
  if (!Object.hasOwn(state.tools, tool)) return;
  state.frontTool = tool;
  if (!state.detachedTools[tool]) {
    state.selectedTool = tool;
    for (const other of TOOL_KEYS) if (other !== tool && !state.detachedTools[other]) state.tools[other] = false;
  }
  state.frontWindow = -1;
  renderToolWindows();
  applyWindowZ();
});
bridge.onToolOverlayPointer((payload) => {
  if (!payload || !Object.hasOwn(state.tools, payload.tool) || !state.tools[payload.tool]) return;
  const { tool, phase, x, y } = payload;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return;
  if (phase === 'start') {
    const area = els.toolHost.getBoundingClientRect();
    if (area.width < 1 || area.height < 1) return;
    state.frontTool = tool;
    const edge = String(payload.edge || '');
    const kind = payload.kind === 'resize' && edge ? 'resize' : 'move';
    const rect = els.toolWindows[tool].getBoundingClientRect();
    state.toolOverlayDrag = { tool, kind, edge, x, y, area, rect, box: { ...state.toolWindows[tool] }, moved: false, previewKey: '' };
    return;
  }
  const operation = state.toolOverlayDrag;
  if (!operation || operation.tool !== tool) return;
  if (phase === 'move') {
    const dx = x - operation.x;
    const dy = y - operation.y;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) operation.moved = true;
    if (!operation.moved) return;
    if (operation.kind === 'resize') resizeToolWindowFromRect(tool, operation, dx, dy);
    else applyToolWindowBox(tool, {
      ...operation.box,
      x: operation.box.x + dx / operation.area.width,
      y: operation.box.y + dy / operation.area.height
    });
    const preview = operation.kind === 'resize'
      ? [previewRect(operation.area, state.toolWindows[tool], `ปรับขนาด${toolLabel(tool)}`)]
      : toolPreviewRects(tool, operation.area, state.toolWindows[tool], x, y);
    updateDragPreview(operation, preview);
    return;
  }
  if (phase === 'stop') {
    if (operation.moved) {
      const placement = getSnapPlacement(x, y, operation.area);
      if (placement && operation.kind === 'move') {
        applyToolWindowBox(tool, placement.box);
        const partner = TOOL_KEYS.find((candidate) => candidate !== tool && state.tools[candidate] && state.detachedTools[candidate]);
        if (placement.partner && partner) applyToolWindowBox(partner, placement.partner);
      }
      const toolButtons = document.querySelector('.top-action-group[aria-label="เครื่องมือ"]');
      const tabsBounds = toolButtons && toolButtons.getBoundingClientRect();
      if (state.detachedTools[tool] && tabsBounds
        && x >= tabsBounds.left && x <= tabsBounds.right
        && y >= tabsBounds.top - 18 && y <= tabsBounds.bottom + 18) {
        const previous = state.selectedTool;
        state.detachedTools[tool] = false;
        state.tools[tool] = true;
        if (previous !== tool && !state.detachedTools[previous]) state.tools[previous] = false;
        if (previous !== tool && state.toolWindows[previous]) state.toolWindows[tool] = { ...state.toolWindows[previous] };
        state.selectedTool = tool;
        state.frontTool = tool;
        bridge.setToolVisible(previous, Boolean(state.tools[previous]));
        bridge.setToolVisible(tool, true);
        renderToolWindows();
      }
      saveUi();
    }
    state.toolOverlayDrag = null;
    bridge.hideSnapPreview();
    scheduleLayout();
  }
});
bridge.onToolOverlayAction((payload) => {
  if (!payload || !TOOL_KEYS.includes(payload.tool)) return;
  if (payload.action === 'maximize') {
    toggleToolMaximize(payload.tool);
    return;
  }
  if (payload.action === 'hide') {
    setToolOpen(payload.tool, false);
    return;
  }
  // ปุ่ม ✕ บนหัวหน้าต่าง = ปิดเครื่องมือทั้งหมด (แท็บหายไปด้วย)
  closeAllTools();
});
setupBotPanels();
setupGameWindowControls();
setupToolWindowControls();



/* ------------------------------------------------------------------ */
/* เริ่มต้น + ตัวจับเวลา                                               */
/* ------------------------------------------------------------------ */

/* Ctrl+D ในหน้าต่างหลัก = เปิด Wiki Lookup (สำรองจาก before-input-event) */
document.addEventListener('keydown', (event) => {
  if (event.isComposing) return;
  if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return;
  if (String(event.key || '').toLowerCase() !== 'd') return;
  const target = event.target;
  const tag = target && target.tagName ? target.tagName.toLowerCase() : '';
  if (tag === 'input' || tag === 'textarea' || (target && target.isContentEditable)) return;
  event.preventDefault();
  event.stopPropagation();
  event.stopImmediatePropagation();
  if (bridge.wikiLookup) bridge.wikiLookup();
}, true);

(async function boot() {
  try {
    const initial = await bridge.initial();
    if (initial) {
      state.version = initial.version || '';
      if (initial.update) state.update = { ...state.update, ...initial.update };
      if (initial.night) state.night = { ...state.night, ...initial.night };
      renderWorkspace(initial.workspace || { active: 'games' });
      if (initial.bot) renderBot(initial.bot);
      for (const slot of initial.slots || []) {
        if (slot && typeof slot.index === 'number' && state.slots[slot.index]) {
          Object.assign(state.slots[slot.index], slot);
        }
      }
    }
  } catch (error) {
    console.error('โหลดสถานะเริ่มต้นไม่สำเร็จ', error);
  }

  els.names.forEach((label, index) => {
    if (label) label.textContent = state.names[index];
  });
  state.closed.forEach((closed, index) => {
    if (closed) bridge.slotAction(index, 'sleep');
    else bridge.slotAction(index, 'wake');
  });
  // คืนสถานะเสียงที่จำไว้ (เฉพาะเมื่อต่างจากค่าที่ main รู้อยู่)
  state.slots.forEach((slot, index) => {
    if (savedUi.muted && savedUi.muted[index] && !slot.muted && !slot.sleeping) bridge.slotAction(index, 'mute');
  });
  if (state.mode !== 'split') {
    bridge.activateWorkspace(state.mode === 'left' ? 'game1' : state.mode === 'right' ? 'game2' : 'games');
  }
  applyMode();
  syncScreens();
  state.hidden.forEach((hidden, index) => {
    if (hidden) bridge.slotAction(index, 'hide');
  });
  renderAll();
  renderNight();
  scheduleLayout();
  // เปิดเทเลเมทรีเป็นหน้าเครื่องมือแรกทุกครั้งที่เปิดหน้าต่างหลัก
  // หน้าต่าง helper ใช้ renderer ไฟล์เดียวกัน แต่ไม่ควรสั่งเปิดเครื่องมือเพิ่ม
  if (!helperPanelMode) {
    state.selectedTool = 'telemetry';
    bridge.openTool('telemetry');
  }
})();

// ข้อความสถานะที่ถูกตัดด้วย ... ให้ชี้เมาส์แล้วเห็นข้อความเต็ม
document.querySelectorAll('#night-ocr-status, #night-notify-status, #night-bot-status').forEach((element) => {
  const sync = () => { element.title = element.textContent || ''; };
  new MutationObserver(sync).observe(element, { childList: true, characterData: true, subtree: true });
  sync();
});

setInterval(() => {
  // Night Mode: ไม่ต้องคำนวณ/วาด UI ทุกวินาที (เกมยังทำงานปกติ)
  if (state.night.active) return;
  state.slots.forEach((_slot, index) => updateSleepText(index));
  els.screenChips.forEach((_chip, index) => renderScreenChip(index));

  // กันกรณีจอเปลี่ยน scale / ย้ายหน้าต่างระหว่างมอนิเตอร์ แล้วตำแหน่งไม่ตรง
  const signature = els.slots
    .map((dom) => {
      if (!dom) return 'x';
      const rect = dom.host.getBoundingClientRect();
      return [rect.left, rect.top, rect.width, rect.height]
        .map((value) => Math.round(value))
        .join(',');
    })
    .join('|');

  if (signature !== lastLayoutSignature) {
    lastLayoutSignature = signature;
    scheduleLayout();
  }
}, 1000);
}

// Toast notification system (inline toast อยู่ใน topbar ซึ่งไม่โดน BrowserViews บัง)
// รองรับ queue: toast ใหม่จะรอให้ toast เดิมหายก่อน แล้วค่อยแสดง; robust ต่อ rapid calls
const toastQueue = [];
let toastBusy = false;
let toastFadeTimer = null;
function showToast(message, type = 'info', duration = 3000) {
  const safeDuration = Math.max(0, Number(duration) || 0);
  const toast = document.getElementById('toast-inline');
  // แทนที่ toast เดิมทันทีเมื่อมี toast ใหม่ เพื่อไม่ให้คิวสะสมและดีเลย์
  if (toastBusy && toast) {
    if (toast._timer) { clearTimeout(toast._timer); toast._timer = null; }
    if (toastFadeTimer) { clearTimeout(toastFadeTimer); toastFadeTimer = null; }
    toastQueue.length = 0;
    toastBusy = false;
  }
  toastQueue.push({ message: String(message ?? ''), type: type || 'info', duration: safeDuration });
  if (!toastBusy) processToastQueue();
}
function resetToastState(toast) {
  if (toast) {
    if (toast._timer) { clearTimeout(toast._timer); toast._timer = null; }
    if (toastFadeTimer) { clearTimeout(toastFadeTimer); toastFadeTimer = null; }
    toast.classList.remove('is-leaving');
    toast.hidden = true;
  }
  toastBusy = false;
}
function processToastQueue() {
  const toast = document.getElementById('toast-inline');
  if (!toast) { toastQueue.length = 0; toastBusy = false; return; }
  if (toastQueue.length === 0) { resetToastState(toast); return; }
  // clear any pending timers from a previous toast
  if (toast._timer) { clearTimeout(toast._timer); toast._timer = null; }
  if (toastFadeTimer) { clearTimeout(toastFadeTimer); toastFadeTimer = null; }
  toastBusy = true;
  const { message, type, duration } = toastQueue.shift();
  toast.textContent = message;
  toast.className = `toast-inline ${type}`;
  toast.hidden = false;
  // restart fade-in
  toast.style.animation = 'none';
  // force reflow
  void toast.offsetWidth;
  toast.style.animation = '';
  if (duration <= 0) {
    // immediate dismiss path
    toastFadeTimer = setTimeout(() => {
      toast.classList.add('is-leaving');
      toastFadeTimer = setTimeout(() => {
        toast.classList.remove('is-leaving');
        toast.hidden = true;
        toastFadeTimer = null;
        processToastQueue();
      }, 220);
    }, 0);
    return;
  }
  toast._timer = setTimeout(() => {
    toast._timer = null;
    toast.classList.add('is-leaving');
    toastFadeTimer = setTimeout(() => {
      toast.classList.remove('is-leaving');
      toast.hidden = true;
      toastFadeTimer = null;
      processToastQueue();
    }, 220);
  }, duration);
}
