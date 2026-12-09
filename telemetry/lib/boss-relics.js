// เรลิกบอส (Boss Relics) — ของพิเศษจากบอส 1 ชิ้นต่อธาตุ
// ข้อมูลความสามารถ/ข้อดี/ข้อเสียจากวิกิ systems.html#relics แต่รูปไอคอนมาจากผู้ใช้ (วิกิไม่มีรูป)
// ใช้ทำสีกรอบ + ไอคอนประจำบอสในแท็บ "แข่งล่าบอส" และการ์ดเรลิกในหน้ารายละเอียดบอส
export const RELICS = {
  ember: {
    n: 'มงกุฎถ่าน', en: 'Ember Crown', el: 'fire', img: 'assets/boss-relics/ember.webp',
    gain: 'ทุกการฆ่าแพร่ไฟ แม้ไม่มีรูนไฟลาม',
    price: 'ไฟที่ติดมอนอยู่สั้นลงครึ่งหนึ่ง',
    border: 'rgba(255, 138, 76, 0.62)', glow: 'rgba(255, 138, 76, 0.20)',
  },
  twin: {
    n: 'เงาคู่', en: 'Twin Shadow', el: 'shadow', img: 'assets/boss-relics/twin.webp',
    gain: 'ทุกร่ายครั้งที่ 3 เงาจะตีซ้ำเสมอ',
    price: 'สกิลใช้ SP มากขึ้น 20%',
    border: 'rgba(167, 139, 250, 0.62)', glow: 'rgba(167, 139, 250, 0.20)',
  },
  lure: {
    n: 'เข็มกลัดราชินี', en: "Queen's Brooch", el: 'earth', img: 'assets/boss-relics/lure.webp',
    gain: 'กับดักดูดมอนใกล้เข้ามา แรงขึ้น 50%',
    price: 'วางกับดักได้ทีละอันเท่านั้น',
    border: 'rgba(217, 164, 65, 0.62)', glow: 'rgba(217, 164, 65, 0.20)',
  },
  eye: {
    n: 'ตาเหยี่ยว', en: "Hawk's Eye", el: 'holy', img: 'assets/boss-relics/eye.webp',
    gain: 'ตีแรกใส่มอนที่เลือดยังเต็ม +25%',
    price: 'ตีครั้งต่อไป −5%',
    border: 'rgba(247, 224, 138, 0.62)', glow: 'rgba(247, 224, 138, 0.20)',
  },
  pact: {
    n: 'คำสัญญาเลือด', en: 'Blood Pact', el: 'undead', img: 'assets/boss-relics/pact.webp',
    gain: 'สกิลใช้ HP แทน SP · ดาเมจ +12%',
    price: 'HP ที่จ่ายเป็นสองเท่าของ SP',
    border: 'rgba(232, 104, 127, 0.62)', glow: 'rgba(232, 104, 127, 0.20)',
  },
  fang: {
    n: 'เขี้ยวแมงป่อง', en: 'Scorpion Fang', el: 'poison', img: 'assets/boss-relics/fang.webp',
    gain: 'พิษซ้อนได้ 8 ชั้น แรงขึ้น 30%',
    price: 'ดาเมจสกิลตรง −10%',
    border: 'rgba(147, 217, 74, 0.62)', glow: 'rgba(147, 217, 74, 0.20)',
  },
  storm: {
    n: 'หัวใจพายุ', en: 'Storm Heart', el: 'wind', img: 'assets/boss-relics/storm.webp',
    gain: 'รูนอาร์คกระโดดเพิ่ม 2 ตัว ทำงานบ่อยขึ้น แรงขึ้น 30%',
    price: 'ดาเมจสกิลตรง −10%',
    border: 'rgba(78, 195, 240, 0.62)', glow: 'rgba(78, 195, 240, 0.20)',
  },
  shell: {
    n: 'กระดองเก่า', en: 'Old Shell', el: 'neutral', img: 'assets/boss-relics/shell.webp',
    gain: 'รับดาเมจน้อยลง 20%',
    price: 'ดาเมจที่ทำได้ −10%',
    border: 'rgba(154, 167, 184, 0.62)', glow: 'rgba(154, 167, 184, 0.20)',
  },
  frost: {
    n: 'แกนน้ำแข็ง', en: 'Ice Core', el: 'water', img: 'assets/boss-relics/frost.webp',
    gain: 'ชิล 3 ชั้นกลายเป็นแช่แข็ง · รูนน้ำแข็งทำงานบ่อยขึ้น',
    price: 'ดาเมจไฟของเราลด 30%',
    border: 'rgba(110, 168, 254, 0.62)', glow: 'rgba(110, 168, 254, 0.20)',
  },
  bell: {
    n: 'ระฆังสุดท้าย', en: 'Last Bell', el: 'ghost', img: 'assets/boss-relics/bell.webp',
    gain: 'ทุกการฆ่าลดคูลดาวน์ทุกสกิล 1 วินาที',
    price: 'คูลดาวน์ทั้งหมดยาวขึ้น 25%',
    border: 'rgba(192, 132, 252, 0.62)', glow: 'rgba(192, 132, 252, 0.20)',
  },
};

// ลำดับการแสดงผล (ธาตุตามเกม)
export const RELIC_ORDER = ['ember', 'twin', 'lure', 'eye', 'pact', 'fang', 'storm', 'shell', 'frost', 'bell'];

const RELIC_BY_ELEMENT = {
  fire: 'ember', shadow: 'twin', earth: 'lure', holy: 'eye',
  undead: 'pact', poison: 'fang', wind: 'storm', neutral: 'shell',
  water: 'frost', ghost: 'bell',
};

// บอสที่ตารางบอสใช้ธาตุ 'ghost' รวมกัน แต่ของจริงแยกเป็นอันเดด (คำสัญญาเลือด) กับผี (ระฆังสุดท้าย)
const RELIC_BY_BOSS = { crypt_lord: 'pact', victor: 'pact', nyx: 'bell' };

export function relicKeyOf(id, el) {
  const forced = RELIC_BY_BOSS[String(id || '')];
  if (forced) return forced;
  return RELIC_BY_ELEMENT[el] || 'shell';
}

export function relicOf(id, el) {
  return RELICS[relicKeyOf(id, el)];
}
