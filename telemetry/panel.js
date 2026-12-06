/* Chrome Extension UI logic (Side Panel & Popout Window).
 * Connects to background.js over 'nc-ui' port and renders telemetry summaries. */
import { ELEMENT_META, REACTION_META, DOT_META } from './lib/engine.js';
import { SKILLS, RUNES, JOBS, RUNE_KIND_TH, SKILL_ATLAS, MAT_ATLAS } from './lib/catalog.js';
import { monsterArtOf } from './lib/monster-art.js';
import { MONSTER_IMAGE_IDS } from './lib/monster-images.js';

const params = new URLSearchParams(location.search);
const isPopout = params.get('popout') === '1';
const rawPreferredTabId = params.get('tabId');
const requestedTabId = rawPreferredTabId === null ? NaN : Number(rawPreferredTabId);
const preferTabId = Number.isFinite(requestedTabId) ? requestedTabId : null;

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function fmtNum(n) {
  const parsed = Number(n);
  const v = Number.isFinite(parsed) ? parsed : 0;
  const sign = v < 0 ? '-' : '';
  const a = Math.abs(v);
  if (a >= 1e6) return sign + (a / 1e6).toFixed(2) + 'M';
  if (a >= 1e4) return sign + (a / 1e3).toFixed(1) + 'k';
  return sign + Math.round(a).toLocaleString('en-US');
}

function fmtDurMs(ms) {
  const totalSec = Math.max(0, Math.floor((ms || 0) / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  const pad = (x) => String(x).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

function fmtEtaSec(sec) {
  if (sec == null || !Number.isFinite(sec) || sec <= 0) return '—';
  if (sec < 60) return `${Math.ceil(sec)}s`;
  if (sec < 3600) return `${(sec / 60).toFixed(1)}m`;
  if (sec < 360000) return `${(sec / 3600).toFixed(1)}h`;
  return '>99h';
}

function fmtTime(ms) {
  const d = new Date(ms);
  if (!Number.isFinite(d.getTime())) return '—';
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

function elColor(el) {
  return ELEMENT_META[el]?.color || ELEMENT_META.neutral.color;
}
function elName(el) {
  return ELEMENT_META[el]?.name || el || 'ไร้ธาตุ';
}

function jobName(h) {
  return JOBS[h?.job] || h?.jobName || '';
}

function skillMeta(id) {
  return SKILLS[id] || null;
}
const SPECIAL_SKILL_NAMES = { __basic__: 'ตีปกติ', __rune_shared__: 'รูนรวม' };
const SPECIAL_SKILL_ICONS = { __basic__: 'assets/basic-attack.webp' };
const ELEMENT_ICON_IDS = new Set(['neutral', 'fire', 'water', 'wind', 'earth', 'holy', 'shadow', 'poison', 'ghost']);
function elementIcon(el, size = 22) {
  const key = ELEMENT_ICON_IDS.has(el) ? el : 'neutral';
  return `<img class="game-icon game-icon--img game-icon--element" src="assets/elements/${key}.webp" width="${size}" height="${size}" alt="" title="ธาตุ: ${esc(elName(key))}" draggable="false">`;
}
function comboElementIcon(pair, size = 22) {
  if (!Array.isArray(pair) || pair.length < 2) return '';
  const a = ELEMENT_ICON_IDS.has(pair[0]) ? pair[0] : 'neutral';
  const b = ELEMENT_ICON_IDS.has(pair[1]) ? pair[1] : 'neutral';
  const title = `ธาตุ: ${elName(a)} + ${elName(b)}`;
  return `<span class="game-icon game-icon--combo" style="width:${size}px;height:${size}px" title="${esc(title)}" aria-label="${esc(title)}">` +
    `<img class="combo-half combo-half--a" src="assets/elements/${a}.webp" alt="" draggable="false">` +
    `<img class="combo-half combo-half--b" src="assets/elements/${b}.webp" alt="" draggable="false">` +
    `</span>`;
}
function reactionKey(id) {
  const raw = String(id || '');
  const m = /^(?:reaction|rx)_(.+)$/.exec(raw);
  if (m && REACTION_META[m[1]]) return m[1];
  return REACTION_META[raw] ? raw : null;
}
function reactionIcon(id, size = 22) {
  const key = reactionKey(id);
  const pair = key ? REACTION_META[key]?.pair : null;
  return pair ? comboElementIcon(pair, size) : elementIcon(null, size);
}
function skillName(sk) {
  const id = sk?.id;
  if (id && DOT_META[id]) return DOT_META[id].name;
  if (id === 'reaction' || id === 'rx') return 'ปฏิกิริยา';
  if (id && /^(?:reaction|rx)_/.test(id)) {
    const k = id.replace(/^(?:reaction|rx)_/, '');
    return (REACTION_META[k]?.name) || 'ปฏิกิริยา';
  }
  const rxKey = id ? reactionKey(id) : null;
  if (rxKey && REACTION_META[rxKey]) return REACTION_META[rxKey].name;
  if (id === '__basic__') return 'ตีปกติ';
  if (id === '__rune_shared__') return 'รูนรวม';
  return skillMeta(id)?.n || SPECIAL_SKILL_NAMES[id] || sk?.name || id || 'ไม่ทราบสกิล';
}
function runeMeta(kind) {
  return RUNES[kind] || null;
}
function runeName(r) {
  const kind = typeof r === 'string' ? r : r?.kind;
  return runeMeta(kind)?.n || (typeof r === 'object' && r?.name) || kind || 'รูน';
}
function runeKindTh(kind) {
  const m = runeMeta(kind);
  return RUNE_KIND_TH[m?.kind] || 'รูน';
}

// ไอคอนเกมใช้ atlas เดียว (สกิล 48px, วัตถุดิบ/รูน 48px) — ไม่ต้องโหลดรูปทีละไฟล์
function atlasIcon(atlas, id, size) {
  const idx = atlas.index[id];
  if (idx == null) return '';
  const col = idx % atlas.cols;
  const row = Math.floor(idx / atlas.cols);
  return `<i class="game-icon" style="width:${size}px;height:${size}px;background-image:url('${atlas.url}');background-size:${atlas.cols * size}px auto;background-position:-${col * size}px -${row * size}px"></i>`;
}
function skillIcon(sk, size = 38) {
  const id = sk?.id;
  const special = SPECIAL_SKILL_ICONS[id];
  if (special) {
    return `<img class="game-icon game-icon--img" src="${special}" width="${size}" height="${size}" alt="" aria-hidden="true" draggable="false">`;
  }
  if (reactionKey(id)) return reactionIcon(id, size);
  const dm = id ? DOT_META[id] : null;
  if (dm) return elementIcon(dm.element, size);
  const m = skillMeta(id);
  if (m?.icon) return atlasIcon(SKILL_ATLAS, m.icon, size);
  // แถวสังเคราะห์ (รูนรวม/ปฏิกิริยา/DoT/การ์ด/อาวุธ) ใช้ไอคอนธาตุจากวิกิแทน ?
  return elementIcon(sk?.element || (id && ELEMENT_META[id] ? id : null), size);
}
function runeIcon(r, tier = 1, size = 22) {
  const kind = typeof r === 'string' ? r : r?.kind;
  const t = Math.max(1, Math.min(3, (typeof r === 'object' && r?.tier) || tier || 1));
  return atlasIcon(MAT_ATLAS, `bl_rune_${kind}_${t}`, size);
}
function skillTags(sk) {
  const m = skillMeta(sk?.id);
  if (!m) return '';
  const type = m.type === 'magic' ? 'เวท' : 'กายภาพ';
  const mode = m.active ? 'ใช้งาน' : 'พาสซีฟ';
  const el = m.el ? `<span class="sk-tag el">${esc(elName(m.el))}</span>` : '';
  return `<span class="sk-tag mode">${mode}</span><span class="sk-tag type">${type}</span>${el}`;
}

const SOURCE_PARTS = [
  { key: 'skill', label: 'สกิลเอง', color: '#38bdf8' },
  { key: 'runeProc', label: 'รูนสุ่มผล', color: '#f59e0b' },
  { key: 'runeMod', label: 'รูนตัวคูณ', color: '#facc15' },
  { key: 'card', label: 'การ์ด', color: '#c084fc' },
  { key: 'gear', label: 'อาวุธ/เกียร์', color: '#f472b6' },
  { key: 'dot', label: 'DoT', color: '#4ade80' },
  { key: 'reaction', label: 'ปฏิกิริยา', color: '#ff6b4a' },
];

function sourceModeTag(part, srcObj) {
  if (!srcObj) return '';
  if (part.key === 'runeMod') return '~est';
  if (part.key === 'reaction') {
    const ex = (srcObj.reactionExact || 0) > 0.5;
    const md = (srcObj.reactionMod || 0) > 0.5;
    if (ex && md) return 'จริง+est';
    if (md) return '~est';
    return 'จริง';
  }
  if (part.key === 'card') {
    const ex = (srcObj.cardExact || 0) > 0.5;
    const md = (srcObj.cardMod || 0) > 0.5;
    if (ex && md) return 'จริง+est';
    if (md) return '~est';
    return 'จริง';
  }
  if (part.key === 'gear') {
    const ex = (srcObj.gearExact || 0) > 0.5;
    const md = (srcObj.gearMod || 0) > 0.5;
    if (ex && md) return 'จริง+est';
    if (md) return '~est';
    return 'จริง';
  }
  if (part.key === 'skill') {
    const hasEst =
      (srcObj.runeMod || 0) > 0.5 ||
      (srcObj.cardMod || 0) > 0.5 ||
      (srcObj.gearMod || 0) > 0.5 ||
      (srcObj.reactionMod || 0) > 0.5;
    return hasEst ? '~หักตัวคูณ' : 'จริง';
  }
  return 'จริง';
}

function buildStackedSegments(srcObj, totalDmg) {
  if (!srcObj || !(totalDmg > 0)) return '';
  const parts = [];
  for (const p of SOURCE_PARTS) {
    const val = Number(srcObj[p.key]) || 0;
    if (val <= 0.5) continue;
    const pct = (val / totalDmg) * 100;
    const mode = sourceModeTag(p, srcObj);
    parts.push(`<div class="seg-part" style="width:${pct.toFixed(2)}%;background:${p.color}" title="${esc(p.label)} (${esc(mode)}): ${fmtNum(val)} DMG (${pct.toFixed(1)}%)"></div>`);
  }
  return parts.join('');
}

const state = {
  port: null,
  tabs: [],
  selectedTabId: preferTabId,
  summary: null,
  savedRuns: [],
  activeTab: 'overview',
  skillSort: 'dmg',
  skillQuery: '',
  expandedSkills: new Set(),
  expandAll: false,
  logFilter: 'all',
  runAId: '',
  runBId: 'LIVE',
  farmRows: null,
  tabsSig: '',
  runsSig: '',
  rafId: 0,
  captureError: '',
  skillsSig: '',
};

function scheduleRender() {
  if (document.hidden || state.rafId) return;
  state.rafId = requestAnimationFrame(() => {
    state.rafId = 0;
    if (!document.hidden) renderSafely();
  });
}

if (isPopout) {
  $('btnPopout').classList.add('hidden');
}

function send(msg) {
  if (!state.port) return;
  try { state.port.postMessage({ tabId: state.selectedTabId, ...msg }); } catch (_) {}
}

function connect() {
  const port = (state.port = chrome.runtime.connect({ name: 'nc-ui' }));
  port.onMessage.addListener((msg) => {
    if (!msg) return;
    if (msg.type === 'init') {
      state.selectedTabId = msg.selectedTabId || state.selectedTabId;
      state.captureError = '';
      updateTabs(msg.tabs || []);
      updateSavedRuns(msg.savedRuns || []);
      renderCaptureControls();
    } else if (msg.type === 'tabs') {
      updateTabs(msg.tabs || []);
      renderCaptureControls();
    } else if (msg.type === 'savedRuns') {
      updateSavedRuns(msg.savedRuns || [], msg.justSavedId);
    } else if (msg.type === 'summary') {
      if (msg.tabs) updateTabs(msg.tabs);
      if (msg.summary && !state.selectedTabId) state.selectedTabId = msg.summary.tabId;
      if (msg.summary?.enabled) state.captureError = '';
      state.summary = msg.summary;
      try { farmTick(msg.summary); } catch (e) { console.error('farmTick', e); }
      scheduleRender();
    } else if (msg.type === 'captureError') {
      state.captureError = msg.message || 'ไม่สามารถเชื่อมต่อแท็บเกมได้ กรุณารีเฟรชหน้าเกม (F5)';
      renderCaptureControls();
    } else if (msg.type === 'exportResult') {
      triggerDownload(msg.filename, msg.data, msg.format === 'csv' ? 'text/csv;charset=utf-8' : 'application/json;charset=utf-8');
    }
  });
  port.onDisconnect.addListener(() => {
    state.port = null;
    setTimeout(connect, 1000);
  });
  port.postMessage({ cmd: 'init', preferTabId, activeTab: state.activeTab, visible: !document.hidden });
}

document.addEventListener('visibilitychange', () => {
  const visible = !document.hidden;
  send({ cmd: 'setVisible', visible });
  if (visible && state.summary) scheduleRender();
});

function triggerDownload(filename, content, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function updateTabs(tabs) {
  state.tabs = tabs;
  const sig = JSON.stringify(tabs.map((t) => [t.tabId, t.heroName, t.lv, t.mapName, t.channelId, t.connected, t.enabled, t.autoStopped]));
  if (sig === state.tabsSig) return;
  state.tabsSig = sig;

  const sel = $('tabSelect');
  if (!tabs.length) {
    sel.innerHTML = '<option value="">ไม่พบแท็บ Night Camp</option>';
    return;
  }
  if (!state.selectedTabId || !tabs.some((t) => t.tabId === state.selectedTabId)) {
    const conn = tabs.find((t) => t.enabled) || tabs.find((t) => t.connected) || tabs[0];
    state.selectedTabId = conn.tabId;
    send({ cmd: 'selectTab', tabId: state.selectedTabId });
  }
  sel.innerHTML = tabs
    .map((t) => {
      const icon = t.enabled ? (t.connected ? '🟢' : '🟡') : '⚪';
      const label = t.heroName
        ? `${icon} ${t.heroName} Lv${t.lv} (${t.jobName}) · ${t.mapName || '-'}${t.channelId ? ' CH' + t.channelId : ''}`
        : `${icon} Tab #${t.tabId}: ${t.title || 'Night Camp'}${t.enabled ? '' : ' (ปิดอยู่)'}`;
      return `<option value="${t.tabId}" ${t.tabId === state.selectedTabId ? 'selected' : ''}>${esc(label)}</option>`;
    })
    .join('');
}

function updateSavedRuns(runs, justSavedId = '') {
  state.savedRuns = runs;
  const sig = JSON.stringify(runs.map((r) => [r.id, r.label]));
  if (sig === state.runsSig && !justSavedId) return;
  state.runsSig = sig;

  if (justSavedId) state.runAId = justSavedId;
  else if (!state.runAId && runs.length) state.runAId = runs[0].id;
  if (state.runAId && !runs.some((r) => r.id === state.runAId)) {
    state.runAId = runs[0]?.id || '';
  }

  const optsA = runs.length
    ? runs.map((r) => `<option value="${esc(r.id)}" ${r.id === state.runAId ? 'selected' : ''}>${esc(r.label)} (${fmtTime(r.createdAt)})</option>`).join('')
    : '<option value="">(กด “บันทึกรอบ” ด้านบนเพื่อเก็บสถิติ)</option>';
  $('selectRunA').innerHTML = optsA;

  const optsB = `<option value="LIVE" ${state.runBId === 'LIVE' ? 'selected' : ''}>🔴 LIVE (รอบปัจจุบัน)</option>` +
    runs.map((r) => `<option value="${esc(r.id)}" ${r.id === state.runBId ? 'selected' : ''}>${esc(r.label)} (${fmtTime(r.createdAt)})</option>`).join('');
  $('selectRunB').innerHTML = optsB;
  $('btnDeleteRunA').classList.toggle('hidden', !state.runAId);

  if (state.activeTab === 'compare') renderSafely();
}

// Wire controls
function toggleCapture() {
  const tabInfo = state.tabs.find((t) => t.tabId === state.selectedTabId);
  const curEnabled = !!(tabInfo?.enabled ?? state.summary?.enabled);
  state.captureError = '';
  renderCaptureControls();
  send({ cmd: 'setCapture', enabled: !curEnabled });
}

$('tabSelect').addEventListener('change', (e) => {
  state.selectedTabId = Number(e.target.value) || null;
  state.expandedSkills.clear();
  state.captureError = '';
  send({ cmd: 'selectTab', tabId: state.selectedTabId });
});

$('btnToggleCapture').addEventListener('click', toggleCapture);
$('btnEmptyStart').addEventListener('click', toggleCapture);
$('btnRefreshTabs').addEventListener('click', () => {
  state.captureError = '';
  send({ cmd: 'refreshTabs' });
});
$('btnReset').addEventListener('click', () => {
  state.expandedSkills.clear();
  send({ cmd: 'reset' });
});
$('btnSaveRun').addEventListener('click', () => {
  const s = state.summary;
  const defaultName = s?.hero ? `${s.hero.name} (${s.hero.weaponName})` : 'Snapshot';
  const label = window.prompt('ตั้งชื่อ Snapshot (สำหรับเทียบ A/B):', defaultName);
  if (label !== null) send({ cmd: 'saveRun', label: label.trim() || defaultName });
});
$('btnPopout').addEventListener('click', () => send({ cmd: 'openPopout' }));

$('btnExport').addEventListener('click', (e) => {
  e.stopPropagation();
  $('exportMenu').classList.toggle('hidden');
});
document.addEventListener('click', () => $('exportMenu').classList.add('hidden'));
$('exportMenu').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-export]');
  if (!btn) return;
  send({ cmd: 'exportData', format: btn.dataset.export });
  $('exportMenu').classList.add('hidden');
});

$('navTabs').addEventListener('click', (e) => {
  const btn = e.target.closest('.nav-tab');
  if (!btn) return;
  state.activeTab = btn.dataset.tab;
  for (const b of $('navTabs').querySelectorAll('.nav-tab')) b.classList.toggle('active', b === btn);
  for (const p of document.querySelectorAll('.tab-pane')) p.classList.toggle('active', p.id === 'tab-' + state.activeTab);
  for (const tab of $('navTabs').querySelectorAll('.nav-tab')) tab.setAttribute('aria-selected', String(tab === btn));
  send({ cmd: 'setActiveTab', activeTab: state.activeTab });
  renderSafely();
});

$('dpsModeSeg').addEventListener('click', (e) => {
  const b = e.target.closest('[data-mode]');
  if (!b) return;
  send({ cmd: 'setDpsMode', mode: b.dataset.mode });
});

$('skillSearch').addEventListener('input', (e) => {
  state.skillQuery = e.target.value.trim().toLowerCase();
  renderSafely();
});

$('skillSortSeg').addEventListener('click', (e) => {
  const b = e.target.closest('[data-sort]');
  if (!b) return;
  state.skillSort = b.dataset.sort;
  for (const x of $('skillSortSeg').querySelectorAll('.seg')) {
    const active = x === b;
    x.classList.toggle('active', active);
    x.setAttribute('aria-pressed', String(active));
  }
  renderSafely();
});

$('btnExpandAll').addEventListener('click', () => {
  state.expandAll = !state.expandAll;
  if (!state.expandAll) state.expandedSkills.clear();
  else for (const sk of state.summary?.skills || []) state.expandedSkills.add(sk.id);
  $('btnExpandAll').textContent = state.expandAll ? 'ย่อทั้งหมด' : 'เปิดทั้งหมด';
  renderSafely();
});

function toggleSkillHead(head) {
  if (!head) return;
  const sid = head.dataset.sid;
  if (!sid) return;
  if (state.expandedSkills.has(sid)) state.expandedSkills.delete(sid);
  else state.expandedSkills.add(sid);
  renderSafely();
}

$('skillsContainer').addEventListener('click', (e) => {
  toggleSkillHead(e.target.closest('.skill-head'));
});
$('skillsContainer').addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' && e.key !== ' ') return;
  const head = e.target.closest('.skill-head');
  if (!head) return;
  e.preventDefault();
  toggleSkillHead(head);
});

