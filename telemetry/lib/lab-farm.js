'use strict';

// Compare calculator DPS with DPS measured by the game telemetry.
// Everything here is pure and stored locally; no data leaves the machine.
const FARM_VERSION = 1;
const MAX_SAMPLES = 300;
const MAX_MAP_KEYS = 64;
const FARM_FIELDS = [
  'level', 'jobId', 'skillId', 'skillLv', 'runeId', 'runeTier', 'weaponName', 'weaponAtk', 'weaponMatk',
  'str', 'agi', 'vit', 'int', 'dex', 'luk', 'critDmgPct', 'castRedPct', 'gear', 'cardIds', 'coating',
  'targetEl', 'partyMode', 'board', 'relics', 'buffAtkPct', 'buffMatkPct', 'buffCastPct', 'buffCritPct',
  'buffCritDmgPct', 'targetDefPct', 'targetMdefPct', 'targetArmor', 'targetLv', 'targetPreset', 'piercePct',
  'otherDelaySec', 'reactionId', 'reactionPct',
];

function finite(v) { return typeof v === 'number' && Number.isFinite(v); }
function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
function round3(v) { return Math.round(v * 1000) / 1000; }

function stable(v) {
  if (Array.isArray(v)) return `[${v.map(stable).join(',')}]`;
  if (v && typeof v === 'object') return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${stable(v[k])}`).join(',')}}`;
  return JSON.stringify(v === undefined ? null : v);
}

function hashStr(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

function buildKey(lc) {
  const src = lc && typeof lc === 'object' ? lc : {};
  const picked = {};
  for (const k of FARM_FIELDS) picked[k] = src[k] === undefined ? null : src[k];
  const jobId = String(src.jobId || 'traveler');
  const skillId = String(src.skillId || 'q');
  return {
    key: `${jobId}:${skillId}:${hashStr(stable(picked))}`,
    jobId,
    skillId,
    skillLv: Number(src.skillLv) || 10,
    level: Number(src.level) || 50,
    label: `${jobId} Lv${Number(src.level) || 50} · ${skillId} Lv${Number(src.skillLv) || 10}${src.runeId ? ` · ${src.runeId} T${(Number(src.runeTier) || 0) + 1}` : ''}`,
  };
}

function makeSample(data) {
  const d = data || {};
  const calcDps = Number(d.calcDps);
  const actualDps = Number(d.actualDps);
  if (!finite(calcDps) || calcDps <= 0 || !finite(actualDps) || actualDps <= 0) return null;
  const b = buildKey(d.build);
  const at = finite(d.at) ? d.at : Date.now();
  const total = Number(d.actualTotalDps);
  return {
    id: `${at.toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    at,
    buildKey: b.key,
    jobId: b.jobId,
    skillId: b.skillId,
    label: b.label,
    calcDps: round3(calcDps),
    actualDps: round3(actualDps),
    actualTotalDps: finite(total) && total > 0 ? round3(total) : 0,
    map: typeof d.map === 'string' ? d.map.slice(0, 80) : '',
    mode: typeof d.mode === 'string' ? d.mode.slice(0, 20) : 'farm',
    tabId: Number.isFinite(Number(d.tabId)) ? Number(d.tabId) : null,
  };
}

function isValidSample(s) {
  return !!(s && typeof s === 'object' && typeof s.buildKey === 'string' && s.buildKey && typeof s.jobId === 'string' && s.jobId
    && finite(s.calcDps) && s.calcDps > 0 && finite(s.actualDps) && s.actualDps > 0 && finite(s.at));
}

function sanitizeFarmLog(saved) {
  const out = { version: FARM_VERSION, samples: [] };
  const list = Array.isArray(saved) ? saved : (saved && Array.isArray(saved.samples) ? saved.samples : []);
  out.samples = list.filter(isValidSample).slice(-MAX_SAMPLES).map((s) => ({
    id: typeof s.id === 'string' && s.id ? s.id.slice(0, 40) : `${Math.round(s.at).toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    at: s.at,
    buildKey: s.buildKey.slice(0, 120),
    jobId: s.jobId.slice(0, 60),
    skillId: typeof s.skillId === 'string' ? s.skillId.slice(0, 60) : '',
    label: typeof s.label === 'string' ? s.label.slice(0, 120) : s.jobId.slice(0, 60),
    calcDps: round3(s.calcDps),
    actualDps: round3(s.actualDps),
    actualTotalDps: finite(s.actualTotalDps) && s.actualTotalDps > 0 ? round3(s.actualTotalDps) : 0,
    map: typeof s.map === 'string' ? s.map.slice(0, 80) : '',
    mode: typeof s.mode === 'string' ? s.mode.slice(0, 20) : 'farm',
    tabId: finite(s.tabId) ? s.tabId : null,
  }));
  return out;
}

