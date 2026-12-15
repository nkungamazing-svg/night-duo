/* Copyright (c) 2026 Androidmodthai. All rights reserved. */
/* SPDX-License-Identifier: LicenseRef-Androidmodthai-Proprietary */
/* Written authorization from the rights holder is required to modify, bypass licensing, or redistribute this software. See LICENSE.txt. */
// ประวัติ/สรุป/สถานะ/watchdog — แยกจาก farm.js ขั้น 6

function weight() {
  const element = visible('#sq [data-f="wt"]') || visible('[data-f="wt"]') || visible('#wt') || visible('.weight');
  const text = element?.textContent?.replaceAll(',', '') || '';
  const match = text.match(/(\d+)\s*\/\s*(\d+)/);
  if (match && Number(match[2]) > 0) return Number(match[1]) / Number(match[2]);
  // บางหน้าจอเกมแสดงแค่เปอร์เซ็นต์ ไม่มีน้ำหนักเต็ม
  const percent = text.match(/(\d+(?:\.\d+)?)\s*%/);
  return percent ? Number(percent[1]) / 100 : null;
}

function renderFarmHistory() {
  if (historyEmpty) historyEmpty.hidden = farmHistory.length > 0;
  if (historyList) historyList.hidden = !farmHistory.length;
  historyList.replaceChildren(...farmHistory.map(({ at, message }) => {
    const item = document.createElement('li');
    const detail = document.createElement('span');
    detail.textContent = message;
    item.append(historyTime(at), detail);
    return item;
  }));
}

function historyTime(at) {
  const time = document.createElement('time');
  const date = new Date(at);
  time.dateTime = date.toISOString();
  time.textContent = date.toLocaleString('th-TH', { dateStyle: 'short', timeStyle: 'medium' });
  return time;
}

function showFarmHistory(showLoot) {
  const showSummary = showLoot === 'summary';
  const loot = showLoot === true;
  if (historyActivityView) historyActivityView.hidden = loot || showSummary;
  if (historyLootView) historyLootView.hidden = !loot;
  if (historySummaryView) historySummaryView.hidden = !showSummary;
  historyActivityButton.setAttribute('aria-pressed', String(!loot && !showSummary));
  historyLootButton.setAttribute('aria-pressed', String(loot));
  historySummaryButton?.setAttribute('aria-pressed', String(showSummary));
  if (showSummary) {
    renderFarmSummary();
  } else if (loot) {
    renderFarmLoot();
    lootList.scrollTop = 0;
  } else {
    renderFarmHistory();
    historyList.scrollTop = 0;
  }
}

// สรุปย้อนหลัง 7 วัน: อ่านจาก farmDaily + farmLoot (รูน/การ์ด) ที่เก็บในเครื่องนี้
function farmDayKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
function farmDailyEntry(day) {
  let entry = farmDaily.find(item => item.day === day);
  if (!entry) {
    entry = { day, minutes: 0, expPercent: 0, netCoins: 0, kills: 0, deaths: 0, rare: 0 };
    farmDaily.unshift(entry);
    farmDaily = farmDaily.slice(0, farmDailyLimit);
  }
  return entry;
}
function saveFarmDaily() {
  try { localStorage.setItem(farmDailyKey, JSON.stringify(farmDaily)); } catch {}
}
function renderFarmSummary() {
  if (!summaryBody) return;
  const rareByDay = {};
  for (const item of farmLoot) {
    const day = farmDayKey(new Date(item.at));
    rareByDay[day] = (rareByDay[day] || 0) + (item.quantity || 1);
  }
  const rows = [];
  for (let offset = 0; offset < 7; offset++) {
    const date = new Date();
    date.setDate(date.getDate() - offset);
    const day = farmDayKey(date);
    const entry = farmDaily.find(item => item.day === day);
    const rare = (entry?.rare || 0) + (rareByDay[day] || 0);
    const has = Boolean(entry && (entry.minutes > 0 || entry.kills > 0 || rare > 0));
    const label = date.toLocaleDateString('th-TH', { weekday: 'short', day: '2-digit', month: '2-digit' });
    const row = document.createElement('tr');
    if (!has) {
      row.className = 'no';
      const cell = document.createElement('td');
      cell.textContent = label;
      const empty = document.createElement('td');
      empty.colSpan = 6;
      empty.textContent = 'ไม่มีข้อมูล';
      row.append(cell, empty);
    } else {
      const values = [label,
        `${Math.round(entry.minutes)} น.`,
        `${(entry.expPercent || 0).toFixed(1)}%`,
        Math.round(entry.netCoins || 0).toLocaleString('en-US'),
        Math.round(entry.kills || 0).toLocaleString('en-US'),
        Math.round(entry.deaths || 0).toLocaleString('en-US'),
        rare.toLocaleString('en-US')];
      for (const value of values) {
        const cell = document.createElement('td');
        cell.textContent = value;
        row.append(cell);
      }
    }
    rows.push(row);
  }
  summaryBody.replaceChildren(...rows);
  if (summaryCurrent) summaryCurrent.textContent = autoOn() ? 'กำลังเปิด AUTO · กำลังนับข้อมูลจากหน้าจอเกม' : `ยังไม่ได้เปิด AUTO · อ่าน EXP ล่าสุด ${farmDailyExpPercent() ?? '—'}%`;
}

function farmLootIcon(icon) {
  if (typeof icon !== 'string' || icon.length > 350) return '';
  try {
    const url = new URL(icon);
    if (url.origin === 'https://play.nightcamp.app' && !url.username && !url.password &&
        /\.(?:png|webp|avif|jpe?g)$/i.test(url.pathname)) return url.href;
  } catch {
    // Older entries may have no image.
  }
  return '';
}

function normalizeFarmLoot(entry) {
  if (typeof entry?.id !== 'string' || !/^bl_(?:rune|card)_[a-z0-9_]{1,95}$/i.test(entry.id) ||
      typeof entry.name !== 'string' || !entry.name.trim() || typeof entry.map !== 'string' ||
      !Number.isSafeInteger(entry.quantity) || entry.quantity < 1 || !Number.isSafeInteger(entry.at) ||
      entry.at < 0 || entry.at > 8640000000000000) return null;
  return { id: entry.id, name: entry.name.trim().slice(0, 120), quantity: entry.quantity,
    map: entry.map.trim().slice(0, 120), at: entry.at, icon: farmLootIcon(entry.icon) };
}