$('selectRunA').addEventListener('change', (e) => {
  state.runAId = e.target.value;
  $('btnDeleteRunA').classList.toggle('hidden', !state.runAId);
  renderSafely();
});
$('selectRunB').addEventListener('change', (e) => {
  state.runBId = e.target.value;
  renderSafely();
});
$('btnDeleteRunA').addEventListener('click', () => {
  if (state.runAId) send({ cmd: 'deleteRun', runId: state.runAId });
});

$('logFilterSeg').addEventListener('click', (e) => {
  const b = e.target.closest('[data-log]');
  if (!b) return;
  state.logFilter = b.dataset.log;
  for (const x of $('logFilterSeg').querySelectorAll('.seg')) {
    const active = x === b;
    x.classList.toggle('active', active);
    x.setAttribute('aria-pressed', String(active));
  }
  renderSafely();
});

function renderCaptureControls() {
  const s = state.summary;
  const tabInfo = state.tabs.find((t) => t.tabId === state.selectedTabId);
  const enabled = !!(tabInfo?.enabled ?? s?.enabled);
  const autoStopped = !!(tabInfo?.autoStopped ?? s?.autoStopped);
  const hasTabs = state.tabs.length > 0;

  const dot = $('liveDot');
  const dotState = enabled ? (tabInfo?.connected ? 'online' : 'paused') : 'offline';
  dot.className = 'dot ' + dotState;
  dot.setAttribute('aria-label', dotState === 'online'
    ? 'เชื่อมต่อและกำลังเก็บข้อมูล'
    : dotState === 'paused'
      ? 'เปิดเก็บข้อมูลแต่ยังไม่ได้รับข้อมูล'
      : 'ปิดการเก็บข้อมูล');

  const btn = $('btnToggleCapture');
  btn.disabled = !hasTabs;
  if (enabled) {
    btn.textContent = '⏹ ปิด';
    btn.className = 'btn stop-btn';
    btn.title = 'หยุดเก็บข้อมูลแท็บนี้';
  } else {
    btn.textContent = '▶ เปิด';
    btn.className = 'btn start-btn';
    btn.title = 'เปิดเก็บข้อมูลแท็บที่เลือก';
  }
  $('btnEmptyStart').disabled = !hasTabs;

  const noticeEl = $('captureNotice');
  const noticeMsg = state.captureError
    ? state.captureError
    : (!enabled && autoStopped)
      ? 'ปิดเก็บข้อมูลอัตโนมัติหลังปิดหน้าต่างครบ 5 นาที (Socket เกมยังเชื่อมต่อปกติ — กด ▶ เปิด เพื่อเก็บต่อได้เลย)'
      : '';
  noticeEl.classList.toggle('hidden', !noticeMsg);
  noticeEl.textContent = noticeMsg;
}

const SUMMARY_CONTAINER_IDS = [
  'alertsBar',
  'overviewKpis',
  'expProgressBox',
  'overviewStatusBars',
  'overviewTopSkills',
  'skillsSourceLegend',
  'skillsContainer',
  'runesSummaryContainer',
  'elementsContainer',
  'reactionsRow',
  'statusReactContainer',
  'armoursContainer',
  'bossContainer',
  'monstersContainer',
  'survivalGrid',
  'econGrid',
  'potsBreakdown',
  'dropsContainer',
  'buffsContainer',
  'execContainer',
  'partyContainer',
  'partySummaryBox',
  'compareContainer',
  'logContainer',
  'compBar',
  'compLegend'
];

