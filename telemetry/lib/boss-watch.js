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
