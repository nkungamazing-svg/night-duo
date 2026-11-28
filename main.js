'use strict';

const path = require('node:path');
const fs = require('node:fs');
const {
  app,
  BrowserWindow,
  WebContentsView,
  ipcMain,
  session,
  shell,
  clipboard,
  screen,
  globalShortcut,
  powerSaveBlocker,
  powerMonitor,
  Notification,
  Tray,
  Menu,
  nativeImage,
  webContents
} = require('electron');
const { autoUpdater } = require('electron-updater');
const { searchWiki, loadWikiData, isKnownItemName, getWikiStatus, getWikiMaps } = require('./wiki-data');
const { BotManager } = require('./bot');
const { DiscordPresence } = require('./discord-presence');

// Keep the npm-start test build separate from the installed app. Electron scopes its
// single-instance lock and session data to userData, so sharing it would focus the
// installed window instead of starting this test build.
if (!app.isPackaged) {
  app.setPath('userData', path.join(app.getPath('appData'), 'NightCamp Dual Test'));
}

/* ------------------------------------------------------------------ */
/* ค่าคงที่                                                            */
/* ------------------------------------------------------------------ */

const GAME_URL = 'https://play.nightcamp.app/';
const WIKI_URL = 'https://play.nightcamp.app/wiki/index.html';
const WIKI_LOREBOOK_URL = 'https://play.nightcamp.app/wiki/lorebook.html';
const PLANNER_URL = 'https://zynnlolgaming.github.io/nightcamp-planner/';
const MANUAL_URL = 'https://wikimer.pages.dev/';
const TOOL_NAMES = ['wiki', 'planner', 'manual'];

const SLOT_COUNT = 2;

// โดเมนของเกมที่อนุญาตให้เปลี่ยนหน้าได้ในจอเกม
const INTERNAL_HOSTS = new Set([
  'play.nightcamp.app',
  'nightcamp.app',
  'www.nightcamp.app'
]);

// โดเมนที่ใช้ตอนล็อกอิน (OAuth) ต้องเปิดในหน้าต่างเดิมเพื่อให้ cookie ต่อเนื่อง
const AUTH_HOSTS = new Set([
  'accounts.google.com',
  'accounts.youtube.com',
  'appleid.apple.com',
  'discord.com',
  'www.discord.com',
  'cdn.discordapp.com',
  'steamcommunity.com',
  'store.steampowered.com',
  'login.microsoftonline.com',
  'github.com',
  'api.github.com',
  'x.com',
  'twitter.com'
]);

/* ------------------------------------------------------------------ */
/* สถานะ                                                               */
/* ------------------------------------------------------------------ */

let mainWindow = null;
let snapPreviewWindow = null;
let snapPreviewLoaded = false;
let pendingSnapPreview = null;
let metricsTimer = null;
const sleepStatusTimers = Array(SLOT_COUNT).fill(null);
const SLEEP_STATUS_POLL_MS = 2 * 60 * 1000;

const slots = [];
const slotRects = Array(SLOT_COUNT).fill(null);
const slotHeaderRects = Array(SLOT_COUNT).fill(null);
const toolViews = { wiki: null, planner: null, manual: null };
let activeWorkspace = 'games';
const toolRects = { wiki: null, planner: null, manual: null };
const toolHeaderRects = { wiki: null, planner: null, manual: null };
const visibleTools = { wiki: false, planner: false, manual: false };
let frontToolView = 'wiki';
let frontOverlay = { type: 'game', index: 0 };
const viewZOrder = [];
let plannerPinned = false;
let botManager = null;
let discordPresence = null;
const botPanelWindows = Array(SLOT_COUNT).fill(null);

// Wiki lookup popup (Ctrl+D)
let wikiPopup = null;
let wikiPinned = true;
let lastSlotFocus = 0;
let wikiLookupSeq = 0;
let wikiNavigateSeq = 0;
let lastGameLookup = null;
let panelWindow = null;
let panelLoadChain = Promise.resolve();
const panelCache = new Map();
const PANEL_CACHE_TTL_MS = 10 * 60 * 1000;
let clipboardBaseline = null;
let lastAutoClipboard = '';
let wikiPendingLookup = { stage: 'ready', query: '', source: 'none' };

// Night Mode: ถอด View ออกจากหน้าจอ แต่ WebContents / Session / WebSocket เดิมยังทำงาน
// ไม่มีการ reload และไม่มีการสร้าง WebContents ใหม่ในโหมดนี้
const nightState = { active: false, throttle: false };
const METRICS_INTERVAL_MS = 10000;

// RAM ที่ถือว่าเริ่มสูง (MB ต่อโปรเซสของจอ) — ใช้เตือน ไม่ได้บังคับรีโหลด
const RAM_WARN_MB = 2600;

// บันทึกเหตุการณ์ของจอ/โปรเซสลงไฟล์ เพื่อย้อนดูสาเหตุจอดับ
const LOG_DIRECTORY = path.join(app.getPath('userData'), 'logs');
const LOG_MAX_BYTES = 2 * 1024 * 1024;

function appendLog(file, message) {
  try {
    fs.mkdirSync(LOG_DIRECTORY, { recursive: true });
    const target = path.join(LOG_DIRECTORY, file);
    try {
      if (fs.statSync(target).size > LOG_MAX_BYTES) fs.renameSync(target, `${target}.old`);
    } catch {
      /* ไฟล์ยังไม่มี */
    }
    fs.appendFileSync(target, `${new Date().toISOString()} ${message}\n`);
  } catch {
    /* เขียน log ไม่ได้: ไม่รบกวนการเล่นเกม */
  }
}
const TOOL_IDLE_CLOSE_MS = 10 * 60 * 1000;
const toolIdleTimers = { wiki: null, planner: null, manual: null };

const updateState = {
  status: 'idle',
  message: '',
  version: app.getVersion(),
  availableVersion: '',
  percent: 0
};

/* ------------------------------------------------------------------ */
/* ตัวช่วยทั่วไป                                                        */
/* ------------------------------------------------------------------ */

function sendToMain(channel, payload) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const wc = mainWindow.webContents;
  if (!wc || wc.isDestroyed()) return;
  wc.send(channel, payload);
}

function parseUrl(url) {
  try {
    return new URL(String(url));
  } catch {
    return null;
  }
}

function isHttpUrl(url) {
  const parsed = parseUrl(url);
  return Boolean(parsed && (parsed.protocol === 'http:' || parsed.protocol === 'https:'));
}

function isGameOrAuthUrl(url) {
  const parsed = parseUrl(url);
  if (!parsed) return false;
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
  const host = parsed.hostname.toLowerCase();
  return (
    INTERNAL_HOSTS.has(host) ||
    host.endsWith('.nightcamp.app') ||
    AUTH_HOSTS.has(host)
  );
}

function openExternalSafe(url) {
  if (!isHttpUrl(url)) return;
  shell.openExternal(url).catch(() => {
    /* เปิดลิงก์ไม่สำเร็จ: ไม่รบกวนผู้ใช้ */
  });
}

/* ------------------------------------------------------------------ */
/* จอเกม 2 จอ (แยก Session)                                            */
/* ------------------------------------------------------------------ */

function slotSnapshot(slot) {
  return {
    index: slot.index,
    partition: slot.partition,
    loading: Boolean(slot.loading),
    muted: Boolean(slot.muted),
    sleeping: Boolean(slot.sleeping),
    unresponsive: Boolean(slot.unresponsive),
    ramHigh: Boolean(slot.ramHigh),
    ramTier: slot.ramTier || '',
    sleepingSince: slot.sleepingSince || 0,
    ram: slot.ram || 0,
    sleepStatus: slot.sleepStatus || null,
    error: slot.error
      ? { code: slot.error.code, description: slot.error.description, url: slot.error.url }
      : null
  };
}

function broadcastSlots() {
  const snapshots = slots.filter(Boolean).map(slotSnapshot);
  if (discordPresence) {
    const active = slots.filter((slot) => slot && slot.wc && !slot.wc.isDestroyed());
    const runningScreens = active.filter((slot) => !slot.sleeping && !slot.error).length;
    discordPresence.setState({
      nightMode: nightState.active,
      awakeScreens: runningScreens,
      activeScreens: runningScreens,
      openTools: Object.keys(visibleTools).filter((name) => visibleTools[name])
    });
  }
  sendToMain('slots:state', snapshots);
  for (const slot of slots) {
    if (slot?.headerView && !slot.headerView.webContents.isDestroyed() && !slot.headerView.webContents.isLoading()) {
      slot.headerView.webContents.send('slot-header:state', {
        ...slotSnapshot(slot),
        name: slot.headerName || `จอ #${slot.index + 1}`
      });
    }
  }
}

function createSlots() {
  // สร้างเฉพาะสองจอเกม ไม่รวมหน้าต่างวิกิและจำลองบิ้ว
  for (let i = 0; i < SLOT_COUNT; i += 1) {
    createSlot(i);
  }
}

function createSlot(index, options = {}) {
  const partition = `persist:slot${index + 1}`;
  // แต่ละจอมี session แยกกัน: cookie / localStorage / login ไม่ปะปนกัน
  const slotSession = session.fromPartition(partition, { cache: true });

  const allowedPermissions = new Set([
    'media',
    'fullscreen',
    'clipboard-sanitized-write',
    'pointerLock'
  ]);

  slotSession.setPermissionRequestHandler((_wc, permission, callback) => {
    callback(allowedPermissions.has(permission));
  });
  slotSession.setPermissionCheckHandler((_wc, permission) =>
    allowedPermissions.has(permission)
  );

  const view = new WebContentsView({
    webPreferences: {
      session: slotSession,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      autoplayPolicy: 'no-user-gesture-required'
    }
  });

  try {
    view.setBackgroundColor('#04060a');
    if (typeof view.setBorderRadius === 'function') view.setBorderRadius(8);
  } catch {
    /* บางเวอร์ชันไม่มี API นี้ */
  }

  const headerView = new WebContentsView({
    webPreferences: {
      preload: path.join(__dirname, 'slot-header-preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });
  try { headerView.setBackgroundColor('#00000000'); } catch { /* ใช้พื้นหลังโปร่งใสเมื่อรองรับ */ }
  headerView.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  headerView.webContents.loadFile(path.join(__dirname, 'slot-header.html'), { query: { slot: String(index) } });

  const wc = view.webContents;
  const slot = {
    index,
    partition,
    session: slotSession,
    view,
    headerView,
    headerAttached: false,
    headerName: `จอ #${index + 1}`,
    wc,
    sleeping: false,
    sleepingSince: 0,
    sleepStatus: { life: 'รอตรวจ', inventory: 'รอตรวจ', level: '—', levelUp: false, checkedAt: 0 },
    loading: true,
    attached: false,
    muted: Boolean(options.muted) || Boolean(nightState.active),
    unresponsive: false,
    ramHigh: false,
    recoveryAt: [],
    recoveryTimer: null,
    error: null
  };
  slots[index] = slot;
  ensureWindowZOrder(`game:${index}`);

  setSlotThrottling(slot, activeWorkspace !== 'games' && activeWorkspace !== `game${index + 1}`);
  wireSlotEvents(slot);
  attachWikiShortcut(wc, () => index);
  loadGame(slot);
}

function setSlotThrottling(slot, throttled) {
  if (!slot || !slot.wc || slot.wc.isDestroyed()) return;
  if (typeof slot.wc.setBackgroundThrottling !== 'function') return;
  // โหมดปลอดภัย: Throttling มีผลเฉพาะเมื่อผู้ใช้เปิดทดลองเองใน Night Mode
  // (ค่าเริ่มต้น = ปิด เพราะเกม/บอทในเกมอาจพึ่ง timer ของหน้าเว็บ)
  const value = Boolean(throttled && nightState.active && nightState.throttle);
  try {
    slot.wc.setBackgroundThrottling(value);
    slot.throttled = value;
  } catch {
    /* ไม่รองรับในเวอร์ชันนี้ */
  }
}

function applyThrottling() {
  const enabled = Boolean(nightState.active && nightState.throttle);
  for (const slot of slots) {
    if (!slot || !slot.wc || slot.wc.isDestroyed()) continue;
    if (typeof slot.wc.setBackgroundThrottling !== 'function') continue;
    try {
      slot.wc.setBackgroundThrottling(enabled);
      slot.throttled = enabled;
    } catch {
      /* ไม่รองรับในเวอร์ชันนี้ */
    }
  }
}

function broadcastNight() {
  sendToMain('night:state', {
    ...nightState,
    metricsIntervalMs: METRICS_INTERVAL_MS,
    // หลักฐานว่าโหมดนี้ "ถอด View" จริง แต่ WebContents ยังอยู่ครบ
    slots: slots.filter(Boolean).map((slot) => ({
      index: slot.index,
      attached: Boolean(slot.attached),
      headerAttached: Boolean(slot.headerAttached),
      webContentsAlive: Boolean(slot.wc && !slot.wc.isDestroyed()),
      throttled: Boolean(slot.throttled)
    }))
  });
}

function closePanelWindow() {
  if (panelWindow && !panelWindow.isDestroyed()) panelWindow.destroy();
  panelWindow = null;
}

// Night Mode เปิด = ถอด View เกม/แถบหัวออกแล้วหยุดวาด แต่ไม่แตะ WebContents
function setNightMode(active) {
  const next = Boolean(active);
  if (nightState.active === next) {
    broadcastNight();
    return;
  }
  nightState.active = next;
  if (next) {
    // เริ่มที่โหมดปลอดภัยเสมอ: ไม่เปิด Throttling อัตโนมัติ
    nightState.throttle = false;
    // รวมโหมดหลับไว้ใน Night Mode: ปิดเสียงทุกจอ แต่จำค่าเดิมไว้คืนตอนปิดโหมด
    for (const slot of slots) {
      if (!slot) continue;
      slot.mutedBeforeNight = Boolean(slot.muted);
      slot.muted = true;
      applySlotAudio(slot);
    }
    for (const timer of sleepStatusTimers) clearTimeout(timer);
    sleepStatusTimers.fill(null);
    hideSnapPreview();
    closeToolView('wiki');
    closeToolView('planner');
    closePanelWindow();
  } else {
    for (const slot of slots) {
      if (!slot) continue;
      if (slot.mutedBeforeNight !== undefined) slot.muted = Boolean(slot.mutedBeforeNight);
      delete slot.mutedBeforeNight;
      applySlotAudio(slot);
    }
  }
  applyThrottling();
  for (const slot of slots) {
    if (slot) applySlotBounds(slot);
  }
  applyToolBounds();
  reorderContentViews();
  broadcastNight();
  broadcastSlots();
}

function setNightThrottle(enabled) {
  nightState.throttle = Boolean(enabled) && nightState.active;
  applyThrottling();
  broadcastNight();
  sendToMain('slots:throttle-state', slots.filter(Boolean).map((slot) => ({
    index: slot.index,
    throttled: Boolean(slot.throttled)
  })));
}

function wireSlotEvents(slot) {
  const wc = slot.wc;

  wc.on('console-message', (event) => {
    const message = event && event.message;
    if (message !== `__NIGHTCAMP_SLOT_FOCUS_${slot.index}__`) return;
    focusSlot(slot.index);
  });

  wc.on('focus', () => {
    focusSlot(slot.index);
  });

  wc.on('did-start-loading', () => {
    slot.loading = true;
    broadcastSlots();
  });

  wc.on('did-stop-loading', () => {
    slot.loading = false;
    broadcastSlots();
  });

  wc.on('did-finish-load', () => {
    slot.loading = false;
    slot.error = null;
    wc.executeJavaScript(`(() => {
      if (window.__nightcampDualFocusHook) return;
      window.__nightcampDualFocusHook = true;
      window.addEventListener('pointerdown', () => console.log('__NIGHTCAMP_SLOT_FOCUS_${slot.index}__'), true);
    })()`, true).catch(() => {});
    broadcastSlots();
  });

  wc.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL, isMainFrame) => {
    // -3 = ERR_ABORTED จากการเปลี่ยนหน้าปกติ ไม่ต้องแจ้งเตือน
    if (!isMainFrame || errorCode === -3) return;
    slot.loading = false;
    slot.error = {
      code: errorCode,
      description: errorDescription || 'โหลดหน้าเว็บไม่สำเร็จ',
      url: validatedURL || GAME_URL
    };
    broadcastSlots();
  });

  wc.on('render-process-gone', (_event, details) => {
    const goneReason = (details && details.reason) || 'RENDER_GONE';
    appendLog('slots.log', `slot${slot.index + 1} render-process-gone reason=${goneReason} exitCode=${details ? details.exitCode : '?'}`);
    slot.unresponsive = false;
    scheduleSlotRecovery(slot, `renderer:${goneReason}`);
    slot.loading = false;
    slot.error = {
      code: details && details.reason ? details.reason : 'RENDER_GONE',
      description: 'โปรเซสของจอนี้หยุดทำงานกระทันหัน',
      url: GAME_URL
    };
    broadcastSlots();
  });

  wc.on('unresponsive', () => {
    // ห้ามถอด View เพราะจะทำให้จอดำค้าง: แค่รายงานว่าตอบสนองช้า
    slot.unresponsive = true;
    slot.unresponsiveSince = Date.now();
    appendLog('slots.log', `slot${slot.index + 1} unresponsive`);
    broadcastSlots();
  });

  wc.on('responsive', () => {
    slot.unresponsiveSince = 0;
    if (slot.unresponsive) {
      slot.unresponsive = false;
      appendLog('slots.log', `slot${slot.index + 1} responsive again`);
      broadcastSlots();
    }
  });

  wc.on('will-navigate', (event, url) => {
    if (!isGameOrAuthUrl(url)) {
      event.preventDefault();
      openExternalSafe(url);
    }
  });

  wc.setWindowOpenHandler(({ url }) => {
    if (isGameOrAuthUrl(url)) {
      // เปิดป๊อปอัป (เช่น ล็อกอิน Google/Discord) ด้วย session ของจอนี้
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          width: 1024,
          height: 720,
          minWidth: 480,
          minHeight: 420,
          backgroundColor: '#0a0c11',
          autoHideMenuBar: true,
          title: 'NightCamp',
          webPreferences: {
            partition: slot.partition,
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true
          }
        }
      };
    }
    openExternalSafe(url);
    return { action: 'deny' };
  });
}

