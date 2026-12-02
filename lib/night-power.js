'use strict';

function powerNumber(value) {
  const number = Number(String(value == null ? '' : value).replace(/[^\d.]/g, ''));
  return Number.isFinite(number) ? number : 0;
}

// OCR อ่านเลขอารบิกเพี้ยนบ่อย (0↔O, 1↔l/I, 5↔S, 8↔B) — ใช้กับตัวเลขที่ OCR อ่านมาเท่านั้น
function powerDigits(value) {
  return String(value == null ? '' : value).replace(/[OoΟlI|SB]/g, (ch) => {
    if (ch === 'O' || ch === 'o' || ch === 'Ο') return '0';
    if (ch === 'l' || ch === 'I' || ch === '|') return '1';
    if (ch === 'S') return '5';
    if (ch === 'B') return '8';
    return ch;
  });
}

// แปลงข้อความ OCR ของหน้าจอโหมดประหยัดพลังงานเป็นค่าที่ใช้แสดง
// คืนค่า null ถ้าข้อความไม่ใช่หน้าจอนี้ (เช่นยังไม่ได้ตั้งโหมดมือถือในเกม)
function parsePowerSaveText(text, lines) {
  const raw = String(text || '');
  if (!raw.trim()) return null;
  const flat = raw.replace(/\s+/g, ' ').trim();
  const lineTexts = Array.isArray(lines)
    ? lines.map((line) => String((line && line.text) || line || '')).filter(Boolean)
    : [];
  const findLine = (pattern) => lineTexts.find((line) => pattern.test(line)) || '';

  const hp = flat.match(/\bHP\s*([\d.,]+)\s*[/|]\s*([\d.,]+)/i);
  const sp = flat.match(/\bSP\s*([\d.,]+)\s*[/|]\s*([\d.,]+)/i);
  const expMatch = flat.match(/\bEXP\s*([\d.,]+)\s*%/i);
  // OCR อ่าน "เพิ่ม" เพี้ยนได้ (เช่น ได้เพี่ม) จึงอ่านจากวงเล็บซึ่งมีเฉพาะค่าเพิ่ม
  const gainMatch = flat.match(/\(\s*[^()]{0,16}?([\d.,]+)\s*%/) || flat.match(/(?:เพิ่ม|เพี่ม|เพิม)\s*([\d.,]+)\s*%/);
  const redMatch = flat.match(/ยา\s*แดง\s*([\d,]+)/);
  const blueMatch = flat.match(/(?:ยา\s*)?ฟ้า\s*([\d,]+)/);
  // OCR อ่าน “อยู่ในโหมดนี้” เพี้ยนได้หลายแบบ (ตัดวรรณยุกต์/เว้นวรรคกลางคำ)
  const stayMatch = flat.match(/โหมด[^\d]{0,10}([\d.,]+)\s*(วินาที|นาที|ชั่วโมง)/)
    || flat.match(/อยู่[^\d]{0,12}([\d.,]+)\s*(วินาที|นาที|ชั่วโมง)/);
  // บรรทัดชื่ออาจมาเป็น "ชื่อ · Lv 70" หรือ "ชื่อ LV 70" (OCR ตัดจุดกลางบรรทัดทิ้ง)
  // และเลขเลเวลอาจถูกอ่านเป็นตัวอักษร (7l, 7O) จึงใช้ powerDigits แปลงกลับ
  const lvPattern = /L[vyVYν]\s*\.?\s*([0-9OlI|SB]{1,4})/;
  const nameLine = findLine(lvPattern) || findLine(/Lv/i);
  const lvInLine = nameLine.match(lvPattern);
  const flatLv = flat.match(lvPattern);
  let nameRaw = '';
  let levelValue = null;
  if (lvInLine) {
    nameRaw = nameLine.slice(0, lvInLine.index);
    levelValue = powerNumber(powerDigits(lvInLine[1]));
  } else if (flatLv) {
    // ไม่มีบรรทัดให้ใช้: ดึงชื่อจากข้อความแบน (เอาเฉพาะคำที่เป็นตัวอักษรก่อน Lv)
    const prefix = flat.slice(0, flatLv.index).replace(/[^\p{L}\p{N}\s]/gu, ' ');
    const words = prefix.trim().split(/\s+/)
      .filter((word) => /^\p{L}{2,}$/u.test(word)
        && !/^(?:RAM|MB|AUTO|HP|SP|EXP|ยา|แดง|ฟ้า)$/i.test(word)
        && !/(?:โหมด|ประหยัด|พลัง|หยด)/i.test(word));
    nameRaw = words.slice(-1).join(' ');
    levelValue = powerNumber(powerDigits(flatLv[1]));
  } else {
    // ไม่มีบรรทัดที่มี Lv ให้ใช้บรรทัดที่หน้าตาเป็นชื่อตัวละคร (ไม่ใช่บรรทัดค่าสถานะ)
    nameRaw = lineTexts.find((line) => /[\u0E00-\u0E7FA-Za-z]{2,}/.test(line)
      && !/HP|SP|EXP|ยา|AUTO|RAM|โหมด|นาที|ชั่วโมง|วินาที|ฟาร์ม/i.test(line)) || '';
  }
  // OCR อาจต่อหัวข้อ "โหมดประหยัดพลังงาน" มาหน้าชื่อ (หรืออ่านเพี้ยนเป็น โหบถปsะหยดพลังจาบ)
  // ตัดคำที่เป็นหัวข้อออกเป็นรายคำ แล้วเก็บบรรทัดที่มี Lv ไว้เท่านั้น
  const name = nameRaw
    .replace(/\bAUTO\b/gi, ' ')
    .replace(/[|·•:;]+/g, ' ')
    .split(/\s+/)
    .filter((word) => word && !/(?:โหบ|โหมด|ปsะ|ประหยัด|พลัง|หยด|พลั่ง|จาบ|งาน)/i.test(word))
    .join(' ')
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')
    .trim()
    .slice(0, 24);
  // สถานะ AUTO: ใช้ข้อความสถานะที่รู้จักก่อน (สั้นและแม่นกว่า) แล้วค่อยดึงจากบรรทัด AUTO
  const statusPhrase = (flat.match(/(กำลังฟาร์ม|หยุดฟาร์ม|หยุดอยู่|ไม่ได้ฟาร์ม)/) || [])[1] || '';
  const autoSource = findLine(/AUTO/i) || (flat.match(/AUTO\s*(.{0,40})/i) || [])[1] || '';
  const derivedAuto = String(autoSource)
    .replace(/^.*?AUTO\s*/i, '')
    .replace(/[|·].*$/, '')
    .replace(/\s*(?:HP|SP|EXP|ยา|RAM|อยู่ในโหมด|อยู่ที่|L[vy]).*$/i, '')
    .trim()
    .slice(0, 24);
  const autoText = statusPhrase || derivedAuto;
  // OCR อ่าน "กำลังฟาร์ม" เพี้ยนได้ (กำลิงฟาร์บ / กำลั่งฟาร์น) — ตัดวรรณยุกต์และสระบน-ล่าง
  // แล้วดูรากคำ: เจอ "หยุด" = หยุดชัดเจน, เจอ "ฟา" = กำลังฟาร์ม, ไม่เจอทั้งคู่ = ไม่รู้สถานะ
  const autoSkeleton = String(autoText).replace(/[\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]/g, '');
  const stopLike = /หยุด|หยด|หยุต|ไม่/.test(autoSkeleton);
  const farmLike = /ฟา/.test(autoSkeleton);
  const autoKind = stopLike ? 'stopped' : farmLike ? 'farming' : 'unknown';

  if (!hp && !autoText) return null;
  if (!hp && !stayMatch) return null;

  return {
    name,
    level: levelValue && levelValue > 0 ? levelValue : null,
    hp: hp ? { cur: powerNumber(hp[1]), max: powerNumber(hp[2]) } : null,
    sp: sp ? { cur: powerNumber(sp[1]), max: powerNumber(sp[2]) } : null,
    expPercent: expMatch ? powerNumber(expMatch[1]) : null,
    expGain: gainMatch ? powerNumber(gainMatch[1]) : null,
    potionRed: redMatch ? powerNumber(redMatch[1]) : null,
    potionBlue: blueMatch ? powerNumber(blueMatch[1]) : null,
    autoText,
    autoKind,
    farming: autoKind === 'farming',
    stayText: stayMatch ? `${powerNumber(stayMatch[1])} ${stayMatch[2]}` : '',
    at: Date.now()
  };
}

module.exports = { powerNumber, powerDigits, parsePowerSaveText };
