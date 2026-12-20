'use strict';

import LabFarm from './lab-farm.js';
import LabConsts from './lab-consts.js';

// Persistence helpers for the in-app lab: validate stored/imported data so bad JSON cannot break the UI.
const MEASURE_TYPE_IDS = ['def', 'delay', 'reaction', 'armor'];
const APPLIED_TYPES = ['def', 'delay', 'reaction', 'armor', 'farm'];
const ARMOR_KEYS = ['heavy', 'spirit', 'hide', 'flesh'];
const DMG_TYPES = ['blunt', 'pierce', 'slash', 'magic'];
const GEAR_SLOTS = ['weapon', 'shield', 'hat', 'glasses', 'top', 'robe', 'pants', 'cape', 'acc'];
const NUM_LIMITS = {
  level: [1, 100], str: [0, 9999], agi: [0, 9999], vit: [0, 9999], int: [0, 9999], dex: [0, 9999], luk: [0, 9999],
  skillLv: [1, 20], runeTier: [0, 3], jobLv: [0, 50], weaponAtk: [0, 99999], weaponMatk: [0, 99999],
  critDmgPct: [0, 500], castRedPct: [0, 90], buffAtkPct: [0, 500], buffMatkPct: [0, 500], buffCastPct: [0, 90], buffCritPct: [0, 500], buffCritDmgPct: [0, 500],
  targetDefPct: [0, 90], targetMdefPct: [0, 90], targetLv: [0, 100], piercePct: [0, 100], otherDelaySec: [0, 60], reactionPct: [0, 500],
};

function finite(v) { return typeof v === 'number' && Number.isFinite(v); }
function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

function defaultCalib() {
  return { defPhysScale: 1, defMagicScale: 1, armorOverrides: {}, farmByJob: {}, farmByBuild: {}, applied: [] };
}

function sanitizeCalib(saved) {
  const out = defaultCalib();
  if (!saved || typeof saved !== 'object') return out;
  for (const key of ['defPhysScale', 'defMagicScale']) {
    if (finite(saved[key])) out[key] = clamp(saved[key], 0.1, 10);
  }
  if (saved.armorOverrides && typeof saved.armorOverrides === 'object' && !Array.isArray(saved.armorOverrides)) {
    for (const key of Object.keys(saved.armorOverrides)) {
      const [armor, dmg] = key.split('|');
      const n = saved.armorOverrides[key];
      if (ARMOR_KEYS.includes(armor) && DMG_TYPES.includes(dmg) && finite(n) && n > 0) {
        out.armorOverrides[key] = clamp(n, 0.1, 5);
      }
    }
  }
  out.farmByJob = LabFarm.pruneFarmFactors(saved.farmByJob);
  out.farmByBuild = LabFarm.pruneFarmFactors(saved.farmByBuild);
  if (Array.isArray(saved.applied)) {
    out.applied = saved.applied
      .filter((a) => a && typeof a === 'object' && typeof a.label === 'string' && a.label)
      .map((a) => ({ type: APPLIED_TYPES.includes(a.type) ? a.type : 'def', label: a.label.slice(0, 120), at: finite(a.at) ? a.at : 0 }))
      .slice(0, 8);
  }
  return out;
}

function sanitizeLabCalc(saved, base) {
  const out = Object.assign({}, base);
  if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return out;
  for (const key of Object.keys(base)) {
    if (!Object.prototype.hasOwnProperty.call(saved, key)) continue;
    const val = saved[key];
    const def = base[key];
    if (typeof def === 'number') {
      if (!finite(val)) continue;
      const lim = NUM_LIMITS[key];
      out[key] = lim ? clamp(val, lim[0], lim[1]) : val;
    } else if (typeof def === 'string') {
      if (typeof val === 'string') out[key] = val.slice(0, 120);
    } else if (Array.isArray(def)) {
      if (Array.isArray(val)) out[key] = val.filter((x) => typeof x === 'string' && x).map((x) => x.slice(0, 80)).slice(0, key === 'relics' ? 2 : (key === 'skillOrder' ? 60 : 3));
    } else if (def && typeof def === 'object' && val && typeof val === 'object' && !Array.isArray(val)) {
      if (key === 'gear') {
        const g = {};
        for (const sl of GEAR_SLOTS) if (typeof val[sl] === 'string' && val[sl]) g[sl] = val[sl].slice(0, 80);
        out.gear = g;
      } else if (key === 'board') {
        const b = Object.assign({}, def);
        for (const k of Object.keys(b)) b[k] = finite(val[k]) ? clamp(Math.round(val[k]), 0, 3) : 0;
        out.board = b;
      } else if (key === 'skillLevels') {
        const m = {};
        let n = 0;
        for (const id of Object.keys(val)) {
          if (!/^[a-z0-9_]{1,40}$/.test(id) || !finite(val[id]) || val[id] < 1) continue;
          if (++n > 120) break;
          m[id] = clamp(Math.floor(val[id]), 1, 20);
        }
        out.skillLevels = m;
      } else if (key === 'skillRunes') {
        const m = {};
        let n = 0;
        for (const id of Object.keys(val)) {
          if (!/^[a-z0-9_]{1,40}$/.test(id) || !Array.isArray(val[id])) continue;
          if (++n > 120) break;
          const codes = val[id].filter((x) => typeof x === 'string' && x).map((x) => x.slice(0, 40)).slice(0, 4);
          if (codes.length) m[id] = codes;
        }
        out.skillRunes = m;
      }
    }
  }
  if (out.skillOrder !== undefined && !Array.isArray(out.skillOrder)) out.skillOrder = [];
  return out;
}