function clearSparkline() {
  const canvas = $('sparkCanvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
}

// เมื่อไม่มีข้อมูลรอบปัจจุบัน ต้องล้างค่าที่ขึ้นกับ summary ทั้งหมด
// ไม่ให้ตัวเลข/ตารางของรอบก่อนค้างอยู่ใต้ empty state
function clearDynamicView() {
  for (const id of SUMMARY_CONTAINER_IDS) {
    const el = $(id);
    if (el) el.innerHTML = '';
  }
  for (const id of ['overviewStatusCard', 'bossSection']) $(id)?.classList.add('hidden');
  $('#alertsBar')?.classList.add('hidden');
  for (const id of ['stripDps', 'stripCrit', 'stripBaseXp', 'stripJobXp', 'stripDtps', 'stripNet']) {
    const el = $(id);
    if (el) el.textContent = '—';
  }
  $('stripNet').className = 'strip-val amber';
  $('dpsModeBadge').textContent = '';
  $('sessionTimer').textContent = 'เวลาเก็บ — · ต่อสู้จริง —';
  $('expSessionBadge').textContent = 'รอบนี้ +0 / +0';
  $('compTotal').textContent = '—';
  $('statusReactBadge').textContent = '—';
  $('survivalBadge').textContent = 'ตาย: —';
  $('crowdBadge').textContent = 'แมพ: —';
  $('dryStreakBadge').textContent = '—';
  $('partyBadge').textContent = '—';
  $('compareContainer').innerHTML = '<div class="muted">ยังไม่มีข้อมูลรอบปัจจุบันสำหรับเปรียบเทียบ</div>';
  $('logContainer').innerHTML = '<div class="muted">ยังไม่มีบันทึกการต่อสู้</div>';
  state.skillsSig = '';
  clearSparkline();
}

function showPanelError(error) {
  const el = $('panelError');
  if (!el) return;
  el.textContent = 'แสดงผลบางส่วนไม่สำเร็จ · ลองกดรีเฟรชแท็บหรือเปิดเก็บข้อมูลใหม่';
  el.classList.remove('hidden');
  if (error) console.error('telemetry render error', error);
}

function hidePanelError() {
  $('panelError')?.classList.add('hidden');
}

function renderSafely() {
  try {
    render();
    hidePanelError();
  } catch (error) {
    showPanelError(error);
  }
}

function render() {
  const s = state.summary;
  const hasData = !!(s && s.hero);
  const isFarmTab = state.activeTab === 'farm';
  $('emptyState').classList.toggle('hidden', hasData || isFarmTab);
  $('navTabs').classList.toggle('hidden', !hasData && !isFarmTab);
  for (const pane of document.querySelectorAll('.tab-pane')) {
    const farmPane = pane.id === 'tab-farm';
    pane.classList.toggle('hidden', !hasData && !(isFarmTab && farmPane));
  }
  renderCaptureControls();

  const tabInfo = state.tabs.find((t) => t.tabId === state.selectedTabId);
  const enabled = !!(tabInfo?.enabled ?? s?.enabled);

  if (!hasData) {
    clearDynamicView();
    if (state.activeTab === 'farm') renderFarm();
    $('heroTitle').textContent = !state.tabs.length
      ? 'เปิดแท็บ https://play.nightcamp.app/ แล้วกดเช็กแท็บ'
      : enabled
        ? 'กำลังรอแพ็กเก็ตจากตัวละครในแท็บเกม...'
        : 'สแตนด์บาย (ปิดอยู่) · กด ▶ เปิด เพื่อเริ่มเก็บข้อมูล';
    $('rttBadge').textContent = 'RTT —';
    return;
  }

  const h = s.hero;
  const k = s.kpis;
  const ch = s.map.channelId ? ` CH${s.map.channelId}` : '';
  const tod = s.isNight ? '🌙' : '☀️';
  $('heroTitle').textContent = `${h.name} · Lv${h.lv} ${jobName(h)} (อาชีพ ${h.jobLv}) · ${s.map.name}${ch} ${tod}`;

  const rttCur = s.rtt?.cur;
  const rttEl = $('rttBadge');
  rttEl.textContent = rttCur != null ? `RTT ${rttCur}ms` : 'RTT —';
  rttEl.className = 'badge ' + (rttCur == null ? 'muted' : rttCur < 120 ? 'good' : rttCur < 250 ? 'warn' : 'bad');

  $('dpsModeBadge').textContent = s.dpsMode === 'active' ? '(ตอนสู้)' : '(ทั้งรอบ)';
  $('stripDps').textContent = `${fmtNum(k.dps5)} / ${fmtNum(k.dpsTotal)}`;
  $('stripCrit').textContent = `${k.critRate.toFixed(1)}%`;
  $('stripBaseXp').textContent = `${fmtNum(k.xpPerMin)}`;
  $('stripJobXp').textContent = `${fmtNum(k.jobXpPerMin)}`;
  $('stripDtps').textContent = `${fmtNum(k.dtpsTotal)}`;
  const net = s.econ.netProfitPerHr;
  $('stripNet').textContent = `${net >= 0 ? '+' : ''}${fmtNum(net)}`;
  $('stripNet').className = 'strip-val ' + (net >= 0 ? 'green' : 'red');

  try {
    if (state.activeTab === 'overview') renderOverview();
    else if (state.activeTab === 'skills') renderSkills();
    else if (state.activeTab === 'elements') renderElements();
    else if (state.activeTab === 'econ') renderEcon();
    else if (state.activeTab === 'party') {
      renderParty();
      renderLog();
    }
    else if (state.activeTab === 'compare') {
      renderCompare();
      renderLog();
    }
    else if (state.activeTab === 'farm') {
      renderFarm();
    }
  } catch (e) {
    console.error('render error:', e);
  }
}

function renderOverview() {
  const s = state.summary;
  const k = s.kpis;
  const h = s.hero;
  const ec = s.econ;

  $('sessionTimer').textContent = `เวลาเก็บ ${fmtDurMs(s.elapsedMs)} · ต่อสู้จริง ${fmtDurMs(s.activeCombatMs)}`;
  for (const b of $('dpsModeSeg').querySelectorAll('.seg')) {
    const active = b.dataset.mode === s.dpsMode;
    b.classList.toggle('active', active);
    b.setAttribute('aria-pressed', String(active));
  }

  // Alerts
  const alerts = [];
  if (Math.abs(s.map.lvGap) > 3 && s.map.mobAvgLv > 0) {
    alerts.push({ cls: 'warn', text: `⚠ เลเวลต่างจากมอน ${s.map.lvGap > 0 ? '+' : ''}${s.map.lvGap} (เกิน ±3 EXP ลด)` });
  }
  if (h.minDur < 25) alerts.push({ cls: 'bad', text: `🔧 อาวุธ/เกราะทนทาน ${h.minDur}%` });
  if (h.loadPct >= 80) alerts.push({ cls: 'warn', text: `⚖ น้ำหนัก ${h.loadPct}%` });
  if (ec.hpPotEtaMin != null && ec.hpPotEtaMin < 15) alerts.push({ cls: 'bad', text: `🧪 ยา HP เหลือ ~${ec.hpPotEtaMin.toFixed(0)} นาที` });
  if (ec.spPotEtaMin != null && ec.spPotEtaMin < 15) alerts.push({ cls: 'warn', text: `💧 ยา SP เหลือ ~${ec.spPotEtaMin.toFixed(0)} นาที` });
  if (s.map.partyThread) alerts.push({ cls: 'good', text: `🧶 ด้ายเชิดทำงาน (+5% Drop/Regen)` });

  const ab = $('alertsBar');
  ab.classList.toggle('hidden', alerts.length === 0);
  ab.innerHTML = alerts.map((a) => `<span class="badge ${a.cls}">${esc(a.text)}</span>`).join('');

  $('overviewKpis').innerHTML = [
    { t: 'DPS เฉลี่ยทั้งรอบ', m: `${fmtNum(k.dpsTotal)}`, s: `5 วิ: ${fmtNum(k.dps5)} · สูงสุด: ${fmtNum(k.peakDps5)}`, cls: 'cyan' },
    { t: 'อัตราคริติคอล', m: `${k.critRate.toFixed(1)}%`, s: `สัดส่วนคริ: ${k.critShare.toFixed(0)}% · ${k.totalHits} ครั้ง`, cls: 'gold' },
    { t: 'EXP ฐาน / อาชีพ ต่อนาที', mHtml: `<span class="gold">${esc(fmtNum(k.xpPerMin))}</span> <span class="muted">/</span> <span class="green">${esc(fmtNum(k.jobXpPerMin))}</span>`, s: `ฐาน ${k.baseMaxed ? 'MAX' : fmtEtaSec(k.xpEtaSec)} · อาชีพ ${k.jobMaxed ? 'MAX' : fmtEtaSec(k.jobXpEtaSec)}`, cls: '' },
    { t: 'ฆ่ามอน & ดาเมจรวม', m: `${k.killsPerMin.toFixed(1)}/นาที`, s: `${k.kills} ตัว · ${fmtNum(k.totalDmgDealt)} ดาเมจ`, cls: '' },
    { t: 'ดาเมจที่ได้รับ', m: `${fmtNum(k.dtpsTotal)}/วิ`, s: `ฮีล: ${fmtNum(k.hps60)}/วิ · หลบ ${k.dodgeRate.toFixed(0)}%`, cls: 'red' },
    { t: 'กำไรสุทธิ / ชม.', m: `${ec.netProfitPerHr >= 0 ? '+' : ''}${fmtNum(ec.netProfitPerHr)} เหรียญ`, s: `ค่ายา ${fmtNum(ec.potCostPerHr)}/ชม. · ดาเมจ/ยา ${fmtNum(ec.dpsPerPot)}`, cls: ec.netProfitPerHr >= 0 ? 'green' : 'red' },
  ]
    .map((x) => `<div class="kpi-box"><div class="kpi-title">${esc(x.t)}</div><div class="kpi-main ${x.cls}">${x.mHtml || esc(x.m)}</div><div class="kpi-sub">${esc(x.s)}</div></div>`)
    .join('');

  $('expSessionBadge').innerHTML = `รอบนี้ <span class="gold">+${esc(fmtNum(k.totalXp))} EXP ฐาน</span> · <span class="green">+${esc(fmtNum(k.totalJobXp))} EXP อาชีพ</span>`;
  const baseValTxt = k.baseMaxed ? 'MAX' : `${fmtNum(h.xp)}/${fmtNum(h.xpNext)} (${k.xpPct.toFixed(1)}%)`;
  const jobValTxt = k.jobMaxed ? 'MAX' : `${fmtNum(h.jobXp)}/${fmtNum(h.jobXpNext)} (${k.jobXpPct.toFixed(1)}%)`;
  const baseGainTxt = k.baseLvGained > 0 ? ` <span class="badge good">+${k.baseLvGained}</span>` : '';
  const jobGainTxt = k.jobLvGained > 0 ? ` <span class="badge good">+${k.jobLvGained}</span>` : '';
  $('expProgressBox').innerHTML = `
    <div class="exp-row">
      <div class="bar-row-top">
        <span><b>เลเวลฐาน ${h.lv}${h.lvMax ? '/' + h.lvMax : ''}</b>${baseGainTxt}</span>
        <span class="mono gold">${esc(baseValTxt)}</span>
      </div>
      <div class="bar-track"><div class="bar-fill base" style="width:${k.xpPct.toFixed(1)}%"></div></div>
      <div class="exp-meta">
        <span class="mono">${fmtNum(k.xpPerMin)}/m · ${fmtNum(k.xpPerHr)}/h</span>
        <span>ETA ${k.baseMaxed ? 'MAX' : fmtEtaSec(k.xpEtaSec)}</span>
      </div>
    </div>
    <div class="exp-row">
      <div class="bar-row-top">
        <span><b>เลเวลอาชีพ ${h.jobLv}${h.jobMax ? '/' + h.jobMax : ''}</b>${jobGainTxt}</span>
        <span class="mono green">${esc(jobValTxt)}</span>
      </div>
      <div class="bar-track"><div class="bar-fill job" style="width:${k.jobXpPct.toFixed(1)}%"></div></div>
      <div class="exp-meta">
        <span class="mono">${fmtNum(k.jobXpPerMin)}/m · ${fmtNum(k.jobXpPerHr)}/h</span>
        <span>ETA ${k.jobMaxed ? 'MAX' : fmtEtaSec(k.jobXpEtaSec)}</span>
      </div>
    </div>
  `;

  drawSparkline(s.sparkline);

  // Composition bar: 7 Damage Sources (Skill / Rune Proc / Rune Mod / Card / Gear / DoT / Reaction)
  const tot = Math.max(1, k.totalDmgDealt);
  const srcAll = s.sources || {
    skill: k.directDmg,
    runeProc: k.procDmg,
    runeMod: 0,
    card: 0,
    gear: 0,
    dot: k.dotDmg,
    reaction: k.reactionDmg || 0,
  };
  $('compTotal').textContent = `${fmtNum(k.totalDmgDealt)} ดาเมจ`;
  $('compBar').innerHTML = buildStackedSegments(srcAll, tot);
  $('compLegend').innerHTML = SOURCE_PARTS
    .filter((p) => (srcAll[p.key] || 0) > 0.5 || p.key === 'skill')
    .map((p) => {
      const v = srcAll[p.key] || 0;
      const pct = k.totalDmgDealt > 0 ? (v / tot) * 100 : 0;
      const tag = sourceModeTag(p, srcAll);
      return `<span><i style="color:${p.color};font-style:normal">■</i> ${esc(p.label)} <span class="muted" style="font-size:9px">[${esc(tag)}]</span> <b>${pct.toFixed(1)}%</b> (${fmtNum(v)})</span>`;
    })
    .join('');

  // Status DoT & Elemental Reactions summary card on Overview
  const dotsList = s.dots || [];
  const rxList = s.reactions || [];
  const statusCard = $('overviewStatusCard');
  if (statusCard) {
    const hasStatusOrRx = dotsList.length > 0 || rxList.length > 0;
    statusCard.classList.toggle('hidden', !hasStatusOrRx);
    if (hasStatusOrRx) {
      const dotPct = k.totalDmgDealt > 0 ? ((srcAll.dot || 0) / tot) * 100 : 0;
      const rxPct = k.totalDmgDealt > 0 ? ((srcAll.reaction || 0) / tot) * 100 : 0;
      $('overviewStatusBadge').textContent = `DoT ${dotPct.toFixed(1)}% · ปฏิกิริยา ${rxPct.toFixed(1)}%`;

      const items = [
        ...dotsList.map((d) => ({
          kind: 'dot',
          name: d.name,
          color: d.color || elColor(d.element),
          dmg: d.dmg || 0,
          sharePct: d.sharePct || 0,
          dps: d.dps || 0,
          sub: `${d.ticks} ครั้ง`,
          tagHtml: d.sourceBucket === 'runeProc'
            ? '<span class="muted" style="font-size:9px">[รูนสุ่มผล]</span>'
            : d.inferred
              ? '<span class="est-tag">~est</span>'
              : '<span class="exact-tag">จริง</span>',
        })),
        ...rxList.map((r) => ({
          kind: 'rx',
          name: r.name,
          color: r.color || '#ff6b4a',
          dmg: r.dmg || 0,
          sharePct: r.sharePct || 0,
          dps: r.dps || 0,
          sub: `×${r.count}`,
          tagHtml: r.exactDmg > 0 && r.estDmg > 0
            ? '<span class="est-tag">จริง+est</span>'
            : r.exactDmg > 0
              ? '<span class="exact-tag">จริง</span>'
              : r.estDmg > 0
                ? '<span class="est-tag">~est</span>'
                : `<span class="muted" style="font-size:9px">[${r.mode === 'spread' ? 'กระจายเผา' : 'CC'}]</span>`,
        })),
      ]
        .sort((a, b) => b.dmg - a.dmg)
        .slice(0, 8);

      $('overviewStatusBars').innerHTML = items
        .map((it) => {
          const w = it.dmg > 0 ? Math.max(2, Math.min(100, it.sharePct)).toFixed(1) : '0.0';
          const rightTxt = it.dmg > 0
            ? `${fmtNum(it.dmg)} (${it.sharePct.toFixed(1)}%) · ${fmtNum(it.dps)}/s`
            : `${it.sub} (ไม่มีดาเมจตรง)`;
          return `<div class="bar-row">
            <div class="bar-row-top">
              <span><i class="el-dot" style="display:inline-block;background:${esc(it.color)};margin-right:5px"></i>${esc(it.name)} <span class="muted">(${esc(it.sub)})</span> ${it.tagHtml}</span>
              <span class="mono">${esc(rightTxt)}</span>
            </div>
            <div class="bar-track"><div class="bar-fill" style="width:${w}%;background:${esc(it.color)}"></div></div>
          </div>`;
        })
        .join('');
    }
  }

  // Top 5 Skills
  const top = s.skills.filter((sk) => sk.totalDmg > 0).slice(0, 5);
  $('overviewTopSkills').innerHTML = top.length
    ? top
        .map((sk) => {
          const c = elColor(sk.element);
          return `<div class="bar-row">
            <div class="bar-row-top">
              <span class="sk-line">${skillIcon(sk, 22)}<i class="el-dot" style="display:inline-block;background:${c};margin-right:5px"></i>${esc(skillName(sk))}</span>
              <span class="mono">${fmtNum(sk.totalDmg)} (${sk.sharePct.toFixed(1)}%) · ${fmtNum(sk.dps)}/s</span>
            </div>
            <div class="bar-track"><div class="bar-fill" style="width:${sk.sharePct.toFixed(1)}%;background:${c}"></div></div>
          </div>`;
        })
        .join('')
    : '<div class="muted">ยังไม่มีดาเมจที่บันทึก</div>';
}

function drawSparkline(points) {
  const canvas = $('sparkCanvas');
  if (!canvas || !points || !points.length) return;
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const dpr = window.devicePixelRatio || 1;
  const targetW = Math.round(rect.width * dpr);
  const targetH = Math.round(rect.height * dpr);
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const w = rect.width;
  const h = rect.height;
  ctx.clearRect(0, 0, w, h);

  let maxVal = 10;
  for (const p of points) maxVal = Math.max(maxVal, p.dps, p.dtps);

  // Subtle horizontal grid
  ctx.strokeStyle = 'rgba(148,163,184,0.12)';
  ctx.lineWidth = 1;
  for (const f of [0.25, 0.5, 0.75]) {
    const y = h - f * (h - 14) - 4;
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
  }

  const xAt = (i) => (i / Math.max(1, points.length - 1)) * w;
  const yAt = (v) => h - 4 - (v / maxVal) * (h - 18);

  // DTPS red fill
  ctx.beginPath();
  ctx.moveTo(0, h - 4);
  for (let i = 0; i < points.length; i++) ctx.lineTo(xAt(i), yAt(points[i].dtps));
  ctx.lineTo(w, h - 4);
  ctx.closePath();
  ctx.fillStyle = 'rgba(248, 113, 113, 0.25)';
  ctx.fill();

  // DPS cyan line
  ctx.beginPath();
  for (let i = 0; i < points.length; i++) {
    const x = xAt(i), y = yAt(points[i].dps);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 1.8;
  ctx.stroke();

  // Max label
  ctx.fillStyle = '#8b9bb4';
  ctx.font = '10px monospace';
  ctx.fillText(`Max ${fmtNum(maxVal)}/s`, 4, 11);
}

function renderSkills() {
  const s = state.summary;
  if (!s) return;
  const q = state.skillQuery;
  let list = s.skills.slice();
  if (q) {
    list = list.filter((sk) => {
      const meta = skillMeta(sk.id);
      const hay = [sk.name, sk.id, meta?.n, meta?.en, meta?.d, meta?.jobName].filter(Boolean).join(' ').toLowerCase();
      if (hay.includes(q)) return true;
      if (sk.equippedRunes.some((r) => `${r.name} ${r.kind} ${runeName(r)}`.toLowerCase().includes(q))) return true;
      if (sk.runeChildren.some((c) => `${c.name} ${c.kind} ${runeName(c)}`.toLowerCase().includes(q))) return true;
      return sk.runeTriggers.some((t) => `${t.name} ${t.kind} ${runeName(t)}`.toLowerCase().includes(q));
    });
  }
  const sorters = {
    dmg: (a, b) => b.totalDmg - a.totalDmg,
    dps: (a, b) => b.dps - a.dps,
    hits: (a, b) => b.hits - a.hits,
    crit: (a, b) => b.critRate - a.critRate,
    avg: (a, b) => b.avgHit - a.avgHit,
  };
  list.sort(sorters[state.skillSort] || sorters.dmg);

  // ลิสต์สกิลมีได้หลายร้อยแถว: ถ้าข้อมูลที่ใช้แสดงไม่เปลี่ยน ไม่ต้องสร้าง DOM ใหม่ทุก heartbeat
  const skillSig = JSON.stringify({
    q,
    sort: state.skillSort,
    all: state.expandAll,
    open: Array.from(state.expandedSkills).sort(),
    total: s.kpis?.totalDmgDealt || 0,
    sources: s.sources || null,
    skills: list.map((sk) => [
      sk.id, sk.totalDmg, sk.dps, sk.hits, sk.dotTicks, sk.critRate, sk.avgHit, sk.maxHit,
      sk.sharePct, sk.directDmg, sk.procChildDmg, sk.dotDmg, sk.miss, sk.evade, sk.refused,
      (sk.equippedRunes || []).map((r) => [r.kind, r.tier, r.qb, r.grade]),
      (sk.runeChildren || []).map((c) => [c.kind, c.totalDmg, c.shareOfSkill, c.hits, c.dotTicks, c.critRate, c.avgHit, c.maxHit]),
      (sk.runeTriggers || []).map((t) => [t.kind, t.hits, t.triggerRate, t.avgWith, t.avgWithout, t.estBonusDmg, t.alwaysOn])
    ]),
    runes: (s.runes || []).map((r) => [r.kind, r.triggers, r.exactDmg, r.estBonusDmg, r.sharePct, r.equippedOn])
  });
  if (skillSig === state.skillsSig) return;

  const gSrc = s.sources || {};
  const gTot = Math.max(1, s.kpis?.totalDmgDealt || 0);
  $('skillsSourceLegend').innerHTML = SOURCE_PARTS.map((p) => {
    const v = gSrc[p.key] || 0;
    const pctTxt = (s.kpis?.totalDmgDealt || 0) > 0 && v > 0.5 ? ` <b>${((v / gTot) * 100).toFixed(0)}%</b>` : '';
    return `<span class="src-legend-item"><i class="src-swatch" style="background:${p.color}"></i>${esc(p.label)}${pctTxt}</span>`;
  }).join('');

  const roman = (t) => 'I'.repeat(Math.max(1, Math.min(3, t || 1)));
  $('skillsContainer').innerHTML = list.length
    ? list
        .map((sk) => {
          const open = state.expandedSkills.has(sk.id);
          const color = elColor(sk.element);
          const catBadge = sk.sourceCat === 'card'
            ? '<span class="cat-tag card">🃏 การ์ด</span>'
            : sk.sourceCat === 'gear'
              ? '<span class="cat-tag gear">⚔ อาวุธ</span>'
              : sk.sourceCat === 'reaction'
                ? '<span class="cat-tag reaction">⚡ ปฏิกิริยา</span>'
                : sk.sourceCat === 'dot'
                  ? '<span class="cat-tag dot-tag">DoT</span>'
                  : '';
          const srcObj = sk.sources || { skill: sk.directDmg, runeProc: sk.procChildDmg, dot: sk.dotDmg };
          const runeBadges = sk.equippedRunes
            .map((r) => {
              const qbPct = Math.round((r.qb || 0) * 100);
              const tip = `โบนัสทอย: ${qbPct >= 0 ? '+' : ''}${qbPct}%`;
              return `<span class="rune-pill ${esc(r.grade)}" title="${esc(tip)}">${runeIcon(r, r.tier, 16)}${esc(runeName(r))} ${roman(r.tier)}</span>`;
            })
            .join('');

          let detailHtml = '';
          if (open) {
            const srcPills = SOURCE_PARTS
              .filter((p) => (srcObj[p.key] || 0) > 0.5)
              .map((p) => {
                const val = srcObj[p.key] || 0;
                const pct = sk.totalDmg > 0 ? (val / sk.totalDmg) * 100 : 0;
                const mode = sourceModeTag(p, srcObj);
                return `<span class="src-pill"><i class="src-swatch" style="background:${p.color}"></i>${esc(p.label)} <b>${fmtNum(val)}</b> <span class="muted">(${pct.toFixed(1)}% · ${esc(mode)})</span></span>`;
              })
              .join('');

            const childRows = sk.runeChildren.length
              ? `<div>
                  <div class="sub-hd">รูนที่ทำให้เกิดดาเมจเพิ่ม <span class="exact-tag">ค่าจริง</span></div>
                  <table class="tbl">
                    <thead><tr><th>รูน</th><th class="num">DMG</th><th class="num">% ของสกิล</th><th class="num">ครั้ง</th><th class="num">Crit %</th><th class="num">Avg/Max</th></tr></thead>
                    <tbody>
                      ${sk.runeChildren
                        .map(
                          (ch) => `<tr>
                          <td class="sk-line">${runeIcon(ch, 1, 18)}<i class="el-dot" style="display:inline-block;background:${elColor(ch.element)};margin-right:4px"></i>${esc(runeName(ch))}</td>
                          <td class="num cyan">${fmtNum(ch.totalDmg)}</td>
                          <td class="num">${ch.shareOfSkill.toFixed(1)}%</td>
                          <td class="num">${ch.hits || ch.nonDmgCount || ch.dotTicks}</td>
                          <td class="num gold">${ch.critRate.toFixed(0)}%</td>
                          <td class="num">${fmtNum(ch.avgHit)} / ${fmtNum(ch.maxHit)}</td>
                        </tr>`
                        )
                        .join('')}
                    </tbody>
                  </table>
                </div>`
              : '';

            const trigRows = sk.runeTriggers.length
              ? `<div>
                  <div class="sub-hd">รูนเสริม / รูนที่ทำงานเมื่อเข้าเงื่อนไข <span class="est-tag">ประมาณ</span></div>
                  <table class="tbl">
                    <thead><tr><th>รูน</th><th class="num">ติด/รวม</th><th class="num">ติด เฉลี่ย</th><th class="num">ไม่ติด เฉลี่ย</th><th class="num">~โบนัสดาเมจ</th></tr></thead>
                    <tbody>
                      ${sk.runeTriggers
                        .map(
                          (rt) => `<tr>
                          <td class="sk-line">${runeIcon(rt, 1, 18)}${esc(runeName(rt))}${rt.alwaysOn ? ' <span class="muted">(ทั้งฮิต)</span>' : ''}</td>
                          <td class="num">${rt.hits} (${rt.triggerRate.toFixed(0)}%)</td>
                          <td class="num">${fmtNum(rt.avgWith)}</td>
                          <td class="num muted">${rt.alwaysOn ? fmtNum(rt.avgWithout) : (rt.avgWithout > 0 ? fmtNum(rt.avgWithout) : '—')}</td>
                          <td class="num amber">${rt.estBonusDmg > 0 ? '~' + fmtNum(rt.estBonusDmg) : '—'}</td>
                        </tr>`
                        )
                        .join('')}
                    </tbody>
                  </table>
                </div>`
              : '';

            detailHtml = `<div class="skill-detail">
              <div>
                <div class="sub-hd">ที่มาของดาเมจในสกิลนี้</div>
                <div class="stacked-bar" style="margin-bottom:5px">${buildStackedSegments(srcObj, sk.totalDmg)}</div>
                <div class="src-pills">${srcPills || '<span class="muted">ยังไม่มีดาเมจ</span>'}</div>
              </div>
              <div class="pots-breakdown" style="margin-top:0">
                <span>ดาเมจตรง: <b class="cyan">${fmtNum(sk.directDmg)}</b></span>
                <span>ดาเมจต่อเนื่อง: <b class="green">${fmtNum(sk.dotDmg)}</b> (${sk.dotTicks} ครั้ง)</span>
                <span>รูนสุ่มผล: <b class="amber">${fmtNum(sk.procChildDmg)}</b></span>
                <span>พลาด/หลบ/ถูกปฏิเสธ: <b>${sk.miss}/${sk.evade}/${sk.refused}</b></span>
              </div>
              ${childRows}
              ${trigRows}
              ${!childRows && !trigRows ? '<div class="muted" style="font-size:10.5px">ยังไม่มีรูนที่ติด/ทำงานในสกิลนี้</div>' : ''}
            </div>`;
          }

          return `<div class="skill-card">
            <div class="skill-head" data-sid="${esc(sk.id)}" role="button" tabindex="0" aria-expanded="${open ? 'true' : 'false'}">
              <div class="skill-row1">
                <div class="skill-name-wrap">
                  <span class="sk-chev">${open ? '▾' : '▸'}</span>
                  ${skillIcon(sk, 38)}
                  <span class="sk-name-block">
                    <span class="sk-name"><span class="el-dot" style="background:${color}"></span>${esc(skillName(sk))}</span>
                    <span class="sk-tags">${skillTags(sk)}${catBadge}</span>
                  </span>
                </div>
                <div class="skill-dmg">${fmtNum(sk.totalDmg)} <span class="muted">(${sk.sharePct.toFixed(1)}%)</span></div>
              </div>
              <div class="skill-bar-track">
                <div class="skill-bar-outer" style="width:${sk.sharePct.toFixed(2)}%">
                  ${buildStackedSegments(srcObj, sk.totalDmg)}
                </div>
              </div>
              <div class="skill-row2">
                <span>${fmtNum(sk.dps)} DPS · ${sk.hits === 0 && sk.dotTicks > 0 ? `${sk.dotTicks} ticks` : `${sk.hits} hits`} · Crit <b class="gold">${sk.critRate.toFixed(0)}%</b> · Avg ${fmtNum(sk.avgHit)} (Max ${fmtNum(sk.maxHit)})</span>
                <div class="rune-badges">${runeBadges}</div>
              </div>
            </div>
            ${detailHtml}
          </div>`;
        })
        .join('')
    : '<div class="muted">ไม่พบสกิลที่ตรงเงื่อนไข</div>';

  $('runesSummaryContainer').innerHTML = s.runes.length
    ? `<table class="tbl">
        <thead><tr><th>รูน</th><th>ติดกับสกิล</th><th class="num">ครั้ง</th><th class="num">DMG</th><th class="num">% รวม</th></tr></thead>
        <tbody>
          ${s.runes
            .map((r) => {
              const dmgText =
                r.exactDmg > 0
                  ? `${fmtNum(r.exactDmg)}<span class="exact-tag">จริง</span>`
                  : r.estBonusDmg > 0
                    ? `~${fmtNum(r.estBonusDmg)}<span class="est-tag">ประมาณ</span>`
                    : '—';
              return `<tr>
                <td><span class="sk-line">${runeIcon(r, 1, 20)}<b>${esc(runeName(r))}</b><span class="muted sk-kind">${esc(runeKindTh(r.kind))}</span></span></td>
                <td class="muted">${esc(r.equippedOn.map((id) => skillName({ id })).join(', ') || 'อัตโนมัติ')}</td>
                <td class="num">${r.triggers}</td>
                <td class="num">${dmgText}</td>
                <td class="num">${r.sharePct.toFixed(1)}%</td>
              </tr>`;
            })
            .join('')}
        </tbody>
      </table>`
    : '<div class="muted">ยังไม่มีข้อมูลรูนในรอบนี้</div>';

  // เก็บ signature หลัง render สำเร็จเท่านั้น ถ้า error จะได้ลองใหม่รอบถัดไป
  state.skillsSig = skillSig;
}

function renderElements() {
  const s = state.summary;
  if (!s) return;
  $('activeElPill').innerHTML = `${elementIcon(s.activeElement, 18)}<span style="margin-left:4px">ธาตุที่ใช้: ${esc(elName(s.activeElement))}</span>`;

  $('elementsContainer').innerHTML = s.elements.length
    ? s.elements
        .map(
          (e) => `<div class="bar-row">
          <div class="bar-row-top">
            <span>${elementIcon(e.id, 17)}<b style="margin-left:5px">${esc(e.name)}</b></span>
            <span class="mono">${fmtNum(e.dmg)} (${e.sharePct.toFixed(1)}%) · ${fmtNum(e.dps)}/วิ · คริ ${e.critRate.toFixed(0)}% · เฉลี่ย ${fmtNum(e.avgHit)}</span>
          </div>
          <div class="bar-track"><div class="bar-fill" style="width:${e.sharePct.toFixed(1)}%;background:${e.color}"></div></div>
        </div>`
        )
        .join('')
    : '<div class="muted">ยังไม่มีข้อมูลธาตุ</div>';

  $('reactionsRow').innerHTML = s.reactions.length
    ? '<span class="muted" style="font-size:10px">ปฏิกิริยา:</span> ' +
      s.reactions
        .map((r) => `<span class="badge good">${esc(r.name)} ×${r.count}${r.dmg > 0 ? ' · ' + fmtNum(r.dmg) : ''}</span>`)
        .join('')
    : '';

  const dotsList = s.dots || [];
  const rxList = s.reactions || [];
  const statusReactBox = $('statusReactContainer');
  if (statusReactBox) {
    const dotSum = s.sources?.dot ?? s.kpis?.dotDmg ?? 0;
    const rxSum = s.sources?.reaction ?? s.kpis?.reactionDmg ?? 0;
    const totDmg = Math.max(1, s.kpis?.totalDmgDealt || 0);
    const dotPct = (s.kpis?.totalDmgDealt || 0) > 0 ? (dotSum / totDmg) * 100 : 0;
    const rxPct = (s.kpis?.totalDmgDealt || 0) > 0 ? (rxSum / totDmg) * 100 : 0;
    $('statusReactBadge').textContent = (dotsList.length || rxList.length)
      ? `DoT ${fmtNum(dotSum)} (${dotPct.toFixed(1)}%) · ปฏิกิริยา ${fmtNum(rxSum)} (${rxPct.toFixed(1)}%)`
      : 'ยังไม่มี DoT / ปฏิกิริยา';

    const rxHtml = rxList.length
      ? `<div>
          <div class="sub-hd">ปฏิกิริยาธาตุ</div>
          <table class="tbl">
            <thead><tr><th>ปฏิกิริยา</th><th class="num">ครั้ง</th><th class="num">DMG</th><th class="num">% รวม</th><th class="num">DPS</th><th class="num">Avg/ครั้ง</th></tr></thead>
            <tbody>
              ${rxList
                .map((r) => {
                  let dmgCell = '—';
                  if (r.dmg > 0) {
                    const tag = r.exactDmg > 0 && r.estDmg > 0
                      ? '<span class="est-tag">จริง+est</span>'
                      : r.exactDmg > 0
                        ? '<span class="exact-tag">จริง</span>'
                        : '<span class="est-tag">~est</span>';
                    dmgCell = `${fmtNum(r.dmg)}${tag}`;
                  } else if (r.mode === 'spread' || r.mode === 'cc') {
                    dmgCell = `<span class="muted">${r.mode === 'spread' ? 'กระจายเผา' : 'CC'}</span>`;
                  }
                  const comboSub = r.combo ? ` <span class="muted" style="font-size:9.5px">(${esc(r.combo)})</span>` : '';
                  return `<tr>
                    <td>${reactionIcon(r.key, 16)}<b style="margin-left:4px">${esc(r.name)}</b>${comboSub}</td>
                    <td class="num">${r.count}</td>
                    <td class="num cyan">${dmgCell}</td>
                    <td class="num">${r.dmg > 0 ? r.sharePct.toFixed(1) + '%' : '—'}</td>
                    <td class="num">${r.dmg > 0 ? fmtNum(r.dps) : '—'}</td>
                    <td class="num">${r.dmg > 0 ? fmtNum(r.avgDmg) : '—'}</td>
                  </tr>`;
                })
                .join('')}
            </tbody>
          </table>
        </div>`
      : '';

    const hasRuneDot = dotsList.some((d) => d.sourceBucket === 'runeProc');
    const dotHtml = dotsList.length
      ? `<div style="${rxList.length ? 'margin-top:8px' : ''}">
          <div class="sub-hd">สถานะ / DoT (เผา · พิษ · เลือดไหล · รูนพิษ)</div>
          <table class="tbl">
            <thead><tr><th>สถานะ</th><th class="num">ครั้ง</th><th class="num">DMG</th><th class="num">% รวม</th><th class="num">DPS</th><th class="num">Avg / Max</th></tr></thead>
            <tbody>
              ${dotsList
                .map((d) => {
                  const tag = d.sourceBucket === 'runeProc'
                    ? '<span class="cat-tag" style="color:#f59e0b;background:rgba(245,158,11,0.12);border:1px solid rgba(245,158,11,0.35);margin-left:3px">รูนสุ่มผล</span>'
                    : d.inferred
                      ? '<span class="est-tag">~est</span>'
                      : '<span class="exact-tag">จริง</span>';
                  return `<tr>
                    <td>${elementIcon(d.element, 16)}<b style="margin-left:4px">${esc(d.name)}</b>${tag}</td>
                    <td class="num">${d.ticks}</td>
                    <td class="num green">${fmtNum(d.dmg)}</td>
                    <td class="num">${d.sharePct.toFixed(1)}%</td>
                    <td class="num">${fmtNum(d.dps)}</td>
                    <td class="num">${fmtNum(d.avgTick)} / ${fmtNum(d.maxTick)}</td>
                  </tr>`;
                })
                .join('')}
            </tbody>
          </table>
          ${hasRuneDot ? '<div class="muted" style="font-size:10px;margin-top:4px">* รูนพิษสะสมนับรวมอยู่ในส่วน <b>รูนสุ่มผล</b> ของแถบที่มาดาเมจแล้ว (ไม่นับซ้ำ)</div>' : ''}
        </div>`
      : '';

    statusReactBox.innerHTML = (rxHtml || dotHtml)
      ? (rxHtml + dotHtml)
      : '<div class="muted">ยังไม่มี DoT หรือปฏิกิริยาธาตุในรอบนี้</div>';
  }

  $('armoursContainer').innerHTML = s.armours.length
    ? `<table class="tbl">
        <thead><tr><th>เกราะมอน</th><th>แพ้ทาง</th><th class="num">ครั้ง</th><th class="num">ดาเมจ (%)</th><th class="num">เฉลี่ย/ครั้ง</th></tr></thead>
        <tbody>
          ${s.armours
            .map(
              (a) => {
                const img = ['heavy','hide','flesh','spirit'].includes(a.id)
                  ? `<img src="assets/armours/${esc(a.id)}.webp" alt="" width="20" height="20" style="vertical-align:middle;margin-right:6px;border-radius:3px" onerror="this.onerror=null;this.style.display='none'">`
                  : '';
                return `<tr>
              <td>${img}<b>${esc(a.name)}</b></td>
              <td class="muted">${esc(a.weak)}</td>
              <td class="num">${a.hits}</td>
              <td class="num cyan">${fmtNum(a.dmg)} (${a.sharePct.toFixed(0)}%)</td>
              <td class="num">${fmtNum(a.avgHit)}</td>
            </tr>`;
              }
            )
            .join('')}
        </tbody>
      </table>`
    : '<div class="muted">ยังไม่มีข้อมูลเกราะมอน</div>';

  const bs = $('bossSection');
  bs.classList.toggle('hidden', s.bossEncounters.length === 0);
  $('bossContainer').innerHTML = s.bossEncounters
    .map(
      (b) => {
        const art = monsterArtOf(b.type || b.name);
        const hue = art.hue ? `filter:hue-rotate(${art.hue}deg);` : '';
        const img = MONSTER_IMAGE_IDS.has(art.id)
          ? `<img src="assets/m/${esc(art.id)}.webp" alt="" width="28" height="28" style="vertical-align:middle;border-radius:4px;margin-right:6px;${hue}" onerror="this.onerror=null;this.style.display='none'">`
          : `<span style="display:inline-block;width:28px;height:28px;line-height:28px;text-align:center;border-radius:4px;margin-right:6px;background:rgba(255,255,255,.06);color:var(--muted,#888);font-weight:700">?</span>`;
        return `<div class="mini-box" style="margin-bottom:5px">
        <div class="bar-row-top">
          <b>${img}${esc(b.name)}</b>
          <span class="badge ${b.killed ? 'good' : 'warn'}">${b.killed ? 'ปราบแล้ว' : b.ended ? 'จบแล้ว' : 'กำลังสู้'} · ${b.durSec.toFixed(1)} วิ</span>
        </div>
        <div class="muted" style="font-size:10.5px;margin-top:2px">
          DPS <b class="cyan">${fmtNum(b.dps)}</b> · DMG ${fmtNum(b.dmgDealt)} · โดน <b class="red">${fmtNum(b.dmgTaken)}</b>
          ${b.topSkills.length ? ' · สกิลหลัก: ' + b.topSkills.map((t) => `${esc(skillName(t))} (${fmtNum(t.dmg)})`).join(', ') : ''}
        </div>
      </div>`;
      }
    )
    .join('');

  $('monstersContainer').innerHTML = monstersTableHtml(s);
}

function monstersTableHtml(s) {
  if (!s || !s.monsters || !s.monsters.length) return '<div class="muted">ยังไม่มีข้อมูลมอนสเตอร์</div>';
  return `<table class="tbl">
        <thead><tr><th>มอนสเตอร์</th><th class="num">ฆ่า</th><th class="num">เวลาฆ่า</th><th class="num">ดาเมจที่ทำ</th><th class="num">ดาเมจที่โดน</th></tr></thead>
        <tbody>
          ${s.monsters
            .slice(0, 25)
            .map(
              (m) => {
                const art = monsterArtOf(m.type || m.name);
                const hue = art.hue ? `filter:hue-rotate(${art.hue}deg);` : '';
                const img = MONSTER_IMAGE_IDS.has(art.id)
                  ? `<img src="assets/m/${esc(art.id)}.webp" alt="" width="28" height="28" style="vertical-align:middle;border-radius:4px;margin-right:6px;${hue}" onerror="this.onerror=null;this.style.display='none'">`
                  : `<span style="display:inline-block;width:28px;height:28px;line-height:28px;text-align:center;border-radius:4px;margin-right:6px;background:rgba(255,255,255,.06);color:var(--muted,#888);font-weight:700">?</span>`;
                const killersText = (m.killers || []).length
                  ? `<div class="muted" style="font-size:0.75em;margin-top:2px">ผู้ฆ่า: ${(m.killers).map((k) => `${esc(k.name)} (${k.count}${k.dmg ? ' · ' + fmtNum(k.dmg) + ' dmg' : ''})`).join(', ')}</div>`
                  : '';
                return `<tr>
              <td style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:220px">${img}${esc(m.name)} <span class="muted">Lv${m.lv || '?'}</span>${killersText}</td>
              <td class="num">${m.kills}</td>
              <td class="num">${m.avgTtkSec != null ? m.avgTtkSec.toFixed(1) + 's' : '—'}</td>
              <td class="num cyan">${fmtNum(m.dmgDealt)}</td>
              <td class="num ${m.dmgTaken > 0 ? 'red' : 'muted'}">${fmtNum(m.dmgTaken)}</td>
            </tr>`;
              }
            )
            .join('')}
        </tbody>
      </table>`;
}

function partyMonstersTableHtml(s) {
  if (!s || !s.monsters || !s.monsters.length) return '<div class="muted">ยังไม่มีข้อมูลมอนสเตอร์</div>';
  return `<table class="tbl">
        <thead><tr><th>มอนสเตอร์</th><th class="num">ฆ่า</th><th class="num">ดาเมจที่ทำ</th><th class="num">ดาเมจที่โดน</th><th>ผู้ฆ่า</th></tr></thead>
        <tbody>
          ${s.monsters
            .slice()
            .sort((a, b) => (b.kills || 0) - (a.kills || 0))
            .map(
              (m) => {
                const art = monsterArtOf(m.type || m.name);
                const hue = art.hue ? `filter:hue-rotate(${art.hue}deg);` : '';
                const img = MONSTER_IMAGE_IDS.has(art.id)
                  ? `<img src="assets/m/${esc(art.id)}.webp" alt="" width="24" height="24" style="vertical-align:middle;border-radius:4px;margin-right:6px;${hue}" onerror="this.onerror=null;this.style.display='none'">`
                  : `<span style="display:inline-block;width:24px;height:24px;line-height:24px;text-align:center;border-radius:4px;margin-right:6px;background:rgba(255,255,255,.06);color:var(--muted,#888);font-weight:700">?</span>`;
                const killerColors = ['#ffd700', '#c0c0c0', '#cd7f32'];
                const killersHtml = (m.killers || []).length
                  ? (m.killers).slice().sort((a, b) => (b.count || 0) - (a.count || 0)).map((k, i) => `<span class="kill-chip"><b style="color:${killerColors[i] || 'inherit'}">${esc(k.name)}</b> ×${k.count}</span>`).join(' ')
                  : '<span class="muted">—</span>';
                return `<tr>
              <td style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:200px">${img}${esc(m.name)} <span class="muted">Lv${m.lv || '?'}</span></td>
              <td class="num">${m.kills}</td>
              <td class="num cyan">${fmtNum(m.dmgDealt)}</td>
              <td class="num ${m.dmgTaken > 0 ? 'red' : 'muted'}">${fmtNum(m.dmgTaken)}</td>
              <td>${killersHtml}</td>
            </tr>`;
              }
            )
            .join('')}
        </tbody>
      </table>`;
}

function renderEcon() {
  const s = state.summary;
  if (!s) return;
  const k = s.kpis;
  const h = s.hero;
  const ec = s.econ;

  $('survivalBadge').textContent = `ตาย: ${k.deaths} · หลบ: ${k.dodgeRate.toFixed(1)}%`;
  $('survivalGrid').innerHTML = [
    { k: 'ดาเมจที่โดน (รวม / 60 วิ)', v: `${fmtNum(k.dtpsTotal)} / ${fmtNum(k.dtps60)}`, c: 'red' },
    { k: 'โดนรวมทั้งรอบ', v: fmtNum(k.totalDmgTaken), c: 'red' },
    { k: 'ฮีลที่ได้รับ (60 วิ)', v: `${fmtNum(k.hps60)}/วิ`, c: 'green' },
    { k: 'หลบ / โชคช่วย', v: `${k.dodgeRate.toFixed(1)}% (${k.luckyDodges})`, c: 'cyan' },
    { k: 'ความทนทานต่ำสุด', v: `${h.minDur}%`, c: h.minDur < 25 ? 'red' : '' },
    { k: 'น้ำหนักที่แบก', v: `${h.loadPct}%`, c: h.loadPct >= 80 ? 'amber' : '' },
  ]
    .map((x) => `<div class="mini-box"><div class="k">${esc(x.k)}</div><div class="v ${x.c}">${esc(x.v)}</div></div>`)
    .join('');

  $('crowdBadge').textContent = `ผู้เล่น: ${s.map.players} · มอน: ${s.map.mobs}`;
  $('econGrid').innerHTML = [
    { k: 'กำไรสุทธิ / ชม.', v: `${ec.netProfitPerHr >= 0 ? '+' : ''}${fmtNum(ec.netProfitPerHr)} เหรียญ`, c: ec.netProfitPerHr >= 0 ? 'green' : 'red' },
    { k: 'ค่ายา / ชม.', v: `${fmtNum(ec.potCostPerHr)} เหรียญ`, c: 'amber' },
    { k: 'เหรียญที่ได้ / วัตถุดิบที่ได้', v: `${fmtNum(ec.coinsDelta)} / ${fmtNum(ec.matValDelta)} เหรียญ`, c: '' },
    { k: 'ดาเมจ/ยา · ดาเมจต่อ 1 เหรียญ', v: `${fmtNum(ec.dpsPerPot)} · ${fmtNum(ec.dmgPerCoin)}`, c: 'cyan' },
    { k: 'ยา HP จะหมดใน', v: ec.hpPotEtaMin != null ? `${ec.hpPotEtaMin.toFixed(0)} นาที` : 'ไม่จำกัด', c: '' },
    { k: 'ยา SP จะหมดใน', v: ec.spPotEtaMin != null ? `${ec.spPotEtaMin.toFixed(0)} นาที` : 'ไม่จำกัด', c: '' },
  ]
    .map((x) => `<div class="mini-box"><div class="k">${esc(x.k)}</div><div class="v ${x.c}">${esc(x.v)}</div></div>`)
    .join('');

  const pu = ec.potsUsed;
  $('potsBreakdown').innerHTML = `
    <span>ใช้ยา HP: <b>${ec.hpPotsUsedTotal}</b> (เล็ก:${pu.red} กลาง:${pu.red_m} ใหญ่:${pu.red_l}) [${ec.hpPotRateMin.toFixed(1)}/นาที]</span>
    <span>ใช้ยา SP: <b>${ec.spPotsUsedTotal}</b> (เล็ก:${pu.blue} กลาง:${pu.blue_m} ใหญ่:${pu.blue_l}) [${ec.spPotRateMin.toFixed(1)}/นาที]</span>
  `;

  $('dryStreakBadge').textContent = `ตั้งแต่ดรอปล่าสุด: ${k.killsSinceCard} ตัว (การ์ด) · ${k.killsSinceRune} ตัว (รูน)`;
  $('dropsContainer').innerHTML = s.drops.length
    ? s.drops
        .slice(0, 15)
        .map(
          (d) => `<div class="log-item cat-drop">
          <span class="log-time">${fmtTime(d.at)}</span>
          <span class="log-txt">[${esc(d.cat)}] ${esc(d.name)}${d.count > 1 ? ' ×' + d.count : ''}</span>
          <span class="mono muted">${d.unitPrice > 0 ? fmtNum(d.unitPrice * d.count) + 'c' : ''}</span>
        </div>`
        )
        .join('')
    : '<div class="muted">ยังไม่มีดรอปหายากในรอบนี้ (นับเฉพาะการ์ด รูน ของมีค่า และเกียร์ G3+)</div>';

  $('buffsContainer').innerHTML = s.buffs.length
    ? s.buffs
        .map(
          (b) => `<div class="bar-row">
          <div class="bar-row-top">
            <span>${esc(b.name)}</span>
            <span class="mono">${b.uptimePct.toFixed(1)}%</span>
          </div>
          <div class="bar-track"><div class="bar-fill" style="width:${b.uptimePct.toFixed(1)}%;background:#4ade80"></div></div>
        </div>`
        )
        .join('')
    : '<div class="muted">ยังไม่มีข้อมูลบัฟระหว่างต่อสู้</div>';

  const ex = s.execution;
  const errSummary = ex.errors.slice(0, 4).map((e) => `${e.msg}: ${e.count}`).join(' · ');
  $('execContainer').innerHTML = `
    <span>RTT เฉลี่ย/สูงสุด: <b>${s.rtt.avg ?? '—'}/${s.rtt.max ?? '—'} ms</b></span>
    <span>ร่ายไม่สำเร็จ: <b>${ex.castPush}</b> · ยกเลิก: <b>${ex.castCancel}</b></span>
    ${errSummary ? `<span>ถูกปฏิเสธ: <b>${esc(errSummary)}</b></span>` : ''}
  `;
}

function renderParty() {
  const s = state.summary;
  if (!s) return;
  const party = s.party || {};
  const inParty = !!(s.hero && s.hero.inParty) || (party.memberCount || 0) > 1;
  const mapName = s.map?.name || s.mapName || '';
  const ch = s.channelId || s.channel || '';
  const mapTxt = mapName ? ` · ${esc(mapName)}${ch ? ' CH' + esc(String(ch)) : ''}` : '';
  $('partyBadge').textContent = inParty && party.memberCount
    ? `ปาร์ตี้: ${party.memberCount} คน · หัวหน้า ${esc(party.leaderName || party.leader || '-')}${mapTxt}`
    : 'เล่นคนเดียว / ทั้งแมพ';
  const rawMembers = (inParty && Array.isArray(party.members) && party.members.length) ? party.members : s.actors;
  const partyMembers = (rawMembers || []).filter((a) => a && (a.lv || a.job)).sort((a, b) => (b.dmg || 0) - (a.dmg || 0));
  const totDmg = partyMembers.reduce((s, m) => s + (m.dmg || 0), 0);
  const totTaken = partyMembers.reduce((s, m) => s + (m.taken || 0), 0);
  const totHeal = partyMembers.reduce((s, m) => s + (m.heal || 0), 0);
     const totDeaths = partyMembers.reduce((s, m) => s + (m.deaths || 0), 0);
   $('partySummaryBox').innerHTML = `
    <div class="mini-box mini-compact"><div class="k">สมาชิก</div><div class="v">${partyMembers.length}</div></div>
    <div class="mini-box mini-compact"><div class="k">ดาเมจรวม</div><div class="v" style="color:var(--cyan,#5fd4ff)">${fmtNum(totDmg)}</div></div>
    <div class="mini-box mini-compact"><div class="k">โดนรวม</div><div class="v" style="color:var(--red,#ff6b6b)">${fmtNum(totTaken)}</div></div>
    <div class="mini-box mini-compact"><div class="k">ฮีลรวม</div><div class="v" style="color:var(--green,#5fe0a0)">${fmtNum(totHeal)}</div></div>
  `;
  $('partyContainer').innerHTML = partyMembers.length
    ? `<table class="tbl">
        <thead><tr><th>ตัวละคร</th><th class="num">DMG</th><th class="num">DPS</th><th class="num">%</th><th class="num">โดน</th><th class="num">ฮีล</th><th class="num">ตาย/ฟื้น</th><th class="num">Crit %</th></tr></thead>
        <tbody>
          ${partyMembers
            .slice(0, 12)
            .map(
              (a) => `<tr>
              <td>${a.isMe ? '⭐ ' : (a.inParty ? '👥 ' : '')}<b>${esc(a.name)}</b> <span class="muted">${a.lv ? 'Lv' + a.lv : ''}${a.jobLv ? ' · Job ' + a.jobLv : ''}${a.job ? ' · ' + esc(JOBS[a.job] || a.job) : ''}</span>${(() => { const entries = Object.entries(a.topSkills || {}).sort((x, y) => y[1] - x[1]).slice(0, 3); if (!entries.length) return ''; return `<div class="muted" style="font-size:10px;display:flex;flex-direction:column;gap:2px;margin-top:2px">${entries.map(([id, dmg], i) => `<div style="display:flex;align-items:center;gap:4px">${i + 1}. ${skillIcon({ id }, 12)} ${esc(skillName({ id }))} <span style="margin-left:auto">${fmtNum(dmg)}</span></div>`).join('')}</div>`; })()}${(() => { const entries = Object.entries(a.topSkills || {}).sort((x, y) => y[1] - x[1]); const total = a.dmg || 1; const palette = ['#5fd4ff','#ff6b4a','#a855f7','#5fe0a0','#ffd166','#f472b6','#38bdf8','#fb923c']; const sumTop = entries.reduce((s, [, d]) => s + (d || 0), 0);
const remainder = Math.max(0, total - sumTop);
const segs = entries.map(([id, dmg], i) => `<div title="${esc(skillName({ id }))} ${fmtNum(dmg)}" style="width:${Math.max(0, (dmg / total) * 100).toFixed(1)}%;background:${palette[i % palette.length]};height:4px"></div>`).join('') + (remainder > 0 ? `<div title="อื่นๆ ${fmtNum(remainder)}" style="width:${Math.max(0, (remainder / total) * 100).toFixed(1)}%;background:rgba(255,255,255,.25);height:4px"></div>` : ''); return `<div style="height:4px;margin-top:3px;border-radius:2px;overflow:hidden;background:rgba(255,255,255,.08)"><div style="display:flex;width:${Math.max(0, Math.min(100, a.sharePct || 0)).toFixed(1)}%;height:100%">${segs}</div></div>`; })()}</td>
              <td class="num cyan">${fmtNum(a.dmg)}</td>
              <td class="num">${fmtNum(a.dps || 0)}</td>
              <td class="num">${(a.sharePct || 0).toFixed(1)}%</td>
              <td class="num red">${fmtNum(a.taken || 0)}</td>
              <td class="num green">${fmtNum(a.heal || 0)}</td>
              <td class="num">${a.deaths || 0}/${a.revives || 0}</td>
              <td class="num gold">${(a.critRate || 0).toFixed(0)}%</td>
            </tr>`
            )
            .join('')}
        </tbody>
      </table>`
    : '<div class="muted">ยังไม่มีข้อมูลผู้เล่นในแมพ</div>';

}

function resolveCompareRun(id) {
  if (id === 'LIVE') {
    const s = state.summary;
    if (!s || !s.hero) return null;
    return {
      label: `LIVE (${s.hero.name})`,
      hero: { name: s.hero.name, lv: s.hero.lv, job: s.hero.jobName, weapon: s.hero.weaponName, pas: s.hero.pas },
      kpis: s.kpis,
      econ: s.econ,
      skills: s.skills,
      runes: s.runes,
    };
  }
  return state.savedRuns.find((r) => r.id === id) || null;
}

function renderCompare() {
  const runA = resolveCompareRun(state.runAId);
  const runB = resolveCompareRun(state.runBId);
  const box = $('compareContainer');
  if (!runA || !runB || !runA.kpis || !runB.kpis || !runA.econ || !runB.econ) {
    box.innerHTML = '<div class="muted">กดปุ่ม <b>💾 บันทึกรอบ</b> ด้านบนอย่างน้อย 1 ครั้งเพื่อเทียบรอบ A กับรอบ B (เช่น ก่อน-หลังเปลี่ยนรูน/อาวุธ)</div>';
    return;
  }

  const num = (value) => {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  };
  const aK = runA.kpis;
  const bK = runB.kpis;
  const aE = runA.econ;
  const bE = runB.econ;

  const rows = [
    { label: 'DPS เฉลี่ยทั้งรอบ', a: num(aK.dpsTotal), b: num(bK.dpsTotal), fmt: fmtNum, better: 'high' },
    { label: 'Crit %', a: num(aK.critRate), b: num(bK.critRate), fmt: (x) => Number(x).toFixed(1) + '%', better: 'high' },
    { label: 'EXP ฐาน / นาที', a: num(aK.xpPerMin), b: num(bK.xpPerMin), fmt: fmtNum, better: 'high' },
    { label: 'EXP อาชีพ / นาที', a: num(aK.jobXpPerMin), b: num(bK.jobXpPerMin), fmt: fmtNum, better: 'high' },
    { label: 'ดาเมจที่โดน / วิ', a: num(aK.dtpsTotal), b: num(bK.dtpsTotal), fmt: (x) => Number(x).toFixed(1), better: 'low' },
    { label: 'ค่ายา / ชม.', a: num(aE.potCostPerHr), b: num(bE.potCostPerHr), fmt: fmtNum, better: 'low' },
    { label: 'กำไรสุทธิ / ชม.', a: num(aE.netProfitPerHr), b: num(bE.netProfitPerHr), fmt: fmtNum, better: 'high' },
  ];

  const kpiHtml = `<table class="tbl">
    <thead><tr><th>ตัวชี้วัด</th><th class="num">รอบ A</th><th class="num">รอบ B</th><th class="num">Δ (B เทียบ A)</th></tr></thead>
    <tbody>
      ${rows
        .map((r) => {
          const diff = r.b - r.a;
          const pct = r.a !== 0 ? (diff / Math.abs(r.a)) * 100 : (r.b !== 0 ? 100 : 0);
          const isGood = r.better === 'high' ? diff >= 0 : diff <= 0;
          const cls = Math.abs(diff) < 0.01 ? 'muted' : isGood ? 'delta-pos' : 'delta-neg';
          const sign = diff > 0 ? '+' : '';
          return `<tr>
            <td>${esc(r.label)}</td>
            <td class="num">${esc(r.fmt(r.a))}</td>
            <td class="num">${esc(r.fmt(r.b))}</td>
            <td class="num ${cls}">${sign}${esc(r.fmt(diff))} (${sign}${pct.toFixed(0)}%)</td>
          </tr>`;
        })
        .join('')}
    </tbody>
  </table>`;

  const weaponOf = (run) => run.hero?.weapon || run.hero?.weaponName || '-';
  const pasOf = (run) => Array.isArray(run.hero?.pas) ? run.hero.pas.map((x) => x.name).join(', ') : '';
  const metaDiff = `<div class="pots-breakdown" style="margin-top:6px">
    <span><b>A:</b> ${esc(weaponOf(runA))} · ${esc(pasOf(runA) || 'ไม่มีการ์ด')}</span>
    <span><b>B:</b> ${esc(weaponOf(runB))} · ${esc(pasOf(runB) || 'ไม่มีการ์ด')}</span>
  </div>`;

  // Per-Skill & Per-Rune DPS/DMG diff for top overlapping or changed skills
  const skA = new Map((runA.skills || []).map((x) => [x.id, x]));
  const skB = new Map((runB.skills || []).map((x) => [x.id, x]));
  const allSkIds = [...new Set([...skA.keys(), ...skB.keys()])];
  const skRows = allSkIds
    .map((id) => {
      const a = skA.get(id), b = skB.get(id);
      const da = a?.dps || 0, db = b?.dps || 0;
      return { name: skillName(b || a || { id }), da, db, diff: db - da, runesB: (b?.equippedRunes || []).map((r) => runeName(r)).join(', ') };
    })
    .sort((x, y) => Math.max(y.da, y.db) - Math.max(x.da, x.db))
    .slice(0, 6);

  const skHtml = skRows.length
    ? `<div style="margin-top:8px"><div class="sub-hd">DPS แยกตามสกิล (Δ)</div>
      <table class="tbl">
        <thead><tr><th>สกิล</th><th class="num">A DPS</th><th class="num">B DPS</th><th class="num">Δ</th></tr></thead>
        <tbody>${skRows.map((x) => {
          const sign = x.diff > 0 ? '+' : '';
          const cls = Math.abs(x.diff) < 1 ? 'muted' : x.diff >= 0 ? 'delta-pos' : 'delta-neg';
          return `<tr><td>${esc(x.name)}</td><td class="num">${fmtNum(x.da)}</td><td class="num">${fmtNum(x.db)}</td><td class="num ${cls}">${sign}${fmtNum(x.diff)}</td></tr>`;
        }).join('')}</tbody>
      </table></div>`
    : '';

  box.innerHTML = kpiHtml + metaDiff + skHtml;
}

function renderLog() {
  const s = state.summary;
  if (!s) return;
  let logs = s.combatLog || [];
  if (state.logFilter !== 'all') {
    logs = logs.filter((l) => l.cat === state.logFilter);
  }

  function skillLabel(text) {
    const i = String(text || '').indexOf(' → ');
    return i >= 0 ? text.slice(0, i).trim() : String(text || '').trim();
  }
  function renderBlocks(list) {
    let html = '';
    let block = null;
    let plainGroup = null;
    function flushPlain() {
      if (!plainGroup) return;
      const g = plainGroup;
      const icon = g.entry.skillKey ? skillIcon({ id: g.entry.skillKey }, 14) : (g.entry.itemKey && MAT_ATLAS.index?.[g.entry.itemKey] ? atlasIcon(MAT_ATLAS, g.entry.itemKey, 14) : '');
      const dmgPart = (g.dmg || 0) > 0 ? ` → ${fmtNum(g.dmg)}` : '';
      const fullLabel = skillLabel(g.entry.text);
      const dotIdx = fullLabel.indexOf(' · ');
      const namePart = dotIdx >= 0 ? fullLabel.slice(0, dotIdx) : '';
      const skillPart = dotIdx >= 0 ? fullLabel.slice(dotIdx + 3) : fullLabel;
      const resolvedSkill = g.entry.skillKey ? skillName({ id: g.entry.skillKey }) : null;
      const skillPartResolved = (resolvedSkill && resolvedSkill !== g.entry.skillKey && /^[A-Za-z0-9_ ]+$/.test(String(skillPart).trim())) ? resolvedSkill : skillPart;
      html += `<div class="log-item cat-${esc(g.entry.cat)}" style="display:flex;align-items:center;justify-content:flex-start;gap:6px">
        <span class="log-time">${fmtTime(g.entry.at)}</span>
        ${namePart ? `<span class="log-txt" style="flex:none">${esc(namePart)} · </span>` : ''}
        ${icon}
        <span class="log-txt" style="flex:none">${esc(skillPartResolved)}${g.count > 1 ? ` x${g.count}` : ''}${dmgPart}</span>
        <span class="muted">${esc(g.entry.detail)}</span>
      </div>`;
      plainGroup = null;
    }
    function flushBlock() {
      if (!block) return;
      const skillGroups = [];
      for (const e of block.entries) {
        const skey = `${e.cat}|${e.skillKey || ''}|${e.itemKey || ''}|${skillLabel(e.text)}`;
        const last = skillGroups[skillGroups.length - 1];
        if (last && last.key === skey) {
          last.count++;
          last.dmg += e.dmg || 0;
        } else {
          skillGroups.push({ key: skey, entry: e, count: 1, dmg: e.dmg || 0 });
        }
      }
      const img = block.mobType && MONSTER_IMAGE_IDS.has(block.mobType)
        ? `<img src="assets/m/${esc(block.mobType)}.webp" width="22" height="22" style="border-radius:4px;vertical-align:middle" onerror="this.onerror=null;this.outerHTML='<span class=muted style=display:inline-block;width:22px;text-align:center>?</span>'">`
        : `<span class="muted" style="display:inline-block;width:22px;text-align:center">?</span>`;
      html += `<div class="log-item" style="display:flex;align-items:center;justify-content:flex-start;gap:4px;font-weight:600;margin-top:8px">
        <span class="log-time">${fmtTime(block.at)}</span><span>${esc(block.name)}</span>${img}
      </div>`;
      for (const g of skillGroups) {
        const icon = g.entry.skillKey ? skillIcon({ id: g.entry.skillKey }, 14) : (g.entry.itemKey && MAT_ATLAS.index?.[g.entry.itemKey] ? atlasIcon(MAT_ATLAS, g.entry.itemKey, 14) : '');
        const label = skillLabel(g.entry.text);
        const dmgPart = (g.dmg || 0) > 0 ? ` → ${fmtNum(g.dmg)}` : '';
        const dotIdx2 = label.indexOf(' · ');
        const skillPart2 = dotIdx2 >= 0 ? label.slice(dotIdx2 + 3) : label;
        const resolvedSkill2 = g.entry.skillKey ? skillName({ id: g.entry.skillKey }) : null;
        const skillPartResolved2 = (resolvedSkill2 && resolvedSkill2 !== g.entry.skillKey && /^[A-Za-z0-9_ ]+$/.test(String(skillPart2).trim())) ? resolvedSkill2 : skillPart2;
        const labelResolved = dotIdx2 >= 0 ? label.slice(0, dotIdx2 + 3) + skillPartResolved2 : skillPartResolved2;
        html += `<div class="log-item cat-${esc(g.entry.cat)}" style="display:flex;align-items:center;justify-content:flex-start;gap:6px;padding-left:28px">
          ${icon}
          <span class="log-txt" style="flex:none">${esc(labelResolved)}${g.count > 1 ? ` x${g.count}` : ''}${dmgPart}</span>
        </div>`;
      }
      block = null;
    }
    for (const l of list) {
      const key = l.mobType || '';
      if (key) {
        if (block && block.key === key) {
          block.entries.push(l);
        } else {
          flushBlock();
          block = { key, name: l.detail || key, at: l.at, mobType: l.mobType, entries: [l] };
        }
      } else {
        flushBlock();
        if (plainGroup && plainGroup.cat === l.cat && plainGroup.text === l.text) {
          plainGroup.count++;
          plainGroup.dmg += l.dmg || 0;
        } else {
          flushPlain();
          plainGroup = { cat: l.cat, text: l.text, entry: l, count: 1, dmg: l.dmg || 0, at: l.at };
        }
      }
    }
    flushBlock();
    flushPlain();
    return html;
  }

  const html = logs.length ? renderBlocks(logs) : '<div class="muted">ไม่มีบันทึกในหมวดนี้</div>';
  $('logContainer').innerHTML = html;
  const allLogs = (s.combatLog || []).slice(0, 8);
  const partyHtml = allLogs.length ? renderBlocks(allLogs) : '<div class="muted">ยังไม่มีบันทึกการต่อสู้</div>';
  const partyLog = $('partyLogContainer');
  if (partyLog) partyLog.innerHTML = partyHtml;
  const partyMonsters = $('partyMonstersContainer');
  if (partyMonsters) partyMonsters.innerHTML = partyMonstersTableHtml(s);
  const partyBadge = $('partyLogBadge');
  if (partyBadge) partyBadge.textContent = allLogs.length ? `${allLogs.length} รายการ` : '—';
}

// ---- Farm Spot Tracker (auto) ----
const FARM_STORAGE_KEY = 'nightcamp-farm-auto-laps';
state.farm = state.farm || { running: false, lapNumber: 0, current: null, laps: [], prev: null, lapsLoaded: false };

function farmLoad() {
  if (state.farm.lapsLoaded) return;
  state.farm.lapsLoaded = true;
  try {
    const raw = localStorage.getItem(FARM_STORAGE_KEY);
    const arr = raw ? (JSON.parse(raw) || []) : [];
    state.farm.laps = Array.isArray(arr) ? arr : [];
  } catch (e) { state.farm.laps = []; }
}
function farmSave() {
  try { localStorage.setItem(FARM_STORAGE_KEY, JSON.stringify(state.farm.laps)); } catch (e) {}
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
    cleared: Math.abs((Number(l.afterWeight)||0) - (Number(l.startWeight)||0)) < 2,
  };
}

function farmTick(s) {
  if (!s) return;
  farmLoad();
  const loadPct = Number(s.hero?.loadPct ?? s.loadPct) || 0;
  const coinsDelta = Number(s.econ?.coinsDelta) || 0;
  const map = (s.map && typeof s.map === 'object') ? (s.map.name || '\u2014') : (s.map || s.mapName || '\u2014');

  const f = state.farm;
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
      const nextNum = f.laps.length ? (f.laps[f.laps.length-1].lapNumber + 1) : 1;
      f.lapNumber = nextNum;
      f.current = farmMakeRound(nextNum, map, loadPct, coinsDelta);
      f.prev = { loadPct, coinsDelta, map };
      farmSave();
      renderFarm();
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

  // damage tracking
  const dmg = Number(s.kpis?.totalDmgDealt || s.totalDmgDealt || 0);
  const combatMs = Number(s.activeCombatMs || 0);
  const prevDmg2 = f.prevDmg || 0;
  const prevCombat2 = f.prevCombat || 0;
  const damaged = dmg > prevDmg2 || combatMs > prevCombat2;
  f.prevDmg = dmg;
  f.prevCombat = combatMs;

  // If a finished round is active and new damage begins -> start a new round
  if (damaged && (dmg > 0 || combatMs > 0) && cur.lapRecorded) {
    const baseNum = f.laps.length ? (f.laps[f.laps.length-1].lapNumber + 1) : (cur.lapNumber + 1);
    const newNum = Math.max(baseNum, cur.lapNumber + 1);
    f.lapNumber = newNum;
    f.current = farmMakeRound(newNum, map, loadPct, coinsDelta);
    f.prev = { loadPct, coinsDelta, map };
    farmSave();
    renderFarm();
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
      id: cur.lapId || (Date.now() + '-' + Math.random().toString(36).slice(2,7)),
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
      const idx = f.laps.findIndex(l => l.id === cur.lapId);
      if (idx >= 0) f.laps[idx] = lap;
    }
    farmSave();
  }

  // pending sell handling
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

  if (!pendingRecorded && !f.pendingSell && loadPct < (prev?.loadPct||0) && sellingSignal) {
    if (coinsIncreased || bigGoldGain) {
      recordSell(prev.loadPct);
      soldThisTick = true;
    } else if ((prev.loadPct - loadPct) >= 5 || (isCamp && anyDrop)) {
      f.pendingSell = { prevLoadPct: prev.loadPct, startCoinsDelta: cur.startCoinsDelta, since: Date.now() };
    }
  }

  // accumulate gold across later sell visits (camp) into the same lap
  if (cur.selling && coinsIncreased && !pendingRecorded && !f.pendingSell && !soldThisTick) {
    recordSell(cur.sellWeight);
  }

  f.prev = { loadPct, coinsDelta, map };
}


