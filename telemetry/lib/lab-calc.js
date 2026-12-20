'use strict';

import LabConsts from './lab-consts.js';

// Build calculator for the in-app lab.
// Stat formulas follow the game's own stat help (season 2) and client derive:
//   - soft cap: 30 + 0.55 * Lv (max 80), excess gives 40%
//   - stat cost: floor((x - 1) / 10) + 2 ; points at Lv: 48 + sum(floor((L-1)/5) + 3)
//   - ATK/MATK: 1.6 per point + 0.6 per level (+ weapon)
//   - Crit: 1% + 0.3% per LUK ; crit dmg x1.4 + 0.4% per LUK (bonus capped at +100%)
//   - Cast speed: 0.6% per DEX (max 50%)
//   - VIT: HP +1% per point, damage taken -0.2% per point (max 30%)
// DPS is still an estimate: cycle = max(cast time, cooldown), periodic/DoT skills tick with their game interval,
// and optional temporary buffs are assumed active for the whole fight.
import { SKILLS, RUNES } from './catalog.js';
import { LAB_ITEMS, LAB_SETS, LAB_BOSS_SETS } from './lab-items.js';
import { LAB_CARDS } from './lab-cards.js';
import { LAB_ARTPAS } from './lab-artpas.js';
import { LAB_BOARD, LAB_RELICS, LAB_BOSS_ITEM_IDS } from './lab-boss.js';
import { LAB_SKILLS } from './lab-skills.js';
import { autoSkillOrder, checkSkillBuild } from './lab-skill-plan.js';

const CARD_BY_ID = new Map(LAB_CARDS.map((c) => [c.id, c]));

// Passive card effects from the game rows: amp (element dmg), critd, boss.
// The same effect in more than one slot counts once, the strongest (game rule).
function cardModsOf(cardIds) {
  const out = { critDmg: 0, bossDmg: 0, amp: {} };
  const best = {};
  for (const id of cardIds || []) {
    if (!id || !LAB_ARTPAS[id]) continue;
    const card = CARD_BY_ID.get(id) || null;
    const el = (card && card.el) || 'neutral';
    for (const row of LAB_ARTPAS[id] || []) {
      if (!Array.isArray(row) || row[0] !== 'A') continue;
      const ty = row[1];
      const n = Number(row[row.length - 1]) || 0;
      if (n <= 0) continue;
      const key = (ty === 'amp' || ty === 'est' || ty === 'res') ? `${ty}:${el}` : ty;
      if (!best[key] || n > best[key].n) best[key] = { ty, el, n };
    }
  }
  for (const item of Object.values(best)) {
    if (item.ty === 'amp') out.amp[item.el] = item.n;
    else if (item.ty === 'critd') out.critDmg = item.n;
    else if (item.ty === 'boss') out.bossDmg = item.n;
  }
  return out;
}

// Cards with a direct DPS effect (amp / critd / boss) for the build simulator picker.
function cardSimList() {
  const out = [];
  for (const c of LAB_CARDS) {
    const id = c.id;
    if (!LAB_ARTPAS[id]) continue;
    const m = cardModsOf([id]);
    if (Object.keys(m.amp).length || m.critDmg || m.bossDmg) {
      out.push({ id, n: c.n, el: c.el || '', amp: m.amp, critDmg: m.critDmg, bossDmg: m.bossDmg });
    }
  }
  out.sort((a, c) => String(a.n).localeCompare(String(c.n), 'th'));
  return out;
}

// Rune code from the game: 'kind:tier:0:0' (tier is 1-based).
function runeCodeInfo(code) {
  const parts = String(code || '').split(':');
  return { id: parts[0] || '', tier: Math.max(0, (Number(parts[1]) || 1) - 1) };
}

function statCost(from, to) {
  let c = 0;
  for (let v = from; v < to; v++) c += Math.floor((v - 1) / 10) + 2;
  return c;
}

function statCap(level, consts) {
  const K = LabConsts.resolveConsts(consts);
  return Math.min(K.statCapMax, K.statCapBase + K.statCapPerLevel * level);
}

function statusPointsAt(level) {
  let n = 48;
  for (let L = 2; L <= (Number(level) || 1); L++) n += Math.floor((L - 1) / 5) + 3;
  return n;
}

const STATS = ['str', 'agi', 'vit', 'int', 'dex', 'luk'];

// Base job HP growth (from the game's job data). Other jobs fall back to 5.
const JOB_HP = { traveler: 5, knight: 7, mage: 3.5, archer: 4.5, rogue: 5.5, priest: 4.5 };

function parseSkill(skill) {
  const d = (skill && skill.d) || '';
  const m = /(\d+(?:\.\d+)?)\s*%\s*ของ\s*(ATK|MATK)/i.exec(d);
  const pctMatch = m || /(\d+(?:\.\d+)?)\s*%/.exec(d);
  const pct = pctMatch ? Number(pctMatch[1]) : 100;
  const usesMatk = m ? m[2].toUpperCase() === 'MATK' : skill && skill.type === 'magic';
  return { pct, usesMatk };
}

function parseRune(rune, tierIndex) {
  if (!rune) return { name: '', text: '', dmgMult: 1, extraHits: 0, castMult: 1, cdMult: 1, delayMult: 1, cdReduceSec: 0, dotPct: 0, dotInterval: 0 };
  const tiers = Array.isArray(rune.t) ? rune.t : [];
  const idx = Math.min(Math.max(Number(tierIndex) || 0, 0), Math.max(tiers.length - 1, 0));
  const text = tiers[idx] || '';
  let dmgMult = 1;
  let extraHits = 0;
  let castMult = 1;
  let cdMult = 1;
  let delayMult = 1;
  let cdReduceSec = 0;
  let dotPct = 0;
  let dotInterval = 0;
  const up = /ดาเมจ\s*\+\s*(\d+)\s*%/.exec(text);
  const down = /ดาเมจ\s*[−\-–]\s*(\d+)\s*%/.exec(text);
  if (up) dmgMult *= 1 + Number(up[1]) / 100;
  if (down) dmgMult *= 1 - Number(down[1]) / 100;
  const extra = /ลูกยิง\s*\+\s*(\d+)/.exec(text);
  if (extra) extraHits += Number(extra[1]);
  const echo = /ร่ายซ้ำ[\s\S]*?(\d+)\s*%/.exec(text);
  if (echo) extraHits += Number(echo[1]) / 100;
  // Haste-style rune: reduces both cooldown and post-cast delay. Later tiers only show the percent, so match the rune name too.
  const haste = /(?:คูลดาวน์และดีเลย์|คูลดาวน์|ดีเลย์)[^%]*[−\-–]\s*(\d+)\s*%/.exec(text);
  let hastePct = haste ? Number(haste[1]) : null;
  if (hastePct == null && /รูนเร็ว/.test(rune.n || '')) {
    const hm = /[−\-–]\s*(\d+)\s*%/.exec(text);
    if (hm) hastePct = Number(hm[1]);
  }
  if (hastePct != null && !/HP\s*ต่ำกว่า/.test(text)) {
    const f = 1 - hastePct / 100;
    castMult *= f;
    cdMult *= f;
  }
  const delayUp = /ดีเลย์(?:หลังร่าย)?\s*\+\s*(\d+)\s*%/.exec(text);
  if (delayUp) delayMult *= 1 + Number(delayUp[1]) / 100;
  const cdDown = /ลดคูล(?:ดาวน์)?\s*(\d+(?:\.\d+)?)\s*วิ/.exec(text);
  if (cdDown) cdReduceSec += Number(cdDown[1]);
  const fog = /ทุกครึ่งวิ[^0-9]*(\d+(?:\.\d+)?)\s*%/.exec(text);
  if (fog) { dotPct = Number(fog[1]); dotInterval = 0.5; }
  return { name: rune.n || '', text, dmgMult, extraHits, castMult, cdMult, delayMult, cdReduceSec, dotPct, dotInterval };
}

// Skills whose description ticks every N seconds for the same % as the skill table are channel/field/DoT skills.
function tickSkillInfo(skill) {
  const d = String((skill && skill.d) || '');
  const m = /ทุก\s*([\d.]+)\s*วิ[^·]*?(\d+(?:\.\d+)?)\s*%\s*ของ\s*(ATK|MATK)/.exec(d);
  if (!m) return null;
  const interval = Number(m[1]);
  const pct = Number(m[2]);
  if (!(interval > 0) || !(pct > 0)) return null;
  const dur = /([\d.]+)\s*วิ/.exec(d);
  return { interval, pct, duration: dur ? Number(dur[1]) : 0 };
}

