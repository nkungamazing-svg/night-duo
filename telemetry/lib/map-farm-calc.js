/* สูตรคำนวณจุดฟาร์มจากเว็บวิกิแฟนเมด wikimer.pages.dev หน้า #farm
 * อ่านโค้ดฝั่งเว็บแล้วทำตามสูตรเดียวกัน: หาจุดวงฟาร์มที่ดีที่สุดจากจุดเกิดจริง
 * ข้อมูลจุดเกิด: wiki-farm-spawns.js (สแกนจุดเกิดทุกแมพจากเกม)
 * สูตรหลัก (เหมือนเว็บทุกข้อ):
 * - วงฟาร์มรัศมี R (ค่าตั้งต้น 130 หน่วยพิกเซลแผนที่ย่อ = 1300 หน่วยในเกม)
 * - มอนในวง: นับเฉพาะตัวที่ธาตุโจมตีเราไม่เป็น 0 (ตัวคูณ 0 = ฆ่าไม่ได้ คงเหลือเป็นตัวตายด้าน)
 * - ค่าเลือดเฉลี่ยมีประสิทธิภาพ = HP จริง / ตัวคูณธาตุ (ตีธาตุแรง = ตายไว)
 * - ค่า EXP เฉลี่ย = EXP ของจุดเกิด × ตัวคูณส่วนต่างเลเวล (gapMul) × บัฟ EXP
 * - อัตราฆ่า/นาที = น้อยกว่าระหว่าง (เพดานเกิดใหม่) กับ (เพดานฆ่า)
 *   เพดานเกิดใหม่ = จำนวนมอนในวง × 60 / เวลาเกิดใหม่ × ตัวคูณการกลับมาเกิดในวง
 *   เพดานฆ่า = 60 / (เวลาสู้ + เวลาเดินหาตัวถัดไป)
 *   เวลาสู้ = ค่าเลือดเฉลี่ย / DPS ของเรา (ประมาณจากค่ากลางของเกม)
 *   เวลาเดิน = ระยะห่างเฉลี่ยระหว่างมอนในวง ลบระยะโจมตีถึงตัว หารด้วยความเร็วเดิน
 * - EXP/นาที = อัตราฆ่า/นาที × ค่า EXP เฉลี่ย แล้วเรียงมากไปน้อย
 * ค่านี้เป็นค่าประมาณของเว็บวิกิ ไม่ใช่ค่าจากเกมโดยตรง */
import farmData from './wiki-farm-spawns.js';

export const FARM_RESPAWN_SEC = Number(farmData?.respawn) > 0 ? Number(farmData.respawn) : 22;
export const FARM_GAP_TABLE = Array.isArray(farmData?.gap) && farmData.gap.length
  ? farmData.gap.map(r => [Number(r[0]) || 0, Number(r[1]) || 0.05])
  : [[3, 1], [8, 0.7], [14, 0.4], [20, 0.2], [999, 0.05]];
export const FARM_WALK_SPEED = 310; // หน่วยในเกมต่อวินาที (ค่าของเว็บวิกิ: js/game.js run speed)
// ที่มาของข้อมูลจุดเกิด (snapshot ของเว็บวิกิ ไม่ใช่ข้อมูลสดจากเกม) — แนบมากับผลคำนวณทุกครั้ง
// ให้หน้าจอโชว์ว่าเป็นค่าประมาณและบอกอายุข้อมูลได้ ไม่แอบอ้างว่าเป็นเลขจากเกม
export const FARM_DATA_META = Object.freeze({
  source: String(farmData?.source || 'wikimer.pages.dev/#farm'),
  farmVersion: String(farmData?.farmVersion || ''),
  dbVersion: String(farmData?.dbVersion || ''),
  at: String(farmData?.at || ''),
});
const FARM_REFILL_K = [[200, 0.05], [300, 0.1], [400, 0.2], [500, 0.4], [600, 0.55], [700, 0.75], [800, 0.85], [900, 0.95], [1000, 1]];
export const FARM_DEFAULT_RING_PX = 130; // รัศมีวงฟาร์มเป็นพิกเซลแผนที่ย่อ (1 พิกเซล = 10 หน่วยในเกม)

export function farmGapMul(diff, table = FARM_GAP_TABLE) {
  const d = Math.abs(Number(diff) || 0);
  for (const [maxDiff, mul] of table) {
    if (d <= maxDiff) return mul;
  }
  return 0.05;
}

export function farmRefillK(ringUnits) {
  const Rg = Number(ringUnits) || 0;
  if (Rg >= 1000) return 1;
  for (let i = FARM_REFILL_K.length - 1; i >= 0; i--) {
    if (Rg >= FARM_REFILL_K[i][0]) {
      const a = FARM_REFILL_K[i];
      const b = FARM_REFILL_K[i + 1];
      if (!b) return a[1];
      return a[1] + (b[1] - a[1]) * (Rg - a[0]) / (b[0] - a[0]);
    }
  }
  return 0.05;
}