function farmStart() {
  const s = state.summary;
  if (!s) { alert('\u0e22\u0e31\u0e07\u0e44\u0e21\u0e48\u0e21\u0e35\u0e02\u0e49\u0e2d\u0e21\u0e39\u0e25\u0e40\u0e01\u0e21 \u2014 \u0e40\u0e1b\u0e34\u0e14\u0e40\u0e01\u0e47\u0e1a\u0e02\u0e49\u0e2d\u0e21\u0e39\u0e25\u0e41\u0e17\u0e47\u0e1a\u0e40\u0e01\u0e21\u0e01\u0e48\u0e2d\u0e19 (\u0e01\u0e14 \u25b6 \u0e40\u0e1b\u0e34\u0e14)'); return; }
  farmLoad();
  const f = state.farm;
  f.running = true;
  f.lapNumber = 1;
  f.laps = [];
  try { localStorage.removeItem(FARM_STORAGE_KEY); } catch(e){}
  const loadPct = Number(s.hero?.loadPct ?? s.loadPct) || 0;
  const coinsDelta = Number(s.econ?.coinsDelta) || 0;
  const map = (s.map && typeof s.map === 'object') ? (s.map.name || '\u2014') : (s.map || s.mapName || '\u2014');
  f.current = farmMakeRound(1, map, loadPct, coinsDelta);
  f.prev = { loadPct, coinsDelta, map };
  farmSave();
  renderFarm();
}