function calcStats(build) {
  const b = build || {};
  const K = LabConsts.resolveConsts(b.consts);
  const level = Number(b.level) || 1;
  const weaponAtk = Number(b.weaponAtk) || 0;
  const weaponMatk = Number(b.weaponMatk) || 0;
  const str = Number(b.str) || 0;
  const agi = Number(b.agi) || 0;
  const vit = Number(b.vit) || 0;
  const intv = Number(b.int) || 0;
  const dex = Number(b.dex) || 0;
  const luk = Number(b.luk) || 0;
  const cap = (stat) => {
    const c = statCap(level, b.consts);
    if (stat <= c) return stat;
    return c + (stat - c) * K.overCapEffect;
  };
  const effStr = cap(str);
  const effAgi = cap(agi);
  const effInt = cap(intv);
  const effDex = cap(dex);
  const effLuk = cap(luk);
  const effVit = cap(vit);

  const atk = K.atkPerStat * effStr + K.atkPerLevel * level + weaponAtk;
  const matk = K.matkPerStat * effInt + K.atkPerLevel * level + weaponMatk;
  const critRate = Math.min(100, K.critRateBasePct + K.critPctPerLuk * effLuk);
  const castReduction = Math.min(K.castRedCapPct / 100, (K.castRedPerDexPct / 100) * effDex);
  const dmgReduction = Math.min(K.dmgRedCapPct, K.dmgRedPerVitPct * effVit);
  const jobHp = JOB_HP[b.jobId] || 5;
  const hp = Math.round((35 + level * jobHp + level * level * 0.04) * (1 + effVit / 100));

  return { level, effStr, effAgi, effInt, effDex, effLuk, effVit, atk, matk, critRate, castReduction, dmgReduction, hp };
}

// Game element multiplier table: row = attack element, col = target element.
const ELEMENT_ORDER = ['neutral', 'fire', 'water', 'wind', 'earth', 'holy', 'shadow', 'poison', 'ghost', 'undead'];
const ELEMENT_MUL = {
  neutral: [1, 0.65, 0.65, 0.65, 0.65, 0.65, 0.65, 0.65, 0.25, 0.65],
  fire: [1, 0.25, 0.5, 1, 1.3, 0.75, 1, 1, 1, 1.25],
  water: [1, 1.3, 0.25, 0.5, 1, 0.75, 1, 1, 1, 1],
  wind: [1, 1, 1.3, 0.25, 0.5, 0.75, 1, 1, 1, 1],
  earth: [1, 0.5, 1, 1.3, 0.25, 0.75, 1, 1, 1, 1],
  holy: [1, 1, 1, 1, 1, 0, 1.25, 1, 1, 1.3],
  shadow: [1, 1, 1, 1, 1, 1.25, 0, 0.5, 1, 0],
  poison: [1, 1.25, 1, 1.25, 1.25, 0.75, 0.5, 0, 1, 0],
  ghost: [0.25, 1, 1, 1, 1, 0.75, 0.75, 1, 1.25, 1],
  undead: [1, 1, 1, 1, 1, 1, 0, 0.5, 1, 0],
};
function elementMultiplier(atkEl, defEl) {
  const row = ELEMENT_MUL[atkEl];
  const i = ELEMENT_ORDER.indexOf(defEl);
  if (!row || i < 0) return 1;
  return row[i];
}

function skillLvOf(build, skillId) {
  const meta = SKILLS[skillId];
  const max = Math.max(1, Number(meta && meta.max) || 10);
  const raw = Number(build && build.skillLv);
  if (Number.isFinite(raw) && raw > 0) return Math.max(1, Math.min(max, Math.round(raw)));
  return max;
}

function skillIsArea(skill) {
  const d = String((skill && skill.d) || '');
  if (/ตัวเดียว|เป้าเดียว|เป้าหมายเดียว/.test(d)) return false;
  return /วง|พื้นที่|รอบตัว|บริเวณ|ระเบิด|หลายตัว|\d+\s*ตัว/.test(d);
}

// Damage type from wiki data: physical weapon families map to blunt/pierce/slash, magic skills/weapons to magic.
// Armor/ward multiplier table from the Season 2 armor rule page (×1.25 strong, ×0.85 weak).
const WT_DMG_TYPE = {
  mace: 'blunt', hammer: 'blunt', ghammer: 'blunt', knuckle: 'blunt', book: 'blunt', qstaff: 'blunt', torch: 'blunt',
  puppet: 'blunt', shotgun: 'blunt', instrument: 'blunt',
  lance: 'pierce', spear: 'pierce', bow: 'pierce', xbow: 'pierce', dagger: 'pierce', katar: 'pierce', pistol: 'pierce',
  sword: 'slash', gsword: 'slash', axe: 'slash', gaxe: 'slash', scythe: 'slash', sickle: 'slash', dsword: 'slash',
  katana: 'slash', nodachi: 'slash', huuma: 'slash', whip: 'slash', wire: 'slash',
  staff: 'magic', orb: 'magic', lantern: 'magic', bell: 'magic',
};
const ARMOR_DMG_MUL = {
  heavy: { blunt: 1.25, pierce: 1, slash: 0.85, magic: 1 },
  spirit: { blunt: 0.85, pierce: 0.85, slash: 0.85, magic: 1.25 },
  hide: { blunt: 1, pierce: 1.25, slash: 1, magic: 0.85 },
  flesh: { blunt: 0.85, pierce: 1, slash: 1.25, magic: 1 },
};
const REACTION_IDS = new Set(['overload', 'steam', 'superconduct', 'poisonfire', 'mist', 'cleanse', 'wildfire', 'conduct']);
function weaponDamageType(build, usesMatk) {
  if (usesMatk) return 'magic';
  if (!build) return '';
  if (build.damageType === 'blunt' || build.damageType === 'pierce' || build.damageType === 'slash' || build.damageType === 'magic') return build.damageType;
  const item = build.weaponName ? findItemByName(build.weaponName) : null;
  const wt = (item && item.wt) || build.weaponWt || '';
  return WT_DMG_TYPE[wt] || '';
}

