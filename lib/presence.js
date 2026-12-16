'use strict';

/* ตัวสร้างข้อความ Discord Rich Presence (pure — ไม่แตะ Electron)
 * ทดสอบได้ด้วย node:test โดยไม่ต้องเปิดแอป */

// ไอคอนอาชีพสำหรับบรรทัด presence ตอนเปิดหลายจอ
// ที่มา: play.nightcamp.app/wiki/jobs.html (49 อาชีพ) — 4 สายหลัก + สายซามูไร + สายนักเดินทาง (อาชีพแรก)
const JOB_LINES = [
  { icon: '🎒', ids: ['traveler'] },
  { icon: '⚔️', ids: ['samurai', 'bloodsamurai', 'windsamurai'] },
  { icon: '🛡️', ids: ['knight', 'paladin', 'dragonknight', 'swordmaster', 'berserker', 'dawnwarden', 'dragonbound', 'starblade', 'bloodmoon'] },
  { icon: '🔮', ids: ['mage', 'archmage', 'warlock', 'firemage', 'icemage', 'astral', 'hexlord', 'starcore', 'winterlord'] },
  { icon: '🏹', ids: ['archer', 'ranger', 'wolfhunter', 'bard', 'gunslinger', 'moonsniper', 'packalpha', 'maestro', 'outlaw'] },
  { icon: '🗡️', ids: ['rogue', 'assassin', 'shinobi', 'reaper', 'puppeteer', 'eclipse', 'shadowlord', 'harvester', 'showmaster'] },
  { icon: '✨', ids: ['priest', 'bishop', 'monk', 'lightkeeper', 'wisp', 'starsaint', 'meteorfist', 'beacon', 'starshepherd'] }
];
const JOB_ID_ICON = new Map();
for (const line of JOB_LINES) for (const id of line.ids) JOB_ID_ICON.set(id, line.icon);

// สำรอง: ถ้าเกมส่งชื่อ/รหัสที่ไม่ตรงตาราง ให้เดาจากคำในชื่อ
const JOB_ICON_RULES = [
  [/(samurai|ronin|katana|ซามูไร|โรนิน)/i, '⚔️'],
  [/(knight|paladin|sword|berserk|blade|ดาบ|อัศวิน|นักรบ)/i, '🛡️'],
  [/(mage|wizard|warlock|astral|เวท|จอมเวท)/i, '🔮'],
  [/(archer|ranger|hunter|bard|gun|sniper|ธนู|นักยิง|นักดนตรี|ปืน)/i, '🏹'],
  [/(rogue|assassin|shinobi|reaper|puppeteer|shadow|โจร|นักฆ่า|ลอบเร้น)/i, '🗡️'],
  [/(priest|bishop|monk|light|wisp|shepherd|นักบวช|พระ|หมอ|แสง)/i, '✨'],
  [/(traveler|นักเดินทาง)/i, '🎒']
];

// Discord จำกัดข้อความ 128 ตัวอักษร และตัดกลาง surrogate pair ได้ถ้าใช้ slice()
// ใช้ Array.from เพื่อนับตาม code point และเติม … เมื่อเกิน
function clipText(value, max = 128) {
  const chars = Array.from(String(value ?? ''));
  if (chars.length <= max) return chars.join('');
  return chars.slice(0, Math.max(0, max - 1)).join('') + '…';
}

function jobIcon(job, jobName) {
  const id = String(job || '').toLowerCase().replace(/[\s_-]/g, '');
  const exact = JOB_ID_ICON.get(id);
  if (exact) return exact;
  const key = `${job || ''} ${jobName || ''}`;
  for (const [re, icon] of JOB_ICON_RULES) if (re.test(key)) return icon;
  return '⚔️';
}

