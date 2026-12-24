'use strict';

/* ตัวสร้างข้อความ Discord Rich Presence (pure — ไม่แตะ Electron)
 * ทดสอบได้ด้วย node:test โดยไม่ต้องเปิดแอป */

// ไอคอนอาชีพสำหรับบรรทัด presence — แยกไอคอนเฉพาะทุกอาชีพ (49 อาชีพ)
// ที่มา: play.nightcamp.app/wiki/jobs.html — 4 สายหลัก + สายซามูไร + สายนักเดินทาง (อาชีพแรก)
const JOB_LINES = [
  { icon: '🎒', ids: ['traveler'] },
  // สายซามูไร
  { icon: '⚔️', ids: ['samurai'] },
  { icon: '🩸', ids: ['bloodsamurai'] },
  { icon: '🌪️', ids: ['windsamurai'] },
  // สายนักรบ
  { icon: '🛡️', ids: ['knight'] },
  { icon: '⚜️', ids: ['paladin'] },
  { icon: '🐉', ids: ['dragonknight'] },
  { icon: '🗡️', ids: ['swordmaster'] },
  { icon: '🪓', ids: ['berserker'] },
  { icon: '🌅', ids: ['dawnwarden'] },
  { icon: '🐲', ids: ['dragonbound'] },
  { icon: '🌠', ids: ['starblade'] },
  { icon: '🌕', ids: ['bloodmoon'] },
  // สายจอมเวท
  { icon: '🔮', ids: ['mage'] },
  { icon: '🧙', ids: ['archmage'] },
  { icon: '😈', ids: ['warlock'] },
  { icon: '🔥', ids: ['firemage'] },
  { icon: '❄️', ids: ['icemage'] },
  { icon: '🌌', ids: ['astral'] },
  { icon: '👁️', ids: ['hexlord'] },
  { icon: '💫', ids: ['starcore'] },
  { icon: '🧊', ids: ['winterlord'] },
  // สายนักธนู
  { icon: '🏹', ids: ['archer'] },
  { icon: '🌲', ids: ['ranger'] },
  { icon: '🐺', ids: ['wolfhunter'] },
  { icon: '🎶', ids: ['bard'] },
  { icon: '🔫', ids: ['gunslinger'] },
  { icon: '🌙', ids: ['moonsniper'] },
  { icon: '🐾', ids: ['packalpha'] },
  { icon: '🎼', ids: ['maestro'] },
  { icon: '🤠', ids: ['outlaw'] },
  // สายลอบเร้น
  { icon: '🗝️', ids: ['rogue'] },
  { icon: '🎯', ids: ['assassin'] },
  { icon: '💨', ids: ['shinobi'] },
  { icon: '☠️', ids: ['reaper'] },
  { icon: '🎭', ids: ['puppeteer'] },
  { icon: '🌘', ids: ['eclipse'] },
  { icon: '🌑', ids: ['shadowlord'] },
  { icon: '🌾', ids: ['harvester'] },
  { icon: '🎪', ids: ['showmaster'] },
  // สายนักบวช
  { icon: '✨', ids: ['priest'] },
  { icon: '⛪', ids: ['bishop'] },
  { icon: '🧘', ids: ['monk'] },
  { icon: '🏮', ids: ['lightkeeper'] },
  { icon: '💠', ids: ['wisp'] },
  { icon: '⭐', ids: ['starsaint'] },
  { icon: '☄️', ids: ['meteorfist'] },
  { icon: '🔆', ids: ['beacon'] },
  { icon: '🌟', ids: ['starshepherd'] }
];
const JOB_ID_ICON = new Map();
for (const line of JOB_LINES) for (const id of line.ids) JOB_ID_ICON.set(id, line.icon);