// Damage modifiers from keystone (board) steps and boss relics.
// Only effects with a clear numeric DPS rule are applied; other effects are listed in notes.
function boardRelicMods(build, attackEl) {
  const notes = [];
  let directMult = 1;
  let runeFactor = 1;
  let dotMult = 1;
  let cdMult = 1;
  let fangPoison = 1;
  let piercePct = 0;
  let pierceCap = 50;
  const ks = (build && build.board) || {};
  const steps = (key) => Math.max(0, Math.min(3, Math.round(Number(ks[key]) || 0)));
  const rs = steps('runes');
  if (rs > 0) {
    runeFactor = rs >= 3 ? 1.3 : 1 + 0.05 * rs;
    notes.push(`บอร์ดล้นรูน ${rs}/3: ผลรูน ×${runeFactor.toFixed(2)}`);
  }
  const ps = steps('pierce');
  if (ps > 0) {
    piercePct = ps >= 3 ? 30 : 5 * ps;
    pierceCap = ps >= 3 ? 60 : 50;
    notes.push(`บอร์ดทะลวง ${ps}/3: เจาะเกราะ/ต้านเวท +${piercePct}% (เพดาน ${pierceCap}%)${(build && build.targetArmor) === 'flesh' ? ' · แพ้มอนเกราะเนื้อ −10%' : ''}`);
  }
  const ds = steps('dot');
  if (ds > 0) {
    const f = ds >= 3 ? 1.8 : 1 + 0.05 * ds;
    dotMult *= f;
    notes.push(`บอร์ดพิษกัดลึก ${ds}/3: ดาเมจต่อเนื่อง ×${f.toFixed(2)}`);
  }
  if (ds >= 3) {
    directMult *= 0.7;
    notes.push('บอร์ดพิษกัดลึก 3/3: ดาเมจตีตรง −30%');
  }
  const hs = steps('rhythm');
  if (hs >= 3) {
    cdMult *= 1.2;
    notes.push('บอร์ดจังหวะดาบ 3/3: คูลดาวน์สกิล +20% (ตีปกติทุกครั้งที่ 5 ตีซ้ำยังไม่คิด)');
  } else if (hs > 0) {
    notes.push(`บอร์ดจังหวะดาบ ${hs}/3: มีผลกับตีปกติ (ยังไม่คิดใน DPS สกิลนี้)`);
  }
  const wear = Number(LAB_RELICS.wear) || 2;
  const relicList = Array.isArray(build && build.relics) ? build.relics : [];
  const relics = Array.from(new Set(relicList.filter((k) => typeof k === 'string'))).slice(0, wear);
  for (const key of relics) {
    const rel = (LAB_RELICS.list || {})[key];
    if (!rel) continue;
    if (key === 'shell') { directMult *= 0.9; notes.push('เรลิกกระดองเก่า: ดาเมจ −10% (รับดาเมจ −20% ไม่คิดใน DPS)'); }
    else if (key === 'fang') { directMult *= 0.9; fangPoison *= 1.3; notes.push('เรลิกเขี้ยวแมงป่อง: ดาเมจตีตรง −10% · พิษซ้อน 8 ชั้น แรงขึ้น 30% (คิดกับ DoT/สกิลพิษ)'); }
    else if (key === 'storm') { directMult *= 0.9; notes.push('เรลิกหัวใจพายุ: ดาเมจตีตรง −10% · รูนสายฟ้าแรงขึ้น 30% (คิดเมื่อรูนที่ใส่เป็นสายฟ้า)'); }
    else if (key === 'frost') {
      if (attackEl === 'fire') { directMult *= 0.7; notes.push('เรลิกแกนน้ำแข็ง: ดาเมจธาตุไฟ −30%'); }
      else notes.push('เรลิกแกนน้ำแข็ง: ไม่มีผล (ไม่ได้ใช้ธาตุไฟ)');
    }
    else if (key === 'pact') { directMult *= 1.12; notes.push('เรลิกคำสัญญาเลือด: ดาเมจ +12% (ใช้ HP แทน SP คิดเฉพาะดาเมจ)'); }
    else if (key === 'twin') { directMult *= 1 + 1 / 3; notes.push('เรลิกเงาคู่: ร่ายครั้งที่ 3 ตีซ้ำ (ประมาณ ×1.33)'); }
    else if (key === 'eye') { directMult *= 0.95; notes.push('เรลิกตาเหยี่ยว: ตีแรก +25% ตีต่อไป −5% (ประมาณตีเป้าเดิมต่อเนื่อง ×0.95)'); }
    else if (key === 'bell') { cdMult *= 1.25; notes.push('เรลิกระฆังสุดท้าย: คูลดาวน์ทุกสกิลยาวขึ้น 25% (ฆ่าแล้ว −1 วิ ไม่คิดในค่ากลาง)'); }
    else if (key === 'ember') notes.push('เรลิกมงกุฎถ่าน: ไฟลามตอนฆ่าและไฟติดครึ่งเวลา (ยังไม่คิดใน DPS นี้)');
    else if (key === 'lure') notes.push('เรลิกเข็มกลัดราชินี: กับดักแรงขึ้น 50% (ยังไม่คิดใน DPS สกิลนี้)');
    else notes.push(`เรลิก ${rel.n || key}: ผล ${rel.gain || ''} (ยังไม่คิดใน DPS นี้)`);
  }
  return { directMult, runeFactor, dotMult, cdMult, fangPoison, piercePct, pierceCap, notes };
}

