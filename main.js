'use strict';

const path = require('node:path');
const {
  app,
  BrowserWindow,
  WebContentsView,
  ipcMain,
  session,
  shell,
  clipboard,
  screen
} = require('electron');
const { autoUpdater } = require('electron-updater');
const { searchWiki, loadWikiData, isKnownItemName, getWikiStatus } = require('./wiki-data');

/* ------------------------------------------------------------------ */
/* ค่าคงที่                                                            */
/* ------------------------------------------------------------------ */

const GAME_URL = 'https://play.nightcamp.app/';
const WIKI_URL = 'https://play.nightcamp.app/wiki/index.html';
const PLANNER_URL = 'https://zynnlolgaming.github.io/nightcamp-planner/';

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
let metricsTimer = null;

const slots = [];
const slotRects = [null, null];
const toolWindows = { wiki: null, planner: null };
let plannerPinned = false;

// Wiki lookup popup (Ctrl+D)
let wikiPopup = null;
let wikiPinned = true;
let lastSlotFocus = 0;
let wikiLookupSeq = 0;
let panelWindow = null;
let panelLoadChain = Promise.resolve();
const panelCache = new Map();
const PANEL_CACHE_TTL_MS = 10 * 60 * 1000;
let clipboardBaseline = null;
let lastAutoClipboard = '';
let wikiPendingLookup = { stage: 'ready', query: '', source: 'none' };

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
    sleepingSince: slot.sleepingSince || 0,
    error: slot.error
      ? { code: slot.error.code, description: slot.error.description, url: slot.error.url }
      : null
  };
}

function broadcastSlots() {
  sendToMain('slots:state', slots.filter(Boolean).map(slotSnapshot));
}

function createSlots() {
  for (let i = 0; i < SLOT_COUNT; i += 1) {
    createSlot(i);
  }
}

function createSlot(index, options = {}) {
  const partition = `persist:slot${index + 1}`;
  // session แยกกันจริง: cookie / localStorage / login ไม่ตีกันระหว่างสองจอ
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

  const wc = view.webContents;
  const slot = {
    index,
    partition,
    view,
    wc,
    sleeping: false,
    sleepingSince: 0,
    loading: true,
    attached: false,
    muted: Boolean(options.muted),
    error: null
  };
  slots[index] = slot;

  setSlotThrottling(slot, false);
  wireSlotEvents(slot);
  attachWikiShortcut(wc, () => index);
  loadGame(slot);
}

function setSlotThrottling(slot, throttled) {
  if (!slot || !slot.wc || slot.wc.isDestroyed()) return;
  if (typeof slot.wc.setBackgroundThrottling !== 'function') return;
  try {
    slot.wc.setBackgroundThrottling(Boolean(throttled));
  } catch {
    /* ไม่รองรับในเวอร์ชันนี้ */
  }
}

function wireSlotEvents(slot) {
  const wc = slot.wc;

  wc.on('focus', () => {
    lastSlotFocus = slot.index;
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
    slot.loading = false;
    slot.error = {
      code: details && details.reason ? details.reason : 'RENDER_GONE',
      description: 'โปรเซสของจอนี้หยุดทำงานกระทันหัน',
      url: GAME_URL
    };
    broadcastSlots();
  });

  wc.on('unresponsive', () => {
    slot.error = {
      code: 'UNRESPONSIVE',
      description: 'หน้าจอนี้ตอบสนองช้า อาจเกิดจากเน็ตหรือเครื่องหนัก',
      url: GAME_URL
    };
    broadcastSlots();
  });

  wc.on('responsive', () => {
    if (slot.error && slot.error.code === 'UNRESPONSIVE') {
      slot.error = null;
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
    if (slot.wc && !slot.wc.isDestroyed()) slot.wc.close();
  } catch {
    /* ignore */
  }
  slot.wc = null;
  slot.view = null;
}

function setSlotSleep(slot, sleeping) {
  if (!slot || slot.sleeping === Boolean(sleeping)) return;
  const index = slot.index;
  const muted = slot.muted;
  slot.sleeping = Boolean(sleeping);
  slot.sleepingSince = slot.sleeping ? Date.now() : 0;

  if (!slot.sleeping && (!slot.wc || slot.wc.isDestroyed())) {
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
  setSlotThrottling(slot, Boolean(slot.sleeping));
  applySlotBounds(slot);
  broadcastSlots();
}

function closeSlot(slot) {
  if (!slot) return;
  slot.sleeping = true;
  slot.sleepingSince = Date.now();
  applySlotAudio(slot);
  setSlotThrottling(slot, true);
  releaseSlotView(slot);
  broadcastSlots();
}

function applySlotBounds(slot) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const rect = slotRects[slot.index];
  const shouldShow =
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
      mainWindow.contentView.addChildView(slot.view);
      slot.attached = true;
    }
  } else if (slot.attached) {
    // ถอดออกจากหน้าต่าง = ซ่อนการเรนเดอร์ แต่ WebContents ยังทำงานและเชื่อมต่ออยู่
    mainWindow.contentView.removeChildView(slot.view);
    slot.attached = false;
  }
}

