// ตรรกะล้วน ๆ สำหรับการเตือนบอสที่ผู้ใช้เลือกติดตาม (ไม่มี DOM/Chrome)
// ใช้ร่วมกันระหว่างแผง (panel.js) และ host (host.js): ปุ่มเลือกบอส + ตัวตรวจขอบ "บอสเกิดแล้ว"

export function bossWatchKey(boss, extraId) {
  // คีย์หลักตัวเดียวต่อบอส กันบอสอีกตัวที่มี key/finalKey/รูปเดียวกัน (ร่างแรก/ร่างสุดท้าย) เปิดติดตามไปด้วย
  // ลำดับ: id รูปบอส (extraId) → finalKey → key → watchId
  const key = [extraId, boss?.finalKey, boss?.key, boss?.watchId].filter(Boolean)[0];
  return key ? String(key) : '';
}

export function bossIsWatched(watched, boss, extraId) {
  if (!watched) return false;
  const set = watched instanceof Set ? watched : new Set(watched);
  return set.size > 0 && set.has(bossWatchKey(boss, extraId));
}

// บอส "เกิดแล้ว" ตอนนี้หรือไม่ — dead ชนะเสมอ ไม่ว่าจะมาจากตารางแข่งหรือข้อความสด
// seen สด (snapshot แมพปัจจุบัน) ชนะ live ของตาราง เพราะเห็นตัวจริงในแมพ
// เวลาเกิด (next) ถึงแล้ว: ตารางดึงใหม่ทุก 10 วิ อาจยังโชว์ live=false ทั้งที่บอสเกิดแล้ว
// จึงถือว่าเกิดเมื่อ next <= now — กันเตือนช้าเมื่อตัวเลขค้าง 00:00
// แต่ next ที่ผ่านมานานเกินหนึ่งรอบ (roundMinutes) คือตารางค้างเก่า ไม่ใช่บอสเกิดใหม่ ห้ามเตือนหลอก
// รอบนี้ยังไม่จบ: ต้องไม่มี end ที่ผ่านไปแล้วคุมอยู่ (end เป็นเวลาจบรอบ ถ้า end <= now คือรอบหมดแล้ว ไม่ใช่เกิดใหม่)
// ประกาศ toast alive ก็ต้องไม่เก่าเกินหนึ่งรอบเช่นกัน กันข้อความรอบเก่าค้างแล้วเตือนซ้ำ
export function bossIsSpawned(boss, toast, seen, now = Date.now(), roundMinutes = 30) {
  if (!boss) return false;
  if (toast?.dead) return false;
  if (seen && now - (Number(seen.at) || 0) <= 30000) return !!seen.alive;
  const roundMs = ((Number(roundMinutes) > 0 ? Number(roundMinutes) : 30)) * 60000;
  const end = Number(boss.end) || 0;
  const roundLive = !end || end > now;
  if (boss.live && roundLive) return true;
  const next = Number(boss.next) || 0;
  if (next > 0 && next <= now && roundLive && now - next <= roundMs) return true;
  if (toast?.alive && (!Number(toast.at) || now - Number(toast.at) <= roundMs)) return true;
  return false;
}

// ข้อความประกาศในเกมบอกว่าบอสตายแล้วหรือไม่ — ใช้ร่วม engine (โหมดเต็ม) และ host (โหมดบอสอย่างเดียว)
// รูปแบบที่รู้จัก:
//   1) "รากหลุดออกจากร่างของ [ชื่อบอส] แล้ว… เขาได้หลับเสียที"
//   2) "★ ปราบ [ชื่อบอส] สำเร็จ!" และ "★ ปราบ [ชื่อบอส] สำเร็จ! (กลับมาอีกใน N นาที)"
//      บอสแต่ละตัวอาจใช้ถ้อยคำรอบคำว่า ปราบ…สำเร็จ ต่างกัน หลักที่จับคือมีคำว่า ปราบ และ สำเร็จ ในข้อความเดียวกัน
// คืน "ส่วนของข้อความที่เป็นประโยคตาย" (จากเครื่องหมายตายตัวสุดท้ายถึงปลายข้อความ) ไม่ใช่แค่ true/false
// เพราะช่อง #toast ของเกมอาจมีหลายประโยคต่อกันในคราวเดียว (ข่าวบอสเกิด + ปราบบอสอีกตัว)
// ผู้เรียกต้องเช็คชื่อบอสในส่วนนี้เท่านั้น จึงไม่ไปตีบอสตัวอื่นที่ประกาศว่ามีชีวิตอยู่ในข้อความเดียวกัน
// "ปราบ…ไม่สำเร็จ" ไม่ใช่ตาย: ถือว่าไม่มีประโยคตาย
// ข้อความข่าวบอสเกิด ("กำลังเดินอยู่แถว...") ไม่มีเครื่องหมายตาย จึงคืน ''
const DEATH_MARKERS = ['รากหลุดออกจากร่างของ', 'ปราบ'];

export function bossToastDeathSegment(text) {
  const t = String(text || '');
  if (!t || t.includes('ไม่สำเร็จ')) return '';
  let at = -1;
  let marker = '';
  for (const m of DEATH_MARKERS) {
    const i = t.lastIndexOf(m);
    if (i > at) { at = i; marker = m; }
  }
  if (at < 0) return '';
  const seg = t.slice(at);
  // เครื่องหมายต้องมีคำยืนยันตายอยู่หลังเครื่องหมายในประโยคเดียวกัน กันประโยคอย่าง "กำลังจะถูกปราบในไม่ช้า"
  if (marker === 'ปราบ' && !seg.includes('สำเร็จ')) return '';
  if (marker === 'รากหลุดออกจากร่างของ' && !seg.includes('เขาได้หลับเสียที')) return '';
  return seg;
}