function renderFarmLoot() {
  if (lootEmpty) lootEmpty.hidden = farmLoot.length > 0;
  if (lootList) lootList.hidden = !farmLoot.length;
  lootList.replaceChildren(...farmLoot.map(({ id, name, quantity, map, at, icon }) => {
    const item = document.createElement('li');
    const image = document.createElement('img');
    const fallback = wikiLootIcons[id.startsWith('bl_rune_') ? 'rune' : 'card'];
    image.alt = '';
    image.loading = 'lazy';
    image.referrerPolicy = 'no-referrer';
    if (icon) image.addEventListener('error', () => { image.src = fallback; }, { once: true });
    image.src = icon || fallback;
    const detail = document.createElement('span');
    const title = document.createElement('b');
    title.textContent = `${name} +${quantity.toLocaleString('en-US')}`;
    const time = historyTime(at);
    if (map) time.textContent += ' · ' + map;
    detail.append(title, time);
    item.append(image, detail);
    return item;
  }));
}

function recordFarmLoot(event, signal, destination) {
  if (event.target !== document || signal.aborted || !nightCampLicense.allowed() || !autoOn()) return;
  const entry = normalizeFarmLoot({ ...event.detail, map: currentZone() || destination, at: Date.now() });
  if (!entry) return;
  farmLoot.unshift(entry);
  if (farmLoot.length > farmLootLimit) farmLoot.length = farmLootLimit;
  try {
    localStorage.setItem(farmLootKey, JSON.stringify(farmLoot));
  } catch {
    // Keep the current tab's history when storage is unavailable.
  }
  if (!historyPanel.hidden && !historyLootView.hidden) renderFarmLoot();
}

function recordFarmEvent(message) {
  if (typeof message !== 'string' || !message.trim()) return;
  const entry = message.trim().slice(0, 300);
  if (farmHistory[0]?.message === entry) return;
  farmHistory.unshift({ at: Date.now(), message: entry });
  if (farmHistory.length > farmHistoryLimit) farmHistory.length = farmHistoryLimit;
  try {
    localStorage.setItem(farmHistoryKey, JSON.stringify(farmHistory));
  } catch {
    // History remains viewable while the game tab is open.
  }
  try {
    console.log('__NIGHTCAMP_HELPER_EVENT__' + JSON.stringify({ at: Date.now(), message: entry }));
  } catch {
    // Console may be unavailable; the Helper keeps running.
  }
  if (!historyPanel.hidden && !historyActivityView.hidden) renderFarmHistory();
}

