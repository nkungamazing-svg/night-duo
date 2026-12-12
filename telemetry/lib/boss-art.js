// รูปและธาตุของบอส (id รูป = id มอนใน assets/m) จากวิกิทางการของเกม
// ใช้จับคู่จากชื่อไทย/อังกฤษหรือ key ที่เกมส่งมา แม้ key จะไม่ตรงกับ id รูป
import { MONSTER_IMAGE_IDS } from './monster-images.js';

// รูปและธาตุของบอสแต่ละตัว (id รูป = id มอนใน assets/m)
// ที่มา: วิกิทางการของเกม (ชื่อไทย/อังกฤษ) เพื่อจับคู่แม้ข้อมูลจากเกมส่ง key มาไม่ตรงกับ id รูป
export const BOSSES = [
  ["bat_king", "ราชาค้างคาว", "Bat King", "shadow"],
  ["mushking", "ราชาเห็ดเรืองแสง", "Glowshroom King", "poison"],
  ["ant_queen", "นางพญามด", "Ant Queen", "earth"],
  ["crypt_lord", "ราชาสุสาน", "Grave King", "ghost"],
  ["lava_dragon", "มังกรลาวา", "Lava Dragon", "fire"],
  ["sb_ivy", "ไอวี่ ผู้ขโมยไฟ", "Ivy, the Fire Thief", "shadow"],
  ["sb_morrow", "หมอมอร์โรว์", "Doctor Morrow", "poison"],
  ["sb_raven", "ไรเวน พี่ชายในเงา", "Raven, the Brother in Shadow", "shadow"],
  ["sb_halvard", "ลอร์ดฮัลวาร์ด เจ้าด่านเกลือ", "Lord Halvard, Master of the Salt Gate", "earth"],
  ["sb_ignis", "อิกนิส ผู้ป้อนไฟ", "Ignis, the Fire Feeder", "fire"],
  ["sb_vosse", "มาจิสเตอร์วอสส์", "Magister Voss", "wind"],
  ["sb_gareth", "กาเรธ คำสาบานที่แตก", "Gareth, the Broken Oath", "holy"],
  ["sb_aldric", "กัปตันอัลดริก", "Captain Aldric", "neutral"],
  ["sb_gorm", "กอร์ม ราชาเขาอสูร", "Gorm, King of Demon Horns", "earth"],
  ["sb_candle", "มาดามแคนเดิล", "Madame Candle", "fire"],
  ["sb_quill", "บราเดอร์ควิลล์", "Brother Quill", "shadow"],
  ["sb_nocturne", "อาร์ชบิชอปโนคเทิร์น", "Archbishop Nocturne", "shadow"],
  ["sb_puppet1", "หุ่นหมายเลขหนึ่ง", "Puppet No. 1", "neutral"],
  ["sb_puppet6", "หุ่นที่ 6", "Puppet No. 6", "neutral"],
  ["sb_severin", "คาร์ดินัลเซเวริน", "Cardinal Severin", "holy"],
  ["hundred_string", "หุ่นร้อยเชือก", "Hundred-String Puppet", "neutral"],
  ["sb_lumen3", "ตาลูเมน · ไฟดวงสุดท้าย", "Old Lumen · The Last Flame", "fire"],
  ["aurelion", "ออเรเลียน ดาวที่ตกลงมา", "Aurelian, the Fallen Star", "holy"],
  ["dragon_mother", "แม่มังกรไพร", "Wildwood Dragon Mother", "earth"],
  ["sb_aurel", "นักบุญออเรล", "Saint Aurel", "holy"],
  ["sb_aurel2", "นักบุญออเรล · ดาวที่ตื่น", "Saint Aurel · The Awakened Star", "holy"],
  ["sb_puppet2", "หุ่นที่ 2", "Puppet No. 2", "neutral"],
  ["sb_puppet3", "หุ่นที่ 3", "Puppet No. 3", "neutral"],
  ["sb_puppet4", "หุ่นที่ 4", "Puppet No. 4", "neutral"],
  ["sb_puppet5", "หุ่นที่ 5", "Puppet No. 5", "neutral"],
  ["harlock", "ฮาร์เวน ผู้เก็บเกี่ยวยามดึก", "Harven, the Midnight Reaper", "shadow"],
  ["selene", "เซลีน นักธนูใต้เงาจันทร์", "Seline, Archer of the Moon's Shadow", "wind"],
  ["merrick", "เมอร์ริก ทวนแห่งบึงลึก", "Merrick, Spear of the Deep Marsh", "water"],
  ["victor", "วิกเตอร์ นักดาบหลุมศพ", "Victor, the Gravestone Swordsman", "ghost"],
  ["silas", "ซิลาส จอมเวทสปอร์", "Silas, the Spore Mage", "poison"],
  ["nyx", "นิกซ์ คนเลี้ยงภูตดวงไฟ", "Nix, the Wisp Keeper", "ghost"],
  ["bartho", "บาร์โธ มือปืนเหมืองร้าง", "Bartho, Gunslinger of the Abandoned Mine", "earth"],
  ["drakos", "ดราโกส นักรบคลั่งลาวา", "Dragos, the Lava-Mad Warrior", "fire"],
  ["oswin", "ออสวิน ช่างผสมยาพิษ", "Oswin, the Poison Mixer", "poison"],
  ["cassian", "แคสเซียน อัศวินถ่านคุ", "Cassian, the Smoldering Knight", "fire"],
  ["falk", "ฟัลค์ นักล่าลมหวีด", "Falk, the Whistlewind Hunter", "wind"],
  ["talon", "ทาลอน อัศวินมังกรรากดำ", "Talon, Blackroot Dragon Knight", "earth"],
  ["lyria", "ลิเรีย นักร้องในหมอก", "Liria, the Singer in the Mist", "water"],
  ["orla", "ออร์ลา ผู้จุดไฟบนเกาะ", "Orla, the Island Fire-Lighter", "fire"],
  ["rowan", "โรวัน คนนำทางที่หลงเอง", "Rowan, the Guide Who Got Lost", "wind"],
  ["iris", "ไอริส ดาบคู่แห่งด่านเกลือ", "Iris, Twin Swords of the Salt Gate", "wind"],
  ["inga", "อิงกา แม่มดน้ำแข็งเหนือ", "Inga, the Northern Ice Witch", "water"],
  ["elwin", "เอลวิน คนเลี้ยงหมาป่าทางเหนือ", "Elwin, the Northern Wolf Herder", "earth"],
  ["rook", "ร็อค ยามประตูที่ไม่เคยเปลี่ยนเวร", "Rock, the Gate Guard Who Never Changed Shifts", "earth"],
  ["pip", "พิพ เงาใต้สะพาน", "Pip, the Shadow Under the Bridge", "shadow"],
  ["casper", "แคสเปอร์ คนเชิดหุ่น", "Casper, the Puppeteer", "shadow"],
  ["baphomet_root", "บาโฟเม็ด ร่างรากสิง", "Baphomet · Root-Possessed Form", "shadow"],
  ["frog_queen", "ราชินีกบน้ำตก", "Frog Queen", "water"],
  ["scorpion_king", "ราชาแมงป่องทราย", "Scorpion King", "fire"],
  ["poison_heart", "หัวใจต้นแม่พิษ", "Poison Heart", "poison"],
  ["fl_glutton", "เจ้าตะกละใต้ราก", "Glutton of the Roots", "earth"],
  ["fl_crawler_king", "ราชาแมงเอ็น", "Crawler King", "neutral"],
];

