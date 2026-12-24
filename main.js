'use strict';
const path = require('node:path');
const fs = require('node:fs');
const { randomUUID } = require('node:crypto');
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
  webContents,
  dialog,
  safeStorage,
  protocol,
  net
} = require('electron');
// เปิด GC สำหรับเคลียร์แรมเมื่อจำเป็น (ต้องเรียกก่อน app ready)
app.commandLine.appendSwitch('js-flags', '--expose-gc');
// ป้องกัน Chromium ลดเฟรม/หยุดวาดเมื่อหน้าต่างถูกบังหรือถือว่าอยู่เบื้องหลัง (ทำให้เกมในแอปช้ากว่าเบราว์เซอร์)
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
const { pathToFileURL } = require('node:url');
const { autoUpdater } = require('electron-updater');
const { searchWiki, loadWikiData, isKnownItemName, getWikiStatus, getWikiMaps } = require('./wiki-data');
const { BotManager } = require('./bot');
const helperBridge = require('./helper-bridge');
const telemetryHost = require('./telemetry/host');
const discordRichPresence = require('./discord-rich-presence');
const { createLogger, createBatchLogger, createNightLogFilter } = require('./lib/logger');
const { loadBotToken, loadOcrKey } = require('./lib/shared-credentials');
const { parsePowerSaveText } = require('./lib/night-power');
const { parseUrl, isHttpUrl, isGameOrAuthUrl } = require('./lib/urls');
const { labelBuildCode } = require('./lib/build-export');

// Keep the npm-start test build separate from the installed app. Electron scopes its
// single-instance lock and session data to userData, so sharing it would focus the
// installed window instead of starting this test build.
if (!app.isPackaged) {
  app.setPath('userData', path.join(app.getPath('appData'), 'NightCamp Dual Test'));
}

/* ------------------------------------------------------------------ */
/* ค่าคงที่                                                            */
/* ------------------------------------------------------------------ */

// แผงเทเลเมทรีใช้ ES module จึงต้องเสิร์ฟผ่าน custom protocol (file:// โหลด module ไม่ได้)
protocol.registerSchemesAsPrivileged([
  { scheme: 'nc-telemetry', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } }
]);

const GAME_URL = 'https://play.nightcamp.app/';
const WIKI_URL = 'https://play.nightcamp.app/wiki/index.html';
const WIKI_LOREBOOK_URL = 'https://play.nightcamp.app/wiki/lorebook.html';
const PLANNER_URL = 'https://zynnlolgaming.github.io/nightcamp-planner/';
const MANUAL_URL = 'https://wikimer.pages.dev/';
const BUILD_LAB_URL = 'https://wikimer.pages.dev/lab/';
const TOOL_NAMES = ['wiki', 'planner', 'manual', 'help', 'telemetry', 'pricebook', 'lab', 'lab2', 'lab3'];

const SLOT_COUNT = 3;

/* ------------------------------------------------------------------ */
/* สถานะ                                                               */
/* ------------------------------------------------------------------ */

let mainWindow = null;
let snapPreviewWindow = null;
let snapPreviewLoaded = false;
let pendingSnapPreview = null;
let metricsTimer = null;
const slots = [];
const slotRects = Array(SLOT_COUNT).fill(null);
const slotHeaderRects = Array(SLOT_COUNT).fill(null);
const toolViews = { wiki: null, planner: null, manual: null, pricebook: null };
let activeWorkspace = 'games';
const toolRects = { wiki: null, planner: null, manual: null, pricebook: null };
const toolHeaderRects = { wiki: null, planner: null, manual: null, pricebook: null };
const visibleTools = { wiki: false, planner: false, manual: false, pricebook: false };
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

// สมุดราคาตลาด (อ่านเฉพาะข้อมูลที่เกมโหลดไว้แล้ว — ไม่ซื้อ/ขาย/กดปุ่มในเกม)
let pricebookWatch = null;
let pricebookLastSnapshot = null;
let lastSlotFocus = 0;
let wikiLookupSeq = 0;
let wikiNavigateSeq = 0;
let lastGameLookup = null;
let panelWindow = null;
let alertSoundWindow = null;
let telemetryPopoutWindow = null;
let processWindow = null;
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
// Night Mode: ลดการตื่นของ process หลักตอนเปิดข้ามคืน (ผู้ใช้ไม่ต้องดู RAM ถี่)
const METRICS_INTERVAL_NIGHT_MS = 30000;

// RAM ที่ถือว่าเริ่มสูง (MB ต่อโปรเซสของจอ) — ใช้เตือน ไม่ได้บังคับรีโหลด
const RAM_WARN_MB = 2600;

// บันทึกเหตุการณ์ของจอ/โปรเซสลงไฟล์ เพื่อย้อนดูสาเหตุจอดับ
const LOG_DIRECTORY = path.join(app.getPath('userData'), 'logs');
// ภาพถ่ายจอไว้ศึกษา: เก็บใน logs/snapshots แยกจอและเวลา จะได้จับคู่กับ log ได้ตรงเวลา
const SNAPSHOT_DIRECTORY = path.join(LOG_DIRECTORY, 'snapshots');
// จำกัดจำนวนไฟล์ภาพ ไม่ให้สะสมไม่จำกัด: เก็บเฉพาะภาพล่าสุดใหม่สุดต่อจอ
const SNAPSHOT_KEEP_PER_SLOT = 100;
const appendLog = createLogger(LOG_DIRECTORY);
// Night Mode: ข้อความ MR.Camp และ debug ถูกส่งถี่ทุกข้อความ/ทุกขั้น การเขียนไฟล์ทันทีทีละบรรทัด
// (mkdir + stat + append แบบซิงโครนัส) จะสะดุด process หลัก จึงเก็บรวมกลุ่มแล้วเขียนครั้งเดียว
// และกรองข้อความ MR.Camp ซ้ำ/ปกติที่ถี่ออก เหลือเฉพาะขั้นสำคัญกับบรรทัดที่ผิดพลาดไว้ตรวจอาการ
const nightLogBatch = createBatchLogger(LOG_DIRECTORY);
const nightHelperLogFilter = createNightLogFilter();

// เก็บ error ระดับ process ไว้ใน log แทนการเงียบหาย (ไม่ปิดแอป)
process.on('uncaughtException', (error) => {
  appendLog('process.log', `uncaughtException: ${(error && error.stack) || error}`);
});
process.on('unhandledRejection', (reason) => {
  appendLog('process.log', `unhandledRejection: ${(reason && reason.stack) || reason}`);
});

// ตรวจ index ที่รับจาก renderer ก่อนใช้ทุกครั้ง
function slotIndexFrom(value) {
  const index = Number(value);
  return Number.isInteger(index) && index >= 0 && index < slots.length ? index : null;
}

/* ---------------- ธีมสีของแอป ---------------- */
const { THEME_PRESETS, DEFAULT_THEME, isThemeName, themeScript } = require('./lib/theme');
const { writeJsonAtomic } = require('./lib/atomic');
const themeConfigPath = () => path.join(app.getPath('userData'), 'theme.json');
function loadThemeName() {
  try {
    const raw = JSON.parse(fs.readFileSync(themeConfigPath(), 'utf8'));
    return isThemeName(raw.name) ? raw.name : DEFAULT_THEME;
  } catch {
    return DEFAULT_THEME;
  }
}
function saveThemeName(name) {
  try {
    fs.mkdirSync(path.dirname(themeConfigPath()), { recursive: true });
    writeJsonAtomic(themeConfigPath(), { name });
  } catch { /* เขียนไม่ได้: ใช้ค่าในหน่วยความจำ */ }
}
let currentTheme = loadThemeName();
function applyThemeTo(target) {
  if (!target || target.isDestroyed()) return;
  let url = '';
  try { url = target.getURL ? target.getURL() : ''; } catch { url = ''; }
  // ฉีดเฉพาะหน้าของแอปที่โหลดจากไฟล์ในเครื่อง (main / slot header / tool / help / wiki)
  // ไม่ฉีดธีมลงหน้าเกม — เทเลเมทรีที่ฉีดเข้าเกมเป็น read-only และแยกส่วนกัน
  if (!url.startsWith('file://')) return;
  target.executeJavaScript(themeScript(currentTheme), true).catch((error) => {
    try { appendLog('session.log', `theme: apply failed: ${error && error.message}`); } catch { /* logging unavailable */ }
  });
}
function applyThemeEverywhere() {
  try {
    for (const target of webContents.getAllWebContents()) applyThemeTo(target);
  } catch { /* ignore */ }
}
function setTheme(name) {
  currentTheme = isThemeName(name) ? name : DEFAULT_THEME;
  saveThemeName(currentTheme);
  applyThemeEverywhere();
}
function themeMenuTemplate() {
  return THEME_PRESETS.map((preset) => ({
    label: preset.label,
    type: 'radio',
    checked: currentTheme === preset.id,
    click: () => setTheme(preset.id)
  }));
}
// ทุกหน้าต่าง/วิวที่สร้างใหม่ (รวม slot header และ tool) ได้ธีมเดียวกันอัตโนมัติ
app.on('web-contents-created', (_event, contents) => {
  contents.on('did-finish-load', () => applyThemeTo(contents));
});
const TOOL_IDLE_CLOSE_MS = 10 * 60 * 1000;
const toolIdleTimers = { wiki: null, planner: null, manual: null, pricebook: null };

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

function openExternalSafe(url) {
  if (!isHttpUrl(url)) return;
  shell.openExternal(url).catch(() => {
    /* เปิดลิงก์ไม่สำเร็จ: ไม่รบกวนผู้ใช้ */
  });
}

// ปุ่ม "ส่งบิลด์" บนแถบหัวจอ: รันตัวอ่านบิลด์ใน main world ของจอเกมนั้น
// แล้วเปิดห้องแล็บบิลด์ในเบราว์เซอร์ด้วยข้อมูลของตัวละครจอนั้น
let buildExportSource;
function readBuildExportSource() {
  if (typeof buildExportSource === 'string') return buildExportSource;
  try {
    buildExportSource = fs.readFileSync(path.join(__dirname, 'helper', 'farm-build-page.js'), 'utf8');
  } catch {
    buildExportSource = '';
  }
  return buildExportSource;
}

async function exportSlotBuild(slot, target = 'lab') {
  if (!slot || !slot.wc || slot.wc.isDestroyed()) return;
  if (slot.sleeping) {
    sendToMain('toast:inline', 'จอหลับอยู่ · ปลุกจอก่อนส่งบิลด์');
    return;
  }
    const source = readBuildExportSource();
  if (!source) {
    notifyUser('ส่งบิลด์ไม่สำเร็จ', 'ไม่พบสคริปต์อ่านข้อมูลบิลด์');
    sendToMain('toast:inline', 'ส่งบิลด์ไม่สำเร็จ · ไม่พบสคริปต์อ่านข้อมูลบิลด์');
    return;
  }
  const script = '(() => {\n'
    + 'try {' + source + '\n} catch (error) {}\n'
    + 'let result = null;\n'
    + 'const receive = event => { try { result = JSON.parse(event.detail); } catch {} };\n'
    + "document.addEventListener('nightcamp-helper:build-result', receive, { once: true });\n"
    + "document.dispatchEvent(new CustomEvent('nightcamp-helper:build-request'));\n"
    + "document.removeEventListener('nightcamp-helper:build-result', receive);\n"
    + 'return result;\n'
    + '})()';
  try {
    const result = await slot.wc.executeJavaScript(script, true);
    if (!result || !result.ok || !result.code) {
      const message = (result && result.message) || 'อ่านข้อมูลบิลด์ไม่ได้ · เข้าเกมด้วยตัวละครก่อน';
      appendLog('slots.log', `slot${slot.index + 1} build export: ${message}`);
      sendToMain('toast:inline', message);
      return;
    }
    // เติมชื่อจอลงในบิลด์ เพื่อให้ห้องแล็บแยกบิลด์แต่ละจอเข้า A/B ไม่เขียนทับกัน
    const code = labelBuildCode(result.code, slot.index);
    const url = BUILD_LAB_URL + '#m=' + code;
    if (target === 'wiki') {
      // ภายนอก: เปิดห้องแล็บ wikimer ในเบราว์เซอร์ (ไม่ทับแท็บ wiki ที่ใช้ดูวิกิ)
      openExternalSafe(url);
    } else {
      const labSlots = ['lab', 'lab2', 'lab3'];
      const labTool = labSlots[Math.max(0, Math.min(labSlots.length - 1, Number(slot.index) || 0))] || 'lab';
      openTool(labTool, url);
    }
    appendLog('slots.log', `slot${slot.index + 1} build export (${target}): ${result.name || ''}`);
        sendToMain('toast:inline', (target === 'wiki' ? 'ส่งบิลด์ออกภายนอก' : 'ส่งบิลด์เข้าห้องแล็บ')
      + (result.name ? ' · ' + result.name : '') + ' แล้ว');
  } catch (error) {
    appendLog('slots.log', `slot${slot.index + 1} build export failed: ${error && error.message}`);
    sendToMain('toast:inline', 'ส่งบิลด์ไม่สำเร็จ · ลองรีเฟรชจอเกม');
  }
}

// ส่งบิลด์ที่ดึงจากเกม (buildFull) เข้าแผงเทเลเมทรีในแอป เพื่อให้หน้าแล็บใช้จำลองบิลด์
function forwardLabGrab(pack, tabId, auto) {
  try {
    const telViews = [toolViews.telemetry?.view, telemetryPopoutWindow].filter(Boolean);
    for (const v of telViews) {
      if (v.webContents && !v.webContents.isDestroyed()) {
        v.webContents.send('telemetry:panel:msg', { type: 'labBuild', tabId, pack, auto: !!auto });
      }
    }
  } catch (err) {
    appendLog('metrics.log', `labBuild forward failed: ${(err && err.message) || err}`);
  }
}

// ดึงบิลด์ทุกอย่างจากเกม (เสื้อผ้าที่สวม การ์ด สกิล รูน บอร์ด เรลิก สเตตัส) เข้าหน้าแล็บในแอป
async function grabSlotBuild(slot, auto) {
  if (!slot || !slot.wc || slot.wc.isDestroyed()) return;
  if (slot.sleeping) {
    sendToMain('toast:inline', 'จอหลับอยู่ · ปลุกจอก่อนดึงบิลด์');
    return;
  }
  const source = readBuildExportSource();
  if (!source) {
    sendToMain('toast:inline', 'ดึงบิลด์ไม่สำเร็จ · ไม่พบสคริปต์อ่านข้อมูลบิลด์');
    return;
  }
  const script = '(() => {\n'
    + 'try {' + source + '\n} catch (error) {}\n'
    + 'let result = null;\n'
    + 'const receive = event => { try { result = JSON.parse(event.detail); } catch {} };\n'
    + "document.addEventListener('nightcamp-helper:build-result', receive, { once: true });\n"
    + "document.dispatchEvent(new CustomEvent('nightcamp-helper:build-request'));\n"
    + "document.removeEventListener('nightcamp-helper:build-result', receive);\n"
    + 'return result;\n'
    + '})()';
  try {
    const result = await slot.wc.executeJavaScript(script, true);
    if (!result || !result.ok || !result.code) {
      const message = (result && result.message) || 'อ่านข้อมูลบิลด์ไม่ได้ · เข้าเกมด้วยตัวละครก่อน';
      appendLog('slots.log', `slot${slot.index + 1} build grab: ${message}`);
      sendToMain('toast:inline', message);
      return;
    }
    let pack = null;
    try { pack = JSON.parse(Buffer.from(result.code, 'base64url').toString('utf8')); } catch { pack = null; }
    if (!pack || !pack.buildFull) {
      sendToMain('toast:inline', 'ดึงบิลด์ไม่สำเร็จ · อ่านข้อมูลไม่ครบ');
      return;
    }
    forwardLabGrab(pack, slot.index, auto);
    appendLog('slots.log', `slot${slot.index + 1} build grab: ${result.name || ''}`);
    sendToMain('toast:inline', `ดึงบิลด์จากเกมแล้ว${result.name ? ' · ' + result.name : ''}`);
  } catch (error) {
    appendLog('slots.log', `slot${slot.index + 1} build grab failed: ${error && error.message}`);
    sendToMain('toast:inline', 'ดึงบิลด์ไม่สำเร็จ · ลองรีเฟรชจอเกม');
  }
}

/* ------------------------------------------------------------------ */
/* จอเกมสูงสุด 3 จอ (แยก Session)                                      */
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
    ramOwn: slot.ramOwn || 0,
    ramShared: slot.ramShared || 0,
    cpu: slot.cpu || 0,
    throttled: Boolean(slot && slot.throttled),
    helperRunning: Boolean(slot.helperRunning),
    helperEnabled: Boolean(slot.helperEnabled),
    helperMessage: slot.helperMessage || '',
    helperDebug: slot.helperDebug || '',
    helperHistory: Array.isArray(slot.helperHistory) ? slot.helperHistory.slice(0, 3) : [],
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
      helperActive: slots.some((slot) => slot && !slot.sleeping && slot.helperRunning),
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
  try { updateDiscordPresence(); } catch { /* ignore */ }
}

const { buildPresence, clipText } = require('./lib/presence');

// เวลาเริ่มเปิดแอป (unix seconds) — ใช้เป็น timestamps.start ของ Rich Presence
// เพื่อให้ Discord นับเวลาต่อเนื่องยาว ๆ ไม่รีเซ็ตทุกครั้งที่อัปเดตสถานะ
const APP_START_MS = Math.floor(Date.now() / 1000);

let lastPresenceUpdate = 0;
let lastPresenceSig = '';
function updateDiscordPresence() {
  if (!discordRichPresence) return;
  if (loadNotifyConfig().richPresence === false) { try { discordRichPresence.stop(); } catch {} return; }
  if (!discordRichPresence.isReady()) {
    // ยังไม่ connect — พยายาม connect ถ้ามี client id
    if (gatewayApplicationId) discordRichPresence.connect(gatewayApplicationId);
    return;
  }
  // จอที่เปิดอยู่ทั้งหมด (รวมจอที่หลับ) — ใช้เป็นจำนวน 🖥️ ใน state
  const openSlots = slots.filter((s) => s && s.wc && !s.wc.isDestroyed() && !s.error);
  // จอที่ตื่นอยู่ — ใช้เลือกข้อมูล Hero/แมพที่จะแสดง
  const awakeSlots = openSlots.filter((s) => !s.sleeping);
  // Night Mode: ใช้จอที่เปิดอยู่แม้หลับ เพื่อให้ Discord ยังแสดงชื่อ + EXP
  const activeSlots = (nightState && nightState.active) ? openSlots : awakeSlots;
  const screenCount = openSlots.length;
  const telemetryTabs = (typeof telemetryHost.tabsSnapshot === 'function') ? telemetryHost.tabsSnapshot() : [];
  const tabById = new Map(telemetryTabs.map((t) => [t.tabId, t]));
  const presence = buildPresence({
    activeSlots,
    tabById,
    slotHero: (index) => ((typeof telemetryHost.slotHero === 'function') ? telemetryHost.slotHero(index) : null),
    version: app.getVersion(),
    nightActive: Boolean(nightState && nightState.active),
    screenCount
  });
  const now = Date.now();
  if (presence.sig === lastPresenceSig && now - lastPresenceUpdate < 15000) return;
  lastPresenceSig = presence.sig;
  lastPresenceUpdate = now;
  const activity = {
    details: clipText(presence.details),
    state: clipText(presence.state),
    largeImageKey: 'nc_test_logo',
    smallImageKey: presence.smallImageKey,
    smallImageText: clipText(presence.state),
    largeImageText: clipText(presence.largeImageText),
    timestamps: { start: APP_START_MS }
  };
  discordRichPresence.setActivity(activity);
}

function createSlots() {
  // เริ่มด้วยจอแรกเท่านั้น — จอ 2/3 จะถูกสร้างเมื่อผู้ใช้กดเปิดจริง
  // ลด RAM/GPU อย่างมากบนเครื่องที่ไม่มีการ์ดจอ เพราะไม่ต้องโหลด WebGL 3 ตัวพร้อมกัน
  createSlot(0);
}

function createSlot(index, options = {}) {
  const partition = `persist:slot${index + 1}`;
  // แต่ละจอมี session แยกกัน: cookie / localStorage / login ไม่ปะปนกัน
  const slotSession = session.fromPartition(partition, { cache: true });
  // ตัวช่วย Night Camp: ผูก nightcamp:// ให้ session ของจอนี้ก่อนโหลดเกม
  helperBridge.registerSession(slotSession);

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
      preload: path.join(__dirname, 'telemetry', 'game-preload.js'),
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
  // เปิด DevTools อัตโนมัติเฉพาะเมื่อมี --devtools (ไม่เปิดเองตอน dev ปกติ)
  if (process.argv.includes('--devtools')) {
    wc.openDevTools({ mode: 'detach' });
  }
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
    helperRunning: false,
    helperGameAuto: false,
    helperEnabled: false,
    helperPrompt: false,
    helperInject: null,
    helperMessage: '',
    helperDebug: '',
    helperHistory: [],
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

  setSlotThrottling(slot);
  applySlotAudio(slot);
  wireSlotEvents(slot);
  // เทเลเมทรี: ฉีด hook แบบ read-only เข้า MAIN world ของหน้าเกม (เฉพาะหน้านี้)
  // ฉีดตอน dom-ready เพื่อไม่ผูกกับข้อจำกัดของ preload แบบ sandbox
  let telemetryHookInjected = false;
  wc.on('dom-ready', () => {
    if (wc.isDestroyed() || telemetryHookInjected) return;
    telemetryHookInjected = true;
    wc.executeJavaScript(telemetryHost.hookSourceText(), true).then(() => {
      // ฉีด lab measurement hook (bookmarklet ที่ดัดแปลงให้ทำงานในแอป)
      // รอให้เกมโหลด NC object ก่อน (retry 3 ครั้ง)
      const injectLab = (attempt) => {
        if (wc.isDestroyed()) return;
        wc.executeJavaScript('window.NC && window.NC.Online && window.NC.Online.snap && window.NC.Online.snap.self ? true : false', true)
          .then((ready) => {
            if (ready) {
              wc.executeJavaScript(telemetryHost.labHookSourceText(), true).catch((err) => {
                appendLog('metrics.log', `lab hook inject failed slot${index + 1}: ${(err && err.message) || err}`);
              });
            } else if (attempt < 3) {
              setTimeout(() => injectLab(attempt + 1), 2000);
            } else {
              // inject anyway — bookmarklet will show alert if not ready
              wc.executeJavaScript(telemetryHost.labHookSourceText(), true).catch((err) => {
                appendLog('metrics.log', `lab hook inject failed slot${index + 1}: ${(err && err.message) || err}`);
              });
            }
          })
          .catch(() => {
            if (attempt < 3) setTimeout(() => injectLab(attempt + 1), 2000);
          });
      };
      setTimeout(() => injectLab(0), 1000);
      // Discord Rich Presence ต้องใช้ข้อมูลเทเลเมทรี — เปิดเก็บให้อัตโนมัติเมื่อผู้ใช้ไม่ได้ปิด RP
      if (loadNotifyConfig().richPresence === false) {
        appendLog('metrics.log', `telemetry autoStart skipped slot${index + 1}: rich presence off`);
        return;
      }
      appendLog('metrics.log', `telemetry autoStart slot${index + 1}`);
      if (typeof telemetryHost.autoStart === 'function') telemetryHost.autoStart(index);
    }).catch((error) => {
      appendLog('metrics.log', `telemetry hook inject failed slot${index + 1}: ${(error && error.message) || error}`);
    });
  });
  // เทเลเมทรี: หน้าเกมโหลดใหม่ = กลับสู่สแตนด์บาย ไม่ค้างสถิติเดิม
  wc.on('did-navigate', () => {
    telemetryHookInjected = false;
    telemetryHost.resetSlot(index);
  });
  attachWikiShortcut(wc, () => index);
  slot.helperInject = helperBridge.attach(wc, {
    enabled: () => Boolean(slot.helperEnabled),
    // ถ่ายจอเฉพาะตอนรันทดสอบบนเครื่องนี้ (npm start) ตัวปล่อยจริงปิดสนิทตั้งแต่ก่อนฉีดตัวช่วย
    snapshotDisabled: app.isPackaged,
    // อ่านค่าสดทุกครั้งที่ฉีดตัวช่วย: ถ้าเปิด Night Mode ไว้ก่อน ธงใน isolated world จะตรงตั้งแต่ก่อน mount
    nightMode: () => Boolean(nightState.active),
  });
  loadGame(slot);
}

function setSlotThrottling(slot) {
  if (!slot || !slot.wc || slot.wc.isDestroyed()) return;
  if (typeof slot.wc.setBackgroundThrottling !== 'function') return;
  // หลับ/Night Mode ลดงานเบื้องหลังได้ตามปกติ แต่ถ้า MR.Camp เปิดไว้ในจอนี้
  // ต้องไม่ throttle WebContents ของเกม ไม่งั้น timer ของตัวช่วยจะตื่นช้าและงานพลาดง่าย
  // ยึด helperEnabled ที่ตั้งไว้ก่อนฉีดตัวช่วย: ค้าค่านี้ไม่ขึ้นกับข้อความ running/stopped ที่มาถึงช้าหรือไม่มา
  // Night Mode + MR.Camp: throttle เฉพาะช่วงที่เกม AUTO ฟาร์มอยู่เท่านั้น
  // นอกช่วงนั้น (วาร์ปกลับค่าย ซื้อ ซ่อม ขาย เลือดต่ำ ยาหมด กระเป๋าหนัก) ปิดทันทีด้วย helperGameAuto
  const nightAutoThrottle = Boolean(slot.helperEnabled && slot.helperGameAuto &&
    nightState.active && nightState.throttle);
  const value = nightAutoThrottle ? true
    : slot.helperEnabled ? false
      : Boolean(slot.sleeping || (nightState.active && nightState.throttle));
  const changed = Boolean(slot.throttled) !== value;
  try {
    slot.wc.setBackgroundThrottling(value);
    slot.throttled = value;
  } catch {
    /* ไม่รองรับในเวอร์ชันนี้ */
  }
  // บันทึกเฉพาะตอน Night Mode เปิดและสถานะเปลี่ยน เพื่อตรวจว่าตอนวาร์ป/ฝาก throttle เปิดหรือปิดอยู่
  if (changed && nightState.active) {
    appendLog('slots.log', `slot${slot.index + 1} throttle ${value ? 'on' : 'off'} helperEnabled=${Boolean(slot.helperEnabled)} helperGameAuto=${Boolean(slot.helperGameAuto)} nightThrottle=${Boolean(nightState.throttle)} sleeping=${Boolean(slot.sleeping)}`);
    // ป้าย throttle ในหน้า Night Mode ต้องเปลี่ยนทันที ไม่รอข้อความสถานะชุดถัดไป
    broadcastSlots();
  }
}

function applyThrottling() {
  for (const slot of slots) {
    setSlotThrottling(slot);
  }
}