const spawnMaps = new Map();
if (Array.isArray(farmData?.maps)) {
  for (const m of farmData.maps) {
    if (m && typeof m.id === 'string' && Array.isArray(m.s)) spawnMaps.set(m.id, m);
  }
}

export function hasFarmSpawns(mapId) {
  return spawnMaps.has(String(mapId || ''));
}
export function farmMapDims(mapId) {
  const m = spawnMaps.get(String(mapId || ''));
  if (!m) return null;
  return { w: Number(m.W) || 0, h: Number(m.H) || 0 };
}
export function farmRingSpawns(mapId, cx, cy, R) {
  const m = spawnMaps.get(String(mapId || ''));
  if (!m) return [];
  const r2 = (Number(R) > 0 ? Number(R) : FARM_DEFAULT_RING_PX) ** 2;
  const out = [];
  for (const s of m.s) {
    const dx = Number(s[2]) - cx;
    const dy = Number(s[3]) - cy;
    if (dx * dx + dy * dy > r2) continue;
    const t = m.t[s[0]];
    if (!t) continue;
    out.push({ x: Number(s[2]), y: Number(s[3]), type: String(t[0]), element: String(t[1] || 'neutral'), boss: !!t[2], lv: Number(s[1]) || 0 });
  }
  return out;
}

/* แคชผลวงที่ดีที่สุดต่อ (แมพ, เลเวล, ธาตุหลัก, รัศมี, ระดับ DPS) — ข้อมูลจุดเกิดเป็นค่าคงที่ในตัวโปรแกรม
 * เลขจึงซ้ำเดิมทุกครั้งที่เลเวลและธาตุหลักไม่เปลี่ยน การคำนวณซ้ำทุก 500ms ตอนอยู่หน้าแมพLv
 * จึงไม่จำเป็น cache นี้อยู่ในโมดูลนี้ที่เดียว ไม่ผูกกับ engine instance ใด ๆ
 * คีย์รวมระดับ DPS แบบหยาบ (ปัดขึ้นลงทีละขั้น ×1.25) เพื่อไม่ให้ DPS จริงที่ขยับทุกวินาที
 * ล้างแคชทิ้งทุกครั้ง: คำนวณใหม่เฉพาะตอนระดับค้างข้ามขั้นเท่านั้น */
export function farmDpsBucket(dps) {
  const d = Number(dps) || 0;
  if (!(d > 0)) return 0;
  return Math.round(Math.pow(1.25, Math.round(Math.log(d) / Math.log(1.25))));
}
const bestRingCache = new Map();
export function bestFarmRingCached(mapId, opts = {}) {
  const key = `${String(mapId || '')}|${Number(opts.heroLv) || 1}|${opts.mainEl || 'neutral'}|${Number(opts.ringPx) || FARM_DEFAULT_RING_PX}|${farmDpsBucket(opts.dps)}`;
  if (bestRingCache.has(key)) return bestRingCache.get(key);
  const ring = bestFarmRing(mapId, opts);
  if (bestRingCache.size > 400) bestRingCache.clear();
  bestRingCache.set(key, ring);
  return ring;
}
export function clearFarmRingCache() { bestRingCache.clear(); }

/* ค่าเลือดกลางของมอนเลเวลเดียวกัน (ใช้ประมาณ DPS ของเรา เหมือนเว็บวิกิ):
 * เก็บเลือดของจุดเกิดทุกแมพที่เลเวลต่างจากเลเวลเราไม่เกินหน้าต่างที่ขยายทีละขั้น
 * จนกว่าจะได้อย่างน้อย 15 ตัว แล้วใช้ค่ากลาง (มัธยฐาน) */
let refHpCache = new Map();
export function farmRefHp(heroLv) {
  const L = Number(heroLv) > 0 ? Number(heroLv) : 1;
  if (refHpCache.has(L)) return refHpCache.get(L);
  let hs = [];
  for (let w = 1; w <= 9 && hs.length < 15; w += 2) {
    hs = [];
    for (const m of spawnMaps.values()) {
      for (const s of m.s) {
        const t = m.t[s[0]];
        if (t && t[2]) continue; // ข้ามชนิดบอส
        if (Math.abs(Number(s[1]) - L) <= w) hs.push(Number(s[4]) || 0);
      }
    }
    hs = hs.filter(v => v > 0);
  }
  hs.sort((a, b) => a - b);
  const v = hs.length ? hs[hs.length >> 1] : 1000;
  if (refHpCache.size > 400) refHpCache = new Map();
  refHpCache.set(L, v);
  return v;
}

/* ประเมินวงฟาร์มหนึ่งวงที่จุดศูนย์กลาง (cx, cy) พิกเซลแผนที่ย่อ
 * opts: { heroLv, ringPx, dps, mainEl, mulOf(atkEl, defEl), reachUnits, walkSpeed, buffMul }
 * คืนค่า null ถ้าแมพไม่มีข้อมูลจุดเกิด */