function destroySlots() {
  for (const slot of slots) {
    if (!slot) continue;
    try {
      if (slot.wc && !slot.wc.isDestroyed()) slot.wc.close();
    } catch {
      /* ignore */
    }
  }
  slots.length = 0;
}

/* ------------------------------------------------------------------ */
/* หน้าต่างหลัก                                                        */
/* ------------------------------------------------------------------ */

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

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  attachWikiShortcut(mainWindow.webContents, () => lastSlotFocus);

  mainWindow.webContents.on('did-finish-load', () => {
    broadcastSlots();
    sendMetrics();
    sendUpdateState();
    sendPinState();
  });

  mainWindow.on('closed', () => {
    closeWikiPopup();
    if (metricsTimer) {
      clearInterval(metricsTimer);
      metricsTimer = null;
    }
    destroySlots();
    for (const key of Object.keys(toolWindows)) {
      const win = toolWindows[key];
      if (win && !win.isDestroyed()) win.destroy();
      toolWindows[key] = null;
    }
    mainWindow = null;
  });

  createSlots();
  startMetricsLoop();
}

/* ------------------------------------------------------------------ */
/* RAM แบบเรียลไทม์                                                     */
/* ------------------------------------------------------------------ */

function startMetricsLoop() {
  if (metricsTimer) clearInterval(metricsTimer);
  sendMetrics();
  metricsTimer = setInterval(sendMetrics, 2000);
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

  const perSlot = slots.map((slot) => {
    if (!slot || !slot.wc || slot.wc.isDestroyed()) return 0;
    try {
      const pid = slot.wc.getOSProcessId();
      const entry = byPid.get(pid);
      const kb = (entry && entry.memory && entry.memory.workingSetSize) || 0;
      return Math.round(kb / 1024);
    } catch {
      return 0;
    }
  });

  sendToMain('metrics:state', {
    slots: perSlot,
    total: Math.round(totalKb / 1024),
    processes: metrics.length,
    at: Date.now()
  });
}

/* ------------------------------------------------------------------ */
/* หน้าต่างเครื่องมือ (Wiki / Build Planner)                            */
/* ------------------------------------------------------------------ */