function farmStop() {
  const f = state.farm;
  if (!f.running) return;
  // finalize current round if it has data but no lap recorded yet
  const cur = f.current;
  if (cur && !cur.lapRecorded && f.prev) {
    const afterWeight = f.prev.loadPct;
    const coinsDelta = f.prev.coinsDelta;
    const goldGained = Math.max(0, coinsDelta - cur.startCoinsDelta);
    const sw = cur.sellWeight != null ? cur.sellWeight : cur.startWeight;
    const farmed = sw - cur.startWeight;
    if (goldGained > 0 || farmed !== 0) {
      const endTime = Date.now();
      const minutes = Math.max(0.01, (endTime - (cur.startTime || endTime)) / 60000);
      const lap = farmCalcLap({
        id: Date.now() + '-' + Math.random().toString(36).slice(2,7),
        lapNumber: cur.lapNumber,
        map: cur.map,
        startWeight: cur.startWeight,
        sellWeight: sw != null ? sw : cur.startWeight,
        afterWeight,
        startCoinsDelta: cur.startCoinsDelta,
        endCoinsDelta: coinsDelta,
        goldGained,
        startTime: cur.startTime,
        endTime,
        minutes,
        farmed,
      });
      f.laps.push(lap);
      while (f.laps.length > 10) f.laps.shift();
      farmSave();
    }
  }
  f.running = false;
  f.current = null;
  f.prev = null;
  farmSave();
  renderFarm();
}

