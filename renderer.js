'use strict';

const bridge = window.api;
const helperQuery = new URLSearchParams(location.search);
const helperPanelMode = helperQuery.get('helper') === '1';
const helperPanelIndex = Math.max(0, Math.min(1, Number(helperQuery.get('slot')) || 0));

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
    const windows = Array.isArray(raw.windows) && raw.windows.length >= 2
      ? raw.windows.slice(0, 2).map((box) => ({
          x: Math.max(0, Math.min(0.9, Number(box.x) || 0)),
          y: Math.max(0, Math.min(0.9, Number(box.y) || 0)),
          w: Math.max(0.25, Math.min(1, Number(box.w) || 0.5)),
          h: Math.max(0.3, Math.min(1, Number(box.h) || 1))
        }))
      : null;
    return {
      names: Array.from({ length: 2 }, (_, i) => String(raw.names?.[i] || `จอ #${i + 1}`)),
      closed: Array.from({ length: 2 }, (_, i) => Boolean(raw.closed?.[i])),
      hidden: Array.from({ length: 2 }, (_, i) => Boolean(raw.hidden?.[i])),
      swapped: Boolean(raw.swapped),
      split: Number(raw.split) >= 20 && Number(raw.split) <= 80 ? Number(raw.split) : 50,
      windows,
      toolWindows: raw.toolWindows && typeof raw.toolWindows === 'object' ? raw.toolWindows : null
    };
  } catch {
    return { names: ['จอ #1', 'จอ #2'], closed: [false, false], hidden: [false, false], swapped: false, split: 50, windows: null, toolWindows: null };
  }
}

const savedUi = loadUi();

const state = {
  mode: 'split',
  slots: Array.from({ length: 2 }, (_, index) => createSlotState(index)),
  totalRam: 0,
  version: '',
  closed: savedUi.closed,
  hidden: savedUi.hidden,
  swapped: savedUi.swapped,
  split: savedUi.split,
  names: savedUi.names,
  windows: savedUi.windows || [{ x: 0, y: 0, w: 0.5, h: 1 }, { x: 0.5, y: 0, w: 0.5, h: 1 }],
  restoreWindows: [null, null],
  frontWindow: 0,
  overlayDrag: null,
  tools: { wiki: false, planner: false },
  toolWindows: savedUi.toolWindows || {
    wiki: { x: 0.08, y: 0.08, w: 0.48, h: 0.72 },
    planner: { x: 0.28, y: 0.13, w: 0.6, h: 0.7 }
  },
  frontTool: 'wiki',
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
  night: { active: false, throttle: false, metricsIntervalMs: 10000 }
};

const els = {
  ramTotal: document.getElementById('ram-total'),
  version: document.getElementById('version-chip'),
  swap: document.getElementById('btn-swap'),
  screenChips: Array.from(document.querySelectorAll('.screen-chip')),
  names: Array.from(document.querySelectorAll('[data-role="name"]')),
  footerVersion: document.getElementById('footer-version'),
  nightButton: document.getElementById('btn-night-mode'),
  nightIcon: document.querySelector('#btn-night-mode use'),
  nightLabel: document.getElementById('night-mode-label'),
  nightPanel: document.getElementById('night-panel'),
  nightExit: document.getElementById('btn-night-exit'),
  nightToggle: document.getElementById('night-throttle'),
  nightThrottleOff: document.getElementById('btn-night-throttle-off'),
  nightNote: document.getElementById('night-note'),
  checkUpdate: document.getElementById('btn-check-update'),
  updateLabel: document.getElementById('update-label'),
  slotsRoot: document.getElementById('slots'),
  toolHost: document.getElementById('tool-host'),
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
  dom.ram.textContent = `RAM ${slot.ram ? formatMb(slot.ram) : '–'} MB`;
  const highRam = Number(slot.ram) >= 2600;
  dom.ram.classList.toggle('is-high', highRam);
  dom.ram.title = highRam
    ? 'RAM ของจอนี้สูงมาก (เกิน 2.6 GB) — ถ้าเกมสะดุด ให้ปิดจอนี้แล้วเปิดใหม่เพื่อคืนแรม'
    : 'หน่วยความจำของโปรเซสจอนี้';

  const chip = els.screenChips[index];
  if (chip) {
    chip.classList.toggle('active', !isHidden);
    chip.title = isHidden ? `แสดงจอ #${index + 1}` : `ซ่อนจอ #${index + 1} (เกมยังทำงาน)`;
    const chipIcon = chip.querySelector('use');
    if (chipIcon) chipIcon.setAttribute('href', isHidden ? '#i-sun' : '#i-moon');
  }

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

  renderUpdateButton();
}