// นับสรุปรายวันแบบ telemetry: อ่าน HUD จริงเป็นช่วง แล้วสะสม delta ของ EXP/เหรียญ/มอน
// EXP อ่านจากข้อความ EXP% ใน #sq (รูปแบบเดียวกับ lib/night-power และ presence)
let farmDailyLastTickAt = null;
let farmDailyExpStart = null;
let farmDailyCoinsStart = null;
let farmDailyWeightStart = null;
const farmDailyHudText = () => visible('#sq')?.innerText || '';
const farmDailyCoins = () => {
  const hud = readNumber(farmDailyHudText().match(/เหรียญ[^\d]{0,12}([\d,]+)/)?.[1]);
  if (hud !== null && hud !== undefined) return hud;
  const el = readNumber(visible('#sq [data-f="coins"]')?.textContent.trim());
  return el !== null && el !== undefined ? el : shopCoins();
};
// แถบบนสุด MR.Camp: กล่องมุมซ้ายบนของ HUD (#sq) มีรูปตัวละครเป็น <canvas data-f="face"> ไม่ใช่ <img>
// หา canvas จากตัวที่โผล่จริงใน #sq ก่อน แล้วจึงแคชเป็น data URL กันแปลงซ้ำทุกวินาที · canvas อ่านไม่ได้ แถบจะไม่มีรูปแต่ข้อความอื่นอยู่ครบ
let cachedFarmFaceSrc = '';
const farmHeadFace = faceEl => {
  const canvas = faceEl?.tagName === 'CANVAS' ? faceEl : faceEl?.querySelector?.('canvas');
  if (!canvas || !canvas.width || !canvas.height) return '';
  try {
    const url = canvas.toDataURL('image/png');
    return typeof url === 'string' && url.startsWith('data:image/') ? url : '';
  } catch { return ''; }
};
const syncFarmHeadMeta = () => {
  const metaEl = root.querySelector('[data-head-meta]');
  if (!metaEl) return;
  const faceEl = root.querySelector('[data-head-face]');
  let name = '';
  let jobLevel = null;
  let level = farmCharacterLevel();
  try {
    const hud = visible('#sq');
    if (hud) {
      if (!cachedFarmFaceSrc) {
        const seenFace = farmHeadFace(visible('[data-f="face"]', hud));
        if (seenFace) cachedFarmFaceSrc = seenFace;
      }
      name = (hud.querySelector('[data-f="name"]')?.textContent || '').trim();
      if (level === null) level = Number((hud.querySelector('[data-f="lv"]')?.textContent || '').match(/\d+/)?.[0]) || null;
    }
  } catch {}
  try {
    const hudJobLv = (visible('#sq [data-f="lvs"]')?.textContent || '').match(/Job\s*Lv\.?\s*(\d+)/i)?.[1];
    jobLevel = hudJobLv !== undefined ? Number(hudJobLv) : null;
  } catch {}
  if (!name) {
    try { name = (visible('#sq [data-f="who"]')?.textContent || '').replace(/EXP.*$/i, '').trim(); } catch {}
  }
  const coins = farmDailyCoins();
  const load = weight();
  // เขียนลง span แยกตัวเท่านั้น ห้ามตั้ง textContent บน metaEl: จะลบ <img> ไอคอนเงิน/น้ำหนักทิ้ง
  const hasLevel = level !== null && level !== undefined;
  const hasCoins = coins !== null && coins !== undefined;
  const hasLoad = load !== null && load !== undefined;
  const nameEl = metaEl.querySelector('[data-head-name]');
  if (nameEl) { nameEl.textContent = name; nameEl.hidden = !name; }
  const levelEl = metaEl.querySelector('[data-head-level]');
  if (levelEl) { levelEl.textContent = hasLevel ? 'Lv.' + level : ''; levelEl.hidden = !hasLevel; }
  const hasJobLevel = jobLevel !== null && jobLevel !== undefined;
  const jobEl = metaEl.querySelector('[data-head-job]');
  if (jobEl) { jobEl.textContent = hasJobLevel ? 'JLv.' + jobLevel : ''; jobEl.hidden = !hasJobLevel; }
  const coinsEl = metaEl.querySelector('[data-head-coins]');
  if (coinsEl) { coinsEl.textContent = hasCoins ? Math.round(coins).toLocaleString('en-US') : ''; coinsEl.hidden = !hasCoins; }
  const loadEl = metaEl.querySelector('[data-head-load]');
  if (loadEl) { loadEl.textContent = hasLoad ? Math.round(load * 100) + '%' : ''; loadEl.hidden = !hasLoad; }
  // สีใกล้เกณฑ์: เงินเทียบช่องเงินสดถึงเกณฑ์ (sellCoinLimit > 0) · น้ำหนักเทียบเกณฑ์ขายวัสดุ (sellAt ผ่าน activeSellAt)
  // ช่วงใกล้ = ตั้งแต่ 80% ของเกณฑ์ขึ้นไป แต่ยังไม่ถึงเกณฑ์ · ถึง/เกินเกณฑ์ใช้สีเข้มตามกฎ CSS
  delete metaEl.dataset.coinsNear; delete metaEl.dataset.coinsAt; delete metaEl.dataset.loadNear; delete metaEl.dataset.loadAt;
  if (hasCoins && sellCoinLimit > 0 && coins >= sellCoinLimit) metaEl.dataset.coinsAt = '';
  else if (hasCoins && sellCoinLimit > 0 && coins >= sellCoinLimit * 0.8) metaEl.dataset.coinsNear = '';
  let headSellAt = null;
  try { headSellAt = activeSellAt(); } catch {}
  if (hasLoad && Number.isFinite(headSellAt) && headSellAt > 0) {
    if (load >= headSellAt) metaEl.dataset.loadAt = '';
    else if (load >= headSellAt * 0.8) metaEl.dataset.loadNear = '';
  }
  // ไอคอนซ่อนเมื่อไม่มีค่านั้น; มีค่ากลับมาและรูปโหลดสำเร็จแล้ว (complete) ค่อยโชว์อีกครั้ง — onload เป็นผู้ปลดซ่อนตอนโหลดครั้งแรก
  const coinImg = metaEl.querySelector('[data-head-coin]');
  if (coinImg && !hasCoins) coinImg.hidden = true;
  else if (coinImg && coinImg.complete && coinImg.naturalWidth > 0) coinImg.hidden = false;
  const weightImg = metaEl.querySelector('[data-head-weight]');
  if (weightImg && !hasLoad) weightImg.hidden = true;
  else if (weightImg && weightImg.complete && weightImg.naturalWidth > 0) weightImg.hidden = false;
  const hasHeadData = Boolean(name || hasLevel || hasJobLevel || hasCoins || hasLoad);
  metaEl.hidden = !hasHeadData;
  const titleEl = root.querySelector('[data-head-title]');
  if (titleEl) titleEl.hidden = hasHeadData;
  const brandIconEl = root.querySelector('[data-head-brand-icon]');
  if (brandIconEl) brandIconEl.hidden = hasHeadData;
  if (faceEl) {
    if (cachedFarmFaceSrc && faceEl.getAttribute('src') !== cachedFarmFaceSrc) faceEl.setAttribute('src', cachedFarmFaceSrc);
    faceEl.hidden = !cachedFarmFaceSrc || !hasHeadData;
  }
};
const farmDailyExpPercent = () => {
  const match = farmDailyHudText().match(/\bEXP\s*([\d.,]+)\s*%/i);
  if (match) return Number(match[1].replace(',', '.'));
  const who = visible('#sq [data-f="who"]')?.textContent || '';
  const fromWho = who.match(/EXP\s*(\d+(?:\.\d+)?)\s*%/i);
  return fromWho ? Number(fromWho[1]) : null;
};
function tickFarmDaily(message) {
  if (!autoOn()) { farmDailyLastTickAt = null; return; }
  const entry = farmDailyEntry(farmDayKey());
  const now = Date.now();
  if (farmDailyLastTickAt !== null) {
    const minutes = Math.min((now - farmDailyLastTickAt) / 60000, 5);
    if (minutes > 0) entry.minutes += minutes;
  }
  farmDailyLastTickAt = now;
  const coins = farmDailyCoins();
  if (coins !== null) {
    if (farmDailyCoinsStart === null) farmDailyCoinsStart = coins;
    entry.netCoins = (entry.netCoins || 0) + (coins - farmDailyCoinsStart);
    farmDailyCoinsStart = coins;
  }
  const exp = farmDailyExpPercent();
  if (exp !== null) {
    if (farmDailyExpStart === null) farmDailyExpStart = exp;
    // เลเวลอัพทำให้ % ร่วง ให้ถือว่านับส่วนที่ขาดไปแล้วเต็มรอบแทนการทิ้ง
    entry.expPercent = (entry.expPercent || 0) + (exp >= farmDailyExpStart ? exp - farmDailyExpStart : exp + 100 - farmDailyExpStart);
    farmDailyExpStart = exp;
  }
  // ไม่เดาจำนวนมอนจากน้ำหนักกระเป๋า: น้ำหนักเพิ่มไม่ได้แปลว่าฆ่ามอนเท่าจำนวนนั้น
  // นับเฉพาะข้อความสถานะที่บอกจำนวนฆ่าชัดเจนด้านล่าง
  if (/ตาย|เสียชีวิต|ล้ม/.test(message || '')) entry.deaths += 1;
  const killMatch = (message || '').match(/ฆ่า\s*([\d,]+)\s*(?:ตัว|มอน)/);
  if (killMatch) entry.kills = Math.max(entry.kills, Number(killMatch[1].replaceAll(',', '')) || 0);
  saveFarmDaily();
  if (!historyPanel.hidden && historySummaryView && !historySummaryView.hidden) renderFarmSummary();
}
setInterval(() => { try { tickFarmDaily(''); } catch {} }, 5000);
// ข้อความ "กำลังฟาร์มที่ ..." ต้องโชว์ตัวที่กำลังตีตัวล่าสุดทุกวินาที
// เขียนเฉพาะในป้ายสถานะ ไม่ผ่าน say() จะได้ไม่ดันล็อก/ประวัติและไม่นับเป็นความคืบหน้า watchdog
setInterval(() => {
  try { syncFarmHeadMeta(); } catch {}
  if (!/^กำลังฟาร์มที่\s/.test(status.textContent || '')) return;
  const base = (status.querySelector('[data-status-text-value]')?.textContent ?? status.textContent ?? '').replace(/ · ตี\s*[·:].*$/, '');
  const target = farmTarget();
  const valueEl = status.querySelector('[data-status-text-value]');
  if (valueEl) valueEl.textContent = target.text ? base + ' · ' + target.text : base;
  else status.textContent = target.text ? base + ' · ' + target.text : base;
  syncFarmTargetImage(farmStatusImageSrc(status.textContent, target));
}, 1000);