function renderFarm() {
  farmLoad();
  const f = state.farm;
  const s = state.summary;

  const statusEl = $('farmStatus');
  if (statusEl) {
    if (!f.running) {
      statusEl.innerHTML = `<div class="muted">\u0e2a\u0e16\u0e32\u0e19\u0e30: <b>\u0e23\u0e2d\u0e2d\u0e31\u0e15\u0e42\u0e19\u0e21\u0e31\u0e15\u0e34</b> \u00b7 \u0e40\u0e23\u0e34\u0e48\u0e21\u0e08\u0e31\u0e1a\u0e40\u0e27\u0e25\u0e32\u0e2d\u0e31\u0e15\u0e42\u0e19\u0e21\u0e31\u0e15\u0e34\u0e40\u0e21\u0e37\u0e48\u0e2d\u0e21\u0e35\u0e01\u0e32\u0e23\u0e17\u0e33\u0e14\u0e32\u0e40\u0e21\u0e08 \u00b7 \u0e23\u0e2d\u0e1a\u0e17\u0e35\u0e48\u0e1a\u0e31\u0e19\u0e17\u0e36\u0e01: ${f.laps.length}</div>`;
    } else {
      const cur = f.current;
      const elapsedSec = cur && cur.startTime ? Math.floor((Date.now() - cur.startTime) / 1000) : 0;
      const em = String(Math.floor(elapsedSec / 60)).padStart(2, '0');
      const es = String(elapsedSec % 60).padStart(2, '0');
      const elapsedStr = em + ':' + es;
      const liveFarmed = cur ? (cur.liveWeight - cur.startWeight) : 0;
      const curLoad = cur ? cur.liveWeight : 0;
      statusEl.innerHTML = `
        <div class="mini-grid">
          <div class="mini-box"><div class="k">\u0e23\u0e2d\u0e1a\u0e1b\u0e31\u0e08\u0e08\u0e38\u0e1a\u0e31\u0e19</div><div class="v">${cur ? cur.lapNumber : '\u2014'}</div></div>
          <div class="mini-box"><div class="k">\u0e41\u0e21\u0e1e</div><div class="v">${esc(cur ? cur.map : '\u2014')}</div></div>
          <div class="mini-box"><div class="k">\u0e40\u0e27\u0e25\u0e32\u0e17\u0e35\u0e48\u0e1c\u0e48\u0e32\u0e19\u0e44\u0e1b</div><div class="v">${elapsedStr}</div></div>
          <div class="mini-box"><div class="k">\u0e19\u0e49\u0e33\u0e2b\u0e19\u0e31\u0e01\u0e1b\u0e31\u0e08\u0e08\u0e38\u0e1a\u0e31\u0e19</div><div class="v">${curLoad}%</div></div>
          <div class="mini-box"><div class="k">\u0e1f\u0e32\u0e23\u0e4c\u0e21\u0e44\u0e14\u0e49\u0e41\u0e25\u0e49\u0e27</div><div class="v">${liveFarmed}%</div></div>
          <div class="mini-box"><div class="k">\u0e40\u0e23\u0e34\u0e48\u0e21\u0e15\u0e49\u0e19 %</div><div class="v">${cur ? cur.startWeight : '\u2014'}%</div></div>
        </div>`;
    }
  }

  const startBtn = $('farmBtnStart');
  const stopBtn = $('farmBtnStop');
  if (startBtn) startBtn.disabled = f.running;
  if (stopBtn) stopBtn.disabled = !f.running;

  const notice = $('farmNotice');
  if (notice) {
    if (!s) notice.textContent = '\u26a0 \u0e22\u0e31\u0e07\u0e44\u0e21\u0e48\u0e21\u0e35\u0e02\u0e49\u0e2d\u0e21\u0e39\u0e25\u0e40\u0e01\u0e21 \u2014 \u0e40\u0e1b\u0e34\u0e14\u0e40\u0e01\u0e47\u0e1a\u0e02\u0e49\u0e2d\u0e21\u0e39\u0e25\u0e41\u0e17\u0e47\u0e1a\u0e40\u0e01\u0e21 (\u0e01\u0e14 \u25b6 \u0e40\u0e1b\u0e34\u0e14) \u0e40\u0e1e\u0e37\u0e48\u0e2d\u0e14\u0e36\u0e07 \u0e41\u0e21\u0e1e/\u0e19\u0e49\u0e33\u0e2b\u0e19\u0e31\u0e01/Gold \u0e2d\u0e31\u0e15\u0e42\u0e19\u0e21\u0e31\u0e15\u0e34';
    else if (!f.running) notice.textContent = '\u0e23\u0e2d\u0e2d\u0e31\u0e15\u0e42\u0e19\u0e21\u0e31\u0e15\u0e34 \u2014 \u0e08\u0e30\u0e40\u0e23\u0e34\u0e48\u0e21\u0e08\u0e31\u0e1a\u0e40\u0e27\u0e25\u0e32\u0e2d\u0e31\u0e15\u0e42\u0e19\u0e21\u0e31\u0e15\u0e34\u0e40\u0e21\u0e37\u0e48\u0e2d\u0e21\u0e35\u0e01\u0e32\u0e23\u0e17\u0e33\u0e14\u0e32\u0e40\u0e21\u0e08 \u00b7 \u0e15\u0e31\u0e14\u0e23\u0e2d\u0e1a\u0e2d\u0e31\u0e15\u0e42\u0e19\u0e21\u0e31\u0e15\u0e34\u0e40\u0e21\u0e37\u0e48\u0e2d\u0e02\u0e32\u0e22\u0e02\u0e2d\u0e07';
    else notice.textContent = '\u0e01\u0e33\u0e25\u0e31\u0e07\u0e1f\u0e32\u0e23\u0e4c\u0e21\u2026 \u0e02\u0e32\u0e22\u0e02\u0e2d\u0e07\u0e40\u0e1e\u0e37\u0e48\u0e2d\u0e15\u0e31\u0e14\u0e23\u0e2d\u0e1a\u0e2d\u0e31\u0e15\u0e42\u0e19\u0e21\u0e31\u0e15\u0e34 \u00b7 \u0e01\u0e14 \u23f9 \u0e2b\u0e22\u0e38\u0e14 \u0e40\u0e1e\u0e37\u0e48\u0e2d\u0e22\u0e01\u0e40\u0e25\u0e34\u0e01\u0e23\u0e2d\u0e1a\u0e1b\u0e31\u0e08\u0e08\u0e38\u0e1a\u0e31\u0e19';
  }

  const laps = f.laps.map(farmCalcLap);
  const summaryEl = $('farmSummary');
  if (summaryEl) {
    if (laps.length === 0) {
      summaryEl.innerHTML = '<div class="muted">\u0e22\u0e31\u0e07\u0e44\u0e21\u0e48\u0e21\u0e35\u0e23\u0e2d\u0e1a\u0e17\u0e35\u0e48\u0e40\u0e2a\u0e23\u0e47\u0e08</div>';
    } else {
      const best = laps.reduce((a,b)=> b.gph > a.gph ? b : a, laps[0]);
      const totalGold = laps.reduce((s,c)=>s+c.goldGained,0);
      const totalMin = laps.reduce((s,c)=>s+c.minutes,0);
      const avgGph = totalMin ? (totalGold/totalMin)*60 : 0;
      const avgGpm = totalMin ? totalGold/totalMin : 0;
      const avgGpw = laps.filter(l=>l.gpw!=null).length ? laps.filter(l=>l.gpw!=null).reduce((s,c)=>s+c.gpw,0)/laps.filter(l=>l.gpw!=null).length : null;
      const stats = [
        { label: '\u0e08\u0e33\u0e19\u0e27\u0e19\u0e23\u0e2d\u0e1a', value: laps.length },
        { label: 'Gold \u0e23\u0e27\u0e21', value: fmtNum(totalGold) },
        { label: '\u0e40\u0e27\u0e25\u0e32\u0e23\u0e27\u0e21 (\u0e19\u0e32\u0e17\u0e35)', value: (Math.round(totalMin*100)/100) },
        { label: '\u0e40\u0e09\u0e25\u0e35\u0e48\u0e22 Gold/\u0e19\u0e32\u0e17\u0e35', value: (Math.round(avgGpm*100)/100) },
        { label: '\u0e40\u0e09\u0e25\u0e35\u0e48\u0e22 Gold/\u0e0a\u0e21.', value: (Math.round(avgGph*100)/100) },
        { label: '\u0e40\u0e09\u0e25\u0e35\u0e48\u0e22 Gold/%\u0e19\u0e49\u0e33\u0e2b\u0e19\u0e31\u0e01', value: avgGpw==null?'\u2014':(Math.round(avgGpw*100)/100) },
        { label: '\u0e14\u0e35\u0e17\u0e35\u0e48\u0e2a\u0e38\u0e14 Gold/\u0e0a\u0e21.', value: (Math.round(best.gph*100)/100) },
        { label: '\u0e08\u0e38\u0e14\u0e14\u0e35\u0e17\u0e35\u0e48\u0e2a\u0e38\u0e14', value: best.map + ' (\u0e23\u0e2d\u0e1a ' + best.lapNumber + ')' },
      ];
      summaryEl.innerHTML = stats.map(s=>`<div class="mini-box"><div class="k">${esc(s.label)}</div><div class="v">${esc(String(s.value))}</div></div>`).join('');
    }
  }

  const tbody = $('farmTbody');
  const empty = $('farmEmpty');
  if (!tbody) return;
  tbody.innerHTML = '';
  if (laps.length === 0) {
    if (empty) empty.style.display = '';
    return;
  }
  if (empty) empty.style.display = 'none';

  let bestIdx = -1, bestVal = -Infinity;
  laps.forEach((l,i)=>{ if (l.gph > bestVal) { bestVal = l.gph; bestIdx = i; } });

  laps.forEach((l, i) => {
    const prev = i > 0 ? laps[i-1] : null;
    const tr = document.createElement('tr');
    if (i === bestIdx) tr.classList.add('best-row');
    let html = '';
    html += `<td class="num">${l.lapNumber}</td>`;
    html += `<td>${i===bestIdx ? esc(l.map)+' <span class="badge good">\u0e14\u0e35\u0e17\u0e35\u0e48\u0e2a\u0e38\u0e14</span>' : esc(l.map)}</td>`;
    html += `<td class="num">${l.startWeight}</td>`;
    html += `<td class="num">${l.sellWeight}</td>`;
    html += `<td class="num">${l.afterWeight}</td>`;
    html += `<td class="num">${l.farmed}</td>`;
    html += `<td class="num">${fmtNum(l.goldGained)}</td>`;
    html += `<td class="num">${(Math.round(l.minutes*100)/100)}</td>`;
    html += `<td class="num">${(Math.round(l.gpm*100)/100)}</td>`;
    html += `<td class="num">${(Math.round(l.gph*100)/100)}</td>`;
    html += `<td class="num">${l.gpw==null?'\u2014':(Math.round(l.gpw*100)/100)}</td>`;
    let diffStr = '\u2014 (\u0e23\u0e2d\u0e1a\u0e41\u0e23\u0e01)';
    let diffCls = 'muted';
    if (prev) {
      const goldDiff = l.goldGained - prev.goldGained;
      const goldPct = prev.goldGained ? (goldDiff/prev.goldGained)*100 : null;
      const minDiff = l.minutes - prev.minutes;
      const gpmDiff = l.gpm - prev.gpm;
      const gphDiff = l.gph - prev.gph;
      const parts = [];
      parts.push(`Gold ${goldDiff>=0?'+':''}${fmtNum(goldDiff)}${goldPct!=null?` (${goldPct>=0?'+':''}${(Math.round(goldPct*100)/100)}%)`:''}`);
      parts.push(`\u0e40\u0e27\u0e25\u0e32 ${minDiff>=0?'+':''}${(Math.round(minDiff*100)/100)} \u0e19\u0e32\u0e17\u0e35`);
      parts.push(`\u0e40\u0e09\u0e25\u0e35\u0e48\u0e22 ${gpmDiff>=0?'+':''}${(Math.round(gpmDiff*100)/100)} \u0e1a\u0e32\u0e17/\u0e19\u0e32\u0e17\u0e35 (${gphDiff>=0?'+':''}${(Math.round(gphDiff*100)/100)} \u0e1a\u0e32\u0e17/\u0e0a\u0e21.)`);
      if (l.gpw!=null && prev.gpw!=null) {
        const gpwDiff = l.gpw - prev.gpw;
        parts.push(`Gold/% ${gpwDiff>=0?'+':''}${(Math.round(gpwDiff*100)/100)}`);
      }
      diffStr = parts.join(' \u00b7 ');
      diffCls = gphDiff > 0 ? 'good' : (gphDiff < 0 ? 'bad' : 'muted');
    }
    html += `<td style="font-size:11px" class="farm-diff ${diffCls}">${esc(diffStr)}</td>`;
    if (l.cleared) html += `<td><span class="badge good">\u0e40\u0e04\u0e25\u0e35\u0e22\u0e23\u0e4c\u0e21\u0e2d\u0e14</span></td>`;
    else html += `<td><span class="badge warn">\u0e04\u0e49\u0e32\u0e07 ${(l.afterWeight - l.startWeight)}%</span></td>`;
    tr.innerHTML = html;
    tbody.append(tr);
  });
}