function sanitizeBoardSteps(saved, base) {
  const out = Object.assign({}, base);
  if (!saved || typeof saved !== 'object') return out;
  for (const k of Object.keys(out)) out[k] = finite(saved[k]) ? clamp(Math.round(saved[k]), 0, 3) : 0;
  return out;
}

function sanitizeLabAb(saved) {
  const snap = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : null);
  if (!saved || typeof saved !== 'object') return { a: null, b: null };
  return { a: snap(saved.a), b: snap(saved.b) };
}

function isValidMeasureRecord(rec) {
  if (!rec || typeof rec.id !== 'string' || !MEASURE_TYPE_IDS.includes(rec.type)) return false;
  if (!rec.input || typeof rec.input !== 'object' || !rec.result || rec.result.ok !== true || rec.result.type !== rec.type) return false;
  if (rec.type === 'def') return (rec.input.defKind === 'phys' || rec.input.defKind === 'magic') && finite(rec.result.observedReductionPct) && finite(rec.result.expectedReductionPct) && finite(rec.result.impliedDefPct) && finite(rec.result.diffPts);
  if (rec.type === 'delay') return finite(rec.result.otherDelaySec) && finite(rec.result.measuredSec) && finite(rec.result.baseCycleSec);
  if (rec.type === 'reaction') return finite(rec.result.gainPct) && finite(rec.result.rawGainPct);
  if (rec.type === 'armor') return finite(rec.result.measuredMult) && finite(rec.result.expectedMult) && finite(rec.result.diffPct);
  return false;
}

function sanitizeMeasureLog(list) {
  return Array.isArray(list) ? list.filter(isValidMeasureRecord).slice(0, 100) : [];
}

function makeLabBackup(data) {
  const d = data || {};
  return {
    app: 'nightcamp-dual',
    kind: 'lab-backup',
    version: 1,
    exportedAt: new Date().toISOString(),
    labCalc: d.labCalc || null,
    labCalib: sanitizeCalib(d.labCalib),
    labConsts: LabConsts.sanitizeLabConsts(d.labConsts),
    labAb: sanitizeLabAb(d.labAb),
    labBoardSteps: d.labBoardSteps || null,
    labTab: typeof d.labTab === 'string' ? d.labTab : '',
    labMeasureLog: sanitizeMeasureLog(d.labMeasureLog),
    labFarmLog: LabFarm.sanitizeFarmLog(d.labFarmLog),
  };
}

// Parse an imported backup; baseCalc is the current default calculator build.
function parseLabBackup(obj, baseCalc) {
  if (!obj || typeof obj !== 'object' || obj.kind !== 'lab-backup' || !obj.labCalc || typeof obj.labCalc !== 'object') {
    return { ok: false, error: 'ไฟล์สำรองแล็บไม่ถูกต้อง' };
  }
  return {
    ok: true,
    labCalc: sanitizeLabCalc(obj.labCalc, baseCalc),
    labCalib: sanitizeCalib(obj.labCalib),
    labConsts: LabConsts.sanitizeLabConsts(obj.labConsts),
    labAb: sanitizeLabAb(obj.labAb),
    labBoardSteps: obj.labBoardSteps && typeof obj.labBoardSteps === 'object' ? sanitizeBoardSteps(obj.labBoardSteps, { dot: 0, runes: 0, rhythm: 0, pierce: 0 }) : null,
    labTab: typeof obj.labTab === 'string' ? obj.labTab : '',
    labMeasureLog: sanitizeMeasureLog(obj.labMeasureLog),
    labFarmLog: LabFarm.sanitizeFarmLog(obj.labFarmLog),
  };
}

const LabStore = {
  MEASURE_TYPE_IDS,
  ARMOR_KEYS,
  DMG_TYPES,
  GEAR_SLOTS,
  defaultCalib,
  sanitizeCalib,
  sanitizeLabCalc,
  sanitizeBoardSteps,
  sanitizeLabAb,
  isValidMeasureRecord,
  sanitizeMeasureLog,
  makeLabBackup,
  parseLabBackup,
};

if (typeof globalThis !== 'undefined') globalThis.LabStore = LabStore;
export { MEASURE_TYPE_IDS, APPLIED_TYPES, ARMOR_KEYS, DMG_TYPES, GEAR_SLOTS, defaultCalib, sanitizeCalib, sanitizeLabCalc, sanitizeBoardSteps, sanitizeLabAb, isValidMeasureRecord, sanitizeMeasureLog, makeLabBackup, parseLabBackup };
export default LabStore;