// Night Mode: ซ่อนหน้าต่างเกม/เครื่องมือ หยุด animation แล้วแสดงสรุปสถานะแทน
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
  if (els.nightThrottleOff) els.nightThrottleOff.disabled = !night.throttle;
  if (!night.active) return;

  state.slots.forEach((slot, index) => {
    const card = document.querySelector(`[data-night-slot="${index}"]`);
    if (!card) return;
    const name = card.querySelector('[data-night-name]');
    const status = card.querySelector('[data-night-status]');
    const ram = card.querySelector('[data-night-ram]');
    const inGame = card.querySelector('[data-night-game]');
    if (name) name.textContent = state.names[index];
    if (status) {
      status.textContent = slot.error
        ? `ปัญหา: ${slot.error.description || slot.error.code}`
        : slot.loading
          ? 'กำลังโหลด…'
          : 'ออนไลน์ · WebContents เดิม';
      status.classList.toggle('is-bad', Boolean(slot.error));
    }
    if (ram) ram.textContent = `RAM ${slot.ram ? formatMb(slot.ram) : '–'} MB`;
    if (inGame) {
      // บอทในเกมเป็นของหน้าเกมเอง: แอปไม่ส่งคำสั่ง/ไม่รีโหลด จึงไม่รายงานสถานะบอทของแอปที่นี่
      inGame.textContent = slot.error
        ? 'ในเกม: ตรวจสอบการเชื่อมต่อ'
        : 'ในเกม: ไม่ถูกแตะ (บอทในเกมทำงานต่อ)';
    }
  });

  if (els.nightNote) {
    els.nightNote.textContent = night.throttle
                ? 'Throttling เปิดอยู่ (ทดลอง) — ถ้าเกมช้าหรือบอทในเกมผิดปกติ ให้กด “ปิด Throttling ทันที” หรือ Ctrl+Alt+T'
      : 'ปิดเสียงทั้งสองจอแล้ว (คืนค่าเดิมเมื่อออก) · ไม่แตะ Throttling ของเกม · RAM monitor ทุก 10 วินาที · เกมและบอทในเกมทำงานต่อเนื่อง';
  }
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
  renderNight();
  renderTopbar();
  renderUpdate();
  renderSlot(0);
  renderSlot(1);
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
    const slot = state.slots[index];
    if (state.workspace === 'wiki' || state.workspace === 'planner'
      || !dom || !slot || state.closed[index] || slot.sleeping || slot.error) return null;
    const rect = dom.host.getBoundingClientRect();
    if (rect.width < 40 || rect.height < 40) return null;
    return { x: rect.left, y: rect.top, width: rect.width, height: rect.height };
  });
  const headers = els.slots.map((dom, index) => {
    if (!dom || state.closed[index] || state.slots[index].sleeping) return null;
    const head = dom.root.querySelector('.slot-head');
    const rect = head && head.getBoundingClientRect();
    if (!rect || rect.width < 40 || rect.height < 12) return null;
    return { x: rect.left, y: rect.top, width: rect.width, height: rect.height, name: state.names[index] };
  });
  const toolRects = {};
  const toolHeaders = {};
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
  bridge.setLayout({ slots: rects, headers, tools: toolRects, toolHeaders });
}

function renderWorkspace(workspace) {
  const active = workspace && ['games', 'game1', 'game2', 'game3', 'game4', 'wiki', 'planner'].includes(workspace.active) ? workspace.active : 'games';
  state.workspace = active;
  const gameWorkspace = active === 'games' || /^game[1-4]$/.test(active);
  els.slotsRoot.hidden = !gameWorkspace;
  renderToolWindows();
  applyMode();
  scheduleLayout();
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
        hidden: state.hidden,
        swapped: state.swapped,
        split: state.split,
        windows: state.windows,
        toolWindows: state.toolWindows
      })
    );
  } catch {
    /* ignore */
  }
}