function calcDps(build, stats) {
  const b = build || {};
  const K = LabConsts.resolveConsts(b.consts);
  const s = stats || calcStats(b);
  const skillId = b.skillId || 'q';
  const skill = SKILLS[skillId] || SKILLS.q || { n: '—', d: '', type: 'phys' };
  const parsed = parseSkill(skill);
  const skillRow = LAB_SKILLS[skillId] || null;
  const skillLv = skillLvOf(b, skillId);
  const pctTable = skillRow && Array.isArray(skillRow.pct) ? skillRow.pct : null;
  const damagePct = pctTable && pctTable.length ? Number(pctTable[Math.min(skillLv, pctTable.length) - 1]) : parsed.pct;
  const rune = b.runeId ? RUNES[b.runeId] || null : null;
  const runeInfo = parseRune(rune, b.runeTier);

  const skillEl = skill.el || '';
  const attackEl = b.coating && b.coating !== 'neutral' ? b.coating : (skillEl || 'neutral');
  const elementMult = b.targetEl ? elementMultiplier(attackEl, b.targetEl) : 1;
  const mods = boardRelicMods(b, attackEl);
  let runeBonus = runeInfo.dmgMult >= 1
    ? 1 + (runeInfo.dmgMult - 1) * mods.runeFactor
    : runeInfo.dmgMult;
  // Storm relic boosts lightning runes (approx: x1.3 to the rune part).
  const stormRune = Array.isArray(b.relics) && b.relics.includes('storm') && /สายฟ้า/.test(runeInfo.text || '');
  if (stormRune) {
    runeBonus *= 1.3;
    mods.notes.push('เรลิกหัวใจพายุ: รูนสายฟ้าแรงขึ้น 30% (ประมาณจากข้อความเรลิก)');
  }

  const pct0 = (v) => Math.max(0, Number(v) || 0);
  const gearAtkPct = Number(b.gearAtkPct) || 0;
  const buffAtkPct = pct0(b.buffAtkPct);
  const buffMatkPct = pct0(b.buffMatkPct);
  const buffCastPct = Math.min(60, pct0(b.buffCastPct));
  const buffCritPct = pct0(b.buffCritPct);
  const buffCritDmgPct = pct0(b.buffCritDmgPct);
  const cards = Array.isArray(b.cardIds) ? cardModsOf(b.cardIds) : null;
  const cardAmpPct = cards && skillEl && cards.amp[skillEl] ? cards.amp[skillEl] : 0;
  const baseStat = parsed.usesMatk
    ? s.matk * (1 + buffMatkPct / 100)
    : s.atk * (1 + gearAtkPct / 100 + buffAtkPct / 100);
  const skillMult = damagePct / 100;
  const gearSkillMult = 1 + (Number(b.gearSkillPct) || 0) / 100;
  const cardAmpMult = 1 + cardAmpPct / 100;
  const baseDmg = baseStat * skillMult * runeBonus * gearSkillMult * cardAmpMult;

  const critRate = Math.min(100, s.critRate + (Number(b.gearCritPct) || 0) + buffCritPct);
  // Crit damage bonus (LUK + extra) is capped (default +100%).
  const critBonus = Math.min(K.critBonusCapPct / 100, (K.critBonusPerLukPct / 100) * s.effLuk + ((Number(b.critDmgPct) || 0) + (cards ? cards.critDmg : 0) + buffCritDmgPct) / 100);
  const critMult = K.critBase + critBonus;
  const critFactor = 1 + (critRate / 100) * (critMult - 1);
  const expectedHit = baseDmg * critFactor;

  const castBase = skillRow && Number(skillRow.cast) > 0 ? Number(skillRow.cast) : 1;
  let castTime = castBase * (1 - s.castReduction) * (runeInfo.castMult || 1);
  if (b.castRedPct) castTime *= 1 - (Number(b.castRedPct) || 0) / 100;
  castTime *= 1 - buffCastPct / 100;
  const gearSpeedPct = Number(b.gearSpdPct) || 0;
  const speedMult = 1 - Math.min(0.6, gearSpeedPct / 100);
  castTime *= speedMult;
  castTime *= runeInfo.delayMult || 1;
  castTime = Math.max(0.1, castTime);

  // Cooldown and full cycle time: a skill cannot be used faster than its cooldown or its cast time.
  const cdBase = Math.max(0, Number(skillRow && skillRow.cd) || 0);
  const gearCdrPct = Math.min(0.6, (Number(b.gearCdrPct) || 0) / 100);
  let cooldown = cdBase * (runeInfo.cdMult || 1) * (mods.cdMult || 1) * (1 - gearCdrPct);
  cooldown = Math.max(0, cooldown - (runeInfo.cdReduceSec || 0));
  // Time spent on other skills in the rotation is a user-set approximation.
  const otherDelaySec = Math.max(0, Number(b.otherDelaySec) || 0);
  const cycleTime = Math.max(0.1, castTime + otherDelaySec, cooldown);

  const hitsPerCast = 1 + runeInfo.extraHits;
  const isArea = skillIsArea(skill);
  const targets = b.partyMode === 'multi' ? (isArea ? 5 : 1) : 1;

  // Channel/field/DoT skills tick every N seconds; the max table % matches the description's per-tick %.
  const tick = tickSkillInfo(skill);
  const tickRef = pctTable && pctTable.length ? Number(pctTable[pctTable.length - 1]) : NaN;
  const isTick = !!(tick && Number.isFinite(tickRef) && Math.abs(tickRef - tick.pct) < 0.6);
  const tickInterval = isTick ? tick.interval : 0;
  const tickDuration = isTick ? (tick.duration > 0 ? tick.duration : tick.interval) : 0;
  const tickCount = isTick ? Math.max(1, tickDuration / tickInterval) : 0;
  const recastTime = isTick ? Math.max(cycleTime, tickDuration + otherDelaySec) : cycleTime;

  // Normal attacks fill idle time between casts: AGI gives +0.5% attack speed per point (max x1.5),
  // DEX gives 88% + 0.15% accuracy per point (max 100%), and auto-attack combos average (x1, x1.15, x1.8).
  // Base interval 70/150 sec (~0.47s) is taken from the in-game attack speed display (approximation).
  const attackSpeedMult = Math.min(K.attackSpeedMax, 1 + (K.attackSpeedPerAgiPct / 100) * (Number(s.effAgi) || 0));
  const normalBaseInterval = K.attackIntervalBaseSec;
  const attackInterval = Math.max(0.05, normalBaseInterval / attackSpeedMult);
  const accuracyPct = Math.min(100, K.accuracyBasePct + K.accuracyPerDexPct * (Number(s.effDex) || 0));
  const hitChance = accuracyPct / 100;
  const comboAvg = K.comboAvg;

  // Target defense / armor model (approximation): DEF%/MDEF% are percent reductions,
  // pierce lowers them, armor type uses the published x1.25 / x0.85 table, crit ignores half the defense,
  // and a target 10+ levels higher takes only 1/10 damage (patch rule).
  const targetArmor = ARMOR_DMG_MUL[b.targetArmor] ? b.targetArmor : '';
  const dmgType = weaponDamageType(b, parsed.usesMatk);
  const baseArmorMult = targetArmor && dmgType ? ARMOR_DMG_MUL[targetArmor][dmgType] : 1;
  const armorKey = targetArmor && dmgType ? `${targetArmor}|${dmgType}` : '';
  const armorOvRaw = armorKey && b.calibArmorOverrides && typeof b.calibArmorOverrides === 'object' ? Number(b.calibArmorOverrides[armorKey]) : NaN;
  const armorCalib = Number.isFinite(armorOvRaw) && armorOvRaw > 0 ? Math.max(0.1, Math.min(5, armorOvRaw)) : 0;
  const armorMult = armorCalib || baseArmorMult;
  const piercePct = Math.min(mods.pierceCap, Math.max(0, Number(b.piercePct) || 0) + mods.piercePct);
  const isMagicDef = parsed.usesMatk || dmgType === 'magic';
  const rawDef = Math.max(0, Math.min(90, Number(isMagicDef ? b.targetMdefPct : b.targetDefPct) || 0));
  const defScaleRaw = Number(isMagicDef ? b.calibDefMagicScale : b.calibDefPhysScale);
  const defScale = Number.isFinite(defScaleRaw) && defScaleRaw > 0 ? Math.max(0.1, Math.min(10, defScaleRaw)) : 1;
  const effDef = Math.max(0, Math.min(100, rawDef * defScale * (1 - piercePct / 100)));
  const defMult = 1 - effDef / 100;
  const critDefMult = 1 - (effDef * K.critDefFactor) / 100;
  const targetLv = Math.max(0, Number(b.targetLv) || 0);
  const levelGapMult = targetLv > 0 && targetLv - (Number(b.level) || s.level || 1) >= 10 ? 0.1 : 1;
  const boardArmorPenalty = mods.piercePct > 0 && targetArmor === 'flesh' ? 0.9 : 1;
  const armorAtkMult = armorMult * levelGapMult * boardArmorPenalty;
  const critChance = critRate / 100;
  const expectedHitDef = baseDmg * ((1 - critChance) * defMult + critChance * critMult * critDefMult) * armorAtkMult;

  // Normal attacks use the remaining idle time after cast, rotation delay and channel ticks.
  const attackCycleTime = isTick ? recastTime : cycleTime;
  const busyTime = isTick ? tickDuration : castTime;
  const normalWindow = Math.max(0, attackCycleTime - busyTime - otherDelaySec);
  const normalInterval = isTick ? normalBaseInterval / attackSpeedMult : attackInterval;
  const normalHitsPerCycle = normalInterval > 0 ? normalWindow / normalInterval : 0;
  const normalEl = b.coating && b.coating !== 'neutral' ? b.coating : 'neutral';
  const normalElemMult = b.targetEl ? elementMultiplier(normalEl, b.targetEl) : 1;
  const normalHitDef = baseStat * comboAvg * normalElemMult * ((1 - critChance) * defMult + critChance * critMult * critDefMult) * armorAtkMult * hitChance;
  const normalDps = attackCycleTime > 0 ? (normalHitsPerCycle * normalHitDef) / attackCycleTime : 0;

  const reactionId = REACTION_IDS.has(b.reactionId) ? b.reactionId : '';
  const reactionPct = Math.max(0, Math.min(500, Number(b.reactionPct) || 0));
  const reactionMult = reactionId && reactionPct > 0 ? 1 + reactionPct / 100 : 1;
  const fangMul = /พิษ/.test(skill.d || '') || attackEl === 'poison' ? mods.fangPoison : 1;

  let directDps = 0;
  if (isTick) {
    // Periodic ticks use the DoT multiplier, not the direct-hit multiplier; ticks do not crit.
    directDps = (baseDmg * hitsPerCast * elementMult * targets * mods.dotMult * fangMul * tickCount * defMult * armorAtkMult) / recastTime;
  } else {
    directDps = (expectedHitDef * hitsPerCast * elementMult * targets * mods.directMult) / cycleTime;
  }
  directDps *= reactionMult;
  directDps *= hitChance;

  // Extra DoT from runes that state a % per tick (for example poison mist every 0.5s). It uses the poison element.
  let dotDps = 0;
  let dotText = '';
  if (runeInfo.dotPct > 0 && runeInfo.dotInterval > 0) {
    const dotElemMult = b.targetEl ? elementMultiplier('poison', b.targetEl) : 1;
    const dotCardMult = 1 + (cards && cards.amp.poison ? cards.amp.poison : 0) / 100;
    dotDps = baseStat * (runeInfo.dotPct / 100) * (1 / runeInfo.dotInterval) * dotCardMult * dotElemMult * targets * mods.dotMult * mods.fangPoison;
    dotText = `${runeInfo.name} ${runeInfo.dotPct}% ทุก ${runeInfo.dotInterval} วิ`;
  }
  const farmRaw = Number(b.calibFarmFactor);
  const farmFactor = Number.isFinite(farmRaw) && farmRaw > 0 ? Math.max(0.1, Math.min(10, farmRaw)) : 1;
  const dps = (directDps + normalDps + dotDps) * farmFactor;

  return {
    baseDmg,
    expectedHit,
    expectedHitDef,
    critRate,
    critMult,
    critFactor,
    castTime,
    castBase,
    hitsPerCast,
    directDps,
    normalDps,
    normalHitDef,
    normalHitsPerCycle,
    normalWindow,
    comboAvg,
    attackSpeedMult,
    attackInterval,
    accuracyPct,
    hitChance,
    dotDps,
    dotText,
    isTick,
    tickInterval,
    tickDuration,
    tickCount,
    recastTime,
    cdBase,
    cooldown,
    cycleTime,
    otherDelaySec,
    gearCdrPct: gearCdrPct * 100,
    cdMult: mods.cdMult,
    dotMult: mods.dotMult,
    fangPoison: mods.fangPoison,
    dmgType,
    targetArmor,
    armorMult,
    baseArmorMult,
    armorCalib,
    calibDefScale: defScale,
    farmFactor,
    piercePct,
    pierceCap: mods.pierceCap,
    isMagicDef,
    rawDef,
    effDef,
    defMult,
    critDefMult,
    targetLv,
    levelGapMult,
    boardArmorPenalty,
    reactionId,
    reactionPct,
    reactionMult,
    buffAtkPct,
    buffMatkPct,
    buffCastPct,
    buffCritPct,
    buffCritDmgPct,
    dps,
    skill: skill.n || '—',
    skillId,
    skillLv,
    rune: runeInfo.name || 'ไม่ใส่',
    runeText: runeInfo.text || '',
    damagePct,
    usesMatk: parsed.usesMatk,
    cardAmpPct,
    baseStat,
    gearAtkPct,
    gearSkillMult,
    cardAmpMult,
    runeBonus,
    runeCastMult: runeInfo.castMult,
    runeCdMult: runeInfo.cdMult,
    attackEl,
    targetEl: b.targetEl || '',
    elementMult,
    isArea,
    targets,
    boardRelicMult: mods.directMult,
    modsNotes: mods.notes,
    gearSpeedMult: speedMult,
    castRedPct: Number(b.castRedPct) || 0,
    castReduction: s.castReduction,
  };
}