// Watchdog เต็ม: จับอาการนิ่งเงียบที่ไม่มีข้อความผิดพลาด (โปรแกรมเดิมกู้เฉพาะขั้นที่พังให้เห็น)
// ฝั่งฟาร์ม (AUTO เปิด ไม่มีหน้าต่างงาน): 90 วิ เตือน+ถ่ายภาพ · 180 วิ ปิด AUTO ให้เกมเปิดฟาร์มใหม่
//   · 300 วิ ยกเลิกทั้งรอบแล้วเริ่มรอบฟาร์มใหม่ผ่าน scheduleFarmRestart เดิม (จำกัด 3 ครั้ง/10 นาทีเท่าเดิม
//   ตันซ้ำกว่านั้นระบบเดิมจะหยุดรอคนตรวจเอง)
// ฝั่งขั้นงานอื่น (ขาย/ฝาก/คราฟ/เดินทาง/ระหว่างขั้น): ไม่มีความคืบหน้า 240 วิ เตือน · 300 วิ ยกเลิกทั้งรอบเริ่มใหม่
// ขั้นยืนนิ่งปกติไม่ฟ้องผิด: ขาย/ฝาก/คราฟ/ซ่อมมีหน้าต่างงานเปิดและ AUTO ปิดก่อนเข้า · เดินทางมีธงเดินหรือแผนที่เปิด
//   · นั่งพักยาหมดหยุดนับ · ขั้นจริงทุกขั้นมีเวลารอสูงสุด 180 วิ จึงตั้งเส้นเตือน/กู้ไว้เกินนั้น
// สัญญาณคืบหน้า: EXP% / เหรียญ / น้ำหนัก / ชื่อแมพ / ตำแหน่งขยับตั้งแต่ 80 หน่วย / ข้อความฆ่าหรือตาย / ข้อความ say() ใหม่ / ชุดหน้าต่างเปลี่ยน
const farmStuckWarnMs = 90000;
const farmStuckReopenMs = 180000;
const farmStuckRestartMs = 300000;
const farmStuckGraceMs = 15000;
const farmPhaseWarnMs = 240000;
const farmPhaseRestartMs = 300000;
const farmWatchRecoverSignal = Symbol('farm-watch-recover');
// ตัวจำกัดเวลาต่อรอบ (กันบัญชี): ถึงขีดแล้วหยุดทั้งรอบ ห้ามเริ่มใหม่อัตโนมัติและห้ามใช้ทางกู้ของ watchdog
// หน่วยเป็นนาทีในช่องเลือก ค่า 0 = ปิดตัวจำกัด (รันไม่จำกัดเหมือนเดิม)
// ชื่อหน้าต่างจริงในเกมเท่านั้น: แท็บ Brew/Repair อยู่ในหน้าต่าง craft ไม่ใช่หน้าต่างแยก
const farmWatchBlockingWindows = ['shop', 'shopbag', 'store', 'bulk', 'bag', 'equip',
  'craft', 'life', 'map', 'chan', 'premstop', 'news', 'auto', 'status'];
