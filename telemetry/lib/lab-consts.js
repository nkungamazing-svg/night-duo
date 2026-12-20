'use strict';

// Editable formula constants for the lab. Values live in local storage only; each override keeps source and date.
const CONST_VERSION = 1;
const DEFAULT_DATE = '2026-12-19';
const DEFAULT_SOURCE = 'ค่าเริ่มต้น (สูตรเดิมใน lab-calc)';

const CONST_DEFS = [
  { key: 'statCapBase', group: 'stat', label: 'เพดานสเตตัส: ค่าตั้งต้น', def: 30, min: 0, max: 200, step: '0.1', note: 'เพดาน = ค่านี้ + ต่อเลเวล × Lv (ไม่เกินค่าสูงสุด)' },
  { key: 'statCapPerLevel', group: 'stat', label: 'เพดานสเตตัส: ต่อเลเวล', def: 0.55, min: 0, max: 5, step: '0.01', note: 'ค่าที่เกินเพดานได้ผลตามสัดส่วนด้านล่าง' },
  { key: 'statCapMax', group: 'stat', label: 'เพดานสเตตัส: สูงสุด', def: 80, min: 1, max: 200, step: '1', note: '' },
  { key: 'overCapEffect', group: 'stat', label: 'ส่วนที่เกินเพดานได้ผล', def: 0.4, min: 0, max: 1, step: '0.01', note: '0.4 = 40%' },
  { key: 'atkPerStat', group: 'stat', label: 'ATK ต่อ STR 1 แต้ม', def: 1.6, min: 0, max: 20, step: '0.01', note: '' },
  { key: 'atkPerLevel', group: 'stat', label: 'ATK / MATK ต่อเลเวล', def: 0.6, min: 0, max: 10, step: '0.01', note: '' },
  { key: 'matkPerStat', group: 'stat', label: 'MATK ต่อ INT 1 แต้ม', def: 1.6, min: 0, max: 20, step: '0.01', note: '' },
  { key: 'critRateBasePct', group: 'stat', label: 'คริติคอลตั้งต้น %', def: 1, min: 0, max: 100, step: '0.1', note: '' },
  { key: 'critPctPerLuk', group: 'stat', label: 'คริติคอล % ต่อ LUK 1 แต้ม', def: 0.3, min: 0, max: 10, step: '0.01', note: 'เพดานรวม 100%' },
  { key: 'critBase', group: 'stat', label: 'ตัวคูณคริตั้งต้น', def: 1.4, min: 0, max: 20, step: '0.01', note: '' },
  { key: 'critBonusPerLukPct', group: 'stat', label: 'ตัวคูณคริเพิ่มต่อ LUK 1 แต้ม (%)', def: 0.4, min: 0, max: 10, step: '0.01', note: 'รวมค่าอื่นแล้วเพดาน +100%' },
  { key: 'critBonusCapPct', group: 'stat', label: 'เพดานโบนัสตัวคูณคริ (%)', def: 100, min: 0, max: 500, step: '1', note: '' },
  { key: 'castRedPerDexPct', group: 'stat', label: 'ลดเวลาร่ายต่อ DEX 1 แต้ม (%)', def: 0.6, min: 0, max: 10, step: '0.01', note: '' },
  { key: 'castRedCapPct', group: 'stat', label: 'เพดานลดเวลาร่ายจาก DEX (%)', def: 50, min: 0, max: 100, step: '1', note: '' },
  { key: 'dmgRedPerVitPct', group: 'stat', label: 'ลดดาเมจต่อ VIT 1 แต้ม (%)', def: 0.2, min: 0, max: 10, step: '0.01', note: '' },
  { key: 'dmgRedCapPct', group: 'stat', label: 'เพดานลดดาเมจจาก VIT (%)', def: 30, min: 0, max: 100, step: '1', note: '' },
  { key: 'accuracyBasePct', group: 'attack', label: 'ความแม่นตั้งต้น (%)', def: 88, min: 0, max: 100, step: '0.1', note: 'ใช้เป็นโอกาสตีโดน' },
  { key: 'accuracyPerDexPct', group: 'attack', label: 'ความแม่นเพิ่มต่อ DEX 1 แต้ม (%)', def: 0.15, min: 0, max: 10, step: '0.01', note: '' },
  { key: 'attackIntervalBaseSec', group: 'attack', label: 'ช่วงตีปกติฐาน (วินาที)', def: 0.4666667, min: 0.05, max: 5, step: '0.01', note: 'ค่าประมาณจากค่าความเร็วตีที่เกมแสดง (70/150)' },
  { key: 'attackSpeedPerAgiPct', group: 'attack', label: 'ความเร็วตีเพิ่มต่อ AGI 1 แต้ม (%)', def: 0.5, min: 0, max: 10, step: '0.01', note: '' },
  { key: 'attackSpeedMax', group: 'attack', label: 'เพดานตัวคูณความเร็วตี', def: 1.5, min: 1, max: 10, step: '0.01', note: '' },
  { key: 'comboAvg', group: 'attack', label: 'ค่าเฉลี่ยคอมโบตีปกติ', def: (1 + 1.15 + 1.8) / 3, min: 0.1, max: 10, step: '0.01', note: 'เฉลี่ยจาก 3 จังหวะ ×1, ×1.15, ×1.8' },
  { key: 'critDefFactor', group: 'attack', label: 'คริทะลุผลป้องกัน (สัดส่วน)', def: 0.5, min: 0, max: 1, step: '0.01', note: '0.5 = คริลดผลป้องกันเหลือครึ่งหนึ่ง' },
].map((d) => Object.assign({ source: DEFAULT_SOURCE, date: DEFAULT_DATE }, d));

