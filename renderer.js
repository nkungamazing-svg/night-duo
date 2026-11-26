'use strict';

const bridge = window.api;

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
    return {
      names: [String(raw.names?.[0] || 'จอ #1'), String(raw.names?.[1] || 'จอ #2')],
      closed: [Boolean(raw.closed?.[0]), Boolean(raw.closed?.[1])],
      swapped: Boolean(raw.swapped),
      split: Number(raw.split) >= 20 && Number(raw.split) <= 80 ? Number(raw.split) : 50
    };
  } catch {
    return { names: ['จอ #1', 'จอ #2'], closed: [false, false], swapped: false, split: 50 };
  }
}

const savedUi = loadUi();

const state = {
  mode: 'split',
  slots: [createSlotState(0), createSlotState(1)],
  totalRam: 0,
  version: '',
  closed: savedUi.closed,
  swapped: savedUi.swapped,
  split: savedUi.split,
  names: savedUi.names,
  pin: false,
  update: {
    status: 'idle',
    message: '',
    percent: 0,
    version: '',
    availableVersion: ''
  },
  updateHidden: false,
  lastUpdateStatus: 'idle'
};

const els = {
  ramTotal: document.getElementById('ram-total'),
  version: document.getElementById('version-chip'),
  swap: document.getElementById('btn-swap'),
  splitter: document.getElementById('splitter'),
  screenChips: Array.from(document.querySelectorAll('.screen-chip')),
  names: Array.from(document.querySelectorAll('[data-role="name"]')),
  footerVersion: document.getElementById('footer-version'),
  sleepAll: document.getElementById('btn-sleep-all'),
  sleepAllLabel: document.getElementById('sleep-all-label'),
  sleepAllIcon: document.querySelector('#btn-sleep-all use'),
  checkUpdate: document.getElementById('btn-check-update'),
  updateLabel: document.getElementById('update-label'),
  slotsRoot: document.getElementById('slots'),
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

function statusInfo(slot) {
  if (slot.sleeping) return 'หลับอยู่';
  if (slot.error) return 'โหลดไม่สำเร็จ';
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

function renderSlot(index) {
  const slot = state.slots[index];
  const dom = els.slots[index];
  if (!slot || !dom) return;

  dom.root.classList.toggle('is-sleeping', Boolean(slot.sleeping));
  dom.root.classList.toggle('is-error', Boolean(slot.error));
  dom.root.classList.toggle('is-loading', Boolean(slot.loading) && !slot.sleeping && !slot.error);
  dom.root.classList.toggle('is-ready', !slot.loading && !slot.error && !slot.sleeping);

  dom.statusText.textContent = statusInfo(slot);
  dom.ram.textContent = `RAM ${slot.ram ? formatMb(slot.ram) : '–'} MB`;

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

  if (dom.sleepIcon) {
    dom.sleepIcon.setAttribute('href', slot.sleeping ? '#i-sun' : '#i-moon');
  }
  if (dom.sleepLabel) dom.sleepLabel.textContent = slot.sleeping ? 'ปลุก' : 'หลับ';
  dom.sleep.title = slot.sleeping ? 'ปลุกจอนี้' : 'โหมดหลับ (เกมยังทำงาน)';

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
  els.version.textContent = `v${state.version || '1.0.0'}`;
  if (els.footerVersion) els.footerVersion.textContent = `v${state.version || '1.0.0'}`;
  els.ramTotal.textContent = state.totalRam ? formatMb(state.totalRam) : '–';

  const allSleeping = state.slots.every((slot) => slot.sleeping);
  els.sleepAllLabel.textContent = allSleeping ? 'ปลุกทั้งหมด' : 'หลับทั้งหมด';
  els.sleepAllIcon.setAttribute('href', allSleeping ? '#i-sun' : '#i-moon');

  renderUpdateButton();
}

function renderUpdateButton() {
  const update = state.update;
  const busy = update.status === 'checking' || update.status === 'downloading';
  els.checkUpdate.disabled = busy;
  els.checkUpdate.classList.toggle('is-busy', busy);
  els.checkUpdate.classList.toggle('is-ready', update.status === 'downloaded');

  let label = 'ตรวจสอบอัปเดต';
  if (update.status === 'checking') label = 'กำลังตรวจสอบ…';
  else if (update.status === 'available') label = `อัปเดต v${update.availableVersion || ''}`.trim();
  else if (update.status === 'downloading') label = `ดาวน์โหลด ${Math.round(update.percent || 0)}%`;
  else if (update.status === 'downloaded') label = 'ติดตั้งอัปเดต';
  else if (update.status === 'not-available') label = 'ล่าสุดแล้ว';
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
  renderTopbar();
  renderUpdate();
  renderSlot(0);
  renderSlot(1);
}

/* ------------------------------------------------------------------ */
/* Layout: บอกตำแหน่งของพื้นที่เกมให้ main process                     */
/* ------------------------------------------------------------------ */

let layoutScheduled = false;
let lastLayoutSignature = '';

function pushLayout() {
  const rects = els.slots.map((dom, index) => {
    const slot = state.slots[index];
    if (!dom || !slot || state.closed[index] || slot.sleeping || slot.error) return null;
    const rect = dom.host.getBoundingClientRect();
    if (rect.width < 40 || rect.height < 40) return null;
    return { x: rect.left, y: rect.top, width: rect.width, height: rect.height };
  });
  bridge.setLayout(rects);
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
        names: state.names,
        closed: state.closed,
        swapped: state.swapped,
        split: state.split
      })
    );
  } catch {
    /* ignore */
  }
}