const RECOVERY_WINDOW_MS = 10 * 60 * 1000;
const RECOVERY_MAX_PER_WINDOW = 3;

function scheduleSlotRecovery(slot, reason) {
  if (!slot || app.isQuitting) return;
  // จอที่ปิด/หลับอยู่: ไม่ต้องกู้เอง จะสร้างใหม่ตอนกดปลุก
  if (slot.sleeping || reason === 'renderer:clean-exit') return;
  const now = Date.now();
  if (!Array.isArray(slot.recoveryAt)) slot.recoveryAt = [];
  slot.recoveryAt = slot.recoveryAt.filter((at) => now - at < RECOVERY_WINDOW_MS);
  const attempts = slot.recoveryAt.length;
  if (attempts >= RECOVERY_MAX_PER_WINDOW) {
    // เดิมหยุดเงียบ ๆ → ตอนนี้แจ้งเตือน + ตั้งเวลาลองใหม่หลังพ้นโควตา 10 นาที
    appendLog('slots.log', `slot${slot.index + 1} auto-recovery quota reached (${reason}) — retry in 10 min`);
    notifyOnce(
      `recovery-quota-${slot.index}`,
      `กู้จอ #${slot.index + 1} หยุดชั่วคราว`,
      `กู้ครบ ${RECOVERY_MAX_PER_WINDOW} ครั้งใน 10 นาที — ระบบจะลองใหม่ให้อัตโนมัติใน 10 นาที หรือกดรีเฟรชเองได้`
    );
    clearTimeout(slot.recoveryBlockedTimer);
    slot.recoveryBlockedTimer = setTimeout(() => {
      slot.recoveryBlockedTimer = null;
      slot.recoveryAt = [];
      scheduleSlotRecovery(slot, 'quota-reset');
    }, RECOVERY_WINDOW_MS);
    return;
  }
  slot.recoveryAt.push(now);
  // backoff: 1.5s → 3s → 6s (สูงสุด 30s) ลดการกู้รัวที่แย่งทรัพยากรกันเอง
  const delay = Math.min(30000, 1500 * (2 ** attempts));
  clearTimeout(slot.recoveryTimer);
  slot.recoveryTimer = setTimeout(() => {
    slot.recoveryTimer = null;
    recoverSlot(slot.index, reason);
  }, delay);
}


// สร้าง WebContents ใหม่ใน Session เดิม (cookie/login ยังอยู่) เมื่อโปรเซสของจอตาย
function recoverSlot(index, reason) {
  if (app.isQuitting) return;
  const old = slots[index];
  if (!old) return;
  const muted = Boolean(old.muted);
  const sleeping = Boolean(old.sleeping);
  appendLog('slots.log', `slot${index + 1} auto-recovery start (${reason})`);
  clearTimeout(sleepStatusTimers[index]);
  sleepStatusTimers[index] = null;
  releaseSlotView(old);
  slots[index] = null;
  try {
    createSlot(index, { muted });
  } catch (error) {
    appendLog('slots.log', `slot${index + 1} auto-recovery failed: ${(error && error.message) || error}`);
    slots[index] = old;
    return;
  }
  const fresh = slots[index];
  if (!fresh) return;
  fresh.recoveryAt = old.recoveryAt || [];
  if (sleeping) {
    fresh.sleeping = false;
    setSlotSleep(fresh, true);
  } else {
    applySlotBounds(fresh);
  }
  appendLog('slots.log', `slot${index + 1} auto-recovery done`);
  broadcastSlots();
}

function loadGame(slot) {
  if (!slot || !slot.wc || slot.wc.isDestroyed()) return;
  slot.error = null;
  slot.loading = true;
  slot.wc.loadURL(GAME_URL).catch((err) => {
    slot.loading = false;
    slot.error = {
      code: 'LOAD_FAILED',
      description: String((err && err.message) || err || 'โหลดหน้าเว็บไม่สำเร็จ'),
      url: GAME_URL
    };
    broadcastSlots();
  });
  broadcastSlots();
}

function reloadSlot(slot) {
  if (!slot) return;
  slot.unresponsive = false;
  if (!slot.wc || slot.wc.isDestroyed() || slot.wc.isCrashed()) {
    recoverSlot(slot.index, 'manual-reload');
    return;
  }
  if (slot.error) {
    loadGame(slot);
    return;
  }
  try {
    slot.wc.reload();
  } catch {
    loadGame(slot);
  }
}

function setSlotMuted(slot, muted) {
  if (!slot) return;
  slot.muted = Boolean(muted);
  applySlotAudio(slot);
  broadcastSlots();
}

function applySlotAudio(slot) {
  if (!slot || !slot.wc || slot.wc.isDestroyed()) return;
  try {
    slot.wc.setAudioMuted(Boolean(slot.sleeping || slot.muted));
  } catch {
    /* ไม่สามารถปรับเสียงได้ */
  }
}

function releaseSlotView(slot) {
  if (!slot) return;
  try {
    if (mainWindow && !mainWindow.isDestroyed() && slot.view && slot.attached) {
      mainWindow.contentView.removeChildView(slot.view);
    }
  } catch {
    /* ignore */
  }
  slot.attached = false;
  try {
    if (mainWindow && !mainWindow.isDestroyed() && slot.headerView && slot.headerAttached) {
      mainWindow.contentView.removeChildView(slot.headerView);
    }
  } catch {
    /* ignore */
  }
  slot.headerAttached = false;
  try {
    if (slot.wc && !slot.wc.isDestroyed()) slot.wc.close();
  } catch {
    /* ignore */
  }
  try {
    if (slot.headerView && !slot.headerView.webContents.isDestroyed()) slot.headerView.webContents.close();
  } catch {
    /* ignore */
  }
  slot.wc = null;
  slot.view = null;
  slot.headerView = null;
}

function setSlotSleep(slot, sleeping) {
  if (!slot || slot.sleeping === Boolean(sleeping)) return;
  const index = slot.index;
  const muted = slot.muted;
  slot.sleeping = Boolean(sleeping);
  slot.sleepingSince = slot.sleeping ? Date.now() : 0;
  if (!slot.sleeping && slot.sleepStatus) slot.sleepStatus.levelUp = false;
  if (!slot.sleeping) {
    slot.sleepStableCount = 0;
    slot.sleepStableKey = '';
    slot.lastSoftRefreshAt = Date.now();
  }

  clearTimeout(sleepStatusTimers[index]);
  sleepStatusTimers[index] = null;

  if (!slot.sleeping && (!slot.wc || slot.wc.isDestroyed() || slot.wc.isCrashed())) {
    // ปลุกจอที่เคยถูกปิด (ทิ้ง WebContents ไปแล้ว) ให้สร้างใหม่ใน Session เดิม
    createSlot(index, { muted });
    const fresh = slots[index];
    if (fresh) {
      fresh.sleeping = false;
      fresh.sleepingSince = 0;
      applySlotBounds(fresh);
    }
    broadcastSlots();
    return;
  }

  // หลับ = เกมยังทำงาน/เชื่อมต่ออยู่ แต่ปิดเสียง ถอดการเรนเดอร์ และลดการประมวลผล
  applySlotAudio(slot);
  setSlotThrottling(slot, Boolean(slot.sleeping || (activeWorkspace !== 'games' && activeWorkspace !== `game${index + 1}`)));
  applySlotBounds(slot);
  syncPowerSave();
  refreshTray(true);
  broadcastSlots();
}


function scheduleSleepStatusScan(slot, delay = SLEEP_STATUS_POLL_MS) {
  if (!slot || !slot.sleeping || !slot.wc || slot.wc.isDestroyed()) return;
  // Night Mode ไม่สแกนภาพ (capturePage) เพื่อประหยัด GPU/CPU
  if (nightState.active) return;
  const index = slot.index;
  clearTimeout(sleepStatusTimers[index]);
  sleepStatusTimers[index] = setTimeout(async () => {
    if (!slot.sleeping || !slot.wc || slot.wc.isDestroyed()) return;
    try {
      const frame = await slot.wc.capturePage();
      const healthBar = measureSleepHealthBar(frame, slot.sleepStatus || {});
      const size = frame.getSize();
      const cropWidth = Math.max(1, Math.floor(size.width * 0.55));
      const cropHeight = Math.max(1, Math.floor(size.height * 0.2));
      const hud = frame
        .crop({ x: 0, y: 0, width: cropWidth, height: cropHeight })
        .resize({ width: 900, quality: 'best' });
      const result = botManager && await botManager.runLocalOcr(index, hud);
      if (result && result.ok) {
        slot.sleepStatus = parseSleepStatus(result, slot.sleepStatus, healthBar);
      } else {
        slot.sleepStatus = {
          ...(slot.sleepStatus || {}),
          message: result && result.message ? result.message : 'อ่านสถานะไม่ได้',
          checkedAt: Date.now()
        };
      }
    } catch {
      slot.sleepStatus = { ...(slot.sleepStatus || {}), message: 'อ่านสถานะไม่ได้', checkedAt: Date.now() };
    }
    // OCR แบบปรับตัว: อ่านได้ค่าเดิมซ้ำ ๆ = ลดความถี่ลง (สูงสุด 15 นาที) ประหยัด GPU/CPU
    const stableKey = slot.sleepStatus
      ? `${slot.sleepStatus.life || ''}|${slot.sleepStatus.level || ''}|${slot.sleepStatus.inventory || ''}`
      : '';
    if (stableKey && stableKey === slot.sleepStableKey) {
      slot.sleepStableCount = Math.min(4, Number(slot.sleepStableCount || 0) + 1);
    } else {
      slot.sleepStableKey = stableKey;
      slot.sleepStableCount = 0;
    }
    broadcastSlots();
    scheduleSleepStatusScan(slot, nextSleepScanDelay(slot));
  }, delay);

}

function measureSleepHealthBar(image, previous = {}) {
  const size = image.getSize();
  const bitmap = image.toBitmap();
  const minX = Math.max(1, Math.floor(size.width * 0.015));
  const maxX = Math.max(minX + 1, Math.floor(size.width * 0.34));
  const minY = previous.healthBarY == null ? 0 : Math.max(0, previous.healthBarY - 10);
  const maxY = previous.healthBarY == null
    ? Math.floor(size.height * 0.24)
    : Math.min(Math.floor(size.height * 0.24), previous.healthBarY + 10);
  const minRun = Math.max(7, Math.floor(size.width * 0.018));
  let best = { width: 0, y: null };

  // หาแถบสีแดงแนวนอนบริเวณ HUD มุมซ้ายบน โดยไม่ส่งภาพออกจากเครื่อง
  for (let y = minY; y <= maxY; y += 1) {
    let runStart = -1;
    let lastRed = -1;
    for (let x = minX; x <= maxX; x += 1) {
      const offset = (y * size.width + x) * 4;
      const blue = bitmap[offset];
      const green = bitmap[offset + 1];
      const red = bitmap[offset + 2];
      const isRed = red > 125 && red > green * 1.45 && red > blue * 1.3;
      if (isRed) {
        if (runStart < 0) runStart = x;
        lastRed = x;
      } else if (runStart >= 0 && x - lastRed > 2) {
        const width = lastRed - runStart + 1;
        if (width > best.width) best = { width, y };
        runStart = -1;
        lastRed = -1;
      }
    }
    if (runStart >= 0) {
      const width = lastRed - runStart + 1;
      if (width > best.width) best = { width, y };
    }
  }

  if (best.width < minRun) return { found: false, width: 0, y: previous.healthBarY ?? null };
  return { found: true, width: best.width, y: best.y };
}

function parseSleepStatus(result, previous = {}, healthBar = { found: false }) {
  const lines = Array.isArray(result.lines) ? result.lines.map((line) => String(line.text || '')) : [];
  const text = `${result.text || ''} ${lines.join(' ')}`.replace(/\s+/g, ' ').trim();
  const levelMatch = text.match(/(?:\bLv\.?|เลเวล|ระดับ)\s*[:.]?\s*(\d{1,3})\b/i);
  const oldLevel = Number(String(previous.level || '').match(/\d+/)?.[0]) || 0;
  const level = levelMatch ? Number(levelMatch[1]) : oldLevel;
  const toNumber = (value) => Number(String(value || '').replace(/[,.]/g, ''));
  const ratios = Array.from(text.matchAll(/([\d,.]{1,12})\s*[/|]\s*([\d,.]{1,12})/g))
    .map((match) => ({ current: toNumber(match[1]), max: toNumber(match[2]), raw: match[0] }))
    .filter((ratio) => ratio.max > 0 && ratio.current <= ratio.max);
  const hpRatio = ratios.find((ratio) => ratio.max < 10000) || null;
  const mpRatio = hpRatio ? ratios.find((ratio) => ratio !== hpRatio && ratio.max < 10000) || null : null;
  const hpCurrent = hpRatio ? hpRatio.current : null;
  const hpMax = hpRatio ? hpRatio.max : null;
  const deathNotice = /\bdead\b|\brevive\b|\bresurrect\b|ตาย|เสียชีวิต|ชุบชีวิต|ฟื้นคืนชีพ/i.test(text);
  const life = deathNotice || hpCurrent === 0
    ? 'ตาย/เลือดหมด'
    : hpCurrent > 0 && hpMax > 0 && hpCurrent <= hpMax
      ? `${hpCurrent.toLocaleString('en-US')}/${hpMax.toLocaleString('en-US')}${hpCurrent === hpMax ? ' · เต็ม' : ''}`
      : healthBar.found
        ? (() => {
          const maxWidth = Math.max(Number(previous.healthBarMaxWidth) || 0, healthBar.width);
          const percent = maxWidth ? Math.round((healthBar.width / maxWidth) * 100) : 0;
          return percent <= 8 ? 'แถบเลือดเกือบหมด · อาจตาย' : `แถบเลือด ~${percent}%`;
        })()
        : previous.healthBarMaxWidth
          ? 'ไม่พบแถบเลือด — อาจตายหรือจับภาพไม่ได้'
          : 'ยังตรวจแถบเลือดไม่พบ';
  const jobLevelMatch = text.match(/(?:Job\s*)?Lv\s*(\d{1,3})\s*(?:\||·|-)?\s*Job\s*(?:Lv\s*)?(\d{1,3})/i)
    || text.match(/Job\s*(?:Lv\s*)?(\d{1,3})/i);
  const jobLevel = jobLevelMatch ? Number(jobLevelMatch[jobLevelMatch.length - 1]) : null;
  const identityLine = lines.find((line) => /[A-Za-z][A-Za-z0-9_]{3,}/.test(line) && /[ก-๙]/.test(line)) || text;
  const nameMatch = identityLine.match(/\b([A-Za-z][A-Za-z0-9_]{3,})\b/);
  const playerName = nameMatch ? nameMatch[1] : previous.playerName || '';
  const occupation = nameMatch
    ? identityLine.replace(nameMatch[1], '').replace(/\b(?:Lv|Job)\b\s*\d*/gi, '').replace(/[\d,.|·-]+/g, ' ').trim()
    : previous.occupation || '';
  const weightRatio = ratios.filter((ratio) => ratio.max >= 10000).at(-1) || ratios.at(-1) || null;
  const weightPercent = weightRatio ? Math.round((weightRatio.current / weightRatio.max) * 100) : null;
  const fullNotice = /น้ำหนักเต็ม|กระเป๋าเต็ม|inventory full|overweight/i.test(text);
  const inventory = fullNotice || weightPercent >= 95
    ? `${weightPercent || '≥95'}% · เต็ม`
    : weightRatio ? `${weightPercent}%` : 'ยังไม่พบค่า';
  const moneyMatch = text.match(/\b(\d{1,3}(?:,\d{3})+)\b/);
  const money = moneyMatch ? toNumber(moneyMatch[1]) : null;
  const hpPercent = hpRatio ? Math.round((hpRatio.current / hpRatio.max) * 100) : null;
  const healthWarning = weightPercent > 50 && hpPercent != null
    ? hpPercent <= 90 ? 'น้ำหนักเกิน 50% · HP ไม่ฟื้นเอง · ถึงเกณฑ์ยา 90%' : 'น้ำหนักเกิน 50% · HP ไม่ฟื้นเอง · ใช้ยาเมื่อ HP ≤90%'
    : weightPercent > 50 ? 'น้ำหนักเกิน 50% · HP ไม่ฟื้นเอง' : '';
  return {
    playerName,
    occupation,
    life,
    mana: mpRatio ? `${mpRatio.current.toLocaleString('en-US')}/${mpRatio.max.toLocaleString('en-US')}` : 'ยังไม่พบค่า MP',
    inventory,
    weightDetail: weightRatio ? `${weightRatio.current.toLocaleString('en-US')} / ${weightRatio.max.toLocaleString('en-US')}` : '',
    weightWarning: healthWarning || (fullNotice ? 'พบข้อความเตือนว่าสัมภาระเต็ม' : ''),
    money: money == null ? 'ยังไม่พบเงิน' : money.toLocaleString('en-US'),
    level: level ? `Lv ${level}${jobLevel ? ` · Job ${jobLevel}` : ''}` : 'อ่านเลเวลไม่ได้',
    levelUp: Boolean(previous.levelUp || (oldLevel && level > oldLevel)),
    healthBarY: healthBar.y ?? previous.healthBarY ?? null,
    healthBarMaxWidth: Math.max(Number(previous.healthBarMaxWidth) || 0, healthBar.width || 0),
    checkedAt: Date.now(),
    message: ''
  };
}

