/* Chrome Extension UI logic (Side Panel & Popout Window).
 * Connects to background.js over 'nc-ui' port and renders telemetry summaries. */
import { ELEMENT_META, REACTION_META, DOT_META, mapLevelVerdict, isMapLevelSuitable } from './lib/engine.js';
import { SKILLS, RUNES, JOBS, RUNE_KIND_TH, SKILL_ATLAS, MAT_ATLAS } from './lib/catalog.js';
import { WIKI_ITEM_ATLAS } from './lib/wiki-items.js';
import { monsterArtOf } from './lib/monster-art.js';
import { MONSTER_IMAGE_IDS } from './lib/monster-images.js';
import WIKI_MAP_PINS from './lib/wiki-map-pins.js';
import WIKI_MAP_REAL from './lib/wiki-map-real.js';
import WIKI_MAP_MM from './lib/wiki-map-mm.js';
import { farmRingSpawns, FARM_DEFAULT_RING_PX } from './lib/map-farm-calc.js';
import { BOSSES } from './lib/boss-art.js';
import { bossArtOf } from './lib/boss-art.js';
import { BOSS_DETAIL_BY_ID, BOSS_DETAILS } from './lib/boss-details.js';
import { relicOf, RELICS, RELIC_ORDER } from './lib/boss-relics.js';
import { bossWatchKey, bossWatchName, bossIsWatched, bossIsSpawned, bossEdgeNewlySpawned, bossToastDestMap } from './lib/boss-watch.js';
import LabStore from './lib/lab-store.js';
import LabFarm from './lib/lab-farm.js';
import LabFit from './lib/lab-fit.js';
import LabConsts from './lib/lab-consts.js';
import { LAB_JOBS } from './lib/lab-jobs.js';
import { jobPath } from './lib/lab-skill-plan.js';

const params = new URLSearchParams(location.search);
const isPopout = params.get('popout') === '1';
document.body.classList.toggle('telemetry-popout', isPopout);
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
const SPECIAL_SKILL_NAMES = { __basic__: 'ตีปกติ', __rune_shared__: 'รูนรวม', bl_wildfire: 'รูนไฟลาม', bl_arc: 'รูนสายฟ้าลูกโซ่', burn: 'เผา (Burn)', poison: 'พิษ (Poison)', rp_bleed: 'เลือดไหล (Reaper)', as_bleed: 'เลือดไหล (Assassin)', bl_venom: 'รูนพิษสะสม (Venom)', bl_art_fire: 'Card Fire', wp_bolt: 'ฟ้าผ่า (อาวุธ)', wp_leech: 'ดูดเลือด (อาวุธ)', wp_wind: 'ใบมีดลม (อาวุธ)', wp_spore: 'สปอร์พิษ (อาวุธ)', wp_bats: 'ฝูงค้างคาว (อาวุธ)', wp_holy: 'แสงศักดิ์สิทธิ์ (อาวุธ)', wp_ice: 'หนามน้ำแข็ง (อาวุธ)', wp_pillar: 'เสาเพลิง (อาวุธ)', wp_fireball: 'ลูกไฟ (อาวุธ)', wp_meteor: 'อุกกาบาต (อาวุธ)', wp_breath: 'ลมหายใจมังกร (อาวุธ)', wp_crescent: 'คลื่นเสี้ยวจันทร์ (อาวุธ)', wp_helper: 'ผู้ช่วย (อาวุธ)', reaction_overload: 'โอเวอร์โหลด (ปฏิกิริยา)', poisonfire: 'พิษลุกไหม้ (ปฏิกิริยา)' };
const SPECIAL_SKILL_ICONS = { __basic__: 'assets/basic-attack.webp', burn: 'assets/status-burn.webp', poison: 'assets/status-poison.webp', rp_bleed: 'assets/status-bleed.webp', as_bleed: 'assets/status-bleed.webp', bl_venom: 'assets/status-poison.webp', wp_leech: 'assets/status-bleed.webp' };
// สกิลที่ออกจากอาวุธ (wp_*) — ใช้ไอคอนสกิลในเกมถ้ามี ไม่งั้นใช้ไอคอนธาตุ
const WP_SKILL_ICONS = {
  wp_wind: { icon: 'sk_gale' },
  wp_bolt: { icon: 'sk_thunder' },
  wp_spore: { icon: 'sk_venomdust' },
  wp_bats: { el: 'shadow' },
  wp_holy: { icon: 'sk_holylight' },
  wp_ice: { icon: 'sk_frostdiver' },
  wp_pillar: { icon: 'sk_mg_firewall' },
  wp_fireball: { icon: 'sk_fireball' },
  wp_meteor: { icon: 'sk_meteor' },
  wp_breath: { icon: 'sk_dk_breath' },
  wp_crescent: { el: 'neutral' },
  wp_helper: { el: 'holy' },
};
// สกิลจากอาวุธใช้ prefix ของชนิดอาวุธ (wp_, wr_, ...) — ชื่ออิงคำท้าย เช่น leech = ดูดเลือด
const WEAPON_SKILL_SUFFIX_NAMES = {
  bolt: 'ฟ้าผ่า (อาวุธ)',
  leech: 'ดูดเลือด (อาวุธ)',
  wind: 'ใบมีดลม (อาวุธ)',
  spore: 'สปอร์พิษ (อาวุธ)',
  bats: 'ฝูงค้างคาว (อาวุธ)',
  holy: 'แสงศักดิ์สิทธิ์ (อาวุธ)',
  ice: 'หนามน้ำแข็ง (อาวุธ)',
  pillar: 'เสาเพลิง (อาวุธ)',
  fireball: 'ลูกไฟ (อาวุธ)',
  meteor: 'อุกกาบาต (อาวุธ)',
  breath: 'ลมหายใจมังกร (อาวุธ)',
  crescent: 'คลื่นเสี้ยวจันทร์ (อาวุธ)',
  helper: 'ผู้ช่วย (อาวุธ)',
};
function weaponSkillSuffix(id) {
  const m = /^[a-z]{2}_([a-z0-9_]+)$/.exec(String(id || ''));
  return m && WEAPON_SKILL_SUFFIX_NAMES[m[1]] ? m[1] : null;
}
// id ที่ยังไม่มีชื่อไทย: แสดงเป็นคำอ่านง่ายแทน id ดิบ เช่น wr_spore_burst -> อาวุธ: Spore Burst
function prettySkillId(id) {
  const m = /^[a-z]{2}_([a-z0-9_]+)$/.exec(String(id || ''));
  if (!m) return '';
  const words = m[1].replace(/[_-]+/g, ' ').trim();
  return words ? 'อาวุธ: ' + words.replace(/\b\w/g, (c) => c.toUpperCase()) : '';
}
const ELEMENT_ICON_IDS = new Set(['neutral', 'fire', 'water', 'wind', 'earth', 'holy', 'shadow', 'poison', 'ghost', 'undead']);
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
  if (pair) return comboElementIcon(pair, size);
  // ปฏิกิริยารวม (aggregate) หรือไม่ทราบคู่ธาตุ: ใช้รูป r.png
  return `<img class="game-icon game-icon--img game-icon--reaction" src="assets/r.png" width="${size}" height="${size}" alt="" title="ปฏิกิริยา" draggable="false" style="object-fit:contain">`;
}
const STATUS_ICON_FILES = {
  burn: 'status-burn.webp',
  poison: 'status-poison.webp',
  bl_venom: 'status-poison.webp',
  bleed: 'status-bleed.webp',
  rp_bleed: 'status-bleed.webp',
  as_bleed: 'status-bleed.webp',
  stun: 'status-stun.webp',
  freeze: 'status-freeze.webp',
  sleep: 'status-sleep.webp',
  silence: 'status-silence.webp',
  blind: 'status-blind.webp',
  slow: 'status-slow.webp',
  __dot_burn_poison__: 'status-burn.webp',
};
const STATUS_ICON_LABELS = {
  stun: 'มึน (Stun)',
  freeze: 'แข็ง (Freeze)',
  sleep: 'หลับ (Sleep)',
  silence: 'ปิดปาก (Silence)',
  blind: 'ตาบอด (Blind)',
  slow: 'ช้า (Slow)',
};
function statusIcon(id, size = 22) {
  const file = STATUS_ICON_FILES[id];
  if (!file) return '';
  const label = DOT_META[id]?.name || STATUS_ICON_LABELS[id] || 'สถานะ';
  return `<img class="game-icon game-icon--img game-icon--status" src="assets/${file}" width="${size}" height="${size}" alt="" title="${esc(label)}" draggable="false" style="object-fit:contain;margin-right:4px">`;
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
  const metaName = state?.summary?.meta?.skills?.[id]?.name;
  const weapon = id ? weaponSkillSuffix(id) : null;
  if (weapon) return WEAPON_SKILL_SUFFIX_NAMES[weapon];
  return metaName || skillMeta(id)?.n || SPECIAL_SKILL_NAMES[id] || sk?.name ||
    prettySkillId(id) || 'ไม่ทราบสกิล';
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
  const weapon = id ? weaponSkillSuffix(id) : null;
  const special = SPECIAL_SKILL_ICONS[id] || (weapon ? SPECIAL_SKILL_ICONS['wp_' + weapon] : null);
  if (special) {
    return `<img class="game-icon game-icon--img" src="${special}" width="${size}" height="${size}" alt="" aria-hidden="true" draggable="false">`;
  }
  const wp = id ? (WP_SKILL_ICONS[id] || (weapon ? WP_SKILL_ICONS['wp_' + weapon] : null)) : null;
  if (wp) return wp.icon ? atlasIcon(SKILL_ATLAS, wp.icon, size) : elementIcon(wp.el, size);
  if (id === 'reaction' || id === 'rx' || reactionKey(id)) return reactionIcon(id, size);
  const dm = id ? DOT_META[id] : null;
  if (dm) return statusIcon(id, size) || elementIcon(dm.element, size);
  const m = skillMeta(id);
  if (m?.icon) return atlasIcon(SKILL_ATLAS, m.icon, size);
  // สกิลลูกของรูน (bl_<kind>) — ใช้ไอคอนรูนของ kind นั้นจาก MAT_ATLAS
  if (id && id.startsWith('bl_')) {
    const runeKey = `bl_rune_${id.slice(3)}_1`;
    if (MAT_ATLAS.index[runeKey] != null) return atlasIcon(MAT_ATLAS, runeKey, size);
  }
  // skill id พิเศษที่ไม่อยู่ใน atlas — ใช้ combo element icon (เหมือนหน้าตรวจการต่อสู้)
  if (id === 'bl_wildfire') return comboElementIcon(['fire','poison'], size);
  if (id === 'bl_arc') return comboElementIcon(['fire','wind'], size);
  if (id === 'reaction_overload') return comboElementIcon(['fire','holy'], size);
  if (id === 'poisonfire') return comboElementIcon(['fire','poison'], size);
  // bl_art_fire — ไอคอนธาตุไฟ (card fire)
  if (id === 'bl_art_fire') return elementIcon('fire', size);
  // id ที่ไม่อยู่ใน ELEMENT_META — ใช้ไอคอนธาตุ default neutral
  const skEl = id && ELEMENT_META[id] ? id : null;
  return elementIcon(sk?.element || skEl, size);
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

const ALERT_STORE_KEY = 'nc-telemetry-alert-settings';
const ALERT_DEFAULTS = {
  weightPct: 90, durPct: 20, afkMin: 10, lvGap: 3, potMin: 15,
};
const ALERT_KEYS = ['weight', 'dur', 'death', 'party', 'offline', 'afk', 'lvgap', 'hppot', 'sppot', 'bossspawn', 'thread'];
// เสียงเตือน: ค่าเริ่มต้นคือแบบเดิม (สั้นแบบข้อความ) ส่วนชื่อที่เก็บใช้คีย์สั้น ไม่เปลี่ยนคีย์ localStorage เดิม
const ALERT_SOUND_STYLES = [
  { id: 'message', name: 'แบบข้อความสั้น', hint: 'เสียงเดิม สั้น นุ่ม' },
  { id: 'bell', name: 'กระดิ่งชัด', hint: 'ดังชัด ฟังไกล' },
  { id: 'double', name: 'ดังซ้ำสองครั้ง', hint: 'เตือนซ้ำ ไม่พลาด' },
  { id: 'low', name: 'เสียงทุ้ม', hint: 'ทุ้ม ไม่แหลม' },
  { id: 'ripe', name: 'สามโทนเรียง', hint: 'ขึ้นโทน สังเกตง่าย' },
];
const ALERT_SOUND_IDS = new Set(ALERT_SOUND_STYLES.map((s) => s.id));
const ALERT_LABELS = {
  weight: 'น้ำหนักเกิน', dur: 'ความทนทานต่ำ', death: 'ตัวละครตาย', party: 'หลุดปาร์ตี้',
  offline: 'ออฟไลน์', afk: 'AFK ที่ค่าย', lvgap: 'เลเวลต่างจากมอน',
  hppot: 'ยา HP เหลือน้อย', sppot: 'ยา SP เหลือน้อย', bossspawn: 'บอสที่เลือกเกิด', thread: 'ด้ายเชิดทำงาน',
};

const SUMMARY7_STORE_KEY = 'nc.summary7.v1';
let summary7Days = [];
try { summary7Days = JSON.parse(localStorage.getItem(SUMMARY7_STORE_KEY) || '[]'); } catch (_) { summary7Days = []; }
if (!Array.isArray(summary7Days)) summary7Days = [];
function summary7DayKey(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
function saveSummary7() {
  try { localStorage.setItem(SUMMARY7_STORE_KEY, JSON.stringify(summary7Days.slice(0, 30))); } catch (_) {}
}
function recordSummary7(s) {
  if (!s?.hero || !s?.kpis) return;
  const day = summary7DayKey();
  let entry = summary7Days.find((x) => x.day === day);
  if (!entry) { entry = { day, minutes: 0, expPercent: 0, netCoins: 0, kills: 0, deaths: 0, rare: 0, _xpSeen: null, _coinsSeen: null, _killsSeen: 0, _deathsSeen: 0 }; summary7Days.unshift(entry); }
  const xpPct = s.kpis.xpPct ?? (s.hero.xpNext > 0 ? (s.hero.xp / s.hero.xpNext) * 100 : null);
  if (xpPct != null && Number.isFinite(xpPct)) {
    if (entry._xpSeen != null) entry.expPercent = (entry.expPercent || 0) + (xpPct >= entry._xpSeen ? xpPct - entry._xpSeen : xpPct + 100 - entry._xpSeen);
    entry._xpSeen = xpPct;
  }
  const coins = s.econ?.netProfit ?? null;
  if (coins != null && Number.isFinite(coins)) entry.netCoins = coins;
  const kills = s.kpis.killsOwn ?? 0;
  if (kills > (entry._killsSeen || 0)) { entry.kills = (entry.kills || 0) + (kills - entry._killsSeen); entry._killsSeen = kills; }
  const deaths = s.kpis.deaths ?? s.deaths ?? 0;
  if (deaths > (entry._deathsSeen || 0)) { entry.deaths = (entry.deaths || 0) + (deaths - entry._deathsSeen); entry._deathsSeen = deaths; }
  entry.minutes = Math.max(entry.minutes || 0, (s.elapsedMs || 0) / 60000);
  const rare = (s.runes?.newCount ?? s.kpis.rare ?? 0) || 0;
  entry.rare = Math.max(entry.rare || 0, rare);
  saveSummary7();
}
function renderSummary7() {
  const box = document.getElementById('summary7Container');
  if (!box) return;
  const rows = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(); d.setDate(d.getDate() - i);
    const day = summary7DayKey(d);
    const e = summary7Days.find((x) => x.day === day);
    const label = d.toLocaleDateString('th-TH', { weekday: 'short', day: '2-digit', month: '2-digit' });
    if (!e || (!(e.minutes > 0) && !(e.kills > 0) && !(e.rare > 0))) rows.push(`<tr class="no"><td>${esc(label)}</td><td colspan="6">—</td></tr>`);
    else rows.push(`<tr><td>${esc(label)}</td><td>${Math.round(e.minutes || 0)} น.</td><td>${(e.expPercent || 0).toFixed(1)}%</td><td>${fmtNum(Math.round(e.netCoins || 0))}</td><td>${fmtNum(e.kills || 0)}</td><td>${fmtNum(e.deaths || 0)}</td><td>${fmtNum(e.rare || 0)}</td></tr>`);
  }
  box.innerHTML = `<table class="summary7-table"><thead><tr><th>วัน</th><th>ฟาร์ม</th><th>EXP</th><th>เหรียญสุทธิ</th><th>มอน</th><th>ตาย</th><th>ของหายาก</th></tr></thead><tbody>${rows.join('')}</tbody></table>`;
  const badge = document.getElementById('summary7Badge');
  if (badge) badge.textContent = state.summary?.hero ? 'กำลังเก็บข้อมูลจาก telemetry' : 'ยังไม่มีข้อมูล';
}

// สถานะ UI ของแท็บบอสที่จำไว้ระหว่างเปิด/ปิดแผง (ย่อ-ขยายการ์ดเรลิก, ตัวกรองธาตุ)
const BOSS_UI_STORE_KEY = 'nc.bossUi.v1';
function loadBossUi() {
  try {
    const raw = JSON.parse(localStorage.getItem(BOSS_UI_STORE_KEY) || '{}');
    return {
      view: ['race', 'fight', 'relics'].includes(raw.view) ? raw.view : 'race',
      element: typeof raw.element === 'string' ? raw.element : 'all',
    };
  } catch (_) {
    return { view: 'race', element: 'all' };
  }
}
function saveBossUi() {
  try {
    localStorage.setItem(BOSS_UI_STORE_KEY, JSON.stringify({
      view: ['race', 'fight', 'relics'].includes(state.bossView) ? state.bossView : 'race',
      element: state.bossRaceElement || 'all',
    }));
  } catch (_) { /* ignore */ }
}
const BOSS_UI_INIT = loadBossUi();

const state = {
  port: null,
  tabs: [],
  selectedTabId: preferTabId,
  summary: null,
  savedRuns: [],
  activeTab: 'overview',
  navGroup: 'status',
  navOpenGroup: '',
  navLastPages: { status: 'overview' },
  sparkRangeSeconds: 120,
  combatView: 'skills',
  skillSort: 'dmg',
  skillQuery: '',
  expandedSkills: new Set(),
  expandAll: false,
  bossView: BOSS_UI_INIT.view,
  bossViewManualUntil: 0,
  bossRaceFilter: 'all',
  bossRaceElement: BOSS_UI_INIT.element,
  bossRaceSig: '',
  bossRaceScroll: 0,
  bossDetailId: '',
  bossDetailSig: '',
  bossMapPending: null,
  bossMapPickerOpen: null,
  bossMapRequestSeq: 0,
  bossFightStatsCollapsed: true,
  bossWatch: new Set(),
  bossWatchNames: {},
  bossSpawnPrev: new Map(),
  lastBossCount: 0,
  logFilter: 'all',
  runAId: '',
  runBId: 'LIVE',
  farmRows: null,
  tabsSig: '',
  runsSig: '',
  rafId: 0,
  captureError: '',
  skillsSig: '',
  alertSettings: loadAlertSettings(),
  alertActive: new Set(),
  alertSentAt: new Map(),
  alertPrev: { tabId: null, mapId: '', party: new Map(), deaths: 0 },
  deathSeen: new Map(),
  partyLeft: null,
  labData: null,
  labIngame: null,
  labAutoGrabSent: false,
  labCalcEdited: false,
  labSimOpen: null,
  labSimQuery: '',
  labSimFilter: '',
  labCalc: { level: 50, str: 30, agi: 10, vit: 20, int: 50, dex: 30, luk: 10, jobId: 'traveler', skillId: 'q', skillLv: 10, runeId: '', runeTier: 0, jobLv: 0, skillLevels: {}, skillRunes: {}, skillOrder: [], weaponAtk: 0, weaponMatk: 0, weaponName: '', critDmgPct: 0, castRedPct: 0, gear: {}, cardIds: [], coating: '', targetEl: '', partyMode: 'single', board: { dot: 0, runes: 0, rhythm: 0, pierce: 0 }, relics: [], buffAtkPct: 0, buffMatkPct: 0, buffCastPct: 0, buffCritPct: 0, buffCritDmgPct: 0, targetDefPct: 0, targetMdefPct: 0, targetArmor: '', targetLv: 0, targetPreset: '', piercePct: 0, otherDelaySec: 0, reactionId: '', reactionPct: 0 },
  labAb: { a: null, b: null },
  labTab: 'build',
  labWtFilter: '',
  labCardSearch: '',
  labCardEl: '',
  labCardBoss: false,
  labBossSlot: '',
  labBoardSteps: { dot: 0, runes: 0, rhythm: 0, pierce: 0 },
  labCalcAuto: false,
  labJob: '',
  labJobSort: 'dps',
  labItemDetail: null,
  labMeasureLog: [],
  labFarmLog: { version: 1, samples: [] },
  labFarmAutoAt: 0,
  labCalib: LabStore.defaultCalib(),
  labConsts: LabConsts.sanitizeLabConsts(null),
  labMeasureDraft: { type: 'def', defKind: 'phys', rawDef: 0, pierce: 0, before: 0, after: 0, measuredSec: 0, reaction: '', armor: 'heavy' },
  mapLvQuery: '',
  mapLvSort: 'score',
  mapLvExtraOpen: false,
  mapLvOpen: new Set(),
  mapLvProfileOpen: false,
  mapLvFocusId: '',
  mapLvInitialized: false,
  mapLvInteracting: false,
};

const LAB_TABS = [
  ['build', 'บิลด์ & DPS', 'build'], ['equip', 'ของสวมใส่', 'build'], ['settings', 'ตั้งค่า', 'build'], ['jobs', 'อาชีพ', 'build'], ['runes', 'รูน', 'build'], ['board', 'บอร์ด & ของบอส', 'build'], ['cards', 'การ์ดมอน', 'build'],
  ['detail', 'คำนวณละเอียด', 'analyze'], ['ab', 'เทียบ A/B', 'analyze'], ['formula', 'สูตร', 'analyze'], ['gear', 'แนะนำของ', 'analyze'], ['measure', 'ผลวัดจริง', 'analyze'], ['overview', 'ภาพรวม', 'analyze'],
];
const LAB_MEASURE_TYPES = [['def', 'ป้องกัน DEF/MDEF'], ['delay', 'ดีเลย์ท่าอื่น'], ['reaction', 'ปฏิกิริยาธาตุ'], ['armor', 'ตัวคูณเกราะ']];
const LAB_ARMOR_NAMES = { heavy: 'เกราะหนัก', spirit: 'วิญญาณ', hide: 'หนัง', flesh: 'เนื้อ' };
const LAB_DMG_TYPE_NAMES = { blunt: 'ทุบ', pierce: 'แทง/ยิง', slash: 'ฟัน', magic: 'เวท' };
const LAB_STORE_KEY = 'nc.lab.v1';
const LAB_MEASURE_KEY = 'nc.lab.measure.v1';
const LAB_FARM_KEY = 'nc.lab.farm.v1';
const LAB_FARM_AUTO_MS = 60000;
function loadLabStored() {
  try {
    const raw = JSON.parse(localStorage.getItem(LAB_STORE_KEY) || '{}');
    return raw && typeof raw === 'object' ? raw : {};
  } catch (_) { return {}; }
}
function labStorePayload() {
  return {
    labCalc: state.labCalc, labCalib: state.labCalib, labConsts: state.labConsts, labAb: state.labAb, labTab: state.labTab, labBoardSteps: state.labBoardSteps,
    labCalcEdited: state.labCalcEdited, labJob: state.labJob, labJobSort: state.labJobSort,
    labCardEl: state.labCardEl, labCardBoss: state.labCardBoss, labWtFilter: state.labWtFilter,
  };
}
let labSaveTimer = 0;
let lastLabStoreSig = '';
function labStoreSig() {
  try { return JSON.stringify(labStorePayload()); } catch (_) { return ''; }
}
function saveLabStore() {
  try {
    const sig = labStoreSig();
    localStorage.setItem(LAB_STORE_KEY, JSON.stringify(labStorePayload()));
    lastLabStoreSig = sig;
  } catch (_) { /* ignore */ }
}
// Save at most once per 350ms, and only when something actually changed.
function scheduleLabSave() {
  if (labSaveTimer || labStoreSig() === lastLabStoreSig) return;
  labSaveTimer = setTimeout(() => { labSaveTimer = 0; saveLabStore(); }, 350);
}
function loadLabMeasureLog() {
  try { return LabStore.sanitizeMeasureLog(JSON.parse(localStorage.getItem(LAB_MEASURE_KEY) || '[]')); }
  catch (_) { return []; }
}
function saveLabMeasureLog() {
  try { localStorage.setItem(LAB_MEASURE_KEY, JSON.stringify((state.labMeasureLog || []).slice(0, 100))); } catch (_) { /* ignore */ }
}
function loadLabFarmLog() {
  try { return LabFarm.sanitizeFarmLog(JSON.parse(localStorage.getItem(LAB_FARM_KEY) || '{}')); }
  catch (_) { return { version: 1, samples: [] }; }
}
function saveLabFarmLog() {
  try { localStorage.setItem(LAB_FARM_KEY, JSON.stringify(LabFarm.sanitizeFarmLog(state.labFarmLog))); } catch (_) { /* ignore */ }
}
(function restoreLabStore() {
  const s = loadLabStored();
  if (s.labCalc && typeof s.labCalc === 'object') {
    state.labCalc = LabStore.sanitizeLabCalc(s.labCalc, state.labCalc);
    state.labCalcAuto = true;
  }
  if (s.labCalcEdited) state.labCalcEdited = true;
  if (s.labCalib && typeof s.labCalib === 'object') state.labCalib = LabStore.sanitizeCalib(s.labCalib);
  if (s.labConsts && typeof s.labConsts === 'object') state.labConsts = LabConsts.sanitizeLabConsts(s.labConsts);
  if (s.labAb && typeof s.labAb === 'object') state.labAb = LabStore.sanitizeLabAb(s.labAb);
  if (typeof s.labTab === 'string' && LAB_TABS.some((t) => t[0] === s.labTab)) state.labTab = s.labTab;
  if (s.labBoardSteps && typeof s.labBoardSteps === 'object') state.labBoardSteps = LabStore.sanitizeBoardSteps(s.labBoardSteps, state.labBoardSteps);
  if (typeof s.labJob === 'string') state.labJob = s.labJob;
  if (s.labJobSort === 'lv') state.labJobSort = 'lv';
  if (typeof s.labCardEl === 'string') state.labCardEl = s.labCardEl;
  if (s.labCardBoss) state.labCardBoss = true;
  if (typeof s.labWtFilter === 'string') state.labWtFilter = s.labWtFilter;
})();
state.labMeasureLog = loadLabMeasureLog();
state.labFarmLog = loadLabFarmLog();
lastLabStoreSig = labStoreSig();

// รวมแท็บฟาร์มเข้ากับเศรษฐกิจ: ย้ายการ์ดเดิมทั้งก้อนโดยไม่แตะ id ภายใน
state.bossWatch = new Set(Array.isArray(state.alertSettings.bossWatch) ? state.alertSettings.bossWatch : []);
state.bossWatchNames = (state.alertSettings.bossWatchNames && typeof state.alertSettings.bossWatchNames === 'object') ? { ...state.alertSettings.bossWatchNames } : {};
function mergeFarmIntoEcon() {
  const farmPane = $('tab-farm');
  const econPane = $('tab-econ');
  if (!farmPane || !econPane) return;
  const section = document.createElement('div');
  section.className = 'econ-farm-section';
  section.innerHTML = '<div class="econ-section-hd"><b>ติดตามผลฟาร์ม</b><span>เลือกดูได้ 2 แบบ: จบรอบเมื่อขายของ หรือสรุปเป็นช่วงละ 10 นาที</span></div>';
  while (farmPane.firstChild) section.appendChild(farmPane.firstChild);
  econPane.appendChild(section);
  farmPane.remove();
}
mergeFarmIntoEcon();

function updateAlertBadge(count) {
  const n = Math.max(0, Number(count) || 0);
  const badge = $('alertTabBadge');
  const tab = $('navTabAlerts');
  if (badge) {
    badge.textContent = n > 99 ? '99+' : String(n);
    badge.classList.toggle('hidden', n === 0);
    badge.toggleAttribute('hidden', n === 0);
  }
  if (tab) tab.classList.toggle('has-alerts', n > 0);
}

function updateCombatView() {
  const view = state.combatView === 'elements' ? 'elements' : 'skills';
  for (const b of document.querySelectorAll('.combat-tab')) {
    const on = b.dataset.combat === view;
    b.classList.toggle('active', on);
    b.setAttribute('aria-selected', String(on));
  }
  $('combat-skills')?.classList.toggle('hidden', view !== 'skills');
  $('combat-elements')?.classList.toggle('hidden', view !== 'elements');
}

function loadAlertSettings() {
  try {
    const raw = JSON.parse(localStorage.getItem(ALERT_STORE_KEY) || '{}');
    const t = raw.thresholds || {};
    return {
            flash: raw.flash !== false,
      discord: raw.discord !== false,
      sound: raw.sound !== false,
      soundStyle: ALERT_SOUND_IDS.has(raw.soundStyle) ? raw.soundStyle : 'message',
      gameText: raw.gameText !== false,
      enabled: raw.enabled && typeof raw.enabled === 'object' ? { ...Object.fromEntries(ALERT_KEYS.map((k) => [k, raw.enabled[k] !== false])) } : Object.fromEntries(ALERT_KEYS.map((k) => [k, true])),
      thresholds: {
        weightPct: Number.isFinite(t.weightPct) ? t.weightPct : ALERT_DEFAULTS.weightPct,
        durPct: Number.isFinite(t.durPct) ? t.durPct : ALERT_DEFAULTS.durPct,
        afkMin: Number.isFinite(t.afkMin) ? t.afkMin : ALERT_DEFAULTS.afkMin,
        lvGap: Number.isFinite(t.lvGap) ? t.lvGap : ALERT_DEFAULTS.lvGap,
        potMin: Number.isFinite(t.potMin) ? t.potMin : ALERT_DEFAULTS.potMin,
      },
      bossWatch: Array.isArray(raw.bossWatch) ? raw.bossWatch.filter((k) => typeof k === 'string' && k).slice(0, 200) : [],
      bossWatchNames: (raw.bossWatchNames && typeof raw.bossWatchNames === 'object') ? Object.fromEntries(Object.entries(raw.bossWatchNames).filter(([k, v]) => typeof k === 'string' && k && typeof v === 'string' && v).slice(0, 200)) : {},
    };
  } catch (_) {
    return { flash: true, discord: true, sound: true, soundStyle: 'message', gameText: true, enabled: Object.fromEntries(ALERT_KEYS.map((k) => [k, true])), thresholds: { ...ALERT_DEFAULTS }, bossWatch: [], bossWatchNames: {} };
  }
}
function saveAlertSettings() {
  try {
    if (state.bossWatch) {
      state.alertSettings.bossWatch = [...state.bossWatch];
      state.alertSettings.bossWatchNames = { ...(state.bossWatchNames || {}) };
      for (const k of Object.keys(state.alertSettings.bossWatchNames)) if (!state.bossWatch.has(k)) delete state.alertSettings.bossWatchNames[k];
    }
    localStorage.setItem(ALERT_STORE_KEY, JSON.stringify(state.alertSettings));
  } catch (_) { /* ignore */ }
}
function bossTraceSend(message) {
  try { window.telemetryBridge?.send({ cmd: 'bossTrace', message }); } catch (_) {}
}
function alertBridge(key, title, body, cooldownMs = 5 * 60 * 1000, targetTabId) {
  const now = Date.now();
  if (now - (state.alertSentAt.get(key) || 0) < cooldownMs) {
    if (String(key).startsWith('bossspawn:')) bossTraceSend(`panel alertBridge STOP cooldown key=${key} retryInSec=${Math.round((cooldownMs - (now - (state.alertSentAt.get(key) || 0))) / 1000)}`);
    return;
  }
  state.alertSentAt.set(key, now);
  const alertTabId = (targetTabId === undefined || targetTabId === null) ? state.selectedTabId : targetTabId;
  if (String(key).startsWith('bossspawn:')) bossTraceSend(`panel alertBridge sent key=${key} sound=${state.alertSettings.sound !== false} style=${state.alertSettings.soundStyle || 'message'} gameText=${state.alertSettings.gameText !== false} tab=${alertTabId}`);
  try {
    window.telemetryBridge?.send({
      cmd: 'alert',
      title,
      body,
      flash: state.alertSettings.flash,
      discord: state.alertSettings.discord,
      sound: state.alertSettings.sound !== false,
      soundStyle: state.alertSettings.soundStyle || 'message',
      gameText: state.alertSettings.gameText !== false,
      tabId: alertTabId,
    });
  } catch (_) { /* ignore */ }
}
function alertPie(sources) {
  const rows = (sources || []).filter((x) => x && x.pct > 0);
  if (!rows.length) {
    // ไม่มีข้อมูลแหล่งดาเมจ — แสดงวงกลมว่าง + ข้อความ
    return `<div class="alert-death-pie alert-death-pie--empty" role="img" aria-label="ไม่พบแหล่งดาเมจ"></div>`;
  }
  const colors = ['#ff6b6b', '#f59e0b', '#a855f7', '#38bdf8', '#4ade80', '#f472b6'];
  let acc = 0;
  const stops = rows.map((x, i) => {
    const from = acc;
    acc = Math.min(100, acc + x.pct);
    return `${colors[i % colors.length]} ${from.toFixed(1)}% ${acc.toFixed(1)}%`;
  }).join(', ');
    const monImg = (mt) => { if (!mt) return ''; const art = monsterArtOf(mt); return MONSTER_IMAGE_IDS.has(art.id) ? `<img src="assets/m/${esc(art.id)}.webp" alt="" style="width:16px;height:16px;vertical-align:middle;margin-right:4px;${art.hue ? `filter:hue-rotate(${art.hue}deg);` : ''}" onerror="this.style.display='none'">` : ''; };
  return `<div class="alert-death-pie" style="background:conic-gradient(${stops})" role="img" aria-label="สัดส่วนแหล่งดาเมจที่ทำให้ตาย"></div>
    <div class="alert-death-legend">${rows.map((x, i) => `<span><i style="background:${colors[i % colors.length]}"></i>${monImg(x.mobType)}${esc(x.name)}${x.mobLv ? ` <small class="muted">Lv${x.mobLv}</small>` : ''}${x.element ? ` <small class="muted">${esc(x.element)}</small>` : ''}${x.skill && x.skill !== 'โจมตีปกติ' ? ` · ${esc(x.skill)}` : ''}${x.crits ? ` <small class="muted">${x.crits} crit</small>` : ''} <b>${x.pct.toFixed(0)}%</b><em>${fmtNum(x.dmg)}</em></span>`).join('')}</div>`;
}
function bossToastSeenFor(b, artId, toastMap, seenMap) {
  const toast = [b.finalKey, b.key, artId].map((k) => toastMap[k]).find(Boolean)
    || Object.values(toastMap).find((v) => v?.text && ((b.finalName && v.text.includes(b.finalName)) || (b.name && v.text.includes(b.name))))
    || null;
  const seen = [b.finalKey, b.key, artId].map((k) => seenMap[k]).find(Boolean)
    || Object.values(seenMap).find((v) => v?.name && (v.name === b.finalName || v.name === b.name))
    || null;
  return { toast, seen };
}
function syncBossOnlyWatch() {
  // โหมดบอสอย่างเดียวต้องทำงานทุกจอที่มีชุดติดตาม ไม่ใช่แค่จอที่แผงกำลังเลือกอยู่
  // ชุดติดตามเป็นชุดเดียวของแอป: ส่ง setBossOnly รายจอให้ทุกจอที่รู้จัก (state.tabs) เสมอ
  // ส่วนจอที่ยังไม่มีในรายการจอ host จะดูแลต่อจากชุดที่เคยส่งไปแล้ว (syncAllBossOnly ฝั่ง host)
  // มี summary อยู่หรือไม่ก็ยังส่งได้: ตอนเปิดแอปมาแบบปิดเทเลเมทรีตั้งแต่แรก จะไม่มี summary ของจออื่นเลย
  try {
    const bosses = (state.summary?.bossRace || state.summary?.bossRaceLite)?.bosses || [];
    const names = new Set();
    for (const b of bosses) {
      const artId = bossEncounterArt(b).id;
      if (!bossIsWatched(state.bossWatch, b, artId)) continue;
      const watchKey = bossWatchKey(b, artId) || b.key || '';
      if (watchKey) names.add(watchKey);
    }
    if (!names.size && state.bossWatch?.size) {
      for (const k of state.bossWatch) names.add(k);
    }
    const sorted = [...names].sort();
    const allTabs = (state.tabs || []).map((x) => x.tabId).filter((x) => Number.isFinite(x));
    // ไม่มีรายการจอเลย (เพิ่งเปิดแผง): อย่างน้อยส่งจอที่เลือก/จอแรกให้ host ตั้งชุดไว้ก่อน
    const targetTabs = allTabs.length ? [...new Set(allTabs)] : (Number.isFinite(state.selectedTabId) ? [state.selectedTabId] : []);
    if (!targetTabs.length && sorted.length) return;
    // ขั้น 2: แผงส่ง setBossOnly เฉพาะตอนค่าต่อจอเปลี่ยนเท่านั้น
    // การส่งคำสั่งซ้ำถึงตัวดักในเกม (เกมโหลดใหม่/คำสั่งแรกหลุด) เป็นหน้าที่ของตัวจับเวลาฝั่ง host
    if (!state._bossOnlySigBySlot) state._bossOnlySigBySlot = {};
    for (const tabId of targetTabs) {
      const tabInfo = (state.tabs || []).find((x) => x.tabId === tabId);
      const captureOn = tabInfo ? !!tabInfo.enabled : (tabId === state.selectedTabId ? !!state.summary?.enabled : false);
      const want = !captureOn && names.size > 0;
      const sig = `${tabId}|${want ? 1 : 0}|${want ? sorted.join(',') : ''}`;
      const prevSig = state._bossOnlySigBySlot[tabId];
      if (prevSig === sig) continue;
      state._bossOnlySigBySlot[tabId] = sig;
      try { window.telemetryBridge?.send({ cmd: 'bossTrace', message: `panel slotTab=${tabId} syncBossOnly want=${want} changed=${Boolean(prevSig)} captureOn=${captureOn} names=${want ? sorted.join(',') : 'none'} watchSize=${state.bossWatch?.size || 0} bosses=${bosses.length}` }); } catch (_) {}
      send({ cmd: 'setBossOnly', tabId, enabled: want, names: want ? sorted : [] });
    }
  } catch (_) { /* ignore */ }
}

function renderAlerts(s) {
  const ab = $('alertsBar');
  if (!ab) return;
  const h = s.hero || {};
  const k = s.kpis || {};
  const now = Date.now();
  const alerts = [];
  const who = `${h.name || 'ตัวละคร'} · ${s.map?.name || '-'}`;

    const th = state.alertSettings.thresholds || ALERT_DEFAULTS;
  if (Number(h.loadPct) >= th.weightPct) {
    alerts.push({ key: 'weight', cls: 'bad', icon: '⚖', text: `น้ำหนัก ${h.loadPct}% (≥${th.weightPct}%) — ของจะหลุด/เดินช้า`, title: `น้ำหนักเกิน ${th.weightPct}%`, discord: `น้ำหนัก ${h.loadPct}% — ควรขนของไปขาย` });
  }
  if (Number(h.minDur) <= th.durPct) {
    alerts.push({ key: 'dur', cls: 'bad', icon: '🔧', text: `ความทนทานเหลือ ${h.minDur}% (≤${th.durPct}%)`, title: `ของคงทนเหลือ ${th.durPct}%`, discord: `ความทนทานต่ำสุด ${h.minDur}% — ควรซ่อม` });
  }

  // ยอดตายต้องแยกตามแท็บ/ตัวละคร และเตือนเฉพาะการตายที่เพิ่งเกิด
  const deaths = Number(k.deaths) || 0;
  const alertAt = (ts) => Number(ts) > 0 && now - Number(ts) <= 20000 ? now : 0;
  const heroId = h.id || '';
  const seenDeath = state.deathSeen.get(state.selectedTabId);
  let deathRec;
  if (!seenDeath || seenDeath.id !== heroId) {
    deathRec = { id: heroId, deaths, at: alertAt(s.lastDeath?.atMs), dismissedAt: 0 };
    state.deathSeen.set(state.selectedTabId, deathRec);
  } else if (deaths !== seenDeath.deaths) {
    seenDeath.deaths = deaths;
    seenDeath.at = alertAt(s.lastDeath?.atMs);
    deathRec = seenDeath;
  } else {
    deathRec = seenDeath;
  }
  const hpEmpty = Number(h.maxHp) > 0 && Number(h.hp) <= 0;
  if (!deathRec.at && Number(h.dead) > 0 && hpEmpty && s.lastDeath) deathRec.at = now;
  if (deathRec.at && now - deathRec.at <= 5 * 60 * 1000 && deathRec.at > deathRec.dismissedAt) {
    const d0 = s.lastDeath || {};
    alerts.push({ key: 'death', cls: 'bad', rich: true, deathAt: deathRec.at, title: 'ตัวละครตาย', discord: d0.topName ? `ตายเพราะ ${d0.topName}${d0.topSkill && d0.topSkill !== 'โจมตีปกติ' ? ` (${d0.topSkill})` : ''} · ${fmtNum(d0.total)} ดาเมจ` : 'ตัวละครตาย (ไม่พบแหล่งดาเมจ)' });
  }

  // ปาร์ตี้หลุด: เทียบรายชื่อสมาชิกเดิมกับปัจจุบันในแมพ/แท็บเดียวกัน
  const partyIds = new Set(Array.isArray(h.partyMemberIds) ? h.partyMemberIds : []);
  if (h.id) partyIds.add(h.id);
  const sameContext = state.alertPrev.tabId === state.selectedTabId && state.alertPrev.mapId === (s.map?.id || '');
  if (sameContext && state.alertPrev.party.size > partyIds.size && partyIds.size >= 1) {
    const lost = [...state.alertPrev.party.entries()].filter(([id]) => !partyIds.has(id)).map(([, name]) => name);
    if (lost.length) state.partyLeft = { at: now, names: lost };
  }
  const names = new Map();
  for (const m of (s.party?.members || [])) if (m && m.id) names.set(m.id, m.name || m.id);
  for (const id of partyIds) if (!names.has(id)) names.set(id, id === h.id ? (h.name || 'คุณ') : String(id).slice(0, 8));
  state.alertPrev = { tabId: state.selectedTabId, mapId: s.map?.id || '', party: names, deaths };
  if (state.partyLeft && now - state.partyLeft.at <= 2 * 60 * 1000) {
    alerts.push({ key: 'party', cls: 'warn', icon: '👥', text: `หลุดปาร์ตี้: ${state.partyLeft.names.join(', ')}`, title: 'หลุดปาร์ตี้', discord: `สมาชิกหลุด: ${state.partyLeft.names.join(', ')}` });
  }

  const tab = state.tabs.find((t) => t.tabId === state.selectedTabId);
  if (tab && tab.enabled && tab.connected === false) {
    alerts.push({ key: 'offline', cls: 'bad', icon: '🔌', text: 'ออฟไลน์ — จอเกมขาดการเชื่อมต่อ', title: 'ออฟไลน์', discord: 'จอเกมขาดการเชื่อมต่อ' });
  }

  const mapName = s.map?.name || '';
  const isCamp = !!s.map?.camp || /ค่าย|แคมป์|camp/i.test(mapName) || /camp/i.test(s.map?.id || '');
  const idleFrom = Math.max(Number(s.mapEnteredAt) || 0, Number(s.lastCombatAt) || 0, Number(s.startedAt) || 0, 0) || now;
  const idleMs = Math.max(0, now - idleFrom);
    if (isCamp && idleMs >= th.afkMin * 60 * 1000) {
    alerts.push({ key: 'afk', cls: 'warn', icon: '💤', text: `AFK ที่ ${mapName} ${Math.floor(idleMs / 60000)} นาที (≥${th.afkMin})`, title: 'AFK ที่ค่ายไฟ', discord: `ไม่ต่อสู้ที่ ${mapName} มา ${Math.floor(idleMs / 60000)} นาที` });
  }

  if (Math.abs(Number(s.map?.lvGap) || 0) > th.lvGap) {
    const gap = Number(s.map.lvGap) || 0;
    alerts.push({ key: 'lvgap', cls: 'warn', icon: '⚠', title: 'เลเวลต่างจากมอน', text: `เลเวลต่างจากมอน ${gap > 0 ? '+' : ''}${gap} เกิน ±${th.lvGap}`, discord: `เลเวลต่างจากมอน ${gap} (เกิน ±${th.lvGap})` });
  }
  const ec = s.econ || {};
  if (Number.isFinite(Number(ec.hpPotEtaMin)) && ec.hpPotEtaMin != null && ec.hpPotEtaMin < th.potMin) alerts.push({ key: 'hppot', cls: 'bad', icon: '🧪', title: 'ยา HP เหลือน้อย', text: `ยา HP เหลือ ~${ec.hpPotEtaMin.toFixed(0)} นาที (<${th.potMin})`, discord: `ยา HP เหลือ ~${ec.hpPotEtaMin.toFixed(0)} นาที` });
  if (Number.isFinite(Number(ec.spPotEtaMin)) && ec.spPotEtaMin != null && ec.spPotEtaMin < th.potMin) alerts.push({ key: 'sppot', cls: 'warn', icon: '💧', title: 'ยา SP เหลือน้อย', text: `ยา SP เหลือ ~${ec.spPotEtaMin.toFixed(0)} นาที (<${th.potMin})`, discord: `ยา SP เหลือ ~${ec.spPotEtaMin.toFixed(0)} นาที` });
  if (s.map?.partyThread) alerts.push({ key: 'thread', cls: 'good', icon: '🧶', title: 'ด้ายทำงาน', text: 'ด้ายเชิดทำงาน (+5% Drop/Regen)', discord: 'ด้ายเชิดทำงาน (+5% Drop/Regen)' });

  // บอสที่ผู้ใช้เลือกติดตาม เตือนครั้งเดียวตอนเกิด: ขอบ ไม่เกิด→เกิด รายตัวบอส
  // ครั้งแรกที่เห็นบอสเกิดอยู่แล้วให้จำสถานะไว้ ไม่เตือนย้อนหลัง (bossSpawnPrev อยู่ใน state เริ่มต้นเสมอ)
  const bossAlertEnabled = state.alertSettings.enabled?.bossspawn !== false;
  if (state.bossWatch?.size) {
    const race = s.bossRace || s.bossRaceLite || {};
    const seenMap = race.bossSeen || {};
    const toastMap = race.bossToast || {};
    const roundMinutes = Number(race.roundMinutes) || 30;
    const watchedNow = new Set();
    for (const b of race.bosses || []) {
      const artId = bossEncounterArt(b).id;
      if (!bossIsWatched(state.bossWatch, b, artId)) continue;
      const watchKey = bossWatchKey(b, artId) || b.key || '';
      if (!watchKey) continue;
      watchedNow.add(watchKey);
      const { toast, seen } = bossToastSeenFor(b, artId, toastMap, seenMap);
      const spawned = bossIsSpawned(b, toast, seen, now, roundMinutes);
      // ตัวตรวจขอบร่วมกับ host (lib/boss-watch.js): เตือนเฉพาะเปลี่ยนไม่เกิด -> เกิด
      // ครั้งแรกที่เห็นว่าเกิดอยู่แล้วไม่เตือนย้อนหลัง (แผงไม่ใส่หน้าต่าง 2 นาทีแบบ host)
      if (!bossEdgeNewlySpawned(state.bossSpawnPrev, watchKey, spawned, b, now)) continue;
      if (!bossAlertEnabled) continue;
      const name = bossWatchName(b);
      const where = b.mapName || toast?.destMap || (Array.isArray(toast?.mapNames) && toast.mapNames.length ? toast.mapNames[toast.mapNames.length - 1] : '') || (seen?.alive ? (s.map?.name || '') : '') || 'ยังไม่ทราบแมพ';
      alerts.push({ key: 'bossspawn', bridgeKey: `bossspawn:${watchKey}`, cls: 'good', icon: '🐉', text: `${name} เกิดแล้ว · ${where}`, title: `บอสเกิด: ${name}`, discord: `${name} เกิดแล้วที่ ${where}` });
    }
    // บอสที่เลิกติดตาม/หายจากตาราง: ทิ้งสถานะขอบไว้ กันสถานะค้างโตไม่จบและกันเตือนซ้ำตอนติดตามใหม่
    for (const k of [...state.bossSpawnPrev.keys()]) if (!watchedNow.has(k)) state.bossSpawnPrev.delete(k);
  }

  const notifyKeys = new Set(ALERT_KEYS.filter((k) => state.alertSettings.enabled?.[k] !== false));
  for (const a of alerts) {
    if (notifyKeys.has(a.key) && !state.alertActive.has(a.bridgeKey || a.key)) alertBridge(a.bridgeKey || a.key, a.title || 'แจ้งเตือน NightCamp', `${who}\n${a.discord || a.text || ''}`);
  }
  state.alertActive = new Set(alerts.filter((a) => notifyKeys.has(a.key)).map((a) => a.bridgeKey || a.key));
  updateAlertBadge(alerts.length);
  const countLabel = $('alertsCountLabel');
  if (countLabel) countLabel.textContent = `${alerts.length} รายการ`;

  if (!alerts.length) {
    ab.classList.add('hidden');
    ab.innerHTML = '';
    $('alertsEmpty')?.classList.remove('hidden');
    return;
  }
  ab.classList.remove('hidden');
  $('alertsEmpty')?.classList.add('hidden');
  ab.classList.toggle('is-flashing', !!state.alertSettings.flash && alerts.some((a) => notifyKeys.has(a.key)));
  // ปุ่มกระพริบ/Discord ย้ายไปอยู่ในการตั้งค่าการเตือน เพื่อกดได้แม้ยังไม่มีการเตือน
  const severityRank = { bad: 0, warn: 1, good: 2 };
  const orderedAlerts = [...alerts].sort((a, b) => (severityRank[a.cls] ?? 3) - (severityRank[b.cls] ?? 3));
  ab.innerHTML = `<div class="alerts-list">${orderedAlerts.map((a) => {
      if (a.key === 'death') {
                const d = a.deathAt ? (s.lastDeath || {}) : {};
        const top = d.topName || 'ไม่ทราบสาเหตุ';
        const skill = d.topSkill && d.topSkill !== 'โจมตีปกติ' ? ` สกิล ${esc(d.topSkill)}` : '';
        const expl = (d.sources && d.sources.length)
          ? `ตายเพราะ <b>${esc(top)}</b>${skill} · โดนรวม ${fmtNum(d.total)} ดาเมจ ใน ${d.windowSec || 15} วิสุดท้าย`
          : 'ตายแต่ไม่พบข้อมูลแหล่งดาเมจ (อาจเป็นดาเมจต่อเนื่อง/สิ่งแวดล้อม)';
        const meta = [
          d.mapName ? `📍 ${esc(d.mapName)}` : '',
          d.deathCount ? `💀 ตายครั้งที่ ${d.deathCount}` : '',
          d.crits ? `💥 ${d.crits} crit` : '',
          d.misses ? `🛡 ${d.misses} miss` : '',
          d.dodges ? `💨 ${d.dodges} dodge` : '',
        ].filter(Boolean).join(' · ');
        return `<div class="alert-card alert-card--bad alert-card--death">
          <div class="alert-card-hd"><span>💀 ตัวละครตาย</span><button type="button" class="alert-dismiss" data-alert-dismiss="death" aria-label="ปิด">✕</button></div>
          ${meta ? `<div class="alert-death-meta">${meta}</div>` : ''}
          <div class="alert-death-body">${alertPie(d.sources)}<div class="alert-death-expl">${expl}</div></div>
        </div>`;
      }
      const levelLabel = a.cls === 'bad' ? 'ด่วน' : a.cls === 'warn' ? 'ระวัง' : 'ข่าวดี';
      return `<div class="alert-row alert-row--${esc(a.cls || 'warn')}">
        <span class="alert-row-icon" aria-hidden="true">${esc(a.icon || '⚠')}</span>
        <span class="alert-row-body">
          <span class="alert-row-level">${esc(levelLabel)} · เตือน</span>
          <span class="alert-row-text">${esc(a.text)}</span>
        </span>
      </div>`;
    }).join('')}</div>`;
}

const ALERT_INFO = [
  { icon: '⚖', key: 'weight', name: 'น้ำหนักเกิน', cond: (t) => `≥ ${t.weightPct}%` },
  { icon: '🔧', key: 'dur', name: 'ความทนทานต่ำ', cond: (t) => `≤ ${t.durPct}%` },
  { icon: '💀', key: 'death', name: 'ตัวละครตาย', cond: () => 'เมื่อตาย' },
  { icon: '👥', key: 'party', name: 'หลุดปาร์ตี้', cond: () => 'สมาชิกหาย' },
  { icon: '🔌', key: 'offline', name: 'ออฟไลน์', cond: () => 'จอเกมขาดการเชื่อมต่อ' },
  { icon: '💤', key: 'afk', name: 'AFK ที่ค่าย', cond: (t) => `≥ ${t.afkMin} นาที` },
  { icon: '⚠', key: 'lvgap', name: 'เลเวลต่างจากมอน', cond: (t) => `> ±${t.lvGap}` },
  { icon: '🧪', key: 'hppot', name: 'ยา HP เหลือน้อย', cond: (t) => `< ${t.potMin} นาที` },
  { icon: '💧', key: 'sppot', name: 'ยา SP เหลือน้อย', cond: (t) => `< ${t.potMin} นาที` },
  { icon: '🐉', key: 'bossspawn', name: 'บอสที่เลือกเกิด', cond: () => 'เมื่อบอสที่เลือกเกิด' },
  { icon: '🧶', key: 'thread', name: 'ด้ายเชิดทำงาน', cond: () => 'เมื่อด้ายทำงาน' },
];


// Unified threshold mapping: which threshold key each alert type uses
const ALERT_THRESHOLD_KEY = {
  weight: 'weightPct', dur: 'durPct', afk: 'afkMin', lvgap: 'lvGap',
  hppot: 'potMin', sppot: 'potMin',
};
const THRESHOLD_META = {
  weightPct: { label: 'น้ำหนักเกิน (%)', min: 50, max: 100, step: 5, unit: '%' },
  durPct: { label: 'ความทนทานต่ำ (%)', min: 5, max: 50, step: 5, unit: '%' },
  afkMin: { label: 'AFK (นาที)', min: 1, max: 60, step: 1, unit: 'นาที' },
  lvGap: { label: 'เลเวลต่าง (±)', min: 1, max: 10, step: 1, unit: 'เลเวล' },
  potMin: { label: 'ยาเหลือน้อย (นาที)', min: 5, max: 60, step: 5, unit: 'นาที' },
};

// ขณะกำลังใช้ select ช่องเลือกเสียง หรือกำลังพิมพ์ช่องเลขในหน้าตั้งค่า ห้ามวาดใหม่ทับ (summary มาทุก 500ms จะลบค่าที่พิมพ์/ยุบรายการที่เปิดอยู่)
function alertsSettingsEditing() {
  const el = document.activeElement;
  if (!el || !el.dataset) return false;
  return el.dataset.alertSoundStyle !== undefined || el.dataset.alertTh !== undefined;
}

function renderAlertsSettings() {
  if (alertsSettingsEditing()) return;
  const el = $('alertsSettingsBody');
  if (!el) return;
  const t = state.alertSettings.thresholds || ALERT_DEFAULTS;
  const enabled = state.alertSettings.enabled || {};
  const grouped = [
    { title: 'ต้องหยุดหรือกลับมาดูเดี๋ยวนี้', keys: ['death', 'offline', 'party'] },
    { title: 'ของใกล้เสียหรือหมด', keys: ['weight', 'dur', 'hppot', 'sppot'] },
    { title: 'เช็กตัวละครและเวลา', keys: ['afk', 'lvgap', 'thread'] },
    { title: 'บอส', keys: ['bossspawn'] },
  ];
  const byKey = new Map(ALERT_INFO.map((a) => [a.key, a]));
  const rows = grouped.map((group) => {
    const items = group.keys.map((k) => byKey.get(k)).filter(Boolean);
    const rowsForGroup = items.map((a) => {
    const thKey = ALERT_THRESHOLD_KEY[a.key];
    const meta = thKey ? THRESHOLD_META[thKey] : null;
    const thresholdInput = meta
      ? `<input type="number" class="alert-th-input" min="${meta.min}" max="${meta.max}" step="${meta.step}" value="${t[thKey]}" data-alert-th="${thKey}" title="${esc(meta.label)}" aria-label="${esc(meta.label)}">`
      : '';
    const thresholdLabel = meta ? `<span class="alert-th-unit">${esc(meta.unit)}</span>` : '';
    const condText = a.cond(t);
    return `
      <div class="alerts-setting-row alerts-setting-row--unified ${enabled[a.key] === false ? 'is-disabled' : ''}">
        <span class="alerts-setting-icon" aria-hidden="true">${esc(a.icon)}</span>
        <span class="alerts-setting-main">
          <label class="alerts-setting-name" for="alertEnable-${esc(a.key)}">${esc(a.name)}</label>
          <span class="alerts-setting-cond">${esc(condText)}</span>
        </span>
        <div class="alerts-setting-controls">
          ${thresholdInput}${thresholdLabel}
          <label class="alert-toggle-switch" title="เปิด/ปิดการเตือน: ${esc(a.name)}">
            <input type="checkbox" id="alertEnable-${esc(a.key)}" data-alert-enable="${a.key}" ${enabled[a.key] !== false ? 'checked' : ''} aria-label="เปิดการเตือน ${esc(a.name)}">
            <span class="alert-toggle-knob"></span>
          </label>
        </div>
      </div>
    `;
    }).join('');
    return `<section class="alerts-topic-group" aria-label="${esc(group.title)}"><h3 class="alerts-topic-title">${esc(group.title)}</h3>${rowsForGroup}</section>`;
  }).join('');
  const masterRow = (key, icon, name, hint) => `
      <div class="alerts-setting-row alerts-setting-row--unified">
        <span class="alerts-setting-icon" aria-hidden="true">${esc(icon)}</span>
        <span class="alerts-setting-main">
          <label class="alerts-setting-name" for="alertMaster-${esc(key)}">${esc(name)}</label>
          <span class="alerts-setting-cond">${esc(hint)}</span>
        </span>
        <div class="alerts-setting-controls">
          <label class="alert-toggle-switch" title="เปิด/ปิด">
            <input type="checkbox" id="alertMaster-${esc(key)}" data-alert-master="${key}" ${state.alertSettings[key] ? 'checked' : ''} aria-label="เปิดช่องทาง ${esc(name)}">
            <span class="alert-toggle-knob"></span>
          </label>
        </div>
      </div>`;
  const watchGroup = state.bossWatch?.size ? `
    <div class="alerts-setting-group">
      <h3 class="alerts-setting-group-title">บอสที่ติดตามอยู่</h3>
      <div class="boss-watch-chips">${[...state.bossWatch].sort().map((k) => { const label = state.bossWatchNames?.[k] || k; return `<span class="boss-watch-chip">${esc(label)}<button type="button" data-boss-unwatch="${esc(k)}" aria-label="เลิกติดตาม ${esc(label)}">×</button></span>`; }).join('')}</div>
    </div>` : '';
  el.innerHTML = `${rows}${watchGroup}`;
  const channelsEl = $('alertsChannelsBody');
  if (channelsEl) {
    channelsEl.innerHTML = `
    <div class="alerts-setting-group">
      <h3 class="alerts-setting-group-title">เสียงและข้อความจะไปทางไหน</h3>
      ${masterRow('flash', '🔔', 'กระพริบและแจ้งเตือนในเครื่อง', 'หน้าต่างกระพริบและมีการแจ้งเตือนจากเครื่อง')}
      ${masterRow('discord', '💬', 'Discord', 'ส่งข้อความเข้า Discord')}
      ${masterRow('sound', '🔊', 'เสียงเตือน', 'เลือกแบบได้ด้านล่าง')}
      <div class="alerts-sound-picker ${state.alertSettings.sound === false ? 'is-disabled' : ''}" role="group" aria-label="แบบเสียงเตือน">
        <label class="alerts-setting-name" for="alertSoundStyle">แบบเสียง</label>
        <select id="alertSoundStyle" class="alert-sound-select" data-alert-sound-style ${state.alertSettings.sound === false ? 'disabled' : ''} aria-label="แบบเสียงเตือน">
          ${ALERT_SOUND_STYLES.map((s) => `<option value="${esc(s.id)}" ${(state.alertSettings.soundStyle || 'message') === s.id ? 'selected' : ''}>${esc(s.name)} — ${esc(s.hint)}</option>`).join('')}
        </select>
        <button type="button" class="alert-sound-preview" data-alert-sound-preview="1" ${state.alertSettings.sound === false ? 'disabled' : ''}>ฟังเสียงนี้</button>
      </div>
      ${masterRow('gameText', '🖥', 'ข้อความบนหัวจอเกม', 'เห็นข้อความตรงหัวจอที่เลือก')}
      <button type="button" class="alert-test-btn" data-alert-test="1">ทดสอบเสียงและข้อความบนหัวจอ</button>
    </div>`;
  }
}

document.addEventListener('change', (e) => {
  const master = e.target.closest?.('[data-alert-master]');
  if (master) {
    const key = master.dataset.alertMaster;
    if (key === 'flash' || key === 'discord' || key === 'sound' || key === 'gameText') {
      state.alertSettings[key] = master.checked;
      saveAlertSettings();
      renderAlertsSettings();
      if (state.summary) renderAlerts(state.summary);
    }
    return;
  }
  const soundStyle = e.target.closest?.('[data-alert-sound-style]');
  if (soundStyle) {
    if (ALERT_SOUND_IDS.has(soundStyle.value)) {
      state.alertSettings.soundStyle = soundStyle.value;
      saveAlertSettings();
    }
    return;
  }
  const toggle = e.target.closest?.('[data-alert-enable]');
  if (toggle) {
    const key = toggle.dataset.alertEnable;
    if (!state.alertSettings.enabled) state.alertSettings.enabled = Object.fromEntries(ALERT_KEYS.map((k) => [k, true]));
    state.alertSettings.enabled[key] = toggle.checked;
    saveAlertSettings();
    if (state.summary) renderAlerts(state.summary);
    return;
  }
  const input = e.target.closest?.('[data-alert-th]');
  if (!input) return;
  const key = input.dataset.alertTh;
  const val = Number(input.value);
  if (!Number.isFinite(val)) return;
  if (!state.alertSettings.thresholds) state.alertSettings.thresholds = { ...ALERT_DEFAULTS };
  state.alertSettings.thresholds[key] = val;
  saveAlertSettings();
  if (state.summary) renderAlerts(state.summary);
});

document.addEventListener('click', (e) => {
  const soundPreview = e.target.closest?.('[data-alert-sound-preview]');
  if (soundPreview) {
    try {
      window.telemetryBridge?.send({
        cmd: 'alertTest',
        sound: true,
        soundStyle: state.alertSettings.soundStyle || 'message',
        gameText: false,
        previewOnly: true,
        tabId: state.selectedTabId,
      });
    } catch (_) { /* ignore */ }
    return;
  }
  const testBtn = e.target.closest?.('[data-alert-test]');
  if (testBtn) {
    try {
      window.telemetryBridge?.send({
        cmd: 'alertTest',
        sound: state.alertSettings.sound !== false,
        soundStyle: state.alertSettings.soundStyle || 'message',
        gameText: state.alertSettings.gameText !== false,
        tabId: state.selectedTabId,
      });
    } catch (_) { /* ignore */ }
    return;
  }
  const unwatch = e.target.closest?.('[data-boss-unwatch]');
  if (unwatch) {
    state.bossWatch.delete(unwatch.dataset.bossUnwatch);
    if (state.bossWatchNames) delete state.bossWatchNames[unwatch.dataset.bossUnwatch];
    saveAlertSettings();
    syncBossOnlyWatch();
    renderAlertsSettings();
    if (state.summary) renderSafely();
    return;
  }
  const dismiss = e.target.closest?.('[data-alert-dismiss]');
  if (dismiss) {
    if (dismiss.dataset.alertDismiss === 'death') { const rec = state.deathSeen.get(state.selectedTabId); if (rec) rec.dismissedAt = rec.at || Date.now(); }
    if (state.summary) renderAlerts(state.summary);
  }
});

function scheduleRender() {
  if (state.rafId) return;
  if (document.hidden) {
    // When hidden (minimized), rAF won't fire; use setTimeout to keep alerts working
    state.rafId = setTimeout(() => {
      state.rafId = 0;
      try { renderAlerts(state.summary); } catch (_) { /* ignore */ }
    }, 100);
    return;
  }
  state.rafId = requestAnimationFrame(() => {
    state.rafId = 0;
    renderSafely(false);
  });
}

if (isPopout) {
  $('btnPopout')?.classList.add('hidden');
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
      if (msg.farm) state.farm = msg.farm;
      renderCaptureControls();
      // migrate old localStorage laps once
      try {
        const raw = localStorage.getItem(FARM_STORAGE_KEY);
        const arr = raw ? (JSON.parse(raw) || []) : [];
        if (Array.isArray(arr) && arr.length && (!state.farm || !state.farm.laps || !state.farm.laps.length)) {
          send({ cmd: 'farmImport', laps: arr });
        }
      } catch (e) {}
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
      if (state.summary && state.summary.hero && !state.labCalcAuto && !state.labCalcEdited) {
        state.labCalcAuto = true;
        state.labCalc = labBuildFromSummary(state.summary, state.labCalc);
      }
      recordLabFarmSample(false);
      syncBossOnlyWatch();
      refreshOpenBossMapPicker();
      scheduleRender();
    } else if (msg.type === 'bossOnlyAlert') {
      const tabId = Number(msg.tabId);
      const traceBoss = (why) => { try { window.telemetryBridge?.send({ cmd: 'bossTrace', message: `panel bossOnlyAlert ${why} tab=${tabId} selected=${state.selectedTabId} key=${msg.key || ''}` }); } catch (_) {} };
      if (state.alertSettings.enabled?.bossspawn === false) { traceBoss('STOP bossspawn disabled'); return; }
      // บอสเกิดคนละจอกับที่กำลังดูอยู่ก็ต้องเตือน: ส่งเสียง/ข้อความหัวจอไปจอที่บอสเกิดนั้นเลย ไม่ทิ้งเพราะดูคนละจอ
      const alertTabId = Number.isFinite(tabId) ? tabId : state.selectedTabId;
      traceBoss(alertTabId !== state.selectedTabId ? 'received other tab (alert anyway)' : 'received');
      const key = typeof msg.key === 'string' && msg.key ? msg.key : 'boss';
      const title = typeof msg.title === 'string' && msg.title.trim() ? msg.title.trim() : 'บอสเกิด';
      const body = typeof msg.body === 'string' && msg.body.trim() ? msg.body.trim() : title;
      const who = alertTabId === state.selectedTabId ? `${state.summary?.hero?.name || 'ตัวละคร'} · ${state.summary?.map?.name || '-'}` : `จอ ${alertTabId + 1}`;
      alertBridge(`bossspawn:${alertTabId}:${key}`, title, `${who}\n${body}`, undefined, alertTabId);
    } else if (msg.type === 'farm') {
      if (msg.slotId !== null && msg.slotId !== undefined && msg.slotId !== state.selectedTabId) return;
      if (msg.farm) state.farm = msg.farm;
      if (state.activeTab === 'econ') renderFarm();
    } else if (msg.type === 'captureError') {
      state.captureError = msg.message || 'ไม่สามารถเชื่อมต่อแท็บเกมได้ กรุณารีเฟรชหน้าเกม (F5)';
      renderCaptureControls();
    } else if (msg.type === 'exportResult') {
      triggerDownload(msg.filename, msg.data, msg.format === 'csv' ? 'text/csv;charset=utf-8' : 'application/json;charset=utf-8');
        } else if (msg.type === 'bossMaps') {
      handleBossMaps(msg);
    } else if (msg.type === 'labBuild') {
      handleLabBuild(msg.pack, msg.tabId, !!msg.auto);
    } else if (msg.type === 'lab:data') {
      handleLabData(msg.data || {});
    }
  });
  port.onDisconnect.addListener(() => {
    state.port = null;
    setTimeout(connect, 1000);
  });
  port.postMessage({ cmd: 'init', preferTabId, activeTab: state.activeTab, visible: !document.hidden });
  // ส่งชุดบอสที่ติดตามค้างไว้ให้ host ทันทีตอนเชื่อมต่อ: ตอนปิดเทเลเมทรีตั้งแต่เริ่มแอปจะไม่มี summary ให้พึ่งรอบแรก
  syncBossOnlyWatch();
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
  const sig = JSON.stringify(tabs.map((t) => [t.tabId, t.heroName, t.lv, t.mapName, t.channelId, t.connected, t.enabled, t.autoStopped, t.helperEnabled, t.helperRunning]));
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
const emptyStartButtons = [...document.querySelectorAll('[data-empty-start]')];
for (const el of emptyStartButtons) el.addEventListener('click', toggleCapture);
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
// ปุ่มปิดจริง (เฉพาะ popout mode)
if (isPopout) {
  const closeBtn = $('btnCloseWindow');
  if (closeBtn) {
    closeBtn.style.display = '';
    closeBtn.addEventListener('click', () => {
      try { window.telemetryBridge?.closeWindow?.(); } catch { /* ignore */ }
    });
  }
}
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

function activateNavGroup(group) {
  state.navGroup = group;
  for (const btn of $('navGroupTabs')?.querySelectorAll('.nav-group-tab') || []) {
    const active = btn.dataset.navGroup === group;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', String(active));
  }
}

function closeNavMenu() {
  state.navOpenGroup = '';
  for (const btn of $('navGroupTabs')?.querySelectorAll('.nav-group-tab') || []) btn.setAttribute('aria-expanded', 'false');
  for (const pages of $('navTabs')?.querySelectorAll('.nav-page-group') || []) pages.classList.add('hidden');
}

$('navGroupTabs').addEventListener('click', (e) => {
  const btn = e.target.closest('.nav-group-tab');
  if (!btn) return;
  const group = btn.dataset.navGroup;
  const pageGroup = $('navTabs').querySelector(`.nav-page-group[data-nav-pages="${group}"]`);
  const pages = Array.from(pageGroup?.querySelectorAll('.nav-tab') || []);
  if (pages.length === 1) {
    pages[0].click();
    return;
  }
  if (state.navOpenGroup === group) {
    closeNavMenu();
    return;
  }
  closeNavMenu();
  state.navOpenGroup = group;
  btn.setAttribute('aria-expanded', 'true');
  pageGroup?.classList.remove('hidden');
  if (pageGroup) {
    const navRect = $('navTabs').getBoundingClientRect();
    const buttonRect = btn.getBoundingClientRect();
    const desiredLeft = buttonRect.left - navRect.left;
    const maxLeft = Math.max(0, navRect.width - pageGroup.getBoundingClientRect().width);
    pageGroup.style.left = `${Math.max(0, Math.min(desiredLeft, maxLeft))}px`;
    pageGroup.querySelector('.nav-tab')?.focus();
  }
});

$('navTabs').addEventListener('click', (e) => {
  const btn = e.target.closest('.nav-tab');
  if (!btn) return;
  const pageGroup = btn.closest('.nav-page-group');
  const groupButton = pageGroup?.dataset.navPages
    ? $('navGroupTabs').querySelector(`[data-nav-group="${pageGroup.dataset.navPages}"]`)
    : null;
  closeNavMenu();
  if (pageGroup?.dataset.navPages) activateNavGroup(pageGroup.dataset.navPages);
  state.activeTab = btn.dataset.tab;
  if (pageGroup?.dataset.navPages) state.navLastPages[pageGroup.dataset.navPages] = state.activeTab;
  for (const b of ($('navTabs')?.querySelectorAll('.nav-tab') || [])) b.classList.toggle('active', b === btn);
  for (const p of document.querySelectorAll('.tab-pane')) p.classList.toggle('active', p.id === 'tab-' + state.activeTab);
  for (const tab of ($('navTabs')?.querySelectorAll('.nav-tab') || [])) tab.setAttribute('aria-selected', String(tab === btn));
  groupButton?.focus();
  updateCombatView();
  send({ cmd: 'setActiveTab', activeTab: state.activeTab });
  renderSafely();
});

document.addEventListener('click', (e) => {
  if (state.navOpenGroup && !e.target.closest('#navTabs')) closeNavMenu();
});
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || !state.navOpenGroup) return;
  const openButton = $('navGroupTabs').querySelector(`[data-nav-group="${state.navOpenGroup}"]`);
  closeNavMenu();
  openButton?.focus();
});

$('overviewNextStep').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-overview-route]');
  if (!btn) return;
  $('navTabs').querySelector(`[data-tab="${btn.dataset.overviewRoute}"]`)?.click();
});

$('sparkRangeSeg').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-spark-range]');
  if (!btn) return;
  state.sparkRangeSeconds = Number(btn.dataset.sparkRange) === 60 ? 60 : 120;
  for (const option of $('sparkRangeSeg').querySelectorAll('[data-spark-range]')) {
    const active = option === btn;
    option.classList.toggle('active', active);
    option.setAttribute('aria-pressed', String(active));
  }
  $('sparkRangeLabel').textContent = `(${state.sparkRangeSeconds} วิล่าสุด)`;
  const points = state.summary?.sparkline || [];
  drawSparkline(points.slice(-state.sparkRangeSeconds));
});

$('tab-combat').addEventListener('click', (e) => {
  const btn = e.target.closest('.combat-tab');
  if (!btn || !btn.dataset.combat) return;
  state.combatView = btn.dataset.combat;
  updateCombatView();
  renderSafely();
});

$('labExport').addEventListener('click', () => {
  const btn = $('labExport');
  btn.disabled = true;
  btn.textContent = 'กำลังส่งบิลด์...';
  send({ cmd: 'exportBuild', tabId: state.selectedTabId });
  setTimeout(() => { btn.disabled = false; btn.textContent = 'ส่งบิลด์จอนี้เข้า Lab'; }, 2500);
});

$('labContainer').addEventListener('click', (e) => {
  const itemEl = e.target.closest('[data-item-id]');
  if (itemEl) {
    state.labItemDetail = state.labItemDetail === itemEl.dataset.itemId ? null : itemEl.dataset.itemId;
    renderLab();
    return;
  }
  if (e.target.classList && e.target.classList.contains('lab-sim-modal')) {
    state.labSimOpen = null;
    state.labSimQuery = ''; state.labSimFilter = '';
    renderLab();
    return;
  }
  const btn = e.target.closest('[data-lab-action]');
  if (!btn) return;
  const action = btn.dataset.labAction;
  if (action === 'closeItem') { state.labItemDetail = null; renderLab(); return; }
  if (action === 'save') $('btnSaveRun')?.click();
  else if (action === 'compare') $('navTabs').querySelector('[data-tab="compare"]')?.click();
  else if (action === 'start') toggleCapture();
    else if (action === 'export') $('labExport')?.click();
  else if (action === 'labTab') {
    state.labTab = btn.dataset.tab === 'sim' ? 'equip' : (btn.dataset.tab || 'build');
    state.labItemDetail = null;
    state.labSimOpen = null;
    state.labSimQuery = ''; state.labSimFilter = '';
    renderLab();
  }
  else if (action === 'applyUpgrade') {
    const kind = btn.dataset.kind || '';
    const value = btn.dataset.value || '';
    if (!value) return;
    const next = Object.assign({}, state.labCalc || {});
    if (kind === 'weapon') { next.weaponName = value; next.weaponAtk = 0; next.weaponMatk = 0; }
    else if (kind === 'rune') { next.runeId = value; next.runeTier = Math.max(0, Math.min(2, Number(btn.dataset.tier) || 0)); }
    else if (kind === 'skill') { next.skillId = value; }
    else return;
    state.labCalc = next;
    state.labCalcEdited = true;
    renderLab();
    send({ cmd: 'toast:inline', message: kind === 'weapon' ? 'เปลี่ยนอาวุธในเครื่องคิดแล้ว' : kind === 'rune' ? 'เปลี่ยนรูนในเครื่องคิดแล้ว' : 'เปลี่ยนสกิลหลักแล้ว' });
  }
  else if (action === 'calcOpen') {
    const kind = btn.dataset.kind || '';
    const key = btn.dataset.key || '';
    const cur = state.labSimOpen && state.labSimOpen.kind === kind && String(state.labSimOpen.key) === String(key);
    state.labSimOpen = cur ? null : { kind, key };
    state.labSimQuery = ''; state.labSimFilter = '';
    renderLab();
  }
  else if (action === 'calcPick') {
    const kind = btn.dataset.kind || '';
    const key = btn.dataset.key || '';
    const value = btn.dataset.value || '';
    if (kind === 'calcgear') {
      state.labCalc = labCalcWithGear(state.labCalc, key, value);
    } else if (kind === 'calccard') {
      const next = Object.assign({}, state.labCalc || {});
      const arr = Array.isArray(next.cardIds) ? next.cardIds.slice(0, 3) : [];
      while (arr.length < 3) arr.push('');
      const idx = Math.max(0, Math.min(2, Number(key) || 0));
      arr[idx] = value === '__none__' ? '' : value;
      next.cardIds = arr.filter(Boolean);
      state.labCalc = next;
    } else return;
    state.labCalcEdited = true;
    state.labSimOpen = null;
    state.labSimQuery = ''; state.labSimFilter = '';
    renderLab();
  }
  else if (action === 'abSet') {
    const slot = btn.dataset.slot === 'b' ? 'b' : 'a';
    const ab = Object.assign({ a: null, b: null }, state.labAb || {});
    ab[slot] = labCalcSnapshot(state.labCalc || {});
    state.labAb = ab;
    renderLab();
  }
  else if (action === 'abUse') {
    const slot = btn.dataset.slot === 'b' ? 'b' : 'a';
    const snap = state.labAb && state.labAb[slot];
    if (!snap) return;
    state.labCalc = labCalcSnapshot(snap);
    state.labCalcEdited = true;
    renderLab();
    send({ cmd: 'toast:inline', message: `โหลดบิลด์ ${slot.toUpperCase()} เข้าเครื่องคิดแล้ว` });
  }
  else if (action === 'abSwap') {
    const ab = Object.assign({ a: null, b: null }, state.labAb || {});
    state.labAb = { a: ab.b, b: ab.a };
    renderLab();
  }
  else if (action === 'abClear') {
    state.labAb = { a: null, b: null };
    renderLab();
  }
  else if (action === 'labJobSort') {
    state.labJobSort = btn.dataset.sort === 'lv' ? 'lv' : 'dps';
    renderLab();
  }
  else if (action === 'labJobPick') {
    const jid = btn.dataset.job || '';
    if (jid && JOBS[jid]) {
      state.labJob = jid;
      renderLab();
    }
  }
  else if (action === 'labJobLv') {
    const LC = window.LabCalc;
    const id = btn.dataset.skill || '';
    const jobId = btn.dataset.job || '';
    const lc = state.labCalc || {};
    if (LC && id && jobId && lc.jobId === jobId && SKILLS[id]) {
      const max = Math.max(1, Number(SKILLS[id].max) || 10);
      const cur = Math.max(0, Math.min(max, Number(btn.dataset.cur) || 0));
      const next = Math.max(0, Math.min(max, cur + (Number(btn.dataset.delta) || 0)));
      const levels = Object.assign({}, lc.skillLevels || {});
      if (next > 0) levels[id] = next;
      else delete levels[id];
      lc.skillLevels = levels;
      if (id === lc.skillId) lc.skillLv = Math.max(1, next);
      state.labCalcEdited = true;
      scheduleLabSave();
      renderLab();
      labRefocus('.lab-step-btn', { skill: id, job: jobId }, 'delta', Number(btn.dataset.delta) || 0);
    }
  }
  else if (action === 'labOrderMove') {
    const id = btn.dataset.skill || '';
    const dir = Number(btn.dataset.dir) < 0 ? -1 : 1;
    const lc = state.labCalc || {};
    const visible = labAutoOrderIds(lc, lc.jobId || '');
    const i = visible.indexOf(id);
    if (labMoveAutoOrder(id, i + dir)) labRefocus('.lab-order-btn', { skill: id }, 'dir', dir);
  }
  else if (action === 'bossSlot') {
    state.labBossSlot = btn.dataset.slot || '';
    renderLab();
  }
  else if (action === 'boardStep') {
    const LC = window.LabCalc;
    const key = btn.dataset.branch || '';
    if (LC && key) {
      const max = LC.boardInfo((state.labCalc || {}).level).most;
      const curBoard = Object.assign({ dot: 0, runes: 0, rhythm: 0, pierce: 0 }, (state.labCalc || {}).board || state.labBoardSteps || {});
      const nextVal = Math.max(0, Math.min(max, (Number(curBoard[key]) || 0) + (Number(btn.dataset.delta) || 0)));
      const next = Object.assign({}, curBoard, { [key]: nextVal });
      state.labBoardSteps = next;
      state.labCalc = Object.assign({}, state.labCalc || {}, { board: next });
      state.labCalcEdited = true;
      renderLab();
    }
  }
  else if (action === 'boardReset') {
    const zero = { dot: 0, runes: 0, rhythm: 0, pierce: 0 };
    state.labBoardSteps = zero;
    state.labCalc = Object.assign({}, state.labCalc || {}, { board: Object.assign({}, zero) });
    state.labCalcEdited = true;
    renderLab();
  }
  else if (action === 'relicToggle') {
    const key = btn.dataset.key || '';
    if (!key) return;
    const LC = window.LabCalc;
    const cap = Number((LC && LC.bossRelics && LC.bossRelics().wear) || 2);
    const cur = Array.isArray((state.labCalc || {}).relics) ? state.labCalc.relics.slice() : [];
    let next;
    if (cur.includes(key)) next = cur.filter((k) => k !== key);
    else if (cur.length >= cap) { send({ cmd: 'toast:inline', message: `ใส่เรลิกได้สูงสุด ${cap} ชิ้น` }); return; }
    else next = cur.concat([key]);
    state.labCalc = Object.assign({}, state.labCalc || {}, { relics: next });
    state.labCalcEdited = true;
    renderLab();
  }
  else if (action === 'partyMode') {
    const mode = btn.dataset.mode === 'multi' ? 'multi' : 'single';
    state.labCalc = Object.assign({}, state.labCalc || {}, { partyMode: mode });
    state.labCalcEdited = true;
    renderLab();
    send({ cmd: 'toast:inline', message: mode === 'multi' ? 'ตั้งค่าเป็นโหมดฝูง 5' : 'ตั้งค่าเป็นโหมดตัวเดียว' });
  }
  else if (action === 'settingsReset') {
    state.labCalc = Object.assign({}, state.labCalc || {}, { coating: '', targetEl: '', partyMode: 'single', buffAtkPct: 0, buffMatkPct: 0, buffCastPct: 0, buffCritPct: 0, buffCritDmgPct: 0, targetDefPct: 0, targetMdefPct: 0, targetArmor: '', targetLv: 0, targetPreset: '', piercePct: 0, otherDelaySec: 0, reactionId: '', reactionPct: 0 });
    state.labCalcEdited = true;
    renderLab();
    send({ cmd: 'toast:inline', message: 'ล้างค่าตั้งแล้ว' });
  }
  else if (action === 'labMeasureSave') {
    const rec = labMeasureRecord();
    if (!rec) { send({ cmd: 'toast:inline', message: 'กรอกตัวเลขให้ครบ (ดาเมจก่อน > 0 และค่าอื่นไม่ติดลบ)' }); return; }
    state.labMeasureLog = [rec, ...(state.labMeasureLog || [])].slice(0, 100);
    saveLabMeasureLog();
    renderLab();
    send({ cmd: 'toast:inline', message: 'บันทึกผลวัดแล้ว' });
  }
  else if (action === 'labMeasureDelete') {
    const id = btn.dataset.id || '';
    state.labMeasureLog = (state.labMeasureLog || []).filter((r) => r && r.id !== id);
    saveLabMeasureLog();
    renderLab();
  }
  else if (action === 'labMeasureApply') {
    const id = btn.dataset.id || '';
    const rec = (state.labMeasureLog || []).find((r) => r && r.id === id);
    if (!rec || !rec.result || !rec.result.ok) return;
    const lc = state.labCalc || {};
    const r = rec.result;
    const inp = rec.input || {};
    const cal = state.labCalib || (state.labCalib = LabStore.defaultCalib());
    let msg = 'ใช้ค่าจากผลวัดในเครื่องคิดแล้ว';
    if (rec.type === 'def') {
      const rawDef = Number(inp.rawDef) || 0;
      if (rawDef <= 0) { send({ cmd: 'toast:inline', message: 'ต้องมี DEF/MDEF% ของมอน > 0 เพื่อปรับสเกลสูตร' }); return; }
      const scale = Math.max(0.1, Math.min(10, Number(r.impliedDefPct) / rawDef));
      const isMagic = inp.defKind === 'magic';
      if (isMagic) cal.defMagicScale = Math.round(scale * 1000) / 1000;
      else cal.defPhysScale = Math.round(scale * 1000) / 1000;
      lc[isMagic ? 'targetMdefPct' : 'targetDefPct'] = rawDef;
      lc.targetPreset = '';
      labCalibAdd('def', `${isMagic ? 'MDEF' : 'DEF'} ${rawDef}% → ลดจริง ${Number(r.observedReductionPct).toFixed(1)}% (สเกล ×${scale.toFixed(3)})`);
      msg = 'ปรับสเกลสูตร DEF/MDEF จากผลวัดแล้ว';
    } else if (rec.type === 'delay') {
      lc.otherDelaySec = Number(r.otherDelaySec) || 0;
      labCalibAdd('delay', `ท่าอื่นต่อรอบ ${lc.otherDelaySec.toFixed(2)} วิ`);
    } else if (rec.type === 'reaction') {
      lc.reactionPct = Number(r.gainPct) || 0;
      if (inp.reaction && REACTION_META[inp.reaction]) lc.reactionId = inp.reaction;
      labCalibAdd('reaction', `ปฏิกิริยา${inp.reaction && REACTION_META[inp.reaction] ? ' ' + REACTION_META[inp.reaction].name : ''} +${lc.reactionPct.toFixed(1)}%`);
    } else if (rec.type === 'armor') {
      const armor = inp.armor || lc.targetArmor || '';
      const dmg = inp.dmgType || '';
      if (!armor || !dmg || !LabStore.ARMOR_KEYS.includes(armor) || !LabStore.DMG_TYPES.includes(dmg)) { send({ cmd: 'toast:inline', message: 'ผลวัดเกราะไม่มีชนิดเกราะ/ดาเมจพอจะปรับสูตร' }); return; }
      cal.armorOverrides = cal.armorOverrides || {};
      cal.armorOverrides[`${armor}|${dmg}`] = Math.round(Number(r.measuredMult) * 1000) / 1000;
      lc.targetArmor = armor;
      labCalibAdd('armor', `${LAB_ARMOR_NAMES[armor] || armor}/${LAB_DMG_TYPE_NAMES[dmg] || dmg} ×${Number(r.measuredMult).toFixed(2)}`);
      msg = 'ปรับตัวคูณเกราะจากผลวัดแล้ว';
    }
    state.labCalcEdited = true;
    scheduleLabSave();
    renderLab();
    send({ cmd: 'toast:inline', message: msg });
  }
  else if (action === 'labCalibReset') {
    state.labCalib = LabStore.defaultCalib();
    scheduleLabSave();
    renderLab();
    send({ cmd: 'toast:inline', message: 'ล้างค่าคาลิเบรตจากผลวัดแล้ว (ผลวัดยังอยู่)' });
  }
  else if (action === 'labFitApply') {
    const r = applyLabFit(btn.dataset.kind || '', btn.dataset.key || '');
    send({ cmd: 'toast:inline', message: r.msg || '' });
  }
  else if (action === 'labConstReset') {
    state.labConsts = LabConsts.resetConst(state.labConsts, btn.dataset.key || '');
    scheduleLabSave();
    renderLab();
    send({ cmd: 'toast:inline', message: 'คืนค่าเริ่มต้นของค่าคงที่นี้แล้ว' });
  }
  else if (action === 'labConstResetAll') {
    state.labConsts = LabConsts.resetAllConsts();
    scheduleLabSave();
    renderLab();
    send({ cmd: 'toast:inline', message: 'คืนค่าคงที่ทั้งหมดเป็นค่าเริ่มต้นแล้ว' });
  }
  else if (action === 'labFarmRecord') {
    const r = recordLabFarmSample(true);
    send({ cmd: 'toast:inline', message: r.msg || 'บันทึกผลเทียบแล้ว' });
  }
  else if (action === 'labFarmApply') {
    const scope = btn.dataset.scope === 'job' ? 'job' : 'build';
    const key = btn.dataset.key || '';
    const factor = Math.max(0.1, Math.min(10, Number(btn.dataset.factor) || 0));
    if (!key || !(factor > 0)) return;
    const cal = state.labCalib || (state.labCalib = LabStore.defaultCalib());
    if (scope === 'job') {
      cal.farmByJob = cal.farmByJob || {};
      cal.farmByJob[key] = Math.round(factor * 1000) / 1000;
      labCalibAdd('farm', `ตัวคูณฟาร์มอาชีพ ${JOBS[key] || key} ×${factor.toFixed(2)}`);
    } else {
      cal.farmByBuild = cal.farmByBuild || {};
      cal.farmByBuild[key] = Math.round(factor * 1000) / 1000;
      labCalibAdd('farm', `ตัวคูณฟาร์มบิลด์ ×${factor.toFixed(2)}`);
    }
    scheduleLabSave();
    renderLab();
    send({ cmd: 'toast:inline', message: `ใช้ตัวคูณจากฟาร์ม ×${factor.toFixed(2)} กับ${scope === 'job' ? 'อาชีพนี้' : 'บิลด์นี้'}แล้ว` });
  }
  else if (action === 'labFarmClear') {
    state.labFarmLog = { version: 1, samples: [] };
    state.labFarmAutoAt = 0;
    saveLabFarmLog();
    renderLab();
    send({ cmd: 'toast:inline', message: 'ล้างประวัติเทียบกับเกมแล้ว (ตัวคูณที่ใช้อยู่ยังคงอยู่)' });
  }
  else if (action === 'labBackupExport') {
    const data = LabStore.makeLabBackup({
      labCalc: state.labCalc, labCalib: state.labCalib, labAb: state.labAb,
      labBoardSteps: state.labBoardSteps, labTab: state.labTab, labMeasureLog: state.labMeasureLog, labFarmLog: state.labFarmLog, labConsts: state.labConsts,
    });
    triggerDownload('nightcamp-lab-backup.json', JSON.stringify(data, null, 2), 'application/json;charset=utf-8');
    send({ cmd: 'toast:inline', message: `ส่งออกข้อมูลแล็บแล้ว (ผลวัด ${data.labMeasureLog.length} รายการ)` });
  }
  else if (action === 'labBackupImport') {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/json,.json';
    input.addEventListener('change', () => {
      const file = input.files && input.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        let parsed;
        try { parsed = LabStore.parseLabBackup(JSON.parse(String(reader.result || '')), state.labCalc); }
        catch (_) { parsed = { ok: false }; }
        if (!parsed.ok) { send({ cmd: 'toast:inline', message: 'ไฟล์สำรองแล็บไม่ถูกต้องหรืออ่านไม่ได้' }); return; }
        state.labCalc = parsed.labCalc;
        state.labCalib = parsed.labCalib;
        state.labConsts = parsed.labConsts;
        state.labAb = parsed.labAb;
        state.labMeasureLog = parsed.labMeasureLog;
        state.labFarmLog = parsed.labFarmLog;
        if (parsed.labBoardSteps) state.labBoardSteps = parsed.labBoardSteps;
        if (parsed.labTab && LAB_TABS.some((t) => t[0] === parsed.labTab)) state.labTab = parsed.labTab;
        state.labCalcEdited = true;
        state.labCalcAuto = true;
        saveLabMeasureLog();
        saveLabFarmLog();
        saveLabStore();
        renderLab();
        send({ cmd: 'toast:inline', message: `นำเข้าข้อมูลแล็บแล้ว (ผลวัด ${state.labMeasureLog.length} รายการ)` });
      };
      reader.readAsText(file);
    });
    input.click();
  }
  else if (action === 'grabBuild') {
    send({ cmd: 'grabBuild', tabId: state.selectedTabId });
    send({ cmd: 'toast:inline', message: 'กำลังดึงบิลด์จากเกม…' });
  }
  else if (action === 'simClose') {
    state.labSimOpen = null;
    state.labSimQuery = ''; state.labSimFilter = '';
    renderLab();
  }
  else if (action === 'simFilter') {
    state.labSimFilter = btn.dataset.filter || '';
    document.querySelectorAll('.lab-sim-filter').forEach((c) => {
      const on = (c.dataset.filter || '') === state.labSimFilter;
      c.classList.toggle('active', on);
      c.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    applyLabSimFilter();
  }
  else if (action === 'useRune') {
    state.labCalc = Object.assign({}, state.labCalc, {
      skillId: btn.dataset.skill || state.labCalc.skillId,
      runeId: btn.dataset.rune || '',
      runeTier: Number(btn.dataset.tier) || 0,
    });
    state.labCalcEdited = true;
    renderLab();
    send({ cmd: 'toast:inline', message: 'เปลี่ยนรูนในเครื่องคิดแล้ว' });
  }
  else if (action === 'fillFromBuild') {
    const summary = state.summary;
    const h = summary && summary.hero;
    if (!h) { send({ cmd: 'toast:inline', message: 'ยังไม่มีข้อมูลบิลด์' }); return; }
    state.labCalc = labBuildFromSummary(summary, state.labCalc);
    state.labCalcEdited = true;
    renderLab();
    send({ cmd: 'toast:inline', message: 'ดึงบิลด์จอนี้มาแล้ว' });
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || !state.labSimOpen) return;
  state.labSimOpen = null;
  state.labSimQuery = ''; state.labSimFilter = '';
  renderLab();
});

$('labContainer').addEventListener('change', (e) => {
  const el = e.target;
  if (!el || !el.id) return;
  if (el.id === 'lcWt') { state.labWtFilter = el.value; renderLab(); return; }
  if (el.id === 'labJobSel') { state.labJob = el.value; renderLab(); return; }
  if (el.id === 'labCardEl') { state.labCardEl = el.value; updateLabCardGrid(); return; }
  if (el.id === 'labCardBoss') { state.labCardBoss = !!el.checked; updateLabCardGrid(); return; }
  if (/^lm/.test(el.id)) { updateLabMeasureDraft(el); renderLab(); return; }
  if (/^lk/.test(el.id)) { updateLabConst(el); return; }
  if (!/^lc/.test(el.id)) return;
  const lc = state.labCalc;
  if (el.id === 'lcJob') {
    lc.jobId = el.value;
    lc.skillLevels = {};
    lc.skillRunes = {};
    lc.skillOrder = [];
    lc.jobLv = 0;
    const ids = labSkillIds(lc.jobId);
    if (ids.length && !ids.includes(lc.skillId)) lc.skillId = ids[0];
  } else if (el.id === 'lcTargetPreset') {
    const preset = el.value || '';
    const boss = preset ? BOSS_DETAIL_BY_ID.get(preset) : null;
    lc.targetPreset = boss ? preset : '';
    if (boss) {
      lc.targetDefPct = Number(boss.def) || 0;
      lc.targetMdefPct = Number(boss.mdef) || 0;
      lc.targetArmor = boss.armKey || '';
      lc.targetLv = Number(boss.lv) || 0;
      lc.targetEl = boss.el || '';
    }
  } else if (el.id === 'lcTargetArmor') {
    lc.targetArmor = el.value || '';
  } else if (el.id === 'lcReaction') {
    lc.reactionId = el.value || '';
  } else if (el.id === 'lcSkill') {
    lc.skillId = el.value;
    const max = Number((SKILLS[lc.skillId] || {}).max) || 10;
    lc.skillLv = Math.max(1, Math.min(max, Number(lc.skillLv) || max));
  }
  else if (el.id === 'lcSkillLv') lc.skillLv = Math.max(1, Math.min(Number((SKILLS[lc.skillId] || {}).max) || 10, Math.round(Number(el.value) || 1)));
  else if (el.id === 'lcCoating') lc.coating = el.value || '';
  else if (el.id === 'lcTargetEl') lc.targetEl = el.value || '';
  else if (el.id === 'lcRune') { lc.runeId = el.value; lc.runeTier = 0; }
  else if (el.id === 'lcRuneTier') lc.runeTier = Math.max(0, Number(el.value) || 0);
  else if (el.id === 'lcWAtk' || el.id === 'lcWMatk') lc.weaponName = '';
  state.labCalcEdited = true;
  renderLab();
});

$('labContainer').addEventListener('input', (e) => {
  const el = e.target;
  if (!el || !el.id) return;
  if (el.id === 'labCardSearch') { state.labCardSearch = el.value; updateLabCardGrid(); return; }
  if (el.id === 'labSimSearch') {
    state.labSimQuery = el.value;
    applyLabSimFilter();
    return;
  }
  if (/^lm/.test(el.id)) { updateLabMeasureDraft(el); return; }
  if (!/^lc/.test(el.id)) return;
  const LC = window.LabCalc;
  if (!LC) return;
  const fields = { lcLevel: 'level', lcStr: 'str', lcAgi: 'agi', lcVit: 'vit', lcInt: 'int', lcDex: 'dex', lcLuk: 'luk', lcWAtk: 'weaponAtk', lcWMatk: 'weaponMatk', lcCritDmg: 'critDmgPct', lcCastRed: 'castRedPct', lcBuffAtk: 'buffAtkPct', lcBuffMatk: 'buffMatkPct', lcBuffCast: 'buffCastPct', lcBuffCrit: 'buffCritPct', lcBuffCritDmg: 'buffCritDmgPct', lcTargetLv: 'targetLv', lcTargetDef: 'targetDefPct', lcTargetMdef: 'targetMdefPct', lcPiercePct: 'piercePct', lcOtherDelay: 'otherDelaySec', lcReactionPct: 'reactionPct' };
  const pairs = { lcStrR: 'lcStr', lcAgiR: 'lcAgi', lcVitR: 'lcVit', lcIntR: 'lcInt', lcDexR: 'lcDex', lcLukR: 'lcLuk' };
  const id = pairs[el.id] || el.id;
  const field = fields[id];
  if (!field) return;
  const val = Math.max(0, Number(el.value) || 0);
  state.labCalc[field] = el.id === 'lcLevel' ? Math.max(1, val) : val;
  state.labCalcEdited = true;
  scheduleLabSave();
  if (id === 'lcWAtk' || id === 'lcWMatk') state.labCalc.weaponName = '';
  const twin = $(id === el.id ? el.id + 'R' : id);
  if (twin && twin !== el) twin.value = state.labCalc[field];
  const out = $('labCalcResult');
  if (out) out.innerHTML = renderLabCalcOutput(LC, state.labCalc);
  const side = document.querySelector('.lab-side-dps-num');
  if (side) side.textContent = fmtNum(labCalcMetricsFor(LC, state.labCalc).dps);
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

$('mapLvSearch')?.addEventListener('input', (e) => {
  state.mapLvQuery = e.target.value.trim().toLowerCase();
  renderSafely();
});

$('mapLvSortSeg')?.addEventListener('click', (e) => {
  const b = e.target.closest('[data-mapsort]');
  if (!b) return;
  state.mapLvSort = b.dataset.mapsort;
  for (const x of $('mapLvSortSeg').querySelectorAll('.seg')) {
    const active = x === b;
    x.classList.toggle('active', active);
    x.setAttribute('aria-pressed', String(active));
  }
  const moreSorts = ['noelem', 'lv', 'elem'];
  const moreDetails = $('mapLvSortMore');
  const moreLabel = $('mapLvSortMoreLabel');
  const usingMoreSort = moreSorts.includes(state.mapLvSort);
  if (moreLabel) moreLabel.textContent = usingMoreSort ? 'เพิ่มเติม · ใช้งาน' : 'เพิ่มเติม';
  moreDetails?.classList.toggle('is-active', usingMoreSort);
  if (moreDetails && b.closest('#mapLvSortMore')) moreDetails.open = false;
  renderSafely();
});



$('mapLvProfile')?.addEventListener('click', (e) => {
  const profileToggle = e.target.closest('[data-maplv-profile-toggle]');
  if (!profileToggle) return;
  state.mapLvProfileOpen = !state.mapLvProfileOpen;
  renderSafely();
  document.querySelector('[data-maplv-profile-toggle]')?.focus?.({ preventScroll: true });
});
$('mapLvCards')?.addEventListener('pointerenter', () => { state.mapLvInteracting = true; });
$('mapLvCards')?.addEventListener('pointerleave', () => { state.mapLvInteracting = false; });
$('mapLvCards')?.addEventListener('pointerdown', () => { state.mapLvInteracting = true; });
$('mapLvCards')?.addEventListener('pointerup', () => { state.mapLvInteracting = false; });
$('mapLvCards')?.addEventListener('pointercancel', () => { state.mapLvInteracting = false; });
$('mapLvCards')?.addEventListener('click', (e) => {
  const travelMap = e.target.closest('[data-maplv-travel-map]');
  if (travelMap) {
    e.stopPropagation();
    try { window.telemetryBridge?.send({ cmd: 'travelRecommendedMap', mapId: travelMap.dataset.maplvTravelMap || '', tabId: state.selectedTabId }); } catch { /* ignore */ }
    return;
  }
  const goto = e.target.closest('[data-maplv-goto]');
  if (goto) {
    const rec = (state.summary?.mapRecs || []).find((r) => r.id === goto.dataset.maplvGoto);
    const input = $('mapLvSearch');
    if (input && rec) input.value = rec.name;
    state.mapLvQuery = rec ? rec.name.toLowerCase() : state.mapLvQuery;
    state.mapLvFocusId = rec?.id || '';
    if (rec?.id) { state.mapLvOpen.clear(); state.mapLvOpen.add(rec.id); }
    renderSafely();
    return;
  }
  const pick = e.target.closest('[data-maplv-pick]');
  if (!pick) return;
  const id = pick.dataset.maplvPick;
  if (!id) return;
  if (state.mapLvOpen.has(id)) { state.mapLvOpen.delete(id); state.mapLvFocusId = ''; }
  else { state.mapLvOpen.clear(); state.mapLvOpen.add(id); state.mapLvFocusId = id; }
  renderSafely();
});
$('mapLvDetail')?.addEventListener('click', (e) => {
  const travelMap = e.target.closest('[data-maplv-travel-map]');
  if (travelMap) {
    e.stopPropagation();
    try { window.telemetryBridge?.send({ cmd: 'travelRecommendedMap', mapId: travelMap.dataset.maplvTravelMap || '', tabId: state.selectedTabId }); } catch { /* ignore */ }
    return;
  }
});
$('mapLvDetail')?.addEventListener('toggle', (e) => {
  if (e.target.matches('.maplv-extra')) state.mapLvExtraOpen = e.target.open;
}, true);
$('mapLvCards')?.addEventListener('toggle', (e) => {
  if (e.target.matches('.maplv-extra')) state.mapLvExtraOpen = e.target.open;
}, true);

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
  const stopIcon = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" /></svg>';
  const playIcon = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><polygon points="7 4 20 12 7 20" fill="currentColor" /></svg>';
  if (enabled) {
    btn.innerHTML = stopIcon + 'หยุดเก็บ';
    btn.className = 'btn active-pause';
    btn.title = 'หยุดเก็บข้อมูลแท็บนี้ (ไม่ปิดหน้าต่าง)';
  } else {
    btn.innerHTML = playIcon + 'เปิด';
    btn.className = 'btn start-btn';
    btn.title = 'เปิดเก็บข้อมูลแท็บที่เลือก';
  }
  $('btnEmptyStart').disabled = !hasTabs;
  for (const el of emptyStartButtons) {
    el.disabled = !hasTabs;
    el.classList.toggle('hidden', enabled);
  }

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
  'overviewNextStep',
  'expProgressBox',
  'skillsSourceLegend',
  'skillsContainer',
  'combatTopSkills',
  'runesSummaryContainer',
  'elementsContainer',
  'reactionsRow',
  'statusReactContainer',
  'armoursContainer',
  'bossContainer',
  'bossPageContainer',
  'monstersContainer',
  'survivalGrid',
  'econGrid',
  'econIncomeGrid',
  'econEffGrid',
  'econHeadline',
  'econFlow',
  'econPotCostHeadline',
  'econDpsPotHeadline',
  'potsBreakdown',
  'dropsContainer',
  'buffsContainer',
  'execContainer',
  'partyContainer',
  'partySummaryBox',
  'compareContainer',
  'logContainer',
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
  $('bossSection')?.classList.add('hidden');
  $('overviewHint')?.classList.add('hidden');
  $('overviewNextStep')?.classList.add('hidden');
  $('#alertsBar')?.classList.add('hidden');
  $('alertsEmpty')?.classList.remove('hidden');
  updateAlertBadge(0);
  for (const id of ['stripDps', 'stripKillsHr', 'stripBaseXp', 'stripJobXp', 'stripHps', 'stripNet']) {
    const el = $(id);
    if (el) el.textContent = '—';
  }
  $('stripNet').className = 'strip-val amber';
  $('dpsModeBadge').textContent = '';
  $('sessionTimer').textContent = 'เวลาเก็บ — · ต่อสู้จริง —';
  $('expSessionBadge').textContent = 'รอบนี้ +0 / +0';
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

function renderSafely(force = true) {
  try {
    render(force);
    hidePanelError();
  } catch (error) {
    showPanelError(error);
  }
}

function renderMapLvCards() {
  const s = state.summary;
  const box = $('mapLvCards');
  if (!box) return;
  const prof = s?.mapProfile;
  const recs = Array.isArray(s?.mapRecs) ? s.mapRecs : [];
  const badge = $('mapLvBadge');
  const selTab = state.tabs.find((t) => t.tabId === state.selectedTabId);
  const helperOn = Boolean(selTab?.helperEnabled);
  const travelTitle = helperOn
    ? 'ให้ MR.Camp ในจอที่เลือกวาร์ป/เดินทางไปแมพนี้ แล้วบันทึกเป็นแมพฟาร์ม'
    : 'MR.Camp ปิดอยู่ในจอที่เลือก · กดแล้วจะเปิดแผนที่นี้ในเกมอย่างเดียว';
  const heroLv = prof?.heroLv || s?.hero?.lv || 1;
  const farmSrcTxt = (f) => !f ? '' : f.source === 'observed' ? 'จากเกมจริงในแมพนี้ (5 นาทีล่าสุด)' : f.source === 'calibrated' ? `ปรับเทียบจากแมพปัจจุบัน ×${f.calibRatio ?? 1}` : (f.dpsSource === 'observed' ? `ใช้ DPS จริง ${fmtNum(f.dpsUsed || 0)}` : 'ค่าประมาณเว็บวิกิ');
  const farmInfo = recs.find((r) => r.farm?.data)?.farm?.data || null;
  const farmNote = $('mapLvFarmNote');
  if (badge) badge.textContent = recs.length ? `${recs.length} แมพ · เลเวลคุณ Lv ${heroLv}` : '—';
  if (farmNote) farmNote.textContent = farmInfo ? `ป้าย EXP/นาทีเขียว: ใช้ DPS จริงและปรับเทียบกับอัตราEXP/อัตราฆ่าจริงในแมพปัจจุบัน (5 นาทีล่าสุด) เมื่อมีข้อมูล · ช่องอื่นยังเป็นค่าประมาณจากเว็บวิกิ (ข้อมูลจุดเกิด ณ ${farmInfo.at}${farmInfo.farmVersion ? ` · เวอร์ชันเกม ${farmInfo.farmVersion}` : ''})` : '';
  const profBox = $('mapLvProfile');
  if (profBox) {
    const elsWithDmg = (prof?.elements || []).filter((e) => e.dmg > 0);
    const hasDmg = elsWithDmg.length > 0;
    const topShare = elsWithDmg[0]?.sharePct || 0;
    const step1Done = hasDmg;
    const step2Done = recs.length > 0;
    const step = (n, done, title, sub) => `<div class="maplv-step${done ? ' done' : ''}"><span class="maplv-step-n">${done ? '✓' : n}</span><span><span class="maplv-step-t">${title}</span><div class="maplv-step-s">${sub}</div></span></div>`;
    const stepsHtml = `<div class="maplv-steps">
      ${step(1, step1Done, 'ลองใช้สกิลก่อน', hasDmg ? `รู้ธาตุหลักแล้ว: ${esc(elName(prof.mainElement))} (${topShare.toFixed(0)}% ของดาเมจ)` : 'ไปตีด้วยสกิลหลักสักครู่ ให้โปรแกรมเห็นธาตุที่ใช้จริง')}
      ${step(2, step2Done, 'ดูแมพที่เหมาะ', recs.length ? `${recs.length} แมพ · เลเวลคุณ ${heroLv} · เรียงเหมาะสุดก่อน` : 'รอแคตตาล็อกแมพจากเกมสักครู่')}
    </div>`;
    const elChips = elsWithDmg.slice(0, 4)
      .map((e) => `<span class="maplv-prof-chip">${elementIcon(e.element, 16)} <b>${esc(elName(e.element))}</b> <span class="pct">${e.sharePct.toFixed(0)}%</span></span>`).join('');
    const skChips = (prof?.topSkills || [])
      .map((sk) => `<span class="maplv-prof-chip">${skillIcon(sk, 15)} ${esc(sk.name)} <span class="pct">${sk.sharePct.toFixed(0)}%</span></span>`).join('');
    const summaryHtml = `<div class="maplv-summary">
      <button class="maplv-summary-btn" type="button" data-maplv-profile-toggle aria-expanded="${state.mapLvProfileOpen ? 'true' : 'false'}"><span>ข้อมูลตัวละครและธาตุ <span class="muted">อาชีพ · เลเวล · ธาตุหลัก · สกิลที่ใช้บ่อย</span></span><span class="maplv-toggle-caret" aria-hidden="true">${state.mapLvProfileOpen ? '▲' : '▼'}</span></button>
      ${state.mapLvProfileOpen ? `<div class="maplv-summary-body">
        <div class="maplv-prof" style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:6px">
          <div class="mini-box"><div class="k">อาชีพ</div><div class="v">${esc(prof?.jobName || prof?.job || '—')} · Lv ${heroLv}</div></div>
          <div class="mini-box"><div class="k">ธาตุตอนนี้</div><div class="v">${elementIcon(prof?.activeElement || 'neutral', 14)} ${esc(elName(prof?.activeElement || 'neutral'))}</div></div>
          <div class="mini-box"><div class="k">ธาตุหลัก</div><div class="v">${elementIcon(prof?.mainElement || 'neutral', 14)} ${esc(elName(prof?.mainElement || 'neutral'))}</div></div>
          ${prof && !prof.chartKnown ? '<div class="mini-box"><div class="k">ตารางธาตุ</div><div class="v" style="color:var(--amber,#fb923c)">ยังอ่านไม่ได้</div></div>' : ''}
        </div>
        <div class="maplv-mons">${elChips || '<span class="muted" style="font-size:11px">ยังไม่มีดาเมจในรอบนี้ — เปิดจับข้อมูลแล้วไปลองใช้สกิลตีสักพักก่อน โปรแกรมจะรู้ธาตุหลักของคุณ</span>'}</div>
        ${skChips ? `<div class="maplv-mons">${skChips}</div>` : ''}
      </div>` : ''}
    </div>`;
    profBox.innerHTML = stepsHtml + summaryHtml;
  }
  if (!recs.length) {
    box.innerHTML = '<div class="card"><div class="muted" style="font-size:12px;line-height:1.6">ยังไม่มีข้อมูลแมพครับ<br>1. เปิดจับข้อมูลเทเลเมทรี<br>2. ลองใช้สกิลตีสักครู่ (เพื่อให้รู้ธาตุหลัก)<br>3. รอสักครู่ โปรแกรมจะอ่านแคตตาล็อกแมพ+มอนจากเกมให้เอง ไม่ต้องโหลดเพิ่ม</div></div>';
    return;
  }
  const q = String(state.mapLvQuery || '').toLowerCase();
  let list = recs.filter((r) => {
    if (r.camp) return false;
    if (!q) return true;
    const hay = `${r.name} ${r.lvText} ${(r.mons || []).map((m) => m.name).join(' ')}`.toLowerCase();
    return hay.includes(q);
  });
  const sort = state.mapLvSort;
  const noElem = sort === 'noelem';
  const levelFits = (r) => isMapLevelSuitable({
    hasMons: r.hasMons, minLv: r.minLv, maxLv: r.maxLv, heroLv, levelScore: r.levelScore,
  });
  if (noElem) {
    const lvDist = (r) => Math.abs((r.wAvgLv || r.midLv || 0) - heroLv);
    list = list.filter(levelFits).sort((a, b) => (b.levelScore || 0) - (a.levelScore || 0) || lvDist(a) - lvDist(b) || String(a.id).localeCompare(String(b.id)));
  }
  else if (sort === 'lv') list = [...list].sort((a, b) => Math.abs(a.midLv - heroLv) - Math.abs(b.midLv - heroLv));
  else if (sort === 'elem') list = [...list].sort((a, b) => b.elemScore - a.elemScore || b.score - a.score);
  else if (sort === 'exp') list = [...list].sort((a, b) => {
    const expA = Number(a.expLv) === Number(heroLv) && Number.isFinite(Number(a.expPct)) ? Number(a.expPct) : Number(a.estimatedExpPct ?? -1);
    const expB = Number(b.expLv) === Number(heroLv) && Number.isFinite(Number(b.expPct)) ? Number(b.expPct) : Number(b.estimatedExpPct ?? -1);
    return expB - expA || b.score - a.score;
  });
  else if (sort === 'expmin') list = [...list].sort((a, b) => ((b.farm?.perMin || 0) - (a.farm?.perMin || 0)) || b.score - a.score);
  else list = [...list].sort((a, b) => b.score - a.score);
  const byId = new Map(recs.map((r) => [r.id, r]));
  const parentOf = new Map(recs.map((r) => [r.id, r.parent || '']));
  const resolveMapImageUrl = (id) => {
    const seen = new Set();
    let cur = id;
    while (cur && !seen.has(cur)) {
      seen.add(cur);
      if (WIKI_MAP_REAL && WIKI_MAP_REAL.has(cur)) return `assets/wmreal/${cur}.jpg`;
      if (WIKI_MAP_MM && WIKI_MAP_MM.has(cur)) return `assets/mm/${cur}.webp`;
      cur = parentOf.get(cur) || '';
    }
    return null;
  };
  const vsBadge = (vs) => vs === 'strong' ? '<span class="maplv-vs strong">ชนะธาตุ</span>'
    : vs === 'weak' ? '<span class="maplv-vs weak">แพ้ธาตุ</span>'
    : vs === 'same' ? '<span class="maplv-vs same">ธาตุเดียวกัน</span>'
    : vs === 'unknown' ? '<span class="maplv-vs unknown">ธาตุ: ไม่ทราบ</span>' : '';
  const levelOnlyVerdict = (r) => mapLevelVerdict({
    hasMons: r.hasMons, minLv: r.minLv, maxLv: r.maxLv, heroLv, score: r.levelScore || 0,
  });
  const mapThumb = (r) => {
    const id = r?.id;
    const imgUrl = resolveMapImageUrl(id);
    const farm = r?.farm;
    const marker = (farm && farm.cx != null && farm.mapW > 0 && farm.mapH > 0)
      ? `<span class="maplv-farm-mark" style="left:${(farm.cx / farm.mapW * 100).toFixed(1)}%;top:${(farm.cy / farm.mapH * 100).toFixed(1)}%;" title="จุดฟาร์มที่ดีที่สุด"></span>` : '';
    if (imgUrl) {
      return `<span class="maplv-thumb maplv-thumb-real" style="background-image:url(${esc(imgUrl)});position:relative;" aria-hidden="true">${marker}</span>`;
    }
    const pin = (WIKI_MAP_PINS && WIKI_MAP_PINS[id]) || null;
    const region = pin?.region || '';
    if (!region) return '';
    const x = Number.isFinite(pin?.x) ? pin.x : 50;
    const y = Number.isFinite(pin?.y) ? pin.y : 50;
    return `<span class="maplv-thumb" style="background-image:url(assets/wm/${esc(region)}.webp);background-size:320%;background-position:${x}% ${y}%;" aria-hidden="true"></span>`;
  };
  const monImg = (mt) => {
    const art = monsterArtOf(mt || '');
    return MONSTER_IMAGE_IDS.has(art.id) ? `<img class="mon-face" src="assets/m/${esc(art.id)}.webp" alt="" loading="lazy" style="${art.hue ? `filter:hue-rotate(${art.hue}deg);` : ''}" onerror="this.remove()">` : `<span class="mon-face" aria-hidden="true" style="display:inline-flex;align-items:center;justify-content:center;color:var(--muted);font-size:12px">?</span>`;
  };
  const scoreCls = (n) => n >= 70 ? 'good' : n >= 55 ? 'warn' : 'bad';
  if (!state.mapLvInitialized && list.length) { state.mapLvInitialized = true; const firstId = list[0].id; state.mapLvOpen = new Set([firstId]); state.mapLvFocusId = firstId; }
  if (state.mapLvFocusId && !list.some((r) => r.id === state.mapLvFocusId)) { state.mapLvFocusId = ''; state.mapLvOpen.clear(); }
  const detailById = new Map();
  box.innerHTML = list.slice(0, 60).map((r) => {
    const shownScore = noElem ? (r.levelScore || 0) : r.score;
    const shownVerdict = noElem ? levelOnlyVerdict(r) : r.verdict;
    const scoreTitle = noElem ? 'คะแนนเลเวล' : 'คะแนนเหมาะเวล';
    const lvTxt = r.lvText || (r.minLv && r.maxLv ? `Lv ${r.minLv}-${r.maxLv}` : (r.wAvgLv ? `มอนเฉลี่ย Lv ${r.wAvgLv}` : '—'));
    const hasGameExp = r.expPct != null && Number.isFinite(Number(r.expPct)) && Number(r.expLv) === Number(heroLv);
    const shownExpPct = hasGameExp ? Number(r.expPct) : r.estimatedExpPct;
    const expTxt = hasGameExp
      ? `<span class="maplv-exp" title="อัตรา EXP ของแมพจากสูตรเกมที่เลเวล ${heroLv}">EXP แมพ ${fmtNum(r.expPct)}%</span>` : '';
    const estimatedExpTxt = !hasGameExp && Number.isFinite(Number(shownExpPct))
      ? `<span class="maplv-exp maplv-exp-est" title="ค่าประมาณจากช่วงเลเวลมอนและจำนวนมอน ไม่ใช่ค่าจากเกม">≈ ${fmtNum(shownExpPct)}%</span>` : '';
    const farmDataTxt = r.farm?.data?.at ? ` · ข้อมูลจุดเกิดจากเว็บวิกิ ณ ${esc(r.farm.data.at)}${r.farm.data.farmVersion ? ` (เกม ${esc(r.farm.data.farmVersion)})` : ''}` : '';
    const farmTxt = r.farm && r.farm.perMin > 0
      ? `<span class="maplv-farm" title="EXP ต่อนาที · ${esc(farmSrcTxt(r.farm))} · ใช้จุดเกิดจริงและสูตรหน้า #farm · ธาตุหลัก ${esc(elName(r.farm.element || prof?.mainElement || 'neutral'))} · ฆ่า ${esc(String(r.farm.kpm))} ตัว/นาที · EXP ตีเฉลี่ย ${esc(String(r.farm.expPerKill))} · ติดเพดาน${r.farm.limit === 'dmg' ? 'ดาเมจ' : 'จุดเกิด'} · เดินกินเวลา ${esc(String(r.farm.walkShare))}%${farmDataTxt}">${r.farm.source === 'observed' ? '' : '≈'}${fmtNum(r.farm.perMin)} EXP/นาที</span>` : '';
    const monRows = (r.mons || []).map((m) => `<span class="maplv-mon vs-${esc(m.vs || 'neutral')}" title="${esc(m.name)} · ธาตุ ${esc(elName(m.element))}${m.lo ? ` · Lv ${m.lo}${m.hi && m.hi !== m.lo ? '-' + m.hi : ''}` : ''}${m.kills ? ` · ฆ่าแล้ว ${m.kills}` : ''}">${monImg(m.type)}<span class="el-face">${elementIcon(m.element, 14)}</span><span class="mon-nm">${esc(m.name)}</span>${m.lo ? `<span class="mon-lv">Lv${m.lo}${m.hi && m.hi !== m.lo ? '-' + m.hi : ''}</span>` : ''}${vsBadge(m.vs)}</span>`).join('');
    const monNameByType = new Map((r.mons || []).map((m) => [m.type, m.name || m.type]));
    const nearRows = (r.nearby || []).map((id) => byId.get(id)).filter(Boolean)
      .map((o) => `<button class="badge" type="button" data-maplv-goto="${esc(o.id)}" title="${esc(o.name)}">${esc(o.name)} · Lv ${o.midLv || '?'} · ${noElem ? (o.levelScore || 0) : o.score}</button>`).join(' ');
    const vsLine = noElem
      ? 'ไม่คิดธาตุ'
      : (!r.hasMons ? 'ยังไม่มีรายชื่อมอนของแมพนี้' : (prof?.chartKnown ? `ชนะธาตุ ${r.strongShare}% · แพ้ธาตุ ${r.weakShare}%` : 'ธาตุ: ไม่ทราบทิศ'));
    const detailId = `maplv-detail-${String(r.id).replace(/[^a-zA-Z0-9_-]/g, '-')}`;
    const isOpen = state.mapLvOpen.has(r.id);
    const farmDetail = r.farm && r.farm.perMin > 0 ? `<div class="maplv-detail-row"><span>อัตราฆ่า</span><b>${esc(String(r.farm.kpm))} ตัว/นาที · เฉลี่ย ${esc(String(r.farm.expPerKill))} EXP/ตัว</b></div><div class="maplv-detail-row"><span>ข้อจำกัด</span><b>${r.farm.limit === 'dmg' ? 'ดาเมจของเรา' : 'จุดเกิดใหม่'} · เดิน ${esc(String(r.farm.walkShare))}% ของเวลา</b></div><div class="maplv-detail-row"><span>ธาตุที่ใช้คำนวณ</span><b>${esc(elName(r.farm.element || prof?.mainElement || 'neutral'))}</b></div><div class="maplv-detail-note">${r.farm.source === 'observed' ? 'EXP/นาทีวัดจากเกมจริงในแมพนี้' : 'EXP/นาทีเป็นค่าประมาณจากจุดเกิดเว็บวิกิ'}${farmDataTxt}</div>` : '<div class="maplv-detail-note">ยังไม่มีข้อมูลพอประเมิน EXP/นาทีของแมพนี้</div>';
    const detailHtml = `<div class="maplv-detail" id="${esc(detailId)}">
      <div class="maplv-detail-heading"><div><b>${esc(r.name)}</b><span>${esc(lvTxt)}${r.wAvgLv ? ` · มอนเฉลี่ย Lv ${r.wAvgLv}` : ''}</span></div><div class="maplv-detail-actions"><button class="maplv-travel" type="button" data-maplv-travel-map="${esc(r.id)}" title="${esc(travelTitle)}"><svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 11l19-9-9 19-2-8-8-2z"/></svg><span>ไปแมพ</span></button></div></div>
      <div class="maplv-overview">
        <div class="maplv-overview-stat maplv-overview-exp"><span>EXP แมพ</span><b>${hasGameExp ? `${fmtNum(r.expPct)}%` : (Number.isFinite(Number(shownExpPct)) ? `≈ ${fmtNum(shownExpPct)}%` : '—')}</b><small>${hasGameExp ? `จากเกม · เลเวล ${heroLv}` : (Number.isFinite(Number(shownExpPct)) ? 'ประมาณจากเลเวลและจำนวนมอน' : 'ไม่มีข้อมูลเลเวลมอนพอคำนวณ')}</small></div>
        <div class="maplv-overview-stat"><span>คะแนนแนะนำ</span><b>${shownScore}<small>/100</small></b><small>${esc(shownVerdict)}</small></div>
        <div class="maplv-overview-stat"><span>${r.farm?.source === 'observed' ? 'EXP/นาทีจริง' : 'EXP โดยประมาณ'}</span><b>${r.farm?.perMin > 0 ? `${r.farm.source === 'observed' ? '' : '≈'}${fmtNum(r.farm.perMin)}` : '—'}</b><small>${r.farm?.perMin > 0 ? (r.farm.source === 'observed' ? 'วัดจากเกมจริง' : 'ค่าประมาณจากจุดเกิด') : 'ยังประเมินไม่ได้'}</small></div>
      </div>
      <details class="maplv-extra"${state.mapLvExtraOpen ? ' open' : ''}>
        <summary>ดูรายละเอียดคะแนนและการคำนวณ</summary>
        <div class="maplv-detail-grid">
          <div class="maplv-detail-row"><span>EXP แมพ</span><b>${hasGameExp ? `${fmtNum(r.expPct)}% · จากเกม` : (Number.isFinite(Number(shownExpPct)) ? `≈ ${fmtNum(shownExpPct)}% · ค่าประมาณ` : 'ไม่มีข้อมูล')}</b></div>
          <div class="maplv-detail-row"><span>คะแนนเลเวล</span><b>${r.levelScore}/100</b></div>
          <div class="maplv-detail-row"><span>คะแนนธาตุ</span><b>${r.elemScore}/100</b></div>
          <div class="maplv-detail-row"><span>เลเวลมอนเฉลี่ย</span><b>${r.wAvgLv ? `Lv ${r.wAvgLv}` : '—'}</b></div>
          <div class="maplv-detail-row"><span>ธาตุหลักของเรา</span><b>${esc(elName(prof?.mainElement || 'neutral'))}</b></div>
          ${farmDetail}
        </div>
      </details>
      ${r.farm?.cx != null && r.farm?.mapW > 0 && resolveMapImageUrl(r.id) ? `<div class="maplv-maprow">` + (() => {
        const W = r.farm.mapW, H = r.farm.mapH, R = FARM_DEFAULT_RING_PX;
        const cxPct = (r.farm.cx / W * 100).toFixed(1);
        const cyPct = (r.farm.cy / H * 100).toFixed(1);
        const rPct = (R / W * 100).toFixed(1);
        const imgUrl = resolveMapImageUrl(r.id);
                const vsByType = new Map((r.mons || []).map((m) => [m.type, m.vs || 'neutral']));
        const spawns = farmRingSpawns(r.id, r.farm.cx, r.farm.cy, R);
        const dots = spawns.map((sp) => {
          const xPct = (sp.x / W * 100).toFixed(1);
          const yPct = (sp.y / H * 100).toFixed(1);
          const art = monsterArtOf(sp.type);
          const hue = art.hue ? `filter:hue-rotate(${art.hue}deg);` : '';
          const vs = vsByType.get(sp.type) || 'neutral';
          const spName = monNameByType.get(sp.type) || sp.type;
          const isBoss = !!sp.boss;
          const size = isBoss ? 16 : 12;
          const face = MONSTER_IMAGE_IDS.has(art.id)
            ? `<img src="assets/m/${esc(art.id)}.webp" alt="" style="width:${size}px;height:${size}px;${hue}" onerror="this.style.display='none'">`
            : `<span style="display:flex;align-items:center;justify-content:center;width:${size}px;height:${size}px;font-size:9px;color:var(--muted)">?</span>`;
          let border = 'rgba(255,255,255,0.5)';
          if (isBoss) border = 'var(--red)';
          else if (vs === 'strong') border = 'var(--green)';
          else if (vs === 'weak') border = 'var(--amber)';
          const cls = isBoss ? 'maplv-map-dot is-boss' : `maplv-map-dot vs-${vs}`;
          const shadow = isBoss ? 'box-shadow:0 0 6px rgba(248,113,113,0.8);' : '';
          return `<span class="${cls}" style="left:${xPct}%;top:${yPct}%;border-color:${border};${shadow}" title="${esc(spName)} Lv${sp.lv}${isBoss ? ' · บอส' : ''}">${face}</span>`;
        }).join('');
        const ringPct = (R / W * 100).toFixed(1);
                return `<div class="maplv-mapview" style="background-image:url(${esc(imgUrl)});"><span class="maplv-map-ring" style="left:${cxPct}%;top:${cyPct}%;width:${ringPct}%;aspect-ratio:1/1;margin-left:-${(R / W * 50).toFixed(1)}%;margin-top:-${(R / W * 50).toFixed(1)}%;"></span>${dots}</div>`;
      })() + (r.farm?.types?.length ? `<div class="maplv-mons maplv-mons-side">${r.farm.types.map((t) => { const art = monsterArtOf(t.type); const hue = art.hue ? `filter:hue-rotate(${art.hue}deg);` : ''; const face = MONSTER_IMAGE_IDS.has(art.id) ? `<img class="mon-face" src="assets/m/${esc(art.id)}.webp" alt="" title="${esc(t.type)}" style="width:20px;height:20px;${hue}" onerror="this.style.display='none'">` : `<span class="mon-face" title="${esc(t.type)}" style="display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;color:var(--muted);font-size:11px">?</span>`; const vs = (r.mons || []).find((m) => m.type === t.type)?.vs || 'neutral'; const rnm = monNameByType.get(t.type) || t.type; return `<span class="maplv-mon vs-${esc(vs)}" title="${esc(rnm)} ×${t.count}${t.boss ? ' · บอส' : ''}">${face}<span class="mon-nm">${esc(rnm)}</span><span class="mon-lv">×${esc(String(t.count))}</span></span>`; }).join('')}</div>` : '') + `</div>` : (monRows ? `<div class="maplv-mons">${monRows}</div>` : '<div class="muted" style="font-size:11px;margin-top:6px">ไม่มีรายชื่อมอนในแคตตาล็อกเกมสำหรับแมพนี้</div>')}
      ${nearRows ? `<div class="maplv-near">แมพใกล้เคียง: ${nearRows}</div>` : ''}
    </div>`;
        detailById.set(r.id, detailHtml);
    const cardMons = [...new Set((r.mons || []).map((m) => m.type).filter(Boolean))];
    const cardMonFaces = cardMons.map((t) => {
      const art = monsterArtOf(t);
      const hue = art.hue ? `filter:hue-rotate(${art.hue}deg);` : '';
      const nm = monNameByType.get(t) || t;
      return MONSTER_IMAGE_IDS.has(art.id)
        ? `<img class="mon-face" src="assets/m/${esc(art.id)}.webp" alt="" title="${esc(nm)}" loading="lazy" style="${hue}" onerror="this.remove()">`
        : `<span class="mon-face" aria-hidden="true" title="${esc(nm)}" style="display:inline-flex;align-items:center;justify-content:center;color:var(--muted);font-size:12px">?</span>`;
    }).join('');
    return `<div class="maplv-card${r.isCurrent ? ' is-current' : ''}${r.mons?.some((m) => m.boss) ? ' has-boss' : ''}${isOpen ? ' is-open' : ''}" data-maplv-pick="${esc(r.id)}">
      <div class="maplv-head">
        ${mapThumb(r)}
        <div class="maplv-main">
          <div class="maplv-name"><div class="maplv-title-row"><span class="maplv-title">${esc(r.name)}</span>${r.mons?.some((m) => m.boss) ? '<span class="badge bad">⚠ มีบอส</span>' : ''} ${r.isCurrent ? '<span class="badge good">อยู่แมพนี้</span>' : ''} ${r.camp ? '<span class="badge">ค่าย</span>' : ''}</div><div class="maplv-metrics">${expTxt || estimatedExpTxt}${farmTxt}</div></div>
          <div class="maplv-sub">${esc(lvTxt)}${r.wAvgLv ? ` · มอนเฉลี่ย Lv ${r.wAvgLv}` : ''}</div>
          <div class="maplv-verdict">${esc(shownVerdict)} · ${vsLine}</div>
        </div>
        <div class="maplv-scorebox"><div class="maplv-score ${scoreCls(shownScore)}">${shownScore}</div><div class="maplv-score-lbl">${scoreTitle}</div></div>
      </div>
      <div class="maplv-bar" role="img" aria-label="${scoreTitle} ${shownScore} จาก 100"><span class="${scoreCls(shownScore)}" style="width:${Math.max(0, Math.min(100, shownScore))}%"></span></div>
      ${cardMonFaces ? `<div class="maplv-card-mons" aria-hidden="true">${cardMonFaces}</div>` : ''}
      ${isOpen ? detailHtml : ''}
    </div>`;
  }).join('') || `<div class="card"><div class="muted">${noElem ? 'ไม่มีแมพที่เลเวลเหมาะกับเลเวลคุณในตอนนี้' : 'ไม่มีแมพตรงเงื่อนไขที่เลือก'}</div></div>`;
  const detailBox = $('mapLvDetail');
  if (detailBox) {
    const selId = state.mapLvFocusId;
    const selRec = selId ? list.find((r) => r.id === selId) : null;
    const selDetail = selRec ? detailById.get(selId) : null;
    detailBox.innerHTML = selDetail ? selDetail : '<div class="card"><div class="muted">เลือกแมพทางซ้ายเพื่อดูรายละเอียด</div></div>';
  }
}


function hasCombatData(s) {
  if (!s) return false;
  const k = s.kpis || {};
  if ((k.totalDmgDealt || 0) > 0 || (k.totalHits || 0) > 0 || (k.dtpsTotal || 0) > 0 || (k.hps60 || 0) > 0
    || (k.dotDmg || 0) > 0 || (k.reactionDmg || 0) > 0) return true;
  return (s.skills || []).some((sk) => (sk.totalDmg || 0) > 0 || (sk.hits || 0) > 0);
}

function hasPartyData(s) {
  if (!s) return false;
  const actors = [
    ...(Array.isArray(s.actors) ? s.actors : []),
    ...(Array.isArray(s.party?.members) ? s.party.members : []),
  ];
  return actors.some((a) => a && ((a.dmg || 0) > 0 || (a.taken || 0) > 0 || (a.heal || 0) > 0 || (a.healDone || 0) > 0));
}

function render(force = true) {
  const s = state.summary;
  const hasData = !!(s && s.hero);
  const isEconTab = state.activeTab === 'econ';
  const standaloneTab = state.activeTab === 'alerts' || state.activeTab === 'lab';
  const showEmpty = !hasData && !isEconTab && !standaloneTab;
  $('emptyState')?.classList.toggle('hidden', !showEmpty);
  $('heroMetaBar')?.classList.toggle('hidden', hasData);
  $('navTabs')?.classList.remove('hidden');
  for (const pane of document.querySelectorAll('.tab-pane')) {
    pane.classList.toggle('hidden', !hasData && !(isEconTab && pane.id === 'tab-econ') && !(standaloneTab && pane.id === 'tab-' + state.activeTab));
  }
  renderCaptureControls();

  const tabInfo = state.tabs.find((t) => t.tabId === state.selectedTabId);
  const enabled = !!(tabInfo?.enabled ?? s?.enabled);

    if (!hasData) {
    clearDynamicView();
    if (isEconTab) renderFarm();
    if (state.activeTab === 'lab') renderLab();
    renderAlertsSettings();
    $('heroTitle').textContent = !state.tabs.length
      ? 'เปิดแท็บ https://play.nightcamp.app/ แล้วกดเช็กแท็บ'
      : enabled
        ? 'กำลังรอแพ็กเก็ตจากตัวละครในแท็บเกม...'
        : 'สแตนด์บาย (ปิดอยู่) · กด ▶ เปิด เพื่อเริ่มเก็บข้อมูล';
    $('rttBadge').textContent = 'RTT —';
    $('rttBadge').className = 'badge muted';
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
  $('stripKillsHr').textContent = `${fmtNum(Math.round((k.killsPerMinOwn ?? k.killsPerMin ?? 0) * 60))}`;
  $('stripBaseXp').textContent = `${fmtNum(k.xpPerMin)}`;
  $('stripJobXp').textContent = `${fmtNum(k.jobXpPerMin)}`;
  $('stripHps').textContent = `${fmtNum(k.hps60)}`;
  const net = s.econ.netProfitPerHr;
  $('stripNet').textContent = `${net >= 0 ? '+' : ''}${fmtNum(net)}`;
  $('stripNet').className = 'strip-val ' + (net >= 0 ? 'green' : 'red');

    renderAlerts(s);
  renderAlertsSettings();

  try {
    if (state.activeTab === 'overview') renderOverview();
    else if (state.activeTab === 'combat') {
      const emptyCombat = !hasCombatData(s);
      $('combatEmpty')?.classList.toggle('hidden', !emptyCombat);
      $('combatNav')?.classList.toggle('hidden', emptyCombat);
      $('combat-skills')?.classList.toggle('hidden', emptyCombat || state.combatView === 'elements');
      $('combat-elements')?.classList.toggle('hidden', emptyCombat || state.combatView !== 'elements');
      if (!emptyCombat) {
        if (state.combatView === 'elements') renderElements();
        else renderSkills();
      }
    }
    else if (state.activeTab === 'boss') renderBoss();
    else if (state.activeTab === 'econ') {
      renderEcon();
      renderFarm();
    }
    else if (state.activeTab === 'party') {
      const emptyParty = !hasPartyData(s);
      $('partyEmpty')?.classList.toggle('hidden', !emptyParty);
      $('partyMainCard')?.classList.toggle('hidden', emptyParty);
      $('partyDetailCard')?.classList.toggle('hidden', emptyParty);
      if (emptyParty) {
        $('partySummaryBox').innerHTML = '';
        $('partyContainer').innerHTML = '';
        $('partyMonstersContainer').innerHTML = '';
        $('partyLogContainer').innerHTML = '';
        $('partyBadge').textContent = '—';
        $('partyLogBadge').textContent = '—';
      } else {
        renderParty();
        renderLog();
      }
    }
    else if (state.activeTab === 'compare') {
      renderCompare();
      renderLog();
    }
    else if (state.activeTab === 'lab') {
      // Grab the in-game build once on first open; the buttons still allow manual refresh.
      if (!state.labAutoGrabSent && state.selectedTabId) {
        state.labAutoGrabSent = true;
        send({ cmd: 'grabBuild', tabId: state.selectedTabId, auto: true });
      }
      // Do not rebuild the lab while the user is scrolling or clicking; live summaries arrive often.
      if (force || (!state.labSimOpen && Date.now() - labTouchedAt > LAB_IDLE_MS)) renderLab();
    }
    else if (state.activeTab === 'summary7') {
      recordSummary7(s);
      renderSummary7();
    }
    else if (state.activeTab === 'maplv') {
      if (force || !state.mapLvInteracting) renderMapLvCards();
    }
  } catch (e) {
    console.error('render error:', e);
  }
}

function renderOverviewNextStep(s) {
  const box = $('overviewNextStep');
  if (!box) return;
  const h = s.hero || {};
  const k = s.kpis || {};
  const ec = s.econ || {};
  const gap = Number(s.map?.lvGap) || 0;
  let tip;

  if (ec.hpPotEtaMin != null && ec.hpPotEtaMin < 10) {
    tip = { title: 'ยา HP เหลือน้อย', body: `คาดว่าเหลือประมาณ ${Math.max(0, Math.round(ec.hpPotEtaMin))} นาที · เช็กของก่อนออกฟาร์มต่อ`, route: 'econ', action: 'เช็กยาและของดรอป' };
  } else if (Number(h.minDur) > 0 && Number(h.minDur) <= 20) {
    tip = { title: 'อุปกรณ์ใกล้พัง', body: `ความทนทานต่ำสุด ${Number(h.minDur).toFixed(0)}% · ซ่อมก่อนเทียบผล DPS รอบถัดไป`, route: 'econ', action: 'ดูสถานะอุปกรณ์' };
  } else if (Number(ec.netProfitPerHr) < 0) {
    tip = { title: 'ฟาร์มรอบนี้ขาดทุน', body: `ประมาณ ${fmtNum(ec.netProfitPerHr)} เหรียญ/ชม. · ตรวจค่ายาและมูลค่าของที่ได้`, route: 'econ', action: 'ดูรายรับและค่ายา' };
  } else if (Math.abs(gap) >= 4) {
    tip = { title: 'เลเวลแมพอาจไม่เหมาะ', body: `เลเวลต่างจากมอน ${gap > 0 ? '+' : ''}${gap} · ลองเทียบแมพที่เลเวลใกล้กัน`, route: 'maplv', action: 'เลือกแมพแนะนำ' };
  } else if ((s.skills || []).some((sk) => Number(sk.sharePct) >= 60)) {
    const top = s.skills.slice().sort((a, b) => (Number(b.totalDmg) || 0) - (Number(a.totalDmg) || 0))[0];
    tip = { title: 'ดาเมจกระจุกที่สกิลหลัก', body: `${skillName(top)} ทำดาเมจ ${Number(top.sharePct).toFixed(1)}% · ลองเทียบบิลด์ก่อนเปลี่ยนหลายอย่าง`, route: 'lab', action: 'ทดลองบิลด์' };
  } else if ((Number(k.deaths) || 0) > 0) {
    tip = { title: 'มีการตายในรอบนี้', body: `${k.deaths} ครั้ง · เช็กดาเมจที่ได้รับและการฮีลเพื่อหาสาเหตุ`, route: 'econ', action: 'ดูการอยู่รอด' };
  } else {
    tip = { title: 'ดูสกิลที่สร้างดาเมจ', body: 'อันดับสกิลและรายละเอียดรูนช่วยบอกได้ว่าควรเริ่มปรับตรงไหน', route: 'combat', action: 'เปิดอันดับสกิล' };
  }

  box.innerHTML = `<div class="overview-next-copy"><span class="overview-next-eyebrow">แนะนำจากรอบนี้</span><b>${esc(tip.title)}</b><span>${esc(tip.body)}</span></div><button class="btn overview-next-action" type="button" data-overview-route="${esc(tip.route)}">${esc(tip.action)} <span aria-hidden="true">→</span></button>`;
  box.classList.toggle('hidden', !hasCombatData(s));
}

function renderOverview() {
  const s = state.summary;
  const k = s.kpis;
  const h = s.hero;

  $('sessionTimer').textContent = `เวลาเก็บ ${fmtDurMs(s.elapsedMs)} · ต่อสู้จริง ${fmtDurMs(s.activeCombatMs)}`;
  for (const b of $('dpsModeSeg').querySelectorAll('.seg')) {
    const active = b.dataset.mode === s.dpsMode;
    b.classList.toggle('active', active);
    b.setAttribute('aria-pressed', String(active));
  }

  const activity = hasCombatData(s);
  $('overviewHint')?.classList.toggle('hidden', activity);
  $('overviewSparkCard')?.classList.toggle('hidden', !activity);
  $('sparkRangeLabel').textContent = `(${state.sparkRangeSeconds} วิล่าสุด)`;
  for (const option of $('sparkRangeSeg').querySelectorAll('[data-spark-range]')) {
    const active = Number(option.dataset.sparkRange) === state.sparkRangeSeconds;
    option.classList.toggle('active', active);
    option.setAttribute('aria-pressed', String(active));
  }
  renderOverviewNextStep(s);

  $('expSessionBadge').innerHTML = `รอบนี้ <span class="gold">+${esc(fmtNum(k.totalXp))} EXP ฐาน</span> · <span class="green">+${esc(fmtNum(k.totalJobXp))} EXP อาชีพ</span>`;
  const baseValTxt = k.baseMaxed ? 'MAX' : `${fmtNum(h.xp)}/${fmtNum(h.xpNext)} (${(k.xpPct ?? 0).toFixed(1)}%)`;
  const jobValTxt = k.jobMaxed ? 'MAX' : `${fmtNum(h.jobXp)}/${fmtNum(h.jobXpNext)} (${(k.jobXpPct ?? 0).toFixed(1)}%)`;
  const baseGainTxt = k.baseLvGained > 0 ? ` <span class="badge good">+${k.baseLvGained}</span>` : '';
  const jobGainTxt = k.jobLvGained > 0 ? ` <span class="badge good">+${k.jobLvGained}</span>` : '';
  $('expProgressBox').innerHTML = `
    <div class="exp-row">
      <div class="bar-row-top">
        <span><b>เลเวลฐาน ${h.lv}${h.lvMax ? '/' + h.lvMax : ''}</b>${baseGainTxt}</span>
        <span class="mono gold">${esc(baseValTxt)}</span>
      </div>
      <div class="bar-track"><div class="bar-fill base" style="width:${(k.xpPct ?? 0).toFixed(1)}%"></div></div>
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
      <div class="bar-track"><div class="bar-fill job" style="width:${(k.jobXpPct ?? 0).toFixed(1)}%"></div></div>
      <div class="exp-meta">
        <span class="mono">${fmtNum(k.jobXpPerMin)}/m · ${fmtNum(k.jobXpPerHr)}/h</span>
        <span>ETA ${k.jobMaxed ? 'MAX' : fmtEtaSec(k.jobXpEtaSec)}</span>
      </div>
    </div>
  `;

  if (activity) drawSparkline((s.sparkline || []).slice(-state.sparkRangeSeconds));
  else clearSparkline();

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
  const chartStyle = getComputedStyle(canvas);
  const chartColor = (token, fallback) => chartStyle.getPropertyValue(token).trim() || fallback;

  let maxVal = 10;
  for (const p of points) maxVal = Math.max(maxVal, p.dps, p.dtps);

  // Subtle horizontal grid
  ctx.strokeStyle = chartColor('--chart-grid', 'rgba(151,176,205,.15)');
  ctx.lineWidth = 1;
  ctx.setLineDash([2, 4]);
  for (const f of [0.25, 0.5, 0.75]) {
    const y = h - f * (h - 14) - 4;
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
  }
  ctx.setLineDash([]);

  const xAt = (i) => (i / Math.max(1, points.length - 1)) * w;
  const yAt = (v) => h - 4 - (v / maxVal) * (h - 18);

  // DTPS red fill
  ctx.beginPath();
  ctx.moveTo(0, h - 4);
  for (let i = 0; i < points.length; i++) ctx.lineTo(xAt(i), yAt(points[i].dtps));
  ctx.lineTo(w, h - 4);
  ctx.closePath();
  ctx.fillStyle = chartColor('--chart-dtps-fill', 'rgba(255,119,127,.18)');
  ctx.fill();

  // DPS cyan line
  ctx.beginPath();
  for (let i = 0; i < points.length; i++) {
    const x = xAt(i), y = yAt(points[i].dps);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.strokeStyle = chartColor('--chart-dps', '#56d7f5');
  ctx.lineWidth = 2;
  ctx.stroke();

  // Max label
  ctx.fillStyle = chartColor('--muted', '#91a2bd');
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

  const rankedSkills = list.filter((sk) => Number(sk.totalDmg) > 0).slice().sort((a, b) => b.totalDmg - a.totalDmg).slice(0, 5);
  $('combatTopSkills').innerHTML = rankedSkills.length
    ? rankedSkills.map((sk, i) => {
        const color = elColor(sk.element);
        const share = Math.max(0, Math.min(100, Number(sk.sharePct) || 0));
        return `<div class="combat-rank-row">
          <span class="combat-rank-no">${i + 1}</span>
          <span class="combat-rank-icon">${skillIcon(sk, 20)}</span>
          <div class="combat-rank-main"><div class="combat-rank-head"><b>${esc(skillName(sk))}</b><span>${fmtNum(sk.totalDmg)} <small>(${share.toFixed(1)}%)</small></span></div><div class="bar-track"><div class="bar-fill" style="width:${share}%;background:${color}"></div></div></div>
        </div>`;
      }).join('')
    : '<div class="muted">ยังไม่มีสกิลที่ทำดาเมจ</div>';
  const skillDetails = document.querySelector('.combat-skill-details');
  const detailSummary = skillDetails?.querySelector('summary');
  if (detailSummary) detailSummary.textContent = `ดูสกิลทั้งหมดและรายละเอียดรูน (${list.length} รายการ)`;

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
                    <td>${statusIcon(d.id, 16) || elementIcon(d.element, 16)}<b style="margin-left:4px">${esc(d.name)}</b>${tag}</td>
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

  $('survivalBadge').textContent = `ตาย: ${k.deaths} · หลบ: ${(k.dodgeRate ?? 0).toFixed(1)}%`;
  $('survivalGrid').innerHTML = [
    { k: 'ดาเมจที่โดน (รวม / 60 วิ)', v: `${fmtNum(k.dtpsTotal)} / ${fmtNum(k.dtps60)}`, c: 'red' },
    { k: 'โดนรวมทั้งรอบ', v: fmtNum(k.totalDmgTaken), c: 'red' },
    { k: 'ฮีลที่ได้รับ (60 วิ)', v: `${fmtNum(k.hps60)}/วิ`, c: 'green' },
    { k: 'หลบ / โชคช่วย', v: `${(k.dodgeRate ?? 0).toFixed(1)}% (${k.luckyDodges})`, c: 'cyan' },
    { k: 'ความทนทานต่ำสุด', v: `${h.minDur}%`, c: h.minDur < 25 ? 'red' : '' },
    { k: 'น้ำหนักที่แบก', v: `${h.loadPct}%`, c: h.loadPct >= 80 ? 'amber' : '' },
  ]
    .map((x) => `<div class="mini-box"><div class="k">${esc(x.k)}</div><div class="v ${x.c}">${esc(x.v)}</div></div>`)
    .join('');

  $('crowdBadge').textContent = `ผู้เล่น: ${s.map.players} · มอน: ${s.map.mobs}`;
  const profit = Number(ec.netProfitPerHr) || 0;
  $('econHeadline').innerHTML = `<div class="econ-net-label">กำไรสุทธิโดยประมาณ</div><div class="econ-net-value ${profit >= 0 ? 'green' : 'red'}">${profit >= 0 ? '+' : ''}${fmtNum(profit)} <small>เหรียญ / ชม.</small></div><div class="econ-net-note">คำนวณจากข้อมูลเศรษฐกิจของรอบปัจจุบัน · ใช้ดูแนวโน้ม ไม่ใช่ยอดขายจริง</div>`;
  const coinDelta = Number(ec.coinsDelta) || 0;
  const materialGain = Math.max(0, Number(ec.matValDelta) || 0);
  const flowMax = Math.max(1, Math.abs(coinDelta), materialGain);
  $('econFlow').innerHTML = [
    { label: 'เหรียญเปลี่ยนแปลง', value: coinDelta, color: coinDelta < 0 ? 'var(--red)' : 'var(--gold)' },
    { label: 'มูลค่าวัตถุดิบ', value: materialGain, color: 'var(--cyan)' },
  ].map((x) => `<div class="econ-flow-row"><div class="econ-flow-top"><span>${x.label}</span><b>${x.value > 0 ? '+' : ''}${fmtNum(x.value)} <small>เหรียญ</small></b></div><div class="econ-flow-track"><i style="width:${Math.max(0, Math.min(100, (Math.abs(x.value) / flowMax) * 100)).toFixed(1)}%;background:${x.color}"></i></div></div>`).join('');
  $('econPotCostHeadline').textContent = `${fmtNum(ec.potCostPerHr)} เหรียญ`;
  $('econDpsPotHeadline').textContent = fmtNum(ec.dpsPerPot);
  $('econIncomeGrid').innerHTML = [
    { k: 'ค่ายารวม / ชม.', v: `${fmtNum(ec.potCostPerHr)} เหรียญ`, c: 'amber' },
    { k: 'ยา HP เหลือเวลา', v: ec.hpPotEtaMin != null ? `${ec.hpPotEtaMin.toFixed(0)} นาที` : 'ไม่จำกัด', c: '' },
    { k: 'ยา SP เหลือเวลา', v: ec.spPotEtaMin != null ? `${ec.spPotEtaMin.toFixed(0)} นาที` : 'ไม่จำกัด', c: '' },
  ]
    .map((x) => `<div class="mini-box"><div class="k">${esc(x.k)}</div><div class="v ${x.c}">${esc(x.v)}</div></div>`)
    .join('');

  $('econEffGrid').innerHTML = [
    { k: 'ดาเมจต่อการใช้ยา', v: fmtNum(ec.dpsPerPot), c: 'cyan' },
    { k: 'ดาเมจต่อ 1 เหรียญ', v: fmtNum(ec.dmgPerCoin), c: 'cyan' },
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
    <span>ร่ายไม่สำเร็จ: <b title="บัฟที่ร่ายออกแล้วล้ม">${ex.castPush}</b> · ยกเลิก: <b title="บัฟที่ยกเลิกการร่าย">${ex.castCancel}</b></span>
    ${errSummary ? `<span>ถูกปฏิเสธ: <b>${esc(errSummary)}</b></span>` : ''}
  `;
}

function bossClock(ms) {
  const d = new Date(Number(ms));
  if (!Number.isFinite(d.getTime())) return '—';
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getHours())}:${p(d.getMinutes())}`;
}
function bossCountdown(ms) {
  const sec = Math.max(0, Math.floor(Number(ms) / 1000));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const p = (n) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${p(m)}:${p(s)}` : `${p(m)}:${p(s)}`;
}
const BOSS_RACE_FILTERS = [
  ['all', 'ทั้งหมด'],
  ['soon', 'ใกล้เกิด'],
  ['live', 'กำลังแข่ง'],
];
function bossEncounterArt(b) {
  const hit = bossArtOf(b?.finalKey, b?.key, b?.type, b?.id, b?.monster, b?.name, b?.finalName);
  if (hit && MONSTER_IMAGE_IDS.has(hit.id)) return { id: hit.id, hue: 0, el: hit.el };
  // fallback: match boss by name substring
  const cand = [b?.finalKey, b?.key, b?.type, b?.id, b?.monster, b?.name, b?.finalName].filter(Boolean).map(String);
  for (const c of cand) {
    const low = c.toLowerCase();
    const found = BOSSES.find(([id, th, en]) =>
      low.includes(String(id).toLowerCase()) ||
      low.includes(String(th).toLowerCase()) ||
      low.includes(String(en).toLowerCase()) ||
      String(th).toLowerCase().includes(low) ||
      String(en).toLowerCase().includes(low)
    );
    if (found && MONSTER_IMAGE_IDS.has(found[0])) return { id: found[0], hue: 0, el: found[3] || 'neutral' };
  }
  const art = monsterArtOf(b?.type || b?.name || '');
  return { id: art.id, hue: art.hue, el: hit?.el || 'neutral' };
}
function bossArtImg(art, cls) {
  const hue = art.hue ? `filter:hue-rotate(${art.hue}deg);` : '';
  const inner = MONSTER_IMAGE_IDS.has(art.id)
    ? `<img src="assets/m/${esc(art.id)}.webp" alt="" loading="lazy" style="${hue}" onerror="this.style.display='none'">`
    : '<span class="boss-race-fallback">?</span>';
  return `<span class="${cls}">${inner}</span>`;
}
// เรลิกบอส: ไอคอนรูป + การ์ดข้อดี/ข้อเสีย
function relicArtImg(r, size = 34) {
  if (r.img) return `<img src="${esc(r.img)}" alt="" loading="lazy" style="width:${size}px;height:${size}px" onerror="this.style.display='none'">`;
  return elementIcon(r.el === 'undead' ? 'ghost' : r.el, size);
}
function relicBadge(r) {
  if (!r) return '';
  return `<span class="boss-item-badge" style="--bd:${r.border}" title="เรลิก: ${esc(r.n)}" aria-label="เรลิก ${esc(r.n)}">${relicArtImg(r, 14)}</span>`;
}
function relicCard(r) {
  return `<div class="boss-relic" style="--bd:${r.border};--bdglow:${r.glow}">
    <div class="boss-relic-art">${relicArtImg(r, 26)}</div>
    <div class="boss-relic-body">
      <div class="boss-relic-name">${esc(r.n)} <small>${esc(r.en)}</small></div>
      <div class="boss-relic-line"><span class="boss-relic-tag is-good">ข้อดี</span><span>${esc(r.gain)}</span></div>
      <div class="boss-relic-line"><span class="boss-relic-tag is-bad">ข้อเสีย</span><span>${esc(r.price)}</span></div>
    </div>
  </div>`;
}
function bossRelicsCard(tabs = '') {
  return `<div class="boss-card boss-relics-card">
    ${tabs}
    <div class="boss-race-top">
      <div class="boss-race-heading">
        <div class="boss-race-rules">ของพิเศษที่บอสดรอปตามธาตุ · ใส่ได้ 2 ชิ้น · วิกิมีแค่ความสามารถ ไม่มีรูป</div>
      </div>
      <div class="boss-race-kpis"><span class="boss-race-kpi"><b>${RELIC_ORDER.length}</b>ชิ้น</span></div>
    </div>
    <div class="boss-relics-grid">${RELIC_ORDER.map((k) => relicCard(RELICS[k])).join('')}</div>
  </div>`;
}
const BOSS_RARITY_TH = { common: 'ธรรมดา', uncommon: 'ไม่สามัญ', rare: 'หายาก', epic: 'เอพิค', legend: 'ตำนาน', legendary: 'ตำนาน', mythic: 'มิธิค' };
const BOSS_SLOT_TH = {
  weapon: 'อาวุธ', top: 'เสื้อ', pants: 'กางเกง', shoes: 'รองเท้า', hat: 'หมวก',
  acc: 'เครื่องประดับ', accessory: 'เครื่องประดับ', instrument: 'เครื่องดนตรี', shield: 'โล่', cape: 'ผ้าคลุม', robe: 'ชุดคลุม',
};
const BOSS_STATUS_TH = {
  burn: 'ติดเผา', poison: 'ติดพิษ', bleed: 'เลือดออก', freeze: 'แข็ง', slow: 'ช้า',
  blind: 'ตาบอด', stun: 'มึน', sleep: 'หลับ', silence: 'ปิดปาก', curse: 'คําสาป',
};
const BOSS_RACE_ICON = {
  plant: '🌿', brute: '🐾', insect: '🪲', undead: '💀', spirit: '👻',
  formless: '🌀', dragon: '🐉', human: '🧍',
};
const BOSS_SLOT_ICON = {
  weapon: '⚔️', top: '👕', pants: '👖', shoes: '👟', hat: '🎩', acc: '💍',
  accessory: '💍', instrument: '🎻', shield: '🛡️', cape: '🧣', robe: '🧥', item: '📦',
};
function wikiItemIcon(id, size) {
  const idx = WIKI_ITEM_ATLAS.index[id];
  if (idx == null) return '';
  const col = idx % WIKI_ITEM_ATLAS.cols;
  const row = Math.floor(idx / WIKI_ITEM_ATLAS.cols);
  return `<i class="game-icon game-icon--item" style="width:${size}px;height:${size}px;background-image:url('${WIKI_ITEM_ATLAS.url}');background-size:${WIKI_ITEM_ATLAS.cols * size}px auto;background-position:-${col * size}px -${row * size}px"></i>`;
}
function bossDropIcon(it, size = 24) {
  if (it.id && WIKI_ITEM_ATLAS.index[it.id] != null) return wikiItemIcon(it.id, size);
  if (it.id && MAT_ATLAS.index[it.id] != null) return atlasIcon(MAT_ATLAS, it.id, size);
  const glyph = BOSS_SLOT_ICON[it.k] || BOSS_SLOT_ICON.item;
  return `<span class="boss-drop-glyph" style="width:${size}px;height:${size}px;font-size:${Math.round(size * 0.62)}px">${glyph}</span>`;
}
function bossArmorIcon(armKey, size = 14) {
  return armKey ? `<img class="boss-inline-icon" src="assets/armours/${esc(armKey)}.webp" width="${size}" height="${size}" alt="" title="เกราะ ${esc(armKey)}" draggable="false">` : '';
}
function bossRaceIcon(raceKey) {
  return `<span class="boss-emoji" title="เผ่า">${BOSS_RACE_ICON[raceKey] || '🐾'}</span>`;
}
function bossPct(p) {
  const v = Number(p) || 0;
  if (v >= 1) return '100%';
  const n = v * 100;
  if (n >= 10) return `${Math.round(n)}%`;
  if (n >= 1) return `${n.toFixed(1)}%`;
  if (n >= 0.1) return `${n.toFixed(2)}%`;
  return `${n.toFixed(3)}%`;
}
function bossStatusLabel(id) {
  return BOSS_STATUS_TH[id] || DOT_META[id]?.name || id || '';
}
function bossArtOfId(id) {
  const hit = bossArtOf(id);
  return { id: hit?.id || id, hue: 0, el: hit?.el || 'neutral' };
}
function bossElWarn(activeEl, bossEl) {
  try {
    if (!activeEl || !bossEl || activeEl !== bossEl) return '';
    return `<div class="boss-el-warn">⚠️ ธาตุที่ใช้ (${esc(elName(activeEl))}) ตรงกับธาตุบอส — ดาเมจอาจเป็น 0</div>`;
  } catch (e) { return ''; }
}
function bossDetailView(d) {
  const art = bossArtOfId(d.id);
  const atk = Array.isArray(d.atk) && d.atk.length >= 2 ? `${fmtNum(d.atk[0])}–${fmtNum(d.atk[1])}` : '—';
  const stats = [
    ['HP', fmtNum(d.hp)], ['ATK', atk], ['DEF', d.def != null ? fmtNum(d.def) : '—'], ['MDEF', d.mdef != null ? fmtNum(d.mdef) : '—'],
    ['HIT', d.hit != null ? fmtNum(d.hit) : '—'], ['FLEE', d.flee != null ? fmtNum(d.flee) : '—'],
    ['EXP', d.exp != null ? fmtNum(d.exp) : '—'], ['Job EXP', d.jexp != null ? fmtNum(d.jexp) : '—'],
    ['ความเร็ว', d.spd != null ? fmtNum(d.spd) : '—'], ['เกิดใหม่', d.respawn ? `${Math.round(d.respawn / 60)} นาที` : '—'],
  ];
  const allMaps = d.maps || [];
  const activeEl = state.summary?.activeElement || null;
  const elWarn = activeEl && d.el && activeEl === d.el
    ? `<div class="boss-el-warn">⚠️ ธาตุที่ใช้ (${esc(elName(activeEl))}) ตรงกับธาตุบอส — ดาเมจอาจเป็น 0</div>`
    : '';
  const mapsShort = allMaps.length > 4 ? `${allMaps.slice(0, 4).join(' · ')} +${allMaps.length - 4} แผนที่` : allMaps.join(' · ');
  const relic = relicOf(d.id, d.el);
  const drops = [...(d.drops || [])].sort((a, c) => (c.p || 0) - (a.p || 0));
  const dropChips = drops
    .map((it) => `<div class="boss-drop${it.r ? ' boss-drop--' + esc(it.r) : ''}">
      ${bossDropIcon(it)}
      <div class="boss-drop-body">
        <span class="boss-drop-name" title="${esc(it.n)}">${esc(it.n)}</span>
        <span class="boss-drop-meta"><span>${esc(BOSS_SLOT_TH[it.k] || 'ไอเทม')}</span>${it.lv ? `<span>Lv ${it.lv}</span>` : ''}${it.r ? `<span>${esc(BOSS_RARITY_TH[it.r] || it.r)}</span>` : ''}<b title="อัตราดรอปต่อการฆ่า 1 ครั้ง">${bossPct((Number(it.p) || 0) / 100)}</b></span>
      </div>
    </div>`)
    .join('');
  const matChips = (d.mats || [])
    .map((it) => `<div class="boss-drop boss-drop--mat">
      ${bossDropIcon(it)}
      <div class="boss-drop-body">
        <span class="boss-drop-name" title="${esc(it.n)}">${esc(it.n)}</span>
        <span class="boss-drop-meta"><span>วัตถุดิบ</span><b>${bossPct(it.p)}</b></span>
      </div>
    </div>`)
    .join('');
  const pills = [
    `<span class="boss-pill boss-pill--drop" style="--bd:${relic.border}" title="เรลิกของบอสนี้ (ไม่มีรูปในวิกิ)">${relicArtImg(relic, 13)}${esc(relic.n)}</span>`,
    d.story ? '<span class="boss-pill">บอสเนื้อเรื่อง</span>' : '<span class="boss-pill">บอสแผนที่</span>',
    `<span class="boss-pill">${elementIcon(d.el, 13)}${esc(elName(d.el))}</span>`,
    d.race ? `<span class="boss-pill">${bossRaceIcon(d.raceKey)}${esc(d.race)}</span>` : '',
    d.arm ? `<span class="boss-pill">${bossArmorIcon(d.armKey, 13)}${esc(d.arm)}</span>` : '',
    d.atkEl && d.atkEl !== d.el ? `<span class="boss-pill">${elementIcon(d.atkEl, 13)}โจมตี ${esc(elName(d.atkEl))}</span>` : '',
    d.st ? `<span class="boss-pill">${statusIcon(d.st, 13)}${esc(bossStatusLabel(d.st))}</span>` : '',
    d.rune && d.rune.n ? `<span class="boss-pill">${runeIcon(d.rune.n, 1, 14)}${esc(RUNES[d.rune.n]?.n || d.rune.n)} ${bossPct(d.rune.p)}</span>` : '',
  ].filter(Boolean).join('');
  return `<div class="boss-card boss-info-card has-boss-drop" style="--bd:${relic.border};--bdglow:${relic.glow}">
    <div class="boss-info-top">
      <button type="button" class="boss-back" data-boss-back>‹ กลับ</button>
      <span class="boss-info-eyebrow">ข้อมูลบอส</span>
    </div>
    <div class="boss-info-head">
      ${bossArtImg(art, 'boss-info-art')}
      <div class="boss-info-id">
        <div class="boss-info-name">${esc(d.name)} <span class="boss-info-lv">Lv ${d.lv || '?'}</span></div>
        <div class="boss-info-en">${esc(d.en || '')}</div>
        <div class="boss-info-pills">${pills}</div>
      </div>
    </div>
    <div class="boss-info-maps"><span class="boss-info-label">แผนที่</span><span title="${esc((d.maps || []).join(' · '))}">${esc(mapsShort || 'ไม่ทราบแผนที่')}</span>${(d.maps || []).length ? `<button type="button" class="boss-race-map-btn" data-boss-detail-map="${esc((d.maps || [])[0] || '')}" data-boss-detail-name="${esc(d.name || '')}" title="เปิดแผนที่ของบอสนี้ในจอเกม" aria-label="เปิดแผนที่ในเกม"><svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18l-6 3V6l6-3 6 3 6-3v15l-6 3-6-3z" /><path d="M9 3v15M15 6v15" /></svg></button>` : ''}</div>
    ${bossElWarn(activeEl, d.el)}
    <div class="boss-stats boss-info-stats">
      ${stats.map(([k, v]) => `<div class="boss-stat"><div class="k">${k}</div><div class="v">${v}</div></div>`).join('')}
    </div>
    <div class="boss-info-sec boss-relic-sec">
      <div class="boss-info-sec-hd"><span>เรลิกบอส</span><span class="muted">ของพิเศษจากบอสนี้</span></div>
      ${relicCard(relic)}
    </div>
    <div class="boss-info-sec">
      <div class="boss-info-sec-hd"><span>ของดรอป</span><span class="muted">${drops.length} รายการ</span></div>
      <div class="boss-drop-grid">${dropChips || '<div class="muted" style="padding:6px 2px">ไม่มีข้อมูลของดรอป</div>'}</div>
    </div>
    ${matChips ? `<div class="boss-info-sec">
      <div class="boss-info-sec-hd"><span>วัตถุดิบ</span><span class="muted">${(d.mats || []).length} รายการ</span></div>
      <div class="boss-drop-grid">${matChips}</div>
    </div>` : ''}
    <div class="boss-info-foot">ข้อมูลจากวิกิ Night Camp · อัตราดรอปเป็น % ต่อการฆ่า 1 ครั้ง</div>
  </div>`;
}
function bindBossDetail(container) {
  container.querySelectorAll('[data-boss-back]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.bossDetailId = '';
      state.bossDetailSig = '';
      renderSafely();
    });
  });
  container.querySelectorAll('[data-boss-detail-map]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      e.preventDefault();
      const mapName = btn.dataset.bossDetailMap || '';
      const name = btn.dataset.bossDetailName || '';
      if (!mapName) return;
      if (showBossMapPickerFromDetail({ mon: '', area: '', areaName: '', mapName: '', name }, state.bossDetailId)) return;
      // Boss detail only knows map names; ask the game to resolve the area.
      requestBossAreaMaps({ mon: '', area: '', areaName: '', mapName, name });
    });
  });
}
let bossTickTimer = 0;
function tickBossCountdowns() {
  const now = Date.now();
  let dueSpawn = false;
  document.querySelectorAll('#bossPageContainer [data-countdown]').forEach((el) => {
    const target = Number(el.dataset.countdown) || 0;
    const text = bossCountdown(target - now);
    if (el.textContent !== text) el.textContent = text;
    const done = target > 0 && target - now <= 0;
    if (done && !el.classList.contains('done')) dueSpawn = true;
    el.classList.toggle('done', done);
  });
  // ถึงเวลาเกิดพอดี: ให้ renderAlerts ตรวจขอบการเกิดทันที (ไม่ต้องรอ snapshot ถัดไป)
  // summary ส่งถี่ ~1 วิเมื่อเกมส่ง snapshot แต่เมื่อนิ่งอาจไม่มีรอบใหม่ — ตัวนับเป็นตัวบอกเวลาที่เชื่อถือได้ในจอนี้
  if (dueSpawn && state.summary) { try { renderAlerts(state.summary); } catch (_) { /* ignore */ } }
}
function ensureBossTicker() {
  tickBossCountdowns();
  if (bossTickTimer) return;
  bossTickTimer = setInterval(() => {
    if (state.activeTab !== 'boss' || !document.querySelector('#bossPageContainer [data-countdown]')) {
      clearInterval(bossTickTimer);
      bossTickTimer = 0;
      return;
    }
    tickBossCountdowns();
  }, 1000);
}
function bossViewTabs(fightCount, view) {
  const n = Number(fightCount) || 0;
  return `<div class="boss-view-tabs">
    <button type="button" class="boss-view-tab${view === 'race' ? ' active' : ''}" data-boss-view="race">แข่งล่าบอส</button>
    <button type="button" class="boss-view-tab${view === 'fight' ? ' active' : ''}" data-boss-view="fight">สู้บอส${n ? ` <span>${n}</span>` : ''}</button>
    <button type="button" class="boss-view-tab${view === 'relics' ? ' active' : ''}" data-boss-view="relics">เรลิกบอส</button>
  </div>`;
}
function bindBossViewTabs(container) {
  container.querySelectorAll('[data-boss-view]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.disabled) return;
      state.bossView = btn.dataset.bossView;
      state.bossViewManualUntil = Date.now() + 5000;
      saveBossUi();
      renderSafely();
    });
  });
}
function openBossMapNow(fields) {
  const payload = {
    mapId: fields.mapId || '',
    mon: fields.mon || '',
    area: fields.area || '',
    areaName: fields.areaName || '',
    mapName: fields.mapName || '',
    name: fields.name || '',
    tabId: state.selectedTabId
  };
  if (!payload.mapId && !payload.mon && !payload.area && !payload.mapName) return;
  try { window.telemetryBridge?.send({ cmd: 'openBossMap', ...payload }); } catch { /* ignore */ }
}
function closeBossMapPicker() {
  const picker = document.querySelector('.boss-map-picker');
  if (picker) picker.remove();
  state.bossMapPickerOpen = null;
  document.removeEventListener('keydown', onBossMapPickerKey, true);
}
function refreshOpenBossMapPicker() {
  const open = state.bossMapPickerOpen;
  if (!open) return;
  const picker = document.querySelector('.boss-map-picker');
  if (!picker) { state.bossMapPickerOpen = null; return; }
  const toast = bossToastForPending(open.pending);
  picker.querySelectorAll('[data-boss-pick]').forEach((btn) => {
    const match = (open.maps || []).find((m) => String(m.id) === btn.dataset.bossPick);
    const on = !!match && isAliveToastMap(match, toast);
    btn.classList.toggle('is-toast-map', on);
    if (on && toast?.text) btn.setAttribute('title', toast.text); else btn.removeAttribute('title');
    btn.toggleAttribute('aria-current', on);
  });
  const sub = picker.querySelector('.boss-map-picker-sub');
  if (sub) {
    const live = toast?.text ? ` · #toast: ${toast.text}` : '';
    const base = `${open.pending.name || 'บอส'} · ${open.pending.areaName || open.pending.area || open.pending.mapName || 'ไม่ทราบย่าน'}`;
    if (sub.textContent !== base + live) sub.textContent = base + live;
  }
}
function onBossMapPickerKey(event) {
  if (event.key === 'Escape') {
    event.preventDefault();
    closeBossMapPicker();
  }
}
function showBossMapPickerFromDetail(pending, bossId) {
  const detail = bossId ? BOSS_DETAIL_BY_ID.get(bossId) : null;
  const maps = detail && Array.isArray(detail.maps) ? detail.maps : [];
  if (maps.length <= 1) return false;
  showBossMapPicker(pending, maps.map((n) => ({ id: n, name: n })));
  return true;
}
function toastAliveMaps(toast) {
  if (!toast) return [];
  // แมพปลายทางจริงของข่าว: ชื่อสุดท้ายในวงเล็บ "(แมพที่เราอยู่ · แมพปลายทาง)" — ห้ามเอาแมพแรกมาใช้
  if (toast.destMap) return [toast.destMap];
  if (Array.isArray(toast.liveMaps) && toast.liveMaps.length) return toast.liveMaps;
  const names = Array.isArray(toast.mapNames) ? toast.mapNames : [];
  // ข้อมูลเก่าที่ยังไม่มี destMap: อ่านปลายทางจากข้อความดิบ ถ้าอ่านได้ใช้ตัวนั้นตัวเดียวก่อน
  const fromText = toast.text ? bossToastDestMap(toast.text, names) : '';
  if (fromText) return [fromText];
  return names;
}
function isAliveToastMap(m, toast) {
  const name = m?.name || '';
  // dead ชนะ alive: ข้อความตายห้ามไฮไลต์แมพว่ามีชีวิตเด็ดขาด
  return !!name && !toast?.dead && toast?.alive === true && toastAliveMaps(toast).includes(name);
}
function bossToastForPending(pending) {
  const byKey = state.summary?.bossRace?.bossToast || {};
  const keys = [pending?.mon, pending?.bossId, pending?.key].filter(Boolean);
  for (const k of keys) if (byKey[k]) return byKey[k];
  return Object.values(byKey).find((v) => v?.text && pending?.name && v.text.includes(pending.name)) || null;
}
function showBossMapPicker(pending, maps) {
  closeBossMapPicker();
  const picker = document.createElement('div');
  picker.className = 'boss-map-picker';
  const toast = bossToastForPending(pending);
  picker.innerHTML = `<div class="boss-map-picker-card" role="dialog" aria-modal="true" aria-labelledby="bossMapPickerTitle">
    <div class="boss-map-picker-head">
      <b id="bossMapPickerTitle">เลือกแผนที่ของบอส</b>
      <button type="button" class="boss-map-picker-close" data-boss-map-close aria-label="ปิด">×</button>
    </div>
    <div class="boss-map-picker-sub">${esc(pending.name || 'บอส')} · ${esc(pending.areaName || pending.area || pending.mapName || 'ไม่ทราบย่าน')}${toast?.text ? ` · #toast: ${esc(toast.text)}` : ''}</div>
    <div class="boss-map-picker-list">
      ${maps.map((m) => `<button type="button" class="boss-map-pick${isAliveToastMap(m, toast) ? ' is-toast-map' : ''}" data-boss-pick="${esc(m.id)}" ${isAliveToastMap(m, toast) ? `title="${esc(toast.text)}"` : ''}>
        <span>${esc(m.name || m.id)}</span>${m.lv ? `<small>${esc(m.lv)}</small>` : ''}
      </button>`).join('')}
    </div>
  </div>`;
  state.bossMapPickerOpen = { pending: { ...pending }, maps: maps.map((m) => ({ ...m })) };
  picker.addEventListener('click', (event) => {
    if (!(event.target instanceof Element)) return;
    if (event.target === picker || event.target.closest('[data-boss-map-close]')) {
      closeBossMapPicker();
      return;
    }
    const pick = event.target.closest('[data-boss-pick]');
    if (!pick) return;
    const mapId = pick.dataset.bossPick || '';
    if (!mapId) return;
    closeBossMapPicker();
    openBossMapNow({ ...pending, mapId });
  });
  document.body.append(picker);
  document.addEventListener('keydown', onBossMapPickerKey, true);
  picker.querySelector('[data-boss-pick]')?.focus();
}
function handleBossMaps(msg) {
  const pending = state.bossMapPending;
  if (!pending || pending.requestId !== msg.requestId) return;
  state.bossMapPending = null;
  const maps = (Array.isArray(msg.maps) ? msg.maps : []).filter((m) => m && m.id);
  if (!maps.length) {
    // No map metadata from the game: still open the area tab so the player can pick.
    openBossMapNow(pending);
    return;
  }
  const exact = pending.mapName && maps.find((m) => (m.name || '') === pending.mapName);
  if (exact) {
    openBossMapNow({ ...pending, mapId: exact.id });
    return;
  }
  if (maps.length === 1) {
    openBossMapNow({ ...pending, mapId: maps[0].id });
    return;
  }
  // A whole region can hold dozens of maps; the in-game map already groups those,
  // so only show our chooser when the area is small enough to pick from.
  if (maps.length > 12) {
    openBossMapNow(pending);
    return;
  }
  showBossMapPicker(pending, maps);
}
function requestBossAreaMaps(fields) {
  state.bossMapRequestSeq += 1;
  const requestId = `boss-map-${Date.now()}-${state.bossMapRequestSeq}`;
  state.bossMapPending = { requestId, ...fields };
  try {
    window.telemetryBridge?.send({
      cmd: 'bossAreaMaps',
      requestId,
      area: fields.area,
      areaName: fields.areaName,
      mapName: fields.mapName,
      tabId: state.selectedTabId
    });
  } catch { /* ignore */ }
  // If the game view is busy, fall back to opening the area rather than doing nothing.
  window.setTimeout(() => {
    if (state.bossMapPending?.requestId !== requestId) return;
    const pending = state.bossMapPending;
    state.bossMapPending = null;
    openBossMapNow(pending);
  }, 4500);
}

function bindBossRaceControls(container) {
  container.querySelectorAll('[data-race-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (state.bossRaceFilter === btn.dataset.raceFilter) return;
      state.bossRaceFilter = btn.dataset.raceFilter;
      state.bossRaceScroll = 0;
      renderSafely();
      const list = container.querySelector('.boss-race-list');
      if (list) list.scrollTop = 0;
    });
  });
  container.querySelectorAll('[data-race-element]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const el = btn.dataset.raceElement || 'all';
      if (state.bossRaceElement === el) return;
      state.bossRaceElement = el;
      state.bossRaceScroll = 0;
      saveBossUi();
      renderSafely();
      const list = container.querySelector('.boss-race-list');
      if (list) list.scrollTop = 0;
    });
  });
  container.querySelectorAll('[data-boss-watch-btn]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      e.preventDefault();
      const watchKey = btn.dataset.bossWatch || '';
      if (!watchKey) return;
      const watchName = btn.dataset.bossWatchName || watchKey;
      if (state.bossWatch.has(watchKey)) state.bossWatch.delete(watchKey);
      else state.bossWatch.add(watchKey);
      if (!state.bossWatchNames) state.bossWatchNames = {};
      if (state.bossWatch.has(watchKey)) state.bossWatchNames[watchKey] = watchName;
      else delete state.bossWatchNames[watchKey];
      // เพิ่งเลือกตัวที่เกิดอยู่แล้ว: จำสถานะขอบไว้ ไม่เตือนย้อนหลัง (เตือนรอบหน้าแทน)
      if (state.bossWatch.has(watchKey) && (state.summary?.bossRace?.bosses?.length || state.summary?.bossRaceLite?.bosses?.length)) {
        const race = state.summary.bossRace || state.summary.bossRaceLite;
        const toastMap = race.bossToast || {};
        const seenMap = race.bossSeen || {};
        const roundMinutes = Number(race.roundMinutes) || 30;
        for (const b of race.bosses) {
          const artId = bossEncounterArt(b).id;
          if (!bossIsWatched(state.bossWatch, b, artId)) continue;
          const { toast, seen } = bossToastSeenFor(b, artId, toastMap, seenMap);
          const bossKey = bossWatchKey(b, artId) || watchKey;
          state.bossSpawnPrev.set(bossKey, bossIsSpawned(b, toast, seen, Date.now(), roundMinutes));
        }
      }
      saveAlertSettings();
      syncBossOnlyWatch();
      renderSafely();
    });
  });
  container.querySelectorAll('[data-boss-map]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      e.preventDefault();
      const mapId = btn.dataset.bossMap || '';
      const mon = btn.dataset.bossMon || '';
      const area = btn.dataset.bossArea || '';
      const areaName = btn.dataset.bossAreaName || '';
      const mapName = btn.dataset.bossMapname || '';
      const name = btn.dataset.bossName || '';
      const bossId = btn.dataset.bossBoss || '';
      if (!mapId && !mon && !area && !areaName && !mapName && !bossId) return;
      if (showBossMapPickerFromDetail({ mon, area, areaName, mapName: '', name }, bossId)) return;
      // Bosses that only know their area have no single target. Ask the game for
      // that area's maps and let the player choose which one to warp to.
      if (!mapId && (area || areaName || mapName)) {
        requestBossAreaMaps({ mon, area, areaName, mapName, name });
        return;
      }
      openBossMapNow({ mapId, mon, area, areaName, mapName, name });
    });
  });
  container.querySelectorAll('[data-boss-open]').forEach((row) => {
    const open = () => {
      if (!BOSS_DETAIL_BY_ID.has(row.dataset.bossOpen)) return;
      const list = container.querySelector('.boss-race-list');
      state.bossRaceScroll = list ? list.scrollTop : 0;
      state.bossDetailId = row.dataset.bossOpen;
      renderSafely();
    };
    row.addEventListener('click', open);
    row.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault();
      open();
    });
  });
}
function bindBossInfoButtons(container) {
  container.querySelectorAll('[data-boss-info]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!BOSS_DETAIL_BY_ID.has(btn.dataset.bossInfo)) return;
      state.bossDetailId = btn.dataset.bossInfo;
      renderSafely();
    });
  });
}
function bossRaceCard(race, tabs = '') {
  if (!race) {
    return `<div class="boss-card">${tabs}<div class="muted">ยังไม่มีข้อมูลตารางบอส — เปิดเก็บข้อมูลในแท็บเกมแล้วรอระบบดึงข้อมูลอัตโนมัติ</div></div>`;
  }
  if (race.on === false) {
    return `<div class="boss-card">${tabs}<div class="muted">ระบบแข่งล่าบอสปิดอยู่ — บอสเกิดตามเวลาเดิมของแต่ละแชนแนล</div></div>`;
  }
  const now = Date.now();
  // สถานะสดจาก snapshot มอนสเตอร์: วาร์ปเข้าแมพบอสแล้วรู้ทันทีว่ามีชีวิต/ตาย โดยไม่ต้องเริ่มสู้
  const seenHere = (b) => {
    const seenMap = race.bossSeen || {};
    const keys = [b.finalKey, b.key, bossEncounterArt(b).id].filter(Boolean);
    for (const k of keys) if (seenMap[k]) return seenMap[k];
    const byName = Object.values(seenMap).find((v) => v?.name && (v.name === b.finalName || v.name === b.name));
    return byName || null;
  };
  const tableHere = (b) => !!race.currentMapId && (b.mapId === race.currentMapId
    || (Array.isArray(b.spawnMaps) && b.spawnMaps.includes(race.currentMapId)));
  const toastFor = (b) => {
    const byKey = race.bossToast || {};
    const keys = [b.finalKey, b.key, bossEncounterArt(b).id].filter(Boolean);
    for (const k of keys) if (byKey[k]) return byKey[k];
    return Object.values(byKey).find((v) => v?.text && ((b.finalName && v.text.includes(b.finalName)) || (b.name && v.text.includes(b.name)))) || null;
  };
  const toastMapName = (b, toast) => {
    if (!toast) return '';
    // แมพปลายทางในข่าวชนะเสมอ: toast.destMap (engine/host) หรืออ่านจากข้อความสด — ห้ามหยิบชื่อแรกในวงเล็บสองแมพ
    if (toast.destMap) return toast.destMap;
    const names = toastAliveMaps(toast);
    const fromText = toast.text ? bossToastDestMap(toast.text, names) : '';
    if (fromText) return fromText;
    return names.find((name) => name && toast.text.includes(name)) || '';
  };
  const items = (Array.isArray(race.bosses) ? race.bosses : []).map((b) => {
    const end = Number(b.end) || 0;
    const next = Number(b.next) || 0;
    const art = bossEncounterArt(b);
    const el = ELEMENT_ICON_IDS.has(art.el) ? art.el : 'neutral';
        // บอสหลายแมพ: mapId ในตารางแข่งอาจไม่ใช่แมพที่บอสเกิดรอบนี้ เห็นใน snapshot แมพปัจจุบัน = มีชีวิตทันที
    const seenHereNow = seenHere(b);
    return { b, end, next, live: !!b.live && end > now, art, el, seenHere: seenHereNow, onTableMap: tableHere(b), toast: toastFor(b) };
  });
  const soonLimit = now + 10 * 60000;
  const isSoon = (it) => !it.live && it.next > now && it.next <= soonLimit;
  const filter = BOSS_RACE_FILTERS.some(([id]) => id === state.bossRaceFilter) ? state.bossRaceFilter : 'all';
  const EL_ORDER = ['fire', 'water', 'wind', 'earth', 'holy', 'shadow', 'poison', 'ghost', 'neutral'];
  const elements = [...new Set(items.map((it) => it.el))].sort((a, c) => EL_ORDER.indexOf(a) - EL_ORDER.indexOf(c));
  const elSel = elements.includes(state.bossRaceElement) ? state.bossRaceElement : 'all';
  const elCount = (el) => items.filter((it) => it.el === el).length;
  // ตัวกรองธาตุและตัวกรองเวลาใช้ร่วมกัน (เช่น ธาตุมืด + กำลังแข่ง)
  const base = elSel === 'all' ? items : items.filter((it) => it.el === elSel);
  const baseLive = base.filter((it) => it.live).length;
  const baseSoon = base.filter(isSoon).length;
  const rank = (it) => (it.live ? 0 : it.next > now ? 1 : 2);
  const dueOf = (it) => (it.live ? it.end : it.next || Number.MAX_SAFE_INTEGER);
  const shown = base
    .filter((it) => (filter === 'live' ? it.live : filter === 'soon' ? isSoon(it) : true))
    .sort((a, c) => rank(a) - rank(c) || dueOf(a) - dueOf(c));
  const nextItem = shown.find((it) => !it.live && it.next > now);
  const rows = shown
    .map((it) => {
            const { b, art, live, end, next, seenHere, onTableMap, toast } = it;
      const due = live ? end : next;
      const freshSeen = seenHere && now - (seenHere.at || 0) <= 30000;
      const toastMap = toastMapName(b, toast);
      // dead ชนะ alive ใน panel ด้วย: แม้ข้อมูลเก่าจะมี alive=true พร้อม dead=true ต้องไม่โชว์มีชีวิต
      const toastDead = !!(toast?.dead && toast?.text);
      const toastAlive = !toastDead && !!(toast?.alive && toastMap);
      const aliveTag = toastDead
        ? `<span class="boss-race-tag boss-race-tag--dead boss-race-tag--toast-dead" title="ข้อความในเกมบอกว่าบอสตัวนี้ตายแล้ว">ตายแล้ว</span>`
        : toastAlive
        ? `<span class="boss-race-tag boss-race-tag--alive boss-race-tag--toast" title="ข้อความในเกมบอกจุดที่บอสอยู่ (แมพปลายทางในวงเล็บ) จึงยังมีชีวิตที่แมพนี้">มีชีวิต</span>`
        : freshSeen && seenHere.alive
          ? `<span class="boss-race-tag boss-race-tag--alive" title="เห็นบอสมีชีวิตในแมพนี้จากข้อมูลมอนสเตอร์สด">มีชีวิต</span>`
          : freshSeen && !seenHere.alive
            ? `<span class="boss-race-tag boss-race-tag--dead" title="เห็นบอสตายแล้วในแมพนี้จากข้อมูลมอนสเตอร์สด">ตายแล้ว</span>`
            : onTableMap
                ? `<span class="boss-race-tag boss-race-tag--gone" title="อยู่แมพบอสนี้แล้ว แต่ไม่เห็นบอสในข้อมูลสด · ข้อมูลสดอาจส่งเฉพาะมอนใกล้ตัว ไม่ครบทั้งแมพ">ไม่เห็นบอสในข้อมูลสด</span>`
                : '';
      const seenHp = freshSeen && seenHere.alive && seenHere.maxHp > 0
        ? ` · HP ${fmtNum(seenHere.hp || 0)}/${fmtNum(seenHere.maxHp)}`
        : '';
      const when = toastDead
        ? 'ตายแล้ว'
        : toastAlive
        ? 'มีชีวิตอยู่'
        : freshSeen && seenHere.alive
          ? `มีชีวิตอยู่${seenHp}`
          : freshSeen && !seenHere.alive
            ? 'ตายแล้ว'
            : onTableMap
              ? 'ไม่เห็นบอสในข้อมูลสด'
              : live ? 'กำลังแข่งอยู่' : next > 0 ? `เกิด ${bossClock(next)} น.` : 'ยังไม่ทราบเวลาเกิด';
      const where = b.mapName || b.mapId || (b.area ? `ย่าน ${b.areaName || b.area}` : '');
      const isNext = it === nextItem;
      const toastLine = toast?.text
        ? `<div class="boss-race-toast-line${toastDead ? ' is-dead' : toastAlive ? ' is-alive' : ''}"><span class="boss-race-toast-time">${esc(fmtTime(toast.at))}</span><span>${esc(toast.text)}${toastMap ? ` · แมพ: ${esc(toastMap)}` : ''}</span></div>`
        : '';
      const canOpen = BOSS_DETAIL_BY_ID.has(art.id);
      const canMap = Boolean(b.mapId || b.key || b.area || b.mapName) || (canOpen && (BOSS_DETAIL_BY_ID.get(art.id)?.maps?.length || 0) > 1);
      const relic = relicOf(art.id, art.el);
      return `<div class="boss-race-row has-boss-drop${live ? ' live' : ''}${toastAlive || (freshSeen && seenHere.alive) ? ' boss-alive' : ''}${toastDead || (!toastAlive && freshSeen && !seenHere.alive) ? ' boss-dead' : ''}${isNext ? ' next' : ''}${canOpen ? ' is-link' : ''}" style="--bd:${relic.border};--bdglow:${relic.glow}"${canOpen ? ` data-boss-open="${esc(art.id)}" role="button" tabindex="0" title="ดูข้อมูลบอส"` : ''}>
        <span class="boss-race-artwrap">${bossArtImg(art, 'boss-race-art')}${relicBadge(relic)}</span>
        <div class="boss-race-main">
          <div class="boss-race-name-row">
            <span class="boss-race-name">${esc(b.name)}</span>
            <span class="boss-race-lv">Lv ${b.lv || '?'}</span>
            ${aliveTag}${isNext ? '<span class="boss-race-tag">ถัดไป</span>' : ''}
          </div>
          <div class="boss-race-sub">
            ${elementIcon(art.el, 12)}
            <span class="boss-race-map">${esc(where || 'ไม่ทราบแผนที่')}</span>
            <span class="boss-race-sep">·</span>
            <span>${esc(when)}</span>
          </div>
          ${toastLine}
                </div>
        <div class="boss-race-timer">
          <span class="boss-race-actions">
          <button type="button" class="boss-watch-btn${bossIsWatched(state.bossWatch, b, art.id) ? ' is-on' : ''}" data-boss-watch-btn="1" data-boss-watch="${esc(bossWatchKey(b, art.id) || '')}" data-boss-watch-name="${esc(bossWatchName(b))}" title="${bossIsWatched(state.bossWatch, b, art.id) ? 'กำลังติดตามอยู่ — แตะเพื่อเลิกติดตาม' : 'แตะเพื่อติดตาม — เตือนเมื่อบอสตัวนี้เกิด'}" aria-pressed="${bossIsWatched(state.bossWatch, b, art.id) ? 'true' : 'false'}" aria-label="${bossIsWatched(state.bossWatch, b, art.id) ? 'เลิกติดตาม' : 'ติดตาม'} ${esc(bossWatchName(b))}">🔔</button>
          <button type="button" class="boss-race-map-btn${!canMap ? ' is-disabled' : ''}" data-boss-map="${esc(b.mapId || '')}" data-boss-boss="${esc(art.id || '')}" data-boss-mon="${esc(b.key || '')}" data-boss-area="${esc(b.area || '')}" data-boss-area-name="${esc(b.areaName || '')}" data-boss-mapname="${esc(b.mapName || '')}" data-boss-name="${esc(b.name || '')}" title="เปิดแผนที่ของบอสนี้ในจอเกม" aria-label="เปิดแผนที่ในเกม"${!canMap ? ' disabled' : ''}><svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18l-6 3V6l6-3 6 3 6-3v15l-6 3-6-3z" /><path d="M9 3v15M15 6v15" /></svg></button>
          </span>
          <div class="boss-race-clock${live ? ' live' : ''}" data-countdown="${due}">${bossCountdown(due - now)}</div>
          <div class="boss-race-clock-label">${live ? 'เหลือ' : 'อีก'}</div>
        </div>
      </div>`;
    })
    .join('');
  const chips = BOSS_RACE_FILTERS.map(([id, label]) => {
    const count = id === 'all' ? base.length : id === 'live' ? baseLive : baseSoon;
    return `<button type="button" class="boss-race-chip${filter === id ? ' active' : ''}" data-race-filter="${id}">${label}<b>${count}</b></button>`;
  }).join('');
  const elChips = [
    `<button type="button" class="boss-race-chip boss-race-chip--el boss-race-chip--el-all${elSel === 'all' ? ' active' : ''}" data-race-element="all" title="ทุกธาตุ (${items.length})">ALL</button>`,
    ...elements.map((el) => `<button type="button" class="boss-race-chip boss-race-chip--el${elSel === el ? ' active' : ''}" data-race-element="${el}" title="${esc(elName(el))} (${elCount(el)})" aria-label="ธาตุ${esc(elName(el))}">${elementIcon(el, 16)}</button>`),
  ].join('');
  const elLabel = elSel === 'all' ? '' : `${elName(elSel)} `;
  const emptyText = filter === 'live'
    ? `ยังไม่มีบอส${elLabel}ที่กำลังแข่งอยู่`
    : filter === 'soon'
      ? `ยังไม่มีบอส${elLabel}ที่เกิดภายใน 10 นาที`
      : `ยังไม่มีบอส${elLabel}ในรายการ`;
  return `<div class="boss-card boss-race-card">
    ${tabs}
    <div class="boss-race-filters" role="group" aria-label="กรองบอส">${chips}<span class="boss-race-filter-sep" aria-hidden="true"></span>${elChips}</div>
    <div class="boss-race-list">${rows || `<div class="boss-race-empty">${emptyText}</div>`}</div>
    <div class="boss-race-foot">แตะชื่อบอสเพื่อดูข้อมูลและของดรอป · นับถอยหลังอัปเดตทุกวินาที</div>
  </div>`;
}

function renderBoss() {
  const s = state.summary;
  const container = $('bossPageContainer');
  if (!container) return;
  const detail = state.bossDetailId ? BOSS_DETAIL_BY_ID.get(state.bossDetailId) : null;
  if (state.bossDetailId && !detail) state.bossDetailId = '';
  if (detail) {
    state.bossRaceSig = '';
    if (state.bossDetailSig === detail.id && container.querySelector('.boss-info-card')) return;
    state.bossDetailSig = detail.id;
    container.innerHTML = bossDetailView(detail);
    bindBossDetail(container);
    return;
  }
  state.bossDetailSig = '';
  const fights = (s && Array.isArray(s.bossEncounters)) ? s.bossEncounters : [];
  const hasFights = fights.length > 0;
  const activeEl = s?.activeElement || null;
  const prevCount = Number(state.lastBossCount) || 0;
  const manual = (state.bossViewManualUntil || 0) > Date.now();
  // หน้าเรลิกเป็นหน้าของตัวเอง — ไม่สลับหน้าอัตโนมัติ
  if (state.bossView !== 'relics') {
    if (!hasFights && state.bossView !== 'fight') state.bossView = 'race';
    else if (!manual && hasFights > prevCount) state.bossView = 'fight';
  }
  if (hasFights > prevCount) state.bossFightStatsCollapsed = true; // บอสตัวใหม่: เริ่มแบบย่อ
  state.lastBossCount = fights.length;
  const view = state.bossView === 'fight' ? 'fight' : state.bossView === 'relics' ? 'relics' : 'race';
  const tabs = bossViewTabs(fights.length, view);
  if (view === 'relics') {
    state.bossRaceSig = '';
    container.innerHTML = bossRelicsCard(tabs);
    bindBossViewTabs(container);
    return;
  }
  if (view === 'race') {
    const race = s?.bossRace || s?.bossRaceLite;
    // ลายเซ็นต้องครอบทุกค่าที่ bossRaceCard ใช้วาดแถว ไม่งั้นค่าเปลี่ยนแต่ข้ามสร้างรายการ = จอค้างค่าเก่า
    // รวม: แมพปัจจุบัน (ป้ายอยู่แมพนี้), ชื่อ/เลเวล/แมพของบอส (เผื่อตารางแก้ชื่อ), HP สด (seenHere.hp/maxHp), เวลาข้อความประกาศ
    const sig = [
      state.bossView,
      state.bossRaceFilter,
      state.bossRaceElement,
      [...state.bossWatch].sort().join(','),
      race?.on,
      fights.length,
      s?.map?.id || '',
      race?.currentMapId || '',
      ...Object.entries(race?.bossSeen || {}).sort(([a], [b]) => a < b ? -1 : 1).map(([k, v]) => `${k}:${v.alive}:${v.hp || 0}:${v.maxHp || 0}:${v.name || ''}`),
      ...Object.entries(race?.bossToast || {}).sort(([a], [b]) => a < b ? -1 : 1).map(([k, v]) => `${k}:${v.at}:${v.text}:${v.dead ? 'dead' : ''}:${v.alive ? 'alive' : ''}`),
      ...(race?.bosses || []).map((b) => `${b.key}:${b.finalKey || ''}:${b.name || ''}:${b.finalName || ''}:${b.lv || ''}:${b.mapId || ''}:${b.mapName || ''}:${b.next}:${b.end}:${b.live}`),
    ].join('|');
    // ลายเซ็นไม่เปลี่ยน = ข้อมูลรายการเดิมเป๊ะ (ตัวนับถอยหลังใช้ ticker แยกอยู่แล้ว) ห้ามสร้างรายการใหม่ ไม่งั้นปุ่ม/ตำแหน่งเลื่อนจะสะดุดทุก summary
    if (sig === state.bossRaceSig && container.querySelector('.boss-race-list')) {
      tickBossCountdowns();
      return;
    }
    state.bossRaceSig = sig;
    const prevList = container.querySelector('.boss-race-list');
    const prevScroll = prevList ? prevList.scrollTop : (state.bossRaceScroll || 0);
    container.innerHTML = bossRaceCard(race, tabs);
    bindBossViewTabs(container);
    bindBossRaceControls(container);
    const nextList = container.querySelector('.boss-race-list');
    if (nextList) nextList.scrollTop = prevScroll;
    ensureBossTicker();
    return;
  }
  state.bossRaceSig = '';

  if (!hasFights) {
    container.innerHTML = `<div class="boss-fight-empty">${tabs}
      <div class="boss-fight-empty-title">ยังไม่มีการสู้บอส</div>
      <div class="boss-fight-guide-grid">
        <div class="boss-fight-guide-card"><img src="assets/step5.webp" alt="1. เตรียมอุปกรณ์" /><span>1. เตรียมอุปกรณ์</span></div>
        <div class="boss-fight-guide-card"><img src="assets/step6.webp" alt="2. ปาร์ตี้และบอส" /><span>2. ปาร์ตี้และบอส</span></div>
      </div>
      <div class="boss-fight-empty-text">เมื่อมีบอสเข้ามาในแมพ การสู้จะแสดงที่นี่ · ดูรายการบอสได้ที่แท็บแข่งล่าบอส</div>
      <div class="boss-fight-empty-actions">
        <button type="button" class="boss-fight-empty-btn" data-boss-empty-race>ไปแข่งล่าบอส</button>
      </div>
    </div>`;
    bindBossViewTabs(container);
    container.querySelectorAll('[data-boss-empty-race]').forEach((btn) => {
      btn.addEventListener('click', () => { state.bossView = 'race'; renderSafely(); });
    });
    return;
  }

  const actorMeta = (id) => {
    if (id === s.hero?.id) return { ...(s.hero || {}), isSelf: true };
    return (s.actors || []).find((x) => x.id === id) || {};
  };
  const actorName = (id) => {
    if (id === s.hero?.id) return s.hero?.name || 'คุณ';
    const a = actorMeta(id);
    return a.name || String(id).slice(0, 8);
  };
  const jobLabel = (a) => {
    const job = JOBS[a.job] || a.job || '';
    return [a.lv ? `Lv${a.lv}` : '', job].filter(Boolean).join(' · ');
  };
  const palette = ['#38bdf8', '#ff6b4a', '#a855f7', '#5fe0a0', '#ffd166', '#f472b6', '#fb923c'];

  const fightsHtml = fights
    .map((b, cardIdx) => {
      const art = bossEncounterArt(b);
      const img = bossArtImg(art, 'boss-art-img');
      const maxHp = Number(b.maxHp) || 0;
      const hp = b.killed ? 0 : (b.hp != null ? Number(b.hp) : maxHp);
      const pct = maxHp > 0 ? Math.max(0, Math.min(100, (hp / maxHp) * 100)) : 0;
      const durSec = Math.max(0.1, Number(b.durSec) || 0);
      const status = b.killed ? 'ปราบแล้ว' : b.ended ? 'จบแล้ว' : 'กำลังสู้';
      const badgeClass = b.killed ? 'good' : 'warn';
      const stats = [
        ['HP', maxHp > 0 ? fmtNum(maxHp) : '—'],
        ['ATK', Array.isArray(b.atk) ? `${fmtNum(b.atk[0])}-${fmtNum(b.atk[1])}` : '—'],
        ['DEF', b.def != null ? fmtNum(b.def) : '—'],
        ['MDEF', b.mdef != null ? fmtNum(b.mdef) : '—'],
        ['HIT', b.hit != null ? fmtNum(b.hit) : '—'],
        ['FLEE', b.flee != null ? fmtNum(b.flee) : '—'],
        ['EXP', b.exp != null ? fmtNum(b.exp) : '—'],
        ['Job EXP', b.jexp != null ? fmtNum(b.jexp) : '—'],
      ];

      // รวมคนที่ทำดาเมจ + คนที่โดยบอสตี + คนที่ฮีล ไว้ในแถวเดียวกัน
      const actorIds = new Set([
        ...Object.keys(b.actors || {}),
        ...Object.keys(b.actorTaken || {}),
        ...Object.keys(b.actorHeal || {}),
      ]);
      const actorRows = [...actorIds]
        .map((id) => {
          const a = actorMeta(id);
          const isSelf = id === s.hero?.id;
          const dmg = Number(b.actors?.[id]) || 0;
          const taken = Number(b.actorTaken?.[id]) || 0;
          const heal = Number(b.actorHeal?.[id]) || 0;
          const healDone = Number(b.actorHealDone?.[id]) || 0;
          const healSkills = b.actorHealSkills?.[id] || {};
          const buffSkills = b.actorBuffSkills?.[id] || {};
          const entries = Object.entries((b.actorSkills && b.actorSkills[id]) || {}).sort((x, y) => y[1] - x[1]);
          const top = entries.slice(0, 2);
          const topSum = top.reduce((acc, [, v]) => acc + (Number(v) || 0), 0);
          return {
            id,
            isSelf,
            name: actorName(id),
            job: jobLabel(a),
            dmg,
                        taken,
            heal,
            healDone,
            healSkills,
            buffSkills,
            dps: dmg / durSec,
            top,
            rest: Math.max(0, dmg - topSum),
            topSkill: top[0] ? top[0][0] : null,
            topSkillDmg: top[0] ? top[0][1] : 0,
          };
        })
        .filter((r) => r.dmg > 0 || r.taken > 0 || r.heal > 0)
        .sort((x, y) => y.dmg - x.dmg);
      const totalActorDmg = actorRows.reduce((acc, r) => acc + r.dmg, 0) || 1;
      const totalTaken = actorRows.reduce((acc, r) => acc + r.taken, 0);
      const totalHeal = actorRows.reduce((acc, r) => acc + r.heal, 0);
      const totalHealDone = actorRows.reduce((acc, r) => acc + (Number(r.healDone) || 0), 0);
      const shareOf = (r) => (r.dmg / totalActorDmg) * 100;
      const actorsHtml = actorRows.length
        ? actorRows
            .map((r, i) => {
              const share = shareOf(r);
              const segs = r.top
                .map(([sid, v], j) => `<i title="${esc(skillName({ id: sid }))} ${fmtNum(v)}" style="width:${Math.max(0, Math.min(100, (Number(v) / Math.max(1, r.dmg)) * 100)).toFixed(1)}%;background:${palette[j % palette.length]}"></i>`)
                .join('') +
                (r.rest > 0
                  ? `<i title="อื่นๆ ${fmtNum(r.rest)}" style="width:${Math.max(0, Math.min(100, (r.rest / Math.max(1, r.dmg)) * 100)).toFixed(1)}%;background:rgba(255,255,255,.22)"></i>`
                  : '');
                            const skillTxt = r.top
                .slice(0, 3)
                .map(([sid, v]) => `<span class="boss-skill-chip" title="${esc(skillName({ id: sid }))} · ${fmtNum(v)} (${((Number(v) / Math.max(1, r.dmg)) * 100).toFixed(1)}% ของดาเมจคนนี้)">${skillIcon({ id: sid }, 14)}<span class="n">${esc(skillName({ id: sid }))}</span><b>${fmtNum(v)}</b></span>`)
                .join('');
              const healSkillEntries = Object.entries(r.healSkills || {}).sort((a, b) => b[1] - a[1]);
              const healSkillTxt = healSkillEntries.length
                ? healSkillEntries.map(([sid, v]) => `<span class="boss-skill-chip boss-skill-chip--heal" title="${esc(skillName({ id: sid }))} · ${fmtNum(v)}">${skillIcon({ id: sid }, 14)}<b class="skill-tip-num">${fmtNum(v)}</b></span>`).join('')
                : '';
              const buffSkillEntries = Object.entries(r.buffSkills || {});
              const buffSkillTxt = buffSkillEntries.length
                ? buffSkillEntries.map(([sid, count]) => `<span class="boss-skill-chip boss-skill-chip--buff" title="${esc(skillName({ id: sid }))} ×${count}">${skillIcon({ id: sid }, 14)}<b class="skill-tip-num">×${count}</b></span>`).join('')
                : '';
              return `<div class="boss-dmg-row" style="--share:${share.toFixed(1)}%">
                <span class="boss-rank${i < 3 ? ' r' + (i + 1) : ''}">${i + 1}</span>
                <div class="boss-dmg-main">
                  <div class="boss-dmg-top">
                    <span class="boss-dmg-name" style="${r.isSelf ? 'color:var(--gold)' : ''}">${esc(r.name)}${r.isSelf ? ' <span class="muted">(คุณ)</span>' : ''}</span>
                    <span class="boss-dmg-job">${esc(r.job)}</span>
                  </div>
                  <div class="boss-skillbar">${segs}</div>
                  <div class="boss-dmg-skills">${skillTxt || '—'}</div>
                  ${healSkillTxt ? `<div class="boss-dmg-skills boss-dmg-skills--heal">ฮีล: ${healSkillTxt}</div>` : ''}
                  ${buffSkillTxt ? `<div class="boss-dmg-skills boss-dmg-skills--buff">บัพ: ${buffSkillTxt}</div>` : ''}
                  ${r.isSelf && (s.hero?.runes || []).length ? `<div class="boss-dmg-skills boss-dmg-skills--rune">รูน: ${(s.hero.runes || []).map((rn) => `${runeIcon(rn, rn.tier, 14)}`).join(' ')}</div>` : ''}
                </div>
                <div class="boss-dmg-nums">
                  <b>${fmtNum(r.dmg)}</b>
                  <span>${fmtNum(r.dps)}</span>
                  <span class="boss-dmg-taken"><b>${fmtNum(r.taken)}</b></span>
                  <span class="boss-dmg-heal"><b>${fmtNum(r.heal)}</b></span>
                  <span class="boss-dmg-healdone"><b>${fmtNum(r.healDone || 0)}</b></span>
                  <span>${share.toFixed(1)}%</span>
                </div>
              </div>`;
            })
            .join('')
        : '<div class="muted" style="padding:8px 2px">ยังไม่มีข้อมูลดาเมจรายคน</div>';

      // เวลาที่เหลือของรอบบอสตัวนี้: ดึงจากตารางแข่งล่าบอส (บอสเกิดพร้อมกันทุกแชนแนล)
      const raceLive = ((s?.bossRace?.bosses) || []).find((rb) =>
        rb.live && Number(rb.end) > Date.now() &&
        ((rb.key && b.type && rb.key === b.type) || (rb.name && b.name && rb.name === b.name)));
      const raceEnd = raceLive ? Number(raceLive.end) : 0;
      const elIcon = elementIcon(b.element || 'neutral', 16);
      const elWarn = activeEl && b.element && activeEl === b.element
        ? `<div class="boss-el-warn">⚠️ ธาตุที่ใช้ (${esc(elName(activeEl))}) ตรงกับธาตุบอส — ดาเมจอาจเป็น 0</div>`
        : '';
      const hpTxt = maxHp > 0 ? `${fmtNum(hp)} / ${fmtNum(maxHp)} (${pct.toFixed(1)}%)` : 'ไม่ทราบ HP';
      return `<div class="boss-card">
        ${cardIdx === 0 ? tabs : ''}
        <div class="boss-head">
          <div class="boss-art">${img}</div>
          <div class="boss-id">
            <div class="boss-title">${esc(b.name)} <span class="boss-lv">Lv${b.lv || '?'}</span></div>
            <div class="boss-sub">${elIcon}<span>${esc(elName(b.element || 'neutral'))}</span>${b.mapName ? `<span>·</span><span>${esc(b.mapName)}</span>` : ''}<span>·</span><span>ต่อสู้ ${durSec.toFixed(1)} วิ</span></div>
            <div class="boss-sub boss-sub--stats">DPS <b class="cyan">${fmtNum(b.dps)}</b><span>·</span>DMG ${fmtNum(b.dmgDealt)}<span>·</span>โดน <b class="red">${fmtNum(b.dmgTaken)}</b><span>·</span>ฮีลรับ <b class="green">${fmtNum(totalHeal)}</b><span>·</span>ฮีลให้ <b class="green">${fmtNum(Object.values(b.actorHealDone || {}).reduce((a, v) => a + (Number(v) || 0), 0))}</b></div>
            ${bossElWarn(activeEl, b.element)}
          </div>
          <div class="boss-head-actions">
            ${BOSS_DETAIL_BY_ID.has(art.id) ? `<button type="button" class="boss-info-btn" data-boss-info="${esc(art.id)}">ข้อมูลบอส</button>` : ''}
            <div class="boss-head-tags">
              ${raceEnd ? `<span class="boss-fight-clock"><span class="boss-race-clock live" data-countdown="${raceEnd}">${bossCountdown(raceEnd - Date.now())}</span><span class="boss-race-clock-label">เหลือ</span></span>` : ''}
              <span class="badge ${badgeClass} boss-status">${status}</span>
            </div>
          </div>
        </div>

        <div class="boss-stats-toggle-row">
          <button type="button" class="boss-stats-toggle" data-boss-stats-toggle>${state.bossFightStatsCollapsed ? 'แสดงข้อมูลบอส ▾' : 'ย่อข้อมูลบอส ▴'}</button>
        </div>
        <div class="boss-stats boss-stats--compact${state.bossFightStatsCollapsed ? ' is-collapsed' : ''}">
          ${stats.map(([k, v]) => `<div class="boss-stat"><div class="k">${k}</div><div class="v">${v}</div></div>`).join('')}
        </div>

        <div class="boss-bar-row">
          <div class="boss-bar-head"><span>HP เหลืออยู่ <span class="muted">(HP Remaining)</span></span><span class="mono">${hpTxt}</span></div>
          <div class="boss-hp-track"><div class="boss-hp-fill" style="width:${pct.toFixed(1)}%"></div><div class="boss-hp-text">${hpTxt}</div></div>
        </div>

        <div class="mini-grid boss-summary">
          <div class="mini-box mini-compact"><div class="k">ผู้ร่วมสู้</div><div class="v">${actorRows.length}</div></div>
          <div class="mini-box mini-compact"><div class="k">ดาเมจรวม</div><div class="v" style="color:var(--cyan,#5fd4ff)">${fmtNum(totalActorDmg)}</div></div>
          <div class="mini-box mini-compact"><div class="k">โดนรวม</div><div class="v" style="color:var(--red,#ff6b6b)">${fmtNum(totalTaken)}</div></div>
          <div class="mini-box mini-compact" title="ฮีลที่ทุกคนทำได้ ÷ เวลาที่สู้บอส"><div class="k">ฮีล/วิ</div><div class="v" style="color:var(--green,#34d399)">${fmtNum(totalHealDone / durSec)}</div></div>
          <div class="mini-box mini-compact"><div class="k">DPS รวม</div><div class="v" style="color:var(--gold,#ffd166)">${fmtNum(b.dps)}</div></div>
        </div>
        <div class="boss-dmg-hd">ดาเมจ / โดนโจมตี / ฮีล รายคน <span class="muted">${actorRows.length} คน · ดาเมจ ${fmtNum(totalActorDmg)} · โดน ${fmtNum(totalTaken)} · ฮีล ${fmtNum(totalHeal)}</span></div>
        <div class="boss-dmg-list">
          <div class="boss-dmg-row boss-dmg-row--head">
            <span></span>
            <div class="boss-dmg-main"></div>
            <div class="boss-dmg-nums boss-dmg-nums--head"><span>ดาเมจ</span><span>DPS</span><span>โดน</span><span class="boss-head-heal-in">ฮีลรับ ↓</span><span class="boss-head-heal-out">ฮีลให้ ↑</span><span>%</span></div>
          </div>
          ${actorsHtml}
        </div>
      </div>`;
    })
    .join('');
  container.innerHTML = fightsHtml;
  bindBossViewTabs(container);
  bindBossInfoButtons(container);
  ensureBossTicker();
  container.querySelectorAll('[data-boss-stats-toggle]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.bossFightStatsCollapsed = !state.bossFightStatsCollapsed;
      renderSafely();
    });
  });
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
  const actorMap = new Map((s.actors || []).map((a) => [a.id, a]));
  const rawMembers = (inParty && Array.isArray(party.members) && party.members.length)
    ? party.members.map((m) => ({ ...m, ...(actorMap.get(m.id) || {}) }))
    : s.actors;
  const partyMembers = (rawMembers || []).filter((a) => a && (a.lv || a.job)).sort((a, b) => (b.dmg || 0) - (a.dmg || 0));
  const totDmg = partyMembers.reduce((s, m) => s + (m.dmg || 0), 0);
  const totTaken = partyMembers.reduce((s, m) => s + (m.taken || 0), 0);
    const totHeal = partyMembers.reduce((s, m) => s + (m.heal || 0), 0);
  const totHealDone = partyMembers.reduce((s, m) => s + (m.healDone || 0), 0);
     const totDeaths = partyMembers.reduce((s, m) => s + (m.deaths || 0), 0);
  // ค่าทั้งปาร์ตี้: มอนที่ฆ่าได้ต่อชั่วโมง และฮีลที่ปาร์ตี้ทำได้ต่อวินาที
  // ยอดฆ่าทั้งแมพที่เก็บได้ (ตัวเอง + ปาร์ตี้) × อัตราล่าสุด 5 นาที — ไม่หารด้วยเวลารวมทั้งรอบซึ่งทําให้เลขต่ำ
  // ใช้ killsPerMin (ทั้งแมพ) ไม่ใช่ killsPerMinOwn (ของเราคนเดียว) มิฉะนั้นสองช่องจะเท่ากันเสมอ
  const killsPerHrParty = (Number(s.kpis?.killsPerMin) || 0) * 60;
  const elapsedSec = Math.max(1, (s.elapsedMs || 0) / 1000);
  const healPerSecParty = totHealDone / elapsedSec;
   $('partySummaryBox').innerHTML = `
    <div class="mini-box mini-compact"><div class="k">สมาชิก</div><div class="v">${partyMembers.length}</div></div>
    <div class="mini-box mini-compact"><div class="k">ดาเมจรวม</div><div class="v" style="color:var(--cyan,#5fd4ff)">${fmtNum(totDmg)}</div></div>
    <div class="mini-box mini-compact"><div class="k">โดนรวม</div><div class="v" style="color:var(--red,#ff6b6b)">${fmtNum(totTaken)}</div></div>
    <div class="mini-box mini-compact" title="มอนที่ทุกคนในแมพฆ่าได้ในช่วง 5 นาทีล่าสุด × 12 (ไม่ใช่ของเราคนเดียว)"><div class="k">ฆ่ามอน/ชม. (ทั้งแมพ)</div><div class="v" style="color:var(--gold,#ffd166)">${fmtNum(Math.round(killsPerHrParty))}</div><div class="k-sub">เฉลี่ย 5 นาที</div></div>
    <div class="mini-box mini-compact" title="ผลรวมฮีลที่ปาร์ตี้ทำ ÷ เวลาที่เก็บมาทั้งหมด"><div class="k">ฮีล/วิ</div><div class="v" style="color:var(--green,#34d399)">${fmtNum(healPerSecParty)}</div><div class="k-sub">เฉลี่ยทั้งรอบ</div></div>
  `;
  $('partyContainer').innerHTML = partyMembers.length
    ? `<table class="tbl">
        <thead><tr><th>ตัวละคร</th><th class="num">DMG</th><th class="num">DPS</th><th class="num">%</th><th class="num">โดน</th><th class="num">ฮีลรับ</th><th class="num">ฮีลให้</th><th class="num">Crit %</th></tr></thead>
        <tbody>
          ${partyMembers
            .slice(0, 12)
            .map(
              (a) => `<tr>
              <td>${a.isMe ? '⭐ ' : (a.inParty ? '👥 ' : '')}<b>${esc(a.name)}</b> <span class="muted">${a.lv ? 'Lv' + a.lv : ''}${a.jobLv ? ' · Job ' + a.jobLv : ''}${a.job ? ' · ' + esc(JOBS[a.job] || a.job) : ''}</span>${(() => { const entries = Object.entries(a.topSkills || {}).sort((x, y) => y[1] - x[1]).slice(0, 3); if (!entries.length) return ''; return `<div class="muted" style="font-size:10px;display:flex;flex-direction:column;gap:2px;margin-top:2px">${entries.map(([id, dmg], i) => `<div style="display:flex;align-items:center;gap:4px">${i + 1}. ${skillIcon({ id }, 12)} ${esc(skillName({ id }))} <span style="margin-left:auto">${fmtNum(dmg)}</span></div>`).join('')}</div>`; })()}
${(() => { const entries = Object.entries(a.healSkills || {}).sort((x, y) => y[1] - x[1]); if (!entries.length) return ''; return `<div class="muted" style="font-size:10px;color:var(--green,#5fe0a0);margin-top:2px">ฮีล: ${entries.map(([id, v]) => `<span class="skill-tip" title="${esc(skillName({ id }))}">${skillIcon({ id }, 12)} <span class="skill-tip-num">${fmtNum(v)}</span></span>`).join(' ')}</div>`; })()}
${(() => { const entries = Object.entries(a.buffSkills || {}); if (!entries.length) return ''; return `<div class="muted" style="font-size:10px;color:#a78bfa;margin-top:2px">บัพ: ${entries.map(([id, count]) => `<span class="skill-tip" title="${esc(skillName({ id }))}">${skillIcon({ id }, 12)} <span class="skill-tip-num">×${count}</span></span>`).join(' ')}</div>`; })()}
${a.isMe && (s.hero?.runes || []).length ? `<div class="muted" style="font-size:10px;color:#ffd166;margin-top:2px">รูน: ${(s.hero.runes || []).map((r) => `${runeIcon(r, r.tier, 14)} ${esc(runeName(r))}`).join(' ')}</div>` : ''}${(() => { const entries = Object.entries(a.topSkills || {}).sort((x, y) => y[1] - x[1]); const total = a.dmg || 1; const palette = ['#5fd4ff','#ff6b4a','#a855f7','#5fe0a0','#ffd166','#f472b6','#38bdf8','#fb923c']; const sumTop = entries.reduce((s, [, d]) => s + (d || 0), 0);
const remainder = Math.max(0, total - sumTop);
const segs = entries.map(([id, dmg], i) => `<div title="${esc(skillName({ id }))} ${fmtNum(dmg)}" style="width:${Math.max(0, (dmg / total) * 100).toFixed(1)}%;background:${palette[i % palette.length]};height:4px"></div>`).join('') + (remainder > 0 ? `<div title="อื่นๆ ${fmtNum(remainder)}" style="width:${Math.max(0, (remainder / total) * 100).toFixed(1)}%;background:rgba(255,255,255,.25);height:4px"></div>` : ''); return `<div style="height:4px;margin-top:3px;border-radius:2px;overflow:hidden;background:rgba(255,255,255,.08)"><div style="display:flex;width:${Math.max(0, Math.min(100, a.sharePct || 0)).toFixed(1)}%;height:100%">${segs}</div></div>`; })()}</td>
              <td class="num cyan">${fmtNum(a.dmg)}</td>
              <td class="num">${fmtNum(a.dps || 0)}</td>
              <td class="num">${(a.sharePct || 0).toFixed(1)}%</td>
              <td class="num red">${fmtNum(a.taken || 0)}</td>
                            <td class="num green">${fmtNum(a.heal || 0)}</td>
              <td class="num green">${fmtNum(a.healDone || 0)}</td>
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
  if (!state.farm) state.farm = { running: false, lapNumber: 0, current: null, laps: [], prev: null, prevDmg: 0, prevCombat: 0, pendingSell: null, tenMin: { lapNumber: 0, current: null, laps: [] } };
  if (!Array.isArray(state.farm.laps)) state.farm.laps = [];
  if (!state.farm.tenMin) state.farm.tenMin = { lapNumber: 0, current: null, laps: [] };
  if (!Array.isArray(state.farm.tenMin.laps)) state.farm.tenMin.laps = [];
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

function labSuggestions(s) {
  const h = s.hero || {};
  const k = s.kpis || {};
  const ec = s.econ || {};
  const map = s.map || {};
  const top = (s.skills || [])[0];
  const out = [];
  const push = (tone, title, text) => out.push({ tone, title, text });

  const critRate = Number(k.critRate) || 0;
  const critShare = Number(k.critShare) || 0;
  if (critRate < 15) {
    push('warn', 'Crit ยังต่ำ', `Crit ${critRate.toFixed(1)}% — ลองเพิ่มรูน/อาวุธที่ให้ Crit แล้ววัดผล 10 นาทีเทียบกับรอบนี้`);
  } else if (critShare > 0 && critShare < critRate * 0.7) {
    push('info', 'Crit เกิดแต่ไม่แรง', `Crit ${critRate.toFixed(1)}% แต่คิดเป็นดาเมจเพียง ${critShare.toFixed(1)}% — ลองเพิ่ม Crit DMG`);
  }
  if (top && Number(top.sharePct) >= 60) {
    push('info', 'ดาเมจกระจุกที่สกิลเดียว', `${top.name} คิดเป็น ${Number(top.sharePct).toFixed(1)}% ของดาเมจ — ลองเพิ่มสกิลรองหรือรูน AoE เพื่อลดคอขวด`);
  }
  if ((k.dtpsTotal > 0 && k.dtpsTotal > Math.max(1, k.dpsTotal * 0.12)) || k.deaths > 0) {
    push('bad', 'รับดาเมจสูง', `DTPS ${fmtNum(k.dtpsTotal)} · ตาย ${k.deaths || 0} ครั้ง — ตรวจเกราะ/ธาตุ/ระยะยืนก่อนเพิ่มดาเมจ`);
  }
  if (ec.hpPotEtaMin != null && ec.hpPotEtaMin < 20) {
    push('warn', 'ยา HP ใกล้หมด', `เหลือประมาณ ${Math.round(ec.hpPotEtaMin)} นาที — เติมยาให้พร้อมก่อนเริ่มรอบทดลอง`);
  }
  if (Number(h.loadPct) >= 80 || Number(h.minDur) <= 30) {
    push('warn', 'ของ/ความทนทานรบกวนผลทดลอง', `น้ำหนัก ${Number(h.loadPct) || 0}% · ทนทานต่ำสุด ${Number(h.minDur) || 0}% — เคลียร์ของและซ่อมก่อนวัด DPS`);
  }
  if (Math.abs(Number(map.lvGap) || 0) > 3) {
    push('warn', 'เลเวลต่างจากมอน', `ต่าง ${Number(map.lvGap) > 0 ? '+' : ''}${map.lvGap} — EXP ลด ควรเทียบในแมพที่เลเวลใกล้กัน`);
  }
  if (!out.length) {
    const share = top ? ` · ${top.name} ${(Number(top.sharePct) || 0).toFixed(0)}%` : '';
    push('good', 'สถิติสมดุล', `DPS ${fmtNum(k.dpsTotal)} · Crit ${critRate.toFixed(1)}%${share} — เปลี่ยนทีละอย่างแล้วเทียบผล 10 นาที`);
  }
  return out.slice(0, 4);
}

function decodeLabHash(hash) {
  if (!hash) return null;
  const code = hash.startsWith('m=') ? hash.slice(2) : hash;
  if (!code) return null;
  try {
    // base64url -> base64
    let b64 = code.replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    const json = decodeURIComponent(escape(atob(b64)));
    return JSON.parse(json);
  } catch (e) {
    return null;
  }
}

function handleLabData(data) {
  if (!data || !data.hash) return;
  const pack = decodeLabHash(data.hash);
  if (!pack) {
    // Store raw data even if decode fails
    state.labData = { raw: data, decoded: null, receivedAt: Date.now() };
  } else {
    state.labData = { raw: data, decoded: pack, receivedAt: Date.now() };
  }
  // If lab tab is active, re-render
  if (state.activeTab === 'lab') renderLab();
  // Show toast
  try {
    const name = pack && pack.me ? pack.me.name : '';
    const farm = pack && pack.farm;
    const msg = farm
      ? `ได้รับข้อมูลวัดผลฟาร์ม${name ? ' · ' + name : ''} แล้ว — ดูที่แท็บแล็บ`
      : `ได้รับบิลด์${name ? ' · ' + name : ''} จากการวัดผลแล้ว — ดูที่แท็บแล็บ`;
    send({ cmd: 'toast:inline', message: msg });
  } catch (e) {}
}

function handleLabBuild(pack, tabId, auto) {
  if (!pack || !pack.buildFull) return;
  // Auto grab must not overwrite a build the user already changed by hand.
  if (auto && state.labCalcEdited) return;
  const LC = window.LabCalc;
  state.labIngame = { pack, tabId: Number.isFinite(Number(tabId)) ? Number(tabId) : state.selectedTabId, at: Date.now() };
  if (LC) {
    state.labCalc = Object.assign({}, state.labCalc, LC.labBuildFromGame(pack));
    state.labCalcAuto = true;
    state.labCalcEdited = false;
    scheduleLabSave();
  }
  const bl = pack.buildFull.buildLoot || {};
  const steps = { dot: 0, runes: 0, rhythm: 0, pierce: 0 };
  if (bl.keystone && typeof bl.keystone === 'object') {
    for (const k of Object.keys(steps)) steps[k] = Math.max(0, Math.min(3, Number(bl.keystone[k]) || 0));
  }
  state.labBoardSteps = steps;
  if (state.activeTab === 'lab') renderLab();
}

function labBuildFromSummary(summary, base) {
  const h = summary && summary.hero;
  if (!h) return base;
  const nextJob = h.job || base.jobId;
  const next = Object.assign({}, base, { level: Number(h.lv) || base.level, jobId: nextJob, gear: {} });
  if (nextJob !== base.jobId) { next.skillLevels = {}; next.skillRunes = {}; next.skillOrder = []; next.jobLv = 0; }
  else if (Number(h.jobLv) > 0) next.jobLv = Math.min(50, Number(h.jobLv));
  const topRune = (summary.runes || [])[0];
  if (topRune && topRune.name) {
    const hit = Object.keys(RUNES).find((id) => (RUNES[id].n || '') === topRune.name);
    if (hit) { next.runeId = hit; next.runeTier = 0; }
  }
  const own = labSkillIds(next.jobId).filter((id) => SKILLS[id].job === next.jobId);
  if (own.length && !own.includes(next.skillId)) next.skillId = own[0];
  const LC = window.LabCalc;
  const weapon = LC?.findItemByName?.(h.weaponName);
  next.weaponName = weapon && weapon.atk != null ? weapon.n : '';
  return next;
}

function renderLabDataCard() {
  const ld = state.labData;
  if (!ld) return '';
  const pack = ld.decoded;
  if (!pack) {
    return `<div class="card lab-data-card">
      <div class="card-hd"><span>ข้อมูลวัดผลล่าสุด</span><span class="badge warn">RAW</span></div>
      <div class="muted">ได้รับข้อมูลแล้ว แต่ถอดรหัสไม่สำเร็จ</div>
    </div>`;
  }
  const me = pack.me || {};
  const farm = pack.farm;
  const build = pack.buildFull || {};
  const skills = build.skills || {};
  const skillCount = Object.keys(skills).length;
  const received = new Date(ld.receivedAt).toLocaleTimeString('th-TH');
  let farmHtml = '';
  if (farm) {
    const dm = farm.dm || {};
    const dmg = dm.dmg || {};
    const secs = dm.secs || farm.secs || 0;
    const mode = farm.mode === 'dummy' ? 'ทดสอบหุ่น' : 'วัดผลฟาร์ม';
    farmHtml = `
      <div class="lab-data-farm">
        <div class="lab-build-line"><span class="lab-k">โหมด</span><b>${esc(mode)}</b></div>
        <div class="lab-build-line"><span class="lab-k">เวลา</span><b>${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')} นาที</b></div>
        <div class="lab-build-line"><span class="lab-k">ดาเมจรวม</span><b>${fmtNum(dmg.total || 0)}</b></div>
        <div class="lab-build-line"><span class="lab-k">DPS</span><b>${fmtNum(dmg.dpsElapsed || 0)}</b></div>
        <div class="lab-build-line"><span class="lab-k">Hit</span><b>${fmtNum(dmg.hits || 0)}</b></div>
        <div class="lab-build-line"><span class="lab-k">Crit %</span><b>${(dmg.critRate || 0).toFixed(1)}%</b></div>
        <div class="lab-build-line"><span class="lab-k">Miss</span><b>${fmtNum(dmg.misses || 0)}</b></div>
      </div>
    `;
  }
  return `<div class="card lab-data-card">
    <div class="card-hd"><span>ข้อมูลวัดผลล่าสุด</span><span class="badge good">${esc(received)}</span></div>
    <div class="lab-data-build">
      <div class="lab-build-line"><span class="lab-k">ตัวละคร</span><b>${esc(me.name || '—')} Lv${esc(me.lv || '—')}</b></div>
      <div class="lab-build-line"><span class="lab-k">อาชีพ</span><b>${esc(me.job || '—')}</b></div>
      <div class="lab-build-line"><span class="lab-k">สกิล</span><b>${skillCount} สกิล</b></div>
    </div>
    ${farmHtml}
  </div>`;
}

// Card slots of the calculator build (3 passive slots, same rule as in-game).
function labCalcCardSlotsHtml() {
  const lc = state.labCalc || {};
  const map = labCardMap();
  const cards = Array.isArray(lc.cardIds) ? lc.cardIds.slice(0, 3) : [];
  return [0, 1, 2].map((i) => {
    const c = cards[i] ? map[cards[i]] : null;
    return `<button class="lab-sim-card lab-sim-click${c ? '' : ' is-empty'}" type="button" data-lab-action="calcOpen" data-kind="calccard" data-key="${i}">
      ${c ? labCardFace(c.id, 26) : '<span class="lab-sim-noic">+</span>'}
      <span class="lab-sim-card-tx"><span class="lab-k">ช่อง ${i + 1}${c ? '' : ' · ว่าง'}</span> ${c ? `<b>${esc(c.n)}</b>` : '<span class="muted">กดเพื่อใส่การ์ด</span>'}</span>
    </button>`;
  }).join('');
}

// Calculator-only build used as the lab summary when no game session exists yet.
function labFallbackSummary() {
  const lc = state.labCalc || {};
  const job = lc.jobId || 'traveler';
  const map = labCardMap();
  const pas = (Array.isArray(lc.cardIds) ? lc.cardIds : []).map((id) => ({ name: (map[id] && map[id].n) || id }));
  return {
    hero: { name: 'บิลด์ในเครื่องคิด', job, jobName: JOBS[job] || job, lv: Number(lc.level) || 50, weaponName: lc.weaponName || '', pas },
    kpis: { dpsTotal: 0, dps5: 0, critRate: 0, critShare: 0, killsPerMin: 0, dtpsTotal: 0, deaths: 0 },
    econ: {},
    map: {},
    skills: [],
    enabled: false,
  };
}

// Calculator build with one gear slot changed (weapon uses weaponName, other slots live in lc.gear).
function labCalcWithGear(lc, slot, value) {
  const LC = window.LabCalc;
  const next = Object.assign({}, lc || {});
  if (slot === 'weapon') {
    if (!value || value === '__none__') next.weaponName = '';
    else {
      const it = LC && LC.findItemById(value);
      next.weaponName = it ? it.n : '';
      next.weaponAtk = 0;
      next.weaponMatk = 0;
    }
  } else {
    const gear = Object.assign({}, lc.gear || {});
    if (!value || value === '__none__') delete gear[slot];
    else gear[slot] = value;
    next.gear = gear;
  }
  return next;
}

function labCalcMetricsFor(LC, lc) {
  const eff = labEffectiveBuild(LC, lc, labRawBuild(lc));
  const stats = LC.calcStats(eff);
  const res = LC.calcDps(eff, stats);
  const all = LC.calcAllSkills ? LC.calcAllSkills(eff, stats) : null;
  return { eff, stats, res, all, dps: all && all.count > 1 ? all.totalDps : res.dps };
}

const LAB_IDLE_MS = 1500;
let labTouchedAt = 0;
let labLiveTimer = 0;
// Mark lab as in use and refresh live data once the user stops.
function noteLabTouch() {
  labTouchedAt = Date.now();
  if (labLiveTimer) clearTimeout(labLiveTimer);
  labLiveTimer = setTimeout(() => {
    labLiveTimer = 0;
    if (state.activeTab === 'lab' && !state.labSimOpen) renderLab();
  }, LAB_IDLE_MS + 100);
}
for (const ev of ['pointerdown', 'input', 'change', 'focusin']) $('labContainer').addEventListener(ev, noteLabTouch, true);

// Drag the auto-order grip to reorder skills (▲ ▼ buttons stay as the keyboard/touch alternative).
let labDragOrderId = '';
const labOrderRowOf = (t) => (t && t.closest ? t.closest('.lab-order-row') : null);
const labClearOrderDrag = () => {
  labDragOrderId = '';
  for (const r of document.querySelectorAll('#labContainer .lab-order-row.is-dragging, #labContainer .lab-order-row.is-over')) r.classList.remove('is-dragging', 'is-over');
};
const labFocusOrderRow = (id) => {
  for (const r of document.querySelectorAll('#labContainer .lab-order-row')) if (r.dataset.orderId === id) { r.focus(); return; }
};
$('labContainer').addEventListener('dragstart', (e) => {
  const grip = e.target.closest && e.target.closest('.lab-order-grip');
  const row = grip && labOrderRowOf(grip);
  labDragOrderId = (row && row.dataset.orderId) || '';
  if (!labDragOrderId) return;
  if (e.dataTransfer) { e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('application/x-lab-order', labDragOrderId); } catch {} }
  row.classList.add('is-dragging');
});
$('labContainer').addEventListener('dragover', (e) => {
  if (!labDragOrderId) return;
  const row = labOrderRowOf(e.target);
  if (!row) return;
  e.preventDefault();
  if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
  if (row.dataset.orderId === labDragOrderId || row.classList.contains('is-over')) return;
  for (const r of document.querySelectorAll('#labContainer .lab-order-row.is-over')) r.classList.remove('is-over');
  row.classList.add('is-over');
});
$('labContainer').addEventListener('drop', (e) => {
  if (!labDragOrderId) return;
  const row = labOrderRowOf(e.target);
  const id = labDragOrderId;
  labClearOrderDrag();
  if (!row) return;
  e.preventDefault();
  const lc = state.labCalc || {};
  const to = labAutoOrderIds(lc, lc.jobId || '').indexOf(row.dataset.orderId || '');
  if (to >= 0 && labMoveAutoOrder(id, to)) labFocusOrderRow(id);
});
$('labContainer').addEventListener('dragend', labClearOrderDrag);
const labContentEl = $('labContainer').closest('.content');
for (const ev of ['wheel', 'touchmove']) labContentEl?.addEventListener(ev, noteLabTouch, { passive: true });

function renderLab() {
  const box = $('labContainer');
  if (!box) return;
  const live = !!(state.summary && state.summary.hero);
  const s = live ? state.summary : labFallbackSummary();

  const k = s.kpis || {};
  const ec = s.econ || {};
  const metric = (label, value, note = '') => `<div class="lab-metric"><span class="lab-metric-k">${esc(label)}</span><b>${esc(value)}</b>${note ? `<small>${esc(note)}</small>` : ''}</div>`;
  const potEta = ec.hpPotEtaMin != null ? fmtEtaSec(ec.hpPotEtaMin * 60) : '—';
  const tips = labSuggestions(s);
  const toneClass = { bad: 'is-bad', warn: 'is-warn', good: 'is-good', info: 'is-info' };
  const labDataCard = renderLabDataCard();
  if (state.labTab === 'sim') state.labTab = 'equip';
  const tab = state.labTab || 'overview';

  const overviewHtml = !live ? `
    <div class="card">
      <div class="card-hd"><span>โหมดเครื่องคิด</span><span class="muted">ใช้ได้โดยไม่ต้องเปิดเกม</span></div>
      <p class="muted lab-overview-note">แล็บใช้คำนวณบิลด์ได้ทันทีจากแท็บ “บิลด์ &amp; DPS”, “ของสวมใส่”, “สกิล/รูน” และ “การ์ดมอน” · ถ้าต้องการลองบิลด์จริงจากจอเกม ให้กด “ดึงบิลด์จากเกม” ในแท็บ “ทดลองบิลด์”</p>
      <div class="lab-actions">
        <button class="btn accent-btn" type="button" data-lab-action="labTab" data-tab="build">ไปบิลด์ &amp; DPS</button>
        <button class="btn" type="button" data-lab-action="labTab" data-tab="equip">ใส่ของสวมใส่</button>
        <button class="btn" type="button" data-lab-action="labTab" data-tab="sim">ทดลองบิลด์จากเกม</button>
        <button class="btn" type="button" data-lab-action="start">เปิดเก็บข้อมูลแท็บนี้</button>
      </div>
    </div>` : `
    <div class="card">
      <div class="card-hd"><span>ตัวเลขหลัก</span><span class="muted">${esc(s.map?.name || '')}</span></div>
      <div class="lab-metrics">
        ${metric('DPS รวม', fmtNum(k.dpsTotal), `5 วิ ${fmtNum(k.dps5)}`)}
        ${metric('Crit', `${(Number(k.critRate) || 0).toFixed(1)}%`, `คิดเป็น ${(Number(k.critShare) || 0).toFixed(1)}% ของดาเมจ`)}
        ${metric('Kills/นาที', fmtNum(k.killsPerMin))}
        ${metric('DTPS', fmtNum(k.dtpsTotal), `ตาย ${k.deaths || 0}`)}
        ${metric('กำไร/ชม.', `${(ec.netProfitPerHr || 0) >= 0 ? '+' : ''}${fmtNum(ec.netProfitPerHr || 0)}`)}
        ${metric('ยา HP พอใช้', potEta)}
      </div>
    </div>
    <div class="card">
      <div class="card-hd"><span>จุดที่ควรลองในรอบถัดไป</span><span class="muted">วิเคราะห์จากเทเลเมทรีของเรา</span></div>
      <div class="lab-tips">
        ${tips.map((t) => `<div class="lab-tip ${toneClass[t.tone] || 'is-info'}"><b>${esc(t.title)}</b><span>${esc(t.text)}</span></div>`).join('')}
      </div>
    </div>
    <div class="card">
      <div class="card-hd"><span>ทดลองแบบ A/B</span><span class="muted">เปลี่ยนทีละอย่าง</span></div>
      <ol class="lab-steps">
        <li>กด <b>บันทึกรอบ</b> เก็บ baseline ของบิลด์ปัจจุบัน</li>
        <li>เปลี่ยนของ/รูน/สกิลเพียง 1 อย่าง แล้วฟาร์มในเงื่อนไขเดิมอย่างน้อย 10 นาที</li>
        <li>กด <b>บันทึกรอบ</b> อีกครั้ง แล้วเปิด <b>เทียบรอบ</b> เพื่อดู DPS, Crit และกำไรที่เปลี่ยนไป</li>
      </ol>
      <div class="lab-actions">
        <button class="btn accent-btn" type="button" data-lab-action="save">บันทึกรอบนี้</button>
        <button class="btn" type="button" data-lab-action="compare">ไปแท็บเทียบรอบ</button>
      </div>
    </div>
    <div class="card lab-external">
      <div>
        <div class="lab-external-title">ต่อยอดกับ wikimer lab</div>
        <p class="muted">ข้อมูลไอเทม/เซ็ต/บอส/การ์ดวิชามอนดึงจากวิกิเกม (play.nightcamp.app) และ wikimer lab มาแสดงในแอป · ส่วนจำลองและคำแนะนำละเอียดเปิดใช้ฟรีที่ <code>wikimer.pages.dev/lab</code> (ฟีเจอร์ “ส่งเข้าซิม” ต้องสมัครสมาชิก) · ปุ่ม “ส่งบิลด์จอนี้เข้า Lab” ด้านบนส่งบิลด์ของจอนี้ไปที่นั่น</p>
      </div>
    </div>`;

  const missing = '<div class="card"><div class="muted">ไม่พบโมดูลคำนวณ</div></div>';
  const content = !window.LabCalc ? missing
    : tab === 'build' ? renderLabBuildTab()
      : tab === 'equip' ? renderLabEquipTab()
        : tab === 'settings' ? renderLabSettingsTab()
          : tab === 'gear' ? renderLabGearTab()
            : tab === 'runes' ? renderLabRuneTab()
              : tab === 'board' ? renderLabBoardTab()
                : tab === 'cards' ? renderLabCardsTab()
                  : tab === 'jobs' ? renderLabJobTab()
                    : tab === 'ab' ? renderLabAbTab()
                      : tab === 'detail' ? renderLabDetailTab()
                        : tab === 'formula' ? renderLabFormulaTab()
                          : tab === 'measure' ? renderLabMeasureTab()
                            : overviewHtml;
  const detailHtml = state.labItemDetail ? renderLabItemDetail(state.labItemDetail) : '';
  const tabBtn = ([id, label]) => `<button class="lab-tab ${tab === id ? 'active' : ''}" type="button" role="tab" aria-selected="${tab === id ? 'true' : 'false'}" data-lab-action="labTab" data-tab="${id}">${label}</button>`;
  const labGroups = [
    ['สร้างบิลด์', LAB_TABS.filter(([id]) => ['build', 'equip', 'settings', 'jobs', 'runes', 'board', 'cards'].includes(id))],
    ['วิเคราะห์', LAB_TABS.filter(([id]) => ['detail', 'ab', 'formula', 'measure'].includes(id))],
    ['ภาพรวม / แนะนำ', LAB_TABS.filter(([id]) => ['overview', 'gear'].includes(id))],
  ];
  const tabsHtml = `<nav class="lab-tabgroups" aria-label="เมนูห้องแล็บ">${labGroups.map(([title, list]) =>
    `<div class="lab-tabgroup"><span class="lab-tabgroup-t">${title}</span><div class="lab-tabs" role="tablist" aria-label="${title}">${list.map(tabBtn).join('')}</div></div>`
  ).join('')}</nav>`;
  const upgradeHtml = renderLabUpgradeStrip();
  const guideHtml = `<div class="lab-guide">
    <span class="lab-guide-step"><b>1</b> ปรับสเตตัส/ของ/สกิลในแท็บด้านล่าง</span><span class="lab-guide-sep">→</span><span class="lab-guide-step"><b>2</b> ดู DPS เปลี่ยนทันที</span><span class="lab-guide-sep">→</span><span class="lab-guide-step"><b>3</b> กดชิป “ทำอะไรได้แรงขึ้น” เพื่อใส่ทันที</span>
    <button class="btn small accent-btn lab-guide-btn" type="button" data-lab-action="grabBuild">${live ? 'ดึงบิลด์จากเกม' : 'ดึงบิลด์จริงจากเกม'}</button>
  </div>`;
  const calcModal = state.labSimOpen ? renderLabCalcPicker(window.LabCalc) : '';
  const scrollEl = box.closest('.content');
  const keepScroll = scrollEl ? scrollEl.scrollTop : 0;
  box.innerHTML = `${labDataCard}<div class="lab-shell"><aside class="lab-side" aria-label="สรุปตัวละคร">${labSidebarHtml(s)}</aside><div class="lab-main">${guideHtml}${tabsHtml}${upgradeHtml}${detailHtml}${content}</div></div>${calcModal}`;
  if (scrollEl && keepScroll) scrollEl.scrollTop = keepScroll;
  if (state.labSimOpen) applyLabSimFilter();
  scheduleLabSave();
}

// Skills per job, built once so job views never scan all 460 skills.
const LAB_JOB_SKILLS = {};
const LAB_JOB_DAMAGE_SKILLS = {};
for (const [id, meta] of Object.entries(SKILLS)) {
  if (!meta) continue;
  (LAB_JOB_SKILLS[meta.job] ||= []).push(id);
  if (labIsDamageSkill(id)) (LAB_JOB_DAMAGE_SKILLS[meta.job] ||= []).push(id);
}
const labJobDpsCache = new Map();
// Per-job skill DPS for one build, cached by every input calcStats/calcDps read.
// skillId is not in the key: the map overrides it for each candidate skill.
function labJobDpsFor(LC, build, jobId) {
  const key = [jobId, build.level, build.str, build.agi, build.vit, build.int, build.dex, build.luk, build.weaponAtk, build.weaponMatk, build.critDmgPct, build.castRedPct, build.gearAtkPct, build.gearSpdPct, build.gearSkillPct, build.gearCritPct, build.gearCdrPct, build.runeId, build.runeTier, build.skillLv, (build.cardIds || []).join(','), JSON.stringify(build.skillLevels || {}), JSON.stringify(build.skillRunes || {})].join('|');
  let entry = labJobDpsCache.get(key);
  if (!entry) {
    const stats = LC.calcStats(build);
    const map = new Map();
    for (const id of LAB_JOB_DAMAGE_SKILLS[jobId] || []) {
      const lv = Number((build.skillLevels || {})[id]) || 0;
      const codes = Array.isArray((build.skillRunes || {})[id]) ? build.skillRunes[id] : [];
      const r = codes.length ? LC.runeCodeInfo(codes[0]) : null;
      const sub = Object.assign({}, build, { skillId: id, skillLv: lv || build.skillLv, runeId: r && RUNES[r.id] ? r.id : '', runeTier: r ? r.tier : 0 });
      map.set(id, LC.calcDps(sub, stats).dps);
    }
    entry = { map, stats };
    if (labJobDpsCache.size >= 24) labJobDpsCache.clear();
    labJobDpsCache.set(key, entry);
  }
  return entry;
}

// Top strip like wikimer lab: the 3 biggest DPS gains for the current calculator build.
// Each chip is a button that applies the change to the calculator build.
function renderLabUpgradeStrip() {
  const LC = window.LabCalc;
  if (!LC) return '';
  const lc = state.labCalc || {};
  const raw = labRawBuild(lc);
  const build = labEffectiveBuild(LC, lc, raw);
  const items = [];
  const wt = LC.JOB_WT[build.jobId] || '';
  const w = LC.recommendWeapons(raw, 1, wt)[0];
  if (w && w.gainPct > 0.05) items.push({ icon: wikiItemIcon(w.item.id, 22), label: `อาวุธ: ${w.item.n}`, pct: w.gainPct, kind: 'weapon', value: w.item.n });
  const r = LC.compareRunes(build, 1, build.skillId)[0];
  if (r && r.gainPct > 0.05) items.push({ icon: runeIcon(r.runeId, r.tier + 1, 22), label: `รูน: ${r.name} T${r.tier + 1}`, pct: r.gainPct, kind: 'rune', value: r.runeId, tier: r.tier });
  const jobDps = labJobDpsFor(LC, build, build.jobId);
  const baseDps = LC.calcDps(build, jobDps.stats).dps;
  let bestSk = null;
  for (const [id, dps] of jobDps.map) {
    const pct = baseDps > 0 ? (dps / baseDps - 1) * 100 : 0;
    if (!bestSk || pct > bestSk.pct) bestSk = { id, pct };
  }
  if (bestSk && bestSk.pct > 0.05) items.push({ icon: skillIcon({ id: bestSk.id }, 22), label: `สกิล: ${labSkillLabel(bestSk.id)}`, pct: bestSk.pct, kind: 'skill', value: bestSk.id });
  items.sort((a, b) => b.pct - a.pct);
  if (!items.length) return '';
  return `<div class="lab-upstrip"><span class="lab-upstrip-t">ทำอะไรได้แรงขึ้น</span>${items.slice(0, 3).map((it) => `<button class="lab-upstrip-item" type="button" data-lab-action="applyUpgrade" data-kind="${esc(it.kind)}" data-value="${esc(it.value)}"${it.tier != null ? ` data-tier="${it.tier}"` : ''} title="กดเพื่อใช้กับบิลด์ในเครื่องคิด">${it.icon}<span>${esc(it.label)}</span><b class="is-up">+${it.pct.toFixed(1)}%</b></button>`).join('')}<button class="btn small" type="button" data-lab-action="labTab" data-tab="gear">ดูทั้งหมด</button></div>`;
}
const LAB_STAT_LABELS = { def: 'DEF', mdef: 'MDEF', hp: 'HP', sp: 'SP', str: 'STR', agi: 'AGI', vit: 'VIT', int: 'INT', dex: 'DEX', luk: 'LUK', atk: 'ATK', hit: 'HIT', flee: 'FLEE', spd: 'SPD', skill: 'ดาเมจสกิล', crit: 'คริติคอล', cdr: 'ลดคูลดาวน์' };
const LAB_PCT_STATS = new Set(['skill', 'crit', 'cdr', 'atk', 'spd']);
const LAB_RARITY = { common: 'ธรรมดา', rare: 'หายาก', epic: 'มหากาพย์', legend: 'ตำนาน', fashion: 'แฟชั่น' };

function labStatChips(st) {
  return Object.entries(st || {}).map(([key, v]) => {
    const label = LAB_STAT_LABELS[key] || key;
    const val = LAB_PCT_STATS.has(key) ? `+${Math.round(Number(v) * 100)}%` : `+${v}`;
    return `<span class="lab-chip">${esc(label)} ${esc(val)}</span>`;
  }).join('');
}

function labItemCard(it, detailId, usesMatk, extra = '') {
  const icon = wikiItemIcon(it.id, 34);
  return `<div class="lab-item lab-item--click r-${esc(it.r || 'common')}${detailId === it.id ? ' is-selected' : ''}" data-item-id="${esc(it.id)}" role="button" tabindex="0" title="คลิกดูรายละเอียด">
    <div class="lab-item-ic">${icon || '<span class="lab-item-noic">?</span>'}</div>
    <div class="lab-item-body">
      <div class="lab-item-name">${esc(it.n)} <span class="muted">Lv${esc(it.lv)}</span></div>
      <div class="lab-item-stats">${labStatChips(it.st)}${it.atk != null ? `<span class="lab-chip">${usesMatk ? 'MATK' : 'ATK'} ${esc(it.atk)}</span>` : ''}${extra}</div>
    </div>
  </div>`;
}

function labSidebarHtml(s) {
  const h = s.hero;
  const k = s.kpis || {};
  const LC = window.LabCalc;
  const lc = state.labCalc || {};
  let raw = null;
  let eff = null;
  let stats = null;
  let res = null;
  if (LC) {
    raw = labRawBuild(lc);
    eff = labEffectiveBuild(LC, lc, raw);
    stats = LC.calcStats(eff);
    res = LC.calcDps(eff, stats);
  }
  const used = LC && raw ? LC.totalStatCost(raw) : 0;
  const have = LC && raw ? LC.statusPointsAt(raw.level) : 0;
  const over = used > have;
  const actual = Number(k.dps5) || 0;
  const all = res && LC.calcAllSkills ? LC.calcAllSkills(eff, stats) : null;
  const multi = !!(all && all.count > 1);
  const approx = res ? (multi ? all.totalDps : res.dps) : 0;
  const factor = actual > 0 && approx > 0 ? actual / approx : 0;
  const mainSkillId = eff ? eff.skillId : (lc.skillId || (SKILLS.q ? 'q' : ''));
  const mainSkill = SKILLS[mainSkillId];
  const runeIdNow = eff ? eff.runeId : lc.runeId;
  const runeTierIdx = eff ? Math.max(0, Math.min(2, Number(eff.runeTier) || 0)) : Math.min(2, Number(lc.runeTier) || 0);
  const rune = runeIdNow && RUNES[runeIdNow] ? RUNES[runeIdNow] : null;
  const runeTier = rune ? runeTierIdx + 1 : 0;
  const weapon = (eff && eff.weaponName) || lc.weaponName || h.weaponName || '—';
  const jobId = (raw && raw.jobId) || lc.jobId || h.job || 'traveler';
  const pas = (h.pas || []).map((x) => x.name).filter(Boolean);
  const row = (label, value, cls = '') => `<div class="lab-side-row"><span>${esc(label)}</span><b class="${cls}">${esc(value)}</b></div>`;
  const statRows = res ? [
    row('ATK', fmtNum(stats.atk)),
    row('MATK', fmtNum(stats.matk)),
    row('คริติคอล', `${res.critRate.toFixed(1)}% · ×${res.critMult.toFixed(2)}`),
    row('ดาเมจ/ฮิต', fmtNum(res.expectedHit)),
    row('เวลาร่าย', `${res.castTime.toFixed(2)} วิ`),
    row('ความเร็วตี', `×${res.attackSpeedMult.toFixed(2)} · ${res.attackInterval.toFixed(2)} วิ`),
    row('ความแม่น', `${res.accuracyPct.toFixed(1)}%`),
    row('ตีปกติ', `${fmtNum(multi ? all.normalDps : res.normalDps)} DPS`),
    row('HP', fmtNum(stats.hp)),
    row('ลดดาเมจ', `${stats.dmgReduction.toFixed(1)}%`),
    row('DPS ประมาณ', fmtNum(approx), 'is-gold'),
    actual > 0 ? row('DPS จริง (5 วิ)', fmtNum(actual), 'is-gold') : '',
    factor > 0 ? row('ตัวคูณ', `×${factor.toFixed(2)}`) : '',
  ].join('') : '';
  const fromGame = !!(state.summary && state.summary.hero);
  const sideDiffPct = actual > 0 && approx > 0 ? (actual / approx - 1) * 100 : 0;
  const base0 = window.LabCalc || null;
  const settingChips = [];
  if (base0) {
    const relList = (base0.bossRelics().list) || {};
    const stepsNow = Object.assign({ dot: 0, runes: 0, rhythm: 0, pierce: 0 }, lc.board || state.labBoardSteps || {});
    const stepSum = Object.values(stepsNow).reduce((a, v) => a + (Number(v) || 0), 0);
    if (lc.coating) settingChips.push(['settings', `เคลือบ ${elName(lc.coating) || lc.coating}`]);
    if (lc.targetEl) settingChips.push(['settings', `ธาตุเป้า ${elName(lc.targetEl) || lc.targetEl}`]);
    if (lc.partyMode === 'multi') settingChips.push(['settings', 'ฝูง 5']);
    const buffCount = ['buffAtkPct', 'buffMatkPct', 'buffCastPct', 'buffCritPct', 'buffCritDmgPct'].filter((f) => Number(lc[f]) > 0).length;
    if (buffCount) settingChips.push(['settings', `บัฟ ${buffCount} อย่าง`]);
    if (stepSum > 0) settingChips.push(['board', `บอร์ด ${stepSum} ขั้น`]);
    if (Array.isArray(lc.relics) && lc.relics.length) settingChips.push(['board', `เรลิก ${lc.relics.map((k) => relList[k]?.n || k).join(', ')}`]);
    const tgtParts = [];
    if (lc.targetArmor) tgtParts.push(({ heavy: 'เกราะหนัก', spirit: 'วิญญาณ', hide: 'หนัง', flesh: 'เนื้อ' })[lc.targetArmor] || lc.targetArmor);
    if (Number(lc.targetDefPct) > 0 || Number(lc.targetMdefPct) > 0) tgtParts.push(`DEF ${Number(lc.targetDefPct) || 0}/${Number(lc.targetMdefPct) || 0}%`);
    if (tgtParts.length) settingChips.push(['settings', `เป้า ${tgtParts.join(' ')}`]);
    if (Number(lc.piercePct) > 0) settingChips.push(['settings', `เจาะ ${lc.piercePct}%`]);
    if (Number(lc.otherDelaySec) > 0) settingChips.push(['settings', `ท่าอื่น ${lc.otherDelaySec} วิ`]);
    if (lc.reactionId && REACTION_META[lc.reactionId]) settingChips.push(['settings', `ปฏิกิริยา ${REACTION_META[lc.reactionId].name}${Number(lc.reactionPct) > 0 ? ` +${lc.reactionPct}%` : ''}`]);
  }
  return `<div class="lab-side-card">
      <div class="lab-side-head">
        <div class="lab-side-ava"><img class="lab-side-job" src="assets/jobs/${esc(jobId)}.webp" width="46" height="46" alt="" loading="lazy" onerror="this.style.display='none';if(this.nextElementSibling)this.nextElementSibling.style.display=''"><span class="lab-side-ava-fb" style="display:none">${skillIcon({ id: mainSkillId }, 38)}</span></div>
        <div class="lab-side-id">
          <div class="lab-side-name">${esc(h.name || 'ตัวละคร')}</div>
          <div class="lab-side-sub">${esc(jobName(h) || '—')} · Lv${esc(h.lv)}</div>
          <span class="lab-side-badge">${fromGame ? 'จากเกม' : 'บิลด์ในเครื่องคิด'}</span>
        </div>
      </div>
      <div class="lab-side-dps">
        <div class="lab-side-k">${multi ? `ดาเมจต่อวินาที · รวม ${all.count} สกิล` : 'ดาเมจต่อวินาที (ประมาณ)'}</div>
        <div class="lab-side-dps-num">${fmtNum(approx)}</div>
        <div class="lab-side-dps-sub">${multi ? `ตามลำดับออโต้ · สกิล ${fmtNum(all.skillDps)} + ตีปกติ ${fmtNum(all.normalDps)} · ค่าประมาณ` : 'คำนวณจากสูตรในเครื่องคิด'}${actual > 0 ? ` · จริง 5 วิ ${fmtNum(actual)} (${sideDiffPct >= 0 ? '+' : '−'}${Math.abs(sideDiffPct).toFixed(0)}%)` : ''}</div>
      </div>
      <div class="lab-side-sec">
        <div class="lab-side-sec-t">อาวุธ</div>
        <div class="lab-side-val">${esc(weapon)}</div>
      </div>
      <div class="lab-side-sec">
        <div class="lab-side-sec-t">สกิลหลัก &amp; รูน</div>
        <div class="lab-side-skill">${skillIcon({ id: mainSkillId }, 20)} <span>${esc(mainSkill?.n || mainSkillId || '—')}</span></div>
        <div class="lab-side-rune">${rune ? `${runeIcon(runeIdNow, runeTier, 16)} <span>${esc(rune.n || runeIdNow)} T${runeTier}</span>` : '<span class="muted">ไม่ใส่รูน</span>'}</div>
      </div>
      ${pas.length ? `<div class="lab-side-sec"><div class="lab-side-sec-t">พาสซีฟ</div><div class="lab-side-val">${pas.map(esc).join(' · ')}</div></div>` : ''}
      ${settingChips.length ? `<div class="lab-side-sec"><div class="lab-side-sec-t">ค่าที่ตั้งไว้</div><div class="lab-side-chips">${settingChips.map(([tabId, label]) => `<button class="lab-chip lab-chip-btn" type="button" data-lab-action="labTab" data-tab="${tabId}">${esc(label)}</button>`).join('')}</div></div>` : ''}
      <div class="lab-side-budget${over ? ' is-over' : ''}">แต้มสเตตัส ${used} / ${have}${over ? ` (เกิน ${used - have})` : ` · เหลือ ${have - used}`}</div>
      <details class="lab-side-details"><summary>ดูค่าสเตตัสทั้งหมด</summary><div class="lab-side-stats">${statRows}</div></details>
      <div class="lab-side-actions">
        <button class="btn small accent-btn" type="button" data-lab-action="grabBuild">ดึงบิลด์จากเกม</button>
        ${state.summary && state.summary.hero ? '<button class="btn small" type="button" data-lab-action="fillFromBuild" title="โหลดค่าบิลด์จากเกมเข้าหน้า บิลด์ & DPS">ใช้บิลด์จอนี้ในเครื่องคิด</button>' : ''}
      </div>
    </div>`;
}

function labIsDamageSkill(id) {
  const v = SKILLS[id];
  return !!(v && v.active && /%/.test(v.d || '') && ['phys', 'magic', 'hybrid', 'best'].includes(v.type));
}

function labAutoOrderIds(lc, jobId) {
  const l = lc || {};
  const job = jobId || l.jobId || 'traveler';
  if (l.jobId && jobId && l.jobId !== jobId) return [];
  const ing = state.labIngame;
  const pack = ing && ing.pack ? ing.pack : null;
  const bf = (pack && pack.buildFull) || {};
  const levels = l.skillLevels && typeof l.skillLevels === 'object' ? l.skillLevels : {};
  const hasSaved = Object.keys(levels).length > 0;
  const lvOf = (id) => {
    if (hasSaved) { const n = Number(levels[id]); return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0; }
    if (!pack || bf.job !== job) return 0;
    const v = (bf.skills || {})[id];
    return typeof v === 'number' ? v : ((v && v.lv) || 0);
  };
  const valid = (id) => !!id && !!SKILLS[id] && SKILLS[id].active && labIsDamageSkill(id) && lvOf(id) > 0;
  const out = [];
  const seen = new Set();
  const push = (id) => { if (typeof id === 'string' && valid(id) && !seen.has(id)) { seen.add(id); out.push(id); } };
  for (const id of Array.isArray(l.skillOrder) ? l.skillOrder : []) push(id);
  // Learned damage skills that are not in the saved order go at the end (same order as calcAllSkills).
  for (const id of Object.keys(levels)) push(id);
  return out;
}

// Move one skill in the auto order to a new index. Persists the full visible order and re-renders.
function labMoveAutoOrder(id, toIndex) {
  const lc = state.labCalc || {};
  const visible = labAutoOrderIds(lc, lc.jobId || '');
  const from = visible.indexOf(id);
  if (from < 0 || toIndex < 0 || toIndex >= visible.length || toIndex === from) return false;
  const order = visible.slice();
  order.splice(from, 1);
  order.splice(toIndex, 0, id);
  const rest = (Array.isArray(lc.skillOrder) ? lc.skillOrder : []).filter((x) => typeof x === 'string' && !order.includes(x));
  lc.skillOrder = order.concat(rest);
  state.labCalcEdited = true;
  scheduleLabSave();
  renderLab();
  return true;
}

// After renderLab() replaces the DOM, put keyboard focus back on the same control (or its opposite step) if it is still enabled.
function labRefocus(selector, match, dirKey, dirVal) {
  const list = Array.from(document.querySelectorAll('#labContainer ' + selector));
  const same = (el) => Object.keys(match).every((k) => el.dataset[k] === String(match[k]));
  const pick = (v) => list.find((x) => same(x) && Number(x.dataset[dirKey]) === v);
  let el = pick(dirVal);
  if (!el || el.disabled) el = pick(-dirVal);
  if (el && !el.disabled) el.focus();
}

function labSkillIds(jobId) {
  return Object.keys(SKILLS).filter((id) => labIsDamageSkill(id) && (!jobId || SKILLS[id].job === jobId || SKILLS[id].job === 'traveler'));
}

function labSkillIssuesHtml(plan) {
  if (!plan) return '';
  const rows = [];
  const names = (id) => (SKILLS[id] && SKILLS[id].n) || id;
  for (const it of plan.issues || []) {
    if (it.type === 'missing-req') rows.push(`<div class="lab-skill-issue is-bad">${esc(names(it.skillId))}: ต้องมี ${esc(names(it.reqId))} Lv ${it.need} (มี Lv ${it.have})</div>`);
    else if (it.type === 'over-budget') rows.push(`<div class="lab-skill-issue is-bad">ใช้แต้มสกิลเกิน ${it.over} (ใช้ ${it.spent} / มี ${it.available})</div>`);
    else if (it.type === 'overmax') rows.push(`<div class="lab-skill-issue is-bad">${esc(names(it.skillId))} เกินเลเวลสูงสุด Lv ${it.max} (มี Lv ${it.lv})</div>`);
    else if (it.type === 'order-req') rows.push(`<div class="lab-skill-issue is-warn">${esc(names(it.skillId))} อยู่ในลำดับก่อน ${esc(names(it.reqId))} ที่เป็นเงื่อนไขก่อนหน้า</div>`);
    else if (it.type === 'unknown-req') rows.push(`<div class="lab-skill-issue is-warn">${esc(names(it.skillId))}: วิกิยังไม่มีข้อมูลเงื่อนไขสกิลก่อนหน้า</div>`);
    else if (it.type === 'unknown') rows.push(`<div class="lab-skill-issue is-warn">ไม่รู้จักสกิล ${esc(it.skillId)}</div>`);
  }
  return rows.length ? `<div class="lab-skill-issues">${rows.slice(0, 12).join('')}${rows.length > 12 ? `<div class="lab-skill-issue is-warn">… อีก ${rows.length - 12} รายการ</div>` : ''}</div>` : '';
}

function updateLabCardGrid() {
  const w = $('labCardWrap');
  if (w) w.innerHTML = renderLabCardsGridHtml();
}

function labRawBuild(lc) {
  return {
    level: Number(lc.level) || 50, str: Number(lc.str) || 0, agi: Number(lc.agi) || 0, vit: Number(lc.vit) || 0,
    int: Number(lc.int) || 0, dex: Number(lc.dex) || 0, luk: Number(lc.luk) || 0,
    jobId: lc.jobId || 'traveler', skillId: lc.skillId || 'q', runeId: lc.runeId || '', runeTier: Number(lc.runeTier) || 0,
    jobLv: Number(lc.jobLv) || 0,
    skillLevels: lc.skillLevels && typeof lc.skillLevels === 'object' ? lc.skillLevels : {},
    skillRunes: lc.skillRunes && typeof lc.skillRunes === 'object' ? lc.skillRunes : {},
    skillOrder: Array.isArray(lc.skillOrder) ? lc.skillOrder : [],
    weaponAtk: Number(lc.weaponAtk) || 0, weaponMatk: Number(lc.weaponMatk) || 0, weaponName: lc.weaponName || '',
    critDmgPct: Number(lc.critDmgPct) || 0, castRedPct: Number(lc.castRedPct) || 0,
    cardIds: Array.isArray(lc.cardIds) ? lc.cardIds.slice(0, 3) : [],
    skillLv: Number(lc.skillLv) || 10,
    coating: lc.coating || '',
    targetEl: lc.targetEl || '',
    partyMode: lc.partyMode === 'multi' ? 'multi' : 'single',
    board: Object.assign({ dot: 0, runes: 0, rhythm: 0, pierce: 0 }, lc.board || {}),
    relics: Array.isArray(lc.relics) ? lc.relics.slice(0, 2) : [],
    buffAtkPct: Number(lc.buffAtkPct) || 0,
    buffMatkPct: Number(lc.buffMatkPct) || 0,
    buffCastPct: Number(lc.buffCastPct) || 0,
    buffCritPct: Number(lc.buffCritPct) || 0,
    buffCritDmgPct: Number(lc.buffCritDmgPct) || 0,
    targetDefPct: Number(lc.targetDefPct) || 0,
    targetMdefPct: Number(lc.targetMdefPct) || 0,
    targetArmor: lc.targetArmor || '',
    targetLv: Number(lc.targetLv) || 0,
    piercePct: Number(lc.piercePct) || 0,
    otherDelaySec: Number(lc.otherDelaySec) || 0,
    reactionId: lc.reactionId || '',
    reactionPct: Number(lc.reactionPct) || 0,
    calibDefPhysScale: (state.labCalib && state.labCalib.defPhysScale) || 1,
    calibDefMagicScale: (state.labCalib && state.labCalib.defMagicScale) || 1,
    calibArmorOverrides: (state.labCalib && state.labCalib.armorOverrides) || {},
    calibFarmFactor: labFarmFactorFor(lc),
    consts: state.labConsts,
  };
}

function labFarmAppliedFactor(lc, cal) {
  const c = cal || state.labCalib || {};
  const b = LabFarm.buildKey(lc || {});
  const byBuild = c.farmByBuild || {};
  const byJob = c.farmByJob || {};
  const v = byBuild[b.key] != null ? byBuild[b.key] : byJob[b.jobId];
  return Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : 1;
}

function labFarmFactorFor(lc) {
  return labFarmAppliedFactor(lc, state.labCalib);
}

function labFarmBaseCalc(lc) {
  const LC = window.LabCalc;
  if (!LC) return null;
  const eff = labEffectiveBuild(LC, lc, labRawBuild(lc));
  const stats = LC.calcStats(eff);
  const res = LC.calcDps(eff, stats);
  return { res, baseCalc: res.dps / (res.farmFactor || 1) };
}

// Save one calculator-vs-game comparison. Auto calls are throttled; manual clicks always add.
function recordLabFarmSample(manual) {
  const LC = window.LabCalc;
  const s = state.summary;
  const lc = state.labCalc || {};
  if (!LC || !s || !s.hero) return { ok: false, msg: 'ยังไม่มีข้อมูลจากเกมให้เทียบ' };
  if (state.labCalcEdited) return { ok: false, msg: 'บิลด์ในแล็บถูกแก้แล้ว ไม่ตรงกับบิลด์ในเกม' };
  if (!state.labCalcAuto) return { ok: false, msg: 'ยังไม่ได้ดึงบิลด์จากเกม' };
  if (String(lc.jobId || '') !== String(s.hero.job || '') || Number(lc.level) !== Number(s.hero.lv)) return { ok: false, msg: 'บิลด์ในแล็บไม่ตรงกับตัวละครในเกม' };
  if (Number.isFinite(Number(s.tabId)) && Number.isFinite(Number(state.selectedTabId)) && Number(s.tabId) !== Number(state.selectedTabId)) return { ok: false, msg: 'ข้อมูลเกมคนละจอกับบิลด์นี้' };
  const k = s.kpis || {};
  const actual = Number(k.dps5) || 0;
  if (!(actual > 0)) return { ok: false, msg: 'ยังไม่มี DPS จริงจากเกม' };
  const calc = labFarmBaseCalc(lc);
  if (!calc || !(calc.baseCalc > 0)) return { ok: false, msg: 'คำนวณ DPS ของบิลด์นี้ไม่ได้' };
  const now = Date.now();
  const log = state.labFarmLog || { version: 1, samples: [] };
  const last = log.samples.length ? log.samples[log.samples.length - 1] : null;
  if (!manual) {
    if (now - (state.labFarmAutoAt || 0) < LAB_FARM_AUTO_MS) return { ok: false, auto: true };
    if (last && last.buildKey === LabFarm.buildKey(lc).key && Math.abs(last.actualDps - actual) < 0.01) return { ok: false, auto: true };
  }
  const sample = LabFarm.makeSample({ build: lc, calcDps: calc.baseCalc, actualDps: actual, actualTotalDps: k.dpsTotal, map: s.map && s.map.name, mode: 'farm', tabId: s.tabId, at: now });
  if (!sample) return { ok: false, msg: 'ข้อมูล DPS ไม่ถูกต้อง' };
  state.labFarmLog = LabFarm.appendSample(log, sample);
  if (!manual) state.labFarmAutoAt = now;
  saveLabFarmLog();
  if (state.activeTab === 'lab') renderLab();
  return { ok: true, msg: manual ? 'บันทึกผลเทียบกับเกมแล้ว' : '' };
}

function labEffectiveBuild(LC, lc, raw) {
  const build = Object.assign({}, raw || labRawBuild(lc));
  const weapon = lc.weaponName ? LC.findItemByName(lc.weaponName) : null;
  const items = [];
  if (weapon) items.push(weapon);
  const gear = lc.gear && typeof lc.gear === 'object' ? lc.gear : {};
  for (const sl of Object.keys(gear)) {
    if (sl === 'weapon' || !gear[sl] || gear[sl] === '__none__') continue;
    const it = LC.findItemById(gear[sl]);
    if (it && it.s !== 'weapon') items.push(it);
  }
  if (!items.length) return build;
  const usesMatk = LC.parseSkill(SKILLS[build.skillId] || SKILLS.q || {}).usesMatk;
  let eff = Object.assign({}, build);
  if (weapon) { eff.weaponAtk = 0; eff.weaponMatk = 0; }
  for (const it of items) eff = LC.applyItem(eff, it, usesMatk);
  return eff;
}

function renderLabCalcOutput(LC, lc) {
  const raw = labRawBuild(lc || {});
  const eff = labEffectiveBuild(LC, lc || {}, raw);
  const stats = LC.calcStats(eff);
  const res = LC.calcDps(eff, stats);
  const all = LC.calcAllSkills ? LC.calcAllSkills(eff, stats) : null;
  const multi = !!(all && all.count > 1);
  const plan = all ? all.plan : null;
  const used = LC.totalStatCost(raw);
  const have = LC.statusPointsAt(raw.level);
  const over = used > have;
  const k = (state.summary && state.summary.kpis) || {};
  const actual = Number(k.dps5) || 0;
  const factor = actual > 0 && res.dps > 0 ? actual / res.dps : 0;
  const cell = (label, value, note = '') => `<div class="lab-metric"><span class="lab-metric-k">${esc(label)}</span><b>${esc(value)}</b>${note ? `<small>${esc(note)}</small>` : ''}</div>`;
  return `
    <div class="lab-metrics lab-sheet">
      ${cell('ATK / MATK', `${fmtNum(stats.atk)} / ${fmtNum(stats.matk)}`)}
      ${cell('Crit', `${res.critRate.toFixed(1)}%`, `x${res.critMult.toFixed(2)}`)}
      ${cell('HP / ลดดาเมจ', `${fmtNum(stats.hp)} / ${stats.dmgReduction.toFixed(1)}%`)}
      ${cell('ดาเมจ/ฮิต', fmtNum(res.expectedHit), `base ${fmtNum(res.baseDmg)}`)}
      ${cell('เวลาร่าย', `${res.castTime.toFixed(2)} วิ`, `${res.hitsPerCast.toFixed(2)} ฮิต/ร่าย`)}
      ${cell('DPS ประมาณ', fmtNum(res.dps))}
      ${multi ? cell('DPS ทุกสกิล (ออโต้)', fmtNum(all.totalDps), `${all.count} สกิล · สกิล ${fmtNum(all.skillDps)} + ตีปกติ ${fmtNum(all.normalDps)}`) : ''}
      ${actual > 0 ? cell('DPS จริง (5 วิ)', fmtNum(actual), factor > 0 ? `ประมาณ ×${factor.toFixed(2)}` : '') : ''}
      ${cell('DPS รวม', fmtNum(Number(k.dpsTotal) || 0), 'ทั้งรอบ')}
    </div>
    ${multi ? `<div class="lab-allskills"><div class="lab-sim-t">ทุกสกิลตามลำดับออโต้ที่ตั้งไว้ (${all.count} สกิล) · ค่าประมาณ</div>${all.skills.map((r, i) => `<div class="lab-allskill-row"><span class="lab-allskill-i">${i + 1}</span>${skillIcon({ id: r.id }, 20)}<b>${esc(skillNameShort(r.id))}</b><span class="lab-allskill-lv">Lv ${r.lv}${r.runeId ? ' · ' + esc((RUNES[r.runeId] && RUNES[r.runeId].n) || r.runeId) : ''}</span><span class="lab-allskill-dps">${fmtNum(r.dps)} DPS <small>${r.sharePct.toFixed(1)}%</small></span></div>`).join('')}${all.skills.some((r) => r.casts === 0) ? `<div class="lab-skill-issue is-warn">ลำดับนี้ทำให้ ${all.skills.filter((r) => r.casts === 0).map((r) => esc(skillNameShort(r.id))).join(', ')} ไม่ได้ร่ายในช่วง 120 วิ — ลองเลื่อนขึ้น</div>` : ''}<div class="lab-allskill-foot">ตีปกติช่วงเวลาว่าง ${fmtNum(all.normalDps)} DPS · ใช้เวลาร่ายรวม ${((1 - all.idleFraction) * 100).toFixed(0)}% · ${esc(all.note)}</div></div>` : ''}
    <div class="lab-build-line"><span class="lab-k">สกิล</span><b>${esc(res.skill)} · ${res.damagePct}% ของ ${res.usesMatk ? 'MATK' : 'ATK'}</b></div>
    <div class="lab-build-line"><span class="lab-k">รูน</span><b>${esc(res.rune)}${res.runeText ? ' · ' + esc(res.runeText) : ''}</b></div>
    <div class="lab-budget ${over ? 'is-over' : ''}">แต้มสเตตัสที่ใช้ <b>${used}</b> / ${have}${over ? ' (เกิน ' + (used - have) + ')' : ' · เหลือ ' + (have - used)}</div>
    ${plan && (plan.learned.length || plan.hasJobLv) ? `<div class="lab-budget ${plan.over > 0 ? 'is-over' : ''}">แต้มสกิล${plan.hasJobLv ? ` (Job Lv ${lc.jobLv})` : ''} ใช้ <b>${plan.spent}</b>${plan.hasJobLv ? ` / ${plan.available}${plan.over > 0 ? ` (เกิน ${plan.over})` : ` · เหลือ ${plan.remaining}`}` : ''} <span class="muted">${esc(plan.rule)}</span></div>${labSkillIssuesHtml(plan)}` : ''}`;
}

function renderLabBoardTab() {
  const LC = window.LabCalc;
  const lc = state.labCalc || {};
  const stepsNow = Object.assign({ dot: 0, runes: 0, rhythm: 0, pierce: 0 }, lc.board || state.labBoardSteps || {});
  const sim = LC.boardSim(stepsNow, lc.level);
  const curDps = labCalcMetricsFor(LC, lc).dps;
  const curRelics = Array.isArray(lc.relics) ? lc.relics : [];
  const relics = LC.bossRelics();
  const wearCap = relics.wear || 2;
  const items = LC.listBossItems();
  const detailId = state.labItemDetail || '';
  const usesMatk = LC.parseSkill(SKILLS[lc.skillId] || SKILLS.q || {}).usesMatk;
  const branchHtml = sim.rows.map((b) => `<div class="lab-board-item${b.steps > 0 ? ' is-on' : ''}${b.full ? ' is-full' : ''}">
      <div class="lab-board-hd"><b>${esc(b.n)}</b><span class="lab-board-stars" aria-label="${b.steps} / ${sim.max} ขั้น">${'★'.repeat(b.steps)}${'☆'.repeat(sim.max - b.steps)}</span></div>
      <div class="lab-board-line is-step"><span>ขั้นละ</span>${esc(b.small || '—')}</div>
      <div class="lab-board-line is-gain"><span>ครบ ${sim.max} ได้</span>${esc(b.gain || '—')}</div>
      <div class="lab-board-line is-price"><span>ครบ ${sim.max} เสีย</span>${esc(b.price || '—')}</div>
      <div class="lab-board-ctrl">
        <button class="btn small lab-board-btn" type="button" data-lab-action="boardStep" data-branch="${esc(b.key)}" data-delta="-1"${b.steps <= 0 ? ' disabled' : ''} aria-label="ลดขั้น ${esc(b.n)}">−</button>
        <span class="lab-board-cur"><b>${b.steps}</b> / ${sim.max} ขั้น</span>
        <button class="btn small lab-board-btn" type="button" data-lab-action="boardStep" data-branch="${esc(b.key)}" data-delta="1"${b.steps >= sim.max ? ' disabled' : ''} aria-label="เพิ่มขั้น ${esc(b.n)}">+</button>
      </div>
    </div>`).join('');
  const onRows = sim.rows.filter((r) => r.steps > 0);
  const gainLines = [];
  const priceLines = [];
  for (const r of onRows) {
    if (r.stepTotal) gainLines.push(`${esc(r.n)} ${r.steps}/${sim.max} ขั้น: <b>${esc(r.stepTotal)}</b>`);
    if (r.full) {
      gainLines.push(`${esc(r.n)} ครบ ${sim.max} ขั้น: <b>${esc(r.gain)}</b>`);
      priceLines.push(`${esc(r.n)}: <b>${esc(r.price)}</b>`);
    }
  }
  const warnHtml = sim.over > 0
    ? `<div class="lab-board-warn" role="status">ใช้เกินแต้มที่มี ${sim.over} แต้ม — Lv ${esc(lc.level)} ได้ ${sim.points} แต้ม${sim.nextLv ? ` · เลเวลถัดไปที่ได้แต้ม: Lv ${esc(sim.nextLv)}` : ''} · ลดขั้นหรือเลเวลสูงขึ้น</div>`
    : `<div class="muted">เหลือ ${sim.left} แต้ม${sim.nextLv ? ` · แต้มถัดไปที่ Lv ${esc(sim.nextLv)}` : ''}</div>`;
  const sumHtml = onRows.length
    ? `<div class="lab-board-sum-cols">
        <div><div class="lab-board-sum-t">ผลได้รวม</div>${gainLines.map((l) => `<div class="lab-board-sum-line is-gain">${l}</div>`).join('')}</div>
        <div><div class="lab-board-sum-t">ผลเสียรวม</div>${priceLines.length ? priceLines.map((l) => `<div class="lab-board-sum-line is-price">${l}</div>`).join('') : '<div class="muted">ยังไม่มี</div>'}</div>
      </div>`
    : '<div class="muted lab-board-empty">ยังไม่ได้อัปแต้มบอร์ด — กด + ที่กิ่งเพื่อจำลอง</div>';
  const relicHtml = relics.list.map((r) => {
    const on = curRelics.includes(r.key);
    const full = !on && curRelics.length >= wearCap;
    return `<div class="lab-relic-item${on ? ' is-on' : ''}">
      <div class="lab-relic-hd">
        <div class="lab-relic-ic"><img src="assets/boss-relics/${esc(r.key)}.webp" width="30" height="30" alt="" loading="lazy" onerror="this.style.visibility='hidden'"></div>
        <div class="lab-relic-name">${esc(r.n || r.key)} <span class="lab-chip lab-card-el" style="color:${elColor(r.el)}">${esc(elName(r.el))}</span></div>
        <button class="btn small lab-relic-toggle${on ? ' is-active' : ''}" type="button" data-lab-action="relicToggle" data-key="${esc(r.key)}"${full ? ' disabled' : ''}>${on ? 'ถอด' : 'ใส่'}</button>
      </div>
      <div class="lab-board-line is-gain"><span>ได้</span>${esc(r.gain || '—')}</div>
      <div class="lab-board-line is-price"><span>เสีย</span>${esc(r.price || '—')}</div>
    </div>`;
  }).join('');
  const slotOrder = ['weapon', 'hat', 'robe', 'top', 'pants', 'cape', 'acc'];
  const counts = {};
  for (const it of items) counts[it.s] = (counts[it.s] || 0) + 1;
  const present = slotOrder.filter((sl) => counts[sl]);
  const curSlot = present.includes(state.labBossSlot) ? state.labBossSlot : '';
  const filtered = (curSlot ? items.filter((it) => it.s === curSlot) : items.slice())
    .sort((a, b) => (Number(b.lv) || 0) - (Number(a.lv) || 0) || String(a.n).localeCompare(String(b.n)));
  const slotBtns = [['', `ทั้งหมด ${items.length}`], ...present.map((sl) => [sl, `${LC.SLOT_LABELS[sl] || sl} ${counts[sl]}`])]
    .map(([sl, label]) => `<button class="lab-tab ${curSlot === sl ? 'active' : ''}" type="button" data-lab-action="bossSlot" data-slot="${sl}">${esc(label)}</button>`).join('');
  const itemHtml = filtered.map((it) => labItemCard(it, detailId, usesMatk)).join('');
  return `
    <div class="card lab-board">
      <div class="card-hd"><span>บอร์ด (Keystone) · จำลองการอัปแต้ม</span><span class="lab-board-count${sim.over > 0 ? ' is-over' : ''}">Lv ${esc(lc.level)} · ใช้ ${sim.used} / ${sim.points} แต้ม${sim.over > 0 ? ` · เกิน ${sim.over}` : ''} · DPS ประมาณ ${fmtNum(curDps)}</span></div>
      <div class="muted lab-board-note">ได้แต้มบอร์ดที่ Lv ${sim.lv.join(' ')} · กิ่งละไม่เกิน ${sim.max} ขั้น · ล้างบอร์ด ${fmtNum(sim.reset)} เหรียญ · บอร์ด/เรลิกมีผลกับ DPS ประมาณในเครื่องคิดแล้ว (ดูรายละเอียดในแท็บ “คำนวณละเอียด”)</div>
      <div class="lab-board-summary">
        <div class="lab-board-sum-hd"><b>ผลรวมตอนนี้</b><span class="lab-board-count${sim.over > 0 ? ' is-over' : ''}">ใช้ ${sim.used} / ${sim.points} แต้ม</span><button class="btn small" type="button" data-lab-action="boardReset"${sim.used ? '' : ' disabled'}>ล้างบอร์ด</button></div>
        ${warnHtml}
        ${sumHtml}
      </div>
      <div class="lab-board-grid">${branchHtml}</div>
    </div>
    <div class="card lab-relics">
      <div class="card-hd"><span>ของบอส (เรลิก)</span><span class="muted">${relics.list.length} ชิ้น · ใส่ได้ ${relics.wear} ช่อง · ใส่แล้ว ${curRelics.length}/${relics.wear} · พื้นฐานบางอย่างมีผลกับ DPS ประมาณ</span></div>
      <div class="lab-relic-grid">${relicHtml}</div>
    </div>
    <div class="card lab-boss-items">
      <div class="card-hd"><span>ไอเทมของบอส</span><span class="muted">${items.length} ชิ้น · ดรอปจากบอส · คลิกการ์ดดูรายละเอียด</span></div>
      <div class="lab-tabs lab-slot-tabs" role="group" aria-label="กรองช่องไอเทม">${slotBtns}</div>
      <div class="lab-items">${itemHtml || '<div class="muted">ไม่พบไอเทม</div>'}</div>
    </div>`;
}

function renderLabCardsGridHtml() {
  const all = window.LabCalc.listCards();
  const q = String(state.labCardSearch || '').trim().toLowerCase();
  const elFilter = state.labCardEl || '';
  const bossOnly = !!state.labCardBoss;
  const list = all.filter((c) => (!elFilter || c.el === elFilter) && (!bossOnly || c.boss) && (!q || `${c.n} ${c.sk} ${c.d} ${c.id}`.toLowerCase().includes(q)));
  const bossCount = all.filter((c) => c.boss).length;
  const grid = list.map((c) => {
    // Variant cards use the base monster art with a hue shift, same as the map page.
    const art = monsterArtOf(c.id);
    const face = MONSTER_IMAGE_IDS.has(art.id)
      ? `<img class="lab-card-img" src="assets/m/${esc(art.id)}.webp" width="36" height="36" alt="" loading="lazy"${art.hue ? ` style="filter:hue-rotate(${art.hue}deg)"` : ''} onerror="this.style.visibility='hidden'">`
      : `<span class="lab-card-noic">${esc((c.n || '?').slice(0, 1))}</span>`;
    return `<div class="lab-card-item${c.boss ? ' is-boss' : ''}">
      <div class="lab-card-hd">
        <div class="lab-card-face">${face}</div>
        <div class="lab-card-id">
          <div class="lab-card-name">${esc(c.n)}${c.boss ? ' <span class="lab-rune-badge">บอส</span>' : ''}</div>
          <div class="lab-card-chips">
            <span class="lab-chip lab-card-el" style="color:${elColor(c.el)}">${esc(elName(c.el))}</span>
            ${c.lv ? `<span class="lab-chip">Lv ${esc(c.lv)}</span>` : ''}
            ${c.cd ? `<span class="lab-chip">คูลดาวน์ ${esc(c.cd)} วิ</span>` : ''}
          </div>
        </div>
      </div>
      ${(c.sk || c.d) ? `<div class="lab-card-sk"><b>${esc(c.sk || 'ทักษะการ์ด')}</b><span>${esc(c.d || '—')}</span></div>` : ''}
      ${c.rows && c.rows.length ? `<div class="lab-card-rows">${c.rows.map((r) => `<div class="lab-card-row">${esc(r)}</div>`).join('')}</div>` : ''}
    </div>`;
  }).join('');
  return `<div class="lab-card-count muted">แสดง ${list.length} / ${all.length} การ์ด · การ์ดบอส ${bossCount} ใบ · ไอคอนใช้รูปมอนจากเกม</div>${grid ? `<div class="lab-card-grid">${grid}</div>` : '<div class="muted lab-card-empty">ไม่พบการ์ดที่ตรงกับตัวกรอง</div>'}`;
}

function renderLabCardsTab() {
  const all = window.LabCalc.listCards();
  const present = new Set(all.map((c) => c.el));
  const options = '<option value="">ทุกธาตุ</option>' + Object.keys(ELEMENT_META).filter((e) => present.has(e)).map((e) => `<option value="${esc(e)}" ${state.labCardEl === e ? 'selected' : ''}>${esc(elName(e))}</option>`).join('');
  return `<div class="card lab-cards">
    <div class="card-hd"><span>การ์ดในบิลด์ (พาสซีฟ)</span><span class="muted">3 ช่อง · กดช่องเพื่อเลือกการ์ดที่มีผลกับ DPS</span></div>
    <div class="lab-equip-cards">${labCalcCardSlotsHtml()}</div>
  </div>
  <div class="card lab-cards">
    <div class="card-hd"><span>การ์ดวิชามอน</span><span class="muted">${all.length} การ์ด · ข้อมูลจาก wikimer lab (ภาษาไทย)</span></div>
    <div class="lab-cards-tools">
      <label class="muted">ค้นหา <input id="labCardSearch" class="input" type="search" placeholder="ชื่อการ์ด/สกิล/เอฟเฟกต์…" value="${esc(state.labCardSearch || '')}" autocomplete="off"></label>
      <label class="muted">ธาตุ <select id="labCardEl" class="select">${options}</select></label>
      <label class="lab-cards-check"><input id="labCardBoss" type="checkbox" ${state.labCardBoss ? 'checked' : ''}> เฉพาะการ์ดบอส</label>
    </div>
    <div id="labCardWrap">${renderLabCardsGridHtml()}</div>
  </div>`;
}

function renderLabBuildTab() {
  const LC = window.LabCalc;
  const lc = state.labCalc || {};
  const eff = labEffectiveBuild(LC, lc, labRawBuild(lc));
  const stats = LC.calcStats(eff);
  const statInfo = (key, label, hint) => {
    const v = Number(lc[key]) || 0;
    return `<div class="lab-stat-row">
      <span class="lab-stat-k">${label}</span>
      <input class="lab-stat-range" id="lc${key[0].toUpperCase()}${key.slice(1)}R" type="range" min="0" max="99" value="${v}" aria-label="${label}">
      <input class="input lab-stat-num" id="lc${key[0].toUpperCase()}${key.slice(1)}" type="number" min="0" max="99" value="${v}" aria-label="${label}">
      <small class="muted">${hint}</small>
    </div>`;
  };
  const runeTiers = RUNES[lc.runeId] && Array.isArray(RUNES[lc.runeId].t) ? RUNES[lc.runeId].t.length : 1;
  const curTier = Math.min(Number(lc.runeTier) || 0, Math.max(runeTiers - 1, 0));
  return `
    <div class="card lab-calc">
      <div class="card-hd"><span>บิลด์ & DPS (คำนวณสด)</span><span class="muted">สกิล/รูน/ไอเทมจากข้อมูลเกม · สูตรสเตตัสจากเกม</span></div>
      <div class="lab-calc-row">
        <label>อาชีพ <select id="lcJob" class="select">${Object.entries(JOBS).map(([id, name]) => `<option value="${esc(id)}" ${id === lc.jobId ? 'selected' : ''}>${esc(name)}</option>`).join('')}</select></label>
        <label>สกิล <select id="lcSkill" class="select">${labSkillIds(lc.jobId).map((id) => `<option value="${esc(id)}" ${id === lc.skillId ? 'selected' : ''}>${esc(SKILLS[id].n || id)}</option>`).join('')}</select></label>
        <label>รูน <select id="lcRune" class="select"><option value="" ${!lc.runeId ? 'selected' : ''}>ไม่ใส่</option>${Object.entries(RUNES).map(([id, v]) => `<option value="${esc(id)}" ${id === lc.runeId ? 'selected' : ''}>${esc(v.n || id)}</option>`).join('')}</select></label>
        <label>ระดับรูน <select id="lcRuneTier" class="select">${Array.from({ length: runeTiers }, (_, i) => `<option value="${i}" ${i === curTier ? 'selected' : ''}>${i + 1}</option>`).join('')}</select></label>
      </div>
      <div class="lab-calc-row">
        <label>เลเวล <input id="lcLevel" class="input lab-stat-num" type="number" min="1" max="99" value="${esc(lc.level)}"></label>
        <label>ATK อาวุธ <input id="lcWAtk" class="input lab-stat-num" type="number" min="0" max="9999" value="${esc(lc.weaponAtk)}"></label>
        <label>MATK อาวุธ <input id="lcWMatk" class="input lab-stat-num" type="number" min="0" max="9999" value="${esc(lc.weaponMatk)}"></label>
        <label>Crit DMG % <input id="lcCritDmg" class="input lab-stat-num" type="number" min="0" max="200" value="${esc(lc.critDmgPct)}"></label>
        <label>ลดเวลาร่าย % <input id="lcCastRed" class="input lab-stat-num" type="number" min="0" max="60" value="${esc(lc.castRedPct)}"></label>
        <button class="btn" type="button" data-lab-action="fillFromBuild">ดึงจากบิลด์จอนี้</button>
      </div>
      <div class="lab-stat-list">
        ${statInfo('str', 'STR', `ATK +${fmtNum(1.6 * stats.effStr)}`)}
        ${statInfo('agi', 'AGI', '')}
        ${statInfo('vit', 'VIT', `HP ×${(1 + stats.effVit / 100).toFixed(2)} · ลดดาเมจ ${stats.dmgReduction.toFixed(1)}%`)}
        ${statInfo('int', 'INT', `MATK +${fmtNum(1.6 * stats.effInt)}`)}
        ${statInfo('dex', 'DEX', `ลดเวลาร่าย ${(stats.castReduction * 100).toFixed(1)}%`)}
        ${statInfo('luk', 'LUK', `Crit +${(0.3 * stats.effLuk).toFixed(1)}% · Crit DMG +${(0.4 * stats.effLuk).toFixed(1)}%`)}
      </div>
      <div class="lab-calc-cards">
        <span class="lab-k">การ์ดพาสซีฟ</span>
        <div class="lab-equip-cards">${labCalcCardSlotsHtml()}</div>
      </div>
      <div id="labCalcResult" class="lab-calc-result">${renderLabCalcOutput(LC, lc)}</div>
      <div class="lab-calc-note muted">ATK/MATK, Crit, HP, ลดดาเมจ และเวลาร่าย ใช้สูตรจากเกม · DPS เป็นค่าประมาณ (ร่ายฐาน 1 วิ ไม่รวมคูลดาวน์ หลายฮิต DoT บัฟ) — เทียบกับ DPS จริงจากเทเลเมทรีด้านบนเพื่อดูสัดส่วน</div>
    </div>`;
}

const LAB_GEAR_SLOTS = ['weapon', 'shield', 'hat', 'glasses', 'top', 'robe', 'pants', 'cape', 'acc'];

function labSkillLabel(id) { return (SKILLS[id] && SKILLS[id].n) || id || '—'; }

function labRuneLabel(id, tier) {
  if (!id || !RUNES[id]) return 'ไม่ใส่';
  const max = Array.isArray(RUNES[id].t) ? RUNES[id].t.length : 1;
  const t = Math.max(0, Math.min(max - 1, Number(tier) || 0));
  return `${RUNES[id].n || id} T${t + 1}`;
}

function labCardMap() {
  const m = {};
  for (const c of window.LabCalc.listCards()) m[c.id] = c;
  return m;
}

function labCardFace(id, size = 26) {
  const art = monsterArtOf(id);
  if (!MONSTER_IMAGE_IDS.has(art.id)) return '';
  return `<img class="lab-sim-card-img" src="assets/m/${esc(art.id)}.webp" width="${size}" height="${size}" alt="" loading="lazy"${art.hue ? ` style="filter:hue-rotate(${art.hue}deg)"` : ''} onerror="this.style.visibility='hidden'">`;
}

// Build the simulated build from the in-game pack + simulator overrides, then compute stats/DPS.
// All worn items (game gear + simulator picks) are applied on top of the in-game base stats.
// Text of what an item adds/subtracts compared with the item in the same slot now.
function labItemDiffHtml(cur, cand) {
  const parts = [];
  const fmt = (d, pct) => `${d >= 0 ? '+' : '−'}${Math.abs(Math.round((pct ? d * 100 : d) * 10) / 10)}${pct ? '%' : ''}`;
  const ca = (cur && cur.st) || {};
  const cb = (cand && cand.st) || {};
  if (cand && cand.s === 'weapon' && cand.atk != null) {
    const d = (Number(cand.atk) || 0) - (cur && cur.s === 'weapon' && cur.atk != null ? Number(cur.atk) : 0);
    if (Math.abs(d) > 1e-9) parts.push(`<span class="lab-sim-diff ${d >= 0 ? 'is-up' : 'is-down'}">ATK ${fmt(d, false)}</span>`);
  }
  const keys = new Set([...Object.keys(ca), ...Object.keys(cb)]);
  for (const k of keys) {
    if (k === 'def' || k === 'mdef' || k === 'hp' || k === 'sp') {
      const d = (Number(cb[k]) || 0) - (Number(ca[k]) || 0);
      if (Math.abs(d) > 1e-9) parts.push(`<span class="lab-sim-diff ${d >= 0 ? 'is-up' : 'is-down'}">${esc(LAB_STAT_LABELS[k] || k.toUpperCase())} ${fmt(d, false)}</span>`);
      continue;
    }
    const pct = LAB_PCT_STATS.has(k);
    const d = (Number(cb[k]) || 0) - (Number(ca[k]) || 0);
    if (Math.abs(d) > 1e-9) parts.push(`<span class="lab-sim-diff ${d >= 0 ? 'is-up' : 'is-down'}">${esc(LAB_STAT_LABELS[k] || k.toUpperCase())} ${fmt(d, pct)}</span>`);
  }
  if (cand && cand.ab) parts.push(`<span class="lab-sim-ab">${esc(cand.ab)}</span>`);
  return parts.join(' ') || '<span class="muted">ค่าเท่าเดิม</span>';
}

function labSimCardEffectText(c) {
  const parts = [];
  for (const el in c.amp || {}) parts.push(`ดาเมจ${elName(el)} +${c.amp[el]}%`);
  if (c.critDmg) parts.push(`คริติคอลแรง +${c.critDmg}%`);
  if (c.bossDmg) parts.push(`ดาเมจบอส +${c.bossDmg}%`);
  return parts.join(' · ');
}

// DPS % badge: option dps vs the current simulated build dps.
function labSimPctHtml(baseDps, dps) {
  if (!(baseDps > 0)) return '';
  const p = (dps / baseDps - 1) * 100;
  const cls = p > 0.05 ? 'is-up' : (p < -0.05 ? 'is-down' : '');
  return `<b class="lab-sim-pct ${cls}">${p >= 0 ? '+' : ''}${p.toFixed(1)}%</b>`;
}

function applyLabSimFilter() {
  const q = String(state.labSimQuery || '').trim().toLowerCase();
  const f = String(state.labSimFilter || '');
  let shown = 0;
  document.querySelectorAll('#labSimPicklist .lab-sim-opt').forEach((row) => {
    const okQ = !q || (row.dataset.search || '').includes(q);
    const okF = !f || row.dataset.always === '1' || (row.dataset.tags || '').split(' ').includes(f);
    const show = okQ && okF;
    row.style.display = show ? '' : 'none';
    if (show) shown += 1;
  });
  const empty = $('labSimEmpty');
  if (empty) empty.style.display = shown ? 'none' : '';
}

function renderLabItemDetail(itemId) {
  const LC = window.LabCalc;
  const item = LC && LC.findItemById ? LC.findItemById(itemId) : null;
  if (!item) return '';
  const lc = state.labCalc || {};
  const usesMatk = LC.parseSkill(SKILLS[lc.skillId] || SKILLS.q || {}).usesMatk;
  const statRows = Object.entries(item.st || {}).map(([k, v]) => `<div class="lab-detail-stat"><span>${esc(LAB_STAT_LABELS[k] || k)}</span><b>${LAB_PCT_STATS.has(k) ? `+${Math.round(Number(v) * 100)}%` : `+${esc(v)}`}</b></div>`).join('');
  const atkRow = item.atk != null ? `<div class="lab-detail-stat"><span>${usesMatk ? 'MATK' : 'ATK'} อาวุธ</span><b>+${esc(item.atk)}</b></div>` : '';
  const typeRow = item.wt ? `<div class="lab-detail-stat"><span>ประเภทอาวุธ</span><b>${esc(LC.WT_LABELS[item.wt] || item.wt)}</b></div>` : '';
  const elRow = item.el ? `<div class="lab-detail-stat"><span>ธาตุ</span><b>${esc(elName(item.el))}</b></div>` : '';
  const set = LC.setOfItem(item.id);
  const bossSet = set ? null : LC.bossSetOfItem(item.id);
  let setHtml = '<div class="muted">ไอเทมนี้ไม่ได้อยู่ในเซ็ตหรือเซ็ตบอส</div>';
  if (bossSet) {
    const piece = (it) => (it ? `<span class="lab-chip${it.id === item.id ? ' is-current' : ''}">${esc(it.n)}</span>` : '');
    setHtml = `
      <div class="lab-detail-set-hd"><b>เซ็ตบอส: ${esc(bossSet.n)}</b> <span class="muted">${bossSet.w.length} อาวุธ</span></div>
      <div class="lab-detail-pieces">${piece(bossSet.hatItem)}${piece(bossSet.accItem)}</div>
      <div class="lab-detail-special"><span>ข้อความพิเศษของบอส</span><p>${esc(bossSet.text)}</p></div>`;
  } else if (set) {
    const pieces = LC.setPieces(set);
    setHtml = `
      <div class="lab-detail-set-hd"><b>${esc(set.n)}</b> <span class="muted">Lv${esc(set.lv)} · ${pieces.length} ชิ้น</span></div>
      <div class="lab-detail-pieces">${pieces.map((pc) => `<span class="lab-chip${pc.id === item.id ? ' is-current' : ''}">${esc(pc.n)}</span>`).join('')}</div>
      <div class="lab-detail-set-line"><span>เซ็ต 2 ชิ้น</span><b>${esc(set.b2 || '—')}</b></div>
      <div class="lab-detail-set-line"><span>เซ็ต 3 ชิ้น</span><b>${esc(set.b3 || '—')}</b></div>
      <div class="lab-detail-special"><span>ข้อความพิเศษของเซ็ต</span><p>${esc((set.pas || '').trim() || '—')}</p></div>`;
  }
  const abHtml = item.ab ? `<div class="lab-detail-special"><span>ข้อความพิเศษ</span><p>${esc(item.ab)}</p></div>` : '';
  return `<div class="card lab-item-detail">
    <div class="card-hd"><span>รายละเอียดไอเทม</span><button class="btn lab-detail-close" type="button" data-lab-action="closeItem">ปิด</button></div>
    <div class="lab-detail-head">
      <div class="lab-item-ic">${wikiItemIcon(item.id, 44) || '<span class="lab-item-noic">?</span>'}</div>
      <div>
        <div class="lab-detail-name">${esc(item.n)}</div>
        <div class="muted">${esc(LAB_RARITY[item.r] || item.r || '')} · ${esc(LC.SLOT_LABELS[item.s] || item.s)} · Lv${esc(item.lv)}</div>
      </div>
    </div>
    <div class="lab-detail-grid">${statRows}${atkRow}${typeRow}${elRow}</div>
    ${abHtml}
    <div class="lab-detail-set">${setHtml}</div>
  </div>`;
}

function renderLabJobTab() {
  const LC = window.LabCalc;
  const lc = state.labCalc || {};
  const ing = state.labIngame;
  const pack = ing && ing.pack ? ing.pack : null;
  const bf = (pack && pack.buildFull) || {};
  const heroJob = (state.summary && state.summary.hero && state.summary.hero.job) || '';
  const jobId = (state.labJob && JOBS[state.labJob] && state.labJob) || (heroJob && JOBS[heroJob] && heroJob) || lc.jobId || 'traveler';
  const jobSkillIds = LAB_JOB_SKILLS[jobId] || [];
  const treeJob = LAB_JOBS[jobId] || null;
  const pathIds = jobPath(jobId);
  const pathHtml = pathIds.length > 1 ? `<div class="lab-job-path" aria-label="สายอาชีพ">${pathIds.map((jid, i) => `${i ? '<span>→</span>' : ''}<button class="lab-chip lab-chip-btn${jid === jobId ? ' is-current' : ''}" type="button" data-lab-action="labJobPick" data-job="${esc(jid)}">${esc(JOBS[jid] || (LAB_JOBS[jid] && LAB_JOBS[jid].n) || jid)}</button>`).join('')}</div>` : '';
  const activeIds = jobSkillIds.filter((id) => SKILLS[id].active);
  const passiveIds = jobSkillIds.filter((id) => !SKILLS[id].active);
  const raw = Object.assign(labRawBuild(lc), { jobId });
  const eff = labEffectiveBuild(LC, Object.assign({}, lc, { jobId }), raw);
  const bare = Object.assign({}, eff, { runeId: '', runeTier: 0 });
  const isDamage = (id) => labIsDamageSkill(id);
  const jobDps = labJobDpsFor(LC, bare, jobId);
  const dpsFor = jobDps.map;
  const baseSkill = lc.skillId && SKILLS[lc.skillId] ? lc.skillId : ((LAB_JOB_DAMAGE_SKILLS[jobId] || [])[0] || activeIds[0] || 'q');
  const baseDps = dpsFor.has(baseSkill) ? dpsFor.get(baseSkill) : LC.calcDps(Object.assign({}, bare, { skillId: baseSkill }), jobDps.stats).dps;
  const sameJob = lc.jobId === jobId;
  const savedLevels = sameJob && lc.skillLevels && typeof lc.skillLevels === 'object' ? lc.skillLevels : null;
  const lvOf = (id) => {
    if (savedLevels && Object.keys(savedLevels).length) {
      const n = Number(savedLevels[id]);
      return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
    }
    if (!pack || bf.job !== jobId) return 0;
    const v = (bf.skills || {})[id];
    return typeof v === 'number' ? v : ((v && v.lv) || 0);
  };
  const opts = Object.entries(JOBS).map(([id, name]) => `<option value="${esc(id)}"${id === jobId ? ' selected' : ''}>${esc(name)}</option>`).join('');
  const advFor = new Map();
  const adviceOf = (id) => {
    if (!advFor.has(id)) advFor.set(id, LC.runeAdviceForSkill(Object.assign({}, bare, { skillId: id }), id, null));
    return advFor.get(id);
  };
  const gainPctOf = (id) => {
    const dps = dpsFor.get(id) || 0;
    return baseDps > 0 ? (dps / baseDps - 1) * 100 : 0;
  };
  const runeHtml = (id) => {
    if (!isDamage(id)) return '';
    const advice = adviceOf(id);
    const best = advice && advice.best;
    if (!best) return '';
    const cls = best.gainPct >= 0.05 ? 'is-up' : (best.gainPct <= -0.05 ? 'is-down' : '');
    return `<div class="lab-job-rune"><span class="lab-k">รูนที่แนะนำ</span>${runeIcon(best.runeId, best.tier + 1, 18)}<b>${esc(best.name)} T${best.tier + 1}</b><b class="lab-job-pct ${cls}">${best.gainPct >= 0 ? '+' : ''}${best.gainPct.toFixed(1)}%</b><span class="muted">${esc(best.text || '')}</span></div>`;
  };
  const skillRow = (id, withDps) => {
    const meta = SKILLS[id];
    const dmg = withDps && isDamage(id);
    const dps = dmg ? (dpsFor.get(id) || 0) : 0;
    const pct = dmg ? gainPctOf(id) : 0;
    const cls = pct > 0.05 ? 'is-up' : (pct < -0.05 ? 'is-down' : '');
    const row = treeJob && treeJob.sk ? treeJob.sk[id] : null;
    const lvNow = lvOf(id);
    const max = Math.max(1, Number(meta.max) || 10);
    const req = row && Array.isArray(row.req) ? row.req : [];
    const reqHtml = req.length
      ? `<span class="lab-job-req">ต้องมี: ${req.map(([rid, need]) => `<b>${esc((SKILLS[rid] && SKILLS[rid].n) || rid)} Lv ${need}</b>${sameJob && savedLevels ? (lvOf(rid) >= need ? ' ✓' : ` (มี Lv ${lvOf(rid)})`) : ''}`).join(' · ')}</span>`
      : (row && row.reqUnknown ? '<span class="lab-job-req is-warn">วิกิยังไม่มีข้อมูลเงื่อนไขสกิลก่อนหน้า</span>' : '');
    const stepHtml = sameJob ? `<span class="lab-job-step"><button type="button" class="lab-step-btn" data-lab-action="labJobLv" data-job="${esc(jobId)}" data-skill="${esc(id)}" data-cur="${lvNow}" data-delta="-1"${lvNow <= 0 ? ' disabled' : ''} aria-label="ลดเลเวล ${esc(meta.n || id)}">−</button><button type="button" class="lab-step-btn" data-lab-action="labJobLv" data-job="${esc(jobId)}" data-skill="${esc(id)}" data-cur="${lvNow}" data-delta="1"${lvNow >= max ? ' disabled' : ''} aria-label="เพิ่มเลเวล ${esc(meta.n || id)}">+</button></span>` : '';
    return `<div class="lab-job-skill">
      <div class="lab-job-skill-hd">
        <span class="lab-job-skill-ic">${skillIcon({ id }, 32)}</span>
        <span class="lab-job-skill-tx"><b>${esc(meta.n || id)}</b><span class="lab-job-lvline">${lvBadge(id)}${stepHtml}</span><span class="lab-job-skill-d">${esc(meta.d || '')}</span>${reqHtml}</span>
        ${withDps ? `<span class="lab-job-skill-r">${dmg ? `<b>${fmtNum(dps)}</b><small class="lab-job-pct ${cls}">${dps > 0 ? `${pct >= 0 ? '+' : ''}${pct.toFixed(1)}%` : '—'}</small>` : '<small class="muted">ไม่ใช่สกิลตี</small>'}${dmg ? '<small class="muted">DPS</small>' : ''}</span>` : ''}
      </div>
      ${runeHtml(id)}
    </div>`;
  };
  const sortMode = state.labJobSort === 'lv' ? 'lv' : 'dps';
  const hasLv = !!((savedLevels && Object.keys(savedLevels).length) || (pack && bf.job === jobId && bf.skills && typeof bf.skills === 'object' && Object.keys(bf.skills).length > 0));
  const upgraded = activeIds.concat(passiveIds).filter((id) => lvOf(id) > 0).length;
  const spent = jobSkillIds.reduce((sum, id) => sum + lvOf(id), 0);
  const lvBadge = (id) => {
    const max = (SKILLS[id] && SKILLS[id].max) || '?';
    if (!hasLv) return `<span class="lab-job-lv is-none">Lv ?/${esc(max)}</span>`;
    const lv = lvOf(id);
    return `<span class="lab-job-lv${lv > 0 ? '' : ' is-none'}">Lv ${lv}/${esc(max)}</span>${lv > 0 ? ' <span class="lab-chip is-current">อัพแล้ว</span>' : ''}`;
  };
  const lvSummaryHtml = hasLv
    ? `<div class="lab-job-sum">อัพแล้ว <b>${upgraded}/${jobSkillIds.length}</b> สกิล · ใช้ไป <b>${spent}</b> แต้ม <span class="muted">(จากบิลด์เกม)</span></div>`
    : '<div class="lab-job-miss">ไม่พบข้อมูลเลเวลสกิลจากบิลด์เกม — กด “ดึงบิลด์จากเกม” ก่อนเพื่อดูเลเวลที่อัพ</div>';
  const activeRows = activeIds.slice().sort((a, b) => {
    if (sortMode === 'lv') {
      const dl = lvOf(b) - lvOf(a);
      if (dl) return dl;
    }
    return (dpsFor.has(b) ? dpsFor.get(b) : -1) - (dpsFor.has(a) ? dpsFor.get(a) : -1);
  });
  const activeHtml = activeRows.map((id) => skillRow(id, true)).join('') || '<div class="muted">ไม่พบสกิลตีของอาชีพนี้</div>';
  const passiveRows = sortMode === 'lv' ? passiveIds.slice().sort((a, b) => lvOf(b) - lvOf(a)) : passiveIds;
  const passiveHtml = passiveRows.map((id) => skillRow(id, false)).join('') || '<div class="muted">ไม่พบสกิลพาสซีฟของอาชีพนี้</div>';
  const sortBtns = `<span class="lab-job-sort"><button class="lab-tab${sortMode === 'dps' ? ' active' : ''}" type="button" data-lab-action="labJobSort" data-sort="dps">DPS มาก→น้อย</button><button class="lab-tab${sortMode === 'lv' ? ' active' : ''}" type="button" data-lab-action="labJobSort" data-sort="lv">อัพแล้วก่อน</button></span>`;
  const sortHint = hasLv ? `อัพแล้ว ${upgraded}/${jobSkillIds.length} สกิล · ${spent} แต้ม` : 'ต้องดึงบิลด์จากเกมก่อนเพื่อดูเลเวลที่อัพ';
  const upIds = hasLv ? activeIds.filter((id) => isDamage(id) && lvOf(id) > 0).sort((a, b) => (dpsFor.has(b) ? dpsFor.get(b) : -1) - (dpsFor.has(a) ? dpsFor.get(a) : -1)) : [];
  const upHtml = upIds.map((id) => {
    const meta = SKILLS[id];
    const dps = dpsFor.get(id) || 0;
    const pct = gainPctOf(id);
    const cls = pct > 0.05 ? 'is-up' : (pct < -0.05 ? 'is-down' : '');
    return `<div class="lab-job-skill lab-job-up">
      <div class="lab-job-skill-hd">
        <span class="lab-job-skill-ic">${skillIcon({ id }, 28)}</span>
        <span class="lab-job-skill-tx"><b>${esc(meta.n || id)}</b><span class="lab-job-lvline">${lvBadge(id)}</span></span>
        <span class="lab-job-skill-r"><b>${fmtNum(dps)}</b><small class="lab-job-pct ${cls}">${dps > 0 ? `${pct >= 0 ? '+' : ''}${pct.toFixed(1)}%` : '—'}</small><small class="muted">DPS</small></span>
      </div>
      ${runeHtml(id)}
    </div>`;
  }).join('') || (hasLv ? '<div class="muted">ยังไม่มีสกิลตีที่อัพในอาชีพนี้</div>' : '<div class="muted">ต้องดึงบิลด์จากเกมก่อน</div>');
  const plan = LC.checkSkillBuild ? LC.checkSkillBuild(jobId, savedLevels || (sameJob ? lc.skillLevels : {}) || {}, sameJob ? (lc.jobLv || 0) : 0, sameJob ? lc.skillOrder : null) : null;
  const autoIds = labAutoOrderIds(lc, jobId);
  const orderAll = sameJob && autoIds.length ? labCalcMetricsFor(LC, lc).all : null;
  const castsById = {};
  if (orderAll) for (const r of orderAll.skills || []) castsById[r.id] = r.casts;
  const orderReqWarn = {};
  for (const it of (plan && plan.issues) || []) {
    if (it.type === 'order-req') (orderReqWarn[it.skillId] = orderReqWarn[it.skillId] || []).push(it.reqId);
  }
  const orderBtn = (id, dir, label, glyph, off) => `<button type="button" class="lab-order-btn" data-lab-action="labOrderMove" data-skill="${esc(id)}" data-dir="${dir}"${off ? ' disabled' : ''} aria-label="${esc(label)}" title="${esc(label)}">${glyph}</button>`;
  const orderRows = autoIds.map((id, i) => {
    const meta = SKILLS[id] || {};
    const name = meta.n || id;
    const reqs = orderReqWarn[id] || [];
    const warns = [];
    if (reqs.length) warns.push(`<span class="lab-order-warn">⚠ อยู่ก่อน ${reqs.map((rid) => esc((SKILLS[rid] && SKILLS[rid].n) || rid)).join(', ')} ที่เป็นเงื่อนไขก่อนหน้า</span>`);
    if (multiOrder && castsById[id] === 0) warns.push('<span class="lab-order-warn">⚠ ไม่ได้ร่ายในช่วง 120 วิ — ลองเลื่อนขึ้น</span>');
    return `<li class="lab-order-row${warns.length ? ' is-warn' : ''}" data-order-id="${esc(id)}" tabindex="-1">
      <span class="lab-order-grip" draggable="true" aria-hidden="true" title="ลากเพื่อสลับลำดับ">⠿</span>
      <span class="lab-order-rank" aria-hidden="true">${i + 1}</span>
      ${skillIcon({ id }, 22)}
      <span class="lab-order-name"><b>${esc(name)}</b><small>Lv ${lvOf(id)}</small>${warns.join('')}</span>
      <span class="lab-order-move">${orderBtn(id, -1, `เลื่อน ${name} ขึ้น (ก่อนหน้า)`, '▲', i === 0)}${orderBtn(id, 1, `เลื่อน ${name} ลง (ถัดไป)`, '▼', i === autoIds.length - 1)}</span>
    </li>`;
  }).join('');
  const multiOrder = !!(orderAll && orderAll.count > 1);
  const autoOrderHtml = autoIds.length
    ? `${multiOrder ? `<div class="lab-order-total" role="status"><span>DPS รวมตามลำดับนี้</span><b>${fmtNum(orderAll.totalDps)}</b><small>สกิล ${fmtNum(orderAll.skillDps)} + ตีปกติ ${fmtNum(orderAll.normalDps)} · ใช้เวลาร่ายรวม ${((1 - orderAll.idleFraction) * 100).toFixed(0)}% · ค่าประมาณ</small></div>` : ''}<ol class="lab-order-list" aria-label="ลำดับสกิลออโต้">${orderRows}</ol><div class="muted lab-job-hint">ลากที่จุดจับ ⠿ หรือกด ▲ ▼ เพื่อสลับลำดับ · สกิลที่พร้อมก่อนได้ร่ายก่อน ถ้าพร้อมพร้อมกันตัวที่อยู่ก่อนได้ร่ายก่อน · DPS รวมและคำเตือนเงื่อนไขจะเปลี่ยนตามลำดับ · บันทึกในเครื่องคิดนี้</div>`
    : (hasLv ? '<div class="muted">ไม่พบลำดับออโต้ของสกิลตีจากบิลด์เกม — ใช้ลำดับรายการสกิลแทน</div>' : '');
  const planSummary = plan && (plan.learned.length || plan.hasJobLv)
    ? `<div class="lab-job-sum">แต้มสกิล${plan.hasJobLv ? ` (Job Lv ${esc(lc.jobLv)})` : ''}: ใช้ <b>${plan.spent}</b>${plan.hasJobLv ? ` / ${plan.available}${plan.over > 0 ? ` · <span class="is-bad">เกิน ${plan.over}</span>` : ` · เหลือ ${plan.remaining}`}` : ''} <span class="muted">· ${esc(plan.rule)}</span></div>${labSkillIssuesHtml(plan)}`
    : '';
  const planCardHtml = hasLv ? `<div class="card lab-job">
      <div class="card-hd"><span>ลำดับออโต้ &amp; เงื่อนไขสกิล</span><span class="muted">${autoIds.length ? `${autoIds.length} สกิลตีในออโต้` : 'จากบิลด์เกม'}</span></div>
      ${autoOrderHtml}
      ${planSummary || '<div class="muted">ยังไม่พบเลเวลสกิลจากบิลด์เกม</div>'}
    </div>` : '';
  return `
    <div class="card lab-job">
      <div class="card-hd"><span>อาชีพ · สกิลและรูนที่แนะนำ</span><span class="muted">${esc(jobSkillIds.length)} สกิล</span></div>
      ${pathHtml}
      <div class="lab-calc-row">
        <label>เลือกอาชีพ <select id="labJobSel" class="select">${opts}</select></label>
        <div class="lab-job-id"><img class="lab-job-img" src="assets/jobs/${esc(jobId)}.webp" width="46" height="46" alt="" loading="lazy" onerror="this.style.visibility='hidden'"><span class="muted">ใช้สเตตัส/อาวุธจากบิลด์ในเครื่องคิด (${esc(JOBS[lc.jobId] || lc.jobId || '—')}) · % เทียบกับสกิลที่ใช้คำนวณ (${esc(labSkillLabel(baseSkill))}) · ค่าแบบไม่ใส่รูน</span></div>
      </div>
      ${lvSummaryHtml}
    </div>
    ${planCardHtml}
    <div class="card lab-job">
      <div class="card-hd"><span>อัพอะไรได้แรงขึ้น</span><span class="muted">${esc(upIds.length)} สกิลที่อัพแล้ว · เรียงตาม DPS gain +%</span></div>
      <div class="lab-job-up-list">${upHtml}</div>
    </div>
    <div class="card lab-job">
      <div class="card-hd"><span>สกิลตี</span>${sortBtns}</div>
      <div class="muted lab-job-hint">${esc(sortHint)} · ${sortMode === 'dps' ? 'เรียงจาก DPS มาก → น้อย · อัพอะไรได้แรงขึ้น +%' : 'เรียงจากเลเวลที่อัพแล้วมาก → น้อย'}</div>
      <div class="lab-job-list">${activeHtml}</div>
    </div>
    <div class="card lab-job">
      <div class="card-hd"><span>พาสซีฟ</span><span class="muted">บัฟติดตัวถาวรของอาชีพ${sortMode === 'lv' ? ' · เรียงตามเลเวลที่อัพ' : ''}</span></div>
      <div class="lab-job-list">${passiveHtml}</div>
    </div>`;
}

function renderLabGearTab() {
  const LC = window.LabCalc;
  const lc = state.labCalc || {};
  const raw = labRawBuild(lc);
  const build = labEffectiveBuild(LC, lc, raw);
  const jobWt = LC.JOB_WT[build.jobId] || null;
  const wtFilter = state.labWtFilter === '__all__' ? '' : (state.labWtFilter || jobWt || '');
  const weapons = LC.recommendWeapons(raw, 5, wtFilter);
  const slots = ['top', 'pants', 'robe', 'cape', 'hat', 'glasses', 'shield', 'acc'];
  const armor = {};
  for (const sl of slots) armor[sl] = LC.recommendArmor(build, sl, 2);
  const usesMatk = LC.parseSkill(SKILLS[build.skillId]).usesMatk;
  const detailId = state.labItemDetail || '';
  const itemCard = (it, extra = '') => labItemCard(it, detailId, usesMatk, extra);
  const wtOptions = `<option value="" ${!state.labWtFilter ? 'selected' : ''}>ตามอาชีพ</option><option value="__all__" ${state.labWtFilter === '__all__' ? 'selected' : ''}>ทุกประเภท</option>` + LC.listWeaponTypes().map((w) => `<option value="${esc(w)}" ${w === state.labWtFilter ? 'selected' : ''}>${esc(LC.WT_LABELS[w] || w)}</option>`).join('');
  const weaponHtml = weapons.map((w) => itemCard(w.item, `<span class="lab-gain ${w.gainPct >= 0 ? 'up' : 'down'}">${fmtNum(w.dps)} DPS · ${w.gainPct >= 0 ? '+' : ''}${w.gainPct.toFixed(1)}%</span>`)).join('') || '<div class="muted">ไม่พบอาวุธที่เลเวลถึง</div>';
  const armorHtml = slots.map((sl) => {
    const list = armor[sl];
    if (!list.length) return '';
    return `<div class="lab-armor-slot"><div class="lab-armor-hd">${esc(LC.SLOT_LABELS[sl] || sl)}</div>${list.map((a) => itemCard(a.item)).join('')}</div>`;
  }).join('');
  const bossSets = LC.listBossSets();
  const bossHtml = bossSets.map((b) => {
    const chip = (it) => (it ? `<span class="lab-chip lab-chip--click" data-item-id="${esc(it.id)}">${wikiItemIcon(it.id, 16)} ${esc(it.n)}</span>` : '');
    return `<div class="lab-boss-item">
      <div class="lab-boss-hd"><b>${esc(b.n)}</b> <span class="muted">${b.w.length} อาวุธ</span></div>
      <div class="lab-boss-text">${esc(b.text)}</div>
      <div class="lab-boss-pieces">${chip(b.hatItem)}${chip(b.accItem)}</div>
    </div>`;
  }).join('');
  return `
    <div class="card lab-gear">
      <div class="card-hd"><span>แนะนำอาวุธ</span><span class="muted">เรียงตาม DPS · เลเวล ≤ ${esc(build.level)} · คลิกการ์ดดูรายละเอียด</span></div>
      <div class="lab-calc-row"><label>ประเภทอาวุธ <select id="lcWt" class="select">${wtOptions}</select></label><button class="btn" type="button" data-lab-action="fillFromBuild">ดึงจากบิลด์จอนี้</button></div>
      <div class="lab-items">${weaponHtml}</div>
    </div>
    <div class="card lab-gear">
      <div class="card-hd"><span>แนะนำเกราะ/เครื่องประดับ</span><span class="muted">คะแนนรวม defensive + offensive · คลิกการ์ดดูรายละเอียด</span></div>
      <div class="lab-armor-grid">${armorHtml}</div>
    </div>
    <div class="card lab-boss">
      <div class="card-hd"><span>เซ็ตบอส</span><span class="muted">6 บอส · คลิกชิ้นส่วนดูรายละเอียด</span></div>
      <div class="lab-boss-grid">${bossHtml}</div>
    </div>`;
}

// Equipment tab for the calculator: pick gear for all 9 slots without needing the game.
function renderLabEquipTab() {
  const LC = window.LabCalc;
  const lc = state.labCalc || {};
  const weaponItem = lc.weaponName ? LC.findItemByName(lc.weaponName) : null;
  const gear = lc.gear || {};
  const open = state.labSimOpen || {};
  const rows = LAB_GEAR_SLOTS.map((sl) => {
    const id = sl === 'weapon' ? (weaponItem ? weaponItem.id : '') : (gear[sl] || '');
    const it = id ? LC.findItemById(id) : null;
    const isOpen = open.kind === 'calcgear' && open.key === sl;
    return `<button class="lab-sim-gear lab-sim-click${it ? '' : ' is-empty'}${isOpen ? ' is-open' : ''}" type="button" data-lab-action="calcOpen" data-kind="calcgear" data-key="${esc(sl)}">
      ${it ? wikiItemIcon(it.id, 26) : '<span class="lab-sim-noic">+</span>'}
      <span class="lab-sim-gear-tx"><span class="lab-k">${esc(LC.SLOT_LABELS[sl] || sl)}</span>${esc(it ? it.n : 'ว่าง — กดเพื่อเลือก')}</span>
    </button>`;
  }).join('');
  const equipped = LAB_GEAR_SLOTS.filter((sl) => (sl === 'weapon' ? weaponItem : (gear[sl] || ''))).length;
  const cur = labCalcMetricsFor(LC, lc);
  const ing = state.labIngame;
  const fromGame = ing
    ? `<div class="lab-sim-toolbar"><span class="muted">บิลด์จากเกม · ดึงเมื่อ ${esc(new Date(ing.at).toLocaleTimeString('th-TH'))} · แก้ช่องด้านล่างได้เลย ไม่กระทบตัวเกม</span><button class="btn small accent-btn" type="button" data-lab-action="grabBuild">ดึงใหม่</button></div>`
    : '';
  return `<div class="card">
    <div class="card-hd"><span>ของสวมใส่</span><span class="muted">${equipped}/${LAB_GEAR_SLOTS.length} ช่อง · DPS ประมาณ ${fmtNum(cur.dps)}</span></div>
    ${fromGame}
    <div class="muted lab-board-note">คลิกช่องเพื่อเลือกของ · รายการเรียงตาม DPS ที่จะได้กับบิลด์นี้ · มีช่องค้นหาและตัวกรองประเภท/เซ็ต/ธาตุ</div>
    <div class="lab-sim-gears lab-equip-grid">${rows}</div>
  </div>
  <div class="card">
    <div class="card-hd"><span>การ์ดพาสซีฟ</span><span class="muted">3 ช่อง · มีผลกับ DPS</span></div>
    <div class="lab-equip-cards">${labCalcCardSlotsHtml()}</div>
  </div>`;
}

// Picker dialog for the calculator gear and card slots (same markup/filters as the game build picker).
function renderLabCalcPicker(LC) {
  const open = state.labSimOpen || {};
  const kind = open.kind || '';
  const key = open.key || '';
  if (kind !== 'calcgear' && kind !== 'calccard') return '';
  const lc = state.labCalc || {};
  const curDps = labCalcMetricsFor(LC, lc).dps;
  let title = '';
  const rows = [];
  const filters = [{ id: '', label: 'ทั้งหมด' }];
  const addFilter = (id, label) => { if (id && !filters.some((f) => f.id === id)) filters.push({ id, label }); };
  const opt = (o) => {
    const hay = `${String(o.name || '')} ${String(o.diff || '').replace(/<[^>]*>/g, ' ')}`.toLowerCase();
    const tags = o.tags || [];
    return {
      dps: o.dps,
      html: `<button type="button" class="lab-sim-opt${o.current ? ' is-cur' : ''}" data-lab-action="calcPick" data-kind="${esc(kind)}" data-key="${esc(key)}" data-value="${esc(o.value)}" data-search="${esc(hay)}" data-tags="${esc(tags.join(' '))}"${o.always ? ' data-always="1"' : ''}>
      <span class="lab-sim-opt-ic">${o.icon || ''}</span>
      <span class="lab-sim-opt-tx"><b>${esc(o.name)}</b>${o.diff ? `<span class="lab-sim-opt-diff">${o.diff}</span>` : ''}</span>
      <span class="lab-sim-opt-r">${o.current ? '<span class="lab-chip">ใช้อยู่</span>' : ''}${labSimPctHtml(curDps, o.dps)}</span>
    </button>`,
    };
  };
  if (kind === 'calcgear') {
    const slot = key;
    title = `เปลี่ยน${LC.SLOT_LABELS[slot] || slot}`;
    const curId = slot === 'weapon'
      ? ((lc.weaponName && LC.findItemByName(lc.weaponName) ? LC.findItemByName(lc.weaponName).id : '') || '')
      : (((lc.gear || {})[slot]) || '');
    const curItem = curId ? LC.findItemById(curId) : null;
    rows.push(opt({ value: '__none__', name: 'ไม่ใส่', diff: '<span class="muted">ถอดช่องนี้ออก</span>', always: true, current: !curId, dps: labCalcMetricsFor(LC, labCalcWithGear(lc, slot, '__none__')).dps }));
    let list = slot === 'weapon' ? LC.listSimWeapons(lc.level, lc.jobId) : LC.listSimArmor(slot, lc.level);
    if (curItem && !list.some((it) => it.id === curItem.id)) list = [curItem, ...list];
    const seen = new Set();
    for (const it of list) {
      const typeLabel = slot === 'weapon' ? (LC.WT_LABELS[it.wt] || it.wt || 'อื่น') : (LAB_RARITY[it.r] || it.r || 'ธรรมดา');
      const tag = slot === 'weapon' ? `wtg:${typeLabel}` : `r:${it.r || 'common'}`;
      if (!seen.has(tag)) {
        seen.add(tag);
        addFilter(tag, typeLabel);
      }
      const tags = [tag];
      if (slot !== 'weapon' && (LC.setOfItem(it.id) || LC.bossSetOfItem(it.id))) { tags.push('set'); addFilter('set', 'อยู่ในเซ็ต'); }
      rows.push(opt({
        value: it.id,
        name: `Lv${it.lv} ${it.n}`,
        icon: wikiItemIcon(it.id, 24),
        diff: labItemDiffHtml(curItem, it),
        current: curId === it.id,
        tags,
        dps: labCalcMetricsFor(LC, labCalcWithGear(lc, slot, it.id)).dps,
      }));
    }
  } else {
    const idx = Math.max(0, Math.min(2, Number(key) || 0));
    title = `เปลี่ยนการ์ดช่อง ${idx + 1}`;
    const cards = Array.isArray(lc.cardIds) ? lc.cardIds.slice(0, 3) : [];
    const curId = cards[idx] || '';
    const withCard = (val) => {
      const next = Object.assign({}, lc);
      const arr = cards.slice();
      while (arr.length < 3) arr.push('');
      arr[idx] = val === '__none__' ? '' : val;
      next.cardIds = arr.filter(Boolean);
      return next;
    };
    rows.push(opt({ value: '__none__', name: 'ไม่ใส่', diff: '<span class="muted">ถอดการ์ดช่องนี้ออก</span>', always: true, current: !curId, dps: labCalcMetricsFor(LC, withCard('__none__')).dps }));
    const skillEl = (SKILLS[lc.skillId] || {}).el || '';
    if (skillEl) addFilter('compat', 'ตรงธาตุกับสกิล');
    const elSeen = new Set();
    for (const c of LC.cardSimList()) {
      const tagEl = `el:${c.el || 'neutral'}`;
      if (!elSeen.has(tagEl)) { elSeen.add(tagEl); addFilter(tagEl, elName(c.el)); }
      const tags = [tagEl];
      if (skillEl && c.el === skillEl) tags.push('compat');
      rows.push(opt({
        value: c.id,
        name: c.n,
        icon: labCardFace(c.id, 24),
        diff: `<span>${esc(labSimCardEffectText(c))}</span>`,
        current: curId === c.id,
        tags,
        dps: labCalcMetricsFor(LC, withCard(c.id)).dps,
      }));
    }
  }
  const sortedFilters = [filters[0], ...filters.slice(1).sort((a, b) => String(a.label).localeCompare(String(b.label), 'th'))];
  const filter = sortedFilters.some((f) => f.id === state.labSimFilter) ? state.labSimFilter : '';
  const sorted = rows.sort((a, b) => (a.dps > b.dps ? -1 : a.dps < b.dps ? 1 : 0));
  const listHtml = sorted.map((r) => r.html).join('');
  const chipsHtml = sortedFilters.length > 1
    ? `<div class="lab-sim-filters" role="group" aria-label="ตัวกรอง">${sortedFilters.map((f) => `<button class="lab-sim-filter${filter === f.id ? ' active' : ''}" type="button" data-lab-action="simFilter" data-filter="${esc(f.id)}" aria-pressed="${filter === f.id ? 'true' : 'false'}">${esc(f.label)}</button>`).join('')}</div>`
    : '';
  return `<div class="lab-sim-modal">
    <div class="lab-sim-picker card" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <div class="card-hd"><span>${esc(title)}</span><button class="btn small" type="button" data-lab-action="simClose">ปิด</button></div>
      <input class="input lab-sim-search" id="labSimSearch" type="search" placeholder="ค้นหาชื่อ..." value="${esc(state.labSimQuery || '')}" autocomplete="off" aria-label="ค้นหาในรายการ">
      ${chipsHtml}
      <div class="lab-sim-opt-hint muted">เทียบกับของที่ใช้อยู่ตอนนี้ · ตัวเลข % คือ DPS ที่จะเปลี่ยนถ้าเลือกอันนี้</div>
      <div class="lab-sim-picklist" id="labSimPicklist">${listHtml}<div class="muted lab-sim-empty" id="labSimEmpty" style="display:none">ไม่พบรายการที่ตรงกับคำค้นหาหรือตัวกรอง</div></div>
    </div>
  </div>`;
}

// Settings for the calculator build: weapon coating, target element, party mode, skill level.
function renderLabSettingsTab() {
  const LC = window.LabCalc;
  const lc = state.labCalc || {};
  const skill = SKILLS[lc.skillId] || SKILLS.q || {};
  const res = labCalcMetricsFor(LC, lc).res;
  const els = ['neutral', 'fire', 'water', 'wind', 'earth', 'holy', 'shadow', 'poison', 'ghost', 'undead'];
  const elOptions = (cur, emptyLabel) => `<option value=""${!cur ? ' selected' : ''}>${emptyLabel}</option>` + els.map((e) => `<option value="${e}"${cur === e ? ' selected' : ''}>${esc(elName(e))}</option>`).join('');
  const lvMax = Math.max(1, Number(skill.max) || 10);
  const lvNow = Math.max(1, Math.min(lvMax, Number(lc.skillLv) || lvMax));
  const mode = lc.partyMode === 'multi' ? 'multi' : 'single';
  return `<div class="card lab-settings">
    <div class="card-hd"><span>ตั้งค่าการคำนวณ</span><span class="muted">มีผลกับ DPS ประมาณในเครื่องคิด <button class="btn small" type="button" data-lab-action="settingsReset">ล้างค่าตั้ง</button></span></div>
    <div class="lab-calc-row">
      <label>เคลือบอาวุธ <select id="lcCoating" class="select">${elOptions(lc.coating || '', 'ไม่เคลือบ (ตามธาตุสกิล)')}</select></label>
      <label>ธาตุเป้าหมาย <select id="lcTargetEl" class="select">${elOptions(lc.targetEl || '', 'ไม่ระบุ (ไม่คูณธาตุ)')}</select></label>
    </div>
    <div class="lab-sim-sec">
      <div class="lab-sim-t">โหมดการตี</div>
      <div class="lab-ab-actions">
        <button class="btn small lab-tab${mode === 'single' ? ' active' : ''}" type="button" data-lab-action="partyMode" data-mode="single">ตัวเดียว</button>
        <button class="btn small lab-tab${mode === 'multi' ? ' active' : ''}" type="button" data-lab-action="partyMode" data-mode="multi">ฝูง 5</button>
        <span class="muted">โหมดฝูง 5: สกิลพื้นที่ตีถูก 5 ตัว (ประมาณ)</span>
      </div>
    </div>
    <div class="lab-calc-row">
      <label>เลเวลสกิลหลัก (${esc(skill.n || lc.skillId || '—')}) <input id="lcSkillLv" class="input lab-stat-num" type="number" min="1" max="${lvMax}" value="${lvNow}"></label>
      <span class="muted lab-settings-hint">ดาเมจสกิลตอนนี้ ${esc(res.damagePct)}% ของ ${res.usesMatk ? 'MATK' : 'ATK'} · เปลี่ยนเลเวลแล้วดาเมจ % เปลี่ยนตามข้อมูลเกม</span>
    </div>
    <div class="lab-sim-sec">
      <div class="lab-sim-t">เป้าหมายที่ตี (ค่าประมาณ: DEF/MDEF เป็น % ลดดาเมจ)</div>
      <div class="lab-calc-row">
        <label>บอส preset <select id="lcTargetPreset" class="select"><option value="">กำหนดเอง / ไม่เลือกบอส</option>${BOSS_DETAILS.slice().sort((a, b) => (Number(a.lv) || 0) - (Number(b.lv) || 0)).map((b) => `<option value="${esc(b.id)}"${lc.targetPreset === b.id ? ' selected' : ''}>Lv${esc(b.lv || '?')} ${esc(b.name)} · DEF ${esc(b.def ?? '—')} / MDEF ${esc(b.mdef ?? '—')}${b.armKey ? ` · ${({ heavy: 'เกราะหนัก', spirit: 'วิญญาณ', hide: 'หนัง', flesh: 'เนื้อ' })[b.armKey] || b.armKey}` : ''}</option>`).join('')}</select></label>
        <label>เลเวลเป้า <input id="lcTargetLv" class="input lab-stat-num" type="number" min="0" max="120" value="${Number(lc.targetLv) || 0}"></label>
      </div>
      <div class="lab-calc-row lab-buff-grid">
        <label>DEF % <input id="lcTargetDef" class="input lab-stat-num" type="number" min="0" max="90" value="${Math.max(0, Math.min(90, Number(lc.targetDefPct) || 0))}"></label>
        <label>MDEF % <input id="lcTargetMdef" class="input lab-stat-num" type="number" min="0" max="90" value="${Math.max(0, Math.min(90, Number(lc.targetMdefPct) || 0))}"></label>
        <label>เกราะเป้า <select id="lcTargetArmor" class="select">
          <option value=""${!lc.targetArmor ? ' selected' : ''}>ไม่ระบุ</option>
          <option value="heavy"${lc.targetArmor === 'heavy' ? ' selected' : ''}>เกราะหนัก</option>
          <option value="spirit"${lc.targetArmor === 'spirit' ? ' selected' : ''}>วิญญาณ</option>
          <option value="hide"${lc.targetArmor === 'hide' ? ' selected' : ''}>หนัง</option>
          <option value="flesh"${lc.targetArmor === 'flesh' ? ' selected' : ''}>เนื้อ</option>
        </select></label>
        <label>เจาะ % <input id="lcPiercePct" class="input lab-stat-num" type="number" min="0" max="60" value="${Math.max(0, Math.min(60, Number(lc.piercePct) || 0))}"></label>
      </div>
      <div class="muted lab-calc-note">เกราะเป้าเลือกธาตุเป้าที่แถวเคลือบอาวุธด้านบน · ค่า DEF/MDEF และเกราะดูได้จากหน้าวิกิ/หน้าเป้าในเกม · สูตรลดดาเมจเป็นค่าประมาณ: DEF% ลดตรง, คริโดนลดผลป้องกันครึ่งหนึ่ง, มอนที่สู้สูงกว่า 10 เลเวลรับดาเมจ 1/10</div>
    </div>
    <div class="lab-sim-sec">
      <div class="lab-sim-t">ดีเลย์ท่าอื่น &amp; ปฏิกิริยาธาตุ (ประมาณ)</div>
      <div class="lab-calc-row lab-buff-grid">
        <label>ท่าอื่นใช้เวลา (วิ) <input id="lcOtherDelay" class="input lab-stat-num" type="number" min="0" max="10" step="0.1" value="${Number(lc.otherDelaySec) || 0}"></label>
        <label>ปฏิกิริยาธาตุ <select id="lcReaction" class="select"><option value=""${!lc.reactionId ? ' selected' : ''}>ไม่คิด</option>${Object.entries(REACTION_META).map(([k, v]) => `<option value="${k}"${lc.reactionId === k ? ' selected' : ''}>${esc(v.name)} (${esc(v.combo)})</option>`).join('')}</select></label>
        <label>ดาเมจปฏิกิริยา +% <input id="lcReactionPct" class="input lab-stat-num" type="number" min="0" max="500" value="${Number(lc.reactionPct) || 0}"></label>
      </div>
      <div class="muted lab-calc-note">ท่าอื่นใช้เวลาถูกบวกเข้าทุกรอบร่าย (เช่น ร่ายบัฟ/สกิลรอง) · ปฏิกิริยาธาตุยังไม่มีตัวเลขดาเมจจากเกม จึงให้ใส่ % เอง แล้วระบบคิดเป็นดาเมจเพิ่มจากสกิลนี้</div>
    </div>
    <div class="lab-sim-sec">
      <div class="lab-sim-t">บัฟชั่วคราว (สมมติว่ามีผลตลอดการต่อสู้)</div>
      <div class="lab-calc-row lab-buff-grid">
        <label>โจมตี +% <input id="lcBuffAtk" class="input lab-stat-num" type="number" min="0" max="300" value="${Number(lc.buffAtkPct) || 0}"></label>
        <label>เวท +% <input id="lcBuffMatk" class="input lab-stat-num" type="number" min="0" max="300" value="${Number(lc.buffMatkPct) || 0}"></label>
        <label>ร่ายเร็ว +% <input id="lcBuffCast" class="input lab-stat-num" type="number" min="0" max="60" value="${Number(lc.buffCastPct) || 0}"></label>
        <label>คริ +% <input id="lcBuffCrit" class="input lab-stat-num" type="number" min="0" max="100" value="${Number(lc.buffCritPct) || 0}"></label>
        <label>ดาเมจคริ +% <input id="lcBuffCritDmg" class="input lab-stat-num" type="number" min="0" max="200" value="${Number(lc.buffCritDmgPct) || 0}"></label>
      </div>
      <div class="muted lab-calc-note">ใส่ค่าจากบัฟตัวเอง เช่น พรศักดิ์สิทธิ์ (MATK +20%) หรือเพลงสวดศึก (ความเร็วโจมตี +30%) — ระบบคิดเป็นมีบัฟตลอด ไม่คิดเวลาที่ไม่มีบัฟ</div>
    </div>
    <div class="lab-calc-note muted">เคลือบอาวุธจะใช้ธาตุที่เลือกแทนธาตุสกิล และคูณตารางแพ้ชนะธาตุเมื่อระบุธาตุเป้าหมาย · โหมดฝูง 5 คูณจำนวนเป้าเฉพาะสกิลพื้นที่ (สกิลเดี่ยวคิด 1 เป้า) · บอร์ด/เรลิกตั้งได้ในแท็บ “บอร์ด &amp; ของบอส”</div>
  </div>`;
}

// Step-by-step breakdown of how the current DPS number is built.
function renderLabDetailTab() {
  const LC = window.LabCalc;
  const lc = state.labCalc || {};
  const eff = labEffectiveBuild(LC, lc, labRawBuild(lc));
  const stats = LC.calcStats(eff);
  const res = LC.calcDps(eff, stats);
  const k = (state.summary && state.summary.kpis) || {};
  const actual = Number(k.dps5) || 0;
  const line = (label, value, note = '') => `<div class="lab-detail-line"><span class="lab-k">${esc(label)}</span><b>${esc(value)}</b>${note ? `<small>${esc(note)}</small>` : ''}</div>`;
  const notes = (res.modsNotes || []).map((n) => `<div class="lab-detail-note">${esc(n)}</div>`).join('');
  const targetEl = res.targetEl ? (elName(res.targetEl) || res.targetEl) : 'ไม่ระบุ';
  const attackEl = elName(res.attackEl) || res.attackEl;
  const ARMOR_TH = { heavy: 'เกราะหนัก', spirit: 'วิญญาณ', hide: 'หนัง', flesh: 'เนื้อ' };
  const TYPE_TH = { blunt: 'ทุบ', pierce: 'แทง/ยิง', slash: 'ฟัน', magic: 'เวท' };
  const reactionTh = res.reactionId && REACTION_META[res.reactionId] ? REACTION_META[res.reactionId].name : '';
  const liveSkills = Array.isArray(state.summary?.skills) ? state.summary.skills : [];
  const liveSkill = liveSkills.find((x) => x && (x.id === res.skillId || x.name === res.skill)) || null;
  const liveSkillDps = liveSkill ? Number(liveSkill.dps) || 0 : 0;
  const dpsSmall = res.isTick
    ? `${fmtNum(res.baseDmg)} ต่อติ๊ก × ${res.tickCount} ติ๊ก × ${res.targets} เป้า × ${res.elementMult} ธาตุ × ${res.dotMult.toFixed(2)} DoT × ${res.defMult.toFixed(2)} ป้องกัน × ${res.armorMult.toFixed(2)} เกราะ ÷ ${res.recastTime.toFixed(2)} วิ${res.dotDps > 0 ? ` + DoT รูน ${fmtNum(res.dotDps)}` : ''}`
    : `${fmtNum(res.expectedHitDef)} (หลังป้องกัน) × ${res.hitsPerCast} ฮิต × ${res.targets} เป้า × ${res.elementMult} ธาตุ × ${res.boardRelicMult.toFixed(2)} บอร์ด/เรลิก${res.reactionMult !== 1 ? ` × ${res.reactionMult.toFixed(2)} ปฏิกิริยา` : ''} ÷ ${res.cycleTime.toFixed(2)} วิ${res.dotDps > 0 ? ` + DoT รูน ${fmtNum(res.dotDps)}` : ''}`;
  const hasBuff = res.buffAtkPct || res.buffMatkPct || res.buffCastPct || res.buffCritPct || res.buffCritDmgPct;
  const hasTargetDef = res.rawDef > 0 || res.targetArmor || res.targetLv > 0 || res.piercePct > 0;
  return `<div class="card lab-detail">
    <div class="card-hd"><span>คำนวณละเอียด</span><span class="muted">${esc(res.skill)} Lv ${res.skillLv} · ${res.usesMatk ? 'MATK' : 'ATK'}${res.isTick ? ' · สกิลต่อเนื่อง' : ''}</span></div>
    <div class="lab-metrics lab-sheet">
      <div class="lab-metric"><span class="lab-metric-k">DPS ประมาณ</span><b>${fmtNum(res.dps)}</b><small>${dpsSmall}</small></div>
      <div class="lab-metric"><span class="lab-metric-k">${res.usesMatk ? 'MATK' : 'ATK'} ที่ใช้</span><b>${fmtNum(res.baseStat)}</b><small>${res.usesMatk ? 'MATK × (1 + %ของที่เวท)' : 'ATK × (1 + %ATK)'}</small></div>
      <div class="lab-metric"><span class="lab-metric-k">ดาเมจ/${res.isTick ? 'ติ๊ก' : 'ฮิต'}</span><b>${fmtNum(res.isTick ? res.baseDmg : res.expectedHitDef)}</b><small>${res.isTick ? 'ติ๊กต่อเนื่องไม่คิดคริ' : `ค่าคาดหวังรวมคริหลังป้องกัน (ก่อน ${fmtNum(res.expectedHit)})`}</small></div>
      <div class="lab-metric"><span class="lab-metric-k">คริติคอล</span><b>${res.critRate.toFixed(1)}% · ×${res.critMult.toFixed(2)}</b><small>ตัวคูณคาดหวัง ×${res.critFactor.toFixed(3)}</small></div>
      <div class="lab-metric"><span class="lab-metric-k">รอบร่าย</span><b>${res.cycleTime.toFixed(2)} วิ</b><small>ร่าย ${res.castTime.toFixed(2)} วิ · คูลดาวน์ ${res.cooldown.toFixed(2)} วิ${res.otherDelaySec ? ` · ท่าอื่น ${res.otherDelaySec} วิ` : ''}${res.isTick ? ` · ติ๊กต่อ ${res.tickInterval} วิ` : ''}</small></div>
      <div class="lab-metric"><span class="lab-metric-k">ตีปกติ</span><b>${fmtNum(res.normalDps)} DPS</b><small>${res.normalHitsPerCycle.toFixed(2)} ครั้ง/รอบ · ทุก ${res.attackInterval.toFixed(2)} วิ · คอมโบ ×${res.comboAvg.toFixed(2)} · แม่น ${res.accuracyPct.toFixed(1)}%</small></div>
      <div class="lab-metric"><span class="lab-metric-k">ธาตุ</span><b>${esc(attackEl)} → ${esc(targetEl)}</b><small>×${res.elementMult}</small></div>
      <div class="lab-metric"><span class="lab-metric-k">เป้าหมาย (ประมาณ)</span><b>${res.targetArmor ? esc(ARMOR_TH[res.targetArmor]) : 'ไม่ระบุเกราะ'}</b><small>${res.isMagicDef ? `MDEF ${res.rawDef}%` : `DEF ${res.rawDef}%`} · เจาะ ${res.piercePct.toFixed(0)}% → ลดเหลือ ${res.effDef.toFixed(1)}% · ${res.dmgType ? esc(TYPE_TH[res.dmgType] || res.dmgType) : 'ไม่รู้ชนิดดาเมจ'} ×${res.armorMult.toFixed(2)}${res.levelGapMult !== 1 ? ' · ต่าง 10Lv ขึ้นไป ×0.1' : ''}</small></div>
    </div>
    <div class="lab-sim-sec"><div class="lab-sim-t">แยกขั้นตอนการคำนวณ</div>
      ${line('1. สเตตัสหลัก', `${res.usesMatk ? 'INT' : 'STR'} → ${fmtNum(res.usesMatk ? stats.effInt : stats.effStr)}`, `ATK ${fmtNum(stats.atk)} · MATK ${fmtNum(stats.matk)}`)}
      ${line('2. ดาเมจสกิล', `${res.damagePct}%`, `สกิล Lv ${res.skillLv} (${skillNameShort(res.skillId)})${res.isTick ? ' ต่อติ๊ก' : ''}`)}
      ${line('3. รูน', `×${res.runeBonus.toFixed(3)}`, res.runeText || 'ไม่ใส่รูน')}
      ${line('4. % ดาเมจสกิลจากของ', `×${res.gearSkillMult.toFixed(3)}`, 'gear skill%')}
      ${line('5. การ์ดธาตุ', `×${res.cardAmpMult.toFixed(3)}`, `ธาตุสกิล ${res.cardAmpPct}%`)}
      ${line('6. คริติคอล', res.isTick ? 'ไม่คิดคริ' : `×${res.critFactor.toFixed(3)}`, res.isTick ? 'ติ๊กต่อเนื่อง' : `${res.critRate.toFixed(1)}% × (1 + ${res.critRate.toFixed(1)}% × (×${res.critMult.toFixed(2)} − 1))`)}
      ${line('7. จำนวนฮิต/ติ๊ก', res.isTick ? `×${res.tickCount} ติ๊ก` : `×${res.hitsPerCast}`, res.isTick ? `ทุก ${res.tickInterval} วิ นาน ${res.tickDuration} วิ` : 'รูนหลายฮิต/ร่ายซ้ำ')}
      ${line('8. ธาตุ', `×${res.elementMult}`, `${attackEl} → ${targetEl}`)}
      ${line('9. จำนวนเป้า', `×${res.targets}`, res.isArea ? (lc.partyMode === 'multi' ? 'สกิลพื้นที่ โหมดฝูง 5' : 'สกิลพื้นที่ โหมดตัวเดียว') : 'สกิลเดี่ยว')}
      ${line('10. บอร์ด/เรลิก', `ตรง ×${res.boardRelicMult.toFixed(3)} · DoT ×${res.dotMult.toFixed(3)} · คูลดาวน์ ×${res.cdMult.toFixed(2)}`, (lc.board && Object.values(lc.board).some((x) => Number(x) > 0)) || (lc.relics || []).length ? 'มีผลที่คิดแล้ว (บางผลเป็นค่าประมาณ)' : 'ยังไม่ได้เลือก')}
      ${line('11. เป้าหมาย', `เกราะ ×${res.armorMult.toFixed(2)} · ป้องกัน ×${res.defMult.toFixed(3)}${res.armorCalib || res.calibDefScale !== 1 ? ' · ใช้ผลวัด' : ''}`, hasTargetDef ? `${res.targetArmor ? ARMOR_TH[res.targetArmor] : 'ไม่ระบุเกราะ'} · ${res.isMagicDef ? 'MDEF' : 'DEF'} ${res.rawDef}%${res.piercePct ? ` → หลังเจาะ ${res.effDef.toFixed(1)}%` : ''} · ${res.dmgType ? TYPE_TH[res.dmgType] || res.dmgType : 'ไม่รู้ชนิดดาเมจ'}${res.levelGapMult !== 1 ? ' · ต่างเลเวล 10+ ×0.1' : ''}${res.armorCalib ? ` · เกราะใช้ผลวัด ×${res.armorCalib.toFixed(2)} (ตาราง ×${res.baseArmorMult.toFixed(2)})` : ''}${res.calibDefScale !== 1 ? ` · สเกลป้องกันจากผลวัด ×${res.calibDefScale.toFixed(3)}` : ''} · ค่าประมาณ` : 'ยังไม่ระบุ DEF/MDEF/เกราะ' )}
      ${labCalibHtml()}
      ${line('12. เวลาร่าย + ท่าอื่น', `${(res.castTime + res.otherDelaySec).toFixed(2)} วิ`, `ร่าย ${res.castTime.toFixed(2)} วิ + ท่าอื่น ${res.otherDelaySec.toFixed(1)} วิ · ฐาน ${res.castBase} วิ × (1−${(res.castReduction * 100).toFixed(1)}% DEX) × ${res.runeCastMult.toFixed(2)} รูน × (1−${res.castRedPct}%) × ${res.gearSpeedMult.toFixed(2)} ของ${res.buffCastPct ? ` × (1−${res.buffCastPct}% บัฟ)` : ''}`)}
      ${line('13. คูลดาวน์และรอบร่าย', `${res.cycleTime.toFixed(2)} วิ`, `คูลดาวน์ฐาน ${res.cdBase} วิ × ${res.runeCdMult.toFixed(2)} รูน × ${res.cdMult.toFixed(2)} บอร์ด/เรลิก × (1−${res.gearCdrPct}% ของ) · รอบ = max(ร่าย+ท่าอื่น, คูลดาวน์)${res.isTick ? ` · ใช้รอบที่ยาวกว่าอายุสกิล (${res.recastTime.toFixed(2)} วิ)` : ''}`)}
      ${line('14. ความเร็วตี (AGI)', `×${res.attackSpeedMult.toFixed(3)}`, `AGI ${stats.effAgi.toFixed(1)} · ทุก ${res.attackInterval.toFixed(2)} วิ · +0.5%/แต้ม เพดาน ×1.5`)}
      ${line('15. ความแม่น (DEX)', `${res.accuracyPct.toFixed(1)}%`, `DEX ${stats.effDex.toFixed(1)} · 88% + 0.15%/แต้ม เพดาน 100%`)}
      ${line('16. ตีปกติ + คอมโบ', `${fmtNum(res.normalDps)} DPS`, `${res.normalHitsPerCycle.toFixed(2)} ครั้ง/รอบ × คอมโบเฉลี่ย ×${res.comboAvg.toFixed(3)} (×1, ×1.15, ×1.8) ในเวลาว่าง ${res.normalWindow.toFixed(2)} วิ ÷ รอบ ${res.cycleTime.toFixed(2)} วิ`)}
      ${res.reactionMult !== 1 ? line('17. ปฏิกิริยาธาตุ', `×${res.reactionMult.toFixed(2)}`, `${reactionTh || res.reactionId} · ค่าประมาณจาก % ที่ตั้ง`) : ''}
      ${res.dotDps > 0 ? line('18. DoT จากรูน', `${fmtNum(res.dotDps)} DPS`, `${res.dotText} × ${res.dotMult.toFixed(2)} บอร์ด/เรลิก × ${res.fangPoison.toFixed(2)} เขี้ยว` ) : ''}
      ${line('19. DPS', fmtNum(res.dps), `ตีตรง ${fmtNum(res.directDps)} + ตีปกติ ${fmtNum(res.normalDps)}${res.dotDps > 0 ? ` + DoT ${fmtNum(res.dotDps)}` : ''}${res.farmFactor !== 1 ? ` × ตัวคูณฟาร์ม ${res.farmFactor.toFixed(2)}` : ''}`)}
    </div>
    ${notes ? `<div class="lab-sim-sec"><div class="lab-sim-t">ผลบอร์ด/เรลิกที่ใช้</div>${notes}</div>` : ''}
    ${hasBuff ? `<div class="muted lab-calc-note">ใช้บัฟชั่วคราว: ${res.buffAtkPct ? `โจมตี +${res.buffAtkPct}% ` : ''}${res.buffMatkPct ? `เวท +${res.buffMatkPct}% ` : ''}${res.buffCastPct ? `ร่ายเร็ว +${res.buffCastPct}% ` : ''}${res.buffCritPct ? `คริ +${res.buffCritPct}% ` : ''}${res.buffCritDmgPct ? `ดาเมจคริ +${res.buffCritDmgPct}%` : ''}(คิดว่ามีบัฟตลอด)</div>` : ''}
    ${actual > 0 ? `<div class="lab-build-line"><span class="lab-k">DPS จริง (5 วิ)</span><b>${fmtNum(actual)}</b><span class="muted">${res.dps > 0 ? `ต่างจากค่าประมาณ ${actual / res.dps >= 1 ? '+' : '−'}${Math.abs((actual / res.dps - 1) * 100).toFixed(1)}%` : ''}</span></div>${liveSkillDps > 0 ? `<div class="lab-build-line"><span class="lab-k">DPS จริงของสกิล ${esc(res.skill)}</span><b>${fmtNum(liveSkillDps)}</b><span class="muted">${res.dps > 0 ? `ต่างจากค่าประมาณ ${liveSkillDps / res.dps >= 1 ? '+' : '−'}${Math.abs((liveSkillDps / res.dps - 1) * 100).toFixed(1)}%` : ''} · ${liveSkill.sharePct != null ? `สัดส่วน ${Number(liveSkill.sharePct).toFixed(0)}% ของดาเมจทั้งหมด` : ''}</span></div>` : ''}<div class="muted lab-calc-note">ค่าจริงเป็นภาพรวมดาเมจที่ทำได้ในเกม (รวมหลายท่าที่ใช้จริง/บัฟ/ดีเลย์/ปฏิกิริยา) · ค่าประมาณคิดจากสกิลเดียวต่อเนื่อง — ส่วนที่เป็นค่าประมาณ: สูตรลดดาเมจจาก DEF/MDEF, ผลบอร์ด/เรลิกบางชนิด, ชนิดดาเมจจากอาวุธ, ปฏิกิริยาธาตุ (ใส่ % เอง) และท่าอื่น (ใส่เวลาเอง)${Math.abs(actual / res.dps - 1) > 0.25 ? ' · ถ้าต่างเกิน 25% ลองใส่ "ท่าอื่นใช้เวลา" และ "ดาเมจปฏิกิริยา +%" หรือเช็กว่าใช้สกิลเดียวกันกับที่เลือกไหม' : ''}</div>` : ''}
  </div>`;
}

function skillNameShort(id) {
  const m = SKILLS[id];
  return (m && m.n) || id || '—';
}

// Measurement log: save real game numbers and apply them to the calculator settings.
function labMeasureBaseCycle(LC) {
  const lc = state.labCalc || {};
  const eff = Object.assign({}, labEffectiveBuild(LC, lc, labRawBuild(lc)), { otherDelaySec: 0 });
  const res = LC.calcDps(eff, LC.calcStats(eff));
  return { res, baseCycle: res.isTick ? res.recastTime : res.cycleTime };
}

function labMeasureExpectedArmor(LC, armor) {
  const lc = state.labCalc || {};
  const eff = Object.assign({}, labEffectiveBuild(LC, lc, labRawBuild(lc)), { targetArmor: armor || '' });
  return LC.calcDps(eff, LC.calcStats(eff));
}

function labMeasureCompute(draft) {
  const LC = window.LabCalc;
  if (!LC) return { ok: false };
  const d = draft || {};
  if (d.type === 'delay') {
    const base = labMeasureBaseCycle(LC).baseCycle;
    const r = LC.labMeasureDelay({ measuredSec: d.measuredSec, baseCycleSec: base });
    return Object.assign({ type: 'delay' }, r);
  }
  if (d.type === 'reaction') {
    const r = LC.labMeasureReaction(d);
    return Object.assign({ type: 'reaction' }, r);
  }
  if (d.type === 'armor') {
    const exp = labMeasureExpectedArmor(LC, d.armor);
    const r = LC.labMeasureArmor({ before: d.before, after: d.after, expectedMult: exp.armorMult });
    return Object.assign({ type: 'armor', dmgType: exp.dmgType || '', expectedMult: exp.armorMult }, r);
  }
  const r = LC.labMeasureDef(d);
  return Object.assign({ type: 'def', defKind: d.defKind === 'magic' ? 'magic' : 'phys' }, r);
}

function labCalibAdd(type, label) {
  const cal = state.labCalib || (state.labCalib = LabStore.defaultCalib());
  cal.applied = [{ type, label, at: Date.now() }, ...(cal.applied || [])].slice(0, 8);
}

function applyLabFit(kind, key) {
  const log = state.labMeasureLog || [];
  const lc = state.labCalc || {};
  const cal = state.labCalib || (state.labCalib = LabStore.defaultCalib());
  let label = '';
  let msg = '';
  let appliedType = 'delay';
  const rangeText = (f, d) => `${Number(f.range[0]).toFixed(d)}–${Number(f.range[1]).toFixed(d)}`;
  if (kind === 'defPhys' || kind === 'defMagic') {
    const defKind = kind === 'defMagic' ? 'magic' : 'phys';
    const f = LabFit.fitDef(log, defKind);
    if (!f) return { ok: false, msg: 'ยังไม่มีผลวัด DEF/MDEF ที่ใช้ได้' };
    if (defKind === 'magic') cal.defMagicScale = f.value; else cal.defPhysScale = f.value;
    label = `${defKind === 'magic' ? 'MDEF' : 'DEF'} ×${f.value.toFixed(3)} (${f.count} จุด ช่วง ${rangeText(f, 3)})`;
    msg = `ใช้สเกล ${defKind === 'magic' ? 'MDEF' : 'DEF'} ×${f.value.toFixed(3)} จาก ${f.count} จุดวัดแล้ว`;
    appliedType = 'def';
  } else if (kind === 'delay') {
    const f = LabFit.fitDelay(log);
    if (!f) return { ok: false, msg: 'ยังไม่มีผลวัดดีเลย์ท่าอื่นที่ใช้ได้' };
    lc.otherDelaySec = f.value;
    label = `ท่าอื่น ${f.value.toFixed(2)} วิ (${f.count} จุด ช่วง ${rangeText(f, 2)})`;
    msg = `ใช้ค่าท่าอื่น ${f.value.toFixed(2)} วิ จาก ${f.count} จุดวัดแล้ว`;
  } else if (kind === 'reaction') {
    const f = LabFit.fitReaction(log, key);
    if (!f) return { ok: false, msg: 'ยังไม่มีผลวัดปฏิกิริยาที่ใช้ได้' };
    lc.reactionId = f.reactionId;
    lc.reactionPct = f.value;
    const nm = f.reactionId && REACTION_META[f.reactionId] ? REACTION_META[f.reactionId].name : 'ไม่ระบุชนิด';
    label = `ปฏิกิริยา ${nm} +${f.value.toFixed(1)}% (${f.count} จุด ช่วง ${rangeText(f, 1)})`;
    msg = `ใช้ค่า ${nm} +${f.value.toFixed(1)}% จาก ${f.count} จุดวัดแล้ว`;
    appliedType = 'reaction';
  } else if (kind === 'armor') {
    const [armor, dmgType] = String(key || '').split('|');
    const f = LabFit.fitArmorKey(log, armor, dmgType);
    if (!f) return { ok: false, msg: 'ยังไม่มีผลวัดเกราะที่ใช้ได้' };
    cal.armorOverrides = cal.armorOverrides || {};
    cal.armorOverrides[f.key] = f.value;
    lc.targetArmor = f.armor;
    label = `${LAB_ARMOR_NAMES[f.armor] || f.armor}/${LAB_DMG_TYPE_NAMES[f.dmgType] || f.dmgType} ×${f.value.toFixed(3)} (${f.count} จุด ช่วง ${rangeText(f, 3)})`;
    msg = `ใช้ตัวคูณเกราะ ×${f.value.toFixed(3)} จาก ${f.count} จุดวัดแล้ว`;
    appliedType = 'armor';
  } else {
    return { ok: false, msg: 'ประเภทคาลิเบรตไม่ถูกต้อง' };
  }
  state.labCalcEdited = true;
  labCalibAdd(appliedType, label);
  scheduleLabSave();
  renderLab();
  return { ok: true, msg };
}

function renderLabCalibFitCard() {
  const log = Array.isArray(state.labMeasureLog) ? state.labMeasureLog : [];
  const fit = LabFit.fitAllCalibration(log);
  const cal = state.labCalib || LabStore.defaultCalib();
  const lc = state.labCalc || {};
  const row = (label, f, kind, key, valueText, curText) => `<div class="lab-build-line">
      <span class="lab-k">${esc(label)}<small class="muted"> ${f.count} จุด${f.spreadPct ? ` · ผันผวน ±${f.spreadPct}%` : ''}${f.count === 1 ? ' · ยังไม่มีช่วงคลาด' : ''}${curText ? ` · ใช้อยู่ ${esc(curText)}` : ''}</small></span>
      <span><b>${esc(valueText)}</b> · ช่วงคลาด ${Number(f.range[0]).toFixed(kind === 'defPhys' || kind === 'defMagic' || kind === 'armor' ? 3 : kind === 'delay' ? 2 : 1)}–${Number(f.range[1]).toFixed(kind === 'defPhys' || kind === 'defMagic' || kind === 'armor' ? 3 : kind === 'delay' ? 2 : 1)}</span>
      <span><button class="btn small accent-btn" type="button" data-lab-action="labFitApply" data-kind="${kind}" data-key="${esc(key)}">ใช้ค่าที่เหมาะ (${f.count} จุด)</button></span>
    </div>`;
  const rows = [];
  if (fit.def.phys) rows.push(row('DEF กายภาพ (สเกล)', fit.def.phys, 'defPhys', '', `×${fit.def.phys.value.toFixed(3)}`, cal.defPhysScale !== 1 ? `×${Number(cal.defPhysScale).toFixed(3)}` : ''));
  if (fit.def.magic) rows.push(row('MDEF (สเกล)', fit.def.magic, 'defMagic', '', `×${fit.def.magic.value.toFixed(3)}`, cal.defMagicScale !== 1 ? `×${Number(cal.defMagicScale).toFixed(3)}` : ''));
  if (fit.delay) rows.push(row('ดีเลย์ท่าอื่น', fit.delay, 'delay', '', `${fit.delay.value.toFixed(2)} วิ`, lc.otherDelaySec > 0 ? `${Number(lc.otherDelaySec).toFixed(2)} วิ` : ''));
  for (const f of fit.reaction) {
    const nm = f.reactionId && REACTION_META[f.reactionId] ? REACTION_META[f.reactionId].name : 'ไม่ระบุชนิด';
    const cur = lc.reactionId === f.reactionId && Number(lc.reactionPct) > 0 ? `+${Number(lc.reactionPct).toFixed(1)}%` : '';
    rows.push(row(`ปฏิกิริยา ${nm}`, f, 'reaction', f.reactionId, `+${f.value.toFixed(1)}%`, cur));
  }
  for (const f of fit.armor) {
    const cur = cal.armorOverrides && cal.armorOverrides[f.key] != null ? `×${Number(cal.armorOverrides[f.key]).toFixed(3)}` : '';
    rows.push(row(`${LAB_ARMOR_NAMES[f.armor] || f.armor}/${LAB_DMG_TYPE_NAMES[f.dmgType] || f.dmgType}`, f, 'armor', f.key, `×${f.value.toFixed(3)}`, cur));
  }
  return `<div class="card">
    <div class="card-hd"><span>คาลิเบรตหลายจุด</span><span class="muted">หาค่าที่เหมาะจากผลวัดทั้งหมด</span></div>
    <div class="muted lab-board-note">DEF/MDEF = เส้นตรงผ่านจุดกำเนิด (least squares) จากทุกจุดที่วัด (ไม่รวมจุดลดถึง 100% และจุดที่เจาะครบ 100%) · ดีเลย์/ปฏิกิริยา/เกราะ = ค่าเฉลี่ย ± ช่วงความคลาด 95% · “ใช้ค่าที่เหมาะ” จะใช้ผลวัดทุกจุดของประเภทนั้น ไม่ใช่จุดล่าสุดจุดเดียว</div>
    ${rows.join('') || '<div class="muted">ยังไม่มีผลวัดที่นำมาหาค่าได้ · บันทึกผลวัดอย่างน้อย 1 จุดต่อประเภท แล้วกลับมาที่นี่</div>'}
  </div>`;
}

function labCalibHtml() {
  const cal = state.labCalib || LabStore.defaultCalib();
  const parts = [];
  if (cal.defPhysScale !== 1) parts.push(`DEF ×${cal.defPhysScale.toFixed(3)}`);
  if (cal.defMagicScale !== 1) parts.push(`MDEF ×${cal.defMagicScale.toFixed(3)}`);
  for (const key of Object.keys(cal.armorOverrides || {})) {
    const [armor, dmg] = key.split('|');
    parts.push(`${LAB_ARMOR_NAMES[armor] || armor}/${LAB_DMG_TYPE_NAMES[dmg] || dmg} ×${Number(cal.armorOverrides[key]).toFixed(2)}`);
  }
  for (const jobId of Object.keys(cal.farmByJob || {})) parts.push(`ตัวคูณฟาร์ม ${JOBS[jobId] || jobId} ×${Number(cal.farmByJob[jobId]).toFixed(2)}`);
  for (const key of Object.keys(cal.farmByBuild || {})) parts.push(`ตัวคูณฟาร์มบิลด์ …${esc(key.slice(-6))} ×${Number(cal.farmByBuild[key]).toFixed(2)}`);
  const applied = Array.isArray(cal.applied) ? cal.applied : [];
  const active = parts.length > 0 || applied.length > 0;
  return `<div class="lab-detail-note">${active ? `<b>ใช้ค่าที่วัดแล้ว:</b> ${parts.length ? esc(parts.join(' · ')) + ' · ' : ''}${applied.length ? esc(applied[0].label) : 'ยังไม่มีค่าที่ปรับสูตร'} <button class="btn small" type="button" data-lab-action="labCalibReset">ล้างค่าคาลิเบรต</button>` : '<span class="muted">ยังไม่ได้ใช้ค่าที่วัดปรับสูตร · กด “ใช้ค่านี้” ในหน้าผลวัดจริง</span>'}</div>`;
}

function labMeasureRecord() {
  const d = Object.assign({}, state.labMeasureDraft || {});
  const r = labMeasureCompute(d);
  if (!r || !r.ok) return null;
  const input = { type: d.type };
  if (d.type === 'def') { input.defKind = r.defKind; input.rawDef = Number(d.rawDef) || 0; input.pierce = Number(d.pierce) || 0; input.before = Number(d.before) || 0; input.after = Number(d.after) || 0; }
  else if (d.type === 'delay') { input.measuredSec = Number(d.measuredSec) || 0; input.baseCycleSec = r.baseCycleSec; }
  else if (d.type === 'reaction') { input.before = Number(d.before) || 0; input.after = Number(d.after) || 0; input.reaction = d.reaction || ''; }
  else if (d.type === 'armor') { input.before = Number(d.before) || 0; input.after = Number(d.after) || 0; input.armor = d.armor || ''; input.dmgType = r.dmgType; input.expectedMult = r.expectedMult; }
  return { id: String(Date.now()) + Math.random().toString(36).slice(2, 6), at: Date.now(), type: d.type, input, result: r };
}

function updateLabMeasureDraft(el) {
  const d = state.labMeasureDraft || (state.labMeasureDraft = {});
  if (el.id === 'lmType') { d.type = LAB_MEASURE_TYPES.some((x) => x[0] === el.value) ? el.value : 'def'; return; }
  if (el.id === 'lmDefKind') { d.defKind = el.value === 'magic' ? 'magic' : 'phys'; return; }
  if (el.id === 'lmArmor') { d.armor = el.value || 'heavy'; return; }
  if (el.id === 'lmReaction') { d.reaction = el.value || ''; return; }
  const map = { lmRawDef: 'rawDef', lmPierce: 'pierce', lmBefore: 'before', lmAfter: 'after', lmMeasuredSec: 'measuredSec' };
  if (!map[el.id]) return;
  d[map[el.id]] = Math.max(0, Number(el.value) || 0);
  const box = document.getElementById('lmPreview');
  if (box) box.innerHTML = renderLabMeasurePreview();
}

function labMeasureResultText(r) {
  if (!r || !r.ok) return '<span class="muted">กรอกค่าดาเมจก่อน > 0 และดาเมจหลัง ≥ 0</span>';
  if (r.type === 'def') { const diff = Math.abs(r.diffPts) < 0.05 ? 0 : r.diffPts; return `ลดดาเมจจริง <b>${r.observedReductionPct.toFixed(1)}%</b> · สูตรเดิมทำนาย ${r.expectedReductionPct.toFixed(1)}% (ต่าง ${diff > 0 ? '+' : ''}${diff.toFixed(1)} จุด) · DEF ที่ควรใส่ <b>${r.impliedDefPct.toFixed(1)}%</b>`; }
  if (r.type === 'delay') return `ท่าอื่นต่อรอบที่ควรใส่ <b>${r.otherDelaySec.toFixed(2)} วิ</b> (วัดได้ ${r.measuredSec.toFixed(2)} วิ − รอบฐาน ${r.baseCycleSec.toFixed(2)} วิ)`;
  if (r.type === 'reaction') return `ดาเมจปฏิกิริยาเพิ่ม <b>${r.gainPct.toFixed(1)}%</b>${r.rawGainPct < 0 ? ' (วัดได้ลดลง ตั้งเป็น 0)' : ''}`;
  if (r.type === 'armor') { const diff = Math.abs(r.diffPct) < 0.05 ? 0 : r.diffPct; return `ตัวคูณเกราะที่วัดได้ <b>×${r.measuredMult.toFixed(2)}</b> · ตาราง = ×${r.expectedMult.toFixed(2)} (ต่าง ${diff > 0 ? '+' : ''}${diff.toFixed(1)}%)`; }
  return '';
}

function renderLabMeasurePreview() {
  return labMeasureResultText(labMeasureCompute(state.labMeasureDraft));
}

function renderLabFarmCompareCard() {
  const log = state.labFarmLog || { version: 1, samples: [] };
  const sum = LabFarm.summarizeFarmLog(log);
  const cal = state.labCalib || LabStore.defaultCalib();
  const chip = (conf) => `<span class="lab-chip">ความเชื่อมั่น: ${esc(conf.label)} · ${conf.count} ตัวอย่าง · ผันผวน ±${Number(conf.spreadPct).toFixed(1)}%</span>`;
  const row = (item, scope) => {
    const applied = scope === 'job' ? (cal.farmByJob || {})[item.jobId] : ((cal.farmByBuild || {})[item.key] != null ? cal.farmByBuild[item.key] : (cal.farmByJob || {})[item.jobId]);
    const factor = item.suggestedFactor;
    const name = scope === 'job' ? (JOBS[item.jobId] || item.jobId) : item.label;
    const isSame = Number.isFinite(Number(applied)) && Math.abs(Number(applied) - factor) < 0.005;
    return `<div class="lab-build-line"><span class="lab-k">${esc(name)}<small class="muted"> ${item.count} ครั้ง · เกม ${fmtNum(item.avgActual)} · คำนวณ ${fmtNum(item.avgCalc)}</small></span><span>${chip(item.confidence)} <b>แนะนำ ×${factor.toFixed(2)}</b>${applied != null ? ` <span class="lab-chip">ใช้อยู่ ×${Number(applied).toFixed(2)}</span>` : ''}</span><span>${isSame ? '<span class="lab-chip is-current">ใช้แล้ว</span>' : `<button class="btn small accent-btn" type="button" data-lab-action="labFarmApply" data-scope="${scope}" data-key="${esc(scope === 'job' ? item.jobId : item.key)}" data-factor="${factor}">ใช้กับ${scope === 'job' ? 'อาชีพนี้' : 'บิลด์นี้'}</button>`}</span></div>`;
  };
  const buildRows = sum.byBuild.slice(0, 5).map((x) => row(x, 'build')).join('');
  const jobRows = sum.byJob.slice(0, 5).map((x) => row(x, 'job')).join('');
  return `<div class="card">
    <div class="card-hd"><span>เทียบกับ DPS จริงจากเกม</span><span class="muted">${sum.total} ตัวอย่าง · เก็บในเครื่องนี้</span></div>
    <div class="muted lab-board-note">ระบบเก็บ DPS 5 วิ ล่าสุดจากเทเลเมทรีเทียบค่าที่คำนวณไว้ให้อัตโนมัติ (ทุก ${Math.round(LAB_FARM_AUTO_MS / 1000)} วิ เมื่อบิลด์ตรงกับเกม) · ความเชื่อมั่น “สูง” = 10 ตัวอย่างขึ้นไปและผันผวน ≤15%, “กลาง” = 4 ตัวอย่างและ ≤35% · ค่าที่แนะนำคือมัธยฐานของอัตราส่วนเกม÷คำนวณ</div>
    <div class="lab-detail-note">บิลด์ปัจจุบัน: <b>${esc(LabFarm.buildKey(state.labCalc || {}).label)}</b> · ตัวคูณฟาร์มที่ใช้อยู่ ×${labFarmFactorFor(state.labCalc || {}).toFixed(2)}</div>
    <div class="lab-actions"><button class="btn accent-btn" type="button" data-lab-action="labFarmRecord">บันทึกผลเทียบตอนนี้</button><button class="btn small" type="button" data-lab-action="labFarmClear">ล้างประวัติเทียบ</button></div>
    <div class="lab-sim-sec"><div class="lab-sim-t">ต่อบิลด์</div>${buildRows || '<div class="muted">ยังไม่มีตัวอย่าง · เปิดเก็บข้อมูลในเกมแล้วรอครบ 1 นาที หรือกด “บันทึกผลเทียบตอนนี้”</div>'}</div>
    <div class="lab-sim-sec"><div class="lab-sim-t">ต่ออาชีพ</div>${jobRows || '<div class="muted">ยังไม่มีตัวอย่างต่ออาชีพ</div>'}</div>
  </div>`;
}

function renderLabMeasureTab() {
  const LC = window.LabCalc;
  if (!LC) return '<div class="card"><div class="muted">ไม่พบโมดูลคำนวณ</div></div>';
  const d = state.labMeasureDraft || {};
  const type = LAB_MEASURE_TYPES.some((x) => x[0] === d.type) ? d.type : 'def';
  const num = (id, label, val, step = '1') => `<label>${esc(label)} <input class="input" id="${id}" type="number" min="0" step="${step}" value="${esc(val ?? 0)}"></label>`;
  const typeOpts = LAB_MEASURE_TYPES.map(([id, label]) => `<option value="${id}"${type === id ? ' selected' : ''}>${label}</option>`).join('');
  let fields = '';
  if (type === 'def') {
    const isMagic = d.defKind === 'magic';
    fields = `<div class="lab-calc-row">
      <label>ชนิดป้องกัน <select id="lmDefKind" class="select"><option value="phys"${!isMagic ? ' selected' : ''}>DEF (กายภาพ)</option><option value="magic"${isMagic ? ' selected' : ''}>MDEF (เวท)</option></select></label>
      ${num('lmRawDef', isMagic ? 'MDEF% ของมอน' : 'DEF% ของมอน', d.rawDef, '0.1')}
      ${num('lmPierce', 'เจาะเกราะ/ต้านเวท %', d.pierce, '1')}
    </div>
    <div class="lab-calc-row">${num('lmBefore', 'ดาเมจก่อนลด', d.before, '1')}${num('lmAfter', 'ดาเมจหลังลด', d.after, '1')}</div>
    <div class="lab-detail-note">วัดโดยตีมอนตัวเดียวกัน 1 ฮิต แล้วเทียบค่าดาเมจก่อน/หลังโดน DEF/MDEF (ค่าที่ได้จะเป็น DEF ที่ควรใส่ในแท็บตั้งค่า)</div>`;
  } else if (type === 'delay') {
    const base = labMeasureBaseCycle(LC).baseCycle;
    fields = `<div class="lab-calc-row">${num('lmMeasuredSec', 'เวลาต่อครั้งที่วัดจริง (วิ)', d.measuredSec, '0.05')}</div>
      <div class="lab-detail-note">รอบฐานของบิลด์นี้ (ไม่รวมท่าอื่น) = <b>${base.toFixed(2)} วิ</b> · วัดเวลาระหว่างกดสกิลเดิมซ้ำแล้วหารจำนวนครั้ง</div>`;
  } else if (type === 'reaction') {
    const rxOpts = ['', ...Object.keys(REACTION_META)].map((id) => `<option value="${esc(id)}"${(d.reaction || '') === id ? ' selected' : ''}>${id ? esc(REACTION_META[id].name) : 'ไม่ระบุชนิด'}</option>`).join('');
    fields = `<div class="lab-calc-row"><label>ชนิดปฏิกิริยา <select id="lmReaction" class="select">${rxOpts}</select></label>${num('lmBefore', 'ดาเมจปกติ', d.before, '1')}${num('lmAfter', 'ดาเมจตอนเกิดปฏิกิริยา', d.after, '1')}</div>`;
  } else {
    const armOpts = ['heavy', 'spirit', 'hide', 'flesh'].map((id) => `<option value="${id}"${(d.armor || 'heavy') === id ? ' selected' : ''}>${LAB_ARMOR_NAMES[id]}</option>`).join('');
    const exp = labMeasureExpectedArmor(LC, d.armor || 'heavy');
    fields = `<div class="lab-calc-row"><label>เกราะเป้าหมาย <select id="lmArmor" class="select">${armOpts}</select></label>${num('lmBefore', 'ดาเมจก่อนคูณเกราะ', d.before, '1')}${num('lmAfter', 'ดาเมจหลังคูณเกราะ', d.after, '1')}</div>
      <div class="lab-detail-note">ชนิดดาเมจของบิลด์นี้: <b>${exp.dmgType ? esc(LAB_DMG_TYPE_NAMES[exp.dmgType] || exp.dmgType) : 'ไม่ทราบ (เลือกอาวุธ/สกิลก่อน)'}</b> · ตารางได้ ×${exp.armorMult.toFixed(2)}</div>`;
  }
  const log = Array.isArray(state.labMeasureLog) ? state.labMeasureLog : [];
  const rows = log.map((rec) => {
    if (!rec || !rec.result) return '';
    const label = (LAB_MEASURE_TYPES.find((x) => x[0] === rec.type) || [rec.type, rec.type])[1];
    const when = rec.at ? new Date(rec.at).toLocaleString('th-TH') : '';
    const inp = rec.input || {};
    const kind = rec.type === 'def' ? ` · ${inp.defKind === 'magic' ? 'MDEF' : 'DEF'} ${inp.rawDef}% / เจาะ ${inp.pierce}%` : rec.type === 'reaction' && inp.reaction && REACTION_META[inp.reaction] ? ` · ${REACTION_META[inp.reaction].name}` : rec.type === 'armor' ? ` · ${LAB_ARMOR_NAMES[inp.armor] || inp.armor}` : '';
    return `<div class="lab-build-line"><span class="lab-k">${esc(label)}${esc(kind)}<small class="muted"> ${esc(when)}</small></span><span>${labMeasureResultText(rec.result)}</span><span><button class="btn small accent-btn" type="button" data-lab-action="labMeasureApply" data-id="${esc(rec.id)}">ใช้ค่านี้</button><button class="btn small" type="button" data-lab-action="labMeasureDelete" data-id="${esc(rec.id)}">ลบ</button></span></div>`;
  }).join('');
  return `<div class="card lab-measure">
    <div class="card-hd"><span>บันทึกผลวัดจริง</span><span class="muted">เก็บในเครื่องนี้ · ใช้ปรับสูตรในเครื่องคิด</span></div>
    <div class="muted lab-board-note">ค่าที่วัดได้จากเกมจะถูกบันทึกไว้และใช้แทนค่าประมาณได้ เช่น DEF/MDEF จริง ดีเลย์ท่าอื่นจริง หรือ % ปฏิกิริยาจริง</div>
    ${labCalibHtml()}
    <div class="lab-calc-row"><label>ประเภทผลวัด <select id="lmType" class="select">${typeOpts}</select></label></div>
    ${fields}
    <div class="lab-detail-note">ผลที่คำนวณได้: <span id="lmPreview">${renderLabMeasurePreview()}</span></div>
    <div class="lab-actions"><button class="btn accent-btn" type="button" data-lab-action="labMeasureSave">บันทึกผลวัด</button></div>
  </div>
  ${renderLabCalibFitCard()}
  <div class="card">
    <div class="card-hd"><span>ผลวัดที่บันทึกไว้</span><span class="muted">${log.length} รายการ</span></div>
    ${rows || '<div class="muted">ยังไม่มีผลวัด · เลือกประเภท กรอกตัวเลข แล้วกดบันทึก</div>'}
    <div class="lab-actions"><button class="btn small" type="button" data-lab-action="labBackupExport">ส่งออกข้อมูลแล็บ (JSON)</button><button class="btn small" type="button" data-lab-action="labBackupImport">นำเข้าข้อมูลแล็บ (JSON)</button></div>
    <div class="lab-calc-note muted">ปุ่ม “ใช้ค่านี้” จะนำผลวัดไปปรับสูตรของเครื่องคิดโดยตรง: DEF/MDEF → สเกลตัวคูณค่าป้องกัน, เกราะ → ตัวคูณเกราะตามชนิดดาเมจ, ท่าอื่น/ปฏิกิริยา → ใส่ค่าที่วัดได้ · ผลวัดและการคาลิเบรตเก็บใน localStorage ของเครื่องนี้ · ไฟล์สำรองรวมบิลด์ ค่าคาลิเบรต A/B ผลวัด และประวัติเทียบกับเกมทั้งหมด</div>
  </div>
  ${renderLabFarmCompareCard()}`;
}

function updateLabConst(el) {
  const key = el.dataset.lkKey || '';
  const rec = LabConsts.records(state.labConsts)[key];
  if (!rec) return;
  const valEl = document.getElementById('lkVal_' + key);
  const srcEl = document.getElementById('lkSrc_' + key);
  const dateEl = document.getElementById('lkDate_' + key);
  let patch;
  if (el.id === 'lkVal_' + key) {
    const raw = valEl ? valEl.value.trim() : '';
    patch = { value: raw === '' ? NaN : Number(raw) };
  } else if (el.id === 'lkSrc_' + key) {
    patch = { source: srcEl ? srcEl.value : '' };
  } else if (el.id === 'lkDate_' + key) {
    patch = { date: dateEl ? dateEl.value : '' };
  } else return;
  const r = LabConsts.updateConst(state.labConsts, key, patch);
  if (!r.ok) {
    send({ cmd: 'toast:inline', message: r.error || 'ค่าคงที่ไม่ถูกต้อง' });
    renderLab();
    return;
  }
  state.labConsts = r.consts;
  scheduleLabSave();
  renderLab();
  if (r.clamped) send({ cmd: 'toast:inline', message: 'ค่าถูกจำกัดช่วงที่ปลอดภัยของค่าคงที่นี้' });
}

function renderLabConstsEditor() {
  const recs = LabConsts.records(state.labConsts);
  const groups = [['stat', 'ค่าตัวละคร'], ['attack', 'ดาเมจ/ความเร็วตี']];
  const item = (def) => {
    const r = recs[def.key];
    return `<div class="lab-calc-row">
      <label title="${esc(def.note || '')}">${esc(def.label)} <input class="input" id="lkVal_${def.key}" data-lk-key="${def.key}" type="number" min="${def.min}" max="${def.max}" step="${def.step}" value="${r.value}"></label>
      <label>ที่มา <input class="input" id="lkSrc_${def.key}" data-lk-key="${def.key}" type="text" maxlength="120" value="${esc(r.source)}"></label>
      <label>วันที่ <input class="input" id="lkDate_${def.key}" data-lk-key="${def.key}" type="date" value="${esc(r.date)}"></label>
      ${r.overridden ? `<button class="btn small" type="button" data-lab-action="labConstReset" data-key="${def.key}">คืนค่า</button>` : '<span class="lab-chip">ค่าเริ่มต้น</span>'}
    </div>`;
  };
  const anyOver = Object.keys(recs).some((k) => recs[k].overridden);
  return `<div class="card">
    <div class="card-hd"><span>แก้ค่าคงที่ของสูตร</span><span class="muted">${anyOver ? 'มีการแก้ไข' : 'ใช้ค่าเริ่มต้นทั้งหมด'} · เก็บในเครื่องนี้</span></div>
    <div class="muted lab-board-note">แก้ค่าเมื่อเกมปรับสูตร แล้วใส่ที่มาและวันที่ของค่า ทุกหน้าจะคำนวณใหม่ทันที · ค่าจะถูกจำกัดช่วงที่ปลอดภัยและไม่รับค่าว่าง/ไม่ใช่ตัวเลข · กด “คืนค่า” เพื่อกลับค่าเริ่มต้น</div>
    <div class="lab-actions"><button class="btn small" type="button" data-lab-action="labConstResetAll"${anyOver ? '' : ' disabled'}>คืนค่าเริ่มต้นทั้งหมด</button></div>
    ${groups.map(([g, title]) => `<div class="lab-sim-sec"><div class="lab-sim-t">${title}</div>${LabConsts.CONST_DEFS.filter((d) => d.group === g).map(item).join('')}</div>`).join('')}
  </div>`;
}

// All formulas the lab uses, with the current build numbers filled in.
function renderLabFormulaTab() {
  const LC = window.LabCalc;
  const lc = state.labCalc || {};
  const K = LabConsts.resolveConsts(state.labConsts);
  const eff = labEffectiveBuild(LC, lc, labRawBuild(lc));
  const stats = LC.calcStats(eff);
  const res = LC.calcDps(eff, stats);
  const lv = Number(lc.level) || 50;
  const row = (name, formula, now) => `<div class="lab-formula-row"><span class="lab-formula-name">${esc(name)}</span><code>${esc(formula)}</code>${now != null ? `<b>${esc(now)}</b>` : ''}</div>`;
  return `<div class="card lab-formula">
    <div class="card-hd"><span>สูตรที่ใช้ในแล็บ</span><span class="muted">ตัวเลขด้านขวาคือค่าของบิลด์ปัจจุบัน</span></div>
    <div class="lab-formula-sec">
      <div class="lab-sim-t">สเตตัส</div>
      ${row('เพดานสเตตัส', `min(${K.statCapMax}, ${K.statCapBase} + ${K.statCapPerLevel} × Lv)`, `${Math.min(K.statCapMax, K.statCapBase + K.statCapPerLevel * lv).toFixed(1)}`)}
      ${row('แต้มสเตตัสที่ได้', '48 + Σ Lv 2…L (floor((L−1)/5) + 3)', `${LC.statusPointsAt(lv)}`)}
      ${row('ค่าอัปสเตตัส', 'floor((x − 1) / 10) + 2 ต่อ 1 แต้ม', `ใช้ ${LC.totalStatCost(labRawBuild(lc))} แต้ม`)}
      ${row('สเตตัสเกินเพดาน', `ค่าเกินได้ผล ${Math.round(K.overCapEffect * 100)}%`, `STR ${stats.effStr.toFixed(1)} · INT ${stats.effInt.toFixed(1)}`)}
      ${row('ATK', `${K.atkPerStat} × STR + ${K.atkPerLevel} × Lv + ATK อาวุธ`, fmtNum(stats.atk))}
      ${row('MATK', `${K.matkPerStat} × INT + ${K.atkPerLevel} × Lv + MATK อาวุธ`, fmtNum(stats.matk))}
      ${row('คริติคอล', `min(100, ${K.critRateBasePct} + ${K.critPctPerLuk} × LUK)%`, `${res.critRate.toFixed(1)}%`)}
      ${row('ดาเมจคริ', `${K.critBase} + min(${K.critBonusCapPct / 100}, ${K.critBonusPerLukPct / 100} × LUK + CritDMG%)`, `×${res.critMult.toFixed(2)}`)}
      ${row('คริคาดหวัง', '1 + คริ% × (ดาเมจคริ − 1)', `×${res.critFactor.toFixed(3)}`)}
      ${row('ลดเวลาร่ายจาก DEX', `min(${K.castRedCapPct}, ${K.castRedPerDexPct} × DEX)%`, `${(stats.castReduction * 100).toFixed(1)}%`)}
      ${row('HP', '(35 + Lv × HP อาชีพ + Lv² × 0.04) × (1 + VIT%)', fmtNum(stats.hp))}
      ${row('ลดดาเมจ', `min(${K.dmgRedCapPct}, ${K.dmgRedPerVitPct} × VIT)%`, `${stats.dmgReduction.toFixed(1)}%`)}
    </div>
    <div class="lab-formula-sec">
      <div class="lab-sim-t">ดาเมจ</div>
      ${row('ดาเมจสกิล', 'pct[เลเวลสกิล] จากข้อมูลเกม', `${res.damagePct}% (Lv ${res.skillLv})`)}
      ${row('รูน', 'ดาเมจ +x% · ลูกยิง +n · ร่ายซ้ำ · คูลดาวน์ −x%', `×${res.runeBonus.toFixed(3)} · ${res.hitsPerCast} ฮิต`)}
      ${row('ของสวมใส่', 'ATK × (1 + %ATK) · ดาเมจสกิล × (1 + %สกิล) · ร่ายเร็วขึ้น', `ATK% ${res.gearAtkPct.toFixed(1)} · สกิล ×${res.gearSkillMult.toFixed(2)}`)}
      ${row('บัฟชั่วคราว', 'ATK/MATK +x% · ร่ายเร็ว +x% · คริ +x% · ดาเมจคริ +x%', `${res.buffAtkPct || res.buffMatkPct}% / ${res.buffCastPct}% / ${res.buffCritPct}%`)}
      ${row('การ์ดพาสซีฟ', 'ดาเมจธาตุตรงกับสกิล +x% · CritDMG · บอส', `ธาตุ +${res.cardAmpPct}%`)}
      ${row('ธาตุ', 'ตารางแพ้ชนะธาตุ (โจมตี → เป้าหมาย)', `×${res.elementMult}`)}
      ${row('โหมดฝูง 5', 'สกิลพื้นที่โจมตี 5 เป้า · สกิลเดี่ยว 1 เป้า', `×${res.targets}`)}
      ${row('ดาเมจ/ฮิต', 'สเตตัสที่ใช้ × pct × รูน × ของ × การ์ด × คริคาดหวัง (ก่อนป้องกัน)', res.isTick ? `ติ๊ก ×${fmtNum(res.baseDmg)}` : fmtNum(res.expectedHit))}
      ${row('เกราะเป้า', 'ตารางเกราะ × ชนิดดาเมจ (ทุบ/แทง/ฟัน/เวท ×1.25 หรือ ×0.85) · ถ้ามีผลวัดใช้ตัวคูณที่วัดได้', res.targetArmor ? `×${res.armorMult.toFixed(2)} (${res.targetArmor})${res.armorCalib ? ` · แทนตาราง ×${res.baseArmorMult.toFixed(2)}` : ''}` : 'ไม่ระบุ')}
      ${row('ป้องกันเป้า (ประมาณ)', 'DEF% หรือ MDEF% × สเกลจากผลวัด × (1 − เจาะ%) ; คริลดผลป้องกันครึ่งหนึ่ง', `×${res.defMult.toFixed(3)} · คริ ×${res.critDefMult.toFixed(3)}${res.calibDefScale !== 1 ? ` · สเกลวัด ×${res.calibDefScale.toFixed(3)}` : ''}`)}
      ${row('ต่างเลเวล 10+', 'มอนสูงกว่าผู้เล่น 10 Lv ขึ้นไป รับดาเมจ 1/10', res.levelGapMult === 0.1 ? '×0.1' : '—')}
      ${row('ความเร็วตี (AGI)', `1 + ${K.attackSpeedPerAgiPct}% × AGI (เพดาน ×${K.attackSpeedMax}) · ช่วงตีฐาน ${K.attackIntervalBaseSec.toFixed(3)} วิ ÷ ตัวคูณ`, `×${res.attackSpeedMult.toFixed(2)} · ทุก ${res.attackInterval.toFixed(2)} วิ`)}
      ${row('ความแม่น (DEX)', `${K.accuracyBasePct}% + ${K.accuracyPerDexPct}% × DEX (เพดาน 100%)`, `${res.accuracyPct.toFixed(1)}%`)}
      ${row('ตีปกติ + คอมโบ', `ATK × คอมโบเฉลี่ย ${K.comboAvg.toFixed(3)} × คริ × ธาตุ × เกราะ/ป้องกัน × แม่น · เฉพาะเวลาว่างหลังร่าย/คูลดาวน์`, `${fmtNum(res.normalDps)} DPS (${res.normalHitsPerCycle.toFixed(2)} ครั้ง/รอบ)`)}
      ${row('เวลาร่าย', 'เวลาฐาน × (1 − DEX%) × รูน × (1 − ลดร่าย%) × (1 − บัฟเร็ว%) × (1 − ของเร็ว%)', `${res.castTime.toFixed(2)} วิ`)}
      ${row('คูลดาวน์', 'คูลดาวน์ฐาน × รูนเร็ว × บอร์ด/เรลิก × (1 − ของลดคูล)', `${res.cooldown.toFixed(2)} วิ`)}
      ${row('ท่าอื่น', 'บวกเวลาท่าอื่นต่อรอบ (ค่าที่ผู้ใช้ตั้ง)', `${res.otherDelaySec} วิ`)}
      ${row('รอบร่าย', 'max(เวลาร่าย + ท่าอื่น, คูลดาวน์) · สกิลต่อเนื่องใช้รอบที่ยาวกว่าอายุสกิล', `${res.isTick ? res.recastTime.toFixed(2) : res.cycleTime.toFixed(2)} วิ`)}
      ${row('ปฏิกิริยาธาตุ', 'ดาเมจเพิ่ม % ที่ผู้ใช้ตั้ง (ยังไม่มีตัวเลขเกม)', res.reactionMult !== 1 ? `+${res.reactionPct}%` : '—')}
      ${row('สกิลต่อเนื่อง/DoT', 'เป้าโดนทุก X วิ ตามคำอธิบายสกิล × บอร์ดพิษกัดลึก × เรลิกเขี้ยว', res.isTick ? `${res.tickCount} ติ๊ก ×${res.dotMult.toFixed(2)}` : (res.dotDps > 0 ? `${fmtNum(res.dotDps)} DPS` : '—'))}
      ${row('DPS ประมาณ', '(ตีตรง × แม่น + ตีปกติ + DoT) × ตัวคูณฟาร์ม', `${fmtNum(res.dps)}${res.farmFactor !== 1 ? ` (ฟาร์ม ×${res.farmFactor.toFixed(2)})` : ''}`)}
    </div>
    <div class="lab-formula-sec">
      <div class="lab-sim-t">คาลิเบรตจากผลวัดจริง</div>
      ${labCalibHtml()}
    </div>
    <div class="lab-formula-sec">
      <div class="lab-sim-t">บอร์ด / เรลิก (ตัวเลขชัดเจน = ตามข้อความ; อื่นๆ = ค่าประมาณ)</div>
      <div class="lab-detail-note">บอร์ดทะลวง: เจาะเกราะ/ต้านเวท +5%/ขั้น (ครบ 3 ขั้น +30%, เพดาน 50% หรือ 60% เมื่อครบ 3 ขั้น) และแพ้มอนเกราะเนื้อ −10% · บอร์ดล้นรูน: ผลรูน ×1.05/ขั้น (ครบ 3 ขั้น ×1.3) · บอร์ดพิษกัดลึก: DoT +5%/ขั้น (ครบ 3 ขั้น +80%) และดาเมจตีตรง −30% · บอร์ดจังหวะดาบ 3 ขั้น: คูลดาวน์สกิล +20%</div>
      <div class="lab-detail-note">เรลิก: กระดองเก่า −10% ดาเมจ · เขี้ยวแมงป่อง −10% ตีตรง + พิษ +30% · หัวใจพายุ −10% ตีตรง + รูนสายฟ้า +30% (ประมาณ) · แกนน้ำแข็ง −30% ดาเมจไฟ · คำสัญญาเลือด +12% ดาเมจ · เงาคู่ ×1.33 · ตาเหยี่ยว ×0.95 (ประมาณ) · ระฆังสุดท้าย คูลดาวน์ +25% · ผลที่เกี่ยวกับสถานะ/กับดัก/ไฟลามยังไม่คิด</div>
    </div>
    <div class="lab-calc-note muted">ข้อจำกัด: DPS เป็นค่าประมาณแบบร่ายสกิลเดียวต่อเนื่อง คิดรอบร่ายจากคูลดาวน์+ท่าอื่น บัฟชั่วคราวคิดว่ามีผลตลอด · ตีปกติคิดเฉพาะเวลาว่างหลังร่าย/ท่าอื่น/ติ๊กสกิล โดยใช้ช่วงตีฐาน ~0.47 วิ (จากค่าที่เกมแสดง) และคอมโบเฉลี่ย 3 จังหวะ · ความแม่น 88% + 0.15%/DEX ใช้เป็นโอกาสตีโดนโดยไม่คิดหลบของมอน · ค่าประมาณที่ยังไม่ตรงเกม 100%: สูตรลดดาเมจจาก DEF/MDEF, ชนิดดาเมจจากอาวุธ, ปฏิกิริยาธาตุ (ผู้ใช้ใส่ % เอง), ผลบอร์ด/เรลิกบางชนิด และรูปแบบการตีจริง · ใช้เทียบความแรงของบิลด์มากกว่าค่าจริง</div>
  </div>
  ${renderLabConstsEditor()}`;
}

function labCalcSnapshot(lc) {
  try { return JSON.parse(JSON.stringify(lc || {})); } catch (_) { return Object.assign({}, lc || {}); }
}

// A/B compare for calculator builds: store two snapshots and diff their stats.
function renderLabAbTab() {
  const LC = window.LabCalc;
  const lc = state.labCalc || {};
  const ab = state.labAb || { a: null, b: null };
  const curM = labCalcMetricsFor(LC, lc);
  const am = ab.a ? labCalcMetricsFor(LC, ab.a) : null;
  const bm = ab.b ? labCalcMetricsFor(LC, ab.b) : null;
  const snapLabel = (snap) => snap
    ? `${JOBS[snap.jobId] || snap.jobId} Lv${snap.level} · ${snap.weaponName || 'ไม่ใส่อาวุธ'} · ${labSkillLabel(snap.skillId)} · ${snap.runeId ? labRuneLabel(snap.runeId, snap.runeTier) : 'ไม่ใส่รูน'}`
    : 'ยังไม่เก็บ';
  const box = (slot, label, m, snap) => `<div class="lab-ab-slot${snap ? ' is-set' : ''}">
      <div class="lab-ab-hd"><b>${label}</b><span class="lab-chip">${snap ? `DPS ${fmtNum(m.res.dps)}` : 'ว่าง'}</span></div>
      <div class="muted lab-ab-desc">${esc(snapLabel(snap))}</div>
      <div class="lab-ab-actions">
        <button class="btn small" type="button" data-lab-action="abSet" data-slot="${slot}">${snap ? 'แทนด้วยบิลด์ปัจจุบัน' : 'เก็บบิลด์ปัจจุบัน'}</button>
        ${snap ? `<button class="btn small" type="button" data-lab-action="abUse" data-slot="${slot}">ใช้บิลด์นี้</button>` : ''}
      </div>
    </div>`;
  let cmpHtml = '<div class="muted lab-ab-hint">เก็บบิลด์ปัจจุบันเป็น A แล้วเปลี่ยนของ/สกิล/สเตตัสในหน้า “บิลด์ &amp; DPS” · จากนั้นเก็บเป็น B เพื่อดูว่าแรงขึ้นเท่าไร</div>';
  if (ab.a && ab.b) {
    const changes = [];
    const push = (label, av, bv) => { if (String(av ?? '') !== String(bv ?? '')) changes.push([label, String(av || '—'), String(bv || '—')]); };
    const statKeys = ['str', 'agi', 'vit', 'int', 'dex', 'luk'];
    const statsChanged = statKeys.filter((key) => Number(ab.a[key]) !== Number(ab.b[key]));
    if (statsChanged.length) push('สเตตัส', statsChanged.map((key) => `${key.toUpperCase()} ${ab.a[key]}`).join(' / '), statsChanged.map((key) => `${key.toUpperCase()} ${ab.b[key]}`).join(' / '));
    if (Number(ab.a.level) !== Number(ab.b.level)) push('เลเวล', ab.a.level, ab.b.level);
    if (ab.a.jobId !== ab.b.jobId) push('อาชีพ', JOBS[ab.a.jobId] || ab.a.jobId, JOBS[ab.b.jobId] || ab.b.jobId);
    if (ab.a.weaponName !== ab.b.weaponName) push('อาวุธ', ab.a.weaponName || 'ไม่ใส่', ab.b.weaponName || 'ไม่ใส่');
    const nameOf = (id) => { const it = id ? LC.findItemById(id) : null; return it ? it.n : 'ไม่ใส่'; };
    const slots = new Set([...Object.keys(ab.a.gear || {}), ...Object.keys(ab.b.gear || {})]);
    for (const sl of slots) {
      const ia = (ab.a.gear || {})[sl];
      const ib = (ab.b.gear || {})[sl];
      if (ia !== ib) push(LC.SLOT_LABELS[sl] || sl, nameOf(ia), nameOf(ib));
    }
    if (ab.a.skillId !== ab.b.skillId) push('สกิลหลัก', labSkillLabel(ab.a.skillId), labSkillLabel(ab.b.skillId));
    if (ab.a.runeId !== ab.b.runeId || (ab.a.runeId && Number(ab.a.runeTier) !== Number(ab.b.runeTier))) {
      push('รูน', ab.a.runeId ? labRuneLabel(ab.a.runeId, ab.a.runeTier) : 'ไม่ใส่', ab.b.runeId ? labRuneLabel(ab.b.runeId, ab.b.runeTier) : 'ไม่ใส่');
    }
    const cardMap = labCardMap();
    const names = (ids) => (ids || []).map((id) => (cardMap[id] && cardMap[id].n) || id).join(', ') || 'ไม่ใส่';
    const ca = names(ab.a.cardIds);
    const cb = names(ab.b.cardIds);
    if (ca !== cb) push('การ์ด', ca, cb);
    const fmt1 = (v) => Math.round((Number(v) || 0) * 10) / 10;
    const row = (label, a2, b2, mode) => {
      const na = Number(a2) || 0;
      const nb = Number(b2) || 0;
      const d = nb - na;
      const dpct = na !== 0 ? (d / na) * 100 : 0;
      const rcls = Math.abs(dpct) < 0.05 ? '' : (d > 0 ? 'is-up' : 'is-down');
      const sign = d > 0 ? '+' : (d < 0 ? '−' : '');
      let diffTxt = '—';
      if (Math.abs(d) >= 0.05) {
        if (mode === 'sec') diffTxt = `${sign}${Math.abs(d).toFixed(2)} วิ`;
        else if (mode === 'x') diffTxt = `${sign}${Math.abs(d).toFixed(2)}`;
        else if (mode === 'pp') diffTxt = `${sign}${Math.abs(d).toFixed(1)}%`;
        else diffTxt = `${sign}${fmt1(Math.abs(d)).toLocaleString('en-US')}${na ? ` (${dpct > 0 ? '+' : '−'}${Math.abs(dpct).toFixed(1)}%)` : ''}`;
      }
      return `<tr><td>${esc(label)}</td><td>${esc(fmt1(na).toLocaleString('en-US'))}</td><td>${esc(fmt1(nb).toLocaleString('en-US'))}</td><td class="lab-sim-delta ${rcls}">${esc(diffTxt)}</td></tr>`;
    };
    const dpsPct = am.dps > 0 ? (bm.dps / am.dps - 1) * 100 : 0;
    const cls = dpsPct > 0.05 ? 'is-up' : (dpsPct < -0.05 ? 'is-down' : '');
    cmpHtml = `<div class="lab-cmp">
      <div class="lab-cmp-top">
        <div class="lab-cmp-box"><span class="lab-k">DPS ประมาณ A</span><b>${fmtNum(am.dps)}</b><span class="muted">บิลด์ A</span></div>
        <span class="lab-cmp-arrow">→</span>
        <div class="lab-cmp-box ${cls}"><span class="lab-k">DPS ประมาณ B</span><b>${fmtNum(bm.dps)}</b><span class="lab-cmp-pct ${cls}">${dpsPct >= 0 ? '+' : ''}${dpsPct.toFixed(1)}%</span></div>
      </div>
      <div class="lab-sim-sec"><div class="lab-sim-t">สิ่งที่ต่าง (${changes.length})</div>${changes.length ? changes.map((c) => `<div class="lab-sim-change"><span class="lab-k">${esc(c[0])}</span><span>${esc(c[1])} → <b>${esc(c[2])}</b></span></div>`).join('') : '<div class="muted">บิลด์เหมือนกันทุกค่า</div>'}</div>
      <table class="lab-sim-table">
        <thead><tr><th>ค่า</th><th>A</th><th>B</th><th>ต่าง</th></tr></thead>
        <tbody>
          ${row('ATK', am.stats.atk, bm.stats.atk)}
          ${row('MATK', am.stats.matk, bm.stats.matk)}
          ${row('Crit %', am.res.critRate, bm.res.critRate, 'pp')}
          ${row('Crit แรง ×', am.res.critMult, bm.res.critMult, 'x')}
          ${row('เวลาร่าย (วิ)', am.res.castTime, bm.res.castTime, 'sec')}
          ${row('ดาเมจ/ฮิต', am.res.expectedHit, bm.res.expectedHit)}
          ${row('DPS ประมาณ', am.dps, bm.dps)}
        </tbody>
      </table>
    </div>`;
  }
  return `<div class="card">
    <div class="card-hd"><span>เทียบ A / B</span><span class="muted">บิลด์ปัจจุบัน DPS ประมาณ ${fmtNum(curM.dps)}</span></div>
    <div class="lab-ab-grid">${box('a', 'A', am, ab.a)}${box('b', 'B', bm, ab.b)}</div>
    <div class="lab-calc-row lab-ab-tools">
      <button class="btn small accent-btn" type="button" data-lab-action="abSet" data-slot="a">เก็บปัจจุบันเป็น A</button>
      <button class="btn small accent-btn" type="button" data-lab-action="abSet" data-slot="b">เก็บปัจจุบันเป็น B</button>
      <button class="btn small" type="button" data-lab-action="abSwap"${ab.a && ab.b ? '' : ' disabled'}>สลับ A ↔ B</button>
      <button class="btn small" type="button" data-lab-action="abClear"${ab.a || ab.b ? '' : ' disabled'}>ล้าง A/B</button>
    </div>
    ${cmpHtml}
  </div>`;
}

function labSkillId(sk) {
  if (!sk) return '';
  if (sk.id && SKILLS[sk.id]) return sk.id;
  const name = String(sk.name || '');
  if (!name) return '';
  return Object.keys(SKILLS).find((id) => SKILLS[id] && SKILLS[id].n === name) || '';
}

function renderLabRuneTab() {
  const LC = window.LabCalc;
  const lc = state.labCalc || {};
  const raw = labRawBuild(lc);
  const build = labEffectiveBuild(LC, lc, raw);
  const sumSkills = (state.summary && state.summary.skills) || [];
  const eqSkills = sumSkills
    .filter((sk) => sk && ((sk.equippedRunes || []).length || Number(sk.totalDmg) > 0))
    .sort((a, b) => Number(b.sharePct || 0) - Number(a.sharePct || 0))
    .slice(0, 8);
  const nowHtml = eqSkills.filter((sk) => (sk.equippedRunes || []).length).map((sk) => `<div class="lab-rune-now">
      <div class="lab-rune-now-skill">${skillIcon({ id: sk.id }, 20)} <b>${esc(sk.name || sk.id)}</b> <span class="muted">${Number(sk.sharePct || 0).toFixed(1)}% · ${fmtNum(Number(sk.dps) || 0)} DPS</span></div>
      <div class="lab-rune-now-runes">${sk.equippedRunes.map((r) => `<span class="lab-rune-now-rune">${runeIcon(r, r.tier, 16)} ${esc(r.name || runeName(r))} <span class="lab-rune-tier">T${Math.max(1, Number(r.tier) || 1)}</span></span>`).join(' ')}</div>
    </div>`).join('') || '<div class="muted">ยังไม่พบรูนในเทเลเมทรี — ตั้งรูนในแท็บ บิลด์ & DPS เพื่อเทียบ</div>';

  const advHtml = eqSkills.map((sk) => {
    const sid = labSkillId(sk);
    const meta = sid ? SKILLS[sid] : null;
    if (!meta || !meta.active || !/%/.test(meta.d || '')) return '';
    const eq = (sk.equippedRunes || [])[0];
    const advice = LC.runeAdviceForSkill(build, sid, eq);
    if (!advice || !advice.best) return '';
    const curKind = advice.currentRuneId;
    const curTier = advice.currentTier;
    const best = advice.best;
    const isBest = curKind === best.runeId && curTier === best.tier;
    const curLabel = eq ? `${runeName(eq)} T${curTier + 1}` : 'ไม่ใส่';
    const action = isBest ? '<span class="lab-chip is-current">รูนนี้ดีที่สุดแล้ว</span>'
      : `<span class="lab-chip">แนะนำ: ${esc(best.name)} T${best.tier + 1} <b class="${best.gainPct >= 0 ? 'up' : 'down'}">${best.gainPct >= 0 ? '+' : ''}${best.gainPct.toFixed(1)}%</b></span><button class="btn lab-rune-use" type="button" data-lab-action="useRune" data-skill="${esc(sid)}" data-rune="${esc(best.runeId)}" data-tier="${best.tier}">ใช้</button>`;
    return `<div class="lab-rune-adv">
      <div class="lab-rune-adv-hd">${esc(sk.name || sid)} <span class="muted">${Number(sk.sharePct || 0).toFixed(1)}% · ${fmtNum(Number(sk.dps) || 0)} DPS</span></div>
      <div class="lab-rune-adv-body"><span class="lab-chip">ตอนนี้: ${esc(curLabel)}</span>${action}</div>
      <div class="muted lab-rune-adv-text">${esc(best.text)}</div>
    </div>`;
  }).join('') || '<div class="muted">ไม่พบสกิลที่ใช้รูนได้ในเทเลเมทรี</div>';

  const selSkillId = build.skillId;
  const selSk = sumSkills.find((sk) => labSkillId(sk) === selSkillId);
  const selEq = selSk && (selSk.equippedRunes || [])[0];
  const eqRuneId = selEq && RUNES[selEq.kind] ? selEq.kind : '';
  const eqTier = eqRuneId ? Math.max(0, Math.min(2, (Number(selEq.tier) || 1) - 1)) : 0;
  const baseRuneId = eqRuneId || lc.runeId || '';
  const baseTier = eqRuneId ? eqTier : Math.max(0, Number(lc.runeTier) || 0);
  const bTable = Object.assign({}, build, { runeId: baseRuneId, runeTier: baseTier });
  const runeList = LC.compareRunes(bTable, 8, selSkillId);
  const curRune = baseRuneId ? RUNES[baseRuneId] : null;
  const curRuneLabel = curRune ? `${curRune.n || baseRuneId} T${Math.min(2, baseTier) + 1}${eqRuneId ? ' (ในเกม)' : ' ( เครื่องคิด)'}` : 'ไม่ใส่';
  const skillName = (SKILLS[selSkillId] && SKILLS[selSkillId].n) || selSkillId || '—';
  const maxDps = runeList.length ? runeList[0].dps : 1;
  const runeRows = runeList.map((r) => {
    const isEq = eqRuneId === r.runeId && eqTier === r.tier;
    const isCalc = lc.runeId === r.runeId && (Number(lc.runeTier) || 0) === r.tier;
    return `<div class="lab-rune-row${isEq || isCalc ? ' is-current' : ''}">
      <div class="lab-rune-main"><b>${esc(r.name)}</b> <span class="lab-rune-tier">T${r.tier + 1}</span>${isEq ? ' <span class="lab-rune-badge">ใช้อยู่</span>' : (isCalc ? ' <span class="lab-rune-badge">ในเครื่องคิด</span>' : '')}<div class="muted">${esc(r.text)}</div></div>
      <div class="lab-rune-bar"><span style="width:${Math.max(4, Math.round((r.dps / maxDps) * 100))}%"></span></div>
      <div class="lab-rune-val"><b>${fmtNum(r.dps)}</b><small class="${r.gainPct >= 0 ? 'up' : 'down'}">${isEq ? 'ปัจจุบัน' : `${r.gainPct >= 0 ? '+' : ''}${r.gainPct.toFixed(1)}%`}</small></div>
    </div>`;
  }).join('') || '<div class="muted">ไม่มีรูนที่เข้ากับสกิลนี้</div>';

  return `
    <div class="card lab-runes">
      <div class="card-hd"><span>รูนที่ติดอยู่ตอนนี้</span><span class="muted">ตามสกิลจากเทเลเมทรีของจอนี้</span></div>
      <div class="lab-rune-now-wrap">${nowHtml}</div>
    </div>
    <div class="card lab-runes">
      <div class="card-hd"><span>แนะนำรูนต่อสกิล</span><span class="muted">เทียบกับรูนที่ติดอยู่ · % ต่อ DPS ของสกิลนั้น</span></div>
      <div class="lab-rune-adv-wrap">${advHtml}</div>
    </div>
    <div class="card lab-runes">
      <div class="card-hd"><span>เปลี่ยนรูนแล้วได้เท่าไหร่</span><span class="muted">สกิล ${esc(skillName)} · รูนในเกม ${esc(curRuneLabel)} · % เทียบกับรูนที่ติดอยู่จริง</span></div>
      <div class="lab-rune-list">${runeRows}</div>
    </div>`;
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

  const notice = $('farmNotice');
  if (notice) {
    if (!s) notice.textContent = '\u0e22\u0e31\u0e07\u0e44\u0e21\u0e48\u0e21\u0e35\u0e02\u0e49\u0e2d\u0e21\u0e39\u0e25\u0e40\u0e01\u0e21 \u2014 \u0e40\u0e1b\u0e34\u0e14\u0e40\u0e01\u0e47\u0e1a\u0e02\u0e49\u0e2d\u0e21\u0e39\u0e25\u0e41\u0e17\u0e47\u0e1a\u0e40\u0e01\u0e21 (\u0e01\u0e14 \u25b6 \u0e40\u0e1b\u0e34\u0e14) \u0e40\u0e1e\u0e37\u0e48\u0e2d\u0e14\u0e36\u0e07 \u0e41\u0e21\u0e1e/\u0e19\u0e49\u0e33\u0e2b\u0e19\u0e31\u0e01/Gold \u0e2d\u0e31\u0e15\u0e42\u0e19\u0e21\u0e31\u0e15\u0e34';
    else if (!f.running) notice.textContent = '\u0e23\u0e2d\u0e2d\u0e31\u0e15\u0e42\u0e19\u0e21\u0e31\u0e15\u0e34 \u2014 \u0e08\u0e30\u0e40\u0e23\u0e34\u0e48\u0e21\u0e08\u0e31\u0e1a\u0e40\u0e27\u0e25\u0e32\u0e2d\u0e31\u0e15\u0e42\u0e19\u0e21\u0e31\u0e15\u0e34\u0e40\u0e21\u0e37\u0e48\u0e2d\u0e21\u0e35\u0e01\u0e32\u0e23\u0e17\u0e33\u0e14\u0e32\u0e40\u0e21\u0e08 \u00b7 \u0e15\u0e31\u0e14\u0e23\u0e2d\u0e1a\u0e2d\u0e31\u0e15\u0e42\u0e19\u0e21\u0e31\u0e15\u0e34\u0e40\u0e21\u0e37\u0e48\u0e2d\u0e02\u0e32\u0e22\u0e02\u0e2d\u0e07';
    else notice.textContent = '\u0e01\u0e33\u0e25\u0e31\u0e07\u0e1f\u0e32\u0e23\u0e4c\u0e21\u2026 \u0e02\u0e32\u0e22\u0e02\u0e2d\u0e07\u0e40\u0e1e\u0e37\u0e48\u0e2d\u0e15\u0e31\u0e14\u0e23\u0e2d\u0e1a\u0e2d\u0e31\u0e15\u0e42\u0e19\u0e21\u0e31\u0e15\u0e34 \u00b7 \u0e40\u0e23\u0e34\u0e48\u0e21\u0e23\u0e2d\u0e1a\u0e43\u0e2b\u0e21\u0e48\u0e40\u0e21\u0e37\u0e48\u0e2d\u0e21\u0e35\u0e01\u0e32\u0e23\u0e17\u0e33\u0e14\u0e32\u0e40\u0e21\u0e08\u0e43\u0e2b\u0e21\u0e48';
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
    const statusTxt = l.cleared ? 'เคลียร์' : `ค้าง ${l.afterWeight - l.startWeight}%`;
    const bestTxt = i === bestIdx ? 'ดีที่สุด · ' : '';
    html += `<td><div class="farm-map">${esc(l.map)}</div><div class="farm-sub">${bestTxt}${statusTxt}</div></td>`;
    html += `<td class="num" title="เริ่ม ${l.startWeight}% · ขาย ${l.sellWeight}% · หลังขาย ${l.afterWeight}%">${l.startWeight}→${l.sellWeight}<span class="farm-sub">หลัง ${l.afterWeight}</span></td>`;
    html += `<td class="num">${l.farmed}%</td>`;
    html += `<td class="num">${fmtNum(l.goldGained)}</td>`;
    html += `<td class="num">${(Math.round(l.minutes*100)/100)}</td>`;
    html += `<td class="num">${(Math.round(l.gph*100)/100)}</td>`;
    let diffHtml = '<span class="muted">— (รอบแรก)</span>';
    if (prev) {
      const goldDiff = l.goldGained - prev.goldGained;
      const gphDiff = l.gph - prev.gph;
      diffHtml = `<span class="${goldDiff>=0?'delta-pos':'delta-neg'}">${goldDiff>=0?'+':''}${fmtNum(goldDiff)}</span> <span class="muted">Gold</span><span class="farm-sub ${gphDiff>=0?'delta-pos':'delta-neg'}">${gphDiff>=0?'+':''}${(Math.round(gphDiff*100)/100)} /ชม.</span>`;
    }
    html += `<td class="farm-diff">${diffHtml}</td>`;
    tr.innerHTML = html;
    tbody.append(tr);
  });

  // 10-min aggregation table
  const ten = f.tenMin || { laps: [] };
  const tenLaps = (ten.laps || []).map(farmCalcLap);
  const tenStatusEl = $('farmTenStatus');
  if (tenStatusEl) {
    const cur = ten.current;
    if (!f.running || !cur) {
      tenStatusEl.innerHTML = `<div class="muted">สถานะ: <b>รอเริ่มนับ</b> · จะเริ่มเมื่อมีการทำดาเมจ · รอบที่บันทึกแล้ว: ${tenLaps.length}</div>`;
    } else {
      const elapsedSec = Math.max(0, Math.floor((Date.now() - (cur.startTime || Date.now())) / 1000));
      const em = String(Math.floor(elapsedSec / 60)).padStart(2, '0');
      const es = String(elapsedSec % 60).padStart(2, '0');
      const remaining = Math.max(0, 10 * 60 - elapsedSec);
      const rm = String(Math.floor(remaining / 60)).padStart(2, '0');
      const rs = String(remaining % 60).padStart(2, '0');
      tenStatusEl.innerHTML = `<div class="mini-grid">
        <div class="mini-box"><div class="k">สถานะ</div><div class="v">กำลังนับ</div></div>
        <div class="mini-box"><div class="k">รอบปัจจุบัน</div><div class="v">${cur.lapNumber}</div></div>
        <div class="mini-box"><div class="k">แมพ</div><div class="v">${esc(cur.map || '—')}</div></div>
        <div class="mini-box"><div class="k">เวลาที่ผ่าน</div><div class="v">${em}:${es}</div></div>
        <div class="mini-box"><div class="k">เหลืออีก</div><div class="v">${rm}:${rs}</div></div>
        <div class="mini-box"><div class="k">รอบที่บันทึก</div><div class="v">${tenLaps.length}</div></div>
      </div>`;
    }
  }
  const tenSummaryEl = $('farmTenSummary');
  if (tenSummaryEl) {
    if (tenLaps.length === 0) {
      tenSummaryEl.innerHTML = '<div class="muted">ยังไม่มีรอบ 10 นาที</div>';
    } else {
      const totalGold = tenLaps.reduce((s,c)=>s+c.goldGained,0);
      const totalMin = tenLaps.reduce((s,c)=>s+c.minutes,0);
      const avgGph = totalMin ? (totalGold/totalMin)*60 : 0;
      const best = tenLaps.reduce((a,b)=> b.gph > a.gph ? b : a, tenLaps[0]);
      const stats = [
        { label: 'จำนวนรอบ 10 นาที', value: tenLaps.length },
        { label: 'Gold รวม', value: fmtNum(totalGold) },
        { label: 'เวลา รวม (นาที)', value: (Math.round(totalMin*100)/100) },
        { label: 'เฉลี่ย Gold/ชม.', value: (Math.round(avgGph*100)/100) },
        { label: 'ดีที่สุด', value: best.map + ' (รอบ ' + best.lapNumber + ')' },
      ];
      tenSummaryEl.innerHTML = stats.map(s=>`<div class="mini-box"><div class="k">${esc(s.label)}</div><div class="v">${esc(String(s.value))}</div></div>`).join('');
    }
  }
  const tenTbody = $('farmTenTbody');
  const tenEmpty = $('farmTenEmpty');
  if (tenTbody) {
    tenTbody.innerHTML = '';
    if (tenLaps.length === 0) {
      if (tenEmpty) tenEmpty.style.display = '';
    } else {
      if (tenEmpty) tenEmpty.style.display = 'none';
      let bestIdx = -1, bestVal = -Infinity;
      tenLaps.forEach((l,i)=>{ if (l.gph > bestVal) { bestVal = l.gph; bestIdx = i; } });
      tenLaps.forEach((l, i) => {
        const prev = i > 0 ? tenLaps[i-1] : null;
        const tr = document.createElement('tr');
        if (i === bestIdx) tr.classList.add('best-row');
        let html = '';
        html += `<td class="num">${l.lapNumber}</td>`;
        html += `<td><div class="farm-map">${esc(l.map)}</div>${i===bestIdx ? '<div class="farm-sub">ดีที่สุด</div>' : ''}</td>`;
        html += `<td class="num">${(Math.round(l.minutes*100)/100)}</td>`;
        const goldDiff = prev ? l.goldGained - prev.goldGained : null;
        const gphDiff = prev ? l.gph - prev.gph : null;
        const diffSub = (d, text) => d == null
          ? '<span class="farm-sub muted">—</span>'
          : `<span class="farm-sub ${d>=0?'delta-pos':'delta-neg'}">${d>=0?'+':''}${text}</span>`;
        html += `<td class="num">${fmtNum(l.goldGained)}${diffSub(goldDiff, fmtNum(goldDiff))}</td>`;
        html += `<td class="num">${(Math.round(l.gph*100)/100)}${diffSub(gphDiff, (Math.round(gphDiff*100)/100))}</td>`;
        tr.innerHTML = html;
        tenTbody.append(tr);
      });
    }
  }
}

const _farmBtnClear = $('farmBtnClear');
if (_farmBtnClear) _farmBtnClear.addEventListener('click', () => {
  if (!confirm('\u0e25\u0e49\u0e32\u0e07\u0e1b\u0e23\u0e30\u0e27\u0e31\u0e15\u0e34\u0e17\u0e31\u0e49\u0e07\u0e2b\u0e21\u0e14?')) return;
  try { localStorage.removeItem(FARM_STORAGE_KEY); } catch(e){}
  send({ cmd: 'farmClear' });
});
const _farmTenBtnClear = $('farmTenBtnClear');
if (_farmTenBtnClear) _farmTenBtnClear.addEventListener('click', () => {
  if (!confirm('\u0e25\u0e49\u0e32\u0e07\u0e1b\u0e23\u0e30\u0e27\u0e31\u0e15\u0e34 10 \u0e19\u0e32\u0e17\u0e35\u0e17\u0e31\u0e49\u0e07\u0e2b\u0e21\u0e14?')) return;
  send({ cmd: 'farmClearTen' });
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

updateCombatView();
connect();