// สำรอง: ถ้าเกมส่งชื่อ/รหัสที่ไม่ตรงตาราง ให้เดาจากคำในชื่อ (กฎเฉพาะก่อนกฎกว้าง)
const JOB_ICON_RULES = [
  [/(blood.?samurai)/i, '🩸'],
  [/(wind.?samurai)/i, '🌪️'],
  [/(samurai|ronin|katana|ซามูไร|โรนิน)/i, '⚔️'],
  [/(blood.?moon)/i, '🌕'],
  [/(dragon.?knight)/i, '🐉'],
  [/(dragon.?bound)/i, '🐲'],
  [/(dawn.?warden)/i, '🌅'],
  [/(star.?blade)/i, '🌠'],
  [/(sword.?master)/i, '🗡️'],
  [/(berserk)/i, '🪓'],
  [/(paladin)/i, '⚜️'],
  [/(knight|อัศวิน)/i, '🛡️'],
  [/(arch.?mage)/i, '🧙'],
  [/(fire.?mage)/i, '🔥'],
  [/(ice.?mage)/i, '❄️'],
  [/(winter.?lord)/i, '🧊'],
  [/(star.?core)/i, '💫'],
  [/(hex.?lord)/i, '👁️'],
  [/(astral)/i, '🌌'],
  [/(warlock)/i, '😈'],
  [/(mage|wizard|เวท|จอมเวท)/i, '🔮'],
  [/(wolf.?hunter)/i, '🐺'],
  [/(pack.?alpha)/i, '🐾'],
  [/(moon.?sniper)/i, '🌙'],
  [/(gun.?slinger)/i, '🔫'],
  [/(maestro)/i, '🎼'],
  [/(bard|นักดนตรี)/i, '🎶'],
  [/(outlaw)/i, '🤠'],
  [/(ranger)/i, '🌲'],
  [/(archer|hunter|sniper|ธนู|นักยิง|ปืน)/i, '🏹'],
  [/(shinobi|ninja|นินจา)/i, '💨'],
  [/(puppeteer)/i, '🎭'],
  [/(harvester)/i, '🌾'],
  [/(show.?master)/i, '🎪'],
  [/(shadow.?lord)/i, '🌑'],
  [/(eclipse)/i, '🌘'],
  [/(reaper)/i, '☠️'],
  [/(assassin|นักฆ่า)/i, '🎯'],
  [/(rogue|โจร|ลอบเร้น)/i, '🗝️'],
  [/(bishop)/i, '⛪'],
  [/(monk|พระ)/i, '🧘'],
  [/(light.?keeper)/i, '🏮'],
  [/(star.?saint)/i, '⭐'],
  [/(star.?shepherd)/i, '🌟'],
  [/(meteor.?fist)/i, '☄️'],
  [/(beacon)/i, '🔆'],
  [/(wisp)/i, '💠'],
  [/(priest|นักบวช|หมอ|แสง)/i, '✨'],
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
  const openCount = Math.max(0, Number(screenCount) || 0);
  if (activeSlots.length === 0) {
    const idleState = openCount > 0 ? `${openCount} จอหลับ` : 'ยังไม่มีจอเกม';
    return {
      sig: `idle|${openCount}|${nightActive ? 'night' : 'normal'}`,
      details: 'พักอยู่',
      state: nightActive ? `🌙 Night Mode · ${idleState}` : idleState,
      largeImageText: '',
      smallImageKey: 'status_sleep'
    };
  }

  const maps = [];
  const characters = [];
  for (const slot of activeSlots) {
    const tab = tabById.get(slot.index) || {};
    if (tab.mapName) maps.push(String(tab.mapName).trim());
    if (tab.heroName) {
      characters.push({
        index: slot.index,
        tab,
        summary: `${jobIcon(tab.job, tab.jobName)} Lv.${tab.lv || '?'}`
      });
    }
  }
  const uniqueMaps = [...new Set(maps.filter(Boolean))];
  const statusKey = nightActive ? 'status_nightmode' : 'status_playing';
  const awakeCount = activeSlots.length;
  const screenLabel = openCount > awakeCount ? `${awakeCount}/${openCount} จอ` : `${awakeCount} จอ`;
  let characterSummary = 'รอข้อมูลตัวละคร';
  if (characters.length === 1) {
    characterSummary = characters[0].summary;
  } else if (characters.length > 1) {
    characterSummary = characters.map((character) => character.summary).join(' | ');
  }
  const missingCharacters = Math.max(0, awakeCount - characters.length);
  if (characters.length > 0 && missingCharacters > 0) characterSummary += ` · +${missingCharacters} รอข้อมูล`;

  // Discord แสดงหัวข้อ “กำลังเล่น” อยู่แล้ว บรรทัดรายละเอียดจึงไม่ต้องซ้ำ
  // (Night Mode ยังคงคำนำไว้ เพราะเป็นสถานะคนละแบบกับตอนเล่นปกติ)
  const body = characters.length === 1 && awakeCount === 1 && openCount === 1
    ? characterSummary
    : `${screenLabel} · ${characterSummary}`;
  let details = nightActive ? `🌙 Night Mode · ${body}` : body;

  const mapLabel = uniqueMaps.length > 1
    ? `${clipText(uniqueMaps[0], 28)} +อีก ${uniqueMaps.length - 1} แมพ`
    : uniqueMaps.length === 1
      ? clipText(uniqueMaps[0], 36)
      : 'กำลังโหลดข้อมูลแมพ';
  let state = `📍${mapLabel}`;
  if (characters.length === 1) {
    const character = characters[0];
    const exp = expText(slotHero(character.index));
    if (exp) state += ` · ${exp}`;
  }

  // ป้องกันข้อความเกินขีดจำกัด Discord เมื่อเปิดหลายจอหรือชื่อแมพยาว
  details = clipText(details);
  state = clipText(state);
  const largeImageText = clipText(uniqueMaps.length ? uniqueMaps.join(' | ') : '');

  return {
    sig: `${details}|${state}|${largeImageText}|${statusKey}|${openCount}`,
    details,
    state,
    largeImageText,
    smallImageKey: statusKey
  };
}

module.exports = { JOB_LINES, jobIcon, xpPctFor, expText, buildPresence, clipText };