const EL_BY_ID = new Map(BOSSES.map(([id, , , el]) => [id, el]));
const BOSS_IDS = new Set(BOSSES.map(([id]) => id));

// บอสเนื้อเรื่องที่มีหลายร่าง: รายการแข่งล่าบอสส่ง key ร่างแรกมา แต่รูป/ข้อมูลของจริงอยู่ที่ร่างสุดท้าย
const FORM_ALIAS = {
  sb_lumen: 'sb_lumen3',
  sb_lumen1: 'sb_lumen3',
  sb_lumen2: 'sb_lumen3',
  sb_aurel1: 'sb_aurel2',
  baphomet: 'baphomet_root',
};

const normName = (value) =>
  String(value || '')
    .toLowerCase()
    .replace(/\s*lv\.?\s*\d+.*$/, '')
    .replace(/[·•]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const BY_NAME = new Map();
const BY_SHORT_NAME = new Map();
for (const [id, th, en] of BOSSES) {
  for (const name of [th, en]) {
    const key = normName(name);
    if (key) BY_NAME.set(key, id);
    // ชื่อแบบย่อ (ก่อนเครื่องหมาย ·) เช่น “ตาลูเมน” จาก “ตาลูเมน · ไฟดวงสุดท้าย”
    const shortKey = normName(String(name).split(/[·•(]/)[0]);
    if (shortKey && !BY_SHORT_NAME.has(shortKey)) BY_SHORT_NAME.set(shortKey, id);
  }
}

function infoOf(id) {
  return id ? { id, el: EL_BY_ID.get(id) || 'neutral' } : null;
}

// ตรวจว่าเป็นบอสตัวจริงของเกมหรือไม่ (ไม่นับมอนธรรมดาที่มีรูป)
export function isKnownBoss(...candidates) {
  for (const raw of candidates) {
    if (!raw) continue;
    const text = String(raw).trim();
    if (BY_NAME.has(normName(text)) || BOSS_IDS.has(text)) return true;
    const slug = text.toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^_+|_+$/g, '');
    if (BOSS_IDS.has(slug)) return true;
    const parts = text.toLowerCase().split(/[^a-z0-9_]+/).filter(Boolean);
    for (let i = 0; i < parts.length; i += 1) {
      for (let n = 1; n <= 3 && i + n <= parts.length; n += 1) {
        if (BOSS_IDS.has(parts.slice(i, i + n).join('_'))) return true;
      }
    }
    const low = text.toLowerCase();
    for (const id of BOSS_IDS) {
      if (id.length >= 5 && low.includes(id)) return true;
    }
  }
  return false;
}

// ลองทุกทาง: ชื่อตรง → id ตรง → key ที่มีคำของ id ปนอยู่ (เช่น boss_lyria_lake)
export function bossArtOf(...candidates) {
  for (const raw of candidates) {
    if (!raw) continue;
    const text = String(raw).trim();
    const byName = BY_NAME.get(normName(text));
    if (byName) return infoOf(byName);
    const byShort = BY_SHORT_NAME.get(normName(text));
    if (byShort) return infoOf(byShort);
    if (EL_BY_ID.has(text)) return infoOf(text);
    const slug = text.toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^_+|_+$/g, '');
    const alias = FORM_ALIAS[slug];
    if (alias) return infoOf(alias);
    if (MONSTER_IMAGE_IDS.has(slug)) return infoOf(EL_BY_ID.has(slug) ? slug : null) || { id: slug, el: 'neutral' };
    // ร่างที่ต่อท้ายด้วยเลขแต่ยังไม่มีรูปตรงตัว (เช่น sb_lumen1) -> ใช้รูปของร่างที่ลงท้ายด้วยเลขและมีไฟล์จริง
    const base = /^(.+?)\d+$/.exec(slug);
    if (base && base[1].length >= 5) {
      for (const id of EL_BY_ID.keys()) {
        if (id.startsWith(base[1]) && MONSTER_IMAGE_IDS.has(id)) return infoOf(id);
      }
    }
    const parts = text.toLowerCase().split(/[^a-z0-9_]+/).filter(Boolean);
    for (let i = 0; i < parts.length; i += 1) {
      for (let n = 1; n <= 3 && i + n <= parts.length; n += 1) {
        const join = parts.slice(i, i + n).join('_');
        if (EL_BY_ID.has(join)) return infoOf(join);
      }
      if (MONSTER_IMAGE_IDS.has(parts[i])) return { id: parts[i], el: 'neutral' };
    }
    const low = text.toLowerCase();
    for (const id of EL_BY_ID.keys()) {
      if (id.length >= 5 && low.includes(id)) return infoOf(id);
    }
  }
  return null;
}