export function bossToastIsDead(text) {
  return bossToastDeathSegment(text) !== '';
}

// แมพปลายทางจากข้อความประกาศบอสในเกม
// รูปแบบวงเล็บสองแมพ: "(แมพที่ประกาศ ณ ตอนนั้นอยู่ · แมพปลายทางที่ต้องไป)"
// เช่น "มีข่าวว่า เซลีน ... กำลังเดินอยู่แถวขอบทุ่งปุยดอกไม้ (ทุ่งหญ้าแสงจันทร์ B2 · ทุ่งดอกแดนดิไลออนยักษ์)"
// แมพที่ต้องใช้คือชื่อสุดท้ายหลัง · ในวงเล็บนั้น ไม่ใช่ชื่อแรกและไม่ใช่ชื่อแถวขอบทุ่งนอกวงเล็บ
// วิธีอ่าน: หาวงเล็บสุดท้ายที่ปิดท้ายข้อความ (รูปแบบ "... (A · B)") — เอาข้อความหลัง · ตัวสุดท้ายในวงเล็บ
// ถ้าไม่มีวงเล็บแบบ 2 ส่วน: ใช้ชื่อแมพที่รู้จักอันสุดท้ายที่ปรากฏในข้อความ (ปลายทางอยู่ท้ายประโยคประกาศเสมอ)
// ไม่รู้จักแมพใดเลยคืน '' ห้ามเดา — ผู้เรียกต้องแยกว่างเปล่าออกจากมีค่าเสมอ
export function bossToastDestMap(text, knownNames) {
  const t = String(text || '');
  if (!t) return '';
  const names = Array.isArray(knownNames) ? knownNames.filter(Boolean) : [];
  // รูปแบบวงเล็บ A · B: เอาส่วนหลัง · ตัวสุดท้ายของวงเล็บท้ายสุดที่ลงท้ายข้อความ
  const paren = /\(([^()]*)\)\s*\.?\s*$/.exec(t);
  if (paren) {
    const inside = paren[1];
    if (inside.includes('·')) {
      const parts = inside.split('·').map((x) => x.trim()).filter(Boolean);
      // ชื่อในวงเล็บอาจมีต่อท้ายอย่างเช่น "ทุ่งหญ้าแสงจันทร์ B2" — ปลายทางคือส่วนท้ายสุดเต็มชื่อ ไม่ตัดคำ
      const last = parts[parts.length - 1] || '';
      // ปลายทางต้องเป็นชื่อแมพที่รู้จักจริงหรือตรงส่วนท้ายของชื่อที่รู้จัก จึงจะรับ
      if (last && names.some((n) => n === last || last.endsWith(n) || n.endsWith(last))) return last;
      // ไม่รู้จักชื่อปลายทางเลย: ใช้ข้อความหลัง · ตามตัวอักษร (รูปแบบวงเล็บสองแมพบอกปลายทางชัดในตัวเอง) ห้ามตกไปชื่อแรก
      if (last) return last;
    }
  }
  // ไม่มีวงเล็บ 2 ส่วน (หรือปลายทางไม่อยู่ในรายการที่รู้จัก): ชื่อแมพที่รู้จักอันสุดท้ายในข้อความ
  let best = '';
  let bestAt = -1;
  for (const n of names) {
    const at = t.lastIndexOf(n);
    if (at > bestAt) { bestAt = at; best = n; }
  }
  return best;
}

// ชื่อที่ผู้ใช้เห็นสำหรับบอสตัวนี้ (ชื่อร่างสุดท้ายก่อน ชื่อในตารางแข่ง)
export function bossWatchName(boss) {
  return boss?.finalName || boss?.name || boss?.boss || boss?.key || 'บอส';
}

// ตัวตรวจขอบบอสเกิดร่วม: ที่เก็บขอบเป็น Map (แผง) หรือออบเจ็กต์ธรรมดา (host) ก็ใช้ได้
// คืน true เฉพาะจังหวะเปลี่ยนจากไม่เกิด -> เกิดเท่านั้น และจำสถานะปัจจุบันไว้เสมอ
// ครั้งแรกที่เห็น (was === undefined) ไม่เตือนย้อนหลัง เว้นแต่ส่ง opts.firstSeenMs (host: 120000)
// แล้วเวลาเกิด (next) เพิ่งผ่านมาในหน้าต่างนั้น ถึงจะเตือนทันที
export function bossEdgeNewlySpawned(prevStore, key, spawned, boss, now = Date.now(), opts = {}) {
  const isMap = prevStore instanceof Map;
  const was = isMap ? prevStore.get(key) : (prevStore ? prevStore[key] : undefined);
  if (isMap) prevStore.set(key, spawned);
  else if (prevStore) prevStore[key] = spawned;
  if (!spawned) return false;
  if (was === false) return true;
  if (was === undefined && Number(opts.firstSeenMs) > 0) {
    const nx = Number(boss?.next) || 0;
    return nx > 0 && now - nx >= 0 && now - nx <= Number(opts.firstSeenMs);
  }
  return false;
}