function applyToolWindowBox(name, box) {
  const element = els.toolWindows[name];
  if (!element) return;
  const w = Math.max(0.25, Math.min(1, Number(box.w) || 0.5));
  const h = Math.max(0.3, Math.min(1, Number(box.h) || 0.7));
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

function renderToolWindows() {
  const anyOpen = Object.values(state.tools).some(Boolean);
  els.toolHost.hidden = !anyOpen;
  for (const [name, element] of Object.entries(els.toolWindows)) {
    element.hidden = !state.tools[name];
    element.classList.toggle('is-front', name === state.frontTool);
    if (state.toolWindows[name]) applyToolWindowBox(name, state.toolWindows[name]);
  }
  scheduleLayout();
}

function setToolOpen(name, open, focus = true) {
  if (!Object.hasOwn(state.tools, name)) return;
  state.tools[name] = Boolean(open);
  if (open && focus) {
    state.frontTool = name;
    state.frontWindow = -1;
  }
  bridge.setToolVisible(name, Boolean(open));
  renderToolWindows();
  saveUi();
}

function applySplit() {
  const open = state.closed
    .map((closed, index) => (closed || state.hidden[index]) ? -1 : index)
    .filter((index) => index >= 0);
  if (state.mode === 'split' && open.length >= 2) {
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
    // เหลือจอเดียว = ขยายเต็มพื้นที่ชั่วคราว (ไม่ทับตำแหน่งที่จำไว้)
    const box = open.length === 1 && open[0] === index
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

function syncScreens() {
  els.slots.forEach((dom, index) => {
    if (!dom) return;
    dom.root.classList.toggle('closed', Boolean(state.closed[index]));
  });
  els.screenChips.forEach((chip, index) => {
    chip.classList.toggle('active', !state.closed[index] && !state.hidden[index]);
  });
  els.slotsRoot.classList.toggle('single', state.closed.filter(Boolean).length === state.closed.length - 1);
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
  state.windows[index] = {
    x: Math.max(0, Math.min(1 - box.w, box.x)),
    y: Math.max(0, Math.min(1 - box.h, box.y)),
    w: Math.max(0.25, Math.min(1, box.w)),
    h: Math.max(0.3, Math.min(1, box.h))
  };
  state.mode = 'free';
  applyMode();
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

  // มุม = หนึ่งส่วนสี่ และจัดอีกจอซ้อนบน/ล่างในฝั่งเดียวกัน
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
    const rects = [previewRect(area, placement.box, `จอ ${index + 1}`)];
    const other = state.closed.findIndex((closed, slotIndex) => !closed && slotIndex !== index);
    if (other >= 0 && placement.partner) rects.push(previewRect(area, placement.partner, `จอ ${other + 1}`));
    return rects;
  }
  const box = state.windows[index];
  return box ? [previewRect(area, box, `จอ ${index + 1}`)] : [];
}

function toolPreviewRects(name, area, box, pointerX, pointerY) {
  const placement = getSnapPlacement(pointerX, pointerY, area);
  const current = placement ? placement.box : box;
  const otherName = name === 'wiki' ? 'planner' : 'wiki';
  const rects = [previewRect(area, current, name === 'wiki' ? 'วิกิ' : 'จำลองบิ้ว')];
  if (placement && placement.partner && state.tools[otherName]) rects.push(previewRect(area, placement.partner, otherName === 'wiki' ? 'วิกิ' : 'จำลองบิ้ว'));
  return rects;
}

function updateDragPreview(operation, rects) {
  const key = JSON.stringify(rects.map(({ x, y, width, height, label }) => [Math.round(x), Math.round(y), Math.round(width), Math.round(height), label]));
  if (operation.previewKey === key) return;
  operation.previewKey = key;
  bridge.showSnapPreview({ rects });
}

function setupToolToolbarDrag(name, button) {
  let operation = null;
  let suppressClick = false;
  button.title = 'คลิกเพื่อเปิด/ปิด · ลากปุ่มเพื่อย้ายหน้าต่าง';
  button.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    operation = {
      pointer: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      box: { ...(state.toolWindows[name] || { x: 0.08, y: 0.08, w: 0.48, h: 0.72 }) },
      moved: false,
      previewKey: ''
    };
    button.setPointerCapture(event.pointerId);
  });
  button.addEventListener('pointermove', (event) => {
    if (!operation || event.pointerId !== operation.pointer) return;
    const dx = event.clientX - operation.x;
    const dy = event.clientY - operation.y;
    if (!operation.moved && Math.abs(dx) < 5 && Math.abs(dy) < 5) return;
    if (!operation.moved) {
      operation.moved = true;
      suppressClick = true;
      setToolOpen(name, true);
      state.frontTool = name;
      bridge.focusTool(name);
      operation.area = els.toolHost.getBoundingClientRect();
    }
    const { area, box } = operation;
    if (!area || area.width < 1 || area.height < 1) return;
    applyToolWindowBox(name, {
      ...box,
      x: (operation.x - area.left + dx - 24) / area.width,
      y: (operation.y - area.top + dy - 18) / area.height
    });
    updateDragPreview(operation, toolPreviewRects(name, area, state.toolWindows[name], event.clientX, event.clientY));
  });
  const stop = (event) => {
    if (!operation || event.pointerId !== operation.pointer) return;
    if (operation.moved) {
      const { area } = operation;
      const placement = getSnapPlacement(event.clientX, event.clientY, area);
      const other = name === 'wiki' ? 'planner' : 'wiki';
      if (placement) {
        applyToolWindowBox(name, placement.box);
        if (state.tools[other]) applyToolWindowBox(other, placement.partner);
      }
      saveUi();
      scheduleLayout();
      bridge.hideSnapPreview();
      setTimeout(() => { suppressClick = false; }, 0);
    }
    operation = null;
  };
  button.addEventListener('pointerup', stop);
  button.addEventListener('pointercancel', stop);
  button.addEventListener('click', (event) => {
    if (!suppressClick) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    suppressClick = false;
  }, true);
}