// Calculate every learned damage skill in the actual auto order, then add normal attacks only for leftover idle time.
function calcAllSkills(build, stats, orderOverride) {
  const b = build || {};
  const s = stats || calcStats(b);
  const levels = b.skillLevels && typeof b.skillLevels === 'object' ? b.skillLevels : {};
  const runeMap = b.skillRunes && typeof b.skillRunes === 'object' ? b.skillRunes : {};
  const plan = checkSkillBuild(b.jobId || 'traveler', levels, b.jobLv);
  const lvFor = (id) => {
    const raw = Number(levels[id]);
    const max = Math.max(1, Number(SKILLS[id] && SKILLS[id].max) || 10);
    if (Number.isFinite(raw) && raw > 0) return Math.max(1, Math.min(max, Math.floor(raw)));
    return id === b.skillId ? Math.max(1, Math.min(max, skillLvOf(b, id))) : 0;
  };
  const isDmg = (id) => !!(SKILLS[id] && SKILLS[id].active && ['phys', 'magic', 'hybrid', 'best'].includes(SKILLS[id].type) && /%/.test(SKILLS[id].d || '') && lvFor(id) > 0);
  const order = [];
  const seen = new Set();
  const push = (id) => { if (isDmg(id) && !seen.has(id)) { seen.add(id); order.push(id); } };
  const wanted = Array.isArray(orderOverride) && orderOverride.length ? orderOverride : (Array.isArray(b.skillOrder) && b.skillOrder.length ? b.skillOrder : plan.ordered);
  for (const id of wanted) push(id);
  // Learned damage skills that were not in the game auto order still get their own DPS row at the end.
  for (const id of plan.ordered) push(id);
  if (!order.length && isDmg(b.skillId)) push(b.skillId);
  if (!order.length && b.skillId && SKILLS[b.skillId] && LAB_SKILLS[b.skillId]) push(b.skillId);

  const multi = order.length > 1;
  const rawRows = [];
  let normalFull = 0;
  let farmFactor = 1;
  let farmSet = false;
  for (const id of order) {
    const lv = lvFor(id);
    if (!lv) continue;
    let codes = Array.isArray(runeMap[id]) ? runeMap[id] : [];
    let runeId = '';
    let runeTier = 0;
    if (codes.length) {
      const r = runeCodeInfo(codes[0]);
      if (r && RUNES[r.id]) { runeId = r.id; runeTier = r.tier; }
    } else if (id === b.skillId && b.runeId && RUNES[b.runeId]) {
      runeId = b.runeId;
      runeTier = Number(b.runeTier) || 0;
    }
    const subBuild = multi
      ? Object.assign({}, b, { skillId: id, skillLv: lv, runeId, runeTier, otherDelaySec: 0 })
      : Object.assign({}, b, { skillId: id, skillLv: lv, runeId, runeTier });
    const sub = calcDps(subBuild, s);
    const skillDps = Math.max(0, sub.dps - sub.normalDps);
    const cycle = sub.isTick ? sub.recastTime : sub.cycleTime;
    const busy = sub.isTick ? Math.min(cycle, sub.tickDuration) : Math.min(cycle, sub.castTime);
    if (!farmSet) { farmFactor = sub.farmFactor; farmSet = true; }
    if (!sub.isTick && sub.attackInterval > 0) normalFull = (sub.normalHitDef / sub.attackInterval) * sub.farmFactor;
    else if (!normalFull && sub.attackInterval > 0) normalFull = (sub.normalHitDef / sub.attackInterval) * sub.farmFactor;
    rawRows.push({ id, lv, runeId, runeTier, sub, skillDps, cycle, busy });
  }

  // Auto order: the skill that is ready first casts first (its cast time blocks the others).
  // When several skills are ready at the same moment, the one earlier in the order goes first.
  // This is why a different order gives a different total DPS (approximation).
  const H = 120;
  const sched = rawRows.map((r) => ({ r, readyAt: 0, casts: 0, dmg: 0, perCast: r.skillDps * r.cycle }));
  let tSim = 0;
  let busyTime = 0;
  let guard = 0;
  while (sched.length && tSim < H - 1e-9 && guard++ < 200000) {
    let pick = sched[0];
    for (const st of sched) if (st.readyAt < pick.readyAt - 1e-9) pick = st;
    if (pick.readyAt > tSim) tSim = pick.readyAt;
    if (tSim + pick.r.busy > H + 1e-9) break;
    pick.casts += 1;
    pick.dmg += pick.perCast;
    pick.readyAt = tSim + pick.r.cycle;
    tSim += pick.r.busy;
    busyTime += pick.r.busy;
  }

  const rows = [];
  let totalSkill = 0;
  let busyFrac = 0;
  for (const st of sched) {
    const r = st.r;
    const sub = r.sub;
    const dps = multi ? st.dmg / H : r.skillDps;
    totalSkill += dps;
    if (!multi) busyFrac += r.cycle > 0 ? Math.min(1, r.busy / r.cycle) : 0;
    rows.push({ id: r.id, lv: r.lv, runeId: r.runeId, runeTier: r.runeTier, dps, baseDps: r.skillDps, casts: st.casts, totalDps: sub.dps, normalDps: sub.normalDps, castTime: sub.castTime, cycleTime: r.cycle, cooldown: sub.cooldown, isTick: sub.isTick, damagePct: sub.damagePct, skill: sub.skill });
  }
  if (multi) busyFrac = Math.min(1, busyTime / H);
  const idleFraction = multi ? Math.max(0, 1 - busyFrac) : (rows.length ? Math.max(0, Math.min(1, rows[0].totalDps > 0 ? rows[0].normalDps / rows[0].totalDps : 0)) : 0);
  const normalDps = multi ? normalFull * idleFraction : (rows.length ? Math.max(0, rows[0].totalDps - rows[0].dps) : 0);
  const totalDps = totalSkill + normalDps;
  for (const r of rows) r.sharePct = totalDps > 0 ? (r.dps / totalDps) * 100 : 0;
  return {
    jobId: b.jobId || 'traveler',
    plan,
    order,
    skills: rows,
    count: rows.length,
    skillDps: totalSkill,
    normalDps,
    totalDps,
    idleFraction,
    farmFactor,
    stats: s,
    approximated: true,
    note: multi
      ? 'DPS รวมทุกสกิลตามลำดับออโต้ (สกิลที่พร้อมก่อนได้ร่ายก่อน · พร้อมกันเมื่อไรตัวที่อยู่ก่อนได้ร่ายก่อน) + ตีปกติเฉพาะเวลาที่เหลือ · ค่าประมาณ'
      : 'DPS รวมสกิล + ตีปกติเฉพาะเวลาที่เหลือ · ค่าประมาณ',
  };
}