function closeSlot(slot) {
  if (!slot) return;
  slot.sleeping = true;
  slot.sleepingSince = Date.now();
  clearTimeout(sleepStatusTimers[slot.index]);
  sleepStatusTimers[slot.index] = null;
  applySlotAudio(slot);
  setSlotThrottling(slot, true);
  releaseSlotView(slot);
  syncPowerSave();
  refreshTray(true);
  broadcastSlots();
}

function applySlotBounds(slot) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  let attachedViewChanged = false;
  const rect = slotRects[slot.index];
  const shouldShow =
    (activeWorkspace === 'games' || activeWorkspace === `game${slot.index + 1}`) &&
    !nightState.active &&
    !slot.sleeping &&
    !slot.error &&
    rect &&
    rect.width > 40 &&
    rect.height > 40;

  if (shouldShow) {
    try {
      slot.view.setBounds({
        x: rect.x,
        y: rect.y,
        width: rect.width,
        height: rect.height
      });
    } catch {
      return;
    }
    if (!slot.attached) {
      attachChildView(slot.view);
      slot.attached = true;
      attachedViewChanged = true;
    }
  } else if (slot.attached) {
    // ถอดออกจากหน้าต่าง = ซ่อนการเรนเดอร์ แต่ WebContents ยังทำงานและเชื่อมต่ออยู่
    mainWindow.contentView.removeChildView(slot.view);
    slot.attached = false;
    attachedViewChanged = true;
  }
  attachedViewChanged = applySlotHeaderBounds(slot) || attachedViewChanged;
  if (attachedViewChanged) reorderContentViews(lastSlotFocus, frontToolView);
}

function applySlotHeaderBounds(slot) {
  if (!mainWindow || mainWindow.isDestroyed() || !slot || !slot.headerView || slot.headerView.webContents.isDestroyed()) return false;
  const rect = slotHeaderRects[slot.index];
  const shouldShow = Boolean(
    (activeWorkspace === 'games' || activeWorkspace === `game${slot.index + 1}`)
    && !nightState.active && !slot.sleeping && rect && rect.width > 40 && rect.height > 12
  );
  if (shouldShow) {
    slot.headerView.setBounds(rect);
    if (!slot.headerAttached) {
      attachChildView(slot.headerView);
      slot.headerAttached = true;
      return true;
    }
  } else if (slot.headerAttached) {
    mainWindow.contentView.removeChildView(slot.headerView);
    slot.headerAttached = false;
    return true;
  }
  return false;
}

function destroySlots() {
  for (const slot of slots) {
    if (!slot) continue;
    try {
      if (mainWindow && !mainWindow.isDestroyed() && slot.headerView && slot.headerAttached) {
        mainWindow.contentView.removeChildView(slot.headerView);
      }
    } catch {
      /* ignore */
    }
    try {
      if (slot.wc && !slot.wc.isDestroyed()) slot.wc.close();
    } catch {
      /* ignore */
    }
    try {
      if (slot.headerView && !slot.headerView.webContents.isDestroyed()) slot.headerView.webContents.close();
    } catch {
      /* ignore */
    }
  }
  slots.length = 0;
}

/* ------------------------------------------------------------------ */
/* หน้าต่างหลัก                                                        */
/* ------------------------------------------------------------------ */

/* ------------------------------------------------------------------ */
/* ความทนทานระยะยาว: ถาดระบบ / กันจอดับ / watchdog / แจ้งเตือน         */
/* ------------------------------------------------------------------ */

const WATCHDOG_INTERVAL_MS = 30 * 1000;
const HEALTH_PING_TIMEOUT_MS = 10 * 1000;
const HEALTH_FAIL_MAX = 2;
const HUNG_RECOVER_AFTER_MS = 3 * 60 * 1000;
const VIEW_SOFT_REFRESH_MS = 6 * 60 * 60 * 1000;
const NOTIFY_THROTTLE_MS = 60 * 1000;
const RAM_TIER_HIGH_MB = 3400;
const RAM_TIER_CRITICAL_MB = 4200;

let tray = null;
let powerSaveId = null;
let watchdogTimer = null;
let trayRefreshAt = 0;
let closeToTray = true;
const notifyLog = new Map();

function notifyUser(title, body) {
  appendLog('session.log', `notify: ${title} — ${body}`);
  try {
    if (!Notification.isSupported()) return;
    const item = new Notification({
      title,
      body,
      icon: path.join(__dirname, 'build', 'icon.png')
    });
    item.on('click', () => showMainWindow());
    item.show();
  } catch {
    /* แจ้งเตือนไม่สำเร็จ: ไม่กระทบเกม */
  }
}

// กันการแจ้งเตือนซ้ำถี่ ๆ (เช่น RAM วิกฤตทุก 10 วินาที)
function notifyOnce(key, title, body) {
  const now = Date.now();
  const last = notifyLog.get(key) || 0;
  if (now - last < NOTIFY_THROTTLE_MS) return;
  notifyLog.set(key, now);
  notifyUser(title, body);
}

function showMainWindow() {
  if (app.isQuitting) return;
  if (!mainWindow || mainWindow.isDestroyed()) {
    createMainWindow();
    return;
  }
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

function hideMainWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  mainWindow.hide();
  notifyOnce('tray-hint', 'NightCamp Dual ยังทำงานอยู่', 'ซ่อนหน้าต่างลงถาดระบบแล้ว — เกม เซสชัน และบอทในเกมยังทำงานต่อ คลิกไอคอนถาดเพื่อเปิดกลับ');
}

function buildTrayMenu() {
  const slotItems = [];
  for (let index = 0; index < SLOT_COUNT; index += 1) {
    const slot = slots[index];
    const name = (slot && slot.headerName) || `จอ #${index + 1}`;
    const stateLabel = !slot ? 'ปิดอยู่' : slot.sleeping ? 'หลับ — คลิกเพื่อปลุก' : 'ตื่น — คลิกเพื่อหลับ';
    slotItems.push({
      label: `${name} · ${stateLabel}`,
      click: () => toggleSlotFromTray(index)
    });
  }
  return Menu.buildFromTemplate([
    { label: 'เปิดหน้าต่าง NightCamp Dual', click: () => showMainWindow() },
    { label: 'ซ่อนหน้าต่างลงถาด (Alt+Ctrl+H)', click: () => hideMainWindow() },
    { type: 'separator' },
    ...slotItems,
    { type: 'separator' },
    {
      label: nightState.active ? 'ออกจาก Night Mode' : 'Night Mode (หลับทั้งสองจอ)',
      click: () => setNightMode(!nightState.active)
    },
    { label: 'ตรวจสอบอัปเดต', click: () => checkForUpdates() },
    { type: 'separator' },
    { label: 'ไทม์ไลน์เหตุการณ์', click: () => openTimelineFromTray() },
    { label: 'เปิดโฟลเดอร์ log', click: () => { shell.openPath(LOG_DIRECTORY).catch(() => {}); } },
    {
      label: 'ออกจากโปรแกรม',
      click: () => {
        app.isQuitting = true;
        closeToTray = false;
        app.quit();
      }
    }
  ]);
}

function openTimelineFromTray() {
  showMainWindow();
  const sendOpen = () => sendToMain('timeline:open');
  if (mainWindow && !mainWindow.isDestroyed() && mainWindow.webContents.isLoading()) {
    mainWindow.webContents.once('did-finish-load', sendOpen);
  } else {
    setTimeout(sendOpen, 60);
  }
}

function refreshTray(force = false) {
  if (!tray || tray.isDestroyed()) return;
  const now = Date.now();
  if (!force && now - trayRefreshAt < 1000) return;
  trayRefreshAt = now;
  try {
    tray.setContextMenu(buildTrayMenu());
  } catch {
    /* ignore */
  }
  const awake = slots.filter((slot) => slot && !slot.sleeping).length;
  const ram = slots.reduce((sum, slot) => sum + (slot && slot.ram ? slot.ram : 0), 0);
  try {
    tray.setToolTip(`NightCamp Dual · จอตื่น ${awake}/${SLOT_COUNT} · RAM จอรวม ${ram ? ram.toLocaleString('en-US') : '–'} MB`);
  } catch {
    /* ignore */
  }
}

function initTray() {
  if (tray && !tray.isDestroyed()) return;
  try {
    let icon = nativeImage.createFromPath(path.join(__dirname, 'build', 'icon.png'));
    if (icon.isEmpty()) icon = nativeImage.createEmpty();
    else icon = icon.resize({ width: 16, height: 16 });
    tray = new Tray(icon);
  } catch (error) {
    appendLog('session.log', `tray failed: ${(error && error.message) || error}`);
    tray = null;
    return;
  }
  tray.setToolTip('NightCamp Dual');
  tray.on('click', () => {
    if (mainWindow && !mainWindow.isDestroyed() && mainWindow.isVisible() && mainWindow.isFocused()) hideMainWindow();
    else showMainWindow();
  });
  refreshTray(true);
}

function toggleSlotFromTray(index) {
  const slot = slots[index];
  if (!slot) return;
  const nextSleeping = !slot.sleeping;
  setSlotSleep(slot, nextSleeping);
  sendToMain('slot:visibility', { index, hidden: Boolean(nextSleeping) });
  if (!nextSleeping) showMainWindow();
  refreshTray(true);
}

// กันไม่ให้จอ 1/จอ 2 ดับระหว่างเปิดทิ้งไว้ (เฉพาะเมื่อมีจอตื่นอยู่จริง)
function syncPowerSave() {
  const anyAwake = slots.some((slot) => slot && slot.wc && !slot.wc.isDestroyed() && !slot.sleeping);
  if (anyAwake && powerSaveId === null) {
    try {
      powerSaveId = powerSaveBlocker.start('prevent-display-sleep');
      appendLog('session.log', 'powerSaveBlocker ON (prevent-display-sleep)');
    } catch {
      powerSaveId = null;
    }
  } else if (!anyAwake && powerSaveId !== null) {
    try {
      powerSaveBlocker.stop(powerSaveId);
    } catch {
      /* ignore */
    }
    powerSaveId = null;
    appendLog('session.log', 'powerSaveBlocker OFF');
  }
}

function healthCheckSlot(slot) {
  if (!slot || app.isQuitting || slot.sleeping) return;
  if (!slot.wc || slot.wc.isDestroyed()) {
    scheduleSlotRecovery(slot, 'watchdog:dead');
    return;
  }
  if (slot.wc.isCrashed()) {
    scheduleSlotRecovery(slot, 'watchdog:crashed');
    return;
  }
  if (slot.healthBusy) return;
  slot.healthBusy = true;
  const startedAt = Date.now();
  const fail = (label) => {
    if (!slot.healthBusy) return;
    slot.healthBusy = false;
    slot.healthFails = (slot.healthFails || 0) + 1;
    appendLog('slots.log', `slot${slot.index + 1} watchdog ${label} (${slot.healthFails}/${HEALTH_FAIL_MAX})`);
    if (slot.healthFails >= HEALTH_FAIL_MAX) {
      slot.healthFails = 0;
      notifyOnce(`hung-${slot.index}`, `จอ #${slot.index + 1} ไม่ตอบสนอง`, 'ระบบจะกู้จอใหม่ใน Session เดิม (ล็อกอินยังอยู่)');
      scheduleSlotRecovery(slot, `watchdog:${label}`);
    }
    broadcastSlots();
  };
  const timer = setTimeout(() => fail('timeout'), HEALTH_PING_TIMEOUT_MS);
  slot.wc.executeJavaScript('1', true).then(() => {
    clearTimeout(timer);
    if (!slot.healthBusy) return;
    slot.healthBusy = false;
    slot.healthFails = 0;
    slot.lastHealthyAt = Date.now();
    slot.healthLatencyMs = Date.now() - startedAt;
  }).catch(() => {
    clearTimeout(timer);
    fail('error');
  });
}

function runWatchdog() {
  if (app.isQuitting) return;
  syncPowerSave();
  refreshTray();
  const now = Date.now();
  for (const slot of slots) {
    if (!slot) continue;
    if (!slot.sleeping && !slot.healthBusy) healthCheckSlot(slot);
    if (slot.unresponsive && slot.unresponsiveSince && now - slot.unresponsiveSince > HUNG_RECOVER_AFTER_MS) {
      appendLog('slots.log', `slot${slot.index + 1} unresponsive ${Math.round((now - slot.unresponsiveSince) / 1000)}s — recovering`);
      slot.unresponsiveSince = 0;
      scheduleSlotRecovery(slot, 'watchdog:unresponsive');
    }
    // เปิดข้ามคืน: วาดใหม่เป็นระยะ กันภาพค้าง/ดำ โดยไม่รีโหลดหน้าเกม
    if (!slot.sleeping && now - (slot.lastSoftRefreshAt || now) >= VIEW_SOFT_REFRESH_MS) {
      slot.lastSoftRefreshAt = now;
      try {
        if (slot.wc && !slot.wc.isDestroyed()) slot.wc.invalidate();
      } catch {
        /* ignore */
      }
      applySlotBounds(slot);
      appendLog('slots.log', `slot${slot.index + 1} soft refresh (invalidate)`);
    }
  }
}

function startWatchdog() {
  clearInterval(watchdogTimer);
  watchdogTimer = setInterval(runWatchdog, WATCHDOG_INTERVAL_MS);
  setTimeout(runWatchdog, 5000);
}

function initPowerMonitoring() {
  syncPowerSave();
  powerMonitor.on('suspend', () => appendLog('session.log', 'OS suspend'));
  powerMonitor.on('resume', () => {
    appendLog('session.log', 'OS resume');
    setTimeout(() => recoverAfterResume('resume'), 4000);
  });
  powerMonitor.on('unlock-screen', () => {
    setTimeout(() => recoverAfterResume('unlock'), 2000);
  });
}

// หลังเครื่องตื่น/ปลดล็อก: ตรวจทุกจอและกู้จอที่ตายระหว่างพัก (Session เดิม ล็อกอินยังอยู่)
function recoverAfterResume(tag) {
  if (app.isQuitting) return;
  let recovered = 0;
  for (const slot of slots) {
    if (!slot) continue;
    slot.recoveryAt = [];
    slot.healthFails = 0;
    slot.unresponsiveSince = 0;
    const dead = !slot.wc || slot.wc.isDestroyed() || slot.wc.isCrashed();
    if (dead) {
      if (!slot.sleeping) {
        recoverSlot(slot.index, `${tag}:dead`);
        recovered += 1;
      }
      continue;
    }
    try {
      slot.wc.invalidate();
    } catch {
      /* ignore */
    }
    applySlotBounds(slot);
    healthCheckSlot(slot);
  }
  broadcastSlots();
  refreshTray(true);
  if (recovered) {
    notifyOnce(`${tag}-recovered`, 'ตรวจจอหลังเครื่องตื่น', `พบจอที่ต้องเริ่มใหม่ ${recovered} จอ — ระบบกู้ให้แล้วใน Session เดิม`);
  }
  appendLog('session.log', `post-${tag} check: recovered=${recovered}`);
}