let farmWatch = null;
let farmPhaseWatch = null;
let watchRestartCount = 0; // เพดานเริ่มรอบใหม่ของ watchdog เอง แยกจาก restartCount ของระบบเดิม
let watchdogGaveUp = false; // กันข้อความ/ภาพซ้ำทุก 5 วินาทีหลังครบเพดานกู้
function farmWatchReset() { farmWatch = null; }
function farmPhaseReset() { farmPhaseWatch = null; }
function farmWatchProgress() {
  if (farmWatch) { farmWatch.lastProgressAt = Date.now(); farmWatch.warned = false; farmWatch.stage = 0; }
}
function farmWatchResetCounts() { watchRestartCount = 0; watchdogGaveUp = false; }
function farmWatchLog(stage, detail, extra = {}) {
  try {
    console.log('__NIGHTCAMP_HELPER_WATCHDOG__' + JSON.stringify({ at: Date.now(), stage, detail, ...extra }));
  } catch {}
}
// กู้ขั้นสูงสุด: ยกเลิกทั้งรอบด้วยสัญญาณเฉพาะ watchdog ให้ runHelper จบและล้างหน้าจอก่อน
// แล้ว scheduleFarmRestart เดิมจะเริ่มรอบฟาร์มใหม่จากปลายทางเดิม (วาร์ป/เดินทาง/เปิด AUTO ตามทางปกติ)
function farmWatchAbortRun(reason, detail, snapshotReason) {
  if (!run || run.signal.aborted || modeSelect.value !== 'farm') return false;
  if (watchRestartCount >= farmRestartLimit) {
    if (!watchdogGaveUp) {
      watchdogGaveUp = true;
      farmWatchLog('give-up', detail + ' · กู้ครบเพดานแล้ว รอตรวจเอง', { reason });
      requestSnapshot(snapshotReason + '-giveup', detail);
      say('นิ่งซ้ำหลังกู้ครบ ' + farmRestartLimit + ' ครั้ง · หยุดรอตรวจด้วยตัวเอง');
    }
    return false;
  }
  watchdogGaveUp = false;
  watchRestartCount += 1;
  farmWatchLog('abort-restart', detail + ' · กู้ครั้งที่ ' + watchRestartCount,
    { reason, watchdogRestarts: watchRestartCount });
  requestSnapshot(snapshotReason, detail);
  say('นิ่งไม่หาย · ยกเลิกทั้งรอบแล้วเริ่มใหม่ผ่านระบบเดิม · ครั้งที่ ' + watchRestartCount);
  run.abort(farmWatchRecoverSignal);
  return true;
}
function farmWatchPosition() {
  const pos = farmSpotGame('read');
  return pos && Number.isFinite(pos.x) && Number.isFinite(pos.y)
    ? { map: pos.map || '', x: pos.x, y: pos.y } : null;
}
function farmWatchMoved(a, b) {
  if (!a || !b) return false;
  if (a.map && b.map && a.map !== b.map) return true;
  return Math.hypot(a.x - b.x, a.y - b.y) >= 80;
}
function farmWatchTick() {
  try {
    if (modeSelect.value !== 'farm' || scanning || recording || !nightCampLicense.allowed()) {
      farmWatchReset(); farmPhaseReset(); return;
    }
    const scope = visible('#sq');
    if (!scope) { farmWatchReset(); farmPhaseReset(); return; }
    const openWindows = [...scope.querySelectorAll('[data-sq]')]
      .filter(el => el.getClientRects().length && getComputedStyle(el).visibility === 'visible')
      .map(el => el.dataset.sq);
    const blockingOpen = openWindows.some(name => farmWatchBlockingWindows.includes(name));
    const farmingNow = trackingFarm && autoOn() && !walkingToDestination && !blockingOpen;
    if (!farmingNow) {
      farmWatchReset();
      if (!run || run.signal.aborted) { farmPhaseReset(); return; }
      farmPhaseTick(openWindows);
      return;
    }
    farmPhaseReset();
    // นั่งพักเมื่อยาหมด: เกมพักตัวอยู่กับที่โดยไม่มี EXP/เหรียญเพิ่ม เป็นเรื่องปกติ
    // อ่านตัวเลขในช่องลัด pot1/pot2 แบบเดียวกับ potionShortage() ใน farm() (ไม่ผูกขนาดยา S/M/L)
    if (autoRest) {
      const shortcutEmpty = [1, 2].every(slot =>
        visible(`#sq button[data-a="pot${slot}"] [data-f="n"]`)?.textContent.trim() === '0');
      if (shortcutEmpty) {
        if (farmWatch) farmWatch.lastProgressAt = Date.now();
        return;
      }
    }
    const coinsRaw = farmDailyCoins();
    const snapshot = {
      exp: farmDailyExpPercent(),
      coins: typeof coinsRaw === 'number' ? coinsRaw : null,
      load: weight(),
      zone: currentZone() || '',
      pos: farmWatchPosition()
    };
    if (snapshot.exp === null && snapshot.coins === null && snapshot.load === null) {
      farmWatchReset();
      return;
    }
    const now = Date.now();
    if (!farmWatch) {
      farmWatch = { ...snapshot, firstAt: now, lastProgressAt: now, warned: false, stage: 0 };
      return;
    }
    const progressed =
      (snapshot.exp !== null && farmWatch.exp !== null && snapshot.exp !== farmWatch.exp) ||
      (snapshot.coins !== null && farmWatch.coins !== null && snapshot.coins !== farmWatch.coins) ||
      (snapshot.load !== null && farmWatch.load !== null && snapshot.load !== farmWatch.load) ||
      (snapshot.zone && farmWatch.zone && snapshot.zone !== farmWatch.zone) ||
      farmWatchMoved(snapshot.pos, farmWatch.pos);
    if (progressed) {
      farmWatch = { ...snapshot, firstAt: farmWatch.firstAt, lastProgressAt: now, warned: false, stage: 0 };
      farmWatchResetCounts();
      return;
    }
    if (farmWatch.exp === null && snapshot.exp !== null) farmWatch.exp = snapshot.exp;
    if (farmWatch.coins === null && snapshot.coins !== null) farmWatch.coins = snapshot.coins;
    if (farmWatch.load === null && snapshot.load !== null) farmWatch.load = snapshot.load;
    if (!farmWatch.zone && snapshot.zone) farmWatch.zone = snapshot.zone;
    if (!farmWatch.pos && snapshot.pos) farmWatch.pos = snapshot.pos;
    if (now - farmWatch.firstAt < farmStuckGraceMs) return;
    const detail = 'AUTO เปิดแต่อย่างไม่ขยับ · EXP ' + (snapshot.exp === null ? 'อ่านไม่ได้' : snapshot.exp + '%') +
      ' · เหรียญ ' + (snapshot.coins === null ? 'อ่านไม่ได้' : snapshot.coins) +
      ' · น้ำหนัก ' + (snapshot.load === null ? 'อ่านไม่ได้' : Math.round(snapshot.load * 100) + '%') +
      ' · แมพ ' + (snapshot.zone || 'ไม่ทราบ') +
      ' · ตำแหน่ง ' + (snapshot.pos ? Math.round(snapshot.pos.x) + ',' + Math.round(snapshot.pos.y) : 'อ่านไม่ได้') +
      ' · หน้าต่างเปิด: ' + (openWindows.join(',') || 'ไม่มี');
    const idleMs = now - farmWatch.lastProgressAt;
    // ขั้น 3: ยังนิ่งหลังลองเปิด AUTO ใหม่แล้ว -> ยกเลิกทั้งรอบ เริ่มรอบฟาร์มใหม่ผ่านระบบเดิม
    if (idleMs >= farmStuckRestartMs && farmWatch.stage < 3) {
      farmWatchReset();
      farmWatchAbortRun('farm-stuck', detail + ' · 300 วิ', 'farm-stuck-restart');
      return;
    }
    // ขั้น 2: ปิด AUTO ก่อน เกมจะเปิดฟาร์มใหม่เองผ่าน farmUntilHeavy (เดินเข้าจุดที่บันทึกถ้ามีหมุด) ไม่ต้องกดแข่งกับรอบหลัก
    if (idleMs >= farmStuckReopenMs && farmWatch.stage < 2) {
      farmWatch.stage = 2;
      farmWatchLog('reopen-auto', detail + ' · 180 วิ', { reason: 'farm-stuck', auto: true });
      requestSnapshot('farm-stuck-reopen', detail);
      say('ฟาร์มนิ่ง 180 วิ · ปิด AUTO ให้เกมเปิดฟาร์มใหม่');
      try {
        if (autoOn() && run && !run.signal.aborted) press(run.signal, hudAuto(), 'ปิด AUTO เพื่อเปิดใหม่ไม่ได้');
      } catch {
        farmWatch.stage = 1;
        return;
      }
      return;
    }
    // ขั้น 1: เตือนครั้งเดียวต่อรอบค้าง
    if (farmWatch.warned || idleMs < farmStuckWarnMs) return;
    farmWatch.warned = true;
    farmWatch.stage = 1;
    farmWatchLog('warn', detail + ' · 90 วิ', {
      reason: 'farm-stuck', auto: true,
      exp: snapshot.exp, coins: snapshot.coins, load: snapshot.load, zone: snapshot.zone
    });
    requestSnapshot('farm-stuck', detail);
    say('เตือน: ฟาร์มนิ่ง 90 วิทั้งที่ AUTO เปิดอยู่ · ถ่ายภาพไว้ตรวจแล้ว · จะลองเปิด AUTO ใหม่ถ้ายังนิ่งต่อ');
  } catch {
    farmWatchReset(); farmPhaseReset();
  }
}
// ฝั่งขั้นงานอื่น: รอบกำลังรันแต่ไม่มีข้อความใหม่และหน้าจอไม่เปลี่ยนเกินเส้นเวลา -> เตือนแล้วกู้ขั้นสูงสุด
function farmPhaseTick(openWindows) {
  const now = Date.now();
  const snap = {
    say: farmSayCount,
    windows: openWindows.join(','),
    zone: currentZone() || '',
    load: weight(),
    pos: farmWatchPosition()
  };
  if (!farmPhaseWatch) {
    farmPhaseWatch = { ...snap, firstAt: now, lastProgressAt: now, warned: false };
    return;
  }
  const watch = farmPhaseWatch;
  const progressed = snap.say !== watch.say || snap.windows !== watch.windows ||
    (snap.zone && watch.zone && snap.zone !== watch.zone) ||
    (snap.load !== null && watch.load !== null && snap.load !== watch.load) ||
    farmWatchMoved(snap.pos, watch.pos);
  if (progressed) {
    farmPhaseWatch = { ...snap, firstAt: watch.firstAt, lastProgressAt: now, warned: false };
    farmWatchResetCounts();
    return;
  }
  if (snap.pos && !watch.pos) watch.pos = snap.pos;
  if (now - watch.firstAt < farmStuckGraceMs) return;
  const idleMs = now - watch.lastProgressAt;
  const detail = 'ขั้นงานนิ่ง · หน้าต่าง: ' + (openWindows.join(',') || 'ไม่มี') +
    ' · แมพ ' + (snap.zone || 'ไม่ทราบ') +
    ' · น้ำหนัก ' + (snap.load === null ? 'อ่านไม่ได้' : Math.round(snap.load * 100) + '%');
  if (idleMs >= farmPhaseRestartMs) {
    farmPhaseReset();
    farmWatchAbortRun('phase-stuck', detail + ' · 300 วิ', 'phase-stuck-restart');
    return;
  }
  if (idleMs >= farmPhaseWarnMs && !watch.warned) {
    watch.warned = true;
    farmWatchLog('warn', detail + ' · 240 วิ', { reason: 'phase-stuck' });
    requestSnapshot('phase-stuck', detail);
    say('เตือน: ขั้นงานนิ่ง 240 วิ · ถ่ายภาพไว้ตรวจแล้ว · จะเริ่มรอบใหม่ถ้ายังนิ่งต่อ');
  }
}
setInterval(() => { try { farmWatchTick(); } catch {} }, 5000);