// Turn a build pack grabbed from the game (buildFull) into a lab-calc build.
function labBuildFromGame(pack) {
  const b = (pack && pack.buildFull) || {};
  const bl = b.buildLoot || {};
  const base = b.base || {};
  const level = Number(b.lv) || 1;
  const jobId = b.job || 'traveler';
  const gear = {};
  const idOf = (it) => (typeof it === 'string' ? it : (it && it.id) || '');
  for (const slot in (b.worn || {})) {
    const id = idOf(b.worn[slot]);
    if (id) gear[slot] = id;
  }
  for (const slot in (b.equip || {})) {
    const id = idOf(b.equip[slot]);
    if (id && !gear[slot]) gear[slot] = id;
  }
  const weaponItem = gear.weapon ? findItemById(gear.weapon) : null;
  const lvOf = (id) => {
    const v = (b.skills || {})[id];
    return typeof v === 'number' ? v : ((v && v.lv) || 0);
  };
  const own = Object.keys(SKILLS).filter((id) => SKILLS[id] && SKILLS[id].active && ['phys', 'magic', 'hybrid', 'best'].includes(SKILLS[id].type) && /%/.test(SKILLS[id].d || '') && (SKILLS[id].job === jobId || SKILLS[id].job === 'traveler'));
  const runes = bl.runes || {};
  const withRune = own.filter((id) => Array.isArray(runes[id]) && runes[id].length).sort((a, c) => lvOf(c) - lvOf(a));
  const known = own.filter((id) => lvOf(id) > 0).sort((a, c) => lvOf(c) - lvOf(a));
  // Keep every learned skill, not only the single selected one, plus per-skill runes and the real auto order.
  const skillLevels = {};
  for (const id of Object.keys(b.skills || {})) {
    if (!SKILLS[id]) continue;
    const lv = Math.max(1, Math.min(Number(SKILLS[id].max) || 10, lvOf(id)));
    if (lv > 0) skillLevels[id] = lv;
  }
  const skillRunes = {};
  for (const id of Object.keys(runes)) {
    if (!SKILLS[id] || !Array.isArray(runes[id])) continue;
    const codes = runes[id].filter((x) => typeof x === 'string' && x).slice(0, 4);
    if (codes.length) skillRunes[id] = codes;
  }
  const autoInfo = autoSkillOrder(b, jobId);
  const jobLvRaw = Number(b.jobLv || (pack && pack.me && pack.me.jobLv) || (pack && pack.hero && pack.hero.jobLv));
  const jobLv = Number.isFinite(jobLvRaw) && jobLvRaw > 0 ? Math.floor(jobLvRaw) : 0;
  const skillId = withRune[0] || known[0] || autoInfo.order[0] || own[0] || 'q';
  const codes = Array.isArray(runes[skillId]) ? runes[skillId] : [];
  const r0 = codes.length ? runeCodeInfo(codes[0]) : null;
  const runeId = r0 && RUNES[r0.id] ? r0.id : '';
  const cardIds = [bl.pas, bl.pas2, bl.pas3].filter((x) => typeof x === 'string' && x);
  const gearOther = {};
  for (const slot in gear) if (slot !== 'weapon' && gear[slot]) gearOther[slot] = gear[slot];
  const ks = bl.keystone && typeof bl.keystone === 'object' ? bl.keystone : {};
  const board = {};
  for (const key of LAB_BOARD.branches || ['dot', 'runes', 'rhythm', 'pierce']) board[key] = Math.max(0, Math.min(3, Math.round(Number(ks[key]) || 0)));
  const relicsRaw = bl.relicsOn;
  const relicKeys = Array.isArray(relicsRaw) ? relicsRaw : Object.keys(relicsRaw || {}).filter((k) => relicsRaw[k]);
  const relics = relicKeys.filter((k) => k && LAB_RELICS.list && LAB_RELICS.list[k]).slice(0, Number(LAB_RELICS.wear) || 2);
  return {
    level,
    jobId,
    str: Number(base.str) || 0,
    agi: Number(base.agi) || 0,
    vit: Number(base.vit) || 0,
    int: Number(base.int) || 0,
    dex: Number(base.dex) || 0,
    luk: Number(base.luk) || 0,
    weaponName: weaponItem ? weaponItem.n : '',
    weaponAtk: 0,
    weaponMatk: 0,
    critDmgPct: 0,
    castRedPct: 0,
    skillId,
    runeId,
    runeTier: runeId ? r0.tier : 0,
    skillLv: Math.max(1, Math.min(Number((SKILLS[skillId] && SKILLS[skillId].max) || 10), lvOf(skillId) || 1)),
    skillLevels,
    skillRunes,
    skillOrder: autoInfo.order,
    skillOrderSource: autoInfo.source,
    jobLv,
    cardIds,
    gear: gearOther,
    board,
    relics,
    coating: '',
    targetEl: '',
    partyMode: 'single',
  };
}

function totalStatCost(stats) {
  let total = 0;
  for (const st of STATS) total += statCost(1, Number(stats && stats[st]) || 1);
  return total;
}

function suggestStats(budget, primary, level, consts) {
  const cap = statCap(level || 50, consts);
  const out = { str: 0, agi: 0, vit: 0, int: 0, dex: 0, luk: 0 };
  let remaining = Number(budget) || 0;
  const order = [primary || 'int', ...['dex', 'vit', 'agi', 'luk', 'str'].filter((s) => s !== (primary || 'int'))];
  for (const st of order) {
    while (remaining > 0 && out[st] < cap) {
      const cost = Math.floor(out[st] / 10) + 2;
      if (remaining >= cost) { out[st]++; remaining -= cost; }
      else break;
    }
  }
  return { stats: out, leftover: remaining };
}

const WT_LABELS = {
  sword: 'ดาบ', lance: 'หอก', spear: 'หอก', axe: 'ขวาน', hammer: 'ค้อน', gsword: 'ดาบใหญ่', gaxe: 'ขวานยักษ์',
  bow: 'ธนู', xbow: 'หน้าไม้', dagger: 'มีดสั้น', katar: 'กาตาร์', knuckle: 'สนับมือ', staff: 'คทา', qstaff: 'พลอง',
  orb: 'ลูกแก้ว', lantern: 'ตะเกียง', book: 'หนังสือ', mace: 'กระบอง', bell: 'กระดิ่ง', instrument: 'เครื่องดนตรี',
  whip: 'แส้', pistol: 'ปืนพก', shotgun: 'ปืนลูกซอง', scythe: 'เคียว', sickle: 'เคียวเล็ก', puppet: 'หุ่นเชิด',
  wire: 'ลวด', torch: 'คบไฟ', dsword: 'ดาบคู่', katana: 'ดาบซามูไร', nodachi: 'ดาบยาว', huuma: 'ห่วง',
};

function findItemByName(name) {
  if (!name) return null;
  const n = String(name).trim();
  return LAB_ITEMS.find((it) => it.n === n) || null;
}

function findItemById(id) {
  if (!id) return null;
  return LAB_ITEMS.find((it) => it.id === id) || null;
}

function setOfItem(itemId) {
  if (!itemId) return null;
  return LAB_SETS.find((set) => Array.isArray(set.pcs) && set.pcs.includes(itemId)) || null;
}

function setPieces(set) {
  if (!set || !Array.isArray(set.pcs)) return [];
  const ids = new Set(set.pcs);
  return LAB_ITEMS.filter((it) => ids.has(it.id));
}

// Runes that can socket into a skill (from each rune's "on" field + skill text).
function runesForSkill(skillId) {
  const sk = SKILLS[skillId];
  if (!sk || !sk.active) return [];
  const en = String(sk.en || '').toLowerCase();
  const d = String(sk.d || '');
  const isArea = /วง|พื้นที่|รอบ|บริเวณ|ระเบิด/.test(d);
  const isProj = /ยิง|ลูกศร|ธนู|กระสุน|ปืน|ปล่อย|ขว้าง|ลูกไฟ/.test(d);
  const isMelee = /ประชิด|ข้างหน้า|ฟาด|ฟัน|ต่อย|ตี/.test(d);
  return Object.keys(RUNES).filter((id) => {
    const on = String(RUNES[id].on || '');
    if (on === 'any' || on === 'attack') return true;
    if (on === 'proj') return isProj;
    if (on === 'area') return isArea;
    if (on === 'melee') return isMelee;
    return !!en && (en === on.toLowerCase() || en.includes(on.toLowerCase()));
  });
}

function listWeaponTypes() {
  const set = new Set();
  for (const it of LAB_ITEMS) if (it.s === 'weapon' && it.wt) set.add(it.wt);
  return Array.from(set).sort();
}