function applySplit() {
  const both = !state.closed[0] && !state.closed[1];
  if (state.mode === 'split' && both) {
    const left = Math.max(1, state.split) / 100;
    const right = Math.max(1, 100 - state.split) / 100;
    els.slotsRoot.style.gridTemplateColumns = `minmax(0, ${left}fr) 5px minmax(0, ${right}fr)`;
  } else {
    els.slotsRoot.style.gridTemplateColumns = '';
  }
}

function syncScreens() {
  els.slots.forEach((dom, index) => {
    if (!dom) return;
    dom.root.classList.toggle('closed', Boolean(state.closed[index]));
  });
  els.screenChips.forEach((chip, index) => {
    chip.classList.toggle('active', !state.closed[index]);
  });
  els.slotsRoot.classList.toggle('swapped', state.swapped);
  els.slotsRoot.classList.toggle('single', Boolean(state.closed[0]) !== Boolean(state.closed[1]));
  applySplit();
  scheduleLayout();
  saveUi();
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

/* ------------------------------------------------------------------ */
/* เหตุการณ์จากผู้ใช้                                                   */
/* ------------------------------------------------------------------ */

document.querySelectorAll('.segmented [data-mode]').forEach((button) => {
  button.addEventListener('click', () => {
    state.mode = button.dataset.mode;
    applyMode();
  });
});

els.slots.forEach((dom, index) => {
  if (!dom) return;
  dom.root.addEventListener('click', (event) => {
    const button = event.target.closest('[data-action]');
    if (!button || button.disabled) return;

    const action = button.dataset.action;
    if (action === 'sleep') {
      bridge.slotAction(index, state.slots[index].sleeping ? 'wake' : 'sleep');
    } else if (action === 'close') {
      const other = index === 0 ? 1 : 0;
      if (state.closed[other]) return;
      state.closed[index] = true;
      bridge.slotAction(index, 'close');
      syncScreens();
    } else {
      bridge.slotAction(index, action);
    }
  });
});

document.getElementById('btn-wiki').addEventListener('click', () => {
  bridge.openTool('wiki');
});

document.getElementById('btn-planner').addEventListener('click', () => {
  bridge.openTool('planner');
});

if (els.swap) {
  els.swap.addEventListener('click', () => {
    state.swapped = !state.swapped;
    syncScreens();
  });
}

els.screenChips.forEach((chip, index) => {
  chip.addEventListener('click', () => {
    if (state.closed[index]) {
      state.closed[index] = false;
      bridge.slotAction(index, 'wake');
      syncScreens();
      return;
    }
    const other = index === 0 ? 1 : 0;
    if (state.closed[other]) return; // ต้องเหลืออย่างน้อยหนึ่งจอ
    state.closed[index] = true;
    bridge.slotAction(index, 'close');
    syncScreens();
  });
});

els.names.forEach((label, index) => {
  if (!label) return;
  label.addEventListener('dblclick', (event) => {
    event.preventDefault();
    startRename(index);
  });
});

if (els.splitter) {
  let dragging = false;
  els.splitter.addEventListener('pointerdown', (event) => {
    if (state.mode !== 'split') return;
    dragging = true;
    els.splitter.setPointerCapture(event.pointerId);
    document.body.style.cursor = 'col-resize';
  });
  els.splitter.addEventListener('pointermove', (event) => {
    if (!dragging) return;
    const rect = els.slotsRoot.getBoundingClientRect();
    if (rect.width < 100) return;
    const ratio = ((event.clientX - rect.left) / rect.width) * 100;
    state.split = Math.max(20, Math.min(80, ratio));
    applySplit();
    scheduleLayout();
  });
  const stop = () => {
    if (!dragging) return;
    dragging = false;
    document.body.style.cursor = '';
    saveUi();
  };
  els.splitter.addEventListener('pointerup', stop);
  els.splitter.addEventListener('pointercancel', stop);
}

els.sleepAll.addEventListener('click', () => {
  const allSleeping = state.slots.every((slot) => slot.sleeping);
  bridge.sleepAll(!allSleeping);
});

els.checkUpdate.addEventListener('click', () => {
  if (state.update.status === 'downloaded') bridge.installUpdate();
  else bridge.checkForUpdates();
});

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
    renderSlot(incoming.index);
  }
  renderTopbar();
  scheduleLayout();
});

bridge.onMetrics((metrics) => {
  if (!metrics) return;
  state.totalRam = metrics.total || 0;
  els.ramTotal.textContent = state.totalRam ? formatMb(state.totalRam) : '–';
  if (Array.isArray(metrics.slots)) {
    state.slots.forEach((slot, index) => {
      slot.ram = metrics.slots[index] || 0;
      const dom = els.slots[index];
      if (dom) dom.ram.textContent = `RAM ${slot.ram ? formatMb(slot.ram) : '–'} MB`;
    });
  }
});

bridge.onUpdate((update) => {
  if (!update) return;
  state.update = { ...state.update, ...update };
  renderUpdate();
  renderTopbar();
});



/* ------------------------------------------------------------------ */
/* เริ่มต้น + ตัวจับเวลา                                               */
/* ------------------------------------------------------------------ */

(async function boot() {
  try {
    const initial = await bridge.initial();
    if (initial) {
      state.version = initial.version || '';
      if (initial.update) state.update = { ...state.update, ...initial.update };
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
  });
  applyMode();
  syncScreens();
  renderAll();
  scheduleLayout();
})();

setInterval(() => {
  updateSleepText(0);
  updateSleepText(1);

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