async function playStopVoice() {
  try {
    if (!stopVoice) stopVoice = new Audio((typeof chrome !== 'undefined' && chrome.runtime && typeof chrome.runtime.getURL === 'function') ? chrome.runtime.getURL('farm-stopped-th.wav') : 'farm-stopped-th.wav');
    if (!stopVoice.paused) return true;
    stopVoice.currentTime = 0;
    await stopVoice.play();
    return true;
  } catch {
    return false;
  }
}

// ถ่ายจอไว้ศึกษา: ส่งสัญญาณให้โปรแกรมหลักถ่ายหน้านี้ตอนนี้ แล้วเก็บเป็น PNG ในโฟลเดอร์ logs
// โปรแกรมหลักจับคู่ภาพกับบรรทัด log ให้ด้วยชื่อเหตุการณ์และเวลาเดียวกัน
let snapshotLastAt = 0;
function requestSnapshot(reason, detail) {
  if (globalThis.__NIGHTCAMP_SNAPSHOT_DISABLED__) return;
  const now = Date.now();
  if (now - snapshotLastAt < 3000) return; // กันถ่ายรัวซ้ำเหตุการณ์เดิมใน 3 วินาที
  snapshotLastAt = now;
  try {
    const visibleWindows = visible('#sq')
      ? [...visible('#sq').querySelectorAll('[data-sq]')]
          .filter(el => el.getClientRects().length && getComputedStyle(el).visibility === 'visible')
          .map(el => el.dataset.sq)
      : [];
    console.log('__NIGHTCAMP_HELPER_SNAPSHOT__' + JSON.stringify({
      at: now, reason: String(reason || 'manual').slice(0, 80),
      detail: String(detail || '').slice(0, 300),
      status: String(status.textContent || '').slice(0, 300),
      mode: modeSelect.value, map: mapSelect.value || '',
      windows: [...new Set(visibleWindows)],
      weight: weight(), auto: autoOn(),
    }));
  } catch {}
}

