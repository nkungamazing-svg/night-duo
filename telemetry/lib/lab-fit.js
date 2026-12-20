'use strict';

// Fit calibration values from all saved measurements of each type (multi-point least squares / mean).
// All functions are pure; invalid records are ignored so corrupt data cannot break the fit.
const ARMOR_KEYS = ['heavy', 'spirit', 'hide', 'flesh'];
const DMG_TYPES = ['blunt', 'pierce', 'slash', 'magic'];

function finite(v) { return typeof v === 'number' && Number.isFinite(v); }
function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
function round(v, d) { const m = Math.pow(10, d); return Math.round(v * m) / m; }

function validRecords(records, type) {
  if (!Array.isArray(records)) return [];
  return records.filter((r) => r && typeof r === 'object' && r.type === type && r.input && typeof r.input === 'object' && r.result && r.result.ok === true && r.result.type === type);
}

function baseResult(extra) {
  return Object.assign({ count: 0, value: 0, range: [0, 0], spreadPct: 0 }, extra || {});
}

// Fit y = scale * x through the origin for DEF/MDEF, where x = rawDef * (1 - pierce) and y = observed reduction %.
function fitDef(records, defKind) {
  const kind = defKind === 'magic' ? 'magic' : 'phys';
  const pts = [];
  for (const r of validRecords(records, 'def')) {
    if ((r.input.defKind === 'magic' ? 'magic' : 'phys') !== kind) continue;
    const rawDef = Number(r.input.rawDef);
    const pierce = Number(r.input.pierce);
    const y = Number(r.result.observedReductionPct);
    if (!finite(rawDef) || !finite(pierce) || !finite(y)) continue;
    if (!(rawDef > 0) || !(pierce >= 0) || !(pierce < 100) || !(y >= 0) || !(y < 100)) continue;
    const x = rawDef * (1 - pierce / 100);
    if (!(x > 0)) continue;
    pts.push({ x, y });
  }
  if (!pts.length) return null;
  let sxx = 0, sxy = 0;
  for (const p of pts) { sxx += p.x * p.x; sxy += p.x * p.y; }
  if (!(sxx > 0)) return null;
  const rawSlope = sxy / sxx;
  const value = clamp(rawSlope, 0.1, 10);
  let half = 0;
  if (pts.length >= 2) {
    let sse = 0;
    for (const p of pts) { const d = p.y - rawSlope * p.x; sse += d * d; }
    const se = Math.sqrt(sse / ((pts.length - 1) * sxx));
    half = 1.96 * se;
  }
  const lo = clamp(value - half, 0.1, 10);
  const hi = clamp(value + half, 0.1, 10);
  const meanPred = pts.reduce((a, p) => a + p.x * rawSlope, 0) / pts.length;
  const residualRms = Math.sqrt(pts.reduce((a, p) => a + (p.y - p.x * rawSlope) ** 2, 0) / pts.length);
  const spreadPct = meanPred > 0 && pts.length >= 2 ? (residualRms / meanPred) * 100 : 0;
  return baseResult({ type: 'def', defKind: kind, count: pts.length, value: round(value, 3), range: [round(lo, 3), round(hi, 3)], spreadPct: round(spreadPct, 1) });
}

// Mean + 95% band for values measured directly (other delay, reaction gain, armor multiplier).
function fitMean(records, opts) {
  const values = [];
  for (const r of records) {
    const v = opts.pick(r);
    if (finite(v) && v >= opts.min && v <= opts.max) values.push(v);
  }
  if (!values.length) return null;
  const mean = values.reduce((a, v) => a + v, 0) / values.length;
  let half = 0;
  if (values.length >= 2) {
    const variance = values.reduce((a, v) => a + (v - mean) ** 2, 0) / (values.length - 1);
    half = 1.96 * Math.sqrt(variance / values.length);
  }
  const value = clamp(mean, opts.clamp[0], opts.clamp[1]);
  const lo = clamp(value - half, opts.clamp[0], opts.clamp[1]);
  const hi = clamp(value + half, opts.clamp[0], opts.clamp[1]);
  const spreadPct = mean > 0 && values.length >= 2 ? (Math.sqrt(values.reduce((a, v) => a + (v - mean) ** 2, 0) / values.length) / mean) * 100 : 0;
  return baseResult(Object.assign({ count: values.length, value: round(value, opts.digits), range: [round(lo, opts.digits), round(hi, opts.digits)], spreadPct: round(spreadPct, 1) }, opts.extra || {}));
}

function fitDelay(records) {
  const list = validRecords(records, 'delay');
  return fitMean(list, { pick: (r) => Number(r.result.otherDelaySec), min: 0, max: 1e6, clamp: [0, 60], digits: 2, extra: { type: 'delay' } });
}

function fitReaction(records, reactionId) {
  const id = typeof reactionId === 'string' ? reactionId : '';
  const list = validRecords(records, 'reaction').filter((r) => (typeof r.input.reaction === 'string' ? r.input.reaction : '') === id);
  return fitMean(list, { pick: (r) => Number(r.result.gainPct), min: 0, max: 500, clamp: [0, 500], digits: 1, extra: { type: 'reaction', reactionId: id } });
}

function fitArmorKey(records, armor, dmgType) {
  if (!ARMOR_KEYS.includes(armor) || !DMG_TYPES.includes(dmgType)) return null;
  const list = validRecords(records, 'armor').filter((r) => r.input.armor === armor && r.input.dmgType === dmgType);
  return fitMean(list, { pick: (r) => Number(r.result.measuredMult), min: 0.01, max: 1e6, clamp: [0.1, 5], digits: 3, extra: { type: 'armor', armor, dmgType, key: `${armor}|${dmgType}` } });
}

function reactionKeys(records) {
  const set = [];
  for (const r of validRecords(records, 'reaction')) {
    const id = typeof r.input.reaction === 'string' ? r.input.reaction : '';
    if (!set.includes(id)) set.push(id);
  }
  return set;
}

function armorKeys(records) {
  const set = [];
  for (const r of validRecords(records, 'armor')) {
    if (!ARMOR_KEYS.includes(r.input.armor) || !DMG_TYPES.includes(r.input.dmgType)) continue;
    const key = `${r.input.armor}|${r.input.dmgType}`;
    if (!set.includes(key)) set.push(key);
  }
  return set;
}

function fitAllCalibration(records) {
  const list = Array.isArray(records) ? records : [];
  const out = { def: { phys: fitDef(list, 'phys'), magic: fitDef(list, 'magic') }, delay: fitDelay(list), reaction: [], armor: [] };
  for (const id of reactionKeys(list)) { const f = fitReaction(list, id); if (f) out.reaction.push(f); }
  for (const key of armorKeys(list)) {
    const [armor, dmg] = key.split('|');
    const f = fitArmorKey(list, armor, dmg);
    if (f) out.armor.push(f);
  }
  return out;
}

const LabFit = { fitDef, fitDelay, fitReaction, fitArmorKey, fitAllCalibration, reactionKeys, armorKeys };

if (typeof globalThis !== 'undefined') globalThis.LabFit = LabFit;
export { fitDef, fitDelay, fitReaction, fitArmorKey, fitAllCalibration, reactionKeys, armorKeys };
export default LabFit;