const _farmBtnStart = $('farmBtnStart');
if (_farmBtnStart) _farmBtnStart.addEventListener('click', farmStart);
const _farmBtnStop = $('farmBtnStop');
if (_farmBtnStop) _farmBtnStop.addEventListener('click', farmStop);
const _farmBtnClear = $('farmBtnClear');
if (_farmBtnClear) _farmBtnClear.addEventListener('click', () => {
  if (!confirm('\u0e25\u0e49\u0e32\u0e07\u0e1b\u0e23\u0e30\u0e27\u0e31\u0e15\u0e34\u0e17\u0e31\u0e49\u0e07\u0e2b\u0e21\u0e14?')) return;
    state.farm.laps = [];
  try { localStorage.removeItem(FARM_STORAGE_KEY); } catch(e){}
  state.farm.lapNumber = 0;
  state.farm.current = null;
  state.farm.prev = null;
  state.farm.pendingSell = null;
  state.farm.running = false;
  state.farm.prevDmg = 0;
  state.farm.prevCombat = 0;
  if (state.summary) farmStart(); else renderFarm();
});
const _farmBtnExport = $('farmBtnExport');
if (_farmBtnExport) _farmBtnExport.addEventListener('click', () => {
  farmLoad();
  const rows = state.farm.laps.map(farmCalcLap);
  if (!rows.length) { alert('\u0e44\u0e21\u0e48\u0e21\u0e35\u0e02\u0e49\u0e2d\u0e21\u0e39\u0e25\u0e43\u0e2b\u0e49\u0e2a\u0e48\u0e07\u0e2d\u0e2d\u0e01'); return; }
  const header = ['lap','map','start','sell','after','farmed','gold','minutes','goldPerMin','goldPerHour','goldPerWeight','cleared'];
  const lines = [header.join(',')];
  for (const r of rows) {
    lines.push([r.lapNumber, JSON.stringify(r.map||''), r.startWeight, r.sellWeight, r.afterWeight, r.farmed, r.goldGained, (Math.round(r.minutes*100)/100), (Math.round(r.gpm*100)/100), (Math.round(r.gph*100)/100), r.gpw==null?'':(Math.round(r.gpw*100)/100), r.cleared].join(','));
  }
  const blob = new Blob([lines.join('\\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = 'farm-auto.csv'; a.click();
  URL.revokeObjectURL(url);
});

connect();