function broadcastNight() {
  sendToMain('night:state', {
    ...nightState,
    metricsIntervalMs: currentMetricsIntervalMs(),
    powerScan: loadNightPowerConfig().scan,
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
  nightState.throttle = next;
  if (typeof telemetryHost.setNightMode === 'function') telemetryHost.setNightMode(next);
  // หลังตั้งสถานะกลางแล้ว ส่งค่าล่าสุดให้ตัวช่วยทุกจอ: farm.js จะหยุดเฉพาะอัปเดตหน้าต่างถี่ ไม่หยุดงานฟาร์ม
  for (const slot of slots) {
    if (slot) slot.helperInject?.setNightMode?.(next);
  }
  if (next) {
    // รวมโหมดหลับไว้ใน Night Mode: ปิดเสียงทุกจอ แต่จำค่าเดิมไว้คืนตอนปิดโหมด
    for (const slot of slots) {
      if (!slot) continue;
      slot.mutedBeforeNight = Boolean(slot.muted);
      slot.muted = true;
      applySlotAudio(slot);
    }
    hideSnapPreview();
    for (const name of TOOL_NAMES) closeToolView(name);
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
  // สลับรอบ RAM 10 วินาที <-> 30 วินาทีทันทีที่เปลี่ยนโหมด
  startMetricsLoop();
  broadcastNight();
  broadcastSlots();
  if (next) {
    startPowerSaveLoop();
    startNightStatsLoop();
  } else {
    stopPowerSaveLoop();
    stopNightStatsLoop();
    for (const slot of slots) {
      if (!slot) continue;
      slot.powerSave = null;
      slot.powerSaveAt = 0;
    }
  }
  broadcastPowerSave();
}

function setNightPowerScan(enabled) {
  const config = saveNightPowerConfig({ scan: Boolean(enabled) });
  if (nightState.active) {
    if (config.scan) startPowerSaveLoop();
    else stopPowerSaveLoop();
  }
  if (!config.scan) {
    for (const slot of slots) {
      if (!slot) continue;
      slot.powerSave = null;
      slot.powerSaveAt = 0;
    }
    broadcastPowerSave();
  }
  broadcastNight();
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

/* ------------------------------------------------------------------ */
/* โหมดประหยัดพลังงานในเกม (OCR เฉพาะตอน Night Mode)                    */
/* ------------------------------------------------------------------ */

// หน้าจอ "โหมดประหยัดพลังงาน" ของเกมจะขึ้นเองหลังฟาร์มไปสัก 2-3 นาที และแสดงเฉพาะ
// ผู้เล่นที่ตั้งค่าเกมเป็นโหมดมือถือ ถ้าอ่านไม่ได้ก็ไม่ต้องแสดงอะไร
// หน้าต่าง Night Mode จึงเหมือนเดิมทุกประการสำหรับคนที่ไม่ได้เปิดโหมดมือถือ
const POWER_SAVE_INTERVAL_MS = 300000; // สแกนซ้ำทุก 5 นาที (ยืดจาก 2 นาทีเพื่อลดภาระเครื่องตอนเปิดข้ามคืน)
const POWER_SAVE_FIRST_DELAY_MS = 6000; // เข้า Night Mode แล้วรอภาพนิ่งก่อนสแกนครั้งแรก
const POWER_SAVE_MIN_GAP_MS = 20000; // กันการกดสแกนซ้ำรัว ๆ
const POWER_SAVE_NOTIFY_COOLDOWN_MS = 10 * 60 * 1000;
const POWER_SAVE_SKIP_MS = 15 * 60 * 1000; // อ่านไม่เจอ 3 ครั้งติด = พักสแกน

let powerSaveTimer = null;
let powerSaveCursor = 0;
let powerSaveFirstTimer = null;

function powerSnapshot() {
  return slots.map((slot) => (slot
    ? { index: slot.index, data: slot.powerSave || null, at: slot.powerSaveAt || 0, busy: Boolean(slot.powerSaveBusy) }
    : null));
}

function broadcastPowerSave() {
  sendToMain('power:state', powerSnapshot());
}

// ภาพที่จับได้อาจว่างเปล่า (สีเดียวทั้งภาพ) ถ้า View ถูกซ่อนอยู่
function isBlankImage(image) {
  try {
    const bitmap = image.toBitmap();
    if (!bitmap || bitmap.length < 8) return true;
    let min = 255;
    let max = 0;
    const step = Math.max(4, Math.floor((bitmap.length / 4096) / 4) * 4);
    for (let offset = 0; offset + 2 < bitmap.length; offset += step) {
      const value = Math.max(bitmap[offset], bitmap[offset + 1], bitmap[offset + 2]);
      if (value < min) min = value;
      if (value > max) max = value;
      if (max - min > 24) return false;
    }
    return true;
  } catch {
    return false;
  }
}

// Night Mode ซ่อน View ไว้ (setVisible(false)) เฟรมที่ได้จึงเป็นภาพว่างหรือภาพค้าง
// วิธีแก้: ย้าย View ไปนอกหน้าต่างชั่วคราวแล้วบังคับวาดเฟรมใหม่ ผู้ใช้ยังไม่เห็นเกม
async function captureSlotImage(slot) {
  if (!slot || !slot.wc || slot.wc.isDestroyed()) return null;
  let image = null;
  try {
    image = await slot.wc.capturePage();
  } catch {
    image = null;
  }
  if (image && !isBlankImage(image)) return image;
  const view = slot.view;
  if (!view) return image;
  const rect = slotRects[slot.index];
  const width = Math.max(320, Math.round((rect && rect.width) || 1024));
  const height = Math.max(240, Math.round((rect && rect.height) || 720));
  const wasVisible = isViewVisible(view);
  let restore = null;
  try {
    restore = view.getBounds();
  } catch {
    restore = null;
  }
  try {
    if (!isViewInWindow(view)) attachChildView(view);
    view.setBounds({ x: -(width + 400), y: 0, width, height });
    view.setVisible(true);
    slot.wc.invalidate();
    await new Promise((resolve) => setTimeout(resolve, 450));
    image = await slot.wc.capturePage();
  } catch {
    image = null;
  } finally {
    try {
      view.setVisible(wasVisible);
    } catch {
      /* ไม่รองรับ setVisible */
    }
    if (restore) {
      try {
        view.setBounds(restore);
      } catch {
        /* ignore */
      }
    }
    applySlotBounds(slot);
  }
  return image;
}

function registerPowerSaveMiss(slot) {
  if (!slot) return;
  slot.powerSaveMisses = (slot.powerSaveMisses || 0) + 1;
  if (slot.powerSaveMisses >= 3) {
    slot.powerSaveMisses = 0;
    slot.powerSaveSkipUntil = Date.now() + POWER_SAVE_SKIP_MS;
    appendLog('slots.log', `slot${slot.index + 1} power-save: พักการสแกน ${Math.round(POWER_SAVE_SKIP_MS / 60000)} นาที (อ่านหน้าจอโหมดประหยัดพลังงานไม่ได้)`);
  }
}

function nightPowerConfigPath() {
  return path.join(app.getPath('userData'), 'night-power.json');
}

let nightPowerConfig = null;

// เก็บเฉพาะสวิตช์ OCR ของ Night Mode (ค่าเริ่มต้น = เปิด)
function loadNightPowerConfig() {
  if (nightPowerConfig) return nightPowerConfig;
  nightPowerConfig = { scan: true };
  try {
    const raw = JSON.parse(fs.readFileSync(nightPowerConfigPath(), 'utf8'));
    if (typeof raw.scan === 'boolean') nightPowerConfig.scan = raw.scan;
  } catch {
    /* ยังไม่เคยบันทึก */
  }
  return nightPowerConfig;
}

function saveNightPowerConfig(patch = {}) {
  const next = { ...loadNightPowerConfig() };
  if (typeof patch.scan === 'boolean') next.scan = patch.scan;
  nightPowerConfig = next;
  try {
    fs.mkdirSync(path.dirname(nightPowerConfigPath()), { recursive: true });
    writeJsonAtomic(nightPowerConfigPath(), { scan: next.scan });
  } catch {
    /* เขียนไฟล์ไม่ได้: ใช้ค่าในหน่วยความจำแทน */
  }
  return next;
}

async function refreshPowerSave(slot, options = {}) {
  const force = Boolean(options.force);
  if (!slot || !nightState.active || app.isQuitting) return null;
  if (!botManager || !slot.wc || slot.wc.isDestroyed() || slot.wc.isCrashed()) return null;
  // สวิตช์ "อ่านสถานะด้วย OCR" ในหน้า Night Mode: ปิด = ไม่จับภาพและไม่ OCR เลย
  if (!loadNightPowerConfig().scan) return null;
  // MR.Camp กำลังทำงาน = งด OCR อัตโนมัติชั่วคราว (ไม่แย่ง CPU/ภาพจอ)
  if (slots.some(other => other && other.helperRunning)) return null;
  if (slot.powerSaveBusy) return null;
  const now = Date.now();
  // อ่านไม่เจอติดกันหลายครั้ง (เช่นเกมยังไม่ได้ตั้งโหมดมือถือ) ให้พักสแกน 15 นาที
  // กันการ spawn Python ซ้ำทุก 2 นาทีโดยไม่ได้ข้อมูลอะไร — กดปุ่มเองยังบังคับอ่านได้
  if (!force && slot.powerSaveSkipUntil && now < slot.powerSaveSkipUntil) return null;
  if (!force && now - (slot.powerSaveAt || 0) < POWER_SAVE_MIN_GAP_MS) return null;
  slot.powerSaveBusy = true;
  broadcastPowerSave();
  try {
    const image = await captureSlotImage(slot);
    if (!image) return null;
    // เปิด OCR ออนไลน์ไว้: ลองอ่านด้วย API ก่อน ถ้าพลาดค่อยใช้ OCR ในเครื่อง
    let source = 'local';
    let result = null;
    if (loadOnlineOcrConfig().enabled) {
      const online = await runOnlineOcr(image.toPNG());
      if (online && online.ok) {
        result = online;
        source = 'online';
      } else if (online) {
        appendLog('power.log', `slot${slot.index + 1} online OCR: ${online.message} — ใช้ OCR ในเครื่องแทน`);
      }
    }
    if (!result) {
      // ใช้คิว OCR เดียวกับตัวช่วยฟาร์ม: Python จะรันทีละจอ ไม่กิน RAM พร้อมกัน
      result = await botManager.runLocalOcr(slot.index, image);
    }
    if (!result || !result.ok) {
      registerPowerSaveMiss(slot);
      appendLog('slots.log', `slot${slot.index + 1} power-save OCR: ${(result && result.message) || 'ไม่สำเร็จ'}`);
      return null;
    }
    let parsed = parsePowerSaveText(result.text, result.lines);
    // ถ้าออนไลน์อ่านได้ข้อความแต่แปลงค่าไม่ได้ ให้ลอง OCR ในเครื่องอีกทางก่อนยอมแพ้
    if (!parsed && source === 'online') {
      const localResult = await botManager.runLocalOcr(slot.index, image);
      if (localResult && localResult.ok) {
        const localParsed = parsePowerSaveText(localResult.text, localResult.lines);
        if (localParsed) {
          parsed = localParsed;
          result = localResult;
          source = 'local';
          appendLog('power.log', `slot${slot.index + 1} online OCR อ่านค่าไม่ได้ — ใช้ผลจาก OCR ในเครื่องแทน`);
        }
      }
    }
    // ชื่อตัวละคร: OCR สลับตัวพิมพ์ใหญ่-เล็กได้ (YasuoSoBig → YasuOSOBig)
    // ถ้าชื่อใหม่ตรงกับชื่อเดิมโดยไม่สนตัวพิมพ์ ให้คงรูปเดิมไว้
    if (parsed && parsed.name) {
      const previous = String(slot.powerName || '');
      const squish = (value) => String(value || '').toLowerCase().replace(/\s+/g, '');
      if (previous && squish(previous) === squish(parsed.name)) parsed.name = previous;
      else slot.powerName = parsed.name;
    }
    if (parsed) {
      parsed.engine = source;
      parsed.engineModel = source === 'online' ? String(result.model || '') : '';
    }
    slot.powerSave = parsed;
    slot.powerSaveAt = Date.now();
    if (parsed) {
      slot.powerSaveMisses = 0;
      slot.powerSaveSkipUntil = 0;
    } else {
      registerPowerSaveMiss(slot);
      appendLog('slots.log', `slot${slot.index + 1} power-save OCR: ไม่พบหน้าจอโหมดประหยัดพลังงาน`);
    }
    // log ข้อความ OCR ดิบไว้เทียบตอนค่าที่แสดงไม่ตรงกับในเกม
    appendLog('power.log', `slot${slot.index + 1} ${source} ${parsed ? 'ok' : 'miss'} name="${(parsed && parsed.name) || ''}" lv=${(parsed && parsed.level) || ''} stay="${(parsed && parsed.stayText) || ''}" auto="${(parsed && parsed.autoKind) || ''}" raw=${JSON.stringify(String(result.text || '').replace(/\s+/g, ' ').slice(0, 300))}`);
    if (parsed) maybeNotifyPowerSave(slot, parsed);
    return parsed;
  } finally {
    slot.powerSaveBusy = false;
    broadcastPowerSave();
  }
}

function startPowerSaveLoop() {
  stopPowerSaveLoop();
  if (!nightState.active || !loadNightPowerConfig().scan) return;
  // สลับสแกนทีละจอ: Python ถูก spawn ครั้งเดียวต่อรอบ (แต่ละครั้งกิน RAM ชั่วครู่)
  // จอที่ "หลับ" ยังอ่านได้ เพราะ WebContents/เกมยังทำงาน (แค่ไม่ถูกวาดบนจอ)
  powerSaveTimer = setInterval(() => {
    const live = slots.filter((slot) => slot && !slot.error && slot.wc && !slot.wc.isDestroyed());
    if (!live.length) return;
    const slot = live[powerSaveCursor % live.length];
    powerSaveCursor += 1;
    if (slot) refreshPowerSave(slot);
  }, POWER_SAVE_INTERVAL_MS);
  powerSaveFirstTimer = setTimeout(() => {
    for (const slot of slots) {
      if (slot && !slot.error) refreshPowerSave(slot, { force: true });
    }
  }, POWER_SAVE_FIRST_DELAY_MS);
}

function stopPowerSaveLoop() {
  if (powerSaveTimer) clearInterval(powerSaveTimer);
  if (powerSaveFirstTimer) clearTimeout(powerSaveFirstTimer);
  powerSaveTimer = null;
  powerSaveFirstTimer = null;
}

/* ------------------------------------------------------------------ */
/* สถิติย่อต่อจอสำหรับ์การ์ด Night Mode (จากเทเลเมทรี ไม่ต้อง OCR)         */
/* ------------------------------------------------------------------ */
let nightStatsTimer = null;
function pushNightStats() {
  if (!nightState.active) return;
  const payload = slots.filter(Boolean).map((slot) => {
    let stats = null;
    try {
      stats = (typeof telemetryHost.slotSnapshot === 'function') ? telemetryHost.slotSnapshot(slot.index) : null;
    } catch {
      stats = null;
    }
    return { index: slot.index, stats };
  });
  sendToMain('night:stats', { slots: payload });
}
function startNightStatsLoop() {
  stopNightStatsLoop();
  pushNightStats();
  nightStatsTimer = setInterval(pushNightStats, 4000);
}
function stopNightStatsLoop() {
  if (nightStatsTimer) clearInterval(nightStatsTimer);
  nightStatsTimer = null;
}

/* ------------------------------------------------------------------ */
/* แจ้งเตือน Discord ทาง DM เมื่อ AUTO ไม่ได้อยู่ในสถานะกำลังฟาร์ม        */
/* ------------------------------------------------------------------ */

let notifyConfig = null;

// token สำหรับเครื่องผู้พัฒนาเท่านั้น (env) — ตัวติดตั้งที่แจกไม่มี token ฝังอยู่
let sharedNotifyToken = null;
let sharedNotifyTokenLoaded = false;

function loadSharedNotifyToken() {
  if (sharedNotifyTokenLoaded) return sharedNotifyToken;
  sharedNotifyTokenLoaded = true;
  sharedNotifyToken = loadBotToken();
  return sharedNotifyToken;
}

function notifyTokenValue(config = loadNotifyConfig()) {
  return config.token || loadSharedNotifyToken();
}

/* ------------------------------------------------------------------ */
/* Discord Gateway: ทำให้บอทขึ้นสถานะออนไลน์ (REST ส่ง DM ไม่ทำให้ออนไลน์) */
/* ------------------------------------------------------------------ */

let gatewaySocket = null;
let gatewayHeartbeat = null;
let gatewayReconnect = null;
let gatewaySeq = null;
let gatewayOnline = false;
let gatewayStopped = false;
let gatewayApplicationId = '1576243950690242802'; // MarshmallowCamp Discord Application ID (public, ใช้ร่วมกับเพื่อน)

/* คำสั่ง slash ของบอท — ลงทะเบียนแบบ guild command ให้ขึ้นในโปรไฟล์บอททันที */
const DISCORD_COMMANDS = [
  { name: 'disid', description: 'บอก Discord User ID ของคุณ (เอาไปใส่ใน NightCamp Dual)', type: 1 },
  { name: 'help', description: 'วิธีตั้งค่าแจ้งเตือน DM ของ NightCamp Dual', type: 1 },
  { name: 'start', description: 'เริ่ม MR.Camp (เฉพาะเจ้าของแอป กดใน DM ของตัวเอง)', type: 1,
    options: [{ name: 'slot', description: 'เลขจอ 1-3 ว่างไว้ = ทุกจอที่เปิด MR.Camp', type: 4, required: false }] },
  { name: 'stop', description: 'หยุด MR.Camp (เฉพาะเจ้าของแอป กดใน DM ของตัวเอง)', type: 1,
    options: [{ name: 'slot', description: 'เลขจอ 1-3 ว่างไว้ = ทุกจอที่ MR.Camp กำลังทำงาน', type: 4, required: false }] },
  { name: 'status', description: 'ดูสถานะ MR.Camp แต่ละจอ (เฉพาะเจ้าของแอป กดใน DM ของตัวเอง)', type: 1 }
];

function discordRemoteHint(slotIndex) {
  const n = Number.isInteger(slotIndex) ? slotIndex + 1 : null;
  return n
    ? `กดปุ่มด้านล่างสั่งจอนี้ได้เลย: เริ่มจอ ${n} / หยุดจอ ${n} / สถานะจอ ${n} (หรือพิมพ์ start ${n} / stop ${n} / status ก็ได้)`
    : 'กดปุ่มด้านล่างสั่งโปรแกรมได้เลย: เริ่มทุกจอ / หยุดทุกจอ / ดูสถานะ (หรือพิมพ์ start / stop / status ก็ได้)';
}

function discordDmHelpText() {
  return [
    `**🎛️ NightCamp Dual** v${app.getVersion()}`,
    '──────────────────',
    '**กดปุ่มด้านล่างได้เลย** ไม่ต้องพิมพ์',
    '▶ เริ่มทุกจอ · ■ หยุดทุกจอ · 📺 สถานะทุกจอ',
    'ปุ่มแยกแต่ละจออยู่แถวบนเหนือปุ่มรวม',
    '',
    '*พิมพ์แทนก็ได้:* `start` `stop` `status`',
    '*เจาะจอ:* `start 1` ทีละจอ (เลข 1-3)'
  ].join('\n');
}

function discordCommandText(name, userId) {
  if (name === 'disid') {
    return [
      `🆔 Discord User ID ของคุณ: \`${userId || ''}\``,
      '',
      'เอาไปใส่ใน NightCamp Dual → เปิด Night Mode → กาง “แจ้งเตือน Discord” → ช่อง User ID → กดบันทึก',
      'แล้วกด “ทดสอบส่งข้อความ” เพื่อเช็กว่าบอททักได้จริง — ไม่ต้องเปิด Developer Mode ให้ยุ่งยาก'
    ].join('\n');
  }
  if (name === 'help') {
    return [
      `📖 NightCamp Dual v${app.getVersion()} — วิธีใช้`,
      '',
      '**/disid** — ขอ User ID ของคุณ เอาไปใส่ในช่อง “User ID” ของแอป',
      '**/help** — แสดงข้อความนี้',
      '**/start** [slot] — เริ่ม MR.Camp (เฉพาะเจ้าของแอป กดใน DM ของตัวเอง)',
      '**/stop** [slot] — หยุด MR.Camp (เฉพาะเจ้าของแอป กดใน DM ของตัวเอง)',
      '**/status** — ดูสถานะ MR.Camp แต่ละจอ (เฉพาะเจ้าของแอป กดใน DM ของตัวเอง)',
      '',
      'วิธีตั้งค่าแจ้งเตือน DM:',
      '1) เปิดแอป NightCamp Dual แล้วกด Night Mode',
      '2) กาง “แจ้งเตือน Discord เมื่อ AUTO ไม่ได้ฟาร์ม” แล้วเปิดสวิตช์',
      '3) ใส่ User ID ของคุณ (ใช้ /disid ขอได้) และ Bot Token ของคุณเอง',
      '   (สร้าง token ได้ที่ discord.com/developers → New Application → Bot)',
      '4) กด “บันทึก” แล้ว “ทดสอบส่งข้อความ”',
      '',
      'บอทจะ DM เมื่อสถานะ AUTO ไม่ใช่ “กำลังฟาร์ม”'
    ].join('\n');
  }
  return `ไม่รู้จักคำสั่ง /${name || ''} — ลอง /disid หรือ /help`;
}

async function discordBotFetch(method, endpoint, body, token) {
  const response = await fetch(`https://discord.com/api/v10${endpoint}`, {
    method,
    headers: { Authorization: `Bot ${token}`, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  if (!response.ok) throw new Error(`${method} ${endpoint} -> ${response.status}`);
  if (response.status === 204) return null;
  return response.json();
}

async function syncDiscordCommands() {
  const token = notifyTokenValue();
  if (!token || !gatewayApplicationId) return;
  let guilds = [];
  try {
    guilds = await discordBotFetch('GET', '/users/@me/guilds', undefined, token);
  } catch (error) {
    appendLog('session.log', `discord guild list failed: ${error.message}`);
    return;
  }
  for (const guild of guilds) {
    try {
      await discordBotFetch('PUT', `/applications/${gatewayApplicationId}/guilds/${guild.id}/commands`, DISCORD_COMMANDS, token);
      appendLog('session.log', `discord slash commands ready (${guild.name || guild.id})`);
    } catch (error) {
      appendLog('session.log', `discord slash commands failed (${guild.name || guild.id}): ${error.message}`);
    }
  }
}

/* ตอบแบบเห็นคนเดียว (ephemeral) — ถ้าเครื่อง/บริการอื่นตอบไปก่อน Discord จะปฏิเสธ ไม่มีข้อความซ้ำ */
async function answerDiscordInteraction(interaction) {
  const name = interaction.data && interaction.data.name;
  const user = (interaction.member && interaction.member.user) || interaction.user || {};
  if (name === 'disid') appendLog('session.log', `/disid used by ${user.id || 'unknown'}`);
  // คำสั่ง start/stop/status ต้องรอ MR.Camp ตอบ (สูงสุด 8 วิ) เกินเวลา 3 วิของ Discord:
  // ตอบรับแบบ defer ทันที แล้วส่งผลจริงเป็น followup ให้เจ้าของเห็นคนเดียวเหมือนเดิม
  if (DISCORD_REMOTE_ACTIONS.has(name)) {
    fetch(`https://discord.com/api/v10/interactions/${interaction.id}/${interaction.token}/callback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 5, data: { flags: 64 } })
    }).catch((error) => appendLog('session.log', `discord slash defer failed: ${error.message}`));
    let content;
    if (!isDiscordOwner(user.id)) {
      content = '⛔ คำสั่งนี้ใช้ได้เฉพาะเจ้าของแอป (User ID ที่บันทึกไว้ใน NightCamp Dual) เท่านั้น';
    } else {
      const opt = Array.isArray(interaction.data?.options) ? interaction.data.options.find((o) => o.name === 'slot') : null;
      const rawSlot = opt ? Number(opt.value) : NaN;
      const onlySlot = Number.isInteger(rawSlot) && rawSlot >= 1 && rawSlot <= 3 ? rawSlot - 1 : null;
      appendLog('session.log', `discord slash remote from owner: ${name}${onlySlot !== null ? ' slot' + (onlySlot + 1) : ''}`);
      content = await handleDiscordRemoteCommand(name, onlySlot);
    }
    try {
      const token = notifyTokenValue();
      if (token) {
        await fetch(`https://discord.com/api/v10/webhooks/${gatewayApplicationId}/${interaction.token}/messages/@original`, {
          method: 'PATCH',
          headers: { Authorization: `Bot ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ content: fitDiscordContent(content), flags: 64 })
        });
      }
    } catch (error) {
      appendLog('session.log', `discord slash followup failed: ${error.message}`);
    }
    return;
  }
  const content = discordCommandText(name, user.id);
  try {
    const response = await fetch(`https://discord.com/api/v10/interactions/${interaction.id}/${interaction.token}/callback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 4, data: { flags: 64, content: fitDiscordContent(content) } })
    });
    if (!response.ok) appendLog('session.log', `discord interaction reply ${response.status} (มีอีกเครื่องตอบไปก่อน)`);
  } catch (error) {
    appendLog('session.log', `discord interaction reply failed: ${error.message}`);
  }
}

/* ------------------------------------------------------------------ */
/* คำสั่งจาก Discord DM: start / stop / status (เฉพาะเจ้าของแอป)      */
/* ------------------------------------------------------------------ */

const DISCORD_REMOTE_ACTIONS = new Set(['start', 'stop', 'status']);
const discordRemotePending = new Map(); // requestId -> { slotIndex, resolve, timer }

// ปุ่มกดใน DM: custom_id รูปแบบ ncremote:<action>:<slot+1 หรือ all> เช่น ncremote:start:all, ncremote:stop:2
const DISCORD_REMOTE_BUTTON_PREFIX = 'ncremote:';

function discordRemoteButtonId(action, slotIndex) {
  if (!DISCORD_REMOTE_ACTIONS.has(action)) return null;
  const part = Number.isInteger(slotIndex) && slotIndex >= 0 && slotIndex <= 2 ? String(slotIndex + 1) : 'all';
  return `${DISCORD_REMOTE_BUTTON_PREFIX}${action}:${part}`;
}

function parseDiscordRemoteButton(customId) {
  const text = String(customId || '');
  if (!text.startsWith(DISCORD_REMOTE_BUTTON_PREFIX)) return null;
  const parts = text.split(':');
  const action = parts[1] || '';
  if (!DISCORD_REMOTE_ACTIONS.has(action)) return null;
  if (parts[2] === 'all') return { action, slot: null };
  const n = Number(parts[2]);
  if (!Number.isInteger(n) || n < 1 || n > 3) return null;
  return { action, slot: n - 1 };
}

function discordRemoteComponents(slotIndex) {
  const rows = [];
  const allRow = {
    type: 1,
    components: [
      { type: 2, style: 3, label: '▶ เริ่มทุกจอ', custom_id: discordRemoteButtonId('start', null) },
      { type: 2, style: 2, label: '📺 สถานะทุกจอ', custom_id: discordRemoteButtonId('status', null) },
      { type: 2, style: 4, label: '■ หยุดทุกจอ', custom_id: discordRemoteButtonId('stop', null) }
    ]
  };
  if (Number.isInteger(slotIndex) && slotIndex >= 0 && slotIndex <= 2) {
    const n = slotIndex + 1;
    rows.push({
      type: 1,
      components: [
        { type: 2, style: 3, label: `▶ เริ่มจอ ${n}`, custom_id: discordRemoteButtonId('start', slotIndex) },
        { type: 2, style: 2, label: `📺 สถานะจอ ${n}`, custom_id: discordRemoteButtonId('status', slotIndex) },
        { type: 2, style: 4, label: `■ หยุดจอ ${n}`, custom_id: discordRemoteButtonId('stop', slotIndex) }
      ]
    });
  }
  rows.push(allRow);
  return rows;
}

function discordOwnerId() {
  return String(loadNotifyConfig().userId || '').trim();
}

function isDiscordOwner(authorId) {
  const owner = discordOwnerId();
  return Boolean(owner && authorId && String(authorId) === owner);
}

function parseDiscordRemoteCommand(content) {
  const text = String(content || '').trim().toLowerCase();
  if (!text) return null;
  if (text === 'help' || text === '/help') return { action: 'help' };
  const parts = text.replace(/^\//, '').split(/\s+/).filter(Boolean);
  const action = parts[0];
  if (!DISCORD_REMOTE_ACTIONS.has(action)) return null;
  let slot = null;
  if (parts.length > 1) {
    const n = Number(parts[1]);
    if (!Number.isInteger(n) || n < 1 || n > 3) return { action, invalidSlot: true };
    slot = n - 1;
  }
  return { action, slot };
}

function shortDiscordDebug(line) {
  const text = String(line || '');
  if (!text) return '';
  const field = (k) => {
    const mm = text.match(new RegExp('\\b' + k + '=([^\\s]+)'));
    return mm ? mm[1] : '';
  };
  const phase = field('phase');
  const stage = field('stage') || (text.match(/MR\.Camp debug\s+\S+\s+(\S+)/)?.[1] || '');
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

function discordRemoteResultLine(slot, action, result) {
  const head = `🖥️ **จอ ${slot.index + 1}**`;
  const sleepTag = slot?.sleeping ? ' · 💤 จอหลับอยู่' : '';
  if (!result || typeof result !== 'object') return `${head} — ไม่ตอบกลับ${sleepTag}\n> อ่านสถานะจากจอนี้ไม่ได้ในตอนนี้`;
  if (action === 'status') {
    if (!result.ok) return `${head} — อ่านสถานะไม่ได้${sleepTag}\n> ${result.message || ''}`;
    const num = (v, suffix = '') => (typeof v === 'number' && Number.isFinite(v) ? `${v}${suffix}` : null);
    const line = (label, value) => (value === null || value === '' || value === undefined ? '' : `\n> ${label} ${value}`);
    const stateIcon = result.running ? '🟢 กำลังทำงาน' : '⚪ หยุดอยู่';
    const auto = result.auto === null || result.auto === undefined ? ' · AUTO อ่านไม่ได้' : result.auto ? ' · AUTO เปิด' : ' · AUTO ปิด';
    const modeNames = { farm: 'ฟาร์ม', mine: 'ขุดแร่', quest: 'เควส' };
    const runText = num(result.runSeconds, ' วินาที');
    const level = num(result.level);
    const jobLevel = num(result.jobLv);
    const levelText = [
      level !== null ? `Lv.${level}` : '',
      result.jobName && jobLevel !== null ? `${result.jobName} Lv.${jobLevel}` : jobLevel !== null ? `อาชีพ Lv.${jobLevel}` : ''
    ].filter(Boolean).join(' · ');
    const hpText = num(result.hpPct, '%');
    const chText = num(result.channel);
    const potText = (typeof result.pot1 === 'number' && typeof result.pot2 === 'number')
      ? `${result.pot1}/${result.pot2}` : null;
    const expText = num(result.expPct, '%');
    const coinsText = num(result.coins);
    const winText = Array.isArray(result.openWindows) && result.openWindows.length ? result.openWindows.join(', ') : '';
    const statusText = String(result.statusText || '').trim().slice(0, 200);
    // ข้อความล่าสุดจาก main มักซ้ำกับข้อความสถานะในจอ: โชว์เฉพาะเมื่อเนื้อหาต่างจริง
    const helperCore = String(slot?.helperMessage || '').replace(/^(กำลังทำงาน|หยุด)\s*·\s*/, '').trim();
    const helperLine = helperCore && helperCore !== statusText && !statusText.includes(helperCore) ? helperCore : '';
    // แถวเครื่องใต้หัวจอ เรียงตรงหน้า Night Mode: throttle · CPU · RAM
    // throttle อ่าน slot.throttled จริง ไม่ใช้ค่าตั้งค่า nightState.throttle
    const throttleText = slot?.throttled ? 'throttle เปิด' : 'throttle ปิด';
    const cpuVal = Number(slot?.cpu);
    const cpuText = Number.isFinite(cpuVal) && cpuVal > 0 ? cpuVal.toFixed(1).replace(/\.0$/, '') + '%' : '–';
    const ramVal = Math.round(Number(slot?.ram) || 0);
    const ramText = ramVal > 0 ? ramVal.toLocaleString('en-US') + ' MB' : '–';
    const machineLine = `> ⏱️ ${throttleText} · CPU ${cpuText} · RAM ${ramText}`;
    // log ล่าสุดแบบสั้นตรงหน้า Night Mode: ใช้ slot.helperDebug ชุดเดียวกับที่วาดใน Night Mode
    const debugLine = String(slot?.helperDebug || '');
    const shortDebug = debugLine ? shortDiscordDebug(debugLine) : '';
    const lines = [
      `${head} — ${stateIcon}${sleepTag}${auto}`,
      line('🎚️ เลเวล:', levelText),
      machineLine,
      line('🏃 รันมาแล้ว:', runText),
      line('🎛️ โหมด:', modeNames[result.mode] || (result.mode || '')),
      line('📍 โซนปัจจุบัน:', result.zone || ''),
      // แมพที่เลือกเท่ากับโซนปัจจุบันไม่ต้องโชว์ซ้ำ
      line('🎯 แมพที่เลือก:', result.mapSelected && result.mapSelected !== result.zone ? result.mapSelected : ''),
      line('📺 แชนแนล:', chText),
      line('❤️ เลือด:', hpText),
      [
        line('🎒 น้ำหนัก:', num(result.weightPct, '%')),
        line('🧪 ยา:', potText),
        line('✨ EXP:', expText),
        line('🪙 เหรียญ:', coinsText),
      ].filter(Boolean).join(''),
      line('🪟 หน้าต่างเปิด:', winText),
      line('🧭 ไปหาบอสอยู่:', result.bossTravel ? 'ใช่' : ''),
      // ข้อความสถานะล่าสุดจากตัวช่วยในจอ บอกขั้นที่ทำอยู่/สาเหตุที่หยุดล่าสุด
      line('💬', statusText),
      // ข้อความล่าสุดที่ main เห็น: แสดงเมื่อต่างจากข้อความสถานะในจอเท่านั้น
      line('🕒 ข้อความล่าสุด:', helperLine),
      // log ล่าสุดอยู่ท้ายสุดเหมือนหน้า Night Mode และตัดทิ้งก่อนเมื่อข้อความยาวเกิน
      line('📝 log ล่าสุด:', shortDebug),
    ].filter(Boolean).join('\n');
    // บรรทัดย่อยขึ้นต้นด้วยตัวตัดบรรทัดอยู่แล้ว ตัดบรรทัดว่างที่ join สร้างออก
    return lines.replace(/\n\n>/g, '\n>');
  }
  return `${head} — ${result.message || (result.ok ? 'รับคำสั่งแล้ว' : 'ทำไม่ได้')}`;
}

function formatDiscordRemoteReply(action, lines) {
  const titles = {
    start: '**▶ เริ่ม MR.Camp**',
    stop: '**■ หยุด MR.Camp**',
    status: '**📺 สถานะ MR.Camp**',
    help: '**🎛️ NightCamp Dual**',
    error: '**⚠️ NightCamp Dual**'
  };
  const head = titles[action] || titles.error;
  return [head, '──────────────────', ...lines].join('\n');
}

// ข้อความ Discord รับได้ 2000 ตัว ส่วนที่ส่งจริงตัดที่ 1900 ตัว
// ถ้า status 3 จอยาวเกิน ให้ตัดบรรทัดรายละเอียดทิ้งก่อนจากท้ายสุดที่ไม่สำคัญ
// ห้ามตัดชื่อจอและบรรทัดสถานะหลัก และห้ามตัดกลางบรรทัด
const DISCORD_CONTENT_LIMIT = 1900;
// ลำดับตัดทิ้งก่อน: ข้อความล่าสุดซ้ำ, สถานะยาว, หน้าต่าง, ไปหาบอส, เหรียญ, EXP, ยา, แชนแนล, เลือด, น้ำหนัก
const DISCORD_DROP_PREFIXES = ['> 📝', '> 🕒', '> 💬', '> 🪟', '> 🧭', '> 🪙', '> ✨', '> 🧪', '> 📺', '> ❤️', '> 🎒'];
function fitDiscordContent(text) {
  let out = String(text || '');
  if (out.length <= DISCORD_CONTENT_LIMIT) return out;
  const rows = out.split('\n');
  for (const prefix of DISCORD_DROP_PREFIXES) {
    rows.forEach((row, index) => {
      if (row && row.startsWith(prefix)) rows[index] = null;
    });
    out = rows.filter(Boolean).join('\n');
    if (out.length <= DISCORD_CONTENT_LIMIT) return out;
  }
  // เหลือเฉพาะบรรทัดหลักแล้วยังเกิน: ตัดท้ายทั้งบรรทัดจากท้ายสุด ห้ามตัดชื่อจอแถวแรกของแต่ละจอ
  const kept = [];
  let total = 0;
  for (const row of out.split('\n')) {
    const need = kept.length ? row.length + 1 : row.length;
    if (row.startsWith('🖥️') || total + need <= DISCORD_CONTENT_LIMIT) {
      kept.push(row);
      total += need;
    }
  }
  out = kept.join('\n');
  if (out.length <= DISCORD_CONTENT_LIMIT) return out;
  // กรณีสุดโต่งบรรทัดหลักยาวเอง: หั่นที่ขอบบรรทัดสุดท้ายพอดีแบบไม่ตัดกลางคำของบรรทัดนั้น
  const cut = out.slice(0, DISCORD_CONTENT_LIMIT);
  const lastBreak = cut.lastIndexOf('\n');
  return lastBreak > 0 ? cut.slice(0, lastBreak) : cut;
}

/* ข้อความสั่งงานล่าสุดใน DM: เก็บ ID ไว้ลบข้อความเก่าทิ้ง เหลือข้อความเดียวที่กดปุ่มได้ */
let discordRemoteLastMessage = null;
let discordRemoteCleanupChain = Promise.resolve();
let discordLegacySweepDone = false;
let discordLegacySweeping = false;
let discordLegacySwept = false;

// ข้อความสั่งงานของบอทเองเท่านั้น: มีปุ่ม ncremote หัวข้อ NightCamp หรือรูปแบบข้อความสั่งงาน
// ข้อความสั่งงานรุ่นแรกไม่มีปุ่มและไม่มีคำว่า NightCamp เลยต้องจับหัวข้อเริ่ม/หยุด/สถานะ เส้นคั่น และประโยคปุ่มด้านล่างด้วย
// ข้อความอื่นของบอทและข้อความผู้ใช้ไม่ลบ
function isDiscordRemoteCommandMessage(message) {
  if (!message || !message.author || message.author.bot !== true) return false;
  const content = String(message.content || '');
  if (/NightCamp Dual/.test(content)) return true;
  if (content.includes('──────────────────')) return true;
  if (/\*\*(▶ เริ่ม MR\.Camp|■ หยุด MR\.Camp|📺 สถานะ MR\.Camp)/.test(content)) return true;
  if (content.includes('กดปุ่มด้านล่างสั่ง')) return true;
  if (/MR\.Camp หยุด:/.test(content) || /— AUTO:/.test(content)) return true;
  if (content.includes('🖥️ **จอ')) return true;
  const raw = JSON.stringify(message.components || []);
  return raw.includes('ncremote:');
}

function discordRemoteStatePath() {
  return path.join(app.getPath('userData'), 'discord-remote-state.json');
}

function loadDiscordRemoteState() {
  try {
    const raw = JSON.parse(fs.readFileSync(discordRemoteStatePath(), 'utf8'));
    if (raw && raw.legacySwept === true) discordLegacySwept = true;
    if (raw && typeof raw.channelId === 'string' && typeof raw.messageId === 'string') {
      discordRemoteLastMessage = { channelId: raw.channelId, messageId: raw.messageId };
    }
  } catch { /* ยังไม่เคยสั่งงาน */ }
}

function saveDiscordRemoteState() {
  if (!discordRemoteLastMessage) return;
  // เก็บ legacySwept ไว้ด้วย กันรอบบันทึก ID ข้อความใหม่ทับธงกวาดข้อความเก่าทิ้ง
  const next = { ...discordRemoteLastMessage, ...(discordLegacySwept ? { legacySwept: true } : {}) };
  try { writeJsonAtomic(discordRemoteStatePath(), next); } catch { /* ignore */ }
}

async function discordBotDeleteMessage(channelId, messageId) {
  const token = notifyTokenValue();
  if (!token || !channelId || !messageId) return false;
  // Discord จำกัดจังหวะลบ (429) ตอนไล่ลบหลายข้อความ: รอตาม retry_after แล้วลองใหม่ ไม่ใช่ทิ้งทันที
  for (let attempt = 0; attempt < 4; attempt += 1) {
    try {
      const response = await fetch(`https://discord.com/api/v10/channels/${channelId}/messages/${messageId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bot ${token}` }
      });
      if (response.ok) return true;
      if (response.status === 429 && attempt < 3) {
        let retryAfter = 1;
        try { const data = await response.json(); retryAfter = Number(data.retry_after) || 1; } catch { /* ignore */ }
        const waitMs = Math.min(Math.max(retryAfter * 1000, 300), 15000);
        await new Promise((resolve) => setTimeout(resolve, waitMs));
        continue;
      }
      appendLog('session.log', `discord delete old command message failed: ${response.status}`);
      return false;
    } catch (error) {
      if (attempt < 3) {
        await new Promise((resolve) => setTimeout(resolve, 500));
        continue;
      }
      appendLog('session.log', `discord delete old command message failed: ${error.message}`);
      return false;
    }
  }
  return false;
}

// ลบข้อความสั่งงานก่อนหน้า: ต้องเรียกก่อนบันทึก ID ข้อความใหม่ทับ
// (เดิมบันทึกทับก่อน ตัวลบเลยเห็น ID เก่า = ID ใหม่ และไม่ลบอะไรเลย)
function discordRemoteCleanupPrevious(channelId, keepMessageId) {
  const previous = discordRemoteLastMessage;
  if (!previous || previous.channelId !== channelId || previous.messageId === keepMessageId) return Promise.resolve();
  const stale = { ...previous };
  discordRemoteCleanupChain = discordRemoteCleanupChain.then(() => discordBotDeleteMessage(stale.channelId, stale.messageId)).catch(() => {});
  return discordRemoteCleanupChain;
}

function discordRemoteRemember(channelId, messageId) {
  if (!channelId || !messageId) return;
  discordRemoteLastMessage = { channelId: String(channelId), messageId: String(messageId) };
  saveDiscordRemoteState();
}

// ลบข้อความสั่งงานค้างจากก่อนแก้: ดึงประวัติ DM (สูงสุด 4 หน้า x 100) แล้วลบเฉพาะข้อความสั่งงานของบอทเอง
// เรียกครั้งเดียวต่อรอบเปิดโปรแกรม และหลังลบเสร็จค่อยจำ ID เลิกทำ flag ใน state file
async function discordSweepLegacyCommandMessages() {
  if (discordLegacySweepDone || discordLegacySweeping) return;
  discordLegacySweeping = true;
  try {
    const config = loadNotifyConfig();
    const token = notifyTokenValue(config);
    if (!token || !config.userId) return;
    let state = {};
    try { state = JSON.parse(fs.readFileSync(discordRemoteStatePath(), 'utf8')); } catch { /* ยังไม่มีไฟล์ */ }
    if (state && state.legacySwept === true && discordLegacySwept) return;
    const channelResponse = await fetch('https://discord.com/api/v10/users/@me/channels', {
      method: 'POST',
      headers: { Authorization: `Bot ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ recipient_id: config.userId })
    });
    if (!channelResponse.ok) return;
    const channel = await channelResponse.json();
    if (!channel || !channel.id) return;
    let deleted = 0;
    let before = null;
    let pages = 0;
    for (; pages < 4; pages += 1) {
      const query = before ? `?limit=100&before=${encodeURIComponent(before)}` : '?limit=100';
      const response = await fetch(`https://discord.com/api/v10/channels/${channel.id}/messages${query}`, {
        headers: { Authorization: `Bot ${token}` }
      });
      if (!response.ok) break;
      const batch = await response.json();
      if (!Array.isArray(batch) || !batch.length) break;
      for (const message of batch) {
        if (!isDiscordRemoteCommandMessage(message)) continue;
        if (discordRemoteLastMessage && discordRemoteLastMessage.channelId === String(channel.id) && discordRemoteLastMessage.messageId === String(message.id)) continue;
        if ((await discordBotDeleteMessage(String(channel.id), String(message.id)))) deleted += 1;
      }
      before = batch[batch.length - 1].id;
      if (batch.length < 100) break;
    }
    appendLog('session.log', `discord legacy command sweep: deleted=${deleted} pages=${pages + 1}`);
    discordLegacySwept = true;
    try {
      const next = { ...(discordRemoteLastMessage || {}), legacySwept: true };
      writeJsonAtomic(discordRemoteStatePath(), next);
    } catch { /* ignore */ }
  } catch (error) {
    appendLog('session.log', `discord legacy command sweep failed: ${error.message}`);
  } finally {
    discordLegacySweepDone = true;
    discordLegacySweeping = false;
  }
}

async function discordBotSendDmMessage(channelId, body) {
  const token = notifyTokenValue();
  if (!token || !channelId) return null;
  const response = await fetch(`https://discord.com/api/v10/channels/${channelId}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bot ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  if (!response.ok) throw new Error(`discord send ${response.status}`);
  const message = await response.json();
  if (message && message.id) {
    // ลบข้อความเก่าก่อน แล้วค่อยจำ ID ใหม่ กันตัวลบอ่าน ID เก่าเป็น ID ใหม่
    discordRemoteCleanupPrevious(String(channelId), String(message.id));
    discordRemoteRemember(String(channelId), String(message.id));
  }
  return message;
}

async function fillDiscordSlotFromMain(slot, action, result) {
  if (action !== 'status' || !result || !result.ok) return result;
  const filled = { ...result };
  try {
    const tabs = (typeof telemetryHost.tabsSnapshot === 'function') ? telemetryHost.tabsSnapshot() : [];
    // tabId คือเลขจอโดยตรง และ tabsSnapshot ให้ mapName (ไม่มี map.name)
    const tab = tabs.find((t) => t.tabId === slot.index);
    if (!filled.zone && tab?.mapName) filled.zone = tab.mapName;
    if (tab?.connected && Number.isFinite(Number(tab.lv)) && Number(tab.lv) > 0) filled.level = Number(tab.lv);
    if (tab?.connected && Number.isFinite(Number(tab.jobLv)) && Number(tab.jobLv) > 0) filled.jobLv = Number(tab.jobLv);
    if (tab?.connected && tab.jobName) filled.jobName = String(tab.jobName);
  } catch { /* ignore */ }
  // helperRunning แปลแค่ว่า MR.Camp กำลังทำงาน ไม่ใช่สถานะ AUTO ของเกม
  // ไม่เติม AUTO จากตรงนี้: ถ้าอ่าน AUTO ของเกมไม่ได้ ให้โชว์ว่างไว้ตามจริง
  return filled;
}

// แมพสำรองหนีบอส: เก็บที่ main ตัวเดียว แล้วส่งไปทุกจอที่เปิด MR.Camp
// แต่ละจอแยก persist:slotN ของใครของมัน localStorage ในจอจึงแชร์กันไม่ได้
// ทางรับจากจอใช้ console-message แบบเดียวกับ __NIGHTCAMP_HELPER_* อื่น ๆ
let bossEscapeMapName = '';
const BOSS_ESCAPE_FILE = path.join(app.getPath('userData'), 'boss-escape-map.json');
function loadBossEscapeMapName() {
  try {
    const saved = JSON.parse(fs.readFileSync(BOSS_ESCAPE_FILE, 'utf8'));
    if (typeof saved?.map === 'string') bossEscapeMapName = saved.map;
  } catch { /* ยังไม่มีไฟล์ = ยังไม่เลือกแมพสำรอง */ }
}
function saveBossEscapeMapName(name) {
  bossEscapeMapName = typeof name === 'string' ? name : '';
  try { writeJsonAtomic(BOSS_ESCAPE_FILE, { map: bossEscapeMapName }); } catch {}
}
function broadcastBossEscapeMap() {
  const payload = JSON.stringify({ source: 'main', map: bossEscapeMapName });
  const dispatch = `try { document.dispatchEvent(new CustomEvent('nightcamp-helper:boss-escape-map', { detail: ${JSON.stringify(payload)} })); } catch (e) {}`;
  // จอหลับรับคำสั่งนี้ได้เลย ถ้า wc ยังอยู่ (executeJavaScript ไม่ต้องปลุกจอ)
  for (const targetSlot of slots) {
    if (!targetSlot || !targetSlot.wc || targetSlot.wc.isDestroyed() || !targetSlot.helperEnabled) continue;
    Promise.resolve(targetSlot.wc.executeJavaScript(dispatch, true)).catch(() => {});
  }
}

async function runDiscordRemoteOnSlot(slot, action) {
  if (!slot || !slot.wc || slot.wc.isDestroyed()) return null;
  // จอหลับยังตอบ status ได้: executeJavaScript เข้า WebContents ที่มีอยู่โดยไม่ต้องปลุกจอ
  // start/stop ต้องจอตื่นเท่านั้น เพราะต้องเห็นผลบนหน้าจอและกันสั่งซ้อนตอนปลุก
  if (slot.sleeping && action !== 'status') return null;
  if (!slot.helperEnabled) return null;
  const requestId = randomUUID();
  const payload = JSON.stringify({ source: 'discord', requestId, action });
  const result = await new Promise((resolve) => {
    const timer = setTimeout(() => { discordRemotePending.delete(requestId); resolve(null); }, 8000);
    discordRemotePending.set(requestId, { slotIndex: slot.index, resolve, timer });
    const dispatch = `try { document.dispatchEvent(new CustomEvent('nightcamp-helper:remote-command', { detail: ${JSON.stringify(payload)} })); } catch (e) {}`;
    Promise.resolve(slot.wc.executeJavaScript(dispatch, true)).catch(() => {
      clearTimeout(timer);
      discordRemotePending.delete(requestId);
      resolve(null);
    });
  });
  return fillDiscordSlotFromMain(slot, action, result);
}


async function handleDiscordRemoteCommand(action, onlySlot) {
  // status อ่านจอหลับได้ด้วย (helper ในจอยังอยู่ ไม่ต้องปลุกจอ) ส่วน start/stop ต้องจอตื่นเหมือนเดิม
  const targets = slots.filter((slot) => slot && slot.wc && !slot.wc.isDestroyed() && slot.helperEnabled &&
    (!slot.sleeping || action === 'status'));
  const picked = onlySlot === null || onlySlot === undefined ? targets : targets.filter((slot) => slot.index === onlySlot);
  if (!picked.length) {
    let line;
    if (onlySlot === null || onlySlot === undefined) {
      line = 'ตอนนี้ไม่มีจอที่เปิด MR.Camp ไว้ — เปิด MR.Camp ในโปรแกรมก่อน แล้วพิมพ์คำสั่งอีกครั้ง';
    } else {
      const only = slots[onlySlot];
      if (action === 'status') line = `จอ #${onlySlot + 1} ไม่ได้เปิด MR.Camp ไว้`;
      else if (only?.sleeping && only?.helperEnabled) line = `จอ #${onlySlot + 1} หลับอยู่ — ปลุกจอก่อน แล้วสั่งอีกครั้ง`;
      else if (only?.sleeping) line = `จอ #${onlySlot + 1} หลับอยู่และไม่ได้เปิด MR.Camp ไว้`;
      else line = `จอ #${onlySlot + 1} ไม่ได้เปิด MR.Camp ไว้`;
    }
    return formatDiscordRemoteReply(action, [line]);
  }
  const results = await Promise.all(picked.map((slot) => runDiscordRemoteOnSlot(slot, action)));
  const lines = picked.map((slot, i) => discordRemoteResultLine(slot, action, results[i]));
  return formatDiscordRemoteReply(action, lines);
}

function answerDiscordDmHelp(channelId) {
  const token = notifyTokenValue();
  if (!token || !channelId) return;
  discordBotSendDmMessage(channelId, { content: fitDiscordContent(discordDmHelpText()), components: discordRemoteComponents(null) })
    .catch((error) => appendLog('session.log', `discord dm help failed: ${error.message}`));
}

async function answerDiscordButton(interaction) {
  const customId = interaction.data?.custom_id;
  const parsed = parseDiscordRemoteButton(customId);
  const user = interaction.user || {};
  // Discord บังคับตอบรับภายใน 3 วินาที: ส่ง defer ทันทีแบบไม่รอ แล้วค่อยทำงานต่อเบื้องหลัง
  fetch(`https://discord.com/api/v10/interactions/${interaction.id}/${interaction.token}/callback`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ type: 6 })
  }).catch((error) => appendLog('session.log', `discord button defer failed: ${error.message}`));
  const token = notifyTokenValue();
  const channelId = interaction.channel_id || interaction.channel?.id;
  if (!token || !channelId) return;
  let text;
  if (!parsed) {
    text = 'ปุ่มนี้ใช้ไม่ได้แล้ว — กดปุ่มจากข้อความล่าสุดของบอท หรือพิมพ์ status ใน DM นี้';
  } else if (!isDiscordOwner(user.id)) {
    text = '⛔ ปุ่มสั่งงานนี้ใช้ได้เฉพาะเจ้าของแอป (User ID ที่บันทึกไว้ใน NightCamp Dual) เท่านั้น';
  } else {
    appendLog('session.log', `discord button remote from owner: ${parsed.action}${parsed.slot !== null && parsed.slot !== undefined ? ' slot' + (parsed.slot + 1) : ' all'}`);
    text = await handleDiscordRemoteCommand(parsed.action, parsed.slot ?? null);
  }
  try {
    await discordBotSendDmMessage(channelId, { content: fitDiscordContent(text), components: discordRemoteComponents(parsed?.slot ?? null) });
  } catch (error) {
    appendLog('session.log', `discord button reply failed: ${error.message}`);
  }
}

async function answerDiscordDm(channelId, content) {
  const token = notifyTokenValue();
  if (!token || !channelId) return;
  const parsed = parseDiscordRemoteCommand(content);
  let text;
  if (!parsed || parsed.action === 'help') text = discordDmHelpText();
  else if (parsed.invalidSlot) text = formatDiscordRemoteReply(parsed.action, ['เลขจอต้องเป็น **1-3** เช่น `start 1`']);
  else text = await handleDiscordRemoteCommand(parsed.action, parsed.slot ?? null);
  try {
    await discordBotSendDmMessage(channelId, { content: fitDiscordContent(text), components: discordRemoteComponents(parsed?.slot ?? null) });
  } catch (error) {
    appendLog('session.log', `discord dm reply failed: ${error.message}`);
  }
}

function handleDiscordDmMessage(data) {
  const author = data.author || {};
  if (author.bot) return;
  if (Number(data.channel_type) !== 1) return; // รับเฉพาะ DM ส่วนตัว ไม่รับในแชแนลเซิร์ฟเวอร์
  if (!isDiscordOwner(author.id)) return;
  const parsed = parseDiscordRemoteCommand(data.content);
  if (!parsed) return;
  appendLog('session.log', `discord dm command from owner: ${parsed.action}${parsed.slot !== null && parsed.slot !== undefined ? ' slot' + (parsed.slot + 1) : ''}`);
  if (parsed.action === 'help') answerDiscordDmHelp(data.channel_id);
  else answerDiscordDm(data.channel_id, data.content);
}

function setGatewayOnline(value) {
  if (gatewayOnline === value) return;
  gatewayOnline = value;
  appendLog('session.log', `discord bot ${value ? 'online' : 'offline'}`);
  sendToMain('notify:state', { botOnline: gatewayOnline });
}

function stopDiscordGateway() {
  gatewayStopped = true;
  if (gatewayReconnect) clearTimeout(gatewayReconnect);
  gatewayReconnect = null;
  if (gatewayHeartbeat) clearInterval(gatewayHeartbeat);
  gatewayHeartbeat = null;
  const socket = gatewaySocket;
  gatewaySocket = null;
  gatewaySeq = null;
  if (socket) {
    try {
      socket.close();
    } catch {
      /* ปิดไม่ได้ก็ปล่อยให้ garbage collect */
    }
  }
  setGatewayOnline(false);
}

function startDiscordGateway() {
  stopDiscordGateway();
  const token = notifyTokenValue();
  if (!token) return;
  gatewayStopped = false;
  let socket;
  try {
    socket = new WebSocket('wss://gateway.discord.gg/?v=10&encoding=json');
  } catch {
    return;
  }
  gatewaySocket = socket;
  socket.addEventListener('message', (event) => {
    let payload;
    try {
      payload = JSON.parse(event.data);
    } catch {
      return;
    }
    if (payload.s !== null && payload.s !== undefined) gatewaySeq = payload.s;
    const data = payload.d || {};
    if (payload.op === 10) {
      // HELLO: เริ่ม heartbeat แล้ว IDENTIFY พร้อมสถานะออนไลน์
      const interval = Number(data.heartbeat_interval) || 41250;
      if (gatewayHeartbeat) clearInterval(gatewayHeartbeat);
      gatewayHeartbeat = setInterval(() => {
        if (socket.readyState !== 1) return;
        socket.send(JSON.stringify({ op: 1, d: gatewaySeq }));
      }, Math.max(interval * 0.9, 5000));
      socket.send(JSON.stringify({
        op: 2,
        d: {
          token,
          intents: 4608, // GUILD_MESSAGES (512) + DIRECT_MESSAGES (4096) = รับข้อความพิมพ์ใน DM ได้
          properties: { os: process.platform, browser: 'NightCamp Dual', device: 'NightCamp Dual' },
          presence: { status: 'online', since: null, afk: false, activities: [{ name: `/disid · /help · v${app.getVersion()}`.slice(0, 128), type: 2 }] }
        }
      }));
      return;
    }
    if (payload.op === 0 && payload.t === 'READY') {
      setGatewayOnline(true);
      gatewayApplicationId = (data.application && data.application.id) || gatewayApplicationId;
      if (gatewayApplicationId) discordRichPresence.connect(gatewayApplicationId);
      syncDiscordCommands();
      // ล้างข้อความสั่งงานค้างจากก่อนแก้ครั้งแรกที่ Gateway พร้อม
      void discordSweepLegacyCommandMessages();
      return;
    }

    if (payload.op === 0 && payload.t === 'INTERACTION_CREATE') {
      if (data && data.type === 3) answerDiscordButton(data);
      else if (data && data.type === 2) answerDiscordInteraction(data);
      return;
    }
    if (payload.op === 0 && payload.t === 'MESSAGE_CREATE') {
      handleDiscordDmMessage(data);
      return;
    }
    if (payload.op === 7 || payload.op === 9) {
      try {
        socket.close();
      } catch {
        /* ปิดไม่ได้ก็ปล่อย */
      }
    }
  });
  socket.addEventListener('close', () => {
    if (gatewayHeartbeat) clearInterval(gatewayHeartbeat);
    gatewayHeartbeat = null;
    setGatewayOnline(false);
    if (gatewaySocket !== socket) return;
    gatewaySocket = null;
    if (gatewayStopped) return;
    if (gatewayReconnect) clearTimeout(gatewayReconnect);
    gatewayReconnect = setTimeout(() => {
      gatewayReconnect = null;
      if (!gatewayStopped) startDiscordGateway();
    }, 15000);
  });
  socket.addEventListener('error', () => {
    try {
      socket.close();
    } catch {
      /* ปิดไม่ได้ก็ปล่อย */
    }
  });
}

function notifyConfigPath() {
  return path.join(app.getPath('userData'), 'notify-config.json');
}

function loadNotifyConfig() {
  if (notifyConfig) return notifyConfig;
  notifyConfig = { enabled: false, userId: '', token: '', richPresence: true };
  try {
    const raw = JSON.parse(fs.readFileSync(notifyConfigPath(), 'utf8'));
    notifyConfig.enabled = Boolean(raw.enabled);
    notifyConfig.userId = String(raw.userId || '').slice(0, 32);
    if (raw.richPresence !== undefined) notifyConfig.richPresence = Boolean(raw.richPresence);
    if (raw.token) {
      try {
        notifyConfig.token = safeStorage.decryptString(Buffer.from(String(raw.token), 'base64'));
      } catch {
        notifyConfig.token = '';
      }
    }
  } catch {
    /* ยังไม่เคยตั้งค่า */
  }
  return notifyConfig;
}

function publicNotifyConfig() {
  const config = loadNotifyConfig();
  const sharedToken = Boolean(loadSharedNotifyToken());
  return { enabled: config.enabled, userId: config.userId, hasToken: Boolean(config.token || sharedToken), sharedToken, botOnline: gatewayOnline, richPresence: config.richPresence !== false };
}

function saveNotifyConfig(patch = {}) {
  const current = loadNotifyConfig();
  const next = { ...current };
  if (typeof patch.enabled === 'boolean') next.enabled = patch.enabled;
  if (typeof patch.richPresence === 'boolean') next.richPresence = patch.richPresence;
  if (patch.userId !== undefined) next.userId = String(patch.userId || '').replace(/[^\d]/g, '').slice(0, 32);
  if (patch.token !== undefined) next.token = String(patch.token || '').trim();
  notifyConfig = next;
  const record = { enabled: next.enabled, userId: next.userId, token: '', richPresence: next.richPresence !== false };
  if (next.token) {
    try {
      record.token = safeStorage.encryptString(next.token).toString('base64');
    } catch {
      record.token = '';
    }
  }
  try {
    writeJsonAtomic(notifyConfigPath(), record);
  } catch {
    /* เขียนไฟล์ไม่ได้: เก็บค่าไว้ในหน่วยความจำแทน */
  }
  return publicNotifyConfig();
}

/* ------------------------------------------------------------------ */
/* OCR ออนไลน์ (ไม่บังคับ): Typhoon OCR V2 ผ่าน API                     */
/* ------------------------------------------------------------------ */

// Typhoon OCR endpoint (multipart/FormData) — ลองโมเดลใหม่ก่อน ถ้า API ไม่รู้จักชื่อนี้ค่อยใช้ตัวเก่า
const ONLINE_OCR_ENDPOINT = 'https://api.opentyphoon.ai/v1/ocr';
const ONLINE_OCR_MODELS = ['typhoon-ocr-v2', 'typhoon-ocr'];

let onlineOcrConfig = null;

function onlineOcrConfigPath() {
  return path.join(app.getPath('userData'), 'ocr-online.json');
}

let sharedOcrKey = null;
let sharedOcrKeyLoaded = false;

// key สำหรับเครื่องผู้พัฒนาเท่านั้น (env) — ตัวติดตั้งที่แจกไม่มี key ฝังอยู่
// ผู้ใช้ปลายทางกรอก key ของตัวเองในหน้า Night Mode
function loadSharedOcrKey() {
  if (sharedOcrKeyLoaded) return sharedOcrKey;
  sharedOcrKeyLoaded = true;
  sharedOcrKey = loadOcrKey();
  return sharedOcrKey;
}

function ocrKeyValue(config = loadOnlineOcrConfig()) {
  return config.apiKey || loadSharedOcrKey();
}

function loadOnlineOcrConfig() {
  if (onlineOcrConfig) return onlineOcrConfig;
  const shared = loadSharedOcrKey();
  onlineOcrConfig = { enabled: Boolean(shared), apiKey: '' };
  try {
    const raw = JSON.parse(fs.readFileSync(onlineOcrConfigPath(), 'utf8'));
    onlineOcrConfig.enabled = Boolean(raw.enabled);
    if (raw.apiKey) {
      try {
        onlineOcrConfig.apiKey = safeStorage.decryptString(Buffer.from(String(raw.apiKey), 'base64'));
      } catch {
        onlineOcrConfig.apiKey = '';
      }
    }
  } catch {
    /* ยังไม่เคยตั้งค่า */
  }
  return onlineOcrConfig;
}

function publicOnlineOcrConfig() {
  const config = loadOnlineOcrConfig();
  const shared = Boolean(loadSharedOcrKey());
  return { enabled: config.enabled, hasKey: Boolean(config.apiKey) || shared, sharedKey: shared };
}

function saveOnlineOcrConfig(patch = {}) {
  const current = loadOnlineOcrConfig();
  const next = { ...current };
  if (typeof patch.enabled === 'boolean') next.enabled = patch.enabled;
  if (patch.apiKey !== undefined) next.apiKey = String(patch.apiKey || '').trim();
  onlineOcrConfig = next;
  const record = { enabled: next.enabled, apiKey: '' };
  if (next.apiKey) {
    try {
      record.apiKey = safeStorage.encryptString(next.apiKey).toString('base64');
    } catch {
      record.apiKey = '';
    }
  }
  try {
    writeJsonAtomic(onlineOcrConfigPath(), record);
  } catch {
    /* เขียนไฟล์ไม่ได้: เก็บค่าไว้ในหน่วยความจำแทน */
  }
  return publicOnlineOcrConfig();
}

// โมเดลอ่านภาพเล็กไม่ดี ต้องขยายให้ด้านยาวอย่างน้อย 1,600 px ก่อนส่ง
function prepareOnlineOcrImage(pngBuffer) {
  try {
    const image = nativeImage.createFromBuffer(pngBuffer);
    const size = image.getSize();
    const longest = Math.max(size.width, size.height);
    if (!size.width || !size.height || longest >= 1600) return pngBuffer;
    const scale = Math.min(3, 1600 / longest);
    return image.resize({
      width: Math.round(size.width * scale),
      height: Math.round(size.height * scale),
      quality: 'best'
    }).toPNG();
  } catch {
    return pngBuffer;
  }
}

// ผลจาก /v1/ocr: results[] → message.choices[0].message.content (ข้อความ หรือ JSON ที่มี natural_text)
function onlineOcrContent(payload) {
  const results = payload && Array.isArray(payload.results) ? payload.results : [];
  for (const page of results) {
    if (!page || page.success === false) continue;
    const choice = page.message && Array.isArray(page.message.choices) ? page.message.choices[0] : null;
    const raw = String((choice && choice.message && choice.message.content) || '').trim();
    if (!raw) continue;
    let text = raw;
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.natural_text === 'string') text = parsed.natural_text;
    } catch {
      /* ไม่ใช่ JSON: ใช้ข้อความดิบที่ได้มา */
    }
    const clean = text.replace(/^```[a-z]*\s*/i, '').replace(/```\s*$/, '').trim();
    if (clean) return clean;
  }
  return '';
}

async function runOnlineOcr(pngBuffer, options = {}) {
  const config = loadOnlineOcrConfig();
  const apiKey = ocrKeyValue(config);
  if (!apiKey) return { ok: false, message: 'ยังไม่ได้ใส่ API key' };
  if (!options.force && !config.enabled) return null;
  const started = Date.now();
  const png = prepareOnlineOcrImage(pngBuffer);
  let lastMessage = 'เชื่อมต่อ API ไม่ได้';
  for (const model of ONLINE_OCR_MODELS) {
    try {
      const form = new FormData();
      form.append('file', new Blob([png], { type: 'image/png' }), 'nightcamp.png');
      form.append('model', model);
      form.append('max_tokens', '8192');
      form.append('temperature', '0');
      form.append('top_p', '0.6');
      form.append('repetition_penalty', '1.2');
      const response = await fetch(ONLINE_OCR_ENDPOINT, {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}` },
        body: form,
        signal: AbortSignal.timeout(60000)
      });
      const payloadText = await response.text();
      if (!response.ok) {
        lastMessage = `API ปฏิเสธคำขอ (${response.status})`;
        // ลองโมเดลตัวถัดไปเฉพาะเมื่อ API บอกว่าไม่รู้จักชื่อโมเดลนี้
        if (model !== ONLINE_OCR_MODELS[ONLINE_OCR_MODELS.length - 1] && /model/i.test(payloadText)) continue;
        return { ok: false, message: lastMessage };
      }
      let payload = null;
      try {
        payload = JSON.parse(payloadText);
      } catch {
        payload = null;
      }
      const content = onlineOcrContent(payload);
      if (!content) {
        lastMessage = 'API ไม่ได้ส่งข้อความกลับมา';
        continue;
      }
      const lines = content.split(/\r?\n/).map((line) => line.replace(/\s+$/, '')).filter(Boolean);
      return {
        ok: true,
        model,
        text: lines.join('\n'),
        lines: lines.map((line) => ({ text: line })),
        ms: Date.now() - started
      };
    } catch (error) {
      const timedOut = Boolean(error) && (error.name === 'TimeoutError' || error.name === 'AbortError');
      return { ok: false, message: timedOut ? 'API ใช้เวลานานเกิน 60 วินาที' : 'เชื่อมต่อ API ไม่ได้' };
    }
  }
  return { ok: false, message: lastMessage };
}

// Discord ไม่มี API ให้ส่ง DM ด้วย webhook: ต้องใช้บอทของตัวเอง (Bot Token)
// แล้วเปิด DM channel กับ User ID ของเจ้าของก่อนส่งข้อความ
// ใส่ components ได้: ปุ่มกดสั่งงานจาก DM (discordRemoteComponents)
async function sendDiscordDM(content, options) {
  const slotIndex = options && Number.isInteger(options.slotIndex) ? options.slotIndex : null;
  const config = loadNotifyConfig();
  const token = notifyTokenValue(config);
  if (!token || !config.userId) return { ok: false, message: 'ยังไม่ได้ใส่ Bot Token หรือ User ID' };
  const headers = { Authorization: `Bot ${token}`, 'Content-Type': 'application/json' };
  try {
    const channelResponse = await fetch('https://discord.com/api/v10/users/@me/channels', {
      method: 'POST',
      headers,
      body: JSON.stringify({ recipient_id: config.userId })
    });
    if (channelResponse.status === 429) {
      let retryAfter = 1;
      try { const d = await channelResponse.json(); retryAfter = Number(d.retry_after) || 1; } catch { /* ignore */ }
      return { ok: false, message: `Discord rate limit: ลองใหม่ใน ${retryAfter}s` };
    }
    if (channelResponse.status === 403) {
      return { ok: false, message: 'บอทไม่สามารถเปิด DM ได้ (ผู้ใช้ปิด DM หรือไม่ได้อยู่ server เดียวกัน)' };
    }
    if (!channelResponse.ok) {
      return { ok: false, message: `Discord ปฏิเสธการเปิด DM (${channelResponse.status})` };
    }
    const channel = await channelResponse.json();
    const messageBody = { content: fitDiscordContent(content) };
    if (!options || options.buttons !== false) messageBody.components = discordRemoteComponents(slotIndex);
    const messageResponse = await fetch(`https://discord.com/api/v10/channels/${channel.id}/messages`, {
      method: 'POST',
      headers,
      body: JSON.stringify(messageBody)
    });
    if (messageResponse.status === 429) {
      let retryAfter = 1;
      try { const d = await messageResponse.json(); retryAfter = Number(d.retry_after) || 1; } catch { /* ignore */ }
      return { ok: false, message: `Discord rate limit: ลองใหม่ใน ${retryAfter}s` };
    }
    if (!messageResponse.ok) {
      return { ok: false, message: `ส่ง DM ไม่สำเร็จ (${messageResponse.status})` };
    }
    // ข้อความสั่งงานล่าสุด: ลบข้อความก่อนหน้าทิ้ง เหลืออันเดียวที่กดปุ่มได้
    try {
      const sent = await messageResponse.json();
      if (sent && sent.id) {
        discordRemoteCleanupPrevious(String(channel.id), String(sent.id));
        discordRemoteRemember(String(channel.id), String(sent.id));
      }
    } catch { /* ส่งสำเร็จแล้ว อ่าน id ไม่ได้ก็ไม่เป็นไร */ }
    return { ok: true, message: 'ส่ง DM แล้ว' };
  } catch {
    return { ok: false, message: 'เชื่อมต่อ Discord ไม่ได้' };
  }
}

// debug ที่ควรลงไฟล์ตอน Night Mode: ขั้นสำคัญตอนเริ่ม/จบ และทุกขั้นที่พลาด
// ขั้นปกติที่ถี่จะยังอัปเดตป้ายบนจอ Night Mode ผ่าน slot.helperDebug เหมือนเดิม ไม่ได้หายจากจอ
const NIGHT_DEBUG_KEEP_STAGES = new Set([
  'camp-start', 'camp-step', 'stop-auto', 'warp-camp', 'open-shop', 'open-storage',
  'sell-materials', 'sell-materials-confirm', 'sell-equipment', 'deposit-tab',
  'deposit-primary', 'deposit-confirmed', 'deposit-confirm-timeout', 'deposit-weight-not-drop',
  'repair-shop', 'farm-start', 'farm-heavy', 'farm-auto-recover', 'farm-low-hp-warp', 'farm-boss-spare',
]);

function nightDebugWorthLogging(data) {
  if (!data || typeof data !== 'object') return false;
  if (data.phase === 'fail' || data.error) return true;
  return NIGHT_DEBUG_KEEP_STAGES.has(String(data.stage || ''));
}

// รวมการเริ่มใหม่อัตโนมัติที่เกิดถี่ ๆ เป็นข้อความ Discord เดียว
// เริ่มหน้าต่างเมื่อเริ่มใหม่อัตโนมัติครั้งแรก · ส่งสรุปเมื่อเริ่มใหม่เงียบไป 60 วิ หรือครบหน้าต่าง 15 นาที
const HELPER_RESTART_WINDOW_MS = 15 * 60 * 1000;
const HELPER_RESTART_IDLE_MS = 60000;

function helperStopInfoLines(slot) {
  const lines = [];
  const info = slot.powerSave;
  if (info) {
    if (info.name) lines.push(`${info.name}${info.level ? ` · Lv ${info.level}` : ''}`);
    if (info.hp) lines.push(`HP ${info.hp.cur}/${info.hp.max}`);
    if (info.stayText) lines.push(`อยู่ในโหมดนี้ ${info.stayText}`);
  }
  return lines;
}

// ล้าง timer สรุปการเริ่มใหม่ของจอนี้ (ตอนปิดโปรแกรมหรือผู้ใช้กดหยุดเอง)
function cancelHelperRestartNotice(slot) {
  const batch = slot?.helperRestartBatch;
  if (!batch) return;
  if (batch.timer) clearTimeout(batch.timer);
  slot.helperRestartBatch = null;
}

// คิวส่ง Discord ของ MR.Camp ต่อจอ: แจ้งหยุดปกติและสรุปการเริ่มใหม่ใช้คิวเดียวกัน ส่งเรียงทีละข้อความ
function sendHelperDiscord(slot, lines, tag) {
  const next = (slot.helperDiscordQueue || Promise.resolve())
    .catch(() => {})
    .then(() => sendDiscordDM(lines.join('\n'), { slotIndex: slot.index, buttons: Boolean(slot.helperEnabled) }))
    .then((result) => {
      appendLog('slots.log', `slot${slot.index + 1} MR.Camp ${tag}: ${result.message}`);
      if (!result.ok) notifyOnce('discord-dm', 'แจ้งเตือน Discord ไม่สำเร็จ', result.message);
    })
    .catch(() => {});
  slot.helperDiscordQueue = next;
  return next;
}

function flushHelperRestartNotice(slot) {
  const batch = slot.helperRestartBatch;
  if (!batch) return;
  if (batch.timer) clearTimeout(batch.timer);
  slot.helperRestartBatch = null;
  if (!batch.count) return;
  const reasons = [...batch.reasons.entries()].sort((a, b) => b[1] - a[1]);
  const reasonText = reasons.length
    ? reasons[0][0] + (reasons.length > 1 ? ` (+${reasons.length - 1} แบบ)` : '')
    : 'ไม่ทราบสาเหตุ';
  const at = new Date(batch.lastAt || Date.now()).toLocaleTimeString('th-TH', { hour12: false });
  const lines = batch.count > 1
    ? [`🔁 จอ #${slot.index + 1} — MR.Camp เริ่มใหม่ ${batch.count} ครั้งใน 15 นาที`, `สาเหตุ: ${reasonText}`]
    : [`⏸️ จอ #${slot.index + 1} — MR.Camp หยุดชั่วคราว · เริ่มใหม่เองอัตโนมัติ`, `สาเหตุ: ${reasonText}`];
  lines.push(...helperStopInfoLines(slot));
  lines.push('🤖 MR.Camp: เริ่มรอบใหม่อัตโนมัติ');
  lines.push(`เวลา: ${at}`);
  if (slot.helperEnabled) lines.push(discordRemoteHint(slot.index));
  sendHelperDiscord(slot, lines, 'restart notify');
}

function noteHelperRestart(slot, data) {
  const config = loadNotifyConfig();
  if (!config.enabled || !notifyTokenValue(config) || !config.userId) return;
  const now = Date.now();
  const reason = String(data?.reason || 'ไม่ทราบสาเหตุ').trim().slice(0, 200) || 'ไม่ทราบสาเหตุ';
  let batch = slot.helperRestartBatch;
  if (batch && now - batch.startedAt >= HELPER_RESTART_WINDOW_MS) {
    flushHelperRestartNotice(slot);
    batch = null;
  }
  if (!batch) {
    batch = slot.helperRestartBatch = { startedAt: now, count: 0, reasons: new Map(), lastAt: now, timer: null };
  }
  batch.count += 1;
  batch.lastAt = data?.at || now;
  batch.reasons.set(reason, (batch.reasons.get(reason) || 0) + 1);
  if (batch.timer) clearTimeout(batch.timer);
  batch.timer = setTimeout(() => flushHelperRestartNotice(slot), HELPER_RESTART_IDLE_MS);
  if (typeof batch.timer.unref === 'function') batch.timer.unref();
}

function pushHelperHistory(slot, message, at) {
  if (!slot) return;
  const text = String(message || '').trim().slice(0, 300);
  if (!text) return;
  slot.helperHistory ||= [];
  if (slot.helperHistory[0]?.message === text) return;
  slot.helperHistory.unshift({ at: at || Date.now(), message: text });
  if (slot.helperHistory.length > 20) slot.helperHistory.length = 20;
  // ตอน Night Mode เปิดอยู่ จอถูกซ่อนจึงดูข้อความในจอไม่ได้: บันทึกข้อความ MR.Camp ลงไฟล์ไว้ดูอาการย้อนหลัง
  if (nightState.active && nightHelperLogFilter.note(text)) nightLogBatch.log('slots.log', `slot${slot.index + 1} MR.Camp: ${text}`);
}

function maybeNotifyHelperStop(slot, data) {
  if (!data || data.state !== 'stopped') return;
  // ผู้ใช้กดหยุด/ไปร้านเองในโปรแกรม: ล้างสรุปการเริ่มใหม่ที่รอส่ง และไม่ต้องเตือนว่า MR.Camp หยุด
  if (data.userStopped) {
    cancelHelperRestartNotice(slot);
    return;
  }
  const config = loadNotifyConfig();
  if (!config.enabled || !notifyTokenValue(config) || !config.userId) return;
  if (data.noDiscordNotify) return;
  const previous = slot.helperNotify || { key: '', at: 0 };
  const now = Date.now();
  const key = String(data.message || 'ไม่ทราบสาเหตุ');
  if (previous.key === key && now - previous.at < POWER_SAVE_NOTIFY_COOLDOWN_MS) return;
  slot.helperNotify = { key, at: now };
  const lines = [`⚠️ จอ #${slot.index + 1} — MR.Camp หยุด: ${key}`];
  const info = slot.powerSave;
  if (info) {
    if (info.name) lines.push(`${info.name}${info.level ? ` · Lv ${info.level}` : ''}`);
    if (info.hp) lines.push(`HP ${info.hp.cur}/${info.hp.max}`);
    if (info.stayText) lines.push(`อยู่ในโหมดนี้ ${info.stayText}`);
  }
  lines.push('🤖 MR.Camp: หยุดทำงาน');
  const at = data.at ? new Date(data.at).toLocaleTimeString('th-TH', { hour12: false }) : '';
  lines.push(`เวลา: ${at || new Date(now).toLocaleTimeString('th-TH', { hour12: false })}`);
  if (slot.helperEnabled) lines.push(discordRemoteHint(slot.index));
  sendHelperDiscord(slot, lines, 'stop notify');
}

function maybeNotifyPowerSave(slot, data) {
  const config = loadNotifyConfig();
  if (!config.enabled || !notifyTokenValue(config) || !config.userId) return;
  // แจ้งเตือนเฉพาะตอนอ่านได้ชัดว่า "หยุด" — สถานะที่ไม่ชัด (OCR เพี้ยน) ไม่แจ้งเพื่อไม่กวน
  if (!data || data.autoKind !== 'stopped' || !data.autoText) return;
  const previous = slot.powerNotify || { key: '', at: 0 };
  const now = Date.now();
  if (previous.key === data.autoText && now - previous.at < POWER_SAVE_NOTIFY_COOLDOWN_MS) return;
  slot.powerNotify = { key: data.autoText, at: now };
  const lines = [`⚠️ จอ #${slot.index + 1} — AUTO: ${data.autoText}`];
  if (data.name) lines.push(`${data.name}${data.level ? ` · Lv ${data.level}` : ''}`);
  if (data.hp) lines.push(`HP ${data.hp.cur}/${data.hp.max}`);
  if (data.stayText) lines.push(`อยู่ในโหมดนี้ ${data.stayText}`);
  if (slot.helperEnabled) {
    lines.push(slot.helperRunning
      ? '🤖 MR.Camp: กำลังทำงาน'
      : '🤖 MR.Camp: เปิดใช้อยู่ แต่หยุดทำงาน');
  }
  const engineLabel = data.engine === 'online'
    ? `Typhoon OCR${data.engineModel ? ` (${data.engineModel})` : ''}`
    : 'OCR ในเครื่อง';
  const readAt = data.at ? new Date(data.at).toLocaleTimeString('th-TH', { hour12: false }) : '';
  lines.push(`อ่านสถานะ: ${engineLabel}${readAt ? ` · ${readAt}` : ''}`);
  if (slot.helperEnabled) lines.push(discordRemoteHint(slot.index));
  sendDiscordDM(lines.join('\n'), { slotIndex: slot.index, buttons: Boolean(slot.helperEnabled) }).then((result) => {
    appendLog('slots.log', `slot${slot.index + 1} discord notify: ${result.message}`);
    if (!result.ok) notifyOnce('discord-dm', 'แจ้งเตือน Discord ไม่สำเร็จ', result.message);
  });
}

// ลบไฟล์ภาพเก่าของจอนั้นทิ้ง เก็บเฉพาะใหม่สุด SNAPSHOT_KEEP_PER_SLOT ไฟล์
// ชื่อไฟล์ขึ้นต้นด้วย slotN-เวลา เรียงตามเวลาได้ตรง ๆ ไม่ต้องอ่านแก้เวลาไฟล์
function pruneSnapshots(slotNumber) {
  try {
    const prefix = `slot${slotNumber}-`;
    const files = fs.readdirSync(SNAPSHOT_DIRECTORY)
      .filter(name => name.startsWith(prefix) && name.endsWith('.png'))
      .sort();
    const extra = files.length - SNAPSHOT_KEEP_PER_SLOT;
    if (extra <= 0) return 0;
    let removed = 0;
    for (const name of files.slice(0, extra)) {
      try {
        fs.unlinkSync(path.join(SNAPSHOT_DIRECTORY, name));
        removed += 1;
      } catch { /* ไฟล์หายไปแล้ว ไม่ต้องทำอะไร */ }
    }
    return removed;
  } catch {
    return 0;
  }
}

function wireSlotEvents(slot) {
  const wc = slot.wc;

  // หน้าเกมอาจมี beforeunload: ตอนปิดโปรแกรมต้องยอมให้ปิดได้ ไม่งั้น app.quit() จะค้าง
  wc.on('will-prevent-unload', (event) => {
    if (app.isQuitting) {
      appendLog('slots.log', `slot${slot.index + 1} will-prevent-unload allowed (quitting)`);
      event.preventDefault();
    }
  });

  wc.on('console-message', (event) => {
    const message = event && event.message;
    if (typeof message === 'string' && message.startsWith('__NIGHTCAMP_HELPER_REMOTE_RESULT__')) {
      let data = null;
      try { data = JSON.parse(message.slice('__NIGHTCAMP_HELPER_REMOTE_RESULT__'.length)); } catch { /* ignore */ }
      const pending = data && discordRemotePending.get(data.requestId);
      if (pending && pending.slotIndex === slot.index) {
        discordRemotePending.delete(data.requestId);
        clearTimeout(pending.timer);
        pending.resolve(data);
      }
      return;
    }
    if (typeof message === 'string' && message.startsWith('__NIGHTCAMP_HELPER_BOSS_ESCAPE_SET__')) {
      let data = null;
      try { data = JSON.parse(message.slice('__NIGHTCAMP_HELPER_BOSS_ESCAPE_SET__'.length)); } catch { /* ignore */ }
      if (data && typeof data.map === 'string') {
        saveBossEscapeMapName(data.map);
        broadcastBossEscapeMap();
      }
      return;
    }
    if (typeof message === 'string' && message.startsWith('__NIGHTCAMP_HELPER_BOSS_ESCAPE_GET__')) {
      const payload = JSON.stringify({ source: 'main', map: bossEscapeMapName });
      const dispatch = `try { document.dispatchEvent(new CustomEvent('nightcamp-helper:boss-escape-map', { detail: ${JSON.stringify(payload)} })); } catch (e) {}`;
      Promise.resolve(slot.wc.executeJavaScript(dispatch, true)).catch(() => {});
      return;
    }
    if (typeof message === 'string' && message.startsWith('__NIGHTCAMP_HELPER_GAME_AUTO__')) {
      let data = null;
      try { data = JSON.parse(message.slice('__NIGHTCAMP_HELPER_GAME_AUTO__'.length)); } catch { /* ignore */ }
      if (data && typeof data.gameAuto === 'boolean') {
        slot.helperGameAuto = data.gameAuto;
        setSlotThrottling(slot);
      }
      return;
    }
    if (typeof message === 'string' && message.startsWith('__NIGHTCAMP_HELPER_STATUS__')) {
      let data = null;
      try { data = JSON.parse(message.slice('__NIGHTCAMP_HELPER_STATUS__'.length)); } catch { /* ignore */ }
      if (data && typeof data.state === 'string') {
        slot.helperRunning = data.state === 'running';
        // สถานะหยุดจริงต้องปิด throttle ทันที แม้ข้อความส่งธงปิดจะหาย
        if (!slot.helperRunning) slot.helperGameAuto = false;
        slot.helperMessage = data.state === 'running'
          ? `กำลังทำงาน · ${data.message || ''}`.trim()
          : `หยุด · ${data.message || 'ไม่ทราบสาเหตุ'}`;
        pushHelperHistory(slot, slot.helperMessage, data.at);
        setSlotThrottling(slot);
        broadcastSlots();
        if (data.state === 'stopped') maybeNotifyHelperStop(slot, data);
      }
      return;
    }
    if (typeof message === 'string' && message.startsWith('__NIGHTCAMP_HELPER_DISCORD_TEST__')) {
      const config = loadNotifyConfig();
      if (!config.userId) {
        pushHelperHistory(slot, 'ทดสอบ Discord: ยังไม่ได้ใส่ User ID');
        sendToMain('toast:inline', 'ทดสอบ Discord: ยังไม่ได้ใส่ User ID');
        broadcastSlots();
        return;
      }
      sendDiscordDM(`🔔 ทดสอบจาก MR.Camp จอ #${slot.index + 1} — การแจ้งเตือนใช้งานได้\n\n${discordRemoteHint(slot.index)}`, { slotIndex: slot.index })
        .then((result) => {
          appendLog('slots.log', `slot${slot.index + 1} MR.Camp discord test: ${result.message}`);
          pushHelperHistory(slot, 'ทดสอบ Discord: ' + result.message);
          sendToMain('toast:inline', 'ทดสอบ Discord: ' + result.message);
          broadcastSlots();
        });
      return;
    }
    // บันทึกทดสอบจาก MR.Camp: ลง slots.log ถาวร รวมสิ่งที่ติ๊กไว้ตอนกดปุ่ม
    if (typeof message === 'string' && message.startsWith('__NIGHTCAMP_HELPER_TEST_')) {
      try {
        const payload = message.slice(message.indexOf('{'));
        const data = JSON.parse(payload);
        const tickText = data.ticks
          ? (Array.isArray(data.ticks) ? data.ticks.join(' · ') : JSON.stringify(data.ticks))
          : '';
        const parts = [
          `slot${slot.index + 1}`,
          message.startsWith('__NIGHTCAMP_HELPER_TEST_START__') ? 'test start' :
            message.startsWith('__NIGHTCAMP_HELPER_TEST_DONE__') ? 'test done' : 'test error',
          data.action || '',
          tickText ? `ticks=[${tickText}]` : '',
          data.ticks && !Array.isArray(data.ticks) ? '' : (data.sellAt ? `sellAt=${data.sellAt}` : ''),
          data.result ? `result=${data.result}` : '',
          data.error ? `error=${data.error}` : '',
        ].filter(Boolean);
        appendLog('slots.log', parts.join(' '));
      } catch { /* ignore */ }
      return;
    }
    if (typeof message === 'string' && message.startsWith('__NIGHTCAMP_HELPER_SNAPSHOT__')) {
      // ถ่ายจอเฉพาะเครื่องนี้ตอนรันทดสอบ (npm start) เท่านั้น
      // ตัวติดตั้งที่ปล่อยจริง (packaged) ไม่ถ่ายและไม่สร้างไฟล์ภาพเด็ดขาด
      if (app.isPackaged) return;
      let snap = null;
      try { snap = JSON.parse(message.slice('__NIGHTCAMP_HELPER_SNAPSHOT__'.length)); } catch { /* ignore */ }
      if (snap && !wc.isDestroyed()) {
        const stamp = new Date(snap.at || Date.now());
        const pad = n => String(n).padStart(2, '0');
        const timePart = `${stamp.getFullYear()}${pad(stamp.getMonth() + 1)}${pad(stamp.getDate())}-${pad(stamp.getHours())}${pad(stamp.getMinutes())}${pad(stamp.getSeconds())}`;
        const reasonSafe = String(snap.reason || 'manual').replace(/[^a-z0-9_-]/gi, '-').slice(0, 40) || 'manual';
        const fileName = `slot${slot.index + 1}-${timePart}-${reasonSafe}.png`;
        // ใช้ตัวจับภาพเดียวกับ Night Mode: จอซ่อนอยู่ (setVisible false) ก็ได้ภาพจริง
        // ไม่ใช่ภาพว่าง/ภาพค้างจาก capturePage ตรง ๆ
        captureSlotImage(slot).then(image => {
          if (!image || isBlankImage(image)) throw new Error('จับภาพจอไม่ได้หรือภาพว่าง');
          fs.mkdirSync(SNAPSHOT_DIRECTORY, { recursive: true });
          fs.writeFileSync(path.join(SNAPSHOT_DIRECTORY, fileName), image.toPNG());
          const pruned = pruneSnapshots(slot.index + 1);
          appendLog('slots.log', `slot${slot.index + 1} snapshot ${fileName} reason=${reasonSafe} status=${snap.status || ''} mode=${snap.mode || ''} map=${snap.map || ''} windows=[${(snap.windows || []).join(',')}] weight=${snap.weight ?? ''} auto=${snap.auto ?? ''} detail=${snap.detail || ''}${pruned ? ` pruned=${pruned}` : ''}`);
        }).catch(error => {
          appendLog('slots.log', `slot${slot.index + 1} snapshot failed reason=${reasonSafe}: ${error && error.message}`);
        });
      }
      return;
    }
    if (typeof message === 'string' && message.startsWith('__NIGHTCAMP_HELPER_DEBUG__')) {
      try {
        const data = JSON.parse(message.slice('__NIGHTCAMP_HELPER_DEBUG__'.length));
        const detail = data && typeof data === 'object'
          ? Object.entries(data).filter(([k]) => k !== 'at' && k !== 'nightMode')
            .map(([k, v]) => `${k}=${k === 'weight' || k === 'sellAt' ? (v === '' || v == null ? '' : Math.round(Number(v) * 100) + '%') : v}`).join(' ')
          : '';
        const time = data?.at ? new Date(data.at).toLocaleTimeString('th-TH', { hour12: false }) : '';
        const logLine = `slot${slot.index + 1} MR.Camp debug ${time} ${data?.stage || ''} ${detail} throttleNow=${slot.throttled ? 'on' : 'off'} helperGameAuto=${Boolean(slot.helperGameAuto)} helperEnabled=${Boolean(slot.helperEnabled)} night=${Boolean(nightState.active)} nightThrottle=${Boolean(nightState.throttle)}`;
        // กรอง debug ก่อนลงไฟล์: เก็บขั้นสำคัญและทุกขั้นที่พลาด ส่วนขั้นปกติถี่ ๆ ดูบนจอ Night Mode แทน
        if (nightDebugWorthLogging(data)) nightLogBatch.log('slots.log', logLine);
        slot.helperDebug = logLine.slice(0, 500);
        if (nightState.active) broadcastSlots();
      } catch { /* ignore */ }
      return;
    }
    if (typeof message === 'string' && message.startsWith('__NIGHTCAMP_HELPER_EVENT__')) {
      let data = null;
      try { data = JSON.parse(message.slice('__NIGHTCAMP_HELPER_EVENT__'.length)); } catch { /* ignore */ }
      if (data && data.message) {
        pushHelperHistory(slot, data.message, data.at);
        broadcastSlots();
      }
      return;
    }
    // เริ่มใหม่อัตโนมัติ: นับรวมใน main แล้วส่ง Discord เป็นข้อความสรุปเดียว (ดู noteHelperRestart)
    if (typeof message === 'string' && message.startsWith('__NIGHTCAMP_HELPER_RESTART__')) {
      let data = null;
      try { data = JSON.parse(message.slice('__NIGHTCAMP_HELPER_RESTART__'.length)); } catch { /* ignore */ }
      if (data) {
        noteHelperRestart(slot, data);
        if (nightState.active) {
          nightLogBatch.log('slots.log', `slot${slot.index + 1} MR.Camp restart auto count=${data.count || ''} reason=${String(data.reason || '').slice(0, 160)}`);
        }
      }
      return;
    }
    // ปุ่ม "ส่ง log ล่าสุด": เขียนบันทึกที่ผู้ใช้ส่งลง slots.log ทันที ผ่าน batch เดียวกับโหมด Night
    if (typeof message === 'string' && message.startsWith('__NIGHTCAMP_HELPER_LOG_DUMP__')) {
      let data = null;
      try { data = JSON.parse(message.slice('__NIGHTCAMP_HELPER_LOG_DUMP__'.length)); } catch { /* ignore */ }
      const text = data && typeof data.text === 'string' ? data.text.slice(0, 8000) : '';
      if (text) {
        nightLogBatch.log('slots.log', `slot${slot.index + 1} MR.Camp log dump manual night=${Boolean(nightState.active)}`);
        for (const line of text.split(/\r?\n/).slice(0, 120)) {
          nightLogBatch.log('slots.log', `slot${slot.index + 1} MR.Camp log | ${String(line).slice(0, 300)}`);
        }
        nightLogBatch.flush('slots.log');
      }
      return;
    }
    if (message !== `__NIGHTCAMP_SLOT_FOCUS_${slot.index}__`) return;
    focusSlot(slot.index);
  });

  wc.on('focus', () => {
    focusSlot(slot.index);
  });

  wc.on('dom-ready', () => {
    applySlotAudio(slot);
  });

  wc.on('did-navigate-in-page', () => {
    applySlotAudio(slot);
  });

  wc.on('did-start-loading', () => {
    slot.loading = true;
    // หน้าใหม่เริ่มโหลด = ตัวช่วยเดิมหายไป ธง AUTO ต้องปิดทันทีไม่ให้ค้างข้ามรอบโหลด
    slot.helperGameAuto = false;
    setSlotThrottling(slot);
    broadcastSlots();
  });

  wc.on('did-stop-loading', () => {
    slot.loading = false;
    slot.loadRetries = 0;
    if (slot.loadWatchdog) clearTimeout(slot.loadWatchdog);
    slot.loadWatchdog = null;
    applySlotAudio(slot);
    broadcastSlots();
  });

  wc.on('did-finish-load', () => {
    slot.loading = false;
    slot.error = null;
    slot.loadRetries = 0;
    if (slot.loadWatchdog) clearTimeout(slot.loadWatchdog);
    slot.loadWatchdog = null;
    applySlotAudio(slot);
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
  if (slot.loadWatchdog) clearTimeout(slot.loadWatchdog);
  slot.loadRetries = Number.isInteger(slot.loadRetries) ? slot.loadRetries : 0;
  slot.loadWatchdog = setTimeout(() => {
    slot.loadWatchdog = null;
    if (!slot.loading || slot.error || !slot.wc || slot.wc.isDestroyed()) return;
    if (slot.loadRetries >= 2) return;
    slot.loadRetries += 1;
    appendLog('slots.log', `slot${slot.index + 1} auto-reload: หน้าค้างหลังโหลด (ครั้งที่ ${slot.loadRetries})`);
    try {
      slot.wc.reload();
    } catch {
      loadGame(slot);
    }
  }, 18000);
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

async function setSlotHelper(slot, enabled) {
  if (!slot || slot.sleeping || !slot.wc || slot.wc.isDestroyed()) return;
  const next = Boolean(enabled);
  if (next === Boolean(slot.helperEnabled) || slot.helperPrompt) return;

  if (!next) {
    slot.helperEnabled = false;
    slot.helperRunning = false;
    slot.helperMessage = '';
    setSlotThrottling(slot);
    appendLog('session.log', `slot${slot.index + 1} MR.Camp disabled; reloading to unload it`);
    // ซ่อนอย่างเดียวไม่พอ: ต้องรีเกมเพื่อถอดโค้ดที่ฉีดเข้าไปออกจริง
    try {
      slot.wc.reload();
    } catch {
      loadGame(slot);
    }
    broadcastSlots();
    refreshTray(true);
    return;
  }

  const options = {
    type: 'warning',
    title: 'คำเตือนก่อนเปิด MR.Camp',
        message: 'MR.Camp อาจทำให้บัญชีเกมถูกแบน',
    detail: 'MR.Camp เป็นตัวช่วยอัตโนมัติ\nที่ไม่ได้มาจากผู้พัฒนาเกม\n\nการใช้งานอาจผิดเงื่อนไขของเกม\nและทำให้บัญชีถูกแบน\n\nผู้พัฒนาแอปไม่รับผิดชอบต่อ\nความเสียหาย การถูกแบน\nหรือผลกระทบใด ๆ ที่เกิดจากการใช้งาน\n\nกด “ยอมรับ” เพื่อเปิด MR.Camp ในจอนี้',
    buttons: ['ยอมรับความเสี่ยงและเปิด MR.Camp', 'ยกเลิก'],
    defaultId: 1,
    cancelId: 1,
    noLink: true
  };
  slot.helperPrompt = true;
  let response = 1;
  try {
    ({ response } = mainWindow && !mainWindow.isDestroyed()
      ? await dialog.showMessageBox(mainWindow, options)
      : await dialog.showMessageBox(options));
  } finally {
    slot.helperPrompt = false;
  }
  if (response !== 0) return;
  if (slot.sleeping || !slot.wc || slot.wc.isDestroyed()) return;

  slot.helperEnabled = true;
  setSlotThrottling(slot);
  appendLog('session.log', `slot${slot.index + 1} MR.Camp enabled (user accepted ban risk)`);
  try {
    // ถ้าเกมยังโหลดไม่เสร็จ ปล่อยให้ dom-ready ฉีดให้เอง
    if (!slot.wc.isLoading()) slot.helperInject?.run();
  } catch {
    // หน้าเกมยังโหลดไม่เสร็จ; dom-ready จะฉีดให้เองเมื่อโหลดครบ
  }
  broadcastSlots();
  refreshTray(true);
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
  // คืนแรม: เคลียร์ cache ของ session นี้
  try {
    if (slot.session && typeof slot.session.clearCache === 'function') {
      slot.session.clearCache().catch(() => {});
    }
  } catch { /* ignore */ }
}

function setSlotSleep(slot, sleeping) {
  if (!slot || slot.sleeping === Boolean(sleeping)) return;
  const index = slot.index;
  const muted = slot.muted;
  slot.sleeping = Boolean(sleeping);
  slot.sleepingSince = slot.sleeping ? Date.now() : 0;
  if (!slot.sleeping) {
    slot.lastSoftRefreshAt = Date.now();
  }
  // แจ้ง renderer ให้รู้ว่าจอนี้ถูกซ่อน/ปลุก (ใช้กับแท็บ "จอ #N (หลับ)")
  sendToMain('slot:visibility', { index, hidden: Boolean(slot.sleeping) });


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
  setSlotThrottling(slot);
  applySlotBounds(slot);
  syncPowerSave();
  refreshTray(true);
  broadcastSlots();
}


function closeSlot(slot) {
  if (!slot) return;
  slot.sleeping = true;
  slot.sleepingSince = Date.now();
  applySlotAudio(slot);
  setSlotThrottling(slot);
  releaseSlotView(slot);
  syncPowerSave();
  refreshTray(true);
  broadcastSlots();
}

// View อยู่ในหน้าต่างจริงหรือยัง (ไม่เชื่อธง attached เดียว ๆ)
// addChildView ล้มเหลวเงียบ ๆ ได้ ทำให้ธงบอก "แสดงอยู่" ทั้งที่ View ถูกถอด = จอดำค้างจนปิดโปรแกรม
function isViewInWindow(view) {
  if (!mainWindow || mainWindow.isDestroyed() || !view) return false;
  try {
    const children = mainWindow.contentView.children;
    return !Array.isArray(children) || children.includes(view);
  } catch {
    return true;
  }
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
      // จอเกมเต็มพื้นที่เสมอ: แผง MR.Camp ทับจอเฉย ๆ ไม่หด WebContentsView
      slot.view.setBounds({
        x: rect.x,
        y: rect.y,
        width: rect.width,
        height: rect.height
      });
    } catch {
      return;
    }
    if (!slot.attached || !isViewInWindow(slot.view)) {
      slot.attached = attachChildView(slot.view);
      if (slot.attached) {
        attachedViewChanged = true;
        // กลับเข้าหน้าต่างแล้วต้องวาดเฟรมใหม่ กันเซิร์ฟเฟซเดิมค้างเป็นภาพดำ
        try {
          slot.wc.invalidate();
        } catch {
          /* ไม่รองรับ */
        }
      }
    }
    if (slot.attached && !isViewVisible(slot.view)) {
      showView(slot.view, slot.wc);
      attachedViewChanged = true;
    }
  } else if (slot.attached) {
    // ซ่อนด้วย setVisible ไม่ถอด View ออกจากหน้าต่าง
    // (ถอดแล้วพื้นผิวหาย เกม WebGL ไม่วาดใหม่จนจอดำค้าง แม้เสียงยังออก)
    if (isViewInWindow(slot.view)) {
      hideView(slot.view);
    } else {
      slot.attached = false;
      attachedViewChanged = true;
    }
  }
  attachedViewChanged = applySlotHeaderBounds(slot) || attachedViewChanged;
  if (attachedViewChanged) reorderContentViews(lastSlotFocus, frontToolView);
}

function applySlotHeaderBounds(slot) {
  if (!mainWindow || mainWindow.isDestroyed() || !slot || !slot.headerView || slot.headerView.webContents.isDestroyed()) return false;
  const rect = slotHeaderRects[slot.index];
  const shouldShow = Boolean(
    (activeWorkspace === 'games' || activeWorkspace === `game${slot.index + 1}`)
    && !nightState.active && rect && rect.width > 40 && rect.height > 12
  );
  if (shouldShow) {
    slot.headerView.setBounds(rect);
    if (!slot.headerAttached || !isViewInWindow(slot.headerView)) {
      slot.headerAttached = attachChildView(slot.headerView);
      if (slot.headerAttached) showView(slot.headerView);
      return slot.headerAttached;
    }
    if (!isViewVisible(slot.headerView)) {
      showView(slot.headerView);
      return true;
    }
  } else if (slot.headerAttached) {
    if (isViewInWindow(slot.headerView)) {
      hideView(slot.headerView);
    } else {
      slot.headerAttached = false;
    }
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
let quitRequestedAt = 0;

const CLOSE_STATE_FILE = () => path.join(app.getPath('userData'), 'ui-state.json');

function readClosePreference() {
  try {
    const raw = JSON.parse(fs.readFileSync(CLOSE_STATE_FILE(), 'utf8'));
    return raw && (raw.closeAction === 'tray' || raw.closeAction === 'quit') ? raw.closeAction : null;
  } catch {
    return null;
  }
}

function writeClosePreference(value) {
  try {
    const target = CLOSE_STATE_FILE();
    let current = {};
    try {
      current = JSON.parse(fs.readFileSync(target, 'utf8')) || {};
    } catch {
      current = {};
    }
    current.closeAction = value || '';
    writeJsonAtomic(target, current);
  } catch {
    /* เขียนค่าไม่ได้: ใช้ค่าในหน่วยความจำ */
  }
}

let closeAction = readClosePreference();
let closeDialogOpen = false;

function setCloseAction(value) {
  closeAction = value === 'tray' || value === 'quit' ? value : null;
  writeClosePreference(closeAction);
  appendLog('session.log', 'close action = ' + (closeAction || 'ask'));
  refreshTray(true);
}

function applyCloseAction(action) {
  if (action === 'quit') {
    appendLog('session.log', 'close action: quit');
    app.isQuitting = true;
    closeToTray = false;
    app.quit();
    return;
  }
  if (!mainWindow || mainWindow.isDestroyed()) return;
  appendLog('session.log', 'close action: hide to tray');
  mainWindow.hide();
  notifyOnce('tray-hint', 'NightCamp Dual ยังทำงานอยู่', 'ซ่อนหน้าต่างลงถาดระบบแล้ว — เกม เซสชัน และบอทในเกมยังทำงานต่อ คลิกไอคอนถาดเพื่อเปิดกลับ');
}
const notifyLog = new Map();

// เสียงเตือนสร้างในเครื่องด้วย WebAudio (ไม่มีไฟล์เพลง)
// เล่นผ่านหน้าต่างเล็กของแอปเองที่ซ่อนอยู่ — ไม่แตะหน้าเกมเลย
// แบบเสียง: message=เดิมสั้นนุ่ม, bell=ดังชัด, double=ซ้ำสองครั้ง, low=ทุ้ม, ripe=สามโทน
const ALERT_SOUND_PATTERNS = {
  message: [{ f: 880, d: 0.09, gap: 0.075, vol: 0.18, type: 'sine' }, { f: 659.25, d: 0.09, gap: 0, vol: 0.18, type: 'sine' }],
  bell: [{ f: 1174.66, d: 0.22, gap: 0, vol: 0.3, type: 'sine' }, { f: 1760, d: 0.14, gap: 0, vol: 0.12, type: 'sine' }],
  double: [{ f: 880, d: 0.1, gap: 0.16, vol: 0.26, type: 'triangle' }, { f: 880, d: 0.1, gap: 0.22, vol: 0.26, type: 'triangle' }, { f: 1046.5, d: 0.14, gap: 0, vol: 0.26, type: 'triangle' }],
  low: [{ f: 392, d: 0.16, gap: 0.13, vol: 0.3, type: 'triangle' }, { f: 329.63, d: 0.22, gap: 0, vol: 0.3, type: 'triangle' }],
  ripe: [{ f: 659.25, d: 0.11, gap: 0.1, vol: 0.24, type: 'sine' }, { f: 880, d: 0.11, gap: 0.1, vol: 0.24, type: 'sine' }, { f: 1318.51, d: 0.2, gap: 0, vol: 0.24, type: 'sine' }],
};
function alertSoundScript(style) {
  const pattern = ALERT_SOUND_PATTERNS[style] || ALERT_SOUND_PATTERNS.message;
  const notesJson = JSON.stringify(pattern);
  return '(() => { try {'
    + 'const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;'
    + 'const ctx = window.__ncAlertCtx || (window.__ncAlertCtx = new AC());'
    + 'if (ctx.state === "suspended") ctx.resume();'
    + 'const notes = ' + notesJson + '; let t = ctx.currentTime + 0.01;'
    + 'for (const n of notes) { const o = ctx.createOscillator(); const g = ctx.createGain();'
    + 'o.type = n.type || "sine"; o.frequency.setValueAtTime(n.f, t);'
    + 'g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(n.vol || 0.18, t + 0.015);'
    + 'g.gain.exponentialRampToValueAtTime(0.0001, t + (n.d || 0.1));'
    + 'o.connect(g); g.connect(ctx.destination); o.start(t); o.stop(t + (n.d || 0.1) + 0.02); t += (n.d || 0.1) + (n.gap || 0); }'
    + 'return true; } catch (e) { return false; } })()';
}
// เปิดหน้าต่างเสียงล่วงหน้าไว้ตั้งแต่แอปเริ่ม เพื่อเสียงเตือนแรกไม่ต้องรอโหลด
function ensureAlertSoundWindow() {
  if (alertSoundWindow) return alertSoundWindow;
  const win = new BrowserWindow({
    show: false, width: 10, height: 10, skipTaskbar: true,
    webPreferences: {
      sandbox: true, contextIsolation: true, nodeIntegration: false,
      autoplayPolicy: 'no-user-gesture-required', backgroundThrottling: false
    }
  });
  alertSoundWindow = win;
  win.on('closed', () => { if (alertSoundWindow === win) alertSoundWindow = null; });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent('<html><body></body></html>'));
  return win;
}
function playAlertSound(style) {
  const soundStyle = ALERT_SOUND_PATTERNS[style] ? style : 'message';
  try {
    if (!alertSoundWindow || alertSoundWindow.isDestroyed()) ensureAlertSoundWindow();
    const win = alertSoundWindow;
    const play = () => {
      if (!win || win.isDestroyed() || win !== alertSoundWindow) return;
      win.webContents.executeJavaScript(alertSoundScript(soundStyle), true).catch(() => {});
    };
    if (win.webContents.isLoading()) win.webContents.once('did-finish-load', play);
    else play();
  } catch (e) { appendLog('metrics.log', `bossonly: sound STOP failed: ${(e && e.message) || e}`); }
}

// ข้อความเตือนบนจอเกม: โชว์ในแถบหัวจอของแอปเอง (slot.headerView) ของจอที่เตือน
// ไม่ฉีด DOM/CSS ลงหน้าเกม — tabId คือเลขจอโดยตรง
function showAlertOnSlotHeader(tabId, title, body) {
  try {
    const index = Number(tabId);
    if (!Number.isInteger(index) || index < 0 || index >= slots.length) { appendLog('metrics.log', `bossonly: header STOP bad tab=${tabId}`); return; }
    const slot = slots[index];
    if (!slot || !slot.headerView || slot.headerView.webContents.isDestroyed()) { appendLog('metrics.log', `bossonly: slot${index + 1} header STOP no headerView`); return; }
    slot.headerView.webContents.send('slot-header:alert', {
      title: String(title || 'แจ้งเตือน').slice(0, 120),
      body: String(body || '').slice(0, 500),
      at: Date.now()
    });
  } catch { /* ignore */ }
}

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
  // ถ้าอยู่ระหว่างปิดโปรแกรมจริง ๆ (ไม่เกิน 15 วินาที) ให้ข้าม
  // แต่ถ้าธงค้างจากการปิดที่ถูกบล็อก ให้ถือว่าแอปยังใช้งานอยู่และกู้หน้าต่างกลับมา
  if (app.isQuitting && quitRequestedAt && Date.now() - quitRequestedAt < 15000) return;
  app.isQuitting = false;
  closeToTray = true;
  if (!mainWindow || mainWindow.isDestroyed()) {
    appendLog('session.log', 'showMainWindow: สร้างหน้าต่างใหม่');
    createMainWindow();
    return;
  }
  appendLog('session.log', 'showMainWindow: คืนหน้าต่างที่ซ่อนอยู่');
  if (mainWindow.isMinimized()) mainWindow.restore();
  try {
    mainWindow.setSkipTaskbar(false);
  } catch {
    /* ignore */
  }
  mainWindow.show();
  mainWindow.focus();
  try {
    mainWindow.moveTop();
  } catch {
    /* ignore */
  }
  broadcastSlots();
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
    {
      label: 'เมื่อกดปิดหน้าต่าง',
      submenu: [
        { label: 'ถามทุกครั้ง', type: 'radio', checked: !closeAction, click: () => setCloseAction(null) },
        { label: 'ซ่อนลงถาด', type: 'radio', checked: closeAction === 'tray', click: () => setCloseAction('tray') },
        { label: 'ปิดโปรแกรมทันที', type: 'radio', checked: closeAction === 'quit', click: () => setCloseAction('quit') }
      ]
    },
    { label: '🎨  ธีมสี', submenu: themeMenuTemplate() },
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
  try {
    tray.setToolTip(`NightCamp Dual · จอตื่น ${awake}/${SLOT_COUNT} · RAM รวมทั้งแอป ${lastMetricsTotalMb ? lastMetricsTotalMb.toLocaleString('en-US') : '–'} MB`);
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
    appendLog('session.log', `tray failed: ${(error && error.message) || error}; closeToTray=false`);
    tray = null;
    closeToTray = false;
    return;
  }
  if (tray.isDestroyed()) {
    appendLog('session.log', 'tray unavailable; closeToTray=false');
    tray = null;
    closeToTray = false;
    return;
  }
  appendLog('session.log', 'tray ready');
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
  // View หลุดจากหน้าต่าง (เช่น ออกจาก Night Mode แล้วติดกลับไม่สำเร็จ) = จอดำค้าง: ติดกลับทันที
  for (const slot of slots) {
    if (!slot) continue;
    if ((slot.attached && !isViewInWindow(slot.view)) || (slot.headerAttached && !isViewInWindow(slot.headerView))) {
      applySlotBounds(slot);
    }
  }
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
    writeJsonAtomic(appHotkeyFile(), Object.fromEntries(Object.entries(appHotkeyDefinitions).map(([key, item]) => [key, item.accelerator])));
  } catch (error) {
    if (!definition.localOnly) globalShortcut.unregister(accelerator);
    definition.accelerator = previous;
    if (!definition.localOnly) globalShortcut.register(previous, definition.run);
    return { ok: false, reason: `บันทึกค่าไม่สำเร็จ: ${error.message}` };
  }
  return { ok: true, accelerator };
}

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1500,
    height: 940,
    minWidth: 900,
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
    if (!tray || tray.isDestroyed()) {
      // ซ่อนแล้วจะเปิดกลับไม่ได้ (ไม่มีไอคอนถาด) → ปิดโปรแกรมจริงเพื่อให้เปิดใหม่ได้
      appendLog('session.log', 'close: no tray, quitting instead of hiding');
      app.isQuitting = true;
      closeToTray = false;
      return;
    }
    event.preventDefault();
    // ผู้ใช้เลือกไว้แล้ว (จำค่า) → ทำตามนั้นทันที
    if (closeAction) {
      applyCloseAction(closeAction);
      return;
    }
    if (closeDialogOpen) return;
    closeDialogOpen = true;
    dialog.showMessageBox(mainWindow, {
      type: 'question',
      buttons: ['ซ่อนลงถาด', 'ปิดโปรแกรม', 'ยกเลิก'],
      defaultId: 0,
      cancelId: 2,
      noLink: true,
      title: 'NightCamp Dual',
      message: 'จะปิดหน้าต่างนี้อย่างไร?',
      detail: 'ซ่อนลงถาด — เกมและบอทในเกมยังทำงานต่อ\nปิดโปรแกรม — หยุดทุกจอและคืนแรม\n\nเลือก “จำการเลือกนี้” เพื่อไม่ให้ถามอีก',
      checkboxLabel: 'จำการเลือกนี้ (เปลี่ยนได้จากเมนูถาด)'
    }).then((result) => {
      closeDialogOpen = false;
      const response = Number(result && result.response);
      if (response === 2) return;
      const action = response === 1 ? 'quit' : 'tray';
      if (result && result.checkboxChecked) setCloseAction(action);
      applyCloseAction(action);
    }).catch(() => {
      closeDialogOpen = false;
    });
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

  mainWindow.webContents.on('will-prevent-unload', (event) => {
    if (app.isQuitting) event.preventDefault();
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
  try { ensureAlertSoundWindow(); } catch { /* เสียงจะเปิดเองตอนเตือนครั้งแรก */ }
  startMetricsLoop();
  setTimeout(() => { try { maybeShowWelcome(); } catch { /* ignore */ } }, 1500);
}

function updateNotesForVersion(version) {
  try {
    const changelog = fs.readFileSync(path.join(app.getAppPath(), 'CHANGELOG.md'), 'utf8');
    const lines = changelog.split(/\r?\n/);
    const headerIndex = lines.findIndex((line) => {
      const match = line.match(/^##\s+v?(.+?)\s*$/);
      return match && match[1].trim() === String(version);
    });
    if (headerIndex < 0) return 'เวอร์ชันนี้มีการปรับปรุงและแก้ไขข้อผิดพลาด';
    const notes = [];
    for (let index = headerIndex + 1; index < lines.length && !/^##\s+/.test(lines[index]); index += 1) {
      const line = lines[index].trim();
      if (!line || /ชุดเทสต์ทั้งหมดผ่าน|ทดสอบทั้งหมดผ่าน/.test(line)) continue;
      notes.push(line.replace(/^-\s*/, '• '));
    }
    return notes.join('\n') || 'เวอร์ชันนี้มีการปรับปรุงและแก้ไขข้อผิดพลาด';
  } catch {
    return 'เวอร์ชันนี้มีการปรับปรุงและแก้ไขข้อผิดพลาด';
  }
}

// แสดงการ์ดต้อนรับ/มีอะไรใหม่ด้วย native dialog (อยู่เหนือ WebContentsView ของจอเกม)
function maybeShowWelcome() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const version = app.getVersion();
  const file = path.join(app.getPath('userData'), 'welcome.json');
  let lastVersion = '';
  try { lastVersion = JSON.parse(fs.readFileSync(file, 'utf8')).lastVersion || ''; } catch { /* ครั้งแรก */ }
  if (lastVersion === version) return;
  // ไม่เด้ง welcome ตอนเปิดครั้งแรกแล้ว: หน้าจอว่างมีปุ่มเริ่ม/เครื่องมือครบ
  // เก็บเวอร์ชันไว้เพื่อไม่ให้ dialog อัปเดตเด้งซ้ำ
  if (!lastVersion) {
    try { writeJsonAtomic(file, { lastVersion: version }); } catch { /* ignore */ }
    return;
  }
  const options = {
    type: 'info',
    title: 'อัปเดตแล้ว',
    message: `มีอะไรใหม่ใน v${version}`,
    detail: updateNotesForVersion(version),
    buttons: ['เปิดคู่มือ', 'รับทราบ'],
    defaultId: 1,
    cancelId: 1,
    noLink: true
  };
  dialog.showMessageBox(mainWindow, options).then((result) => {
    if (result.response === 0) {
      try { openTool('help'); } catch { /* เปิดคู่มือไม่ได้ */ }
    }
    try { writeJsonAtomic(file, { lastVersion: version }); } catch { /* ignore */ }
  }).catch(() => {});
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

function currentMetricsIntervalMs() {
  return nightState.active ? METRICS_INTERVAL_NIGHT_MS : METRICS_INTERVAL_MS;
}

function startMetricsLoop() {
  if (metricsTimer) clearTimeout(metricsTimer);
  sendMetrics();
  // ปกติ 10 วินาที / Night Mode 30 วินาที: ลดการตื่นของ process หลักตอนเปิดข้ามคืน
  metricsTimer = setTimeout(startMetricsLoop, currentMetricsIntervalMs());
}

let lastMetricsTotalMb = 0;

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

  // RAM ต่อจอมี 2 ก้อน:
  //  1) หน้าเกมของจอนั้น (renderer ทั้งหมดใน Session) — ส่วนที่ปิด/รีสตาร์ทจอแล้วคืนได้จริง
  //  2) ส่วนแบ่งของ process ที่ใช้ร่วมกันทั้งแอป (GPU + utility: audio/network/storage)
  // GPU process เดียวแบก canvas ทั้งสองจอ ถ้าไม่เฉลี่ยกลับ จอจะขึ้นแค่หลักพันทั้งที่ทั้งแอปใช้ไปหลาย GB
  const ownKbByIndex = new Map();
  for (const slot of slots) {
    if (!slot) continue;
    const pids = sessionPids.get(slot.index) || new Set();
    if (!pids.size && slot.wc && !slot.wc.isDestroyed()) {
      try {
        pids.add(slot.wc.getOSProcessId());
      } catch {
        /* ignore */
      }
    }
    let kb = 0;
    let cpu = 0;
    for (const pid of pids) {
      const entry = byPid.get(pid);
      kb += (entry && entry.memory && entry.memory.workingSetSize) || 0;
      cpu += (entry && entry.cpu && Number(entry.cpu.percentCPUUsage)) || 0;
    }
    ownKbByIndex.set(slot.index, kb);
    slot.cpu = Math.round(cpu * 10) / 10;
    slot.ramProcesses = pids.size;
  }

  let sharedKb = 0;
  for (const entry of metrics) {
    const type = String((entry && entry.type) || '').toLowerCase();
    if (type === 'gpu' || type === 'utility') {
      sharedKb += (entry.memory && entry.memory.workingSetSize) || 0;
    }
  }
  let weightTotal = 0;
  for (const kb of ownKbByIndex.values()) weightTotal += kb;

  const perSlot = slots.map((slot) => {
    if (!slot) return 0;
    const ownKb = ownKbByIndex.get(slot.index) || 0;
    // เฉลี่ยตามน้ำหนัก: จอที่ใช้แรมหน้าเกมมากกว่า ย่อมกิน GPU มากกว่า
    const shareKb = weightTotal > 0 ? Math.round((sharedKb * ownKb) / weightTotal) : 0;
    slot.ramOwn = Math.round(ownKb / 1024);
    slot.ramShared = Math.round(shareKb / 1024);
    slot.ram = slot.ramOwn + slot.ramShared;
    const previousTier = slot.ramTier || '';
    // เตือนจาก "หน้าเกม" เท่านั้น เพราะเป็นส่วนเดียวที่ปิดจอแล้วคืนแรมได้จริง
    slot.ramHigh = slot.ramOwn >= RAM_WARN_MB;
    slot.ramTier = slot.ramOwn >= RAM_TIER_CRITICAL_MB
      ? 'critical'
      : slot.ramOwn >= RAM_TIER_HIGH_MB
        ? 'high'
        : slot.ramOwn >= RAM_WARN_MB
          ? 'warn'
          : '';
    if (slot.ramTier && slot.ramTier !== previousTier) {
      appendLog('memory.log', `slot${slot.index + 1} page ${slot.ramOwn} MB shared ${slot.ramShared} MB total ${slot.ram} MB tier=${slot.ramTier} processes=${slot.ramProcesses}`);
      if (slot.ramTier === 'critical') {
        notifyOnce(
          `ram-${slot.index}`,
          `จอ #${slot.index + 1} ใช้ RAM สูงมาก`,
          `หน้าเกม ${slot.ramOwn.toLocaleString('en-US')} MB (+ ส่วนแบ่ง GPU/utility ${slot.ramShared.toLocaleString('en-US')} MB) — แนะนำกดหลับจอนี้หรือปิดแล้วเปิดใหม่เพื่อคืนแรม`
        );
      }
    }
    return slot.ram;
  });


  lastMetricsTotalMb = Math.round(totalKb / 1024);
  sendToMain('metrics:state', {
    slots: perSlot,
    own: slots.map((slot) => (slot ? slot.ramOwn || 0 : 0)),
    shared: slots.map((slot) => (slot ? slot.ramShared || 0 : 0)),
    cpu: slots.map((slot) => (slot ? slot.cpu || 0 : 0)),
    total: lastMetricsTotalMb,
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
    if (!entry) continue;
    // ห้ามข้าม early เมื่อ webContents ของเนื้อหาถูกปิดไปแล้ว ไม่งั้นแถบหัวจะค้างบนจอ
    const contentAlive = Boolean(entry.view && !entry.view.webContents.isDestroyed());
    const rect = toolRects[name];
    const visible = Boolean(visibleTools[name] && contentAlive && rect && rect.width > 40 && rect.height > 40);
    try { if (contentAlive) entry.view.webContents.setBackgroundThrottling(!visible); } catch { /* ignore */ }
    if (visible) {
      scheduleToolIdleClose(name, false);
      entry.view.setBounds({ x: rect.x, y: rect.y, width: rect.width, height: rect.height });
      if (!entry.attached || !isViewInWindow(entry.view)) {
        attachChildView(entry.view);
        entry.attached = true;
        attachedViewChanged = true;
      }
      if (!isViewVisible(entry.view)) {
        showView(entry.view);
        attachedViewChanged = true;
      }
    } else if (entry.attached || isViewInWindow(entry.view)) {
      if (isViewInWindow(entry.view)) {
        hideView(entry.view);
      }
      entry.attached = isViewInWindow(entry.view);
      attachedViewChanged = true;
      // ซ่อนไว้นาน ๆ = คืนแรม: ปิด WebContents ของวิกิ/บิ้วทิ้ง (ไม่กระทบเกม)
      scheduleToolIdleClose(name, true);
    }
    const headerRect = toolHeaderRects[name];
    const showHeader = Boolean(visible && entry.headerView && headerRect && headerRect.width > 40 && headerRect.height > 12);
    if (showHeader) {
      entry.headerView.setBounds(headerRect);
      if (!entry.headerAttached || !isViewInWindow(entry.headerView)) {
        attachChildView(entry.headerView);
        entry.headerAttached = true;
        attachedViewChanged = true;
      }
      if (!isViewVisible(entry.headerView)) {
        showView(entry.headerView);
        attachedViewChanged = true;
      }
    } else if (entry.headerAttached || isViewInWindow(entry.headerView)) {
      if (isViewInWindow(entry.headerView)) {
        hideView(entry.headerView);
      }
      entry.headerAttached = isViewInWindow(entry.headerView);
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

// ส่งรายการเครื่องมือที่ "เปิดอยู่จริง" (มี WebContents ค้างอยู่) ให้แถบแท็บ
function sendWorkspaceState() {
  sendToMain('workspace:state', {
    active: activeWorkspace,
    // telemetry ที่ปิดด้วยปุ่ม ✕ ยังเก็บ webContents ไว้รับแจ้งเตือน แต่ไม่นับว่าเปิดอยู่
    // ไม่งั้นแท็บเครื่องมือจะกลับมาทุกครั้งที่กด ✕ ทั้งที่ปิดแล้ว (ซ่อน != ปิด)
    opened: Object.keys(toolViews).filter((key) => toolViews[key] && toolViews[key].closedByUser !== true),
    // "เปิดอยู่" กับ "แสดงอยู่" คนละอย่าง: view ที่ซ่อนไว้ยังนับว่า opened
    visible: Object.keys(visibleTools).filter((key) => Boolean(visibleTools[key]))
  });
}

// ปิดหน้าต่างเครื่องมือ (วิกิ/บิ้ว) ที่ไม่ใช้งาน — เป็น WebContents ของแอป ไม่ใช่ของเกม
// ซ่อน/ปิดเครื่องมือที่ workspace กำลังเปิดอยู่ = ต้องกลับไปโชว์จอเกม
// ไม่งั้นไม่มี View ไหนถูกแสดงเลย เหลือจอว่างดำ
function restoreGameWorkspace(tool) {
  const anyToolVisible = Object.keys(visibleTools).some((key) => visibleTools[key]);
  if (activeWorkspace === tool || !anyToolVisible) activateWorkspace('games');
}

function closeToolView(tool) {
  // telemetry: คง webContents ไว้เบื้องหลังเพื่อให้ alerts ทำงานแม้ panel ถูกปิด
  if (tool === 'telemetry') {
    const entry = toolViews.telemetry;
    visibleTools.telemetry = false;
    toolRects.telemetry = null;
    toolHeaderRects.telemetry = null;
    if (entry && mainWindow && !mainWindow.isDestroyed()) {
      try { if (entry.attached && entry.view) mainWindow.contentView.removeChildView(entry.view); } catch { /* ignore */ }
      try { if (entry.headerAttached && entry.headerView) mainWindow.contentView.removeChildView(entry.headerView); } catch { /* ignore */ }
    }
    if (entry) {
      entry.attached = false;
      entry.headerAttached = false;
      // คง entry ไว้ (ไม่ destroy webContents) เพื่อให้ alerts ทำงานต่อ
      // ปิด throttling เพื่อให้ setTimeout ทำงานปกติ
      try { entry.view?.webContents?.setBackgroundThrottling?.(false); } catch { /* ignore */ }
      // ปิดด้วยปุ่ม ✕ แล้ว: คงหน้าไว้เงียบ ๆ ให้ alerts ทำงานต่อ แต่ไม่นับเป็นเครื่องมือเปิด
      // ไม่งั้นแท็บเครื่องมือกลับมาทุกครั้งที่กด ✕ ทั้งที่ปิดแล้ว (ซ่อน != ปิด)
      entry.closedByUser = true;
      toolViews.telemetry = entry;
    }
    viewOrderSignature = '';
    restoreGameWorkspace(tool);
    sendToolsState();
    sendWorkspaceState();
    reorderContentViews();
    return;
  }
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
  restoreGameWorkspace(tool);
  sendToolsState();
  sendWorkspaceState();
  reorderContentViews();
}

function scheduleToolIdleClose(tool, hidden) {
  // ผู้ใช้เลือก "ไม่ auto-close": ซ่อนแล้วคงเปิดไว้จนกดปิดเอง
  // เพื่อให้แท็บ/สถานะสะท้อนว่าอะไรยังเปิดอยู่จริง
  if (!TOOL_NAMES.includes(tool)) return;
  clearTimeout(toolIdleTimers[tool]);
  toolIdleTimers[tool] = null;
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
  if (!visible) restoreGameWorkspace(tool);
  if (visible) {
    reorderContentViews(lastSlotFocus, frontToolView);
    sendToMain('tool:focus-state', tool);
  } else if (wasFront) {
    const fallbackKey = frontOverlay.type === 'tool' ? `tool:${frontOverlay.name}` : `game:${lastSlotFocus}`;
    bringWindowToFront(fallbackKey);
  }
  sendToolsState();
  sendWorkspaceState();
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

// ซ่อน/แสดง View โดยไม่ถอดออกจากหน้าต่าง
// ถอด View ออกแล้วพื้นผิวของ WebContents จะถูกทิ้ง เกม (WebGL) ไม่วาดใหม่ = จอดำค้าง
function hideView(view) {
  if (!view) return;
  try {
    view.setVisible(false);
  } catch {
    /* ไม่รองรับ setVisible */
  }
}

function showView(view, wc) {
  if (!view) return;
  try {
    view.setVisible(true);
  } catch {
    /* ไม่รองรับ setVisible */
  }
  try {
    const contents = wc || view.webContents;
    if (contents && !contents.isDestroyed()) contents.invalidate();
  } catch {
    /* ไม่รองรับ */
  }
}

function isViewVisible(view) {
  if (!view) return false;
  try {
    return Boolean(view.getVisible());
  } catch {
    return true;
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
      if (!entry) continue;
      // รวม View ที่ซ่อนด้วย setVisible ด้วย (ยังอยู่ในหน้าต่าง) ไม่งั้นจำนวนไม่ตรงแล้วจัดลำดับเพี้ยน
      if (entry.attached && entry.view) orderedViews.push(entry.view);
      if (entry.headerAttached && entry.headerView) orderedViews.push(entry.headerView);
    }
  }
  // View ที่ยังค้างอยู่ในหน้าต่างแต่ไม่อยู่ในลำดับ: ต่อท้ายไว้ กันการจับคู่เนื้อหา/แถบหัวผิด
  for (const child of mainWindow.contentView.children || []) {
    if (!orderedViews.includes(child)) orderedViews.push(child);
  }
  // เทียบกับลำดับจริงในหน้าต่างตรง ๆ (ลายเซ็นเดิมไม่เห็น View ที่ซ่อนด้วย setVisible)
  const currentChildren = mainWindow.contentView.children || [];
  if (currentChildren.length === orderedViews.length && orderedViews.every((view, index) => currentChildren[index] === view)) {
    return;
  }
  viewOrderSignature = windowViewSignature();
  // ย้ายเฉพาะ View ที่ลำดับยังไม่ตรง — ไม่ถอดออกแล้วใส่กลับทั้งชุด
  // การถอด/ใส่ซ้ำทำให้พื้นผิวของเกม (WebGL) และหน้าวิกิหาย กลายเป็นจอดำ/จอขาว
  orderedViews.forEach((view, index) => {
    try {
      const children = mainWindow.contentView.children;
      if (Array.isArray(children) && children[index] === view) return;
      mainWindow.contentView.addChildView(view, index);
    } catch { /* view detached */ }
  });
}

function activateWorkspace(workspace) {
  if (!['games', 'game1', 'game2', 'game3', 'game4', ...TOOL_NAMES].includes(workspace)) return;
  if (TOOL_NAMES.includes(workspace) && !toolViews[workspace]) createToolView(workspace);
  activeWorkspace = workspace;
  for (const slot of slots) {
    if (!slot) continue;
    const slotVisible = workspace === 'games' || workspace === `game${slot.index + 1}`;
    setSlotThrottling(slot);
    applySlotBounds(slot);
  }
  applyToolBounds();
  reorderContentViews(lastSlotFocus, frontToolView);
  sendWorkspaceState();
}

function createToolView(tool, targetUrl) {
  if (!TOOL_NAMES.includes(tool)) return null;
  if (toolViews[tool]) { toolViews[tool].closedByUser = false; return toolViews[tool]; }
  const destination = tool === 'help' || tool === 'telemetry' || tool === 'pricebook'
    ? ''
    : tool === 'planner'
      ? PLANNER_URL
      : tool === 'manual'
        ? MANUAL_URL
        : (tool === 'lab' || tool === 'lab2' || tool === 'lab3')
          ? (targetUrl || 'https://wikimer.pages.dev/lab/')
          : isWikiPageUrl(targetUrl) ? targetUrl : WIKI_URL;
  const view = new WebContentsView({ webPreferences: {
    preload: path.join(__dirname, tool === 'help'
      ? 'help-preload.js'
      : tool === 'telemetry'
        ? path.join('telemetry', 'panel-preload.js')
        : tool === 'pricebook' ? 'pricebook-preload.js' : 'tool-content-preload.js'),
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
  sendWorkspaceState();
  view.webContents.setBackgroundThrottling(true);
  view.webContents.on('focus', () => focusToolView(tool));
  view.webContents.setWindowOpenHandler(({ url }) => {
    openExternalSafe(url);
    return { action: 'deny' };
  });
  view.webContents.on('will-navigate', (event, url) => {
    if (!isHttpUrl(url)) event.preventDefault();
  });
  // Inject minimal theme CSS into lab pages to match app dark/gold theme
  if (tool === 'lab' || tool === 'lab2' || tool === 'lab3') {
    view.webContents.on('did-finish-load', () => {
      const labThemeCss = `
        body { background: #0d0b08 !important; color: #f5eee0 !important; font-family: "Segoe UI", "Leelawadee UI", "Noto Sans Thai", system-ui, sans-serif !important; }
        a { color: #e8c27c !important; }
        ::selection { background: rgba(232, 194, 124, 0.3) !important; }
      `;
      view.webContents.insertCSS(labThemeCss).catch(() => {});
    });
  }
  entry.loadPromise = (tool === 'help'
    ? view.webContents.loadFile(path.join(__dirname, 'help.html'))
    : tool === 'pricebook'
      ? view.webContents.loadFile(path.join(__dirname, 'pricebook.html'))
      : tool === 'telemetry'
        ? view.webContents.loadURL('nc-telemetry://app/panel.html')
        : view.webContents.loadURL(destination)).catch(() => {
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

function showToolsMenu() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const labels = { wiki: 'วิกิเกม', planner: 'จำลองบิ้ว', manual: 'คู่มือ by JAMESMER', help: 'คู่มือการใช้งาน', telemetry: 'เทเลเมทรี', pricebook: 'สมุดราคาตลาด', lab: 'แล็บ 1', lab2: 'แล็บ 2', lab3: 'แล็บ 3' };
  const menuItem = (name) => ({ label: labels[name] || name, click: () => sendToMain('tool:tab-select', name) });
  Menu.buildFromTemplate([
    ...['wiki', 'planner', 'manual', 'pricebook', 'help'].map(menuItem),
    { type: 'separator' },
    ...['lab', 'lab2', 'lab3'].map(menuItem),
  ]).popup({ window: mainWindow });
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
  if ((tool === 'lab' || tool === 'lab2' || tool === 'lab3') && targetUrl && entry) {
    const navigation = existing
      ? entry.view.webContents.loadURL(targetUrl).catch(() => {})
      : Promise.resolve(entry.loadPromise).then(() => entry.view.webContents.loadURL(targetUrl).catch(() => {}));
    void navigation;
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
  const code = String(input.code || '').toLowerCase();
  // บางแพลตฟอร์มส่ง input.key เป็น control character เมื่อกด Ctrl — เช็ก code ด้วย
  const keyMatches = String(input.key || '').toLowerCase() === key
    || code === `key${key}`
    || code === key;
  return keyMatches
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
      appendLog('wiki.log', `lookup via before-input-event (${getSlotIndex ? `slot${Number(getSlotIndex()) + 1}` : 'main'})`);
      openWikiLookup(getSlotIndex ? getSlotIndex() : lastSlotFocus);
    }
  });
}

function ensureWikiPopup() {
  if (wikiPopup && !wikiPopup.isDestroyed()) return wikiPopup;

  const cursor = screen.getCursorScreenPoint();
  const display = screen.getDisplayNearestPoint(cursor);
  const area = display.workArea;
  const width = 424;
  const height = 600;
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

/* ------------------------------------------------------------------ */
/* สมุดราคาตลาด (Price Book)                                          */
/* ------------------------------------------------------------------ */

// อ่าน state ที่ตลาดในเกมโหลดอยู่แล้ว (การ์ด/ราคากลาง/ยอดขาย/กราฟ)
// ทำงานใน MAIN world ของหน้าเกม แต่ไม่เรียก RPC และไม่แตะ UI ของเกม
const MARKET_SNAPSHOT_SCRIPT = `(() => {
  const N = window.NC;
  if (!N || !N.CMarket || typeof N.CMarket.state !== 'function') return { ok: false, reason: 'no-game' };
  let S = null;
  try { S = N.CMarket.state(); } catch (error) { S = null; }
  if (!S) return { ok: false, reason: 'no-market' };
  const num = (value) => (Number.isFinite(Number(value)) ? Number(value) : null);
  const nameOf = (k, id) => { try { return String(N.CMarket.nameOf(k, id) || '').trim(); } catch (error) { return ''; } };
  const kindOf = (k, id) => { try { return String(N.CMarket.kindWord(k, id) || '').trim(); } catch (error) { return ''; } };
  const split = (key) => {
    const text = String(key || '');
    const at = text.indexOf(':');
    return at < 0 ? { k: '', id: text } : { k: text.slice(0, at), id: text.slice(at + 1) };
  };
  const items = new Map();
  const add = (key) => {
    if (!key || items.has(key)) return items.get(key) || null;
    const { k, id } = split(key);
    const rec = {
      key, k, id, name: nameOf(k, id) || id, kind: kindOf(k, id),
      median: null, low: null, high: null, last: null, lastAt: 0,
      sales: 0, pieces: 0, cheapest: null, forSale: 0, listings: 0, sellers: 0,
      grade: null, ref: null, avg: null, before: null, hot: false
    };
    items.set(key, rec);
    return rec;
  };
  const cards = Array.isArray(S.res && S.res.cards) ? S.res.cards : [];
  for (const card of cards) {
    const rec = add(card && card.key);
    if (!rec) continue;
    rec.cheapest = num(card.cheapest);
    rec.forSale = num(card.n) || 0;
    rec.listings = num(card.listings) || 0;
    rec.sellers = num(card.sellers) || 0;
    rec.grade = num(card.g);
    rec.ref = num(card.ref);
  }
  const med = S.med && typeof S.med === 'object' ? S.med : {};
  for (const [key, stat] of Object.entries(med)) {
    if (!stat || typeof stat !== 'object') continue;
    const rec = add(key);
    if (!rec) continue;
    rec.median = num(stat.median);
    rec.low = num(stat.low);
    rec.high = num(stat.high);
    rec.last = num(stat.last);
    rec.lastAt = num(stat.lastAt) || 0;
    rec.sales = num(stat.sales) || rec.sales;
    rec.pieces = num(stat.pieces) || rec.pieces;
  }
  const hot = Array.isArray(S.hot) ? S.hot : [];
  for (const row of hot) {
    const rec = add(row && row.key);
    if (!rec) continue;
    rec.hot = true;
    if (!rec.sales) rec.sales = num(row.sales) || 0;
    if (rec.median == null) rec.median = num(row.avg);
    if (!rec.forSale && row.open) rec.forSale = num(row.open.pieces) || 0;
    if (!rec.listings && row.open) rec.listings = num(row.open.listings) || 0;
    if (rec.cheapest == null && row.open) rec.cheapest = num(row.open.cheapest);
    rec.avg = num(row.avg);
    rec.before = num(row.before);
  }
  const list = Array.isArray(S.list) ? S.list : [];
  const listings = [];
  for (const row of list.slice(0, 200)) {
    if (!row) continue;
    const key = row.k && row.itemId ? row.k + ':' + row.itemId : null;
    const rec = key ? add(key) : null;
    listings.push({
      key,
      seller: String(row.seller || ''),
      price: num(row.price),
      n: num(row.n) || 0,
      state: String(row.state || ''),
      expires: num(row.expires) || 0,
      taxPct: num(row.taxPct),
      grade: row.copy ? num(row.copy.g) : null,
      score: num(row.sc),
      copy: row.copy && typeof row.copy === 'object' ? row.copy : null,
      at: num(row.at) || 0
    });
    if (rec && rec.cheapest == null) rec.cheapest = num(row.price);
  }
  const charts = {};
  const chartSrc = S.charts && typeof S.charts === 'object' ? S.charts : {};
  for (const [chartKey, entry] of Object.entries(chartSrc)) {
    const view = entry && entry.v ? entry.v : null;
    if (!view || !Array.isArray(view.buckets)) continue;
    const key = view.key || chartKey.split('|')[0];
    charts[key] = {
      range: String(view.range || ''),
      step: num(view.step),
      from: num(view.from),
      buckets: view.buckets.slice(0, 240).map((bucket) => ({
        t: num(bucket.t) || 0,
        avg: num(bucket.avg),
        lo: num(bucket.lo),
        hi: num(bucket.hi),
        n: num(bucket.n) || 0
      }))
    };
  }
  // แค็ตตาล็อกทั้งเกม: ค้นหา/เฝ้าราคาไอเทมที่ยังไม่มีใครขายได้
  const catalog = [];
  const seenCatalog = new Set();
  const pushCatalog = (k, id, name, kind, meta) => {
    const key = k + ':' + id;
    if (!id || seenCatalog.has(key)) return;
    seenCatalog.add(key);
    catalog.push({ key, name: String(name || '').trim() || id, kind: kind || '', info: (meta && typeof meta === 'object') ? meta : null });
  };
  const addDict = (k, dict, kindOf) => {
    if (!dict || typeof dict !== 'object') return;
    for (const [id, row] of Object.entries(dict)) {
      const name = row && typeof row === 'object'
        ? (row.name || row.th || row.title || row.label || '')
        : '';
      pushCatalog(k, id, name, kindOf ? kindOf(id, row) : '', row);
    }
  };
  const fashionSlot = (row) => row && typeof row === 'object' && (row.slot === 'hair' || row.slot === 'glasses');
  addDict('item', N.ITEMS, (id, row) => (fashionSlot(row) ? 'แฟชั่น' : ''));
  addDict('mat', N.MATERIALS);
  addDict('rune', N.BL && N.BL.RUNES);
  // ยา/สัตว์เลี้ยง/แฟชั่น (ลุค) อยู่นอกพจนานุกรมไอเทม
  if (N.POT && Array.isArray(N.POT.LIST)) {
    for (const pot of N.POT.LIST) if (pot && pot.id) pushCatalog('pot', pot.id, pot.name, '', pot);
  }
  for (const [id, pet] of Object.entries(N.PETS || {})) {
    if (!pet || typeof pet !== 'object') continue;
    pushCatalog('pet', pet.gid || id, pet.name, '', pet);
  }
  try {
    const pieces = N.LookPieces && typeof N.LookPieces.list === 'function' ? N.LookPieces.list() : [];
    for (const piece of Array.isArray(pieces) ? pieces : []) {
      if (!piece || !piece.id) continue;
      let name = '';
      try { name = N.LookPieces.name ? N.LookPieces.name(piece) : ''; } catch (error) { /* ไม่มีชื่อ */ }
      pushCatalog('look', piece.id, name, '', piece);
    }
  } catch (error) {
    /* แฟชั่นโหลดไม่ได้: ข้าม */
  }
  // ของในกระเป๋าตัวละคร (อ่านอย่างเดียว) เอาไว้เทียบมูลค่า
  const inventory = [];
  try {
    const entries = N.Inv && typeof N.Inv.entries === 'function' ? N.Inv.entries() : [];
    for (const entry of Array.isArray(entries) ? entries : []) {
      if (!entry || !entry.id) continue;
      const kindMap = { mat: 'mat', pot: 'pot', rune: 'rune', pet: 'pet', look: 'look' };
      const k = kindMap[entry.kind] || 'item';
      inventory.push({
        key: k + ':' + entry.id,
        k,
        id: String(entry.id),
        name: String(entry.name || (entry.M && entry.M.name) || entry.id),
        n: num(entry.n) || 0,
        npc: num(entry.val) || 0,
        kind: String(entry.kind || '')
      });
    }
  } catch (error) {
    /* กระเป๋าอ่านไม่ได้: ปล่อยว่าง */
  }
  const all = [...items.values()];
  return {
    ok: true,
    at: Date.now(),
    source: 'game',
    total: num(S.res && S.res.total) || 0,
    pages: num(S.pages) || 0,
    range: String(S.range || ''),
    filter: S.f && typeof S.f === 'object' ? { sort: String(S.f.sort || ''), q: String(S.f.q || '') } : null,
    items: all.slice(0, 4000),
    catalog: catalog.slice(0, 6000),
    inventory: inventory.slice(0, 400),
    listings,
    charts,
    gameWatch: Array.isArray(S.watch) ? S.watch.slice(0, 60).map((row) => String((row && row.key) || row || '')) : []
  };
})()`;

// ดึงราคา/ยอดขาย/ไอคอนจากเกมแบบ on-demand ผ่าน MarketBoard (อ่านอย่างเดียว ไม่ซื้อ/ขาย)
function marketPricesScript(keys) {
  return `(async () => {
    const MB = window.NC && window.NC.MarketBoard;
    if (!MB || typeof MB.ask !== 'function') return { ok: false, reason: 'no-game' };
    const keys = ${JSON.stringify(keys)};
    try { MB.ask(keys); } catch (error) { return { ok: false, reason: 'error' }; }
    const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const until = Date.now() + 6000;
    // รอจน RPC ตอบ (ไม่ใช่รอให้ทุกคีย์มีราคา — คีย์ที่ตลาดไม่มีข้อมูลจะค้างจนหมดเวลา)
    while (Date.now() < until) {
      if (!MB.busy || !MB.busy.prices) break;
      await sleep(120);
    }
    await sleep(120);
    const prices = {};
    for (const key of keys) prices[key] = MB.price(key);
    return { ok: true, prices };
  })()`;
}

function marketSalesScript(key) {
  return `(async () => {
    const MB = window.NC && window.NC.MarketBoard;
    if (!MB || typeof MB.askSales !== 'function') return { ok: false, reason: 'no-game' };
    const key = ${JSON.stringify(key)};
    try { MB.askSales(key); } catch (error) { return { ok: false, reason: 'error' }; }
    const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const until = Date.now() + 5000;
    while (Date.now() < until) {
      if (!MB.busy || !MB.busy['s' + key]) break;
      await sleep(120);
    }
    await sleep(120);
    const row = MB.sales && MB.sales[key];
    return { ok: true, sales: row && Array.isArray(row.v) ? row.v.slice(0, 90) : [], at: (row && row.t) || 0 };
  })()`;
}

function marketIconsScript(keys) {
  return `(async () => {
    const N = window.NC || {};
    if (!N.CMarket) return { ok: false, reason: 'no-game' };
    const keys = ${JSON.stringify(keys)};
    const out = {};
    const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const split = (key) => {
      const text = String(key || '');
      const at = text.indexOf(':');
      return at < 0 ? { k: '', id: text } : { k: text.slice(0, at), id: text.slice(at + 1) };
    };
    const fromPic = (k, id) => {
      try {
        const html = N.CMarket.pic(k, id);
        const match = /src="([^"]+)"/.exec(String(html || ''));
        if (!match || !match[1]) return '';
        // ใช้ path แบบ relative: service worker ของเกมเสิร์ฟไฟล์เฉพาะแบบ relative
        return match[1];
      } catch (error) { return ''; }
    };
    // รูปวัสดุ/ยาเป็นไฟล์ในเกม: เปิดในหน้าเกมแล้ววาดเป็น data URL (หน้าเครื่องมืออยู่อีก origin โหลดตรงไม่ได้)
    const toData = (url) => new Promise((resolve) => {
      if (!url) return resolve('');
      if (url.startsWith('data:')) return resolve(url);
      const img = new Image();
      img.style.display = 'none';
      // ต้องต่อเข้าเอกสารก่อน เกมถึงจะโหลดไฟล์ภาพจาก cache ให้
      try { document.body.append(img); } catch (error) { /* ignore */ }
      let settled = false;
      const finish = (value) => {
        if (settled) return;
        settled = true;
        try { img.remove(); } catch (error) { /* ignore */ }
        resolve(value);
      };
      img.onload = () => {
        try {
          const size = 64;
          const canvas = document.createElement('canvas');
          canvas.width = size; canvas.height = size;
          canvas.getContext('2d').drawImage(img, 0, 0, size, size);
          finish(canvas.toDataURL('image/png'));
        } catch (error) { finish(''); }
      };
      img.onerror = () => finish('');
      setTimeout(() => finish(''), 2500);
      img.src = url;
    });
    for (const key of keys) {
      const { k, id } = split(key);
      if (k === 'item' || k === 'pet') continue;
      const data = await toData(fromPic(k, id));
      if (data) out[key] = data;
    }
    const itemKeys = [];
    for (const key of keys) {
      const { k, id } = split(key);
      if ((k === 'item' || k === 'pet') && id && typeof N.itemIconURL === 'function') itemKeys.push({ key, id });
    }
    for (let round = 0; round < 34 && itemKeys.length; round += 1) {
      let pending = false;
      for (const pair of itemKeys) {
        if (out[pair.key]) continue;
        try {
          const ready = typeof N.itemReady !== 'function' || N.itemReady(pair.id);
          if (!ready) { pending = true; continue; }
          const url = N.itemIconURL(pair.id, 64);
          if (url && url.length > 300) out[pair.key] = url;
          else pending = true;
          const canvas = N.itemIcon ? N.itemIcon(pair.id, 64) : null;
          if (canvas && canvas.ncIcon && canvas.ncIcon.pending) pending = true;
        } catch (error) { /* ไอคอนของไอดีนี้ยังไม่มี */ }
      }
      if (!pending) break;
      await sleep(120);
    }
    return { ok: true, icons: out };
  })()`;
}

async function readFromGameSlot(script, timeoutMs = 8000) {
  const order = [];
  if (Number.isInteger(lastSlotFocus) && slots[lastSlotFocus]) order.push(lastSlotFocus);
  for (const slot of slots) {
    if (slot && !order.includes(slot.index)) order.push(slot.index);
  }
  for (const index of order) {
    const slot = slots[index];
    if (!slot || !slot.wc || slot.wc.isDestroyed() || slot.error || slot.sleeping) continue;
    try {
      const result = await withTimeout(slot.wc.executeJavaScript(script, false), timeoutMs, null);
      if (result && result.ok) {
        return { ...result, slot: index, slotName: slot.headerName || `จอ #${index + 1}` };
      }
    } catch {
      /* จอนี้อ่านไม่ได้ ลองจอถัดไป */
    }
  }
  return { ok: false, reason: 'no-game' };
}

function pricebookSnapshotFile() {
  return path.join(app.getPath('userData'), 'pricebook-snapshot.json');
}

function loadPricebookSnapshotCache() {
  try {
    const raw = JSON.parse(fs.readFileSync(pricebookSnapshotFile(), 'utf8'));
    if (raw && Array.isArray(raw.items)) return raw;
  } catch {
    /* ไม่มี cache ก็ไม่เป็นไร */
  }
  return null;
}

function savePricebookSnapshotCache(snapshot) {
  try {
    fs.mkdirSync(path.dirname(pricebookSnapshotFile()), { recursive: true });
    writeJsonAtomic(pricebookSnapshotFile(), snapshot);
  } catch (error) {
    appendLog('pricebook.log', `บันทึก snapshot ตลาดไม่สำเร็จ: ${(error && error.message) || error}`);
  }
}

async function readMarketSnapshot() {
  if (!pricebookLastSnapshot) pricebookLastSnapshot = loadPricebookSnapshotCache();
  const order = [];
  if (Number.isInteger(lastSlotFocus) && slots[lastSlotFocus]) order.push(lastSlotFocus);
  for (const slot of slots) {
    if (slot && !order.includes(slot.index)) order.push(slot.index);
  }
  let empty = null;
  // ลองจอที่ไม่ได้พักก่อน แล้วค่อยจอที่พัก (auk ตลาดอาจเปิดอยู่ในจอที่พัก)
  const orderedSlots = order.slice().sort((a, b) => {
    const sa = slots[a] && slots[a].sleeping ? 1 : 0;
    const sb = slots[b] && slots[b].sleeping ? 1 : 0;
    return sa - sb;
  });
  for (const index of orderedSlots) {
    const slot = slots[index];
    if (!slot || !slot.wc || slot.wc.isDestroyed() || slot.error) continue;
    try {
      const result = await withTimeout(slot.wc.executeJavaScript(MARKET_SNAPSHOT_SCRIPT, false), 4000, null);
      if (result && result.ok) {
        if (Array.isArray(result.items) && result.items.length) {
          pricebookLastSnapshot = result;
          savePricebookSnapshotCache(result);
          return { ...result, slot: index, slotName: slot.headerName || `จอ #${index + 1}` };
        }
        empty = { ...result, slot: index, slotName: slot.headerName || `จอ #${index + 1}` };
      }
    } catch {
      /* จอนี้ยังอ่านไม่ได้ */
    }
  }
  // ไม่มีไอเทม: คืน snapshot ล่าสุดที่เคยอ่านได้ เพื่อไม่ให้หน้าต่างว่างเปล่า
  if (empty) return empty;
  if (pricebookLastSnapshot) return { ...pricebookLastSnapshot, stale: true };
  return { ok: false, reason: 'closed' };
}

function pricebookFile() {
  return path.join(app.getPath('userData'), 'pricebook.json');
}

function normalizeWatchRow(row) {
  if (!row || typeof row !== 'object') return null;
  const key = String(row.key || '').trim();
  if (!key || key.length > 160) return null;
  const target = Number(row.target);
  return {
    key,
    name: String(row.name || key).slice(0, 120),
    kind: String(row.kind || '').slice(0, 40),
    target: Number.isFinite(target) && target > 0 ? Math.round(target) : 0,
    addedAt: Number(row.addedAt) || 0
  };
}

function loadPricebookWatch() {
  if (pricebookWatch) return pricebookWatch;
  const empty = { watch: [], updatedAt: 0 };
  try {
    const raw = JSON.parse(fs.readFileSync(pricebookFile(), 'utf8'));
    const watch = Array.isArray(raw.watch)
      ? raw.watch.map(normalizeWatchRow).filter(Boolean).slice(0, 80)
      : [];
    pricebookWatch = { watch, updatedAt: Number(raw.updatedAt) || 0 };
  } catch {
    pricebookWatch = empty;
  }
  return pricebookWatch;
}

function savePricebookWatch(rows) {
  const watch = (Array.isArray(rows) ? rows : []).map(normalizeWatchRow).filter(Boolean).slice(0, 80);
  pricebookWatch = { watch, updatedAt: Date.now() };
  try {
    fs.mkdirSync(path.dirname(pricebookFile()), { recursive: true });
    writeJsonAtomic(pricebookFile(), pricebookWatch);
  } catch (error) {
    appendLog('pricebook.log', `บันทึกรายการเฝ้าราคาไม่สำเร็จ: ${(error && error.message) || error}`);
  }
  return pricebookWatch;
}

const marketWikiCache = new Map();

// ดึงรายละเอียดไอเทมจากวิกิ (สกิลเสริม/พาสซีฟ) มาแสดงในสมุดราคา
async function readMarketWiki(expect) {
  const key = String((expect && expect.key) || '').trim();
  const name = String((expect && expect.name) || '').trim();
  const id = String((expect && expect.id) || (key ? key.split(':').slice(1).join(':') : '')).trim();
  const kindKey = String((expect && expect.kindKey) || '').trim();
  const kindText = String((expect && expect.kindText) || '').trim();
  const isCard = kindText.includes('การ์ด');
  if (!name && !id) return { ok: false, reason: 'empty' };
  const cached = key ? marketWikiCache.get(key) : null;
  if (cached && Date.now() - cached.at < 10 * 60 * 1000) return cached.value;
  try {
    const search = await searchWiki(name || id);
    const rows = [];
    if (search && search.exact) rows.push(search.exact);
    if (search && Array.isArray(search.results)) rows.push(...search.results);
    const shortId = (row) => String((row && row.sourceId) || '').split(':').pop();
    const pick = rows.find((row) => row && id && shortId(row) === id)
      || rows.find((row) => row && name && String(row.name || '').trim() === name)
      || rows[0]
      || null;
    if (!pick || !pick.url) return { ok: false, reason: 'not-found' };
    const panel = await withTimeout(readWikiPanel(pick.url, {
      name: pick.name,
      nameThai: pick.nameThai,
      id: id || pick.sourceId,
      icon: pick.icon,
      kind: isCard ? 'card' : kindKey === 'mat' ? 'material' : kindKey === 'rune' ? 'rune' : undefined,
      card: isCard
    }), 25000, null);
    if (!panel) return { ok: false, reason: 'timeout' };
    const value = {
      ok: true,
      url: pick.url,
      title: pick.name || name,
      html: panel.html,
      styles: panel.styles,
      fonts: panel.fonts
    };
    if (key) {
      marketWikiCache.set(key, { at: Date.now(), value });
      if (marketWikiCache.size > 120) marketWikiCache.delete(marketWikiCache.keys().next().value);
    }
    return value;
  } catch (error) {
    return { ok: false, reason: 'error', message: String((error && error.message) || error || '') };
  }
}

function openTelemetryPopout(tabId) {
  if (telemetryPopoutWindow && !telemetryPopoutWindow.isDestroyed()) {
    telemetryPopoutWindow.show();
    telemetryPopoutWindow.focus();
    return telemetryPopoutWindow;
  }
  const query = new URLSearchParams({ popout: '1' });
  const numericTab = Number(tabId);
  if (Number.isFinite(numericTab)) query.set('tabId', String(numericTab));
  telemetryPopoutWindow = new BrowserWindow({
    width: 760,
    height: 1000,
    minWidth: 360,
    minHeight: 480,
    backgroundColor: '#0b0f17',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'telemetry', 'panel-preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });
  const telMenu = Menu.buildFromTemplate([
    {
      label: 'ไฟล์',
      submenu: [
        {
          label: 'ปิดหน้าต่าง (ปิดจริง)',
          accelerator: 'CmdOrCtrl+W',
          click: () => {
            if (telemetryPopoutWindow && !telemetryPopoutWindow.isDestroyed()) {
              telemetryPopoutWindow._reallyClose = true;
              telemetryPopoutWindow.close();
            }
          }
        },
        { type: 'separator' },
        {
          label: 'ซ่อน (alerts ยังทำงาน)',
          click: () => { telemetryPopoutWindow?.hide(); }
        }
      ]
    }
  ]);
  telemetryPopoutWindow.setMenu(telMenu);
  telemetryPopoutWindow.webContents.setWindowOpenHandler(({ url }) => {
    openExternalSafe(url);
    return { action: 'deny' };
  });
  telemetryPopoutWindow.webContents.on('will-navigate', (event, url) => {
    if (!String(url).startsWith('nc-telemetry://app/')) event.preventDefault();
  });
  telemetryPopoutWindow.once('ready-to-show', () => telemetryPopoutWindow?.show());
  telemetryPopoutWindow.webContents.once('did-fail-load', () => telemetryPopoutWindow?.show());
  telemetryPopoutWindow.on('close', (e) => {
    // ซ่อนแทนการปิด เพื่อให้ alerts ยังทำงานแม้ panel ถูกปิด
    if (!telemetryPopoutWindow?._reallyClose) {
      e.preventDefault();
      telemetryPopoutWindow?.hide();
    }
  });
  telemetryPopoutWindow.on('closed', () => { telemetryPopoutWindow = null; });
  telemetryPopoutWindow.loadURL(`nc-telemetry://app/panel.html?${query.toString()}`).catch(() => {
    /* หน้าโหลดไม่ขึ้น: หน้าต่างจะแสดง error ของ Chromium */
  });
  return telemetryPopoutWindow;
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
    return { text: '', source: 'none', candidates: [], details: null };
  }

  // เกมเป็น Canvas: ลองอ่านข้อความที่เลือก/ไอเทมที่ชี้อยู่ก่อน ถ้าไม่ได้ค่อยใช้ Clipboard
  const script = '(' + readGameTextInPage.toString() + ')()';

  try {
    const result = await withTimeout(slot.wc.executeJavaScript(script, false), 2600, null);
    const details = result && result.details ? result.details : null;
    const candidates = result && Array.isArray(result.candidates) ? result.candidates.slice(0, 6) : [];
    if (result && result.text) {
      const text = String(result.text).slice(0, 80);
      if (await isKnownItemName(text)) {
        return { text, source: result.source === 'selection' ? 'selection' : 'hover', details, candidates };
      }
    }
    if (candidates.length) {
      for (const candidate of candidates) {
        if (await isKnownItemName(candidate)) {
          return { text: String(candidate).slice(0, 80), source: 'hover', details, candidates };
        }
      }
    }
  } catch {
    /* อ่านหน้าเว็บไม่ได้ */
  }

  return { text: '', source: 'none', candidates: [], details: null };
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

  // ไม่มีไอเทมที่ชี้ตรง ๆ แต่เจอแผง/การ์ดในเกม — ส่งรายชื่อที่อ่านได้ไปให้ผู้ใช้เลือก
  return {
    text: '',
    source: 'none',
    clipboardIgnored: Boolean(clipboardText),
    candidates: Array.isArray(fromGame.candidates) ? fromGame.candidates : [],
    details: fromGame.details || null
  };
}

async function openWikiLookup(slotIndex) {
  const index = Number.isInteger(slotIndex) ? slotIndex : lastSlotFocus;
  const slot = slots[index] || slots[0] || null;
  ensureWikiPopup();
  const token = ++wikiLookupSeq;
  deliverWikiLookup({ stage: 'reading', token });
  let found = { text: '', source: 'none', candidates: [], details: null };
  try {
    found = (await collectLookupText(slot)) || found;
  } catch {
    /* ใช้ OCR ในเครื่องเป็นทางสำรอง */
  }
  if (!found.text) {
    const ocrText = await readGameTextWithOcr(slot);
    if (ocrText) found = { ...found, text: ocrText, source: 'hover' };
  }
  if (!found.text) {
    const clipboardText = await readClipboardText();
    if (clipboardText && clipboardText !== clipboardBaseline && clipboardText !== lastAutoClipboard && await isKnownItemName(clipboardText)) {
      found = { ...found, text: clipboardText, source: 'clipboard', clipboardIgnored: false };
      lastAutoClipboard = clipboardText;
    }
  }
  if (token !== wikiLookupSeq) return;
  const itemName = String(found.text || '');
  // ชื่อการ์ดในเกมมีคำว่า "การ์ด" นำหน้า — ค้นวิกิโดยไม่ต้องใส่คำนี้
  const query = itemName.replace(/^(?:การ์ด|card)\s*/i, '').trim();
  deliverWikiLookup({
    stage: 'ready',
    token,
    query,
    source: found.source || 'none',
    details: found.details || null,
    candidates: Array.isArray(found.candidates) ? found.candidates : [],
    clipboardIgnored: Boolean(found.clipboardIgnored)
  });
  if (wikiPopup && !wikiPopup.isDestroyed()) {
    if (wikiPopup.isMinimized()) wikiPopup.restore();
    wikiPopup.show();
    wikiPopup.focus();
  }
  if (query) lastGameLookup = { index, text: itemName, source: found.source === 'clipboard' ? 'clipboard' : 'game' };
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
/* App Task Manager                                                    */
/* ------------------------------------------------------------------ */

function collectProcessList() {
  const uiPid = mainWindow && !mainWindow.isDestroyed() ? mainWindow.webContents.getOSProcessId() : 0;
  const known = new Map();
  try { if (processWindow && !processWindow.isDestroyed()) known.set(processWindow.webContents.getOSProcessId(), 'Task Manager'); } catch { /* ignore */ }
  for (const slot of slots) {
    if (!slot) continue;
    try { if (slot.wc && !slot.wc.isDestroyed()) known.set(slot.wc.getOSProcessId(), `จอเกม ${slot.index + 1}`); } catch { /* ignore */ }
    try { if (slot.headerView && !slot.headerView.webContents.isDestroyed()) known.set(slot.headerView.webContents.getOSProcessId(), `แถบหัวจอ ${slot.index + 1}`); } catch { /* ignore */ }
  }
  for (const [name, entry] of Object.entries(toolViews || {})) {
    try { if (entry?.view?.webContents && !entry.view.webContents.isDestroyed()) known.set(entry.view.webContents.getOSProcessId(), `เครื่องมือ ${name}`); } catch { /* ignore */ }
  }
  const labelOf = (metric) => {
    if (metric.pid === process.pid) return 'Main process (คุมทั้งแอป)';
    if (metric.type === 'GPU') return 'GPU process (วาดภาพเกม/UI)';
    if (metric.pid === uiPid) return 'UI หลัก (หน้าแอป/Night Mode)';
    if (known.has(metric.pid)) return known.get(metric.pid);
    if (metric.type === 'Utility') return 'Utility (งานเบื้องหลัง)';
    if (metric.type === 'Browser') return 'Main process';
    return metric.type || 'process';
  };
  return app.getAppMetrics().map((metric) => ({
    pid: metric.pid,
    type: metric.type || '',
    label: labelOf(metric),
    memoryMB: Math.round((Number(metric.memory?.workingSetSize) || 0) / 1024),
    cpu: Math.round((Number(metric.cpu?.percentCPUUsage) || 0) * 10) / 10
  })).sort((a, b) => b.memoryMB - a.memoryMB);
}

function openProcessWindow() {
  if (processWindow && !processWindow.isDestroyed()) {
    processWindow.show();
    processWindow.focus();
    return { ok: true };
  }
  const list = collectProcessList();
  const total = list.reduce((sum, entry) => sum + entry.memoryMB, 0);
  const totalCpu = list.reduce((sum, entry) => sum + entry.cpu, 0);
  const html = `<!doctype html><html lang="th"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'"><title>Task Manager · NightCamp Dual</title>
  <style>
    *{box-sizing:border-box;margin:0;padding:0}
    :root{color-scheme:dark;--bg:#080b12;--panel:#0f1623;--line:#223049;--text:#e8eefb;--muted:#8fa0b8;--gold:#ffd184;--green:#4ade80;--cyan:#67e8f9;--red:#fb7185}
    body{background:radial-gradient(1100px 420px at 10% -20%,rgba(255,209,132,.10),transparent 60%),radial-gradient(800px 360px at 105% -10%,rgba(34,211,238,.08),transparent 55%),var(--bg);color:var(--text);font:13px/1.5 "Segoe UI",system-ui,sans-serif;padding:18px;overflow:hidden;display:flex;flex-direction:column;height:100vh}
    .head{display:flex;align-items:flex-start;justify-content:space-between;gap:14px;margin-bottom:14px;flex:none}
    .eyebrow{font-size:9.5px;font-weight:700;letter-spacing:.16em;text-transform:uppercase;color:var(--gold);opacity:.9;margin-bottom:3px}
    h1{font-size:21px;line-height:1.2;font-weight:800;letter-spacing:.2px}
    .sub{color:var(--muted);font-size:11.5px;margin-top:5px;max-width:720px}
    .live{display:inline-flex;align-items:center;gap:6px;padding:5px 10px;border-radius:999px;border:1px solid rgba(74,222,128,.35);background:rgba(74,222,128,.08);color:var(--green);font-size:10.5px;font-weight:700;white-space:nowrap;flex:none}
    .live::before{content:"";width:6px;height:6px;border-radius:50%;background:currentColor;box-shadow:0 0 8px currentColor}
    .stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin-bottom:10px;flex:none}
    .stat{position:relative;overflow:hidden;padding:10px 13px 11px;border:1px solid var(--line);border-radius:10px;background:linear-gradient(180deg,rgba(18,28,44,.9),rgba(12,19,31,.95))}
    .stat::before{content:"";position:absolute;inset:0 auto 0 0;width:2px;background:linear-gradient(180deg,var(--cyan),transparent);opacity:.65}
    .stat-label{color:var(--muted);font-size:9.5px;font-weight:700;letter-spacing:.08em;text-transform:uppercase}
    .stat-value{font-family:ui-monospace,Consolas,monospace;font-size:21px;font-weight:700;margin-top:2px;letter-spacing:-.02em;font-variant-numeric:tabular-nums}
    .stat-value.ram{color:#86efac}
    .stat-value.cpu{color:var(--gold)}
    .stat-value.proc{color:var(--cyan)}
    .stat-note{color:#6f8098;font-size:10px;margin-top:1px}
    .chart-card{flex:none;margin-bottom:10px;padding:9px 12px 8px;border:1px solid var(--line);border-radius:10px;background:rgba(15,22,35,.72)}
    .chart-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:4px;color:var(--muted);font-size:10px;text-transform:uppercase;letter-spacing:.07em;font-weight:700}
    .bar-chart{display:flex;align-items:flex-end;gap:3px;height:68px;padding:0 2px}
    .bar-col{flex:1;display:flex;flex-direction:column;align-items:center;gap:3px;min-width:0}
    .bar-fill{width:100%;border-radius:3px 3px 0 0;transition:height .3s ease;min-height:2px;opacity:.9}
    .bar-label{font-size:8px;color:#6b7a94;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%;text-align:center}
    .table-wrap{flex:1 1 auto;min-height:0;overflow:auto;border:1px solid var(--line);border-radius:10px;background:rgba(15,22,35,.72)}
    table{width:100%;border-collapse:separate;border-spacing:0}
    th,td{padding:7px 10px;border-bottom:1px solid rgba(34,48,73,.6);text-align:left;font-size:12px}
    th{background:rgba(15,22,35,.97);color:var(--muted);font-size:9.5px;font-weight:700;letter-spacing:.07em;text-transform:uppercase;position:sticky;top:0;cursor:pointer;user-select:none;white-space:nowrap}
    th:hover{color:var(--text);background:#172235}
    th .sort{margin-left:4px;opacity:.45}
    th.sorted{color:var(--gold)}
    th.sorted .sort{opacity:1}
    td:nth-child(2),td:nth-child(3),td:nth-child(4){white-space:nowrap;font-variant-numeric:tabular-nums;text-align:right}
    tbody tr:nth-child(even) td{background:rgba(255,255,255,.012)}
    tbody tr:hover td{background:rgba(56,189,248,.055)}
    tr:last-child td{border-bottom:0}
    .type-badge{display:inline-block;padding:1px 6px;border-radius:5px;font-size:9px;font-weight:700;letter-spacing:.02em}
    .type-badge.game{background:rgba(74,222,128,.12);color:#86efac}
    .type-badge.header{background:rgba(103,232,249,.12);color:#a5f3fc}
    .type-badge.tool{background:rgba(192,132,252,.14);color:#d8b4fe}
    .type-badge.gpu{background:rgba(255,209,132,.14);color:var(--gold)}
    .type-badge.main{background:rgba(251,113,133,.14);color:#fda4af}
    .type-badge.util{background:rgba(143,160,184,.14);color:#cbd5e1}
    .mem-bar{height:4px;border-radius:2px;background:#1a2436;margin-top:3px;overflow:hidden}
    .mem-bar-fill{height:100%;border-radius:2px;transition:width .3s ease}
    .refresh-row{display:flex;justify-content:space-between;align-items:center;margin-top:10px;flex:none;gap:8px;flex-wrap:wrap}
    .auto{display:inline-flex;align-items:center;gap:5px;color:var(--muted);font-size:10.5px}
    .auto input{accent-color:var(--gold)}
    .updated{color:#6f8098;font-size:10px;margin-left:4px}
    button{padding:6px 13px;border-radius:7px;border:1px solid #3b4c6b;background:#16233a;color:var(--text);cursor:pointer;font-size:11.5px;font-weight:600;transition:background .15s,border-color .15s}
    button:hover{background:#1f3150;border-color:#5b729a}
    button:active{transform:translateY(1px)}
    button.primary{background:rgba(255,209,132,.12);border-color:rgba(255,209,132,.45);color:var(--gold)}
    button.primary:hover{background:rgba(255,209,132,.2)}
    button:focus-visible,th:focus-visible{outline:2px solid rgba(255,209,132,.7);outline-offset:2px}
    button:disabled{opacity:.55;cursor:default}
    @media (prefers-reduced-motion: reduce){*{transition:none!important}}
    @media (max-width:620px){.stats{grid-template-columns:1fr}.head{flex-direction:column}.live{align-self:flex-start}}
  </style></head><body>
  <div class="head">
    <div>
      <div class="eyebrow">NightCamp Dual · System Monitor</div>
      <h1>Task Manager</h1>
      <div class="sub">ทุกแถวใน Windows Task Manager ชื่อ “NightCamp Dual” — ตารางนี้บอกว่าแถวไหนคืออะไร · หลับ/Night Mode ลด CPU/GPU แต่ไม่คืน RAM — ปิดจอเพื่อคืนแรม</div>
    </div>
    <span class="live">Live · อัปเดตทุก 2 วินาที</span>
  </div>
  <div class="stats">
    <div class="stat"><div class="stat-label">RAM รวม</div><div class="stat-value ram" id="totalRam">${total} MB</div><div class="stat-note">working set ของทุก process</div></div>
    <div class="stat"><div class="stat-label">CPU รวม</div><div class="stat-value cpu" id="totalCpu">${totalCpu}%</div><div class="stat-note">ใช้งานเฉลี่ยทั้งแอป</div></div>
    <div class="stat"><div class="stat-label">Process</div><div class="stat-value proc" id="procCount">${list.length}</div><div class="stat-note">process ที่กำลังทำงาน</div></div>
  </div>
  <div class="chart-card">
    <div class="chart-head"><span>RAM ตาม process</span><span>สูงสุด = 100%</span></div>
    <div class="bar-chart" id="barChart"></div>
  </div>
  <div class="table-wrap"><table><thead><tr>
    <th data-sort="label" tabindex="0" role="button" aria-label="เรียงตามชื่อ process" onclick="sortBy('label')">Process <span class="sort" id="sort-label">↕</span></th>
    <th data-sort="pid" tabindex="0" role="button" aria-label="เรียงตาม PID" onclick="sortBy('pid')">PID <span class="sort" id="sort-pid">↕</span></th>
    <th data-sort="memoryMB" tabindex="0" role="button" aria-label="เรียงตาม RAM" onclick="sortBy('memoryMB')">RAM <span class="sort" id="sort-memoryMB">↕</span></th>
    <th data-sort="cpu" tabindex="0" role="button" aria-label="เรียงตาม CPU" onclick="sortBy('cpu')">CPU <span class="sort" id="sort-cpu">↕</span></th>
  </tr></thead><tbody id="tbody"></tbody></table></div>
  <div class="refresh-row">
    <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
      <label class="auto"><input type="checkbox" id="autoRefresh" checked> อัปเดตอัตโนมัติทุก 2 วินาที</label>
      <span class="updated" id="updatedAt">—</span>
    </div>
    <div style="display:flex;gap:6px"><button id="btnClearCache">ล้างแคช</button><button class="primary" id="btnRefresh">รีเฟรช</button><button onclick="window.close()">ปิด</button></div>
  </div>
  <script>
    let data = ${JSON.stringify(list)};
    let sortKey = 'memoryMB';
    let sortDir = -1;
    const typeOf = (label) => {
      if (label.includes('จอเกม')) return 'game';
      if (label.includes('แถบหัว')) return 'header';
      if (label.includes('เครื่องมือ')) return 'tool';
      if (label.includes('GPU')) return 'gpu';
      if (label.includes('Main process')) return 'main';
      return 'util';
    };
    const typeLabel = (t) => ({game:'เกม',header:'หัว',tool:'เครื่องมือ',gpu:'GPU',main:'หลัก',util:'ยูทิล'}[t]||t);
    function render() {
      const sorted = [...data].sort((a,b) => sortDir*(a[sortKey]-b[sortKey]) || 0);
      // fix string sort
      if (sortKey==='label') sorted.sort((a,b)=>sortDir*a.label.localeCompare(b.label));
      const totalMem = Math.max(1, data.reduce((s,e)=>s+e.memoryMB,0));
      document.getElementById('tbody').innerHTML = sorted.map(e => {
        const t = typeOf(e.label);
        const pct = Math.round(e.memoryMB / totalMem * 100);
        return '<tr><td><span class="type-badge '+t+'">'+typeLabel(t)+'</span> '+e.label+'</td><td>'+e.pid+'</td><td>'+e.memoryMB+' MB<div class="mem-bar"><div class="mem-bar-fill" style="width:'+pct+'%;background:'+(pct>40?'#fb7185':pct>20?'#ffd184':'#4ade80')+'"></div></div></td><td>'+e.cpu+'%</td></tr>';
      }).join('');
      document.getElementById('totalRam').textContent = data.reduce((s,e)=>s+e.memoryMB,0)+' MB';
      document.getElementById('totalCpu').textContent = data.reduce((s,e)=>s+e.cpu,0).toFixed(1)+'%';
      document.getElementById('procCount').textContent = data.length;
      // bar chart
      const maxMem = Math.max(...data.map(e=>e.memoryMB),1);
      document.getElementById('barChart').innerHTML = sorted.map(e => {
        const h = Math.max(2, Math.round(e.memoryMB/maxMem*52));
        const t = typeOf(e.label);
        const colors = {game:'#4ade80',header:'#67e8f9',tool:'#c084fc',gpu:'#ffd184',main:'#fb7185',util:'#94a3b8'};
        return '<div class="bar-col"><div class="bar-fill" style="height:'+h+'px;background:'+(colors[t]||'#93a1ba')+'"></div><div class="bar-label">'+e.label.replace(/[^ก-๙a-zA-Z0-9]/g,'').slice(0,6)+'</div></div>';
      }).join('');
      // sort indicators
      document.querySelectorAll('th').forEach(th=>th.classList.remove('sorted'));
      const th = document.querySelector('th:nth-child('+( ['label','pid','memoryMB','cpu'].indexOf(sortKey)+1)+')');
      if(th){th.classList.add('sorted');document.getElementById('sort-'+sortKey).textContent=sortDir>0?'↑':'↓';}
    }
    function sortBy(key) {
      if (sortKey===key) sortDir*=-1; else {sortKey=key;sortDir=key==='label'?1:-1;}
      document.querySelectorAll('.sort').forEach(s=>s.textContent='↕');
      render();
    }
    let timer = null;
    async function refreshData() {
      try {
        const fresh = await window.processApi.refresh();
        if (fresh && Array.isArray(fresh)) { data = fresh; render(); stamp(); }
      } catch(e){}
    }
    function startAuto() {
      if (timer) clearInterval(timer);
      if (document.getElementById('autoRefresh').checked) {
        timer = setInterval(refreshData, 2000);
      }
    }
    document.getElementById('autoRefresh').addEventListener('change', startAuto);
    document.getElementById('btnRefresh').addEventListener('click', refreshData);
    document.getElementById('btnClearCache').addEventListener('click', async () => {
      const btn = document.getElementById('btnClearCache');
      btn.textContent = 'กำลังล้าง...';
      btn.disabled = true;
      try { await window.processApi.clearCache(); } catch(e){}
      await refreshData();
      btn.textContent = 'ล้างแคช';
      btn.disabled = false;
    });
    const updatedEl = document.getElementById('updatedAt');
    function stamp() {
      if (updatedEl) updatedEl.textContent = 'อัปเดตล่าสุด ' + new Date().toLocaleTimeString('th-TH');
    }
    document.querySelectorAll('th[data-sort]').forEach(th => {
      th.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); sortBy(th.dataset.sort); }
      });
    });
    startAuto();
    render();
    stamp();
  </script>
  </body></html>`;
  processWindow = new BrowserWindow({
    width: 760,
    height: 640,
    parent: mainWindow || undefined,
    modal: false,
    alwaysOnTop: true,
    autoHideMenuBar: true,
    backgroundColor: '#0b111d',
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, preload: path.join(__dirname, 'process-window-preload.js') }
  });
  processWindow.on('closed', () => { processWindow = null; });
  processWindow.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
  return { ok: true };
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
    night: { ...nightState, metricsIntervalMs: currentMetricsIntervalMs(), powerScan: loadNightPowerConfig().scan },
    bot: botManager ? botManager.snapshot() : null
  }));

  ipcMain.handle('bot:config', (_event, payload) => {
    if (!botManager) return null;
    const index = slotIndexFrom(payload && payload.index);
    if (index === null) return { ok: false, message: 'index ของจอไม่ถูกต้อง' };
    const config = payload && payload.config && typeof payload.config === 'object' ? payload.config : {};
    return botManager.update(index, config);
  });
  ipcMain.handle('bot:dry-run', (_event, enabled) => botManager && botManager.setDryRun(Boolean(enabled)));
  ipcMain.handle('bot:toggle', (_event, index) => {
    const slotIndex = slotIndexFrom(index);
    return slotIndex === null ? { ok: false, message: 'index ของจอไม่ถูกต้อง' } : botManager && botManager.toggle(slotIndex);
  });
  ipcMain.handle('bot:inspect', (_event, index) => {
    const slotIndex = slotIndexFrom(index);
    if (!botManager) return { ok: false, message: 'ตัวช่วยฟาร์มยังไม่พร้อม' };
    return slotIndex === null ? { ok: false, message: 'index ของจอไม่ถูกต้อง' } : botManager.inspectGame(slotIndex);
  });
  ipcMain.handle('bot:load-maps', (_event, index) => {
    const slotIndex = slotIndexFrom(index);
    if (!botManager) return { ok: false, message: 'ตัวช่วยฟาร์มยังไม่พร้อม' };
    return slotIndex === null ? { ok: false, message: 'index ของจอไม่ถูกต้อง' } : botManager.loadMaps(slotIndex);
  });
  ipcMain.handle('bot:read-weight', (_event, index) => {
    const slotIndex = slotIndexFrom(index);
    if (!botManager) return { ok: false, message: 'ตัวช่วยฟาร์มยังไม่พร้อม' };
    return slotIndex === null ? { ok: false, message: 'index ของจอไม่ถูกต้อง' } : botManager.readWeight(slotIndex);
  });
  ipcMain.handle('bot:log', () => botManager ? botManager.readLog() : 'ตัวช่วยฟาร์มยังไม่พร้อม');

    ipcMain.handle('process:list', () => collectProcessList());
  ipcMain.handle('process:open', () => openProcessWindow());
  ipcMain.handle('process:clear-cache', async () => {
    try {
      for (const slot of slots) {
        if (slot?.session) await slot.session.clearCache().catch(() => {});
      }
      if (mainWindow?.webContents?.session) await mainWindow.webContents.session.clearCache().catch(() => {});
      // กระตุ้น GC
      if (global.gc) global.gc();
      return { ok: true };
    } catch (e) {
      return { ok: false, message: String(e) };
    }
  });
  ipcMain.handle('toast:show', (_event, payload) => {
    const title = String(payload?.title || 'NightCamp Dual');
    const body = String(payload?.body || '');
    notifyUser(title, body);
    return { ok: true };
  });

  ipcMain.handle('power:refresh', async (_event, index) => {
    const target = slotIndexFrom(index);
    const list = target !== null && slots[target]
      ? [slots[target]]
      : slots.filter((slot) => slot && slot.wc && !slot.wc.isDestroyed());
    for (const slot of list) await refreshPowerSave(slot, { force: true });
    return powerSnapshot();
  });
  ipcMain.handle('notify:get', () => publicNotifyConfig());
  ipcMain.handle('app:version', () => app.getVersion());
  // รวมข้อมูลวินิจฉัย (ไม่รวม token/key) เป็นไฟล์ JSON ให้ผู้ใช้ส่งต่อ
  ipcMain.handle('logs:export', async () => {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const result = await dialog.showSaveDialog(mainWindow, {
      title: 'บันทึกข้อมูลวินิจฉัย',
      defaultPath: path.join(app.getPath('downloads'), `nightcamp-diagnostics-${stamp}.json`),
      filters: [{ name: 'JSON', extensions: ['json'] }]
    });
    if (result.canceled || !result.filePath) return { ok: false, canceled: true };
    const payload = {
      version: app.getVersion(),
      generatedAt: new Date().toISOString(),
      platform: { platform: process.platform, arch: process.arch, electron: process.versions.electron, chrome: process.versions.chrome, node: process.versions.node },
      theme: currentTheme,
      night: { ...nightState, powerScan: loadNightPowerConfig().scan },
      notify: publicNotifyConfig(),
      ocr: publicOnlineOcrConfig(),
      logs: {}
    };
    for (const file of ['session.log', 'slots.log', 'process.log', 'power.log', 'metrics.log']) {
      try {
        payload.logs[file] = fs.readFileSync(path.join(LOG_DIRECTORY, file), 'utf8').slice(-20000);
      } catch { /* ไฟล์ยังไม่มี */ }
    }
    try {
      writeJsonAtomic(result.filePath, payload);
      appendLog('session.log', `diagnostics exported: ${result.filePath}`);
      return { ok: true, path: result.filePath };
    } catch (error) {
      return { ok: false, message: (error && error.message) || 'บันทึกไฟล์ไม่ได้' };
    }
  });
  ipcMain.handle('theme:get', () => ({
    name: currentTheme,
    presets: THEME_PRESETS.map((preset) => ({ id: preset.id, label: preset.label, accent: preset.accent }))
  }));
  ipcMain.handle('theme:set', (_event, payload) => {
    setTheme(String((payload && payload.name) || ''));
    return { ok: true, name: currentTheme };
  });
  ipcMain.handle('notify:set', (_event, patch) => {
    const p = patch && typeof patch === 'object' ? patch : {};
    const saved = saveNotifyConfig(p);
    // เปิด/ปิด Rich Presence ทันที
    if (typeof p.richPresence === 'boolean') {
      telemetryHost.setAutoCaptureEnabled(p.richPresence);
      if (p.richPresence) {
        (async () => {
          try {
            let appId = gatewayApplicationId;
            if (!appId) {
              const token = notifyTokenValue();
              if (token) {
                const res = await fetch('https://discord.com/api/v10/users/@me', { headers: { Authorization: `Bot ${token}` } });
                if (res.ok) { const data = await res.json(); appId = (data.application && data.application.id) || data.id || ''; if (appId) gatewayApplicationId = appId; }
              }
            }
            if (!appId) appId = discordRichPresence.DEFAULT_CLIENT_ID;
            if (appId) { discordRichPresence.connect(appId); setTimeout(() => { try { updateDiscordPresence(); } catch {} }, 2000); }
          } catch { /* ignore */ }
        })();
      } else {
        try { discordRichPresence.stop(); } catch { /* ignore */ }
      }
    }
    // เปิด Gateway ให้บอทรับคำสั่งจาก DM (พิมพ์คำสั่ง + ปุ่ม) และคำสั่ง slash ได้
    // ถ้า Gateway ยังไม่ทำงาน จะเริ่มให้เดี๋ยวนี้ ไม่ต้องเปิดโปรแกรมใหม่
    if (notifyTokenValue() && !gatewaySocket) startDiscordGateway();
    return saved;
  });
  ipcMain.handle('notify:test', async () => {
    const config = loadNotifyConfig();
    if (!notifyTokenValue(config) || !config.userId) {
      return { ok: false, message: 'ต้องใส่ Discord User ID แล้วกดบันทึกก่อน (token ของบอทมีอยู่ในโปรแกรมแล้ว)' };
    }
    return sendDiscordDM('🔔 ทดสอบจาก NightCamp Dual — ถ้าเห็นข้อความนี้ การแจ้งเตือนใช้งานได้');
  });
  // --- Night Camp Telemetry (ในแอป): hook ในจอเกม + แผงเทเลเมทรี ---
  telemetryHost.init({
    getSlots: () => slots,
    onBossOnlyAlert: (tabId, _key, title, body) => {
      // ไม่มีแผงบอสเปิดอยู่ตอนบอสเกิดขณะปิดเทเลเมทรี: ยิงเสียงสั้น + ข้อความหัวจอตรง ๆ ตามจอที่เตือน
      // (ผู้ใช้กดติดตามบอสตัวนี้ไว้แล้ว ถือเป็นคำสั่งเตือน; ค่าเริ่มต้นเสียงแบบข้อความเดิม)
      appendLog('metrics.log', `bossonly: slot${Number(tabId) + 1} fallback alert key=${_key} title=${String(title || '').slice(0, 60)}`);
      playAlertSound('message');
      showAlertOnSlotHeader(tabId, title, body);
    },
    log: (file, message) => appendLog(file, message),
    openPopout: (tabId) => openTelemetryPopout(tabId),
    openLab: () => openTool('lab'),
    exportBuild: (tabId) => {
      const index = tabId === null || tabId === undefined ? NaN : Number(tabId);
      const slot = Number.isFinite(index) ? slots[index] : null;
      if (!slot) {
        sendToMain('toast:inline', 'ยังไม่พบจอเกมสำหรับส่งบิลด์ · เปิดแท็บเกมก่อน');
        return;
      }
      void exportSlotBuild(slot, 'lab');
    },
    grabBuild: (tabId, auto) => {
      const index = tabId === null || tabId === undefined ? NaN : Number(tabId);
      const slot = Number.isFinite(index) ? slots[index] : null;
      if (!slot) {
        if (!auto) sendToMain('toast:inline', 'ยังไม่พบจอเกมสำหรับดึงบิลด์ · เปิดแท็บเกมก่อน');
        return;
      }
      void grabSlotBuild(slot, auto);
    }
  });
  // Rich Presence: อัปเดตสถานะทุก 10s (throttle 15s ภายใน) เพื่อให้แมพ/hero เปลี่ยนแล้วตามทัน
  setInterval(() => { try { if (loadNotifyConfig().richPresence === false) { discordRichPresence.stop(); return; } updateDiscordPresence(); } catch { /* ignore */ } }, 10000);
  // Discord Gateway: เปิดรับคำสั่ง DM (พิมพ์คำสั่ง + ปุ่ม + slash) ตั้งแต่เปิดโปรแกรม
  // ถ้า token ไม่มีหรือต่อไม่ติด จะเงียบและลองใหม่เองตอน Gateway ปิด
  loadDiscordRemoteState();
  if (notifyTokenValue()) startDiscordGateway();
  // --- Discord Rich Presence: แสดง Hero/Map ใน Discord status (MarshmallowCamp) ---
  // ดึง application id จาก bot token (ถ้ามี) แล้ว connect presence
  setTimeout(async () => {
    try {
      if (loadNotifyConfig().richPresence === false) { appendLog('session.log', 'rich-presence: disabled by user'); return; }
      let appId = gatewayApplicationId;
      if (!appId) {
        const token = notifyTokenValue();
        if (token) {
          const res = await fetch('https://discord.com/api/v10/users/@me', { headers: { Authorization: `Bot ${token}` } });
          if (res.ok) {
            const data = await res.json();
            appId = (data.application && data.application.id) || data.id || '';
            if (appId) gatewayApplicationId = appId;
          }
        }
      }
      if (appId) {
        appendLog('session.log', `rich-presence: connecting with appId=${appId}`);
        discordRichPresence.connect(appId);
        setTimeout(() => { try { updateDiscordPresence(); appendLog('session.log', 'rich-presence: activity updated'); } catch (e) { appendLog('session.log', `rich-presence update error: ${e && e.message}`); } }, 4000);
      } else {
        appendLog('session.log', 'rich-presence: no appId, disabled');
      }
    } catch { /* ignore */ }
  }, 6000);
  ipcMain.on('telemetry:batch', (event, batch) => {
    const slot = telemetryHost.slotForSender(event.sender);
    if (slot) telemetryHost.ingest(slot.index, batch);
    else if (Array.isArray(batch) && batch.some((m) => m && (m.kind === 'bossRace' || m.kind === 'toast'))) appendLog('metrics.log', `bossonly: batch STOP no slot for sender kinds=${batch.map((m) => (m && m.kind) || '?').join(',')}`);
  });
  ipcMain.on('telemetry:bossTrace', (_event, message) => {
    appendLog('metrics.log', `bossonly: ${String(message || '').slice(0, 300)}`);
  });
  ipcMain.on('lab:data', (event, data) => {
    // รับข้อมูลจาก lab measurement bookmarklet (ผ่าน game-preload)
    // ส่งต่อไปยังแผงเทเลเมทรี
    try {
      const labSlots = [toolViews.lab, toolViews.lab2, toolViews.lab3].filter(Boolean);
      for (const lab of labSlots) {
        if (lab.view && !lab.view.webContents.isDestroyed()) {
          lab.view.webContents.send('lab:data', data);
        }
      }
      // ส่งไปยังแผงเทเลเมทรีด้วย
      const telViews = [toolViews.telemetry?.view, telemetryPopoutWindow].filter(Boolean);
      for (const v of telViews) {
        if (v.webContents && !v.webContents.isDestroyed()) {
          v.webContents.send('telemetry:panel:msg', { type: 'lab:data', data });
        }
      }
    } catch (err) {
      appendLog('metrics.log', `lab:data forward failed: ${(err && err.message) || err}`);
    }
  });
  ipcMain.on('telemetry:panel:closeWindow', (event) => {
    // ปิดจริง (สำหรับปุ่มปิดใน panel)
    const telemetryView = toolViews.telemetry?.view?.webContents;
    const telemetryViewAllowed = telemetryView && !telemetryView.isDestroyed() && event.sender.id === telemetryView.id;
    const popoutAllowed = telemetryPopoutWindow && !telemetryPopoutWindow.isDestroyed() && event.sender.id === telemetryPopoutWindow.webContents.id;
    if (!telemetryViewAllowed && !popoutAllowed) return;
    if (popoutAllowed) {
      telemetryPopoutWindow._reallyClose = true;
      telemetryPopoutWindow.close();
      return;
    }
    if (telemetryViewAllowed) {
      closeToolView('telemetry');
    }
  });

  ipcMain.on('telemetry:panel:cmd', (event, msg) => {
    const allowed = [
      toolViews.telemetry?.view?.webContents,
      telemetryPopoutWindow?.webContents
    ].filter((contents) => contents && !contents.isDestroyed());
    if (!allowed.some((contents) => contents.id === event.sender.id)) {
      if (msg && msg.cmd === 'bossTrace') appendLog('metrics.log', `bossonly: panel trace STOP sender not allowed cmd=${msg.cmd}`);
      return;
    }
    if (msg && msg.cmd === 'bossTrace') {
      appendLog('metrics.log', `bossonly: ${String(msg.message || '').slice(0, 300)}`);
      return;
    }
    if (msg && msg.cmd === 'alert') {
      // เตือนจากแผงเทเลเมทรี: กระพริบหน้าต่าง + แจ้งเตือนระบบ + Discord (ถ้าเปิดไว้ในแผง)
      const alertTitle = String(msg.title || 'NightCamp · แจ้งเตือน').slice(0, 120);
      const alertBody = String(msg.body || '').slice(0, 500);
      if (!alertBody) { appendLog('metrics.log', 'bossonly: panel alert STOP empty body'); return; }
      appendLog('metrics.log', `bossonly: panel alert received tab=${msg.tabId} sound=${msg.sound === true} style=${msg.soundStyle || ''} gameText=${msg.gameText === true} title=${alertTitle.slice(0, 60)}`);
      if (msg.flash) {
        try { if (mainWindow && !mainWindow.isDestroyed()) mainWindow.flashFrame(true); } catch { /* ignore */ }
        notifyUser(alertTitle, alertBody);
      }
      if (msg.discord) sendDiscordDM(`**${alertTitle}**\n${alertBody}\n\n${discordRemoteHint()}`).catch(() => {});
      if (msg.sound) playAlertSound(msg.soundStyle);
      if (msg.gameText) showAlertOnSlotHeader(msg.tabId, alertTitle, alertBody);
      return;
    }
    if (msg && msg.cmd === 'alertTest') {
      // ปุ่มทดสอบในหน้าตั้งค่า: เล่นเสียงสั้น + ขึ้นข้อความบนหัวจอให้เห็นทันที
      if (msg.sound !== false) playAlertSound(msg.soundStyle);
      if (msg.gameText !== false) showAlertOnSlotHeader(msg.tabId, 'ทดสอบการเตือน', 'เสียงสั้น + ข้อความบนจอเกมทำงานปกติ');
      return;
    }
    if (msg && msg.cmd === 'bossAreaMaps') {
      const requestId = String(msg.requestId || '');
      const area = String(msg.area || '').trim();
      const areaName = String(msg.areaName || '').trim();
      const mapName = String(msg.mapName || '').trim();
      const index = Number(msg.tabId);
      const target = Number.isInteger(index) ? slots[index] : null;
      const reply = (maps) => {
        try {
          event.sender.send('telemetry:panel:msg', {
            type: 'bossMaps',
            requestId,
            maps: Array.isArray(maps) ? maps : []
          });
        } catch { /* panel closed */ }
      };
      if ((!area && !areaName && !mapName) || !target || !target.wc || target.wc.isDestroyed()) {
        reply([]);
        return;
      }
      const script = `(() => { try {
        const N = window.NC || {};
        const MAPS = N.MAPS || {};
        const AREAS = N.AREAS || {};
        const text = (v) => String(v == null ? '' : v).trim();
        const norm = (v) => text(v).toLowerCase().replace(/^ย่าน\s*/, '');
        const area = ${JSON.stringify(area)};
        const areaName = ${JSON.stringify(areaName)};
        const mapName = ${JSON.stringify(mapName)};
        const keys = [area, areaName].map(norm).filter(Boolean);
        if (!keys.length && !mapName) return [];
        const ids = new Set();
        const add = (id) => { if (typeof id === 'string' && MAPS[id]) ids.add(id); };
        const areaObj = AREAS[area] || Object.keys(AREAS).map((k) => AREAS[k])
          .find((a) => a && (keys.includes(norm(a.id)) || keys.includes(norm(a.name))));
        if (areaObj && Array.isArray(areaObj.maps)) areaObj.maps.forEach(add);
        const regOf = typeof N.MapWin?.regOf === 'function' ? N.MapWin.regOf.bind(N.MapWin) : null;
        const regions = Array.isArray(N.WORLD_REGIONS) ? N.WORLD_REGIONS : [];
        for (const [id, m] of Object.entries(MAPS)) {
          if (!m) continue;
          const fields = [m.area, m.region, m.areaId, m.regionId, m.parentArea, m.parentRegion];
          if (fields.some((f) => f && keys.includes(norm(f)))) add(id);
          const region = regOf ? text(regOf(id)) : '';
          if (region && keys.includes(norm(region))) add(id);
          const regionName = regions.find((r) => r && norm(r.id) === norm(region))?.name;
          if (regionName && keys.includes(norm(regionName))) add(id);
        }
        if (mapName) {
          for (const [id, m] of Object.entries(MAPS)) {
            if (m && norm(m.name) === norm(mapName)) add(id);
          }
        }
        return [...ids].map((id) => ({
          id,
          name: text((N.areaLabel && N.areaLabel(id)) || MAPS[id].name || id),
          lv: text(MAPS[id].lvText || '')
        }));
      } catch (e) { return []; } })()`;
      Promise.resolve(target.wc.executeJavaScript(script, true)).then(reply).catch(() => reply([]));
      return;
    }
    if (msg && msg.cmd === 'openRecommendedMap') {
      const mapId = String(msg.mapId || '').trim();
      const index = Number(msg.tabId);
      const target = Number.isInteger(index) ? slots[index] : null;
      if (!mapId || !target || !target.wc || target.wc.isDestroyed()) {
        dialog.showMessageBox(mainWindow, {
          type: 'info', buttons: ['ตกลง'], title: 'NightCamp Dual',
          message: 'เปิดแมพไม่ได้', detail: 'เลือกจอเกมที่เปิดอยู่ แล้วลองอีกครั้ง'
        });
        return;
      }
      const script = `(() => { try {
        const N = window.NC || {};
        const id = ${JSON.stringify(mapId)};
        if (!N.MAPS || !N.MAPS[id] || !N.MapWin || typeof N.MapWin.open !== 'function' || typeof N.MapWin.select !== 'function') return false;
        N.MapWin.open();
        N.MapWin.select(id);
        return true;
      } catch (e) { return false; } })()`;
      Promise.resolve(target.wc.executeJavaScript(script, true)).then((ok) => {
        if (ok) return;
        dialog.showMessageBox(mainWindow, {
          type: 'info', buttons: ['ตกลง'], title: 'NightCamp Dual',
          message: 'เปิดแมพในเกมไม่สำเร็จ', detail: 'จอเกมยังโหลดแผนที่ไม่พร้อม ลองเข้าเกมให้โหลดเสร็จแล้วกดอีกครั้ง'
        });
      }).catch(() => {});
      return;
    }
    if (msg && msg.cmd === 'openBossMap') {
      const mapId = String(msg.mapId || '').trim();
      const mon = String(msg.mon || '').trim();
      const area = String(msg.area || '').trim();
      const areaName = String(msg.areaName || '').trim();
      const mapName = String(msg.mapName || '').trim();
      const bossName = String(msg.name || '').trim();
      if (!mapId && !mon && !area && !areaName && !mapName) return;
      const targets = slots.filter((s) => s && s.wc && !s.wc.isDestroyed());
      if (!targets.length) {
        dialog.showMessageBox(mainWindow, {
          type: 'info',
          buttons: ['ตกลง'],
          title: 'NightCamp Dual',
          message: 'ไม่พบจอเกมที่เปิดอยู่',
          detail: 'เปิดแผนที่ในเกมต้องมีจอเกมที่เปิดอยู่ (ไม่เปิดเว็บเพื่อความปลอดภัย)'
        });
        return;
      }
      const script = `(async () => { try {
        const N = window.NC || {};
        if (!N.MapWin || typeof N.MapWin.open !== 'function') return false;
        const maps = N.MAPS || {};
        const initialMap = ${JSON.stringify(mapId || '')};
        const initialArea = ${JSON.stringify(area || '')};
        const initialAreaName = ${JSON.stringify(areaName || '')};
        const initialName = ${JSON.stringify(mapName || '')};
        const isMap = (k) => typeof k === 'string' && !!maps[k];
        const text = (v) => String(v == null ? '' : v).trim();
        const words = (v) => text(v).split(/[\s,;|]+/).filter(Boolean);
        const norm = (v) => text(v).toLowerCase().replace(/^ย่าน\s*/, '');
        // id ของแผนที่ก่อน แล้วค่อยเทียบชื่อเต็ม (ชื่อแผนที่ไทยมีช่องว่าง)
        const mapByKey = (v) => {
          const raw = text(v);
          if (isMap(raw)) return raw;
          const first = words(raw)[0];
          return first && isMap(first) ? first : '';
        };
        const mapByName = (v) => {
          const q = norm(v);
          if (!q) return '';
          for (const k of Object.keys(maps)) {
            if (maps[k] && norm(maps[k].name) === q) return k;
          }
          return '';
        };
        const asMap = (v) => mapByKey(v) || mapByName(v);
        const regionRows = () => {
          const kit = N.MapWin && N.MapWin.kit;
          if (kit && Array.isArray(kit.regions) && kit.regions.length) return kit.regions;
          return Array.isArray(N.WORLD_REGIONS) ? N.WORLD_REGIONS : [];
        };
        const regionFrom = (v) => {
          const q = norm(v);
          if (!q) return '';
          for (const r of regionRows()) {
            if (!r) continue;
            if (norm(r.id) === q || norm(r.name) === q) return String(r.id || '');
          }
          return '';
        };
        const regOf = (typeof N.MapWin.regOf === 'function') ? N.MapWin.regOf.bind(N.MapWin) : null;
        const regionOfMap = (k) => {
          if (!k || !regOf) return '';
          try { return regOf(k) || ''; } catch (e) { return ''; }
        };
        const regionOfArea = (v) => {
          const direct = regionFrom(v);
          if (direct) return direct;
          const raw = text(v);
          const fromMap = regionOfMap(asMap(raw) || words(raw).map(asMap).find(Boolean));
          if (fromMap) return fromMap;
          // ย่านที่ไม่มีแท็บของตัวเอง: หาแผนที่ลูกของย่านนั้นแล้วใช้ภาคของมัน
          const areas = N.AREAS || {};
          const q = norm(raw);
          const area = areas[raw] || Object.keys(areas).map((k) => areas[k]).find((a) => a && norm(a.name) === q);
          if (area && Array.isArray(area.maps)) {
            for (const k of area.maps) { const r = regionOfMap(k); if (r) return r; }
          }
          return '';
        };
        const monKey = ${JSON.stringify(mon)};
        const bossName = ${JSON.stringify(bossName)};
        const S = N.STORY_BOSSES || {};
        // บอสเนื้อเรื่องมีหลายร่าง: รายการแข่งใช้ร่างแรก แต่บอสที่เกิดจริงคือร่างสุดท้าย
        const chainLast = (type) => { let cur = type; for (let i = 0; i < 8; i += 1) { const d = S[cur]; if (!d || !d.next || !S[d.next]) break; cur = d.next; } return cur; };
        let raceList = [];
        try {
          if (N.BossRace && typeof N.BossRace.fetch === 'function') {
            const answer = await Promise.race([
              N.BossRace.fetch(''),
              new Promise((resolve) => setTimeout(() => resolve(null), 3000)),
            ]);
            if (answer && answer.ok && Array.isArray(answer.bosses)) raceList = answer.bosses;
          }
        } catch (e) {}
        const labelOf = (b) => String((b && (b.name || b.boss || b.key)) || '');
        const entry = raceList.find((b) => {
          if (!b) return false;
          const key = String(b.boss || b.key || '');
          if (monKey && (key === monKey || String(b.key || '') === monKey)) return true;
          const label = labelOf(b);
          return !!(bossName && label && (label === bossName || label.indexOf(bossName) >= 0 || bossName.indexOf(label) >= 0));
        }) || (raceList.length === 1 ? raceList[0] : null);
        const startType = (entry && (entry.boss || entry.key)) || monKey;
        const finalType = startType ? chainLast(startType) : '';
        // ร่างสุดท้ายของบอสเนื้อเรื่องบางตัวไม่มี map (เกิดที่เดิมของร่างก่อน)
        const storyMap = (() => {
          let cur = startType;
          // ถ้ากดจากร่างท้าย ให้ถอยไปหาร่างแรกของสายก่อน
          for (let i = 0; cur && i < 8; i += 1) {
            const prev = Object.keys(S).find((k) => S[k] && S[k].next === cur);
            if (!prev) break;
            cur = prev;
          }
          let map = '';
          for (let i = 0; cur && i < 8; i += 1) {
            const d = S[cur];
            if (!d) break;
            const m = d.map || (d.room && d.room.map) || '';
            if (m) map = m;
            if (!d.next || !S[d.next]) break;
            cur = d.next;
          }
          return map;
        })();
        const mapCandidates = [];
        const areaCandidates = [];
        const pushMap = (v) => {
          if (v == null) return;
          if (Array.isArray(v)) { for (const x of v) pushMap(x); return; }
          if (typeof v === 'object') { for (const k of Object.keys(v)) pushMap(k); return; }
          const s = text(v);
          if (s) mapCandidates.push(s);
          const first = words(s)[0];
          if (first && first !== s) mapCandidates.push(first);
        };
        const pushArea = (v) => {
          if (v == null) return;
          if (Array.isArray(v)) { for (const x of v) pushArea(x); return; }
          const s = text(v);
          if (s) areaCandidates.push(s);
        };
        if (storyMap) pushMap(storyMap);
        pushMap(initialMap);
        if (!initialArea) pushMap(initialName);
        pushArea(initialArea);
        pushArea(initialAreaName);
        if (entry) { pushMap(entry.spawnMap); pushMap(entry.mapId); pushMap(entry.map); pushArea(entry.area); pushArea(entry.areaName); }
        const addBoss = (B) => {
          if (!B || typeof B !== 'object') return;
          pushMap(B.spawnMap); pushMap(B.mapId); pushMap(B.map);
          pushArea(B.area); pushArea(B.region);
          pushMap(B.maps);
          if (B.room) { pushMap(B.room.map); pushMap(B.room.mapId); }
        };
        try {
          const B = N.BOSSES || {};
          addBoss(B[startType]); addBoss(B[finalType]); addBoss(B[monKey]);
          if (N.MONSTERS) addBoss(N.MONSTERS[monKey]);
        } catch (e) {}
        const resolved = [];
        for (const raw of mapCandidates) {
          const k = asMap(raw);
          if (k && !resolved.includes(k)) resolved.push(k);
        }
        // แผนที่ที่ผู้ใช้กดเลือกเอง (จากตัวเลือกแมพ หรือ spawnMap เดี่ยวจากรายการแข่ง)
        // ต้องชนะเสมอ: บอสหลายแมพ (เช่น ซิลาส มี 8 แมพ) จะมี B.maps หลายตัว
        // ถ้าบังคับให้ resolved มีตัวเดียว จะทิ้งตัวเลือกของผู้ใช้ไปเลยและวาปไม่ไปไหน
        const explicitMap = asMap(initialMap);
        const map = explicitMap || (resolved.length === 1 ? resolved[0] : '');
        let region = '';
        if (!map) {
          const found = [];
          for (const raw of areaCandidates) {
            const r = regionOfArea(raw);
            if (r && !found.includes(r)) found.push(r);
          }
          if (found.length === 1) region = found[0];
          else if (!found.length && resolved.length > 1) {
            const shared = [...new Set(resolved.map(regionOfMap).filter(Boolean))];
            if (shared.length === 1) region = shared[0];
          }
        }
        const bossMapPath = [];
        if (map) {
          let cur = map;
          while (cur && maps[cur] && !bossMapPath.includes(cur)) {
            bossMapPath.unshift(cur);
            cur = maps[cur].parent;
          }
        }
        N.MapWin.open();
        if (map) {
          if (typeof N.MapWin.select === 'function') N.MapWin.select(map);
          if (N.MapRoute && typeof N.MapRoute.set === 'function') N.MapRoute.set(map);
        } else if (region) {
          // เปิดแท็บระดับย่าน ไม่เลือกแผนที่ลูกให้ผิดที่
          const kit = N.MapWin.kit;
          if (kit && typeof kit.toRegion === 'function') kit.toRegion(region);
          else {
            for (const tab of document.querySelectorAll('#mw-tabs [data-r]')) {
              if (tab.dataset.r === region) { tab.click(); break; }
            }
          }
          if (N.MapRoute && typeof N.MapRoute.set === 'function') N.MapRoute.set(null);
        }
        return { ok: true, map: map || '', name: map ? text(maps[map] && maps[map].name || '') : '', region: map ? regionOfMap(map) : region, path: bossMapPath };
      } catch (e) { return false; } })()`;
      Promise.all(targets.map((slot) => Promise.resolve(slot.wc.executeJavaScript(script, true)).catch(() => false)))
        .then((results) => {
          // จอที่เปิด MR.Camp ไว้: ส่งแมพบอสที่หาเจอให้ MR.Camp วาร์ป/เดินไปเอง ทุกจอ ไม่ใช่แค่จอที่เลือกใน telemetry
          // จอที่ไม่ได้เปิด MR.Camp: ใช้พฤติกรรมเดิม คือเปิดแผนที่เกมไว้ให้กดเอง
          // ต้องมาจากปุ่มแมพบอสใน telemetry เท่านั้น: ต้องมีเลขจอที่เลือกไว้ (ใช้ยืนยันแหล่งที่มา ไม่ได้ใช้เลือกปลายทาง)
          const bossTabIndex = Number(msg.tabId);
          if (!Number.isInteger(bossTabIndex)) return;
          targets.forEach((slot, i) => {
            const found = results[i];
            if (!found || typeof found !== 'object' || !found.map || !slot.helperEnabled) return;
            const payload = JSON.stringify({
              source: 'telemetry',
              tabId: bossTabIndex,
              mapId: found.map,
              name: found.name || '',
              region: found.region || '',
              path: Array.isArray(found.path) ? found.path : [],
              bossName
            });
            const dispatch = `try { document.dispatchEvent(new CustomEvent('nightcamp-helper:boss-travel', { detail: ${JSON.stringify(payload)} })); } catch (e) {}`;
            Promise.resolve(slot.wc.executeJavaScript(dispatch, true)).catch(() => {});
          });
          if (results.some(Boolean)) return;
          dialog.showMessageBox(mainWindow, {
            type: 'info',
            buttons: ['ตกลง'],
            title: 'NightCamp Dual',
            message: 'เปิดแผนที่ในเกมไม่สำเร็จ',
            detail: 'จอเกมที่เปิดอยู่ยังไม่พร้อมใช้งานแผนที่ — ลองเข้าเกมให้โหลดเสร็จแล้วกดอีกครั้ง'
          });
        });
      return;
    }
    if (msg && msg.cmd === 'travelRecommendedMap') {
      // ปุ่ม "ไปแมพ" จากการ์ดแนะนำใน telemetry: ใช้เส้นทางเดินทางเดิมของ MR.Camp (boss-travel)
      // ส่งเฉพาะจอที่เลือก เพราะการ์ดแนะนำคิดจากตัวละครของจอนั้น และต้องเช็กว่า MR.Camp เปิดอยู่ในจอนั้นจริง
      const mapId = String(msg.mapId || '').trim();
      const index = Number(msg.tabId);
      const target = Number.isInteger(index) ? slots[index] : null;
      const fail = (message, detail) => {
        dialog.showMessageBox(mainWindow, {
          type: 'info', buttons: ['ตกลง'], title: 'NightCamp Dual', message, detail
        });
      };
      if (!mapId || !target || !target.wc || target.wc.isDestroyed()) {
        fail('ไปแมพไม่ได้', 'เลือกจอเกมที่เปิดอยู่ แล้วลองอีกครั้ง');
        return;
      }
      const script = `(() => { try {
        const N = window.NC || {};
        const maps = N.MAPS || {};
        const id = ${JSON.stringify(mapId)};
        const raw = maps[id];
        if (!raw || typeof raw !== 'object') return null;
        const text = (v) => String(v == null ? '' : v).trim();
        const path = [];
        let cur = id;
        while (typeof cur === 'string' && cur && maps[cur] && !path.includes(cur) && path.length < 12) {
          path.unshift(cur);
          cur = maps[cur].parent || '';
        }
        let region = '';
        try { region = text(N.MapWin?.regOf?.(id) || ''); } catch (e) { region = ''; }
        if (!region) region = text(raw.region || raw.area || '');
        // เปิดหน้าต่างแผนที่ไว้เสมอ: ถ้า MR.Camp ปิดอยู่ ผู้ใช้จะได้แค่เปิดดูแผนที่ (เหมือนปุ่มแมพบอส)
        let opened = false;
        try {
          if (N.MapWin && typeof N.MapWin.open === 'function') {
            N.MapWin.open();
            if (typeof N.MapWin.select === 'function') N.MapWin.select(id);
            opened = true;
          }
        } catch (e) { opened = false; }
        return { map: id, name: text(raw.name || id), region, path, opened };
      } catch (e) { return null; } })()`;
      Promise.resolve(target.wc.executeJavaScript(script, true)).then((found) => {
        if (!found || !found.map) {
          fail('ไปแมพในเกมไม่สำเร็จ', 'จอเกมยังโหลดแผนที่ไม่พร้อม ลองเข้าเกมให้โหลดเสร็จแล้วกดอีกครั้ง');
          return;
        }
        if (!target.helperEnabled) {
          // MR.Camp ปิดอยู่: เปิดได้แค่หน้าต่างแผนที่ ไม่วาร์ป/ไม่ย้ายตัวละคร
          if (!found.opened) fail('เปิดแมพในเกมไม่สำเร็จ', 'จอเกมยังโหลดแผนที่ไม่พร้อม ลองเข้าเกมให้โหลดเสร็จแล้วกดอีกครั้ง');
          return;
        }
        const payload = JSON.stringify({
          source: 'telemetry',
          purpose: 'map',
          tabId: index,
          mapId: found.map,
          name: found.name || '',
          region: found.region || '',
          path: Array.isArray(found.path) ? found.path : [],
          bossName: ''
        });
        const dispatch = `try { document.dispatchEvent(new CustomEvent('nightcamp-helper:boss-travel', { detail: ${JSON.stringify(payload)} })); } catch (e) {}`;
        Promise.resolve(target.wc.executeJavaScript(dispatch, true)).catch(() => {});
      }).catch(() => {
        fail('ไปแมพไม่สำเร็จ', 'ติดต่อจอเกมไม่ได้ ลองอีกครั้ง');
      });
      return;
    }
    void telemetryHost.handleCommand(event.sender, msg);
  });
  // เปิด/ปิดการจับเทเลเมทรีต่อจอ (ใช้จากหน้า Night Mode ได้โดยไม่ต้องเปิดแผงเทเลเมทรี)
  // Ctrl+D จาก preload ของหน้าเกม (สำรองจาก before-input-event ที่อาจไม่ทำงานบนบางหน้า)
  ipcMain.on('wiki:lookup:request', (event) => {
    const slot = telemetryHost.slotForSender(event.sender);
    appendLog('wiki.log', `lookup requested from ${slot ? `slot${slot.index + 1}` : 'main'}`);
    openWikiLookup(slot ? slot.index : lastSlotFocus);
  });
  ipcMain.handle('telemetry:capture:get', () => {
    const out = {};
    for (const slot of slots) {
      if (!slot) continue;
      try { out[slot.index] = (typeof telemetryHost.slotCapture === 'function') ? telemetryHost.slotCapture(slot.index) : false; } catch { out[slot.index] = false; }
    }
    return out;
  });
  ipcMain.handle('telemetry:capture:set', (_event, payload) => {
    const index = slotIndexFrom(payload && payload.index);
    const enabled = Boolean(payload && payload.enabled);
    if (index === null) return { ok: false, message: 'index ไม่ถูกต้อง' };
    try { telemetryHost.setCapture(index, enabled); } catch (e) { return { ok: false, message: (e && e.message) || 'setCapture ล้มเหลว' }; }
    return { ok: true, index, enabled };
  });
  ipcMain.handle('ocr:get', () => publicOnlineOcrConfig());
  ipcMain.handle('ocr:set', (_event, patch) => saveOnlineOcrConfig(patch && typeof patch === 'object' ? patch : {}));
  ipcMain.handle('ocr:test', async () => {
    if (!ocrKeyValue()) return { ok: false, message: 'ต้องใส่ API key แล้วกดบันทึกก่อน' };
    const slot = slots.find((item) => item && !item.error);
    if (!slot) return { ok: false, message: 'ยังไม่มีจอเกมที่พร้อมอ่านภาพ' };
    const image = await captureSlotImage(slot);
    if (!image) return { ok: false, message: 'จับภาพจอเกมไม่สำเร็จ' };
    const result = await runOnlineOcr(image.toPNG(), { force: true });
    appendLog('power.log', `slot${slot.index + 1} online OCR test: ${result && result.ok ? 'ok' : (result && result.message) || 'ไม่สำเร็จ'}`);
    return result || { ok: false, message: 'อ่านภาพด้วย API ไม่สำเร็จ' };
  });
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
  ipcMain.on('night:power-scan', (_event, enabled) => setNightPowerScan(Boolean(enabled)));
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
    else if (action === 'helper') void setSlotHelper(slot, !slot.helperEnabled);
    else if (action === 'sleep') setSlotSleep(slot, true);
    else if (action === 'hide') {
      // ซ่อนจาก header แยกจากสถานะหลับ เพื่อให้ซ่อนแถบที่ค้างอยู่ตอนหลับได้ด้วย
      setSlotSleep(slot, true);
      sendToMain('slot:visibility', { index, hidden: true });
    }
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
    const action = String(payload.action || '');
    // ทางลัดจากแถบหัวจอ: สลับแท็บในหน้าต่างเครื่องมือ (ไม่ใช่ openTool ตรง ๆ)
    if (action === 'telemetry') {
      sendToMain('tool:tab-select', 'telemetry');
      return;
    }
    if (action === 'tools') {
      showToolsMenu();
      return;
    }
    if (action === 'export-build' || action === 'export-build:wiki') {
      void exportSlotBuild(slot, action.endsWith(':wiki') ? 'wiki' : 'lab');
      return;
    }
    sendToMain('slot:overlay-action', { index, action });
  });

  // เมนูคำสั่งของแถบหัวจอ (native menu จึงไม่ล้นขอบจอ และกด Esc/นอกเมนูเพื่อปิดได้เอง)
  ipcMain.on('slot-header:menu', (event, payload) => {
    const index = Number(payload && payload.index);
    const slot = slots[index];
    if (!slot || !slot.headerView || event.sender !== slot.headerView.webContents) return;
    if (!mainWindow || mainWindow.isDestroyed()) return;
    focusSlot(index);
    const canBuild = !slot.sleeping && !slot.error;
    const menu = Menu.buildFromTemplate([
      { label: '🔄  รีเฟรชจอนี้', enabled: !slot.sleeping, click: () => sendToMain('slot:overlay-action', { index, action: 'reload' }) },
      { type: 'separator' },
      {
        label: (slot.muted || slot.sleeping ? '🔊  เปิดเสียง' : '🔇  ปิดเสียง'),
        enabled: !slot.sleeping,
        click: () => sendToMain('slot:overlay-action', { index, action: 'mute' })
      },
      { label: '📤  ส่งบิลด์ → Lab', enabled: canBuild, click: () => { void exportSlotBuild(slot, 'lab'); } },
      { label: '📤  ส่งบิลด์ → ภายนอก', enabled: canBuild, click: () => { void exportSlotBuild(slot, 'wiki'); } },
      { type: 'separator' },
      {
        label: (slot.helperRunning || slot.helperEnabled ? '🛑  ปิด MR.Camp' : '⚠️  เปิด MR.Camp (เสี่ยงโดนแบน)'),
        click: () => sendToMain('slot:overlay-action', { index, action: 'helper' })
      },
      { type: 'separator' },
      { label: '🛠️  DevTools (จอ #'+ (index + 1) + ')', click: () => { try { if (slot.wc && !slot.wc.isDestroyed()) slot.wc.toggleDevTools(); } catch { /* ignore */ } } },
      { type: 'separator' },
      { label: '🎨  ธีมสี', submenu: themeMenuTemplate() }
    ]);
    menu.popup({ window: mainWindow });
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
    if (action === 'tools-menu') {
      showToolsMenu();
      return;
    }
    const tabMatch = action.match(/^tab:(wiki|planner|manual|help|telemetry|pricebook)$/);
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

  // native menu for tools (appears above BrowserViews)
  ipcMain.on('tools:show-menu', () => showToolsMenu());

  ipcMain.on('tool:visible', (_event, payload) => {
    if (!payload || typeof payload !== 'object') return;
    setToolVisible(String(payload.tool || ''), Boolean(payload.visible));
  });

  ipcMain.on('tool:close', (_event, tool) => closeToolView(String(tool || '')));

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

  ipcMain.handle('market:snapshot', () => readMarketSnapshot());
  ipcMain.handle('market:prices', (_event, keys) => {
    const list = (Array.isArray(keys) ? keys : []).map((key) => String(key || '').trim()).filter(Boolean).slice(0, 80);
    if (!list.length) return { ok: false, reason: 'empty' };
    return readFromGameSlot(marketPricesScript(list), 8000);
  });
  ipcMain.handle('market:sales', (_event, key) => {
    const value = String(key || '').trim();
    if (!value) return { ok: false, reason: 'empty' };
    return readFromGameSlot(marketSalesScript(value), 7000);
  });
  ipcMain.handle('market:icons', (_event, ids) => {
    const list = (Array.isArray(ids) ? ids : []).map((id) => String(id || '').trim()).filter(Boolean).slice(0, 60);
    if (!list.length) return { ok: false, reason: 'empty' };
    return readFromGameSlot(marketIconsScript(list), 20000);
  });
  ipcMain.handle('market:watch:get', () => loadPricebookWatch());
  ipcMain.handle('market:watch:set', (_event, rows) => savePricebookWatch(rows));
  ipcMain.handle('market:wiki', (_event, expect) => readMarketWiki(expect && typeof expect === 'object' ? expect : null));
  ipcMain.on('market:notify', (_event, payload) => {
    const title = String((payload && payload.title) || 'สมุดราคาตลาด').slice(0, 80);
    const body = String((payload && payload.body) || '').slice(0, 240);
    if (!body) return;
    try {
      if (Notification.isSupported()) new Notification({ title, body }).show();
    } catch {
      /* แจ้งเตือนระบบไม่พร้อม */
    }
  });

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
  loadBossEscapeMapName();
  helperBridge.registerAssets();
  app.setAppUserModelId('com.nightcamp.dual');
  appendLog('session.log', `start v${app.getVersion()} packaged=${app.isPackaged}`);
  // Discord Presence ปิดไว้เพื่อประหยัดแรม (ไม่เชื่อม Discord IPC)
  // ยังส่ง DM แจ้งเตือนได้ผ่าน REST ด้วย Bot Token
  // ไม่เปิด Discord Gateway: บอทออฟไลน์เพื่อประหยัดแรม แต่ยังส่ง DM ได้ผ่าน REST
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
  // เสิร์ฟไฟล์เทเลเมทรี (panel + engine) ให้โหลดเป็น ES module ได้
  protocol.handle('nc-telemetry', (request) => {
    const url = new URL(request.url);
    const root = path.join(__dirname, 'telemetry');
    const rel = decodeURIComponent(url.pathname).replace(/^\/+/, '') || 'panel.html';
    const filePath = path.normalize(path.join(root, rel));
    if (filePath !== root && !filePath.startsWith(root + path.sep)) {
      return new Response('Not found', { status: 404 });
    }
    if (!fs.existsSync(filePath)) {
      appendLog('session.log', `telemetry resource missing: ${rel}`);
      return new Response('', { status: 404 });
    }
    return net.fetch(pathToFileURL(filePath).toString()).catch((error) => {
      appendLog('session.log', `telemetry resource failed: ${rel} · ${error && error.message}`);
      return new Response('', { status: 404 });
    });
  });
  registerIpc();
  globalShortcut.register('F9', () => {
    if (botManager) botManager.emergencyStop();
  });
  globalShortcut.register('F12', () => {
    const win = BrowserWindow.getFocusedWindow();
    if (win) win.webContents.toggleDevTools();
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
  appendLog('session.log', 'second instance: single-instance lock busy — asking primary to show window');
  app.quit();
  setTimeout(() => app.exit(0), 3000);
} else {
  app.on('second-instance', () => {
    appendLog('session.log', `second-instance: pid=${process.pid} isQuitting=${Boolean(app.isQuitting)}`);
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
    // อนุญาตให้ popout window ปิดจริง
    if (telemetryPopoutWindow && !telemetryPopoutWindow.isDestroyed()) {
      telemetryPopoutWindow._reallyClose = true;
    }
    quitRequestedAt = Date.now();
    closeToTray = false;
    // หน้าเกมอาจมี beforeunload บล็อกการปิด: ถ้า 10 วินาทีแล้วยังไม่ออก ให้บังคับออก
    setTimeout(() => {
      if (!app.isQuitting) return;
      appendLog('session.log', 'quit watchdog: ยังทำงานหลังขอปิด 10s — force exit');
      app.exit(0);
    }, 10000);
    if (discordPresence) {
      discordPresence.stop();
      discordPresence = null;
    }
    try { discordRichPresence.stop(); } catch { /* ignore */ }
    for (const slot of slots) cancelHelperRestartNotice(slot);
    try { nightLogBatch.flush(); } catch { /* เขียน log ค้างรอบสุดท้ายก่อนออก */ }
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