export function evalFarmRing(mapId, cx, cy, opts = {}) {
  const m = spawnMaps.get(String(mapId || ''));
  if (!m) return null;
  const heroLv = Number(opts.heroLv) > 0 ? Number(opts.heroLv) : 1;
  const R = Number(opts.ringPx) > 0 ? Number(opts.ringPx) : FARM_DEFAULT_RING_PX;
  const dps = Number(opts.dps) > 0 ? Number(opts.dps) : farmRefHp(heroLv) * 40 / 60;
  const mainEl = opts.mainEl || 'neutral';
  const buffMul = Number(opts.buffMul) > 0 ? Number(opts.buffMul) : 1;
  const reachUnits = Number(opts.reachUnits) >= 0 ? Number(opts.reachUnits) : 100;
  const walkSpeed = Number(opts.walkSpeed) > 0 ? Number(opts.walkSpeed) : FARM_WALK_SPEED;
  const mulOf = typeof opts.mulOf === 'function' ? opts.mulOf : (a, d) => (a === d ? 0.25 : 1);
  const r2 = R * R;
  let k = 0, n = 0, dead = 0, high = 0, sumEff = 0, sumVal = 0;
  const byType = new Map();
  for (const s of m.s) {
    const dx = Number(s[2]) - cx;
    const dy = Number(s[3]) - cy;
    if (dx * dx + dy * dy > r2) continue;
    n++;
    const t = m.t[s[0]];
    if (!t) continue;
    const lv = Number(s[1]) || 0;
    if (lv > heroLv + 8) high++;
    const typeId = String(t[0]);
    let rec = byType.get(typeId);
    if (!rec) { rec = { type: typeId, element: String(t[1] || 'neutral'), boss: !!t[2], count: 0, lvSum: 0, expSum: 0 }; byType.set(typeId, rec); }
    rec.count++;
    rec.lvSum += lv;
    rec.expSum += Number(s[5]) || 0;
    const mu = Number(mulOf(mainEl, t[1])) || 0;
    if (mu <= 0) { dead++; continue; }
    if (t[2]) continue; // เว็บวิกิตัดชนิดบอสออกจากวงฟาร์ม EXP ทุกค่าเฉลี่ย (types ยังโชว์ว่ามีบอสปนอยู่)
    k++;
    sumEff += (Number(s[4]) || 0) / mu;
    sumVal += (Number(s[5]) || 0) * farmGapMul(lv - heroLv) * buffMul;
  }
  const base = { n, k, dead, high, cx, cy, perMin: 0, kpm: 0, expPerKill: 0, effHp: 0, limit: null, walkShare: 0, types: [] };
  if (!k) return base;
  const avgEff = sumEff / k;
  const avgVal = sumVal / k;
  const Rg = R * 10;
  const spawnCap = k * 60 / FARM_RESPAWN_SEC * farmRefillK(Rg);
  const gapUnits = 0.5 * Math.sqrt(Math.PI * Rg * Rg / k);
  const walkS = Math.max(0, gapUnits - reachUnits) / walkSpeed;
  const fightS = avgEff / dps;
  const killCap = 60 / (fightS + walkS);
  const kpm = Math.min(spawnCap, killCap);
  base.perMin = Math.round(kpm * avgVal);
  base.kpm = Math.round(kpm * 10) / 10;
  base.expPerKill = Math.round(avgVal * 10) / 10;
  base.effHp = Math.round(avgEff);
  base.limit = killCap < spawnCap ? 'dmg' : 'spawn';
  base.walkShare = Math.round(100 * walkS / (fightS + walkS));
  base.types = [...byType.values()]
    .map(r => ({ type: r.type, element: r.element, boss: r.boss, count: r.count, avgLv: Math.round(r.lvSum / r.count) || 0, exp: Math.round(r.expSum / r.count) || 0 }))
    .sort((a, b) => b.count - a.count);
  return base;
}

/* หาวงฟาร์มที่ดีที่สุดของแมพ: ลองทุกจุดเกิดเป็นศูนย์กลาง (แบบเว็บวิกิ)
 * ค่าตั้งต้นเทียบทุกจุดเกิดให้ตัวเลขตรงกับมุมมองแผนที่ของเว็บ
 * โหมดเร็ว (full ไม่จริง) ใช้เฉพาะจุดเกิดของมอนทั่วไปเป็นศูนย์กลางยังไม่ข้ามบอส
 * เพราะตัวเลขในวงนับบอสเป็นตัวตายด้านอยู่แล้ว (k ไม่นับ) จุดศูนย์กลางที่เป็นบอสจึงไม่ทำให้วงดีขึ้น */
export function bestFarmRing(mapId, opts = {}) {
  const m = spawnMaps.get(String(mapId || ''));
  if (!m) return null;
  let best = null;
  for (const s of m.s) {
    const r = evalFarmRing(mapId, Number(s[2]), Number(s[3]), opts);
    if (r && (!best || r.perMin > best.perMin)) best = r;
  }
  return best;
}
