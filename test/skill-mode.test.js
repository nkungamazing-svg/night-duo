'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { readFarmSource } = require('./farm-source.js');

const source = readFarmSource();

function bodyOf(startNeedle, endNeedle) {
  const start = source.indexOf(startNeedle);
  assert.ok(start >= 0, 'missing: ' + startNeedle);
  const end = source.indexOf(endNeedle, start);
  assert.ok(end > start, 'missing end after: ' + startNeedle);
  return source.slice(start, end);
}

test('skill mode phase 1: settings only with defaults off', () => {
  const state = bodyOf('let autoRest = preferences.autoRest === true;',
    "const panel = document.createElement('aside');");
  // ค่าเริ่มต้นปิดทั้งหมด อ่านจาก preferences คีย์เดิมเท่านั้น ไม่เปิดเองเมื่อไม่มีค่าเก่า
  // ล็อกชั่วคราว: โหมดสกิลเริ่มปิดเสมอ ไม่เปิดเองจากค่าเก่า · 9/0 ยังอ่านค่าเก่าจาก prefs เหมือนเดิม (ไม่ทิ้ง)
  assert.match(state, /const skillModeLocked = true;/);
  assert.match(state, /let skillModeEnabled = false;/);
  assert.match(state, /let buff9Enabled = preferences\.buff9Enabled === true;/);
  assert.match(state, /let buff0Enabled = preferences\.buff0Enabled === true;/);
  assert.match(state, /let skillPressOrder = skillModeOrder\(preferences\.skillPressOrder\);/);
  assert.match(state, /let skillEnabled = skillEnabledSet\(preferences\.skillEnabled\);/);
  assert.match(state, /let skillSeconds = skillSecondsMap\(preferences\.skillSeconds\);/);
  assert.match(state, /let buff9Minutes = clampedIntPref\(preferences\.buff9Minutes, 30, 1, 240\);/);
  assert.match(state, /let buff0Minutes = clampedIntPref\(preferences\.buff0Minutes, 30, 1, 240\);/);
});