function xpPctFor(hero, kind = 'base') {
  if (!hero) return null;
  const job = kind === 'job';
  const maxed = job
    ? hero.jobMax > 0 && hero.jobLv >= hero.jobMax
    : hero.lvMax > 0 && hero.lv >= hero.lvMax;
  const current = Number(job ? hero.jobXp : hero.xp);
  const next = Number(job ? hero.jobXpNext : hero.xpNext);
  if (!Number.isFinite(current)) return null;
  if (maxed || (next > 0 && current >= next)) return 100;
  if (!(next > 0)) return null;
  return Math.max(0, Math.min(99, Math.round((current / next) * 100)));
}

function expText(hero) {
  const base = xpPctFor(hero, 'base');
  const job = xpPctFor(hero, 'job');
  const parts = [];
  if (base !== null) parts.push(`EXP ${base}%`);
  if (job !== null) parts.push(`Job ${job}%`);
  return parts.join(' · ');
}

function buildPresence({ activeSlots = [], tabById = new Map(), slotHero = () => null, version = '', nightActive = false, screenCount = 0 } = {}) {
  if (activeSlots.length === 0) {
    return {
      sig: `idle|${screenCount}`,
      details: 'พักอยู่',
      state: `⚙️${version} · ${screenCount} 🖥️`,
      largeImageText: '',
      smallImageKey: 'status_sleep'
    };
  }

  const maps = [];
  for (const slot of activeSlots) {
    const tab = tabById.get(slot.index);
    if (tab && tab.mapName) maps.push(tab.mapName);
  }
  const uniqueMaps = [...new Set(maps)];
  const statusKey = nightActive ? 'status_nightmode' : 'status_playing';
  const hasHero = activeSlots.some((slot) => {
    const tab = tabById.get(slot.index);
    return tab && tab.heroName;
  });

  let heroText;
  if (!hasHero) {
    heroText = 'ไม่ได้อยู่ในเกม';
  } else if (activeSlots.length === 1 || nightActive) {
    // Night Mode: แสดงชื่อ + EXP ของจอแรกที่มีข้อมูล แม้จอจะหลับหรือเปิด 2–3 จอ
    const slot = nightActive
      ? activeSlots.find((candidate) => {
          const tab = tabById.get(candidate.index);
          return tab && tab.heroName;
        }) || activeSlots[0]
      : activeSlots[0];
    const tab = tabById.get(slot.index);
    const hero = slotHero(slot.index);
    const base = `${tab.heroName} Lv.${tab.lv || '?'} (${tab.jobLv || '?'})`;
    const exp = expText(hero);
    heroText = exp ? `${base} · ${exp}` : base;
  } else {
    // 2+ จอ: ไม่ใส่ชื่อ (ยาวเกินบรรทัด) — ใช้ "ไอคอนอาชีพ + เลเวล" ต่อจอ คั่นด้วย |
    heroText = activeSlots.map((slot) => {
      const tab = tabById.get(slot.index) || {};
      return `${jobIcon(tab.job, tab.jobName)} ${tab.lv || '?'}`;
    }).join(' | ');
  }

  // Discord ตัดบรรทัด state สั้นกว่าที่คิด: เปิดหลายจอที่คนละแมพจึงแสดงชื่อแมพแรก
  // แล้วบอกจำนวนแมพที่เหลือด้วย +N แทนการยัดทุกชื่อจนจอตัดเป็น "2..."
  const mapLabel = uniqueMaps.length > 1
    ? `${clipText(uniqueMaps[0], 26)} +${uniqueMaps.length - 1}`
    : clipText(uniqueMaps[0], 36);
  const state = uniqueMaps.length
    ? `📌${mapLabel} · ${screenCount} 🖥️`
    : `⚙️${version} · ${screenCount} 🖥️`;
  const largeImageText = clipText(uniqueMaps.length ? uniqueMaps.join(' | ') : '');
  const details = clipText(heroText);

  return {
    sig: `${details}|${state}|${largeImageText}|${statusKey}`,
    details,
    state,
    largeImageText,
    smallImageKey: statusKey
  };
}

module.exports = { JOB_LINES, jobIcon, xpPctFor, expText, buildPresence, clipText };