function openTool(tool, targetUrl) {
  if (tool !== 'wiki' && tool !== 'planner') return;

  const existing = toolWindows[tool];
  if (existing && !existing.isDestroyed()) {
    if (tool === 'wiki' && isWikiPageUrl(targetUrl)) {
      existing.loadURL(targetUrl).catch(() => {
        /* หน้าโหลดไม่ขึ้น: หน้าต่างเดิมยังใช้งานได้ */
      });
    }
    existing.show();
    existing.focus();
    return;
  }

  const isPlanner = tool === 'planner';
  const destination = isPlanner
    ? PLANNER_URL
    : isWikiPageUrl(targetUrl)
      ? targetUrl
      : WIKI_URL;
  const win = new BrowserWindow({
    width: isPlanner ? 540 : 1180,
    height: isPlanner ? 860 : 840,
    minWidth: isPlanner ? 420 : 720,
    minHeight: 480,
    title: isPlanner ? 'NightCamp Build Planner' : 'NightCamp Wiki',
    backgroundColor: '#080a0f',
    autoHideMenuBar: true,
    alwaysOnTop: isPlanner ? plannerPinned : false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  win.setMenuBarVisibility(false);
  toolWindows[tool] = win;

  win.loadURL(destination).catch(() => {
    /* หน้าเว็บโหลดไม่ขึ้น: ปล่อยให้หน้าต่างแสดงหน้า error ของ Chromium */
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    openExternalSafe(url);
    return { action: 'deny' };
  });

  win.webContents.on('will-navigate', (event, url) => {
    if (!isHttpUrl(url)) event.preventDefault();
  });

  win.on('closed', () => {
    toolWindows[tool] = null;
    if (isPlanner && plannerPinned) {
      plannerPinned = false;
      sendPinState();
    }
  });
}

function setPlannerPinned(pinned) {
  plannerPinned = Boolean(pinned);
  const win = toolWindows.planner;
  if (win && !win.isDestroyed()) {
    win.setAlwaysOnTop(plannerPinned);
    if (plannerPinned) win.focus();
  }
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

function attachWikiShortcut(wc, getSlotIndex) {
  if (!wc || wc.isDestroyed()) return;
  wc.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown' || input.isAutoRepeat) return;
    const key = String(input.key || '').toLowerCase();
    if (
      (input.control || input.meta) &&
      !input.alt &&
      !input.shift &&
      (key === 'd' || input.code === 'KeyD')
    ) {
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
    wikiPopup.show();
    wikiPopup.focus();
  });

  wikiPopup.webContents.on('before-input-event', (event, input) => {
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

async function readWikiPanel(url, expect) {
  if (!isWikiPageUrl(url)) throw new Error('URL วิกิไม่ถูกต้อง');

  const cached = panelCache.get(url);
  if (cached && Date.now() - cached.at < PANEL_CACHE_TTL_MS) return cached.value;

  const expectedNames = [expect && expect.name, expect && expect.nameThai]
    .filter(Boolean)
    .map((name) => String(name).toLowerCase());
  const expectedId = expect && expect.id ? String(expect.id).split(':').pop() : '';
  const expectedIcon = expect && expect.icon ? String(expect.icon).split('/').pop() : '';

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
    for (let attempt = 0; attempt < 50; attempt += 1) {
      let found = null;
      try {
        found = await win.webContents.executeJavaScript(
        `(() => {
          const panel = ['#panel', '#info', '#mat', '#set']
            .map((selector) => document.querySelector(selector))
            .find((el) => el && el.innerHTML.trim());
          if (!panel) return null;
          const styles = Array.from(document.querySelectorAll('link[rel="stylesheet"]'))
            .map((link) => link.href)
            .filter(Boolean);
          const fonts = Array.from(
            document.querySelectorAll('link[href*="fonts.googleapis.com"], link[href*="fonts.gstatic.com"]')
          )
            .map((link) => link.href)
            .filter(Boolean);
          return {
            html: panel.outerHTML,
            styles,
            fonts,
            text: String(panel.innerText || panel.textContent || '').toLowerCase()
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
      await new Promise((resolve) => setTimeout(resolve, 200));
    }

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
  const firstLine = (value) => {
    const lines = String(value || '').split('\n');
    for (const line of lines) {
      const text = clean(line);
      if (text) return text;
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

  for (const doc of docs) {
    try {
      const hovered = Array.from(doc.querySelectorAll(':hover'));
      for (let i = hovered.length - 1; i >= 0; i -= 1) {
        const el = hovered[i];
        if (!el || el === doc.body || el === doc.documentElement) continue;
        const labelled = clean(
          el.getAttribute('aria-label') ||
            el.getAttribute('data-name') ||
            el.getAttribute('title') ||
            el.getAttribute('alt')
        );
        if (labelled && ok(labelled)) return { text: labelled, source: 'hover', candidates: [] };
        if (el.tagName === 'IMG' || el.tagName === 'CANVAS') continue;
        const tip = el.closest(tooltipSelectors);
        if (tip && visible(tip)) {
          const text = tipText(tip);
          if (text && ok(text) && text.split(' ').length <= 10) return { text, source: 'hover', candidates: [] };
        }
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
      return {
        text: String(result.text).slice(0, 80),
        source: result.source === 'selection' ? 'selection' : 'hover',
        details
      };
    }
    if (result && Array.isArray(result.candidates)) {
      for (const candidate of result.candidates.slice(0, 6)) {
        if (await isKnownItemName(candidate)) {
          return { text: String(candidate).slice(0, 80), source: 'hover', details };
        }
      }
      if (result.candidates.length) {
        return { text: String(result.candidates[0]).slice(0, 80), source: 'hover', details };
      }
    }
  } catch {
    /* อ่านหน้าเว็บไม่ได้ */
  }

  return { text: '', source: 'none' };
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
  ensureWikiPopup();

  const index = Number.isInteger(slotIndex) ? slotIndex : lastSlotFocus;
  const slot = slots[index] || slots[0] || null;
  const token = ++wikiLookupSeq;

  deliverWikiLookup({ stage: 'reading', token });

  let found = { text: '', source: 'none' };
  try {
    found = await collectLookupText(slot);
  } catch {
    /* ใช้ค่าเริ่มต้น */
  }

  if (token !== wikiLookupSeq) return;
  deliverWikiLookup({
    stage: 'ready',
    token,
    query: found.text,
    source: found.source,
    details: found.details || null,
    clipboardIgnored: Boolean(found.clipboardIgnored)
  });

  if (wikiPopup && !wikiPopup.isDestroyed()) {
    if (wikiPopup.isMinimized()) wikiPopup.restore();
    wikiPopup.show();
    wikiPopup.focus();
  }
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
    const pkg = require('./package.json');
    const publish = (pkg.build && pkg.build.publish && pkg.build.publish[0]) || {};
    return Boolean(publish.owner && publish.owner !== 'YOUR_GITHUB_USERNAME' && publish.repo);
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
    setUpdate({
      status: 'available',
      availableVersion: (info && info.version) || '',
      message: 'กำลังดาวน์โหลดเวอร์ชันใหม่ในเบื้องหลัง…',
      percent: 0
    });
  });

  autoUpdater.on('update-not-available', () => {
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
    setUpdate({
      status: 'downloaded',
      availableVersion: (info && info.version) || updateState.availableVersion,
      percent: 100,
      message: 'ดาวน์โหลดเสร็จแล้ว กดปุ่มเพื่อรีสตาร์ทและติดตั้ง'
    });
  });

  autoUpdater.on('error', (err) => {
    setUpdate({ status: 'error', message: describeUpdateError(err) });
  });

  // ตรวจสอบอัตโนมัติเมื่อเปิดโปรแกรม (เฉพาะเวอร์ชันที่ติดตั้งแล้ว)
  if (app.isPackaged && UPDATES_CONFIGURED) {
    setTimeout(() => {
      checkForUpdates();
    }, 8000);
  }
}

/* ------------------------------------------------------------------ */
/* IPC                                                                 */
/* ------------------------------------------------------------------ */

function registerIpc() {
  ipcMain.handle('app:initial', () => ({
    version: app.getVersion(),
    slots: slots.filter(Boolean).map(slotSnapshot),
    update: { ...updateState },
    pin: plannerPinned,
    urls: { game: GAME_URL, wiki: WIKI_URL, planner: PLANNER_URL }
  }));

  ipcMain.on('layout:update', (_event, rects) => {
    if (!Array.isArray(rects)) return;
    for (let i = 0; i < SLOT_COUNT; i += 1) {
      const raw = rects[i];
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
  });

  ipcMain.on('slot:action', (_event, payload) => {
    const index = payload && Number(payload.index);
    const slot = slots[index];
    if (!slot) return;
    const action = payload.action;

    if (action === 'reload' && !slot.sleeping) reloadSlot(slot);
    else if (action === 'mute' && !slot.sleeping) setSlotMuted(slot, !slot.muted);
    else if (action === 'sleep') setSlotSleep(slot, true);
    else if (action === 'wake') setSlotSleep(slot, false);
    else if (action === 'close') closeSlot(slot);
    else if (action === 'external') openExternalSafe(GAME_URL);
  });

  ipcMain.on('slots:sleep-all', (_event, sleeping) => {
    const next = Boolean(sleeping);
    for (const slot of slots) {
      if (slot) setSlotSleep(slot, next);
    }
  });

  ipcMain.on('tool:open', (_event, tool) => {
    openTool(tool);
  });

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
  updateState.version = app.getVersion();
  registerIpc();
  initUpdater();
  createMainWindow();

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
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  });

  app.whenReady().then(onReady);

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