// ไทม์ไลน์จาก log จริง (session/slots/process/memory/update) เรียงตามเวลา
function readTimeline(limit = 250) {
  const files = ['session.log', 'slots.log', 'process.log', 'memory.log', 'update.log'];
  const rows = [];
  for (const file of files) {
    try {
      const target = path.join(LOG_DIRECTORY, file);
      const size = fs.statSync(target).size;
      const start = Math.max(0, size - 256 * 1024);
      const length = size - start;
      if (length <= 0) continue;
      const fd = fs.openSync(target, 'r');
      const buffer = Buffer.alloc(length);
      fs.readSync(fd, buffer, 0, length, start);
      fs.closeSync(fd);
      for (const line of buffer.toString('utf8').split('\n')) {
        const text = line.trim();
        if (!text) continue;
        const match = text.match(/^(\d{4}-\d{2}-\d{2}T\S+)\s+(.*)$/);
        rows.push({
          at: match ? Date.parse(match[1]) || 0 : 0,
          file,
          text: match ? match[2] : text
        });
      }
    } catch {
      /* ยังไม่มีไฟล์นี้ */
    }
  }
  rows.sort((a, b) => a.at - b.at);
  return rows.slice(-limit);
}

const appHotkeyDefinitions = {
  wikiLookup: { label: 'ค้นหาไอเทมวิกิ (ใช้ในจอเกม)', accelerator: 'CommandOrControl+D', defaultAccelerator: 'CommandOrControl+D', localOnly: true },
  slot1: { label: 'ซ่อน/ปลุกจอ 1', accelerator: 'CommandOrControl+Alt+1', defaultAccelerator: 'CommandOrControl+Alt+1', run: () => toggleSlotFromTray(0) },
  slot2: { label: 'ซ่อน/ปลุกจอ 2', accelerator: 'CommandOrControl+Alt+2', defaultAccelerator: 'CommandOrControl+Alt+2', run: () => toggleSlotFromTray(1) },
  night: { label: 'เปิด/ปิด Night Mode', accelerator: 'CommandOrControl+Alt+N', defaultAccelerator: 'CommandOrControl+Alt+N', run: () => setNightMode(!nightState.active) },
  show: { label: 'แสดงหน้าต่างโปรแกรม', accelerator: 'CommandOrControl+Alt+W', defaultAccelerator: 'CommandOrControl+Alt+W', run: () => showMainWindow() },
  hide: { label: 'ซ่อนโปรแกรมลงถาด', accelerator: 'CommandOrControl+Alt+H', defaultAccelerator: 'CommandOrControl+Alt+H', run: () => hideMainWindow() }
};
const appHotkeyFile = () => path.join(app.getPath('userData'), 'app-hotkeys.json');
function validAppAccelerator(value) {
  return /^(CommandOrControl\+[A-Z0-9]|CommandOrControl\+Alt\+[A-Z0-9]|CommandOrControl\+Shift\+[A-Z0-9]|CommandOrControl\+Alt\+Shift\+[A-Z0-9]|Alt\+Shift\+[A-Z0-9])$/.test(String(value || ''));
}
function registerExtraShortcuts() {
  try {
    const saved = JSON.parse(fs.readFileSync(appHotkeyFile(), 'utf8'));
    for (const [id, value] of Object.entries(saved || {})) {
      if (appHotkeyDefinitions[id] && validAppAccelerator(value)) appHotkeyDefinitions[id].accelerator = value;
    }
  } catch { /* ใช้ค่าเริ่มต้นเมื่อยังไม่มีไฟล์ตั้งค่า */ }
  const claimed = new Set();
  for (const definition of Object.values(appHotkeyDefinitions)) {
    if (definition.localOnly) continue;
    let accelerator = definition.accelerator;
    if (claimed.has(accelerator) || !globalShortcut.register(accelerator, definition.run)) {
      accelerator = definition.defaultAccelerator;
      if (claimed.has(accelerator) || !globalShortcut.register(accelerator, definition.run)) continue;
    }
    definition.accelerator = accelerator;
    claimed.add(accelerator);
  }
}
function updateAppHotkey(id, accelerator) {
  const definition = appHotkeyDefinitions[id];
  if (!definition || !validAppAccelerator(accelerator)) return { ok: false, reason: 'รูปแบบปุ่มไม่รองรับ' };
  if (Object.entries(appHotkeyDefinitions).some(([otherId, item]) => otherId !== id && item.accelerator === accelerator)) {
    return { ok: false, reason: 'ปุ่มนี้ซ้ำกับคีย์ลัดของโปรแกรมรายการอื่น' };
  }
  const previous = definition.accelerator;
  if (previous === accelerator) return { ok: true, accelerator };
  if (!definition.localOnly && !globalShortcut.register(accelerator, definition.run)) {
    return { ok: false, reason: 'Windows หรือโปรแกรมอื่นกำลังใช้คีย์ลัดนี้อยู่' };
  }
  if (!definition.localOnly) globalShortcut.unregister(previous);
  definition.accelerator = accelerator;
  try {
    fs.mkdirSync(path.dirname(appHotkeyFile()), { recursive: true });
    fs.writeFileSync(appHotkeyFile(), JSON.stringify(Object.fromEntries(Object.entries(appHotkeyDefinitions).map(([key, item]) => [key, item.accelerator])), null, 2), 'utf8');
  } catch (error) {
    if (!definition.localOnly) globalShortcut.unregister(accelerator);
    definition.accelerator = previous;
    if (!definition.localOnly) globalShortcut.register(previous, definition.run);
    return { ok: false, reason: `บันทึกค่าไม่สำเร็จ: ${error.message}` };
  }
  return { ok: true, accelerator };
}

function nextSleepScanDelay(slot) {
  const stable = Number((slot && slot.sleepStableCount) || 0);
  const factor = 2 ** Math.min(3, stable);
  return Math.min(15 * 60 * 1000, SLEEP_STATUS_POLL_MS * factor);
}

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1500,
    height: 940,
    minWidth: 1080,
    minHeight: 700,
    show: false,
    title: 'NightCamp Dual',
    icon: path.join(__dirname, 'build', 'icon.png'),
    backgroundColor: '#080a0f',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false
    }
  });

  mainWindow.setMenuBarVisibility(false);
  mainWindow.loadFile(path.join(__dirname, 'index.html'));

  // ปิดหน้าต่าง = ซ่อนลงถาดระบบ (เกม/บอทไม่ถูกฆ่า) — ออกจากโปรแกรมจริงผ่านเมนูถาด
  closeToTray = true;
  mainWindow.on('close', (event) => {
    if (app.isQuitting || !closeToTray) return;
    event.preventDefault();
    mainWindow.hide();
    notifyOnce('tray-hint', 'NightCamp Dual ยังทำงานอยู่', 'ซ่อนหน้าต่างลงถาดระบบแล้ว — เกม เซสชัน และบอทในเกมยังทำงานต่อ คลิกไอคอนถาดเพื่อเปิดกลับ');
  });
  // เปิดหน้าต่างกลับมา: จัด View เข้าที่และตรวจจอที่อาจหลุดระหว่างซ่อน
  mainWindow.on('show', () => {
    if (app.isQuitting) return;
    setTimeout(() => {
      for (const slot of slots) {
        if (slot) applySlotBounds(slot);
      }
      applyToolBounds();
    }, 300);
  });

  mainWindow.once('ready-to-show', () => {
    // เปิดโปรแกรมมาให้เต็มจอทันที (ผู้ใช้ยังกดปุ่มคืนขนาดได้ตามปกติ)
    mainWindow.maximize();
    mainWindow.show();
  });

  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  attachWikiShortcut(mainWindow.webContents, () => lastSlotFocus);

  mainWindow.webContents.on('did-finish-load', () => {
    broadcastSlots();
    sendMetrics();
    sendUpdateState();
    sendPinState();
    broadcastNight();
  });

  mainWindow.on('closed', () => {
    if (snapPreviewWindow && !snapPreviewWindow.isDestroyed()) snapPreviewWindow.destroy();
    snapPreviewWindow = null;
    snapPreviewLoaded = false;
    pendingSnapPreview = null;
    closeWikiPopup();
    for (let index = 0; index < botPanelWindows.length; index += 1) {
      const panel = botPanelWindows[index];
      if (panel && !panel.isDestroyed()) panel.destroy();
      botPanelWindows[index] = null;
    }
    if (metricsTimer) {
      clearInterval(metricsTimer);
      metricsTimer = null;
    }
    destroySlots();
    for (const key of Object.keys(toolViews)) {
      const entry = toolViews[key];
      if (entry && entry.headerView && entry.headerView.webContents && !entry.headerView.webContents.isDestroyed()) {
        entry.headerView.webContents.close();
      }
      if (entry && entry.view && entry.view.webContents && !entry.view.webContents.isDestroyed()) {
        entry.view.webContents.close();
      }
      toolViews[key] = null;
    }
    mainWindow = null;
    viewOrderSignature = '';
  });

  createSlots();
  startMetricsLoop();
}

function ensureSnapPreviewWindow() {
  if (snapPreviewWindow && !snapPreviewWindow.isDestroyed()) return snapPreviewWindow;
  if (!mainWindow || mainWindow.isDestroyed()) return null;
  const bounds = mainWindow.getContentBounds();
  snapPreviewWindow = new BrowserWindow({
    ...bounds,
    parent: mainWindow,
    show: false,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    resizable: false,
    minimizable: false,
    maximizable: false,
    focusable: false,
    skipTaskbar: true,
    hasShadow: false,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  snapPreviewWindow.setMenuBarVisibility(false);
  snapPreviewWindow.setIgnoreMouseEvents(true);
  snapPreviewWindow.webContents.on('did-finish-load', () => {
    snapPreviewLoaded = true;
    if (pendingSnapPreview) showSnapPreview(pendingSnapPreview);
  });
  snapPreviewWindow.on('closed', () => {
    snapPreviewWindow = null;
    snapPreviewLoaded = false;
  });
  snapPreviewWindow.loadURL('data:text/html;charset=utf-8,%3C!doctype%20html%3E%3Cmeta%20charset%3Dutf-8%3E%3Cbody%20style%3D%22margin%3A0%3Bbackground%3Atransparent%3Boverflow%3Ahidden%22%3E%3Cdiv%20id%3D%22snap-root%22%3E%3C%2Fdiv%3E');
  return snapPreviewWindow;
}

function showSnapPreview(payload) {
  if (!payload || !Array.isArray(payload.rects) || !payload.rects.length) return hideSnapPreview();
  pendingSnapPreview = payload;
  const win = ensureSnapPreviewWindow();
  if (!win || !snapPreviewLoaded || win.isDestroyed()) return;
  const bounds = mainWindow.getContentBounds();
  win.setBounds(bounds);
  const rects = payload.rects.filter((rect) => rect && [rect.x, rect.y, rect.width, rect.height].every(Number.isFinite)
    && rect.width >= 24 && rect.height >= 24 && rect.x >= 0 && rect.y >= 0
    && rect.x + rect.width <= bounds.width + 2 && rect.y + rect.height <= bounds.height + 2)
    .slice(0, 4);
  const safeRects = rects.map((rect) => ({
    x: Math.round(rect.x), y: Math.round(rect.y),
    width: Math.round(rect.width), height: Math.round(rect.height),
    label: String(rect.label || '').slice(0, 40)
  }));
  const script = `(() => {
    const root = document.getElementById('snap-root');
    root.replaceChildren();
    for (const item of ${JSON.stringify(safeRects)}) {
      const frame = document.createElement('div');
      frame.style.cssText = 'position:absolute;box-sizing:border-box;border:2px solid rgba(255,190,76,.98);border-radius:9px;background:rgba(255,172,47,.16);box-shadow:0 0 0 1px rgba(28,20,12,.8),0 0 28px rgba(255,170,45,.28);pointer-events:none;';
      frame.style.left = item.x + 'px'; frame.style.top = item.y + 'px';
      frame.style.width = item.width + 'px'; frame.style.height = item.height + 'px';
      if (item.label) {
        const label = document.createElement('span'); label.textContent = item.label;
        label.style.cssText = 'position:absolute;left:10px;top:8px;padding:3px 9px;border-radius:5px;background:rgba(18,20,27,.88);color:#ffe0a0;font:600 13px sans-serif;';
        frame.append(label);
      }
      root.append(frame);
    }
  })()`;
  win.webContents.executeJavaScript(script, true).then(() => {
    if (snapPreviewWindow === win && !win.isDestroyed()) win.showInactive();
  }).catch(() => {});
}

function hideSnapPreview() {
  pendingSnapPreview = null;
  if (snapPreviewWindow && !snapPreviewWindow.isDestroyed()) snapPreviewWindow.hide();
}

function sendBotStateToWindows(state) {
  sendToMain('bot:state', state);
  for (const win of botPanelWindows) {
    if (!win || win.isDestroyed() || win.webContents.isLoading()) continue;
    win.webContents.send('bot:state', state);
  }
}

function toggleBotPanel(index) {
  if (!mainWindow || mainWindow.isDestroyed() || !Number.isInteger(index) || index < 0 || index >= SLOT_COUNT) return;
  let win = botPanelWindows[index];
  if (win && !win.isDestroyed()) {
    if (win.isVisible()) win.hide();
    else {
      win.show();
      win.focus();
    }
    return;
  }

  const bounds = mainWindow.getBounds();
  const area = screen.getDisplayMatching(bounds).workArea;
  const width = Math.min(410, area.width - 24);
  const height = Math.min(780, area.height - 48);
  const preferredX = bounds.x + Math.round(bounds.width * (index === 0 ? 0.12 : 0.62));
  const x = Math.max(area.x + 8, Math.min(preferredX, area.x + area.width - width - 8));
  const y = Math.max(area.y + 8, Math.min(bounds.y + 90, area.y + area.height - height - 8));
  win = new BrowserWindow({
    x,
    y,
    width,
    height,
    minWidth: 330,
    minHeight: 520,
    parent: mainWindow,
    frame: false,
    transparent: false,
    resizable: true,
    show: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    backgroundColor: '#10141c',
    title: `NightCamp Helper - จอ ${index + 1}`,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false
    }
  });
  botPanelWindows[index] = win;
  win.loadFile(path.join(__dirname, 'index.html'), { query: { helper: '1', slot: String(index) } });
  win.once('ready-to-show', () => {
    if (!win.isDestroyed()) win.show();
  });
  win.on('closed', () => {
    if (botPanelWindows[index] === win) botPanelWindows[index] = null;
  });
}

function closeBotPanel(index) {
  if (!Number.isInteger(index) || index < 0 || index >= SLOT_COUNT) return;
  const win = botPanelWindows[index];
  if (win && !win.isDestroyed()) win.hide();
}

/* ------------------------------------------------------------------ */
/* RAM แบบเรียลไทม์                                                     */
/* ------------------------------------------------------------------ */

function startMetricsLoop() {
  if (metricsTimer) clearInterval(metricsTimer);
  sendMetrics();
  // 10 วินาที: พอสำหรับมอนิเตอร์ RAM และลดงานที่ต้องตื่นบ่อยตอนเปิดข้ามคืน
  metricsTimer = setInterval(sendMetrics, METRICS_INTERVAL_MS);
}

function sendMetrics() {
  if (!mainWindow || mainWindow.isDestroyed()) return;

  let metrics = [];
  try {
    metrics = app.getAppMetrics();
  } catch {
    metrics = [];
  }

  let totalKb = 0;
  const byPid = new Map();
  for (const entry of metrics) {
    byPid.set(entry.pid, entry);
    totalKb += (entry.memory && entry.memory.workingSetSize) || 0;
  }

  // RAM ต่อจอ: รวมทุก WebContents ที่อยู่ใน Session ของจอนั้น (เดิมนับแค่ process เดียว)
  const sessionPids = new Map();
  for (const slot of slots) {
    if (slot) sessionPids.set(slot.index, new Set());
  }
  try {
    for (const contents of webContents.getAllWebContents()) {
      if (!contents || contents.isDestroyed()) continue;
      let pid = 0;
      try {
        pid = contents.getOSProcessId();
      } catch {
        pid = 0;
      }
      if (!pid) continue;
      let contentsSession = null;
      try {
        contentsSession = contents.session;
      } catch {
        contentsSession = null;
      }
      if (!contentsSession) continue;
      for (const slot of slots) {
        if (!slot || !slot.session) continue;
        if (contentsSession === slot.session) sessionPids.get(slot.index).add(pid);
      }
    }
  } catch {
    /* อ่านรายการ WebContents ไม่ได้: ใช้ค่ารายโปรเซสของ renderer แทน */
  }

  const perSlot = slots.map((slot) => {
    if (!slot) return 0;
    const pids = sessionPids.get(slot.index) || new Set();
    if (!pids.size && slot.wc && !slot.wc.isDestroyed()) {
      try {
        pids.add(slot.wc.getOSProcessId());
      } catch {
        /* ignore */
      }
    }
    let kb = 0;
    for (const pid of pids) {
      const entry = byPid.get(pid);
      kb += (entry && entry.memory && entry.memory.workingSetSize) || 0;
    }
    slot.ram = Math.round(kb / 1024);
    slot.ramProcesses = pids.size;
    const previousTier = slot.ramTier || '';
    slot.ramHigh = slot.ram >= RAM_WARN_MB;
    slot.ramTier = slot.ram >= RAM_TIER_CRITICAL_MB
      ? 'critical'
      : slot.ram >= RAM_TIER_HIGH_MB
        ? 'high'
        : slot.ram >= RAM_WARN_MB
          ? 'warn'
          : '';
    if (slot.ramTier && slot.ramTier !== previousTier) {
      appendLog('memory.log', `slot${slot.index + 1} RAM ${slot.ram} MB tier=${slot.ramTier} processes=${pids.size}`);
      if (slot.ramTier === 'critical') {
        notifyOnce(
          `ram-${slot.index}`,
          `จอ #${slot.index + 1} ใช้ RAM สูงมาก`,
          `${slot.ram.toLocaleString('en-US')} MB — แนะนำกดหลับจอนี้หรือปิดแล้วเปิดใหม่เพื่อคืนแรม`
        );
      }
    }
    return slot.ram;
  });


  sendToMain('metrics:state', {
    slots: perSlot,
    total: Math.round(totalKb / 1024),
    processes: metrics.length,
    at: Date.now()
  });
  for (const slot of slots) {
    // ส่งสถานะให้แถบหัวเฉพาะตอนที่แถบหัวถูกแสดงอยู่จริง (Night Mode ถอดออกแล้ว)
    if (slot?.headerAttached && slot.headerView && !slot.headerView.webContents.isDestroyed() && !slot.headerView.webContents.isLoading()) {
      slot.headerView.webContents.send('slot-header:state', {
        ...slotSnapshot(slot), name: slot.headerName || `จอ #${slot.index + 1}`
      });
    }
  }
}

/* ------------------------------------------------------------------ */
/* หน้าต่างเครื่องมือ (Wiki / Build Planner)                            */
/* ------------------------------------------------------------------ */

function applyToolBounds() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  let attachedViewChanged = false;
  for (const [name, entry] of Object.entries(toolViews)) {
    if (!entry || !entry.view || entry.view.webContents.isDestroyed()) continue;
    const rect = toolRects[name];
    const visible = Boolean(visibleTools[name] && rect && rect.width > 40 && rect.height > 40);
    entry.view.webContents.setBackgroundThrottling(!visible);
    if (visible) {
      scheduleToolIdleClose(name, false);
      entry.view.setBounds({ x: rect.x, y: rect.y, width: rect.width, height: rect.height });
      if (!entry.attached) {
        attachChildView(entry.view);
        entry.attached = true;
        attachedViewChanged = true;
      }
    } else if (entry.attached) {
      mainWindow.contentView.removeChildView(entry.view);
      entry.attached = false;
      attachedViewChanged = true;
      // ซ่อนไว้นาน ๆ = คืนแรม: ปิด WebContents ของวิกิ/บิ้วทิ้ง (ไม่กระทบเกม)
      scheduleToolIdleClose(name, true);
    }
    const headerRect = toolHeaderRects[name];
    const showHeader = Boolean(visible && entry.headerView && headerRect && headerRect.width > 40 && headerRect.height > 12);
    if (showHeader) {
      entry.headerView.setBounds(headerRect);
      if (!entry.headerAttached) {
        attachChildView(entry.headerView);
        entry.headerAttached = true;
        attachedViewChanged = true;
      }
    } else if (entry.headerAttached) {
      mainWindow.contentView.removeChildView(entry.headerView);
      entry.headerAttached = false;
      attachedViewChanged = true;
    }
  }
  if (attachedViewChanged) reorderContentViews(lastSlotFocus, frontToolView);
}