function snapGameWindow(index, pointerX, pointerY) {
  const bounds = els.slotsRoot.getBoundingClientRect();
  const openSlots = state.closed.map((closed, slotIndex) => closed ? -1 : slotIndex).filter((slotIndex) => slotIndex >= 0);
  if (!bounds.width || !bounds.height) return;
  const placement = getSnapPlacement(pointerX, pointerY, bounds);
  if (!placement) return;
  state.windows[index] = placement.box;
  const other = openSlots.find((slotIndex) => slotIndex !== index);
  if (other >= 0 && placement.partner) state.windows[other] = placement.partner;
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
    const resize = dom.root.querySelector(`[data-resize-slot="${index}"]`);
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
      operation = { kind, pointer: event.pointerId, x: event.clientX, y: event.clientY, rect, area, moved: false, previewKey: '' };
      (kind === 'move' ? head : resize).setPointerCapture(event.pointerId);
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
        applyWindowBox(index, {
          ...box,
          w: Math.max(0.25, (operation.rect.width + dx) / area.width),
          h: Math.max(0.3, (operation.rect.height + dy) / area.height)
        });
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
    resize.addEventListener('pointerdown', (event) => start(event, 'resize'));
    resize.addEventListener('pointermove', move);
    resize.addEventListener('pointerup', stop);
    resize.addEventListener('pointercancel', stop);
  });
}