// ชื่อตัวที่เกมกำลังตีอยู่ เห็นสดจาก HUD: [data-f="afs"] ขึ้นแบบ "ตี · แมงมุมใยเรือง" และเปลี่ยนเรื่อย ๆ
// farmTarget คืน {text, type}: text คือข้อความเดิมทุกตัวอักษร (ตัด 24 ตัวเฉพาะป้ายสถานะ) · type คือรหัสไฟล์รูปมอนจากเกม (อาจว่าง = ไม่มีรูป)
const farmTarget = () => {
  const text = (visible('#sq [data-f="afs"]')?.innerText || '').replace(/\s+/g, ' ').trim();
  if (!/^ตี\s*[·:]\s*.+/.test(text)) return { text: '', type: '' };
  let type = '';
  try { const t = farmSpotGame('target'); if (t && /^[a-z0-9_]+$/.test(String(t.type || ''))) type = t.type; } catch {}
  // ตัดเฉพาะป้ายสถานะ: ชื่อมอนยาวเกิน 24 ตัวอักษรตัดท้ายด้วย … (ล็อก/ประวัติใช้ข้อความเต็ม ไม่แตะ say)
  return { text: text.length > 24 ? text.slice(0, 24).trimEnd() + '…' : text, type };
};
// รูปในแถบสถานะ: วาง <img> ไว้หน้าข้อความเสมอแต่ซ่อนจนโหลดสำเร็จ (hidden) — รูปไม่มี/โหลดพลาด ข้อความเดิมยังอ่านรู้เรื่องเหมือนเดิม
// src ที่ใช้ได้: monsters/<id>.webp (มอนที่กำลังตี) · status-shop.png (ร้านโกโก้/ขาย/ฝาก/ซื้อ) · status-repair.png (ซ่อม)
// เปลี่ยนรูปเฉพาะตอน src เปลี่ยน กันโหลดซ้ำทุกวินาทีจาก interval ต่อท้ายชื่อมอน
let farmTargetTypeShown = null;
const syncFarmTargetImage = src => {
  const img = status.querySelector('[data-status-monster-img]');
  if (!img) return;
  const next = src || '';
  if (next === farmTargetTypeShown) return;
  farmTargetTypeShown = next;
  img.hidden = true;
  if (!next) { img.removeAttribute('src'); return; }
  const base = (typeof chrome !== 'undefined' && chrome.runtime && typeof chrome.runtime.getURL === 'function')
    ? chrome.runtime.getURL(next) : next;
  img.onload = () => { img.hidden = false; };
  img.onerror = () => { img.hidden = true; };
  img.src = base;
};
// รูปประจำข้อความสถานะ (ข้อความเดิมไม่เปลี่ยน): เดินไปร้าน/กำลังขาย/กำลังฝาก/กำลังซื้อยา → รูปพ่อค้า · ซ่อม → รูปเครื่องมือ · กำลังตี → รูปมอน
// ตรวจร้าน/ซ่อมก่อนข้อความตี เพราะข้อความเดินไปร้านอาจมีชื่อเป้าเก่าต่อท้ายอยู่
// เงื่อนไขแคบเฉพาะข้อความงานจริง (ขึ้นต้นด้วยกำลัง/เดินไปร้าน/หน้าต่างขาย/กำลังวาร์ป…เพื่อ…) ไม่จับข้อความเตือน เช่น “ไม่มีวัสดุขาย”
const farmStatusImageSrc = (text, target) => {
  const t = String(text || '');
  if (/ซ่อม/.test(t)) return 'status-repair.png';
  if (/^(กำลัง(เดินไปร้าน|วาร์ปกลับค่าย.*เพื่อ|ขาย|ฝาก|ซื้อ)|หน้าต่างขาย|ปิดหน้าจอขาย|เพื่อขาย|ก่อนซื้อยา|ซื้อยาแล้ว|ขายอุปกรณ์แล้ว|ทดสอบกลับร้าน|ทดสอบ(ขาย|ฝาก|ปิดร้าน))/.test(t) || /เดินไปร้านลุงโกโก้|ขายอุปกรณ์แล้ว|ฝาก.*เข้าคลัง/.test(t)) return 'status-shop.png';
  return / · ตี\s*[·:]/.test(t) && target && target.type ? 'monsters/' + target.type + '.webp' : '';
};
// ต่อท้ายเฉพาะข้อความ "กำลังฟาร์มที่ ..." · ข้อความอื่นไม่แตะ
// รับ target ที่เรียกมาจาก say() ครั้งเดียว (text/type จาก farmTarget ชุดเดียวกัน ไม่เรียก farmTarget เอง)
const withFarmTarget = (message, target) => {
  const text = String(message || '');
  if (!/^กำลังฟาร์มที่\s/.test(text) || / · ตี\s*[·:]/.test(text)) return text;
  return target && target.text ? text + ' · ' + target.text : text;
};

function say(message) {
  // สีสถานะจับจากข้อความตั้งต้น ไม่รวมชื่อตัวที่ต่อท้ายไป
  const text = String(message || '');
  const valueEl = status.querySelector('[data-status-text-value]');
  const target = farmTarget();
  const nextText = withFarmTarget(text, target);
  if (valueEl) valueEl.textContent = nextText;
  else status.textContent = nextText;
  syncFarmTargetImage(farmStatusImageSrc(nextText, target));
  message = status.textContent;
  status.dataset.statusState =
    /ข้ามไปขั้นต่อไป|ข้ามไปขั้นถัดไป/.test(text) ? 'skipped' :
    // แดงเฉพาะข้อความที่รอบหยุดจริงหรือล้มเหลวแบบจบรอบ · คำกว้างแบบ วาร์ปไม่ได้/เดินต่อ ไม่แดง
    /หยุดรอตรวจด้วยตัวเอง|หยุดที่ค่าย|ลองใหม่ครบ|ทดสอบ.*ไม่สำเร็จ|คัดลอกไม่สำเร็จ|สั่งซ่อมไม่สำเร็จ|ไปหาบอสไม่สำเร็จ|เกมหยุด AUTO · .*กำลังรอลองใหม่/.test(text) ? 'error' :
    text === 'หยุดแล้ว' || /กดหยุดฟาร์ม|หยุดฟาร์มเพื่อไปร้าน/.test(text) ? 'stopped' :
    /สำเร็จ|เสร็จ|ครบแล้ว|เข้าคลังครบ|ฟื้นแล้ว/.test(text) ? 'done' :
    /เลือดต่ำ|ยาใกล้หมด|จะหมด|ใกล้หมด/.test(text) ? 'warn' :
    run || /กำลัง|เริ่ม|เดินไป|วาร์ป|ขาย|ฝาก|ซ่อม|ซื้อ/.test(text) ? 'running' :
    /พร้อม/.test(text) ? 'ready' : 'ready';
  const stamped = `${new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })} · ${message}`;
  if (testStatus) testStatus.textContent = stamped;
  testLogEntries.push({ at: Date.now(), message: String(message || '') });
  if (testLogEntries.length > 50) testLogEntries.shift();
  renderTestLog();
  if (autoOn()) trackingFarm = true;
  // ข้อความลองใหม่ของตัวรันขั้นงาน (ลองใหม่ N/3 และรอกู้การทำงานต่อ) ไม่ใช่ความคืบหน้า:
  // ถ้านับ ตัววนลองใหม่จะรีเซ็ตเวลา phase watchdog ทุก 10/30 วิ ไม่มีวันโดนจับที่ 300 วิ
  // ข้อความอื่นทุกข้อความยังนับเหมือนเดิม
  if (!/· (?:ลองใหม่ \d+\/\d+|รอกู้การทำงานต่อ) ใน \d+ วินาที/.test(text)) farmSayCount++;
  tickFarmDaily(message);
  if (/ฆ่า\s*[\d,]+\s*(?:ตัว|มอน)|ตาย|เสียชีวิต|ล้ม/.test(message || '')) farmWatchProgress();
  if (/เกมหยุด AUTO · /.test(message || '')) farmWatchReset();
  if (trackingFarm) recordFarmEvent(message);
}