function sendToolsState() {
  const open = Object.keys(visibleTools).filter((name) => visibleTools[name]);
  if (discordPresence) discordPresence.setState({ openTools: open });
  sendToMain('tools:state', { open });
}

// ปิดหน้าต่างเครื่องมือ (วิกิ/บิ้ว) ที่ไม่ใช้งาน — เป็น WebContents ของแอป ไม่ใช่ของเกม
function closeToolView(tool) {
  if (!TOOL_NAMES.includes(tool)) return;
  clearTimeout(toolIdleTimers[tool]);
  toolIdleTimers[tool] = null;
  const entry = toolViews[tool];
  visibleTools[tool] = false;
  toolRects[tool] = null;
  toolHeaderRects[tool] = null;
  if (!entry) {
    sendToolsState();
    return;
  }
  try {
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (entry.attached && entry.view) mainWindow.contentView.removeChildView(entry.view);
      if (entry.headerAttached && entry.headerView) mainWindow.contentView.removeChildView(entry.headerView);
    }
  } catch {
    /* view detached */
  }
  entry.attached = false;
  entry.headerAttached = false;
  try {
    if (entry.view && !entry.view.webContents.isDestroyed()) entry.view.webContents.close();
  } catch {
    /* ignore */
  }
  try {
    if (entry.headerView && !entry.headerView.webContents.isDestroyed()) entry.headerView.webContents.close();
  } catch {
    /* ignore */
  }
  toolViews[tool] = null;
  viewOrderSignature = '';
  sendToolsState();
  reorderContentViews();
}

function scheduleToolIdleClose(tool, hidden) {
  if (!TOOL_NAMES.includes(tool)) return;
  clearTimeout(toolIdleTimers[tool]);
  toolIdleTimers[tool] = null;
  if (!hidden) return;
  toolIdleTimers[tool] = setTimeout(() => {
    toolIdleTimers[tool] = null;
    if (visibleTools[tool]) return;
    closeToolView(tool);
  }, TOOL_IDLE_CLOSE_MS);
}

function setToolVisible(tool, visible) {
  if (!TOOL_NAMES.includes(tool)) return;
  // เปิดเครื่องมือระหว่างเปิด Night Mode = ผู้ใช้ต้องการดูจอจริง: ออกจาก Night Mode ก่อน
  if (visible && nightState.active) setNightMode(false);
  const wasFront = frontOverlay.type === 'tool' && frontOverlay.name === tool;
  if (visible) {
    createToolView(tool);
    frontToolView = tool;
    frontOverlay = { type: 'tool', name: tool };
    bringWindowToFront(`tool:${tool}`);
  } else if (wasFront) {
    const other = TOOL_NAMES.find((name) => name !== tool && visibleTools[name]);
    frontOverlay = other ? { type: 'tool', name: other } : { type: 'game', index: lastSlotFocus };
  }
  visibleTools[tool] = Boolean(visible);
  applyToolBounds();
  if (visible) {
    reorderContentViews(lastSlotFocus, frontToolView);
    sendToMain('tool:focus-state', tool);
  } else if (wasFront) {
    const fallbackKey = frontOverlay.type === 'tool' ? `tool:${frontOverlay.name}` : `game:${lastSlotFocus}`;
    bringWindowToFront(fallbackKey);
  }
  sendToolsState();
}

function focusToolView(tool) {
  if (!TOOL_NAMES.includes(tool)) return;
  const wasFront = viewZOrder[viewZOrder.length - 1] === `tool:${tool}`;
  frontToolView = tool;
  frontOverlay = { type: 'tool', name: tool };
  bringWindowToFront(`tool:${tool}`);
  if (!wasFront) sendToMain('tool:focus-state', tool);
}

function focusSlot(index) {
  if (!Number.isInteger(index) || !slots[index]) return;
  lastSlotFocus = index;
  frontOverlay = { type: 'game', index };
  bringWindowToFront(`game:${index}`);
  sendToMain('slot:focus-state', index);
}

function ensureWindowZOrder(key) {
  if (!viewZOrder.includes(key)) viewZOrder.push(key);
}

function bringWindowToFront(key) {
  ensureWindowZOrder(key);
  if (viewZOrder[viewZOrder.length - 1] === key) return;
  viewZOrder.splice(viewZOrder.indexOf(key), 1);
  viewZOrder.push(key);
  reorderContentViews();
}

// ลายเซ็นของลำดับหน้าต่าง: ใช้กันไม่ให้จัดลำดับ Views ซ้ำทุกครั้งที่ layout ขยับ
// (การถอด/ใส่ View บ่อย ๆ ทำให้เกมกระพริบและเสียโฟกัสคีย์บอร์ด)
let viewOrderSignature = '';

// ใส่ View ใหม่แล้วต้องจัดลำดับใหม่รอบเดียว เพราะ View ที่เพิ่งใส่จะอยู่บนสุดเสมอ
function attachChildView(view) {
  if (!mainWindow || mainWindow.isDestroyed() || !view) return false;
  try {
    mainWindow.contentView.addChildView(view);
    viewOrderSignature = '';
    return true;
  } catch {
    return false;
  }
}

function windowViewSignature() {
  const parts = [];
  for (const key of viewZOrder) {
    const [type, id] = key.split(':');
    if (type === 'game') {
      const slot = slots[Number(id)];
      if (!slot) continue;
      parts.push(`g${id}:${slot.attached ? 1 : 0}:${slot.headerAttached ? 1 : 0}`);
    } else if (type === 'tool') {
      const entry = toolViews[id];
      if (!entry) continue;
      parts.push(`t${id}:${visibleTools[id] ? 1 : 0}:${entry.attached ? 1 : 0}:${entry.headerAttached ? 1 : 0}`);
    }
  }
  return parts.join('|');
}

// หน้าต่างแต่ละบาน = เนื้อหา + แถบหัว ติดกันเป็นชุดเดียว
// บานที่อยู่หน้าสุด (ท้าย viewZOrder) ได้ทั้งเนื้อหาและแถบหัวอยู่บนสุด
function reorderContentViews() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  for (const slot of slots) if (slot) ensureWindowZOrder(`game:${slot.index}`);
  for (const name of Object.keys(toolViews)) if (toolViews[name]) ensureWindowZOrder(`tool:${name}`);

  const signature = windowViewSignature();
  if (signature === viewOrderSignature) return;
  viewOrderSignature = signature;

  const orderedViews = [];
  for (const key of [...viewZOrder]) {
    const [type, id] = key.split(':');
    if (type === 'game') {
      const slot = slots[Number(id)];
      if (!slot) continue;
      if (slot.attached && slot.view) orderedViews.push(slot.view);
      if (slot.headerAttached && slot.headerView) orderedViews.push(slot.headerView);
    } else if (type === 'tool') {
      const entry = toolViews[id];
      if (!visibleTools[id] || !entry) continue;
      if (entry.attached && entry.view) orderedViews.push(entry.view);
      if (entry.headerAttached && entry.headerView) orderedViews.push(entry.headerView);
    }
  }
  for (const view of orderedViews) {
    try { mainWindow.contentView.removeChildView(view); } catch { /* view detached */ }
  }
  for (const view of orderedViews) {
    try { mainWindow.contentView.addChildView(view); } catch { /* view detached */ }
  }
}

function activateWorkspace(workspace) {
  if (!['games', 'game1', 'game2', 'game3', 'game4', ...TOOL_NAMES].includes(workspace)) return;
  if (TOOL_NAMES.includes(workspace) && !toolViews[workspace]) createToolView(workspace);
  activeWorkspace = workspace;
  for (const slot of slots) {
    if (!slot) continue;
    const slotVisible = workspace === 'games' || workspace === `game${slot.index + 1}`;
    setSlotThrottling(slot, Boolean(slot.sleeping || !slotVisible));
    applySlotBounds(slot);
  }
  applyToolBounds();
  reorderContentViews(lastSlotFocus, frontToolView);
  sendToMain('workspace:state', {
    active: activeWorkspace,
    opened: Object.keys(toolViews).filter((key) => Boolean(toolViews[key]))
  });
}