function setupToolWindowControls() {
  for (const name of Object.keys(els.toolWindows)) {
    const element = els.toolWindows[name];
    const head = element.querySelector('[data-tool-drag]');
    const resize = element.querySelector('[data-tool-resize]');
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
      operation = { kind, pointer: event.pointerId, x: event.clientX, y: event.clientY, rect, area, moved: false, previewKey: '' };
      (kind === 'move' ? head : resize).setPointerCapture(event.pointerId);
      element.classList.add('is-dragging');
      document.body.style.cursor = kind === 'move' ? 'grabbing' : 'nwse-resize';
    };
    const move = (event) => {
      if (!operation || event.pointerId !== operation.pointer) return;
      const dx = event.clientX - operation.x;
      const dy = event.clientY - operation.y;
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) operation.moved = true;
      const box = state.toolWindows[name];
      applyToolWindowBox(name, operation.kind === 'move'
        ? { ...box, x: (operation.rect.left - operation.area.left + dx) / operation.area.width, y: (operation.rect.top - operation.area.top + dy) / operation.area.height }
        : { ...box, w: (operation.rect.width + dx) / operation.area.width, h: (operation.rect.height + dy) / operation.area.height });
      const updatedBox = state.toolWindows[name];
      const preview = operation.kind === 'move'
        ? toolPreviewRects(name, operation.area, updatedBox, event.clientX, event.clientY)
        : [previewRect(operation.area, updatedBox, `ปรับขนาด${name === 'wiki' ? 'วิกิ' : 'จำลองบิ้ว'}`)];
      updateDragPreview(operation, preview);
      scheduleLayout();
    };
    const stop = (event) => {
      if (!operation || event.pointerId !== operation.pointer) return;
      const area = operation.area;
      if (operation.kind === 'move' && operation.moved) {
        const placement = getSnapPlacement(event.clientX, event.clientY, area);
        const other = name === 'wiki' ? 'planner' : 'wiki';
        if (placement) {
          applyToolWindowBox(name, placement.box);
          if (placement.partner && state.tools[other]) applyToolWindowBox(other, placement.partner);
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
    resize.addEventListener('pointerdown', (event) => start(event, 'resize'));
    resize.addEventListener('pointermove', move);
    resize.addEventListener('pointerup', stop);
    resize.addEventListener('pointercancel', stop);
  }
  document.querySelectorAll('[data-tool-hide],[data-tool-close]').forEach((button) => {
    button.addEventListener('click', () => setToolOpen(button.dataset.toolHide || button.dataset.toolClose, false));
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
    } else if (action === 'close') {
      if (state.closed.filter(Boolean).length >= state.closed.length - 1) return;
      state.closed[index] = true;
      bridge.slotAction(index, 'close');
      syncScreens();
    } else if (action === 'maximize') {
      toggleMaximize(index);
    } else if (action === 'hide') {
      state.hidden[index] = true;
      applySplit();
      scheduleLayout();
      bridge.slotAction(index, 'hide');
    } else {
      bridge.slotAction(index, action);
    }
  });
});

const wikiButton = document.getElementById('btn-wiki');
setupToolToolbarDrag('wiki', wikiButton);
wikiButton.addEventListener('click', () => {
  setToolOpen('wiki', !state.tools.wiki);
});

const plannerButton = document.getElementById('btn-planner');
setupToolToolbarDrag('planner', plannerButton);
plannerButton.addEventListener('click', () => {
  setToolOpen('planner', !state.tools.planner);
});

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
    // ปุ่ม 1/2 = ซ่อน (โหมดหลับ) / แสดง ไม่ทำลาย WebContents จึงกดพลาดได้โดยไม่ปิดจอถาวร
    const wasHidden = Boolean(state.hidden[index]);
    state.hidden[index] = !wasHidden;
    bridge.slotAction(index, wasHidden ? 'wake' : 'hide');
    renderSlot(index);
    applySplit();
    scheduleLayout();
    if (wasHidden) {
      state.closed[index] = false;
      syncScreens();
      focusGameWindow(index);
    }
  });
});