test('skill mode phase 1: saved values are validated and order is preserved in its own storage', () => {
  const data = bodyOf('const skillSlotIds =', '// นาทีสำหรับช่อง 9/0');
  assert.match(data, /const skillSlotIds = \['q', 'e', 'r', 'f', '3', '4', '5', '6'\];/);
  // ลำดับที่บันทึกไว้คงเดิม ตัวที่ขาดเติมท้าย ตัวซ้ำ/ตัวแปลกตัดทิ้ง
  assert.match(data, /\[\.\.\.new Set\(\[\.\.\.valid, \.\.\.skillSlotIds\]\)\]/);
  assert.match(data, /skillSlotIds\.includes\(id\)/);
  // ชุดสกิลที่เปิด: ไม่มีค่าเก่า = Q/E/R ตามเดิม มีค่าเก่าใช้ตามนั้น ตัดตัวแปลก/ซ้ำทิ้ง
  assert.match(data, /\(Array\.isArray\(saved\) \? saved : \['q', 'e', 'r'\]\)\.filter\(id => skillSlotIds\.includes\(id\)\)/);
  // ตัวแปลงค่าจำนวนเต็มตัวเดียวทั้งวินาทีและนาที: หนีบเข้าช่วง อ่านไม่ได้/ว่างจึงกลับค่าเริ่ม
  assert.match(data, /const clampedIntPref = \(value, fallback, min, max\) => \{/);
  assert.match(data, /Math\.min\(max, Math\.max\(min, Math\.round\(n\)\)\)/);
  // วินาทีต่อสกิลเปลี่ยนเป็นขั้น 0.5: ค่าเก่าปัดลงขั้น 0.5, 0/ว่าง = อัตโนมัติ
  assert.match(data, /clampedHalfSecondPref = \(value\) => \{/);
  assert.match(data, /return Number\.isFinite\(n\) \? Math\.min\(300, Math\.max\(0, Math\.floor\(n \* 2\) \/ 2\)\) : null;/);
  // อ่านข้อความในช่องแบบตัวอย่างกลับได้: "4.5 วิ" = 4.5 · "อัตโนมัติ"/ว่าง = 0
  assert.equal(data.includes("replace(/วิ$"), true);
  assert.equal(data.includes("text === 'อัตโนมัติ'"), true);
  assert.match(data, /Math\.floor\(n \* 2\) \/ 2/);
  assert.match(data, /skillSlotIds\.map\(id => \[id, clampedHalfSecondPref\(saved\?\.\[id\]\)\]\)/);
  assert.match(source, /clampedIntPref\(preferences\.buff9Minutes, 30, 1, 240\)/);
  assert.match(source, /clampedIntPref\(preferences\.buff0Minutes, 30, 1, 240\)/);
  // ค่าเก็บในกุญแจตั้งค่าเดิม ห้ามเปลี่ยนกุญแจ/ชื่อ bridge เดิม
  assert.match(source, /const preferencesKey = 'nightcamp-farm-helper-settings-v1';/);
});

test('skill mode phase 1: settings tab has ordered skill rows and 9/0 minute fields', () => {
  const panel = bodyOf('<div class="opt-group" data-skill-mode-group hidden>', '<span class="section-title">ขาย & ซ่อม</span>');
  // พับเก็บชั่วคราวตามคำสั่งผู้ใช้: กลุ่มซ่อนทั้งกลุ่มตั้งแต่หน้าแรก แต่โค้ดและค่าเดิมยังอยู่ครบ
  assert.match(panel, /data-skill-mode-group hidden/);
  assert.match(panel, /data-helper-panel="settings"/.source ? /เปิดโหมดสกิล/ : /เปิดโหมดสกิล/);
  // กลุ่มล็อก: หัวข้อบอกกำลังพัฒนา + ย่อปิดเป็นค่าเริ่มต้น (more-toggle ปิดอยู่แล้ว) + ตัวควบคุมทุกตัวปิดสนิท
  assert.match(panel, /<button type="button" class="more-toggle" data-more-toggle aria-expanded="false"><span>โหมดสกิล · กำลังพัฒนา<\/span>/);
  assert.match(panel, /กำลังพัฒนา · เปิดใช้ไม่ได้ชั่วคราวครับ ค่าเดิมที่ตั้งไว้ยังเก็บไว้ไม่หาย/);
  assert.doesNotMatch(panel, /class="opt-group[^>]*is-open|data-skill-mode-group[^>]*is-open/);
  assert.match(panel, /<input type="checkbox" data-skill-mode>/);
  assert.match(panel, /skill-mode-watermark/);
  assert.match(panel, /กำลังพัฒนา<\/span>/);
  assert.match(source, /skill-mode-watermark/);
  // ลายน้ำผูกคลาส is-locked ที่ตั้งจากธงล็อกตัวเดียว + disabled ทุกตัวควบคุมตั้งจาก JS จุดเดียว ไม่ฝังตายตัวใน HTML
  assert.match(source, /\[data-skill-mode-group\]\.is-locked \{ position:relative/);
  assert.match(source, /classList\.toggle\('is-locked', skillModeLocked\)/);
  assert.match(source, /el\.disabled = skillModeLocked;/);
  assert.doesNotMatch(source, /more-body::after/);
  assert.doesNotMatch(panel, /data-skill-mode disabled|data-buff9 disabled|data-buff0 disabled/);
  // แถวสกิลที่วาดจากเกมต้องปิดทุกปุ่มตอนล็อก + ตัวฟังต้องหยุดตอนล็อก
  assert.match(source, /box\.disabled = skillModeLocked;/);
  assert.match(source, /minus\.disabled = skillModeLocked;/);
  assert.match(source, /seconds\.disabled = skillModeLocked;/);
  assert.match(source, /plus\.disabled = skillModeLocked;/);
  assert.match(source, /skillRowsBox\.addEventListener\('click', event => \{\n    if \(skillModeLocked\) return;/);
  assert.match(source, /skillRowsBox\.addEventListener\('change', event => \{\n    if \(skillModeLocked\) return;/);
  assert.match(source, /skillModeToggle\.addEventListener\('change', \(\) => \{\n    if \(skillModeLocked\) \{ skillModeEnabled = false;/);
  // ตัวฟังแถว 9/0 ทั้งสามจุดต้องหยุดตอนล็อก: ติ๊ก ชนิด และนาทีแตะไม่ได้
  const bindBuff = bodyOf('const bindBuffRow =', 'bossEscapeToggle.addEventListener');
  assert.equal((bindBuff.match(/if \(skillModeLocked\) return;/g) || []).length, 3);
  assert.match(panel, /data-skill-rows/);
  assert.match(panel, /<input type="checkbox" data-buff9>/);
  assert.match(panel, /ปุ่ม 9 ใส่อะไรก็ได้ตามที่ต้องการ/);
  assert.match(panel, /data-buff9-kind/);
  assert.match(panel, /value="food">อาหาร/);
  assert.match(panel, /value="potion">ยา/);
  assert.match(panel, /<input type="number" data-buff9-minutes min="1" max="240"/);
  assert.match(panel, /<input type="checkbox" data-buff0>/);
  assert.match(panel, /ปุ่ม 0 ใส่อะไรก็ได้ตามที่ต้องการ/);
  assert.match(panel, /data-buff0-kind/);
  assert.match(panel, /<input type="number" data-buff0-minutes min="1" max="240"/);
  // คำอธิบายต้องตรงพฤติกรรมจริง: เปิดโหมด = เกมตีธรรมดาอย่างเดียว + คืนค่าเดิมตอนปิด/จบรอบ + กดสกิลเองตามที่ตั้ง
  assert.match(panel, /เปิดโหมดสกิลแล้วเกมจะตีธรรมดาอย่างเดียว/);
  assert.match(panel, /เราเก็บค่า AUTO เดิมในเกมไว้และคืนให้ตอนปิดโหมดหรือจบรอบ/);
  assert.match(panel, /กดสกิลเองตามลำดับและวินาทีที่ตั้งไว้เฉพาะตอน AUTO เปิดอยู่/);
  assert.doesNotMatch(panel, /เฟสแรก: บันทึกค่าที่ตั้งไว้ ยังไม่กดปุ่มสกิลและไม่แก้ค่า AUTO ในเกม/);
  // หน้าตั้งค่านี้อยู่ในแท็บตั้งค่าเดิม ต้องมาก่อนกลุ่ม ขาย & ซ่อม
  assert.ok(source.indexOf('data-skill-mode-group') < source.indexOf('<span class="section-title">ขาย & ซ่อม</span>'));
  // แถวสกิลวาดครั้งเดียวตามลำดับที่ตั้ง มีปุ่มขึ้น/ลงและช่องวินาทีต่อสกิล
  const render = bodyOf('const renderSkillRows = () => {', 'const restockToggle =');
  assert.match(render, /visibleButtons\.flatMap\(\(\[id, btn\]\) => \{/);
  // รูปสกิลเอา img จากปุ่มจริงในเกมมาใส่ และปุ่มว่าง/ซ่อนไม่สร้างแถว
  assert.match(render, /btn\.querySelector\('img'\)/);
  assert.match(render, /dataset\.skillIcon = id/);
  assert.match(render, /icon\.src = iconSrc/);
  assert.match(render, /const visibleButtons = skillPressOrder\.map\(id => \[id, skillGameButton\(id\)\]\)/);
  assert.equal(render.includes('.filter(([id, btn]) => skillGameHasSkill(btn, id))'), true);
  assert.match(source, /getComputedStyle\(btn\)\.visibility === 'visible'\)/);
  // คูลดาวน์สดจาก [data-f="cdt"] ในปุ่มเกม โชว์ข้างสกิล
  const cooldown = bodyOf('const skillCooldownFromTitle = (btn) => {', 'const skillSecondsText');
  // คูลดาวน์อ่านจากชิ้น "คูลดาวน์" ใน title ของปุ่มเกม ไม่ใช้ [data-f="cdt"] ที่เป็นเวลาเหลือ
  assert.match(cooldown, /skillGameTitle\(btn\)/);
  assert.match(cooldown, /startsWith\('คูลดาวน์'\)/);
  assert.match(cooldown, /part\.includes\('%'\)/);
  assert.equal(cooldown.includes('part.match(/('), true);
  assert.equal(cooldown.includes('\\d+(?:\\.\\d+)?'), true);
  assert.doesNotMatch(cooldown, /\[data-f="cdt"\]|skillCooldownMax/);
  assert.match(cooldown, /คูลดาวน์/);
  // ไม่มีชิ้นคูลดาวน์ใน title หรือเลขเป็น 0/อ่านไม่ได้ = โชว์ -
  assert.match(cooldown, /Number\.isFinite\(n\) && n > 0 \? n : null/);
  assert.match(cooldown, /'คูลดาวน์ ' \+ n \+ ' วิ'/);
  assert.match(cooldown, /'คูลดาวน์ - วิ'/);
  // ชื่อสกิลจากปุ่มเกมจริง ไม่ใช่ตัวอักษรปุ่มลัด
  const gameName = bodyOf('const skillGameName = (btn, id) => {', '// คูลดาวน์จาก title');
  assert.match(source, /const skillGameTitle = \(btn\) => btn\?\.getAttribute\?\.\('title'\)/);
  assert.match(source, /btn\?\.getAttribute\?\.\('title'\) \|\| btn\?\.title/);
  assert.match(gameName, /skillGameTitle\(btn\)/);
  assert.match(gameName, /split\(\/\[\\u00b7\|\\u2022\]\/\)\[0\]/);
  assert.doesNotMatch(gameName, /innerText|innerHTML|\[data-f="name"\]/);
  assert.match(render, /dataset\.skillCd = id/);
  assert.match(render, /cd\.textContent = skillCooldownText\(btn\);/);
  // อัปเดตอัตโนมัติ: ช่องว่างกลับมา/หาย = วาดแถวใหม่, ถ้าแถวเดิมอยู่แค่เปลี่ยนตัวเลขคูลดาวน์
  const refresh = bodyOf('const refreshSkillRows = () => {', 'const restockToggle =');
  assert.match(refresh, /setInterval\(\(\) => \{ if \(!globalThis\.__NIGHTCAMP_HELPER_NIGHT_MODE__\) refreshSkillRows\(\); \}, 500\);/);
  assert.doesNotMatch(refresh, /catch \{ \/\* ข้ามรอบนี้ \*\/ \}/);
  assert.match(refresh, /shownIds\.join\(','\) !== visibleIds\.join\(','\)/);
  assert.match(refresh, /data-skill-name="/);
  assert.match(refresh, /nameEl\.textContent = skillGameName\(btn, id\);/);
  // แถวตามแบบตัวอย่าง (image9.jpg): เลขลำดับ | รูป | ชื่อสกิล+คูลดาวน์ | − ช่องเวลา + | ขึ้น ลง
  assert.match(render, /num\.className = 'skill-num'/);
  assert.match(render, /num\.textContent = String\(shown\);/);
  assert.match(render, /name\.className = 'skill-name'/);
  assert.match(render, /name\.textContent = skillGameName\(btn, id\);/);
  assert.match(render, /minus\.dataset\.skillMinus = id/);
  assert.match(render, /minus\.textContent = '−'/);
  assert.match(render, /plus\.dataset\.skillPlus = id/);
  assert.match(render, /seconds\.value = skillSecondsText\(id\);/);
  assert.match(source, /const skillSecondsText = \(id\) => skillSeconds\[id\] \? String\(skillSeconds\[id\]\) \+ ' วิ' : 'อัตโนมัติ';/);
  assert.match(render, /up\.textContent = 'ขึ้น'/);
  assert.match(render, /down\.textContent = 'ลง'/);
  assert.doesNotMatch(render, /seconds\.placeholder|seconds\.step|อัตโนมัติ':/);
  assert.match(render, /dataset\.skillEnabled = id/);
  assert.match(render, /dataset\.skillSeconds = id/);
  assert.match(render, /dataset\.skillUp = id/);
  assert.match(render, /dataset\.skillDown = id/);
  // ปุ่มขึ้น/ลงปิดตามแถวที่โชว์จริง ไม่ใช่ลำดับทั้งหมด (ปุ่มว่างที่ซ่อนไม่นับ)
  assert.match(render, /up\.disabled = skillModeLocked \|\| shown === 1;/);
  assert.match(render, /down\.disabled = skillModeLocked \|\| shown === visibleButtons\.length;/);
  assert.match(render, /const visibleButtons = skillPressOrder\.map/);
  assert.equal(render.includes('.filter(([id, btn]) => skillGameHasSkill(btn, id))'), true);
});

test('buff slots: live buff strip blocks re-press and loop calls it in farmUntilHeavy', () => {
  // อ่านแถบบัฟสดจาก DOM ตรง ๆ ไม่จับจากรูป/ข้อความอื่น
  const readerStart = source.indexOf('const buffActive = (pattern) => {');
  const reader = source.slice(readerStart, readerStart + 500);
  assert.match(reader, /document\.querySelector\('\#sq \[data-p="buffs"\]'\)/);
  assert.match(reader, /querySelectorAll\('\[data-a="buff"\]'\)/);
  assert.match(reader, /el\.getClientRects\(\)\.length/);
  assert.match(reader, /getComputedStyle\(el\)\.visibility === 'visible'/);
  assert.match(reader, /pattern\.test\(el\.title \|\| el\.getAttribute\?\.\('title'\) \|\| ''\)\)/);
  assert.match(reader, /\} catch \{ return false; \}/);
  assert.equal(reader.includes('buffStripSeen'), false);
  assert.equal(reader.includes("querySelectorAll('#sq"), false);
  // คำค้นบัฟแยกตามช่อง 9/0 และไม่หลุดไปจับบัฟอื่นที่ไม่มีคำเหล่านี้
  assert.match(source, /const buffExpPattern = \/EXP\|ประสบการณ์\/i;/);
  assert.match(source, /const buffJobPattern = \/Job\|อาชีพ\|จ๊อบ\/i;/);

  const press = bodyOf('const pressBuffSlotIfDue = (signal, slot) => {', 'const bindBuffRow =');
  // ล็อกไว้ = ไม่กดเองแม้ค่าเก่าจะเปิดไว้ · ปลดล็อกแล้วค่าที่อ่านไว้กลับมาทำงานเหมือนเดิม (ไม่แก้ prefs)
  assert.match(press, /if \(skillModeLocked\) return false;/);
  assert.match(press, /if \(buffActive\(state\.pattern\)\) return false;/);
  assert.match(press, /state\.minutes \* 60000/);
  // กดเฉพาะปุ่มที่มีของจริงและกดได้
  assert.match(press, /visible\('#sq button\[data-a="' \+ slot \+ '"\]'\)/);
  assert.match(press, /button\.disabled \|\| button\.getAttribute\?\.\('aria-disabled'\) === 'true'/);
  assert.match(press, /\^\\d\+\(\?:,\\d\{3\}\)\*\$/);
  assert.match(press, /Number\(countText\.replaceAll\(',', ''\)\) <= 0/);
  assert.match(press, /press\(signal, button,/);
  assert.match(press, /state\.mark\(\);/);
  // ช่อง 9 จับบัฟ EXP และช่อง 0 จับบัฟ Job แยกกัน
  const state = bodyOf('const buffRowState = (slot) => {', 'const pressBuffSlotIfDue =');
  assert.match(state, /slot === 'pot3'/);
  assert.match(state, /pattern: timedSlotPattern\(buff9Kind\)/);
  assert.match(state, /pattern: timedSlotPattern\(buff0Kind\)/);
  assert.match(state, /buff9LastPressedAt = performance\.now\(\)/);
  assert.match(state, /buff0LastPressedAt = performance\.now\(\)/);
  // รอบแรกหลังติ๊กเปิดให้กดทันที (last เริ่ม -Infinity) และเวลาเก็บในความจำอย่างเดียว
  assert.match(source, /let buff9LastPressedAt = -Infinity;/);
  assert.match(source, /let buff0LastPressedAt = -Infinity;/);
  const savedSettings = bodyOf('const saveSettings = () => {', "mapSelect.addEventListener('change'");
  assert.doesNotMatch(savedSettings, /buff9LastPressedAt|buff0LastPressedAt/);

  // เรียกในวงตรวจเดิม farmUntilHeavy เท่านั้น และพังต้องข้ามเงียบ
  const loopStart = source.indexOf('async function farmUntilHeavy');
  const loop = source.slice(loopStart, loopStart + 900);
  assert.match(loop, /pressBuffSlotIfDue\(signal, 'pot3'\); pressBuffSlotIfDue\(signal, 'pot4'\);/);
  assert.match(loop, /\} catch \{ \/\* ข้ามปุ่ม 9\/0 รอบนี้ \*\/ \}/);
  assert.doesNotMatch(source, /typeof pressBuffSlotIfDue/);
});

test('skill mode: settings save and reload, live toggle applies manual AUTO', () => {
  // วาดแถว + ตั้งค่าเริ่มต้นตอนเปิดจอจากค่าที่บันทึกไว้
  assert.match(source, /skillModeToggle\.checked = skillModeEnabled;/);
  assert.match(source, /renderSkillRows\(\);/);
  // บันทึกกลับ preferences เดิมครบทุกค่า
  const save = bodyOf('const saveSettings = () => {', "mapSelect.addEventListener('change'");
  assert.match(save, /skillModeEnabled, skillPressOrder,/);
  assert.match(save, /skillEnabled: skillPressOrder\.filter\(id => skillEnabled\.has\(id\)\), skillSeconds,/);
  assert.match(save, /buff9Enabled, buff9Minutes, buff9Kind, buff0Enabled, buff0Minutes, buff0Kind,/);
  // ผูกเหตุการณ์ครบ: เปิด/ปิดโหมด, ติ๊กสกิล, วินาทีต่อสกิล, เลื่อนลำดับ, ช่อง 9/0
  assert.match(source, /skillModeToggle\.addEventListener\('change'/);
  assert.match(source, /skillRowsBox\.addEventListener\('click'/);
  assert.match(source, /button\[data-skill-up\], button\[data-skill-down\]/);
  assert.match(source, /skillRowsBox\.addEventListener\('change'/);
  assert.match(source, /skillSeconds\[secondsId\] = parsed;/);
  assert.match(source, /event\.target\.value = skillSecondsText\(secondsId\);/);
  // ปุ่ม −/+ ปรับทีละ 0.5 และเขียนค่ากลับช่องเดิมทันทีโดยไม่วาดแถวใหม่
  assert.match(source, /button\[data-skill-minus\], button\[data-skill-plus\]/);
  assert.match(source, /delta = stepBtn\.dataset\.skillPlus \? 0\.5 : -0\.5/);
  assert.match(source, /skillSeconds\[stepId\] = clampedHalfSecondPref\(\(skillSeconds\[stepId\] \|\| 0\) \+ delta\);/);
  assert.match(source, /const parsed = clampedHalfSecondPref\(event\.target\.value\);/);
  assert.match(source, /if \(parsed === null\) \{ event\.target\.value = skillSecondsText\(secondsId\); return; \}/);
  // ขึ้น/ลงสลับกับแถวที่มองเห็นถัดไป ไม่ใช่ตัวถัดไปในลำดับทั้งหมด
  const moveHandler = bodyOf('const move =', 'const enabledId =');
  assert.match(moveHandler, /visibleIds\[visibleIndex \+ \(upId \? -1 : 1\)\]/);
  assert.match(moveHandler, /if \(other < 0\) return;/);
  assert.doesNotMatch(moveHandler, /index - 1 : index \+ 1/);
  const stepHandler = bodyOf('const stepBtn =', 'const move =');
  assert.doesNotMatch(stepHandler, /renderSkillRows\(\)/);
  // ปุ่ม 9/0 ผูกด้วยชุดเดียวกัน ห้ามมีตัวผูกซ้ำแยกชุด
  assert.match(source, /const bindBuffRow = \(toggle, kindSelect, input, applyEnabled, applyKind, applyMinutes\) => \{/);
  assert.match(source, /bindBuffRow\(buff9Toggle, buff9KindSelect, buff9MinutesInput,/);
  assert.match(source, /bindBuffRow\(buff0Toggle, buff0KindSelect, buff0MinutesInput,/);
  assert.doesNotMatch(source, /buff9Toggle\.addEventListener|buff0Toggle\.addEventListener/);
  // เฟสกดจริง: ตัวผูกตั้งค่าห้ามกดปุ่มสกิลตรง ๆ · การแก้ Auto.set ทำผ่าน bridge camp เท่านั้น
  const skillCode = [
    bodyOf('const skillSlotIds =', '// นาทีสำหรับช่อง 9/0'),
    bodyOf('let skillModeEnabled =', "const panel = document.createElement('aside');"),
    bodyOf('const skillModeToggle =', 'const restockToggle ='),
    bodyOf("skillModeToggle.addEventListener('change'", 'const buffRowState'),
  ].join('\n');
  assert.doesNotMatch(skillCode, /Auto\.set|auto\.saveSet|\.click\(\)/);
  // อ่านปุ่มสกิลในเกมเพื่อรูป/คูลดาวน์ได้ และตัวกดจริงอยู่ในส่วนกดสกิลของวงฟาร์มเท่านั้น
  assert.match(skillCode, /#sq button\[data-a="slot"\]\[data-k="/);
  // ปุ่ม 9/0 กดผ่าน pressBuffSlotIfDue ในวงฟาร์มเท่านั้น ห้ามกดตรงในตัวผูกตั้งค่า
  assert.doesNotMatch(skillCode, /pressBuffSlotIfDue|pot3|pot4/);
});

test('skill rows: title parsing keeps first segment as name and reads cooldown seconds', () => {
  const needles = ['const skillGameTitle =', 'const skillGameName =', 'const skillCooldownFromTitle =', 'const skillCooldownText ='];
  const starts = needles.map(needle => {
    const at = source.indexOf(needle);
    assert.ok(at >= 0, 'missing ' + needle);
    return at;
  });
  const ends = [...starts.slice(1), source.indexOf('const skillSecondsText')];
  const grabbed = starts.map((at, i) => source.slice(at, ends[i])).join('\n');
  const factory = new Function(grabbed + '\nreturn { skillGameName: skillGameName, skillCooldownFromTitle: skillCooldownFromTitle, skillCooldownText: skillCooldownText };');
  const { skillGameName, skillCooldownFromTitle, skillCooldownText } = factory();
  const B = t => ({ getAttribute: k => k === 'title' ? t : null });
  const P = t => ({ getAttribute: () => null, title: t });
  // รูปแบบที่บันทึกจาก HTML ในแชท: ชื่อ · Lv · SP · คูลดาวน์ X วิ (และตัวเลขจากรูปตัวอย่าง)
  assert.equal(skillGameName(B('ทะเลเพลิง · Lv 10 · SP 45 · คูลดาวน์ 4 วิ'), 'q'), 'ทะเลเพลิง');
  assert.equal(skillCooldownFromTitle(B('ทะเลเพลิง · Lv 10 · SP 45 · คูลดาวน์ 4 วิ')), 4);
  assert.equal(skillGameName(B('วงแหวนเพลิง · Lv 10 · SP 30 · คูลดาวน์ 4.9 วิ'), 'e'), 'วงแหวนเพลิง');
  assert.equal(skillCooldownFromTitle(B('วงแหวนเพลิง · Lv 10 · SP 30 · คูลดาวน์ 4.9 วิ')), 4.9);
  assert.equal(skillGameName(B('ระบายความร้อน · Lv 3 · SP 10 · คูลดาวน์ 2.9 วิ'), 'r'), 'ระบายความร้อน');
  assert.equal(skillCooldownFromTitle(B('ระบายความร้อน · Lv 3 · SP 10 · คูลดาวน์ 2.9 วิ')), 2.9);
  // ตัวคั่นอื่นและป้ายปุ่มลัดนำหน้า/ท้ายชื่อ
  assert.equal(skillGameName(B('ทะเลเพลิง | Lv 10 | คูลดาวน์ 4 วิ'), 'q'), 'ทะเลเพลิง');
  assert.equal(skillGameName(B('Q: ทะเลเพลิง · คูลดาวน์ 4 วิ'), 'q'), 'ทะเลเพลิง');
  assert.equal(skillGameName(B('ทะเลเพลิง (Q) · คูลดาวน์ 4 วิ'), 'q'), 'ทะเลเพลิง');
  // property title ตรงเมื่อไม่มี attribute
  assert.equal(skillCooldownText(P('ชื่อ · คูลดาวน์ 2 วิ')), 'คูลดาวน์ 2 วิ');
  // รูปแบบหน่วยอื่น: "คูลดาวน์: 4 วิ" / "นาที" แปลงเป็นวินาที / ไม่มีหน่วย = วินาที
  assert.equal(skillCooldownFromTitle(B('ชื่อ · คูลดาวน์: 4 วิ')), 4);
  assert.equal(skillCooldownFromTitle(B('ชื่อ · คูลดาวน์ 1 นาที')), 60);
  assert.equal(skillCooldownFromTitle(B('ชื่อ · คูลดาวน์ 4.5')), 4.5);
  // ชิ้นเปอร์เซ็นต์ไม่ใช่เวลารอ และเลข 0/อ่านไม่ได้ = ไม่รู้
  assert.equal(skillCooldownFromTitle(B('ชื่อ · คูลดาวน์ −15%')), null);
  assert.equal(skillCooldownFromTitle(B('ชื่อ · คูลดาวน์ 0 วิ')), null);
  assert.equal(skillCooldownFromTitle(B('ชื่อ · SP 45')), null);
  assert.equal(skillCooldownText(B('')), 'คูลดาวน์ - วิ');
  // ว่าง/ไม่มีปุ่ม = ป้ายปุ่มลัดเดิม คูลดาวน์ไม่รู้
  assert.equal(skillGameName(B(''), 'q'), 'Q');
  assert.equal(skillGameName(null, '3'), '3');
});

test('skill mode real press: farm loop presses in order, run start applies manual and end restores', () => {
  const loopStart = source.indexOf('async function farmUntilHeavy');
  const loop = source.slice(loopStart, loopStart + 1200);
  assert.match(loop, /if \(autoOn\(\)\) pressSkillsIfDue\(signal\);/);
  assert.match(loop, /} catch \{ \/\* ข้ามสกิลรอบนี้ \*\//);
  const press = bodyOf('const pressSkillIfDue = (signal, id) => {', 'const pressSkillsIfDue =');
  assert.match(press, /if \(skillModeLocked \|\| !skillModeEnabled \|\| !skillEnabled\.has\(id\)\) return false;/);
  assert.doesNotMatch(source, /const pressSkillsIfDue = \(signal\) => \{\n    if \(skillModeLocked/);
  assert.match(press, /skillSeconds\[id\] \|\| 0/);
  assert.match(press, /configured > 0 && performance\.now\(\) - \(skillLastPressedAt\[id\] \?\? -Infinity\) < configured \* 1000/);
  assert.match(press, /const button = skillGameButton\(id\);/);
  assert.match(press, /!skillGameVisible\(button\)/);
  assert.match(press, /press\(signal, button,/);
  assert.match(press, /skillLastPressedAt\[id\] = performance\.now\(\);/);
  const allStart = source.indexOf('const pressSkillsIfDue = (signal) => {');
  const all = source.slice(allStart, allStart + 300);
  assert.match(all, /for \(const id of skillPressOrder\) pressSkillIfDue\(signal, id\);/);
  // เปิดโหมดสด: เปิด=manual, ปิด=restore ทันที
  const toggle = bodyOf("skillModeToggle.addEventListener('change'", 'const buffRowState');
  assert.match(toggle, /if \(skillModeLocked\) \{ skillModeEnabled = false;/);
  assert.match(toggle, /applySkillModeAuto\(\)/);
  assert.match(toggle, /restoreSkillModeAuto\(\)/);
  // เริ่มรอบฟาร์ม: เก็บ/ตั้งตีธรรมดา · จบรอบ: คืนค่าเดิมทุกทางออก
  assert.match(source, /if \(trackingFarm && skillModeEnabled\) \{/);
  assert.match(source, /applySkillModeAuto\(\)/);
  assert.match(source, /if \(savedAutoSkillSet\) restoreSkillModeAuto\(\);/);
  // ค่าเดิมเก็บในความจำเท่านั้น ห้ามบันทึกใส่ preferences
  const save = bodyOf('const saveSettings = () => {', "mapSelect.addEventListener('change'");
  assert.doesNotMatch(save, /savedAutoSkillSet|skillLastPressedAt/);
  // bridge ส่ง manual/restore ผ่าน camp เท่านั้น ไม่แตะ Auto.set ตรงใน helper
  assert.match(bodyOf('const applySkillModeAuto = () => {', 'const restoreSkillModeAuto'), /action: 'auto-skills', mode: 'manual'/);
  assert.match(bodyOf('const restoreSkillModeAuto = () => {', 'const skillLastPressedAt'), /action: 'auto-skills', mode: 'restore', saved: savedAutoSkillSet/);
});

test('empty skill slots hidden and timed slots 9/0 accept any kind user sets', () => {
  // ช่องว่าง = ไม่มีชื่อจริงใน title และไม่มีรูปที่ใช้ได้ → ไม่สร้างแถว (ทั้งวาดครั้งแรกและ refresh ทุก 500ms)
  const has = bodyOf('const skillGameHasSkill = (btn, id) => {', '// ชื่อสกิล: title');
  assert.match(has, /if \(!skillGameVisible\(btn\)\) return false;/);
  assert.match(has, /skillGameName\(btn, id\) !== id\.toUpperCase\(\)/);
  assert.match(has, /img\.complete !== false && img\.naturalWidth !== 0/);
  assert.match(source, /\.filter\(\(\[id, btn\]\) => skillGameHasSkill\(btn, id\)\)/);
  assert.match(source, /order\.filter\(id => skillGameHasSkill\(skillGameButton\(id\), id\)\)/);
  assert.match(source, /skillPressOrder\.filter\(one => skillGameHasSkill\(skillGameButton\(one\), one\)\)/);
  // รันตัวกรองจริง: ปุ่มโชว์แต่ title ว่าง+ไม่มีรูป = ตัดทิ้ง · มีรูปหรือมีชื่อ = เก็บ
  const needles = ['const skillGameTitle =', 'const skillGameName =', 'const skillCooldownFromTitle =', 'const skillCooldownText ='];
  const starts = needles.map(n => source.indexOf(n));
  const ends = [...starts.slice(1), source.indexOf('const skillSecondsText')];
  const grabbed = [source.slice(source.indexOf('const skillGameVisible ='), source.indexOf('const skillGameTitle =')),
    ...starts.map((at, i) => source.slice(at, ends[i]))].join('\n');
  const factory = new Function(grabbed + '\nreturn { skillGameHasSkill: skillGameHasSkill };');
  const { skillGameHasSkill } = factory();
  const btn = (title, img) => ({ getClientRects: () => [1], getAttribute: k => k === 'title' ? title : null, title,
    querySelector: sel => sel === 'img' ? img : null });
  const vis = { visibility: 'visible' };
  globalThis.getComputedStyle = () => vis;
  assert.equal(skillGameHasSkill(btn('', null), 'f'), false);
  assert.equal(skillGameHasSkill(btn('', { getAttribute: () => '', src: '', complete: true, naturalWidth: 0 }), 'f'), false);
  assert.equal(skillGameHasSkill(btn('', { getAttribute: () => 'a.png', src: 'a.png', complete: true, naturalWidth: 32 }), 'f'), true);
  assert.equal(skillGameHasSkill(btn('ทะเลเพลิง · คูลดาวน์ 4 วิ', null), 'q'), true);
  assert.equal(skillGameHasSkill({...btn('Q: · คูลดาวน์ 4 วิ', null)}, 'q'), false);

  // ปุ่ม 9/0: ชนิดเลือกได้ 5 แบบ ค่าเริ่มต้นเดิมคงไว้ (9=EXP, 0=Job) ค่าแปลกกลับค่าเริ่มต้นของช่องนั้น
  assert.match(source, /const timedSlotKinds = \['exp', 'job', 'buff', 'food', 'potion'\];/);
  assert.match(source, /let buff9Kind = timedSlotKindPref\(preferences\.buff9Kind, 'exp'\);/);
  assert.match(source, /let buff0Kind = timedSlotKindPref\(preferences\.buff0Kind, 'job'\);/);
  assert.match(source, /buff9Minutes, buff9Kind, buff0Enabled, buff0Minutes, buff0Kind,/);
  assert.match(source, /buff9KindSelect\.value = buff9Kind;/);
  assert.match(source, /const timedSlotPattern = \(kind\) => kind === 'exp' \? buffExpPattern : kind === 'job' \? buffJobPattern : null;/);
  assert.match(source, /const buffActive = \(pattern\) => \{\n  if \(!pattern\) return false;/);
  assert.match(bodyOf('const buffRowState = (slot) => {', 'const pressBuffSlotIfDue ='), /timedSlotPattern\(buff9Kind\)/);
});



// ปลดล็อกในอนาคต: ธง skillModeLocked ตัวเดียวคุมทั้งหมด
// ถ้าเป็น false: ไม่มีคลาส is-locked (ลายน้ำหาย), ทุกปุ่มไม่ disabled, ตัวฟังและทางกดจริงทำงาน
// ถ้าเป็น true (ปัจจุบัน): ล็อกครบเหมือนเดิม
// เทสต์นี้อ่านโค้ดจริงจาก farm.js ผ่าน bodyOf ทุกครั้งที่รัน ไม่คัดโค้ดฝังไว้ในเทสต์
test('skill mode unlock: flipping the one flag restores every control, hides watermark and re-enables handlers', () => {
  assert.match(source, /const skillModeLocked = true;/);

  // ลายน้ำ: CSS ผูกกับคลาส is-locked อย่างเดียว ไม่มีคลาส = ไม่มีลายน้ำ
  const markCss = bodyOf('.settings [data-skill-mode-group].is-locked', '.settings .skill-row');
  assert.match(markCss, /\.skill-mode-watermark \{/);
  assert.match(markCss, /\.skill-mode-watermark span \{/);
  assert.doesNotMatch(markCss, /(?<!is-locked )\.skill-mode-watermark \{/);

  // จุดตั้งค่าจากธง: คลาส is-locked + disabled ทุกตัวควบคุม
  const init = bodyOf("const skillModeGroup = root.querySelector('[data-skill-mode-group]');", 'const skillGameButton =');
  const runInit = (locked) => {
    const names = ['skillModeToggle', 'buff9Toggle', 'buff9KindSelect', 'buff9MinutesInput', 'buff0Toggle', 'buff0KindSelect', 'buff0MinutesInput'];
    const els = Object.fromEntries(names.map(n => [n, {}]));
    const group = { seen: null, classList: { toggle: (c, on) => { group.seen = [c, on]; } } };
    new Function('root', 'skillModeLocked', ...names, init)({ querySelector: () => group }, locked, ...names.map(n => els[n]));
    return { group, els };
  };
  for (const locked of [true, false]) {
    const { group, els } = runInit(locked);
    assert.deepEqual(group.seen, ['is-locked', locked]);
    assert.equal(Object.values(els).every(el => el.disabled === locked), true);
  }

  // ตัวฟังสามตัว (ปุ่มเปิดโหมด, คลิกแถวสกิล, เปลี่ยนค่าแถวสกิล): รันโค้ดจริงด้วยธงทั้งสองค่า
  const handlers = bodyOf("skillModeToggle.addEventListener('change'", 'const buffRowState');
  const runHandlers = (locked) => {
    const toggle = { checked: false, listeners: {}, addEventListener: (t, fn) => { toggle.listeners[t] = fn; } };
    const box = { listeners: {}, querySelector: () => null, addEventListener: (t, fn) => { box.listeners[t] = fn; } };
    const applied = { n: 0 }, restored = { n: 0 };
    const prelude = [
      'let skillModeEnabled = false; const skillSeconds = { q: 1 }; const skillEnabled = new Set(); const skillPressOrder = ["q", "e"];',
      'const saveSettings = () => {}; const say = () => {}; const renderSkillRows = () => {};',
      'const applySkillModeAuto = () => { applied.n++; return true; }; const restoreSkillModeAuto = () => { restored.n++; };',
      'const skillSecondsText = () => ""; const clampedHalfSecondPref = (v) => Number(v) || 0;',
      'const skillGameHasSkill = (b, id) => skillPressOrder.includes(id); const skillGameButton = (id) => ({ id });',
    ].join('\n');
    const epilogue = 'return { get enabled() { return skillModeEnabled; }, fireToggle: (c) => { skillModeToggle.checked = c; skillModeToggle.listeners.change(); }, fireClick: (target) => skillRowsBox.listeners.click({ target }), fireChange: (target) => skillRowsBox.listeners.change({ target }), skillSeconds, skillEnabled };';
    const out = new Function('skillModeToggle', 'skillRowsBox', 'skillModeLocked', 'applied', 'restored', prelude + '\n' + handlers + '\n' + epilogue)(toggle, box, locked, applied, restored);
    out.applied = applied; out.restored = restored; out.toggle = toggle;
    return out;
  };
  const off = runHandlers(false);
  off.fireToggle(true); assert.equal(off.enabled, true); assert.equal(off.applied.n, 1);
  off.fireToggle(false); assert.equal(off.enabled, false); assert.equal(off.restored.n, 1);
  off.fireClick({ closest: (s) => s.includes('minus') ? { dataset: { skillMinus: 'q', skillPlus: '' } } : { dataset: {} } });
  assert.equal(off.skillSeconds.q, 0.5);
  off.fireChange({ dataset: { skillEnabled: 'e' }, checked: true });
  assert.equal(off.skillEnabled.has('e'), true);

  const on = runHandlers(true);
  on.fireToggle(true); assert.equal(on.enabled, false); assert.equal(on.applied.n, 0); assert.equal(on.toggle.checked, false);
  on.fireClick({ closest: () => ({ dataset: { skillMinus: 'q' } }) });
  assert.equal(on.skillSeconds.q, 1);
  on.fireChange({ dataset: { skillEnabled: 'e' }, checked: true });
  assert.equal(on.skillEnabled.has('e'), false);

  // แถวสกิลที่วาดจากเกม + ตัวผูก 9/0 + ทางกดจริง: อ่านธงตัวเดียวกัน ตอนปลดล็อกไม่บล็อก
  assert.match(source, /box\.disabled = skillModeLocked;/);
  assert.match(source, /up\.disabled = skillModeLocked \|\| shown === 1;/);
  assert.match(source, /down\.disabled = skillModeLocked \|\| shown === visibleButtons\.length;/);
  const bind = bodyOf('const bindBuffRow =', 'bossEscapeToggle.addEventListener');
  assert.equal((bind.match(/if \(skillModeLocked\) return;/g) || []).length, 3);
  assert.match(source, /const pressBuffSlotIfDue = \(signal, slot\) => \{\n    if \(skillModeLocked\) return false;/);
  assert.match(source, /const pressSkillIfDue = \(signal, id\) => \{\n    if \(skillModeLocked \|\| !skillModeEnabled/);
  assert.match(source, /const applySkillModeAuto = \(\) => \{\n    if \(skillModeLocked \|\| !skillModeEnabled\) return false;/);
});