let helperGameAutoReported = false;

function reportHelperState(state, message, extra) {
  if (state === 'stopped') requestSnapshot('stopped', String(message || '').slice(0, 300));
  try {
    console.log('__NIGHTCAMP_HELPER_STATUS__' + JSON.stringify({
      state, message: String(message || '').slice(0, 300), at: Date.now(), ...(extra || {}),
    }));
  } catch {
    // Console may be unavailable; the Helper keeps running.
  }
}

// Night Mode: เปิด throttle เฉพาะจังหวะที่เกม AUTO ฟาร์มอยู่
// ส่งธงแยกต่างหาก ไม่ปนกับข้อความสถานะ running/stopped จะได้ไม่สร้างประวัติหรือแจ้งเตือนซ้ำ
function reportGameAuto(active, force = false) {
  const next = Boolean(active);
  if (next === helperGameAutoReported && !force) return;
  const changed = next !== helperGameAutoReported;
  helperGameAutoReported = next;
  try {
    console.log('__NIGHTCAMP_HELPER_GAME_AUTO__' + JSON.stringify({ gameAuto: next }));
  } catch {}
  if (changed && globalThis.__NIGHTCAMP_HELPER_NIGHT_MODE__) {
    debugLog({ stage: next ? 'farm-auto-start' : 'farm-auto-stop', phase: 'end', ...debugState() });
  }
}

// บันทึก debug ลงไฟล์ผ่าน main เท่านั้นตอน Night Mode เปิด: ใช้คู่กับ debugStep สำหรับขั้นกลับค่าย ขาย ฝาก
// ค่าสถานะอ่านสดทุกครั้งที่บันทึก main จะเติม throttle/helperEnabled/time ให้เอง
function debugLog(fields) {
  try {
    if (!globalThis.__NIGHTCAMP_HELPER_NIGHT_MODE__) return;
    const clean = {};
    for (const [k, v] of Object.entries(fields || {})) {
      if (v === undefined) continue;
      if (v === null) clean[k] = '';
      else if (typeof v === 'string') clean[k] = v.slice(0, 120);
      else if (typeof v === 'number' && Number.isFinite(v)) clean[k] = v;
      else if (typeof v === 'boolean') clean[k] = v;
      else clean[k] = String(v).slice(0, 120);
    }
    console.log('__NIGHTCAMP_HELPER_DEBUG__' + JSON.stringify({ ...clean, at: Date.now() }));
  } catch {}
}
function debugState() {
  let atCamp = '';
  try { atCamp = atForestCampNow(); } catch {}
  let auto = '';
  try { auto = autoOn(); } catch {}
  let w = null;
  try { w = weight(); } catch {}
  let sellAt = '';
  try { sellAt = typeof activeSellAt === 'function' ? activeSellAt() : ''; } catch {}
  return { autoOn: auto, atCamp, weight: w, sellAt, nightMode: true };
}
// ครอบขั้นงาน: บันทึก start/end/fail พร้อมเวลาที่ใช้ (ms) และสาเหตุผิดพลาดแบบสั้น
async function debugStep(stage, extra, action) {
  const startedAt = performance.now();
  const base = typeof extra === 'function' ? {} : (extra || {});
  const runExtra = typeof extra === 'function' ? {} : base;
  const fn = typeof extra === 'function' ? extra : action;
  debugLog({ stage, phase: 'start', ...debugState(), ...runExtra });
  try {
    const out = await fn();
    debugLog({
      stage, phase: 'end', ms: Math.round(performance.now() - startedAt),
      result: out === 'empty' ? 'empty' : out === 'skipped' ? 'skipped' : 'ok',
      ...debugState(), ...runExtra,
    });
    return out;
  } catch (error) {
    debugLog({
      stage, phase: 'fail', ms: Math.round(performance.now() - startedAt),
      error: String(error?.message || error).slice(0, 120),
      ...debugState(), ...runExtra,
    });
    throw error;
  }
}

class CharacterDown extends Error {}
class GameWaitTimeout extends Error {}
class PotionsEmpty extends Error {}
class RepairRequested extends Error {}
class LowHpWarp extends Error {}
class BossEscapeNeeded extends Error {
  constructor(boss) { super('เจอบอสเกิด'); this.boss = boss; }
}
// แมพสำรองหนีบอสมาจาก main ไฟล์เดียว: ทุกจอรับค่าเดียวกัน จึงวาร์ปไปแมพเดียวกันในแชนแนลเดิม
// แต่ละจอแยก persist:slotN localStorage ในจอจึงใช้แชร์ข้ามจอไม่ได้
// ส่งกลับ main ด้วย console.log แบบเดียวกับช่อง __NIGHTCAMP_HELPER_* อื่น ๆ
// ค่าในช่องเลือกบนหน้าจอนี้คือค่าที่ผู้ใช้เห็นและเลือกไว้จริง ใช้เป็นหลัก
// ค่าจาก main เป็นค่ากลางข้ามจอเท่านั้น: ถ้าช่องนี้ว่าง ให้ใช้ค่ากลางแทน
const readBossEscapeMap = () => bossEscapeMapSelect.value || bossEscapeMap;
const writeBossEscapeMap = name => {
  bossEscapeMap = typeof name === 'string' ? name : '';
  try { console.log('__NIGHTCAMP_HELPER_BOSS_ESCAPE_SET__' + JSON.stringify({ map: bossEscapeMap })); } catch {}
};
// ขอค่าปัจจุบันจาก main ตอนเปิดจอ (จอเปิดใหม่จะไม่พลาดค่าที่ตั้งไว้จากจอออื่น)
class RestockRequested extends Error {
  constructor(potions, shortage) {
    super('ยาถึงเกณฑ์เติม');
    this.potions = potions;
    this.shortage = shortage;
  }
}
const returnToCamp = () => gameButton(ThaiPatterns.returnToCamp,
  document, { includeDisabled: true });