const WT_GROUPS = [
  [['knight', 'paladin', 'dragonknight', 'swordmaster', 'berserker'], ['sword', 'gsword', 'lance', 'spear', 'axe', 'hammer', 'gaxe', 'mace', 'dsword', 'katana', 'nodachi']],
  [['mage', 'archmage', 'firemage', 'icemage', 'warlock', 'astral', 'hexlord', 'bloodmoon', 'starcore', 'winterlord'], ['staff', 'qstaff', 'orb', 'lantern', 'book']],
  [['archer', 'ranger', 'wolfhunter', 'gunslinger', 'moonsniper', 'outlaw'], ['bow', 'xbow', 'pistol', 'shotgun']],
  [['rogue', 'assassin', 'shinobi', 'reaper', 'puppeteer', 'shadowlord', 'harvester', 'showmaster', 'eclipse'], ['dagger', 'katar', 'knuckle', 'sickle', 'scythe', 'wire', 'puppet']],
  [['priest', 'bishop', 'monk', 'bard', 'starsaint', 'beacon', 'starshepherd', 'lightkeeper', 'wisp', 'dawnwarden', 'dragonbound'], ['staff', 'mace', 'bell', 'book', 'instrument', 'knuckle', 'torch']],
  [['starblade', 'samurai', 'bloodsamurai', 'windsamurai'], ['sword', 'katana', 'nodachi', 'dsword']],
  [['maestro'], ['instrument', 'bell', 'book']],
  [['packalpha'], ['dagger', 'knuckle', 'katar']],
  [['meteorfist'], ['knuckle', 'katar']],
];
const JOB_WT = {};
for (const [jobs, wts] of WT_GROUPS) for (const job of jobs) JOB_WT[job] = wts;

const SLOT_LABELS = { weapon: 'อาวุธ', top: 'เสื้อ', pants: 'กางเกง', robe: 'ชุดคลุม', cape: 'ผ้าคลุม', hat: 'หมวก', glasses: 'แว่น', shield: 'โล่', acc: 'เครื่องประดับ' };

// Apply an item's stats to a build copy.
function applyItem(build, item, usesMatk) {
  const b = Object.assign({}, build);
  const st = item.st || {};
  for (const k of ['str', 'agi', 'vit', 'int', 'dex', 'luk']) {
    if (st[k]) b[k] = (Number(b[k]) || 0) + Number(st[k]);
  }
  if (item.s === 'weapon' && item.atk != null) {
    if (usesMatk) b.weaponMatk = (Number(b.weaponMatk) || 0) + Number(item.atk);
    else b.weaponAtk = (Number(b.weaponAtk) || 0) + Number(item.atk);
  }
  if (st.atk) b.gearAtkPct = (Number(b.gearAtkPct) || 0) + Number(st.atk) * 100;
  if (st.spd) b.gearSpdPct = (Number(b.gearSpdPct) || 0) + Number(st.spd) * 100;
  if (st.skill) b.gearSkillPct = (Number(b.gearSkillPct) || 0) + Number(st.skill) * 100;
  if (st.crit) b.gearCritPct = (Number(b.gearCritPct) || 0) + Number(st.crit) * 100;
  if (st.cdr) b.gearCdrPct = (Number(b.gearCdrPct) || 0) + Number(st.cdr) * 100;
  return b;
}

function baseDps(build) {
  const stats = calcStats(build);
  return calcDps(build, stats).dps;
}

// Top weapons for the current build (level-filtered, ranked by DPS).
function recommendWeapons(build, limit = 5, wtFilter = '') {
  const b = build || {};
  const level = Number(b.level) || 1;
  const skill = SKILLS[b.skillId] || SKILLS.q || { d: '', type: 'phys' };
  const usesMatk = parseSkill(skill).usesMatk;
  // Candidate weapons replace the equipped one; build is base stats without weapon bonus stats.
  const base = Object.assign({}, b, { weaponAtk: 0, weaponMatk: 0 });
  const equipped = b.weaponName ? findItemByName(b.weaponName) : null;
  const current = equipped ? baseDps(applyItem(base, equipped, usesMatk)) : baseDps(base);
  const out = [];
  for (const it of LAB_ITEMS) {
    if (it.s !== 'weapon' || (it.lv || 1) > level) continue;
    if (Array.isArray(wtFilter) ? (wtFilter.length && !wtFilter.includes(it.wt)) : (wtFilter && it.wt !== wtFilter)) continue;
    const dps = baseDps(applyItem(base, it, usesMatk));
    out.push({ item: it, dps, gainPct: current > 0 ? ((dps - current) / current) * 100 : 0 });
  }
  out.sort((a, c) => c.dps - a.dps);
  return out.slice(0, limit);
}

// Weapons the job can use at this level, for the build simulator picker.
function listSimWeapons(level, jobId) {
  const lv = Number(level) || 1;
  const wt = JOB_WT[jobId] || null;
  const arr = Array.isArray(wt) ? wt : (wt ? [wt] : []);
  return LAB_ITEMS.filter((it) => it.s === 'weapon' && (it.lv || 1) <= lv && (!arr.length || arr.includes(it.wt)))
    .sort((a, b) => (b.lv || 1) - (a.lv || 1) || String(a.n).localeCompare(String(b.n), 'th'));
}

// Items for one gear slot the hero can wear at this level (simulator picker).
function listSimArmor(slot, level) {
  const lv = Number(level) || 1;
  return LAB_ITEMS.filter((it) => it.s === slot && (it.lv || 1) <= lv)
    .sort((a, b) => (b.lv || 1) - (a.lv || 1) || String(a.n).localeCompare(String(b.n), 'th'));
}

// Top armor/accessory per slot (level-filtered, ranked by a simple score).
function recommendArmor(build, slot, limit = 3) {
  const b = build || {};
  const level = Number(b.level) || 1;
  const out = [];
  for (const it of LAB_ITEMS) {
    if (it.s !== slot || (it.lv || 1) > level) continue;
    const st = it.st || {};
    const score = (Number(st.def) || 0) * 2 + (Number(st.mdef) || 0) * 2 + (Number(st.hp) || 0) * 0.5
      + (Number(st.vit) || 0) * 3 + (Number(st.str) || 0) * 2 + (Number(st.int) || 0) * 2
      + (Number(st.dex) || 0) * 2 + (Number(st.agi) || 0) * 2 + (Number(st.luk) || 0) * 2
      + (Number(st.skill) || 0) * 100 + (Number(st.crit) || 0) * 100 + (Number(st.cdr) || 0) * 100
      + (Number(st.atk) || 0) * 100 + (Number(st.spd) || 0) * 100;
    out.push({ item: it, score });
  }
  out.sort((a, c) => c.score - a.score);
  return out.slice(0, limit);
}

// Best rune for a skill, compared against the rune actually equipped on that skill.
function runeAdviceForSkill(build, skillId, equipped) {
  const sk = SKILLS[skillId];
  if (!sk || !sk.active || !/%/.test(sk.d || '')) return null;
  const eqKind = equipped && RUNES[equipped.kind] ? equipped.kind : '';
  const eqTier = equipped ? Math.max(0, Math.min(2, (Number(equipped.tier) || 1) - 1)) : 0;
  // Base is always the equipped rune (never the calculator's selected rune).
  const b = Object.assign({}, build || {}, { skillId, runeId: eqKind, runeTier: eqKind ? eqTier : 0 });
  const best = compareRunes(b, 5, skillId)[0] || null;
  return { currentRuneId: eqKind, currentTier: eqKind ? eqTier : 0, best };
}

function bossSetOfItem(itemId) {
  if (!itemId) return null;
  const hit = LAB_BOSS_SETS.find((b) => b.hat === itemId || b.acc === itemId || (Array.isArray(b.w) && b.w.includes(itemId)));
  return hit ? Object.assign({}, hit, { hatItem: findItemById(hit.hat), accItem: findItemById(hit.acc) }) : null;
}