const DEF_BY_KEY = {};
for (const d of CONST_DEFS) DEF_BY_KEY[d.key] = d;

function finite(v) { return typeof v === 'number' && Number.isFinite(v); }
function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
function emptyStore() { return { version: CONST_VERSION, overrides: {} }; }
function isDate(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

function sanitizeLabConsts(saved) {
  const out = emptyStore();
  if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return out;
  const src = saved.overrides && typeof saved.overrides === 'object' && !Array.isArray(saved.overrides) ? saved.overrides : {};
  for (const key of Object.keys(src)) {
    const def = DEF_BY_KEY[key];
    const rec = src[key];
    if (!def || !rec || typeof rec !== 'object') continue;
    if (!finite(rec.value)) continue;
    const value = clamp(rec.value, def.min, def.max);
    const source = typeof rec.source === 'string' ? rec.source.slice(0, 120) : def.source;
    const date = isDate(rec.date) ? rec.date : def.date;
    if (value === def.def && source === def.source && date === def.date) continue;
    out.overrides[key] = { value, source, date };
  }
  return out;
}

function records(labConsts) {
  const safe = sanitizeLabConsts(labConsts);
  const out = {};
  for (const def of CONST_DEFS) {
    const ov = safe.overrides[def.key];
    out[def.key] = ov ? { value: ov.value, source: ov.source, date: ov.date, overridden: true } : { value: def.def, source: def.source, date: def.date, overridden: false };
  }
  return out;
}

function resolveConsts(labConsts) {
  const out = {};
  const raw = labConsts && typeof labConsts === 'object' && !Array.isArray(labConsts) ? (labConsts.overrides || {}) : {};
  for (const def of CONST_DEFS) {
    const rec = raw[def.key];
    out[def.key] = rec && typeof rec === 'object' && finite(rec.value) ? clamp(rec.value, def.min, def.max) : def.def;
  }
  return out;
}

function updateConst(labConsts, key, patch) {
  const def = DEF_BY_KEY[key];
  if (!def) return { ok: false, error: 'ไม่รู้จักค่าคงที่นี้' };
  const cur = records(labConsts)[key];
  const p = patch && typeof patch === 'object' ? patch : {};
  let value = cur.value;
  if (p.value !== undefined) {
    if (!finite(p.value)) return { ok: false, error: 'ค่าต้องเป็นตัวเลขที่ถูกต้อง' };
    value = clamp(p.value, def.min, def.max);
  }
  let source = cur.source;
  if (p.source !== undefined) {
    if (typeof p.source !== 'string') return { ok: false, error: 'ที่มาต้องเป็นข้อความ' };
    source = p.source.trim().slice(0, 120);
  }
  let date = cur.date;
  if (p.date !== undefined) {
    if (typeof p.date !== 'string' || !isDate(p.date)) return { ok: false, error: 'วันที่ต้องเป็นรูปแบบ YYYY-MM-DD' };
    date = p.date;
  }
  const next = sanitizeLabConsts(labConsts);
  if (value === def.def && source === def.source && date === def.date) delete next.overrides[key];
  else next.overrides[key] = { value, source, date };
  return { ok: true, consts: next, value, clamped: value !== (p.value === undefined ? cur.value : p.value) };
}

function resetConst(labConsts, key) {
  const next = sanitizeLabConsts(labConsts);
  if (DEF_BY_KEY[key]) delete next.overrides[key];
  return next;
}

function resetAllConsts() {
  return emptyStore();
}

const LabConsts = {
  CONST_VERSION, CONST_DEFS, DEFAULT_SOURCE, DEFAULT_DATE,
  sanitizeLabConsts, records, resolveConsts, updateConst, resetConst, resetAllConsts,
};

if (typeof globalThis !== 'undefined') globalThis.LabConsts = LabConsts;
export { CONST_VERSION, CONST_DEFS, DEFAULT_SOURCE, DEFAULT_DATE, sanitizeLabConsts, records, resolveConsts, updateConst, resetConst, resetAllConsts };
export default LabConsts;