function createToolView(tool, targetUrl) {
  if (!TOOL_NAMES.includes(tool)) return null;
  if (toolViews[tool]) return toolViews[tool];
  const destination = tool === 'planner'
    ? PLANNER_URL
    : tool === 'manual'
      ? MANUAL_URL
      : isWikiPageUrl(targetUrl) ? targetUrl : WIKI_URL;
  const view = new WebContentsView({ webPreferences: {
    preload: path.join(__dirname, 'tool-content-preload.js'),
    contextIsolation: true,
    nodeIntegration: false,
    sandbox: true
  } });
  const headerView = new WebContentsView({
    webPreferences: {
      preload: path.join(__dirname, 'tool-header-preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });
  try { headerView.setBackgroundColor('#00000000'); } catch { /* ใช้พื้นหลังโปร่งใสเมื่อรองรับ */ }
  headerView.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  headerView.webContents.loadFile(path.join(__dirname, 'tool-header.html'), { query: { tool } });
  const entry = { view, headerView, attached: false, headerAttached: false };
  toolViews[tool] = entry;
  ensureWindowZOrder(`tool:${tool}`);
  view.webContents.setBackgroundThrottling(true);
  view.webContents.on('focus', () => focusToolView(tool));
  view.webContents.setWindowOpenHandler(({ url }) => {
    openExternalSafe(url);
    return { action: 'deny' };
  });
  view.webContents.on('will-navigate', (event, url) => {
    if (!isHttpUrl(url)) event.preventDefault();
  });
  entry.loadPromise = view.webContents.loadURL(destination).catch(() => {
    /* หน้าเว็บโหลดไม่ขึ้น: ปล่อยให้หน้า error ของ Chromium แสดงในแท็บ */
  });
  return entry;
}

async function scrollWikiToItem(webContents, url, itemName, sequence) {
  const parsed = parseUrl(url);
  let hash = '';
  try { hash = parsed ? decodeURIComponent(parsed.hash.slice(1)) : ''; } catch { hash = parsed ? parsed.hash.slice(1) : ''; }
  const name = String(itemName || '').replace(/^(?:การ์ด|card)\s*/i, '').trim();
  const script = `(() => {
    const id = ${JSON.stringify(hash)};
    const name = ${JSON.stringify(name)}.toLocaleLowerCase().replace(/\\s+/g, ' ').trim();
    let target = id ? document.getElementById(id) : null;
    if (!target && id) {
      try { target = document.querySelector('[data-id="' + CSS.escape(id) + '"], [data-item-id="' + CSS.escape(id) + '"]'); } catch {}
    }
    if (!target && name) {
      const normalize = (value) => String(value || '').toLocaleLowerCase().replace(/\\s+/g, ' ').trim();
      if (/lorebook\\.html$/i.test(location.pathname)) {
        const search = document.querySelector('input[type="search"], input[placeholder*="ค้น"], input[placeholder*="search" i]');
        if (search && search.value.trim() !== ${JSON.stringify(name)}) {
          const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
          if (setter) setter.call(search, ${JSON.stringify(name)}); else search.value = ${JSON.stringify(name)};
          search.dispatchEvent(new Event('input', { bubbles: true }));
          search.dispatchEvent(new Event('change', { bubbles: true }));
        }
      }
      const matches = Array.from(document.querySelectorAll('h1,h2,h3,h4,[id],[data-id],[data-item-id]'))
        .filter((el) => el.getClientRects().length && normalize(el.innerText || el.textContent).includes(name))
        .sort((a, b) => String(a.innerText || a.textContent).length - String(b.innerText || b.textContent).length);
      target = matches[0] || null;
    }
    if (!target) return false;
    target.scrollIntoView({ behavior: 'auto', block: 'start', inline: 'nearest' });
    return true;
  })()`;
  for (let attempt = 0; attempt < 40; attempt += 1) {
    if (sequence !== wikiNavigateSeq || webContents.isDestroyed()) return;
    try {
      if (await webContents.executeJavaScript(script, true)) return;
    } catch {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
}

function openTool(tool, targetUrl) {
  if (!TOOL_NAMES.includes(tool)) return;
  if (nightState.active) setNightMode(false);
  scheduleToolIdleClose(tool, false);
  const existing = toolViews[tool];
  const entry = existing || createToolView(tool, targetUrl);
  if (tool === 'wiki' && isWikiPageUrl(targetUrl) && entry) {
    const sequence = ++wikiNavigateSeq;
    const navigation = existing
      ? entry.view.webContents.loadURL(targetUrl).catch(() => {})
      : entry.loadPromise;
    if (parseUrl(targetUrl).hash) {
      Promise.resolve(navigation).then(() => scrollWikiToItem(entry.view.webContents, targetUrl, '', sequence));
    }
  }
  visibleTools[tool] = true;
  frontToolView = tool;
  frontOverlay = { type: 'tool', name: tool };
  applyToolBounds();
  bringWindowToFront(`tool:${tool}`);
  sendToMain('tool:focus-state', tool);
  sendToolsState();
}

function openWikiItem(url, itemName) {
  if (!isWikiPageUrl(url)) return;
  if (nightState.active) setNightMode(false);
  scheduleToolIdleClose('wiki', false);
  const existing = toolViews.wiki;
  const entry = existing || createToolView('wiki', url);
  if (!entry || entry.view.webContents.isDestroyed()) return;
  const sequence = ++wikiNavigateSeq;
  const navigation = existing
    ? entry.view.webContents.loadURL(url).catch(() => {})
    : entry.loadPromise;
  Promise.resolve(navigation).then(() => scrollWikiToItem(entry.view.webContents, url, itemName, sequence));
  visibleTools.wiki = true;
  frontToolView = 'wiki';
  frontOverlay = { type: 'tool', name: 'wiki' };
  applyToolBounds();
  bringWindowToFront('tool:wiki');
  sendToMain('tool:focus-state', 'wiki');
  sendToolsState();
  sendToMain('wiki:item-open', { name: String(itemName || '').replace(/^(?:การ์ด|card)\s*/i, '').trim() });
}

function setPlannerPinned(pinned) {
  plannerPinned = Boolean(pinned);
  sendPinState();
}

function sendPinState() {
  sendToMain('tool:pin-state', plannerPinned);
}

/* ------------------------------------------------------------------ */
/* Wiki Lookup Popup (Ctrl+D)                                          */
/* ------------------------------------------------------------------ */

function isWikiPageUrl(url) {
  const parsed = parseUrl(url);
  return Boolean(
    parsed &&
      parsed.protocol === 'https:' &&
      parsed.hostname === 'play.nightcamp.app' &&
      parsed.pathname.startsWith('/wiki/')
  );
}

function matchesAppKey(input, accelerator) {
  const parts = String(accelerator || '').split('+');
  const key = String(parts.pop() || '').toLowerCase();
  return String(input.key || '').toLowerCase() === key
    && Boolean(input.control || input.meta) === parts.includes('CommandOrControl')
    && Boolean(input.alt) === parts.includes('Alt')
    && Boolean(input.shift) === parts.includes('Shift');
}

function attachWikiShortcut(wc, getSlotIndex) {
  if (!wc || wc.isDestroyed()) return;
  wc.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown' || input.isAutoRepeat) return;
    if (matchesAppKey(input, appHotkeyDefinitions.wikiLookup.accelerator)) {
      event.preventDefault();
      openWikiLookup(getSlotIndex ? getSlotIndex() : lastSlotFocus);
    }
  });
}

function ensureWikiPopup() {
  if (wikiPopup && !wikiPopup.isDestroyed()) return wikiPopup;

  const cursor = screen.getCursorScreenPoint();
  const display = screen.getDisplayNearestPoint(cursor);
  const area = display.workArea;
  const width = 408;
  const height = 570;
  const x = Math.max(area.x + 8, Math.min(cursor.x + 16, area.x + area.width - width - 8));
  const y = Math.max(area.y + 8, Math.min(cursor.y + 16, area.y + area.height - height - 8));

  wikiPopup = new BrowserWindow({
    width,
    height,
    x,
    y,
    minWidth: 340,
    minHeight: 320,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    resizable: true,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: wikiPinned,
    show: false,
    title: 'NightCamp Item Lookup',
    webPreferences: {
      preload: path.join(__dirname, 'wiki-preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false
    }
  });

  wikiPopup.setMenuBarVisibility(false);
  wikiPopup.loadFile(path.join(__dirname, 'wiki.html'));

  wikiPopup.once('ready-to-show', () => {
    if (!wikiPopup || wikiPopup.isDestroyed()) return;
    wikiPopup.showInactive();
  });

  wikiPopup.webContents.on('before-input-event', (event, input) => {
    if (input.type === 'keyDown' && matchesAppKey(input, appHotkeyDefinitions.wikiLookup.accelerator)) {
      event.preventDefault();
      openWikiLookup(lastSlotFocus, true);
      return;
    }
    if (input.type === 'keyDown' && input.key === 'Escape') {
      event.preventDefault();
      closeWikiPopup();
    }
  });

  wikiPopup.webContents.setWindowOpenHandler(({ url }) => {
    openExternalSafe(url);
    return { action: 'deny' };
  });

  wikiPopup.on('closed', () => {
    wikiPopup = null;
  });

  return wikiPopup;
}

function closeWikiPopup() {
  if (wikiPopup && !wikiPopup.isDestroyed()) wikiPopup.close();
  wikiPopup = null;
}

function getPanelWindow() {
  if (panelWindow && !panelWindow.isDestroyed()) return panelWindow;
  panelWindow = new BrowserWindow({
    show: false,
    width: 1000,
    height: 1200,
    skipTaskbar: true,
    webPreferences: {
      contextIsolation: true,
      sandbox: true,
      backgroundThrottling: false
    }
  });
  panelWindow.on('closed', () => {
    panelWindow = null;
  });
  return panelWindow;
}

// แต่ละหน้าวิกิเก็บรายละเอียดไว้คนละแท็ก — เลือกให้ตรงกับประเภทของรายการ
const WIKI_PANEL_BY_KIND = {
  skill: ['#panel'],
  rune: ['#panel'],
  card: ['#panel'],
  set: ['#piece', '#panel'],
  material: ['#mat', '#panel'],
  monster: ['#panel', '#info'],
  item: null // อาวุธ = #panel, ชุด/หมวก = #piece ดูจากหน้าเว็บ
};

function wikiPanelSelectors(url, expect) {
  const pathName = (parseUrl(url) || {}).pathname || '';
  const byKind = expect && expect.kind ? WIKI_PANEL_BY_KIND[expect.kind] : null;
  if (Array.isArray(byKind) && byKind.length) return byKind;
  if (/\/outfits\.html$/i.test(pathName)) return ['#piece', '#panel'];
  if (/\/(?:skills|runes|weapons|lorebook)\.html$/i.test(pathName)) return ['#panel'];
  if (/\/drops\.html$/i.test(pathName)) return ['#mat', '#panel'];
  return ['#panel', '#info', '#mat', '#set'];
}

async function readWikiPanel(url, expect) {
  if (!isWikiPageUrl(url)) throw new Error('URL วิกิไม่ถูกต้อง');

  const cached = panelCache.get(url);
  if (cached && Date.now() - cached.at < PANEL_CACHE_TTL_MS) return cached.value;

  const expectedNames = [expect && expect.name, expect && expect.nameThai]
    .filter(Boolean)
    .map((name) => String(name).toLowerCase());
  const expectedId = expect && expect.id ? String(expect.id).split(':').pop() : '';
  const expectedIcon = expect && expect.icon ? String(expect.icon).split('/').pop() : '';
  const includeCardDetails = Boolean(expect && expect.card);
  const panelSelectors = wikiPanelSelectors(url, expect);

  const run = async () => {
    const win = getPanelWindow();
    const before = win.webContents.getURL();
    await win.loadURL(url);

    // หน้าเดิมเปลี่ยนแค่ #hash บางรอบแผงไม่รีเรนเดอร์: บังคับโหลดใหม่ทั้งหน้า
    let reloaded = false;
    if (before.split('#')[0] === url.split('#')[0]) {
      reloaded = true;
      win.webContents.reload();
    }

    let payload = null;
    let lastFound = null;
    for (let attempt = 0; attempt < 50; attempt += 1) {
      let found = null;
      try {
        found = await win.webContents.executeJavaScript(
        `(() => {
          // เก็บทุกแผงที่มีรายละเอียดตามประเภทของรายการ (สกิล/รูน/อาวุธ/ชุด/การ์ด)
          let panels = ${JSON.stringify(panelSelectors)}
            .map((selector) => document.querySelector(selector))
            .filter((el) => el && el.innerHTML.trim());
          const cardNames = ${JSON.stringify(expectedNames)};
          if (${includeCardDetails ? 'true' : 'false'}) {
            const details = Array.from(document.querySelectorAll('main, article, section, [id], [class]'))
              .filter((el) => {
                if (!el.getClientRects().length) return false;
                const text = String(el.innerText || el.textContent || '').toLowerCase();
                if (!text || text.length > 9000) return false;
                const nameMatch = cardNames.some((name) => name && text.includes(name));
                return nameMatch && /สกิล|skill/i.test(text) && /พาสซีฟ|passive/i.test(text);
              })
              .sort((a, b) => String(a.innerText || '').length - String(b.innerText || '').length);
            if (details[0] && !panels.some((panel) => panel === details[0] || panel.contains(details[0]))) {
              panels.unshift(details[0]);
            }
          }
          if (!panels.length) return null;
          const styles = Array.from(document.querySelectorAll('link[rel="stylesheet"]'))
            .map((link) => link.href)
            .filter(Boolean);
          const fonts = Array.from(
            document.querySelectorAll('link[href*="fonts.googleapis.com"], link[href*="fonts.gstatic.com"]')
          )
            .map((link) => link.href)
            .filter(Boolean);
          return {
            html: panels.map((panel) => panel.outerHTML).join(''),
            styles,
            fonts,
            text: panels.map((panel) => String(panel.innerText || panel.textContent || '')).join(' ').toLowerCase()
          };
        })()`,
        true
      );
      } catch {
        found = null;
      }

      if (!found && !reloaded && attempt >= 10) {
        reloaded = true;
        try {
          win.webContents.reload();
        } catch {
          /* ignore */
        }
      }

      // หน้าเดียวกันเปลี่ยนแค่ #hash: ต้องรอจนแผงเปลี่ยนเป็นไอเทมที่ต้องการจริง
      // ตรวจจากรูป/ไอคอนของไอเทมด้วย เพราะชื่อในแผงอาจย่อหรือต่างจากชื่อในผลค้นหา
      const iconMatch =
        found &&
        found.html &&
        ((expectedIcon && found.html.includes(expectedIcon)) ||
          (expectedId &&
            (found.html.includes(`assets/w/${expectedId}`) ||
              found.html.includes(`assets/m/${expectedId}`) ||
              found.html.includes(`hat:${expectedId}`))));
      const matches =
        found &&
        found.text &&
        (iconMatch || !expectedNames.length || expectedNames.some((name) => found.text.includes(name)));
      if (matches) {
        payload = found;
        break;
      }
      if (found) lastFound = found;
      await new Promise((resolve) => setTimeout(resolve, 200));
    }

    // ชื่อในแผงเป็นอีกภาษา/คำแปลต่างจากผลค้น — ถ้าหน้ารายการนั้นโหลดแผงขึ้นแล้วก็ใช้ได้
    if (!payload && lastFound) payload = lastFound;
    if (!payload) throw new Error('แผงวิกิยังไม่ตรงกับไอเทมที่ค้น');
    delete payload.text;
    return payload;
  };

  panelLoadChain = panelLoadChain.then(run, run);
  const value = await panelLoadChain;

  panelCache.set(url, { at: Date.now(), value });
  if (panelCache.size > 40) panelCache.delete(panelCache.keys().next().value);
  return value;
}

function deliverWikiLookup(payload) {
  wikiPendingLookup = payload;
  const win = wikiPopup;
  if (!win || win.isDestroyed()) return;

  const send = () => {
    if (!win.isDestroyed()) win.webContents.send('wiki:lookup', payload);
  };

  if (win.webContents.isLoading()) {
    win.webContents.once('did-finish-load', send);
  } else {
    send();
  }
}

function withTimeout(promise, ms, fallback) {
  let timer;
  const timeout = new Promise((resolve) => {
    timer = setTimeout(() => resolve(fallback), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

function readGameTextInPage() {
  const docs = [];
  const collect = (doc, depth) => {
    if (!doc || depth > 3) return;
    docs.push(doc);
    let frames = [];
    try {
      frames = Array.from(doc.querySelectorAll('iframe'));
    } catch (error) {
      frames = [];
    }
    for (const frame of frames) {
      try {
        if (frame.contentDocument) collect(frame.contentDocument, depth + 1);
      } catch (error) {}
    }
  };
  collect(document, 0);

  const clean = (value) => String(value == null ? '' : value).replace(/\s+/g, ' ').trim();
  const nameLike = (value) => /[A-Za-z\u0E00-\u0E7F]{2,}/.test(value);
  const ok = (value) => value.length >= 2 && value.length <= 60 && nameLike(value);
  const visible = (el) => {
    try {
      if (!el || !el.getClientRects().length) return false;
      const win = el.ownerDocument.defaultView;
      const style = win.getComputedStyle(el);
      return style.display !== 'none' && style.visibility !== 'hidden' && Number(style.opacity) !== 0;
    } catch (error) {
      return false;
    }
  };
  const cleanItemName = (value) => {
    let text = clean(value);
    for (let pass = 0; pass < 3; pass += 1) {
      const previous = text;
      text = text
        .replace(/\s*[\[(](?:ไม่ถูกขาย|ไม่สามารถขาย|ไม่ถูกทิ้ง|ไม่สามารถทิ้ง|แลกเปลี่ยนไม่ได้|ไม่สามารถแลกเปลี่ยน|locked|bound)[^\])]*[\])]?\s*$/i, '')
        .replace(/\s*[|·,;:]\s*(?:ของแจก|ผูกตัว(?:\s+\d+)?|เจาะเกราะ\s+[\d.,%\s()–-]+|(?:ATK|DEF|HP|SP|MATK)\s*[+：:]?\s*[\d.,%\s()–-]+)\s*$/i, '')
        .replace(/\s+(?:ล็อก(?:ไว้)?|ผูกตัว|bound|locked)(?:\s+.*)?$/i, '')
        .replace(/(?:\s*[|·,;:]\s*)?(?:ทน(?:ทาน)?(?:เหลือ)?|ความทนทาน|durability|dur)\s*[:：]?\s*\d+(?:\.\d+)?\s*%?\s*$/i, '')
        .replace(/\s*\(?\s*\d+(?:\.\d+)?\s*%\s*\)?\s*$/, '')
        .replace(/\s*(?:สวมอยู่|ใส่อยู่|ถืออยู่|ใช้งานอยู่|ติดตั้งอยู่|อยู่ในช่อง|equipped)\s*$/i, '')
        .replace(/\s+\d{1,4}\s*$/, '');
      if (text === previous) break;
    }
    return text.trim();
  };
  const firstLine = (value) => {
    const lines = String(value || '').split('\n');
    for (const line of lines) {
      const text = clean(line);
      if (text) return cleanItemName(text);
    }
    return '';
  };
  const tipText = (tip) => {
    const nameEl = tip.querySelector('[class*="name"], [class*="title"]');
    return firstLine((nameEl || tip).innerText || tip.innerText || '');
  };
  const tooltipSelectors =
    '[role="tooltip"], [class*="tooltip"], [class*="Tooltip"], [id*="tooltip"], [class*="item-name"], [class*="itemName"], [class*="item-tip"], [class*="itemTip"]';

  try {
    for (const doc of docs) {
      const win = doc.defaultView;
      const selected = clean(win && win.getSelection ? win.getSelection().toString() : '');
      if (ok(selected)) return { text: selected, source: 'selection', candidates: [] };
    }
  } catch (error) {}

  // อ่าน tooltip ที่มองเห็นก่อน title ของช่องรอบข้าง ซึ่งมักไม่ใช่ไอเทมใต้เมาส์
  for (const doc of docs) {
    try {
      const hovered = Array.from(doc.querySelectorAll(':hover'));
      for (let i = hovered.length - 1; i >= 0; i -= 1) {
        const el = hovered[i];
        if (!el || el === doc.body || el === doc.documentElement) continue;
        const tip = el.closest(tooltipSelectors);
        if (!tip || !visible(tip)) continue;
        const text = tipText(tip);
        if (text && ok(text) && text.split(' ').length <= 10) return { text, source: 'hover', candidates: [] };
      }
    } catch (error) {}
  }

  for (const doc of docs) {
    try {
      const hovered = Array.from(doc.querySelectorAll(':hover'));
      for (let i = hovered.length - 1; i >= 0; i -= 1) {
        const el = hovered[i];
        if (!el || el === doc.body || el === doc.documentElement) continue;
        const labelled = cleanItemName(
          el.getAttribute('aria-label') ||
            el.getAttribute('data-name') ||
            el.getAttribute('title') ||
            el.getAttribute('alt')
        );
        if (labelled && ok(labelled)) return { text: labelled, source: 'hover', candidates: [] };
      }
    } catch (error) {}
  }

  try {
    for (const doc of docs) {
      const tips = Array.from(doc.querySelectorAll(tooltipSelectors));
      for (let i = tips.length - 1; i >= 0; i -= 1) {
        const tip = tips[i];
        if (!visible(tip)) continue;
        const text = tipText(tip);
        if (text && ok(text) && text.split(' ').length <= 10) return { text, source: 'hover', candidates: [] };
      }
    }
  } catch (error) {}

  // แผงรายละเอียดไอเทม/การ์ดที่เปิดอยู่ (มีหัวข้อ + บรรทัดสถิติ)
  const STAT_LABELS = ['DEF', 'MDEF', 'ATK', 'MATK', 'CRIT', 'LUK', 'HIT', 'FLEE', 'HP', 'SP'];
  const TH_LABELS = ['สกิล', 'พาสซีฟ', 'ระดับ', 'ดาเมจ', 'คูลดาวน์', 'น้ำหนัก', 'ดูดวง', 'ความสามารถ'];
  const candidates = [];
  const seen = new Set();
  let bestDetails = null;
  let bestScore = 0;

  const sectionStop = /^(สกิล|พาสซีฟ|เกี่ยวกับ|รายละเอียด|ดรอป|ผล|ระดับ|ความสามารถ|skill|passive|about|drops?)\b/i;
  const readSection = (lines, startRe) => {
    const start = lines.findIndex((line) => startRe.test(line));
    if (start < 0) return '';
    const out = [];
    const first = lines[start].replace(startRe, '').replace(/^[:\s·-]+/, '');
    if (first) out.push(first);
    for (let i = start + 1; i < lines.length; i += 1) {
      const line = lines[i];
      if (sectionStop.test(line) && line.length <= 24) break;
      if (line.length > 120) continue;
      out.push(line);
    }
    return out.join(' ').slice(0, 320).trim();
  };

  for (const doc of docs) {
    let els = [];
    try {
      els = Array.from(doc.querySelectorAll('div,section,aside'));
    } catch (error) {
      els = [];
    }
    for (const el of els) {
      if (!visible(el)) continue;
      const rect = el.getBoundingClientRect();
      if (rect.width < 200 || rect.height < 120) continue;
      if (rect.width > 1400 || rect.height > 1200) continue;
      const raw = el.textContent || '';
      if (!raw || raw.length > 3000) continue;

      let score = 0;
      for (const label of STAT_LABELS) if (raw.includes(label)) score += 1;
      for (const label of TH_LABELS) if (raw.includes(label)) score += 1;
      if (score < 2) continue;

      const lines = String(el.innerText || '')
        .split('\n')
        .map(clean)
        .filter(Boolean);
      const heading = el.querySelector('h1,h2,h3,h4');
      let title = heading && visible(heading) ? clean(heading.textContent) : '';
      if (!ok(title)) {
        title =
          lines.find(
            (line) =>
              line.length >= 2 &&
              line.length <= 40 &&
              nameLike(line) &&
              !STAT_LABELS.includes(line) &&
              !TH_LABELS.some((label) => line.includes(label))
          ) || '';
      }
      if (!ok(title) || title.split(' ').length > 8) continue;
      if (seen.has(title)) continue;
      seen.add(title);
      candidates.push(title);

      if (score >= bestScore) {
        const details = {
          skills: readSection(lines, /^(?:สกิล|skill)\s*[:：]?/i),
          passives: readSection(lines, /^(?:พาสซีฟ|passive)\s*[:：]?/i)
        };
        if (details.skills || details.passives) {
          bestScore = score;
          bestDetails = { title, details };
        }
      }
    }
  }

  const ordered =
    bestDetails && candidates.includes(bestDetails.title)
      ? [bestDetails.title, ...candidates.filter((name) => name !== bestDetails.title)]
      : candidates;

  return {
    text: '',
    source: 'none',
    candidates: ordered.slice(0, 6),
    details: bestDetails ? bestDetails.details : null
  };
}
async function readGameText(slot) {
  if (!slot || !slot.wc || slot.wc.isDestroyed() || slot.error) {
    return { text: '', source: 'none' };
  }

  // เกมเป็น Canvas: ลองอ่านข้อความที่เลือก/ไอเทมที่ชี้อยู่ก่อน ถ้าไม่ได้ค่อยใช้ Clipboard
  const script = '(' + readGameTextInPage.toString() + ')()';

  try {
    const result = await withTimeout(slot.wc.executeJavaScript(script, false), 2600, null);
    const details = result && result.details ? result.details : null;
    if (result && result.text) {
      const text = String(result.text).slice(0, 80);
      if (await isKnownItemName(text)) {
        return { text, source: result.source === 'selection' ? 'selection' : 'hover', details };
      }
    }
    if (result && Array.isArray(result.candidates)) {
      for (const candidate of result.candidates.slice(0, 6)) {
        if (await isKnownItemName(candidate)) {
          return { text: String(candidate).slice(0, 80), source: 'hover', details };
        }
      }
    }
  } catch {
    /* อ่านหน้าเว็บไม่ได้ */
  }

  return { text: '', source: 'none' };
}

async function readGameTextWithOcr(slot) {
  if (!botManager || !slot || !slot.wc || slot.wc.isDestroyed() || !mainWindow || mainWindow.isDestroyed()) return '';
  try {
    const rect = slotRects[slot.index];
    if (!rect || rect.width <= 0 || rect.height <= 0) return '';
    const frame = await slot.wc.capturePage();
    const size = frame.getSize();
    const cursor = screen.getCursorScreenPoint();
    const content = mainWindow.getContentBounds();
    const x = (cursor.x - content.x - rect.x) * size.width / rect.width;
    const y = (cursor.y - content.y - rect.y) * size.height / rect.height;
    if (x < 0 || y < 0 || x >= size.width || y >= size.height) return '';

    const result = await withTimeout(botManager.runLocalOcr(slot.index, frame), 12000, null);
    if (!result || !result.ok || !Array.isArray(result.lines)) return '';
    const candidates = result.lines
      .filter((line) => line && Number(line.confidence) >= 0.35 && String(line.text || '').trim().length >= 2)
      .map((line) => {
        const points = Array.isArray(line.box) ? line.box : [];
        const xs = points.map((point) => Number(point && point[0])).filter(Number.isFinite);
        const ys = points.map((point) => Number(point && point[1])).filter(Number.isFinite);
        if (!xs.length || !ys.length) return null;
        const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
        const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
        const dx = Math.abs(cx - x) / size.width;
        const dy = Math.abs(cy - y) / size.height;
        if (dx > 0.35 || dy > 0.3) return null;
        return { text: String(line.text).trim().slice(0, 80), distance: Math.hypot(dx, dy), confidence: Number(line.confidence) };
      })
      .filter(Boolean)
      .sort((a, b) => a.distance - b.distance || b.confidence - a.confidence);

    for (const candidate of candidates.slice(0, 8)) {
      if (await isKnownItemName(candidate.text)) return candidate.text;
    }
    // ชื่อการ์ดในวิกิอาจมีอักขระที่ OCR อ่านคลาด ให้ใช้ผลค้นหาที่ใกล้ที่สุดเฉพาะเมื่อเจอหมวดการ์ด
    for (const candidate of candidates.slice(0, 5)) {
      if (!/การ์ด|card/i.test(candidate.text)) continue;
      const found = await searchWiki(candidate.text);
      const card = [found.exact, ...(found.results || [])].find((entry) => entry && entry.kind === 'card');
      if (card) return `การ์ด ${card.nameThai || card.name}`;
    }
  } catch {
    /* OCR ในเครื่องอาจยังไม่พร้อม ใช้วิกิหน้าแรกต่อได้ */
  }
  return '';
}

async function readClipboardText() {
  try {
    const raw = String((await clipboard.readText()) || '');
    const firstLine = raw.split(/\r?\n/).map((line) => line.trim()).find(Boolean) || '';
    const text = firstLine.replace(/\s+/g, ' ').trim();
    if (text.length < 2 || text.length > 80) return '';
    if (/^(https?:|file:|www\.)/i.test(text)) return '';
    if (!/[A-Za-z\u0E00-\u0E7F]{2,}/.test(text)) return '';
    return text;
  } catch {
    return '';
  }
}

async function collectLookupText(slot) {
  const fromGame = await readGameText(slot);
  if (fromGame.text) return fromGame;

  // ใช้ Clipboard เฉพาะข้อความที่เพิ่งก๊อปใหม่ (ไม่ใช่ของค้างจากรอบก่อน/ตอนเปิดโปรแกรม)
  // และต้องตรงกับชื่อไอเทม สกิล หรือมอนที่อยู่ในวิกิจริงเท่านั้น
  const clipboardText = await readClipboardText();
  if (
    clipboardText &&
    clipboardText !== clipboardBaseline &&
    clipboardText !== lastAutoClipboard &&
    (await isKnownItemName(clipboardText))
  ) {
    lastAutoClipboard = clipboardText;
    return { text: clipboardText, source: 'clipboard' };
  }

  return { text: '', source: 'none', clipboardIgnored: Boolean(clipboardText) };
}

async function openWikiLookup(slotIndex) {
  const index = Number.isInteger(slotIndex) ? slotIndex : lastSlotFocus;
  const slot = slots[index] || slots[0] || null;
  ensureWikiPopup();
  const token = ++wikiLookupSeq;
  deliverWikiLookup({ stage: 'reading', token });
  let itemName = '';
  try {
    const found = await collectLookupText(slot);
    itemName = found.text;
  } catch {
    /* ใช้ OCR ในเครื่องเป็นทางสำรอง */
  }
  if (!itemName) itemName = await readGameTextWithOcr(slot);
  if (!itemName) {
    const clipboardText = await readClipboardText();
    if (clipboardText && clipboardText !== clipboardBaseline && clipboardText !== lastAutoClipboard && await isKnownItemName(clipboardText)) {
      itemName = clipboardText;
      lastAutoClipboard = clipboardText;
    }
  }
  if (token !== wikiLookupSeq) return;
  // ชื่อการ์ดในเกมมีคำว่า "การ์ด" นำหน้า — ค้นวิกิโดยไม่ต้องใส่คำนี้
  const query = String(itemName || '').replace(/^(?:การ์ด|card)\s*/i, '').trim();
  deliverWikiLookup({ stage: 'ready', token, query, source: 'game', details: null, clipboardIgnored: false });
  if (wikiPopup && !wikiPopup.isDestroyed()) {
    if (wikiPopup.isMinimized()) wikiPopup.restore();
    wikiPopup.show();
    wikiPopup.focus();
  }
  if (query) lastGameLookup = { index, text: itemName, source: 'game' };
}

/* ------------------------------------------------------------------ */
/* ระบบอัปเดตเวอร์ชัน                                                   */
/* ------------------------------------------------------------------ */

function sendUpdateState() {
  sendToMain('update:state', { ...updateState });
}

function setUpdate(patch) {
  Object.assign(updateState, patch);
  sendUpdateState();
}

function describeUpdateError(err) {
  const raw = String((err && err.message) || err || 'ไม่ทราบสาเหตุ');
  if (/app-update\.yml/i.test(raw)) {
    return 'ยังไม่มีไฟล์ตั้งค่าอัปเดต — ต้องแพ็กโปรแกรม (.exe) ก่อนจึงตรวจสอบได้';
  }
  if (/net::|ENOTFOUND|ETIMEDOUT|ECONN|EAI_AGAIN/i.test(raw)) {
    return 'เชื่อมต่อเซิร์ฟเวอร์อัปเดตไม่ได้ กรุณาตรวจสอบอินเทอร์เน็ตหรือ URL ที่ตั้งไว้';
  }
  if (/\b404\b/.test(raw)) {
    return 'ไม่พบไฟล์อัปเดตบนเซิร์ฟเวอร์ (404) กรุณาตรวจสอบ Release หรือ URL';
  }
  return raw.length > 240 ? `${raw.slice(0, 240)}…` : raw;
}

const UPDATES_CONFIGURED = (() => {
  try {
    // electron-builder ตัดส่วน "build" ออกจาก package.json ใน app.asar
    // จึงอ่านไฟล์ app-update.yml ที่ตัว build สร้างไว้ให้แทน
    return Boolean(process.resourcesPath)
      && fs.existsSync(path.join(process.resourcesPath, 'app-update.yml'));
  } catch {
    return false;
  }
})();

function checkForUpdates() {
  if (!app.isPackaged) {
    setUpdate({
      status: 'dev',
      message: 'โหมดพัฒนา (dev) — การตรวจสอบอัปเดตใช้ได้หลังแพ็กเป็น .exe แล้ว',
      percent: 0
    });
    return;
  }
  if (!UPDATES_CONFIGURED) {
    setUpdate({
      status: 'disabled',
      message: 'ยังไม่ได้ตั้งค่า GitHub Releases (ดูวิธีได้ใน README)',
      percent: 0
    });
    return;
  }
  if (updateState.status === 'checking' || updateState.status === 'downloading') return;

  setUpdate({ status: 'checking', message: 'กำลังสอบถามเซิร์ฟเวอร์อัปเดต…', percent: 0 });
  Promise.resolve()
    .then(() => autoUpdater.checkForUpdates())
    .catch((err) => {
      setUpdate({ status: 'error', message: describeUpdateError(err) });
    });
}

function initUpdater() {
  try {
    autoUpdater.autoDownload = true;
    autoUpdater.autoInstallOnAppQuit = true;
    autoUpdater.allowDowngrade = false;
    autoUpdater.allowPrerelease = false;
    autoUpdater.logger = {
      info: (message) => appendLog('update.log', `info ${message}`),
      warn: (message) => appendLog('update.log', `warn ${message}`),
      error: (message) => appendLog('update.log', `error ${message}`),
      debug: (message) => appendLog('update.log', `debug ${message}`)
    };
  } catch {
    /* ignore */
  }

  // รองรับการชี้ไปยังเซิร์ฟเวอร์อัปเดตแบบกำหนดเอง (generic provider)
  const customFeed = process.env.NIGHTCAMP_UPDATE_URL;
  if (customFeed && isHttpUrl(customFeed)) {
    try {
      autoUpdater.setFeedURL({ provider: 'generic', url: customFeed });
    } catch {
      /* ใช้ค่าจาก build.publish แทน */
    }
  }

  autoUpdater.on('checking-for-update', () => {
    setUpdate({ status: 'checking', message: 'กำลังสอบถามเซิร์ฟเวอร์อัปเดต…', percent: 0 });
  });

  autoUpdater.on('update-available', (info) => {
    appendLog('update.log', `available ${(info && info.version) || '?'}`);
    setUpdate({
      status: 'available',
      availableVersion: (info && info.version) || '',
      message: 'กำลังดาวน์โหลดเวอร์ชันใหม่ในเบื้องหลัง…',
      percent: 0
    });
  });

  autoUpdater.on('update-not-available', () => {
    appendLog('update.log', `not-available (current ${app.getVersion()})`);
    setUpdate({
      status: 'not-available',
      availableVersion: '',
      message: `คุณใช้เวอร์ชันล่าสุดแล้ว (v${app.getVersion()})`,
      percent: 100
    });
  });

  autoUpdater.on('download-progress', (progress) => {
    const percent = Math.max(0, Math.min(100, Math.round((progress && progress.percent) || 0)));
    setUpdate({
      status: 'downloading',
      percent,
      message: `ดาวน์โหลดแล้ว ${percent}%`
    });
  });

  autoUpdater.on('update-downloaded', (info) => {
    appendLog('update.log', `downloaded ${(info && info.version) || '?'}`);
    setUpdate({
      status: 'downloaded',
      availableVersion: (info && info.version) || updateState.availableVersion,
      percent: 100,
      message: 'ดาวน์โหลดเสร็จแล้ว กดปุ่มเพื่อรีสตาร์ทและติดตั้ง'
    });
  });

  autoUpdater.on('error', (err) => {
    appendLog('update.log', `error ${(err && err.message) || err}`);
    setUpdate({ status: 'error', message: describeUpdateError(err) });
  });

  // ตรวจสอบอัตโนมัติเมื่อเปิดโปรแกรม (เฉพาะเวอร์ชันที่ติดตั้งแล้ว)
  if (app.isPackaged && UPDATES_CONFIGURED) {
    setTimeout(() => {
      checkForUpdates();
    }, 8000);
  } else if (app.isPackaged) {
    appendLog('update.log', 'updater disabled: ไม่พบ app-update.yml ใน resources');
  }
}

/* ------------------------------------------------------------------ */
/* IPC                                                                 */
/* ------------------------------------------------------------------ */

function registerIpc() {
  ipcMain.handle('app:hotkeys:get', () => Object.fromEntries(Object.entries(appHotkeyDefinitions).map(([id, item]) => [id, { label: item.label, accelerator: item.accelerator }])));
  ipcMain.handle('app:hotkeys:set', (_event, payload) => updateAppHotkey(String(payload?.id || ''), String(payload?.accelerator || '')));
  ipcMain.handle('app:initial', () => ({
    version: app.getVersion(),
    slots: slots.filter(Boolean).map(slotSnapshot),
    update: { ...updateState },
    pin: plannerPinned,
    urls: { game: GAME_URL, wiki: WIKI_URL, planner: PLANNER_URL, manual: MANUAL_URL },
    workspace: {
      active: activeWorkspace,
      opened: Object.keys(visibleTools).filter((key) => Boolean(visibleTools[key]))
    },
    night: { ...nightState, metricsIntervalMs: METRICS_INTERVAL_MS },
    bot: botManager ? botManager.snapshot() : null
  }));

  ipcMain.handle('bot:config', (_event, payload) => {
    if (!botManager || !payload) return null;
    return botManager.update(payload.index, payload.config || {});
  });
  ipcMain.handle('bot:dry-run', (_event, enabled) => botManager && botManager.setDryRun(enabled));
  ipcMain.handle('bot:toggle', (_event, index) => botManager && botManager.toggle(index));
  ipcMain.handle('bot:inspect', (_event, index) => botManager
    ? botManager.inspectGame(Number(index))
    : { ok: false, message: 'ตัวช่วยฟาร์มยังไม่พร้อม' });
  ipcMain.handle('bot:load-maps', (_event, index) => botManager
    ? botManager.loadMaps(Number(index))
    : { ok: false, message: 'ตัวช่วยฟาร์มยังไม่พร้อม' });
  ipcMain.handle('bot:read-weight', (_event, index) => botManager
    ? botManager.readWeight(Number(index))
    : { ok: false, message: 'ตัวช่วยฟาร์มยังไม่พร้อม' });
  ipcMain.handle('bot:log', () => botManager ? botManager.readLog() : 'ตัวช่วยฟาร์มยังไม่พร้อม');
  ipcMain.on('bot:panel-toggle', (_event, index) => toggleBotPanel(Number(index)));
  ipcMain.on('bot:panel-close', (_event, index) => closeBotPanel(Number(index)));

  ipcMain.on('layout:update', (_event, rects) => {
    const slotRectsInput = Array.isArray(rects) ? rects : rects && rects.slots;
    if (!Array.isArray(slotRectsInput)) return;
    const headerRectsInput = Array.isArray(rects) ? [] : rects.headers || [];
    const rawToolRects = Array.isArray(rects) ? {} : rects.tools || {};
    const rawToolHeaderRects = Array.isArray(rects) ? {} : rects.toolHeaders || {};
    for (const name of TOOL_NAMES) {
      const raw = rawToolRects[name];
      const valid = raw && Number.isFinite(raw.x) && Number.isFinite(raw.y)
        && Number.isFinite(raw.width) && Number.isFinite(raw.height)
        && raw.width > 40 && raw.height > 40;
      toolRects[name] = valid ? {
        x: Math.round(raw.x), y: Math.round(raw.y),
        width: Math.round(raw.width), height: Math.round(raw.height)
      } : null;
      const rawHeader = rawToolHeaderRects[name];
      const validHeader = rawHeader && Number.isFinite(rawHeader.x) && Number.isFinite(rawHeader.y)
        && Number.isFinite(rawHeader.width) && Number.isFinite(rawHeader.height)
        && rawHeader.width > 40 && rawHeader.height > 12;
      toolHeaderRects[name] = validHeader ? {
        x: Math.round(rawHeader.x), y: Math.round(rawHeader.y),
        width: Math.round(rawHeader.width), height: Math.round(rawHeader.height)
      } : null;
    }
    for (let i = 0; i < SLOT_COUNT; i += 1) {
      const header = headerRectsInput[i];
      const validHeader = header && Number.isFinite(header.x) && Number.isFinite(header.y)
        && Number.isFinite(header.width) && Number.isFinite(header.height)
        && header.width > 40 && header.height > 12;
      slotHeaderRects[i] = validHeader ? {
        x: Math.round(header.x), y: Math.round(header.y),
        width: Math.round(header.width), height: Math.round(header.height)
      } : null;
      if (slots[i] && header && typeof header.name === 'string') {
        slots[i].headerName = header.name.slice(0, 32);
      }
      const raw = slotRectsInput[i];
      const valid =
        raw &&
        Number.isFinite(raw.x) &&
        Number.isFinite(raw.y) &&
        Number.isFinite(raw.width) &&
        Number.isFinite(raw.height) &&
        raw.width > 40 &&
        raw.height > 40;
      slotRects[i] = valid
        ? {
            x: Math.round(raw.x),
            y: Math.round(raw.y),
            width: Math.round(raw.width),
            height: Math.round(raw.height)
          }
        : null;
      if (slots[i]) applySlotBounds(slots[i]);
    }
    applyToolBounds();
  });

  ipcMain.on('window:snap-preview', (event, payload) => {
    if (mainWindow && event.sender === mainWindow.webContents) showSnapPreview(payload);
  });
  ipcMain.on('window:snap-preview-hide', (event) => {
    if (mainWindow && event.sender === mainWindow.webContents) hideSnapPreview();
  });

  ipcMain.on('workspace:activate', (_event, workspace) => activateWorkspace(String(workspace || '')));

  ipcMain.on('night:set', (_event, active) => setNightMode(Boolean(active)));
  ipcMain.on('night:throttle', (_event, enabled) => setNightThrottle(Boolean(enabled)));
  // ปุ่ม/คีย์ลัดฉุกเฉิน: ปิด Throttling ทันทีโดยไม่ต้องรอ UI
  ipcMain.on('night:emergency', () => {
    setNightThrottle(false);
    sendToMain('night:emergency', { at: Date.now() });
  });

  ipcMain.on('slot:action', (_event, payload) => {
    const index = payload && Number(payload.index);
    const action = payload.action;
    if (!Number.isInteger(index) || index < 0 || index >= SLOT_COUNT) return;
    if (!slots[index] && action === 'wake') {
      createSlot(index);
      applySlotBounds(slots[index]);
      broadcastSlots();
      return;
    }
    const slot = slots[index];
    if (!slot) return;

    if (action === 'reload' && !slot.sleeping) reloadSlot(slot);
    else if (action === 'mute' && !slot.sleeping) setSlotMuted(slot, !slot.muted);
    else if (action === 'sleep' || action === 'hide') setSlotSleep(slot, true);
    else if (action === 'wake') setSlotSleep(slot, false);
    else if (action === 'close') closeSlot(slot);
    else if (action === 'external') openExternalSafe(GAME_URL);
  });

  ipcMain.on('slot:focus', (_event, rawIndex) => {
    const index = Number(rawIndex);
    focusSlot(index);
  });

  // ไทม์ไลน์จาก log จริง (จอ/โปรเซส/แรม/อัปเดต) — ไม่แตะเกม
  ipcMain.handle('logs:timeline', () => readTimeline());
  ipcMain.on('logs:open-folder', () => {
    shell.openPath(LOG_DIRECTORY).catch(() => {});
  });
  ipcMain.on('app:window-show', () => showMainWindow());
  ipcMain.on('app:window-hide', () => hideMainWindow());

  // เปลี่ยนชื่อจอจากแถบหัวของจอ (แถบหัวเป็น WebContents ของแอป ไม่ใช่ของเกม)
  ipcMain.on('slot-header:rename', (event, payload) => {
    const index = Number(payload && payload.index);
    const slot = slots[index];
    if (!slot || !slot.headerView || event.sender !== slot.headerView.webContents) return;
    const name = String((payload && payload.name) || '').replace(/\s+/g, ' ').trim().slice(0, 24);
    slot.headerName = name || `จอ #${index + 1}`;
    appendLog('session.log', `slot${index + 1} renamed: ${slot.headerName}`);
    sendToMain('slot:rename', { index, name: slot.headerName });
    broadcastSlots();
    refreshTray(true);
  });


  ipcMain.on('slot-header:ready', (event, rawIndex) => {
    const index = Number(rawIndex);
    const slot = slots[index];
    if (!slot || !slot.headerView || event.sender !== slot.headerView.webContents) return;
    event.sender.send('slot-header:state', {
      ...slotSnapshot(slot), name: slot.headerName || `จอ #${index + 1}`
    });
  });

  ipcMain.on('slot-header:pointer', (event, payload) => {
    const index = Number(payload && payload.index);
    const slot = slots[index];
    if (!slot || !slot.headerView || event.sender !== slot.headerView.webContents) return;
    const point = screen.getCursorScreenPoint();
    const content = mainWindow && !mainWindow.isDestroyed() ? mainWindow.getContentBounds() : { x: 0, y: 0 };
    focusSlot(index);
    sendToMain('slot:overlay-pointer', {
      index,
      phase: String(payload.phase || ''),
      kind: String(payload.kind || 'move'),
      edge: String(payload.edge || ''),
      x: point.x - content.x,
      y: point.y - content.y
    });
  });

  ipcMain.on('slot-header:action', (event, payload) => {
    const index = Number(payload && payload.index);
    const slot = slots[index];
    if (!slot || !slot.headerView || event.sender !== slot.headerView.webContents) return;
    focusSlot(index);
    sendToMain('slot:overlay-action', { index, action: String(payload.action || '') });
  });

  ipcMain.on('tool-header:pointer', (event, payload) => {
    const tool = String(payload && payload.tool || '');
    const entry = toolViews[tool];
    if (!TOOL_NAMES.includes(tool) || !entry || !entry.headerView || event.sender !== entry.headerView.webContents) return;
    focusToolView(tool);
    const point = screen.getCursorScreenPoint();
    const content = mainWindow && !mainWindow.isDestroyed() ? mainWindow.getContentBounds() : { x: 0, y: 0 };
    sendToMain('tool:overlay-pointer', {
      tool,
      phase: String(payload.phase || ''),
      kind: String(payload.kind || 'move'),
      edge: String(payload.edge || ''),
      x: point.x - content.x,
      y: point.y - content.y
    });
  });

  ipcMain.on('tool-content:pointer', (event, payload) => {
    const tool = TOOL_NAMES.find((name) => toolViews[name]?.view?.webContents === event.sender);
    if (!tool || !payload || !visibleTools[tool]) return;
    focusToolView(tool);
    const point = screen.getCursorScreenPoint();
    const content = mainWindow && !mainWindow.isDestroyed() ? mainWindow.getContentBounds() : { x: 0, y: 0 };
    sendToMain('tool:overlay-pointer', {
      tool,
      phase: String(payload.phase || ''),
      kind: 'resize',
      edge: String(payload.edge || ''),
      x: point.x - content.x,
      y: point.y - content.y
    });
  });

  ipcMain.on('tool-header:action', (event, payload) => {
    const tool = String(payload && payload.tool || '');
    const entry = toolViews[tool];
    if (!TOOL_NAMES.includes(tool) || !entry || !entry.headerView || event.sender !== entry.headerView.webContents) return;
    const action = String(payload.action || '');
    const tabMatch = action.match(/^tab:(wiki|planner|manual)$/);
    if (tabMatch) {
      sendToMain('tool:tab-select', tabMatch[1]);
      return;
    }
    focusToolView(tool);
    sendToMain('tool:overlay-action', { tool, action });
  });

  ipcMain.on('tool:open', (_event, tool) => {
    openTool(tool);
  });

  ipcMain.on('tool:visible', (_event, payload) => {
    if (!payload || typeof payload !== 'object') return;
    setToolVisible(String(payload.tool || ''), Boolean(payload.visible));
  });

  ipcMain.on('tool:focus', (_event, tool) => focusToolView(String(tool || '')));

  ipcMain.on('tool:pin', (_event, pinned) => {
    setPlannerPinned(Boolean(pinned));
  });

  ipcMain.handle('wiki:initial', () => ({
    pin: wikiPinned,
    lookup: wikiPendingLookup,
    status: getWikiStatus()
  }));

  ipcMain.handle('wiki:search', async (_event, query) => {
    try {
      return await searchWiki(String(query == null ? '' : query));
    } catch (error) {
      return {
        query: String(query == null ? '' : query),
        error: (error && error.message) || 'โหลดข้อมูลวิกิไม่สำเร็จ',
        exact: null,
        results: [],
        total: 0,
        cached: false
      };
    }
  });

  ipcMain.on('wiki:popup-close', () => closeWikiPopup());

  ipcMain.on('wiki:resize', (_event, desired) => {
    if (!wikiPopup || wikiPopup.isDestroyed()) return;
    const height = Math.round(Number(desired));
    if (!Number.isFinite(height)) return;
    const bounds = wikiPopup.getBounds();
    const area = screen.getDisplayMatching(bounds).workArea;
    const next = Math.max(360, Math.min(area.height - 24, height));
    if (Math.abs(next - bounds.height) < 8) return;
    const y = Math.max(area.y + 8, Math.min(bounds.y, area.y + area.height - next - 8));
    wikiPopup.setBounds({ x: bounds.x, y, width: bounds.width, height: next });
  });

  ipcMain.handle('wiki:panel', async (_event, url, expect) => {
    try {
      return await readWikiPanel(String(url || ''), expect && typeof expect === 'object' ? expect : null);
    } catch (error) {
      return { error: String((error && error.message) || error || 'โหลดแผงไอเทมไม่สำเร็จ') };
    }
  });

  ipcMain.on('wiki:popup-pin', (_event, pinned) => {
    wikiPinned = Boolean(pinned);
    if (wikiPopup && !wikiPopup.isDestroyed()) {
      wikiPopup.setAlwaysOnTop(wikiPinned);
      wikiPopup.webContents.send('wiki:pin-state', wikiPinned);
    }
  });

  ipcMain.on('wiki:open-page', (_event, url) => {
    if (isWikiPageUrl(url)) openTool('wiki', url);
  });

  ipcMain.on('external:open', (_event, url) => {
    openExternalSafe(url);
  });

  ipcMain.on('update:check', () => {
    checkForUpdates();
  });

  ipcMain.on('update:install', () => {
    if (updateState.status !== 'downloaded') return;
    // ติดตั้งตอนปลอดภัย: หยุดบอทของแอปก่อน แล้วค่อยรีสตาร์ท (Session ยังอยู่หลังอัปเดต)
    try {
      if (botManager) botManager.emergencyStop();
    } catch {
      /* ignore */
    }
    appendLog('update.log', 'install requested — bots stopped, restarting');
    setImmediate(() => {
      try {
        autoUpdater.quitAndInstall(false, true);
      } catch (err) {
        setUpdate({ status: 'error', message: describeUpdateError(err) });
      }
    });
  });

}

/* ------------------------------------------------------------------ */
/* Lifecycle                                                           */
/* ------------------------------------------------------------------ */

function onReady() {
  app.setAppUserModelId('com.nightcamp.dual');
  appendLog('session.log', `start v${app.getVersion()} packaged=${app.isPackaged}`);
  discordPresence = new DiscordPresence({
    onStatus: (message) => appendLog('discord.log', message)
  });
  discordPresence.start();
  app.on('child-process-gone', (_event, details) => {
    const type = String((details && details.type) || 'unknown');
    const reason = String((details && details.reason) || 'unknown');
    appendLog('process.log', `child-process-gone type=${type} reason=${reason} exitCode=${details && details.exitCode}`);
    if (type !== 'GPU' || app.isQuitting) return;
    // GPU process ตาย = ภาพในจออาจค้าง/ดำ: สั่งวาดใหม่แล้วจัด View กลับเข้าที่
    setTimeout(() => {
      if (app.isQuitting) return;
      for (const slot of slots) {
        if (!slot) continue;
        try { if (slot.wc && !slot.wc.isDestroyed()) slot.wc.invalidate(); } catch { /* ignore */ }
        applySlotBounds(slot);
      }
      for (const entry of Object.values(toolViews)) {
        try { if (entry && entry.view && !entry.view.webContents.isDestroyed()) entry.view.webContents.invalidate(); } catch { /* ignore */ }
      }
      viewOrderSignature = '';
      reorderContentViews();
      appendLog('process.log', 'GPU process restarted: views re-attached');
    }, 1500);
  });
  updateState.version = app.getVersion();
  botManager = new BotManager({
    userDataPath: app.getPath('userData'),
    ocrDirectory: app.isPackaged ? path.join(process.resourcesPath, 'ocr') : path.join(__dirname, 'build', 'ocr'),
    loadWikiMaps: async () => {
      await loadWikiData();
      return getWikiMaps();
    },
    slots,
    onState: sendBotStateToWindows
  });
  registerIpc();
  globalShortcut.register('F9', () => {
    if (botManager) botManager.emergencyStop();
  });
  // ปิด Background Throttling ทันที (โหมดปลอดภัย) แม้ไม่โฟกัสหน้าต่างแอป
  globalShortcut.register('CommandOrControl+Alt+T', () => {
    setNightThrottle(false);
    sendToMain('night:emergency', { at: Date.now() });
  });
  registerExtraShortcuts();
  initUpdater();
  createMainWindow();
  initPowerMonitoring();
  startWatchdog();
  initTray();


  readClipboardText()
    .then((text) => {
      clipboardBaseline = text;
    })
    .catch(() => {});

  // เตรียมข้อมูลวิกิล่วงหน้า เพื่อให้ Ctrl+D ตอบสนองเร็ว
  setTimeout(() => {
    loadWikiData().catch(() => {
      /* เงียบไว้: จะลองโหลดใหม่เมื่อผู้ใช้ค้นหา */
    });
  }, 4000);
}

const hasSingleInstanceLock = app.requestSingleInstanceLock();

if (!hasSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    showMainWindow();
  });

  app.whenReady().then(onReady);

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
  });

  app.on('window-all-closed', () => {
    // ถ้าซ่อนลงถาดอยู่ ไม่ต้องออกจากโปรแกรม (เกมยังทำงาน)
    if (closeToTray && tray && !app.isQuitting) return;
    globalShortcut.unregisterAll();
    if (process.platform !== 'darwin') app.quit();
  });

  app.on('before-quit', () => {
    app.isQuitting = true;
    closeToTray = false;
    if (discordPresence) {
      discordPresence.stop();
      discordPresence = null;
    }
    clearInterval(watchdogTimer);
    watchdogTimer = null;
    if (powerSaveId !== null) {
      try {
        powerSaveBlocker.stop(powerSaveId);
      } catch {
        /* ignore */
      }
      powerSaveId = null;
    }
    try {
      globalShortcut.unregisterAll();
    } catch {
      /* ignore */
    }
    if (tray && !tray.isDestroyed()) {
      try {
        tray.destroy();
      } catch {
        /* ignore */
      }
      tray = null;
    }
  });
}
