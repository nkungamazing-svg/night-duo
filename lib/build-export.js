'use strict';

/* ห้องแล็บ wikimer แยกบิลด์ A/B จากชื่อบิลด์
 * ถ้าสองจอส่งชื่อเดียวกัน ห้องแล็บจะเขียนทับช่องเดิม
 * จึงเติมชื่อจอลงในชื่อบิลด์ก่อนส่ง เพื่อให้แต่ละจอมีชื่อไม่ซ้ำ */
function labelBuildCode(code, slotIndex) {
  if (typeof code !== 'string' || !code) return code;

  let pack;
  try {
    pack = JSON.parse(Buffer.from(code, 'base64url').toString('utf8'));
  } catch {
    return code;
  }
  if (!pack || typeof pack !== 'object') return code;

  const index = Math.max(0, Number(slotIndex) || 0);
  const label = `จอ ${index + 1}`;
  const original = String(
    (pack.buildFull && pack.buildFull.name)
    || (pack.me && pack.me.name)
    || ''
  ).trim();
  const name = original ? `${original} · ${label}` : label;

  if (pack.buildFull && typeof pack.buildFull === 'object') pack.buildFull.name = name;
  if (pack.me && typeof pack.me === 'object') pack.me.name = name;

  return Buffer.from(JSON.stringify(pack), 'utf8').toString('base64url');
}

module.exports = { labelBuildCode };