// Board (keystone) branches, boss relics and boss-drop items from the wikimer lab data.
function boardInfo(level) {
  const lv = Array.isArray(LAB_BOARD.lv) ? LAB_BOARD.lv : [];
  const branches = (LAB_BOARD.branches || []).map((key) => Object.assign({ key }, (LAB_BOARD.text || {})[key] || {}));
  return {
    most: Number(LAB_BOARD.most) || 3,
    reset: Number(LAB_BOARD.reset) || 0,
    lv,
    points: lv.filter((x) => (Number(level) || 0) >= x).length,
    branches,
  };
}

// Per-step effect text with its numeric total (e.g. "ดาเมจต่อเนื่อง +5%" x2 -> "ดาเมจต่อเนื่อง +10%").
function boardStepTotal(small, steps) {
  const m = /([+\-−]?\d+(?:\.\d+)?)\s*%/.exec(String(small || ''));
  if (!m) return '';
  const neg = m[1].startsWith('-') || m[1].startsWith('−');
  const n = Math.round(Math.abs(Number(m[1])) * steps * 10) / 10;
  if (!Number.isFinite(n)) return '';
  const label = String(small).replace(m[0], '').trim();
  return `${label} ${n === 0 ? '0' : (neg ? '−' : '+') + n}%`.trim();
}

// Simulate board (keystone) point allocation: steps per branch, capped by the level's points.
function boardSim(steps, level) {
  const info = boardInfo(level);
  const src = steps || {};
  const clamp = (v) => Math.max(0, Math.min(info.most, Number(v) || 0));
  const rows = info.branches.map((b) => {
    const k = clamp(src[b.key]);
    return { key: b.key, n: b.n, steps: k, max: info.most, small: b.small, stepTotal: k > 0 ? boardStepTotal(b.small, k) : '', full: k >= info.most, gain: b.gain, price: b.price };
  });
  const used = rows.reduce((sum, r) => sum + r.steps, 0);
  return { points: info.points, used, left: info.points - used, over: Math.max(0, used - info.points), rows, max: info.most, reset: info.reset, lv: info.lv, nextLv: info.lv.find((x) => x > (Number(level) || 0)) || 0 };
}

function bossRelics() {
  const list = (LAB_RELICS.order || []).map((key) => Object.assign({ key }, (LAB_RELICS.list || {})[key] || {}));
  return { wear: Number(LAB_RELICS.wear) || 0, list };
}

function listBossItems() {
  const set = new Set(LAB_BOSS_ITEM_IDS);
  return LAB_ITEMS.filter((it) => set.has(it.id));
}

function listCards() {
  return LAB_CARDS;
}

function listBossSets() {
  return LAB_BOSS_SETS.map((b) => Object.assign({}, b, {
    hatItem: findItemById(b.hat),
    accItem: findItemById(b.acc),
  }));
}

// Compare every rune (and tier) for the current build, ranked by DPS.
function compareRunes(build, limit = 8, skillId = '') {
  const b = build || {};
  const base = baseDps(b);
  const compat = skillId ? new Set(runesForSkill(skillId)) : null;
  const tierPref = Math.max(0, Number(b.runeTier) || 0);
  const out = [];
  for (const [id, rune] of Object.entries(RUNES)) {
    if (compat && compat.size && !compat.has(id)) continue;
    const tiers = Array.isArray(rune.t) ? rune.t : [];
    const count = Math.max(1, tiers.length);
    // Compare at the tier of the current rune (or max tier when no rune is set).
    const tier = b.runeId ? Math.min(tierPref, count - 1) : count - 1;
    const nb = Object.assign({}, b, { runeId: id, runeTier: tier });
    const dps = baseDps(nb);
    out.push({ runeId: id, name: rune.n || id, tier, text: tiers[tier] || '', dps, gainPct: base > 0 ? ((dps - base) / base) * 100 : 0 });
  }
  out.sort((a, c) => c.dps - a.dps);
  return out.slice(0, limit);
}

// Helpers for the measurement log: turn observed game numbers into suggested calculator settings.
function labMeasureDef(input) {
  const rawVal = input && input.rawDef !== undefined ? Number(input.rawDef) : 0;
  const pierceVal = input && input.pierce !== undefined ? Number(input.pierce) : 0;
  const before = Number(input && input.before);
  const after = Number(input && input.after);
  if (!Number.isFinite(rawVal) || !Number.isFinite(pierceVal) || !(before > 0) || !Number.isFinite(before) || !(after >= 0) || !Number.isFinite(after)) return { ok: false };
  const rawDef = Math.max(0, Math.min(90, rawVal));
  const pierce = Math.max(0, Math.min(100, pierceVal));
  const observedReductionPct = Math.max(0, Math.min(100, (1 - after / before) * 100));
  const expectedReductionPct = rawDef * (1 - pierce / 100);
  const impliedDefPct = pierce < 100 ? Math.max(0, Math.min(100, observedReductionPct / (1 - pierce / 100))) : observedReductionPct;
  return { ok: true, observedReductionPct, expectedReductionPct, impliedDefPct, diffPts: observedReductionPct - expectedReductionPct };
}

function labMeasureDelay(input) {
  const measuredSec = Number(input && input.measuredSec);
  const baseVal = input && input.baseCycleSec !== undefined ? Number(input.baseCycleSec) : 0;
  if (!(measuredSec > 0) || !Number.isFinite(measuredSec) || !Number.isFinite(baseVal)) return { ok: false };
  const baseCycleSec = Math.max(0, baseVal);
  const otherDelaySec = Math.max(0, measuredSec - baseCycleSec);
  return { ok: true, measuredSec, baseCycleSec, otherDelaySec: Math.round(otherDelaySec * 100) / 100 };
}

function labMeasureReaction(input) {
  const before = Number(input && input.before);
  const after = Number(input && input.after);
  if (!(before > 0) || !Number.isFinite(before) || !(after >= 0) || !Number.isFinite(after)) return { ok: false };
  const rawGainPct = (after / before - 1) * 100;
  return { ok: true, rawGainPct, gainPct: Math.max(0, Math.min(500, Math.round(rawGainPct * 10) / 10)) };
}

function labMeasureArmor(input) {
  const before = Number(input && input.before);
  const after = Number(input && input.after);
  const expectedMult = Number(input && input.expectedMult);
  if (!(before > 0) || !Number.isFinite(before) || !(after >= 0) || !Number.isFinite(after) || !(expectedMult > 0) || !Number.isFinite(expectedMult)) return { ok: false };
  const measuredMult = after / before;
  return { ok: true, measuredMult, expectedMult, diffPct: (measuredMult / expectedMult - 1) * 100 };
}

const result = {
  labMeasureDef,
  labMeasureDelay,
  labMeasureReaction,
  labMeasureArmor,
  STATS,
  statCost,
  statCap,
  statusPointsAt,
  calcStats,
  calcDps,
  calcAllSkills,
  checkSkillBuild,
  elementMultiplier,
  skillIsArea,
  boardRelicMods,
  totalStatCost,
  suggestStats,
  parseSkill,
  parseRune,
  cardModsOf,
  cardSimList,
  listSimWeapons,
  listSimArmor,
  runeCodeInfo,
  labBuildFromGame,
  SLOT_LABELS,
  WT_LABELS,
  JOB_WT,
  listWeaponTypes,
  findItemByName,
  findItemById,
  setOfItem,
  setPieces,
  runesForSkill,
  runeAdviceForSkill,
  bossSetOfItem,
  listBossSets,
  listCards,
  boardInfo,
  boardSim,
  bossRelics,
  listBossItems,
  applyItem,
  recommendWeapons,
  recommendArmor,
  compareRunes,
};

if (typeof globalThis !== 'undefined') globalThis.LabCalc = result;
export { labMeasureDef, labMeasureDelay, labMeasureReaction, labMeasureArmor, STATS, statCost, statCap, statusPointsAt, calcStats, calcDps, calcAllSkills, checkSkillBuild, elementMultiplier, skillIsArea, boardRelicMods, totalStatCost, suggestStats, parseSkill, parseRune, cardModsOf, cardSimList, listSimWeapons, listSimArmor, runeCodeInfo, labBuildFromGame, SLOT_LABELS, WT_LABELS, JOB_WT, listWeaponTypes, findItemByName, findItemById, setOfItem, setPieces, runesForSkill, runeAdviceForSkill, bossSetOfItem, listBossSets, listCards, boardInfo, boardSim, bossRelics, listBossItems, applyItem, recommendWeapons, recommendArmor, compareRunes };
export default result;