function confidenceOf(ratios) {
  const n = Array.isArray(ratios) ? ratios.length : 0;
  if (!n) return { level: 'low', label: 'ต่ำ', count: 0, spreadPct: 0 };
  const mean = ratios.reduce((a, b) => a + b, 0) / n;
  const variance = ratios.reduce((a, b) => a + (b - mean) * (b - mean), 0) / n;
  const spreadPct = mean > 0 ? (Math.sqrt(variance) / mean) * 100 : 100;
  let level = 'low';
  let label = 'ต่ำ';
  if (n >= 10 && spreadPct <= 15) { level = 'high'; label = 'สูง'; }
  else if (n >= 4 && spreadPct <= 35) { level = 'medium'; label = 'กลาง'; }
  return { level, label, count: n, spreadPct: Math.round(spreadPct * 10) / 10 };
}

function median(arr) {
  if (!arr.length) return 0;
  const s = arr.slice().sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

function summarizeGroup(samples, extra) {
  const ratios = samples.map((s) => s.actualDps / s.calcDps).filter((r) => finite(r) && r > 0);
  if (!ratios.length) return null;
  const avgActual = samples.reduce((a, s) => a + s.actualDps, 0) / samples.length;
  const avgCalc = samples.reduce((a, s) => a + s.calcDps, 0) / samples.length;
  const factor = clamp(median(ratios), 0.1, 10);
  const latest = samples.reduce((m, s) => Math.max(m, s.at), 0);
  return Object.assign({
    count: samples.length,
    medianRatio: round3(median(ratios)),
    avgActual: round3(avgActual),
    avgCalc: round3(avgCalc),
    suggestedFactor: Math.round(factor * 100) / 100,
    confidence: confidenceOf(ratios),
    latestAt: latest,
  }, extra || {});
}

function summarizeFarmLog(log) {
  const samples = Array.isArray(log && log.samples) ? log.samples.filter(isValidSample) : [];
  const byBuildMap = new Map();
  const byJobMap = new Map();
  for (const s of samples) {
    if (!byBuildMap.has(s.buildKey)) byBuildMap.set(s.buildKey, []);
    byBuildMap.get(s.buildKey).push(s);
    if (!byJobMap.has(s.jobId)) byJobMap.set(s.jobId, []);
    byJobMap.get(s.jobId).push(s);
  }
  const byBuild = [];
  for (const [key, list] of byBuildMap) {
    const last = list[list.length - 1];
    const item = summarizeGroup(list, { key, jobId: last.jobId, skillId: last.skillId, label: last.label, latestMap: last.map || '', latestMode: last.mode || 'farm' });
    if (item) byBuild.push(item);
  }
  byBuild.sort((a, b) => b.latestAt - a.latestAt);
  const byJob = [];
  for (const [jobId, list] of byJobMap) {
    const item = summarizeGroup(list, { key: jobId, jobId });
    if (item) byJob.push(item);
  }
  byJob.sort((a, b) => b.count - a.count || b.latestAt - a.latestAt);
  return { byBuild, byJob, total: samples.length };
}

function pruneFarmFactors(section) {
  const out = {};
  if (!section || typeof section !== 'object' || Array.isArray(section)) return out;
  const keys = Object.keys(section).slice(0, MAX_MAP_KEYS);
  for (const k of keys) {
    const n = section[k];
    if (typeof k === 'string' && k && finite(n) && n > 0) out[k.slice(0, 120)] = clamp(n, 0.1, 10);
  }
  return out;
}

function appendSample(log, sample) {
  const base = sanitizeFarmLog(log);
  if (!isValidSample(sample)) return base;
  base.samples = base.samples.concat([sample]).slice(-MAX_SAMPLES);
  return base;
}

const LabFarm = {
  FARM_VERSION, MAX_SAMPLES, buildKey, makeSample, isValidSample, sanitizeFarmLog,
  confidenceOf, summarizeFarmLog, pruneFarmFactors, appendSample,
};

if (typeof globalThis !== 'undefined') globalThis.LabFarm = LabFarm;
export { FARM_VERSION, MAX_SAMPLES, buildKey, makeSample, isValidSample, sanitizeFarmLog, confidenceOf, summarizeFarmLog, pruneFarmFactors, appendSample };
export default LabFarm;
