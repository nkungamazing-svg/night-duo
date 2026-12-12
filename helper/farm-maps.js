/* Copyright (c) 2026 Androidmodthai. All rights reserved. */
/* SPDX-License-Identifier: LicenseRef-Androidmodthai-Proprietary */
/* Written authorization from the rights holder is required to modify, bypass licensing, or redistribute this software. See LICENSE.txt. */
// ตัวช่วยอ่านแผนที่และพื้นที่ที่เรียนรู้ — แยกจาก farm.js ขั้น 3 (ย้ายตรง ๆ ไม่เปลี่ยนค่าหรือลำดับการเรียก)
// ไฟล์นี้โหลดหลัง farm-data.js ใน bundle เดียวกัน จึงเรียกชื่อเดิมจาก farm.js ได้ตรง ๆ

function readFarmAreas() {
  try {
    const saved = JSON.parse(localStorage.getItem(farmAreasKey));
    if (Array.isArray(saved)) return new Map(saved.filter(entry => Array.isArray(entry) &&
      typeof entry[0] === 'string' && (typeof entry[1] === 'string' || entry[1] === null)));
  } catch {
    // The current session can still learn when storage is unavailable.
  }
  return new Map();
}

function rememberFarmArea(zone, area) {
  if (!zone || !area || maps.has(zone) || genericZone(zone) || forestCampZone.test(zone) || mapMatches(zone, area)) return;
  const saved = readFarmAreas();
  const prior = saved.has(zone) ? saved.get(zone) : learnedFarmAreas.get(zone);
  const learned = prior === undefined || mapMatches(prior, area) ? area : null;
  learnedFarmAreas.set(zone, learned);
  if (saved.get(zone) === learned) return;
  saved.set(zone, learned);
  try { localStorage.setItem(farmAreasKey, JSON.stringify([...saved])); } catch {}
}

function normalizeMapName(value) {
  return value.toLowerCase().replace(/[‘’]/g, "'").replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/\s+/g, ' ').trim();
}

function farmCharacterLevel() {
  const text = visible('#sq [data-f="lvs"]')?.textContent.trim();
  const level = text?.match(/^(?:Lv\.?|เลเวล)\s*(\d+)/i)?.[1];
  return level ? Number(level) : null;
}

function mapLabelName(label) {
  return label.replace(/(?:\s*·\s*|\s+)(?:No monsters|ไม่มีมอนสเตอร์)\s*$/iu, '')
    .replace(/\s*·\s*(?:Lv\b|Safe\b|เลเวล|ปลอดภัย).*|\s+(?:Lv|เลเวล)\s*\d+.*$/is, '').trim();
}

function mapName(button) {
  const label = button.querySelector('.mw-tag b')?.textContent ||
    button.getAttribute('aria-label') || button.title || button.textContent;
  return mapLabelName(label);
}

async   function openMapDetails(signal, map, button, onPoll) {
  const expected = mapName(button);
  const normalized = normalizeMapName(expected);
  const startedAt = performance.now();
  press(signal, button, 'เลือกแผนที่ไม่ได้');
  return waitFor(signal, () => {
    if (mapWindow() !== map) throw new Error('แผนที่ถูกปิด');
    const info = map.querySelector('[data-f="info"]');
    const card = map.querySelector('[data-f="card"]');
    const heading = card?.querySelector('.th') || info?.querySelector(':scope > :first-child > .th') || info?.querySelector('.th');
    if (!heading) return null;
    // เกมไทยอาจห่อชื่อแผนที่ด้วย <b>/<span>; อ่าน textContent ทั้งก้อนแทน text node ตรง ๆ
    const name = mapLabelName((heading.textContent || '').trim());
    if (!name) return null;
    if (!normalized || normalizeMapName(name) === normalized || mapMatches(name, expected)) return name;
    // ชื่อจากปุ่มกับหัวแผงอาจต่าง suffix กัน (เช่น ชั้น/พื้นที่) — ถ้าแผงวาดเสร็จแล้ว
    // ให้เชื่อปุ่มที่เพิ่งคลิก เพราะนั่นคือแผนที่ที่เกมเลือกจริง
    return performance.now() - startedAt >= 900 ? expected : null;
  }, 5000, 'รายละเอียดแผนที่ยังไม่ขึ้น · ' + expected, 50, false, onPoll);
}

function readFarmMapStats(map) {
  // UI ใหม่: ป้าย Lv/EXP อยู่ในการ์ด [data-f="card"] นอก [data-f="info"] เดิม
  const tagRoot = map.querySelector('[data-f="card"]') || map.querySelector('[data-f="info"]');
  const tags = [...(tagRoot || map).querySelectorAll('.tag')]
    .map(tag => tag.textContent.trim());
  const range = tags.map(label => label.match(ThaiPatterns.mapLevel)?.[1]).find(Boolean);
  const percent = tags.map(label => label.match(ThaiPatterns.mapExp)?.[1]).find(Boolean);
  const fit = Object.keys(mapFitStates).find(state => tags.some(tag => mapFitStates[state].pattern.test(tag)));
  return {
    level: range ? 'Lv ' + range.replace(/\s*[-–—]\s*/, '–') : undefined,
    exp: percent === undefined ? undefined : Number(percent),
    fit
  };
}

function regionTab(map, id) {
  return [...map.querySelectorAll('button.tab[data-r]')]
    .find(button => button.dataset.r === id && button.getClientRects().length);
}

function mapPins(map) {
  return [...map.querySelectorAll('button.mw-pin[data-map]')]
    .filter(button => !button.disabled && button.getClientRects().length);
}

function dungeonButtons(map) {
  return [...map.querySelectorAll('[data-f="info"] button[data-map]')]
    .filter(button => button.getClientRects().length && !button.disabled);
}