els.names.forEach((label, index) => {
  if (!label) return;
  label.addEventListener('dblclick', (event) => {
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
    state.overlayDrag = { index, x, y, area, box: { ...state.windows[index] }, moved: false, previewKey: '' };
    return;
  }
  const operation = state.overlayDrag;
  if (!operation || operation.index !== index) return;
  if (phase === 'move') {
    const dx = x - operation.x;
    const dy = y - operation.y;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) operation.moved = true;
    if (!operation.moved) return;
    applyWindowBox(index, {
      ...operation.box,
      x: (operation.area.left - operation.area.left + operation.area.width * operation.box.x + dx) / operation.area.width,
      y: (operation.area.top - operation.area.top + operation.area.height * operation.box.y + dy) / operation.area.height
    });
    updateDragPreview(operation, gamePreviewRects(index, x, y, operation.area));
    return;
  }
  if (phase === 'stop') {
    if (operation.moved) {
      snapGameWindow(index, x, y);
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
    if (state.closed.filter(Boolean).length >= state.closed.length - 1) return;
    state.closed[index] = true;
    bridge.slotAction(index, 'close');
    syncScreens();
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
  } else if (action === 'reload' || action === 'mute') {
    bridge.slotAction(index, action);
  }
});

bridge.onNight((night) => {
  if (!night || typeof night !== 'object') return;
  state.night = { ...state.night, ...night };
  renderNight();
  if (!state.night.active) scheduleLayout();
});

bridge.onNightEmergency(() => {
  state.night = { ...state.night, throttle: false };
  renderNight();
  if (els.nightNote) els.nightNote.textContent = 'ปิด Throttling แล้ว (โหมดปลอดภัย) — เกมและเซสชันยังทำงานต่อเนื่อง';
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
  if (state.night.active) renderNight();
});

bridge.onUpdate((update) => {
  if (!update) return;
  state.update = { ...state.update, ...update };
  renderUpdate();
  renderTopbar();
});

bridge.onBot(renderBot);
bridge.onWorkspace(renderWorkspace);
bridge.onTools((tools) => {
  const open = new Set((tools && tools.open) || []);
  state.tools = { wiki: open.has('wiki'), planner: open.has('planner') };
  renderToolWindows();
});
bridge.onWikiItemOpen(() => {
  state.tools.wiki = true;
  state.frontTool = 'wiki';
  state.frontWindow = -1;
  state.toolWindows.wiki = { x: 0.02, y: 0.04, w: 0.4, h: 0.8 };
  renderToolWindows();
  saveUi();
});
bridge.onToolFocus((tool) => {
  if (!Object.hasOwn(state.tools, tool)) return;
  state.frontTool = tool;
  state.frontWindow = -1;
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
    state.toolOverlayDrag = { tool, x, y, area, box: { ...state.toolWindows[tool] }, moved: false, previewKey: '' };
    return;
  }
  const operation = state.toolOverlayDrag;
  if (!operation || operation.tool !== tool) return;
  if (phase === 'move') {
    const dx = x - operation.x;
    const dy = y - operation.y;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) operation.moved = true;
    if (!operation.moved) return;
    applyToolWindowBox(tool, {
      ...operation.box,
      x: operation.box.x + dx / operation.area.width,
      y: operation.box.y + dy / operation.area.height
    });
    updateDragPreview(operation, toolPreviewRects(tool, operation.area, state.toolWindows[tool], x, y));
    return;
  }
  if (phase === 'stop') {
    if (operation.moved) {
      const placement = getSnapPlacement(x, y, operation.area);
      const other = tool === 'wiki' ? 'planner' : 'wiki';
      if (placement) {
        applyToolWindowBox(tool, placement.box);
        if (placement.partner && state.tools[other]) applyToolWindowBox(other, placement.partner);
      }
      saveUi();
    }
    state.toolOverlayDrag = null;
    bridge.hideSnapPreview();
    scheduleLayout();
  }
});
bridge.onToolOverlayAction(({ tool }) => {
  if (tool === 'wiki' || tool === 'planner') setToolOpen(tool, false);
});
setupBotPanels();
setupGameWindowControls();
setupToolWindowControls();



/* ------------------------------------------------------------------ */
/* เริ่มต้น + ตัวจับเวลา                                               */
/* ------------------------------------------------------------------ */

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
  applyMode();
  syncScreens();
  state.hidden.forEach((hidden, index) => {
    if (hidden) bridge.slotAction(index, 'hide');
  });
  renderAll();
  renderNight();
  scheduleLayout();
})();

setInterval(() => {
  // Night Mode: ไม่ต้องคำนวณ/วาด UI ทุกวินาที (เกมยังทำงานปกติ)
  if (state.night.active) return;
  state.slots.forEach((_slot, index) => updateSleepText(index));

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
