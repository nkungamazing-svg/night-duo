'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const panel = fs.readFileSync(path.join(__dirname, '..', 'telemetry', 'panel.js'), 'utf8');
const css = fs.readFileSync(path.join(__dirname, '..', 'telemetry', 'panel.css'), 'utf8');
const main = fs.readFileSync(path.join(__dirname, '..', 'main.js'), 'utf8');
const header = fs.readFileSync(path.join(__dirname, '..', 'slot-header.html'), 'utf8');
const headerPreload = fs.readFileSync(path.join(__dirname, '..', 'slot-header-preload.js'), 'utf8');

test('alert channels: ตัวตั้งค่าใหม่ sound/gameText เก็บในคีย์เดิม ค่าเริ่มต้นเปิด', () => {
  assert.match(panel, /sound: raw\.sound !== false/);
  assert.match(panel, /gameText: raw\.gameText !== false/);
  assert.match(panel, /return \{ flash: true, discord: true, sound: true, soundStyle: 'message', gameText: true,/);
  // เก็บใน alert settings เดิม ไม่เปลี่ยนคีย์ localStorage
  assert.match(panel, /'nc-telemetry-alert-settings'/);
  assert.match(panel, /sound: state\.alertSettings\.sound !== false/);
  assert.match(panel, /gameText: state\.alertSettings\.gameText !== false/);
});

test('alert channels: สวิตช์คู่ flash/discord ในหน้าตั้งค่ามีแถวเสียงและข้อความบนจอ', () => {
  assert.match(panel, /masterRow\('sound',/);
  assert.match(panel, /เสียงเตือน/);
  assert.match(panel, /masterRow\('gameText',/);
  assert.match(panel, /ข้อความบนหัวจอเกม/);
  assert.match(panel, /alertsChannelsBody/);
  assert.match(panel, /ต้องหยุดหรือกลับมาดูเดี๋ยวนี้/);
  assert.match(panel, /alertsCountLabel/);
  assert.match(panel, /data-alert-test=/);
  assert.match(panel, /cmd: 'alertTest'/);
  // สวิตช์ใหม่ผูก change เดียวกับ flash/discord
  assert.match(panel, /key === 'sound' \|\| key === 'gameText'/);
  assert.match(css, /\.alert-test-btn \{/);
});

test('alert channels main: เสียงสั้นสร้างในเครื่อง ไม่ใช้ไฟล์เพลง และเปิดเมื่อ msg.sound', () => {
  assert.match(main, /function playAlertSound\(style\)/);
  assert.match(main, /AudioContext/);
  assert.match(main, /f: 880.*659\.25/);
  assert.match(main, /if \(msg\.sound\) playAlertSound\(msg\.soundStyle\);/);
  // หน้าต่างเสียงเป็นของแอปเอง ไม่มี preload/ไฟล์โหลดจากเกม
  const win = main.slice(main.indexOf('function ensureAlertSoundWindow'), main.indexOf('function playAlertSound'));
  assert.match(win, /show: false/);
  assert.match(win, /autoplayPolicy: 'no-user-gesture-required'/);
  // เปิดล่วงหน้าตอนแอปเริ่ม เพื่อเสียงแรกไม่ต้องรอโหลดหน้าต่าง
  assert.match(main, /try \{ ensureAlertSoundWindow\(\); \}/);
  assert.doesNotMatch(main, /\.wav|\.mp3|new Audio\(/);
});

test('alert channels main: ข้อความบนจอเกมไปแถบหัวจอของจอนั้น ไม่ฉีดลงหน้าเกม', () => {
  assert.match(main, /if \(msg\.gameText\) showAlertOnSlotHeader\(msg\.tabId, alertTitle, alertBody\);/);
  assert.match(main, /'slot-header:alert'/);
  assert.match(main, /slots\[index\]/);
  // ห้ามฉีด DOM/CSS ลงเกม: โค้ดข้อความหัวจอต้องส่งผ่าน headerView เท่านั้น
  const fn = main.slice(main.indexOf('function showAlertOnSlotHeader'), main.indexOf('function notifyUser'));
  assert.match(fn, /slot\.headerView\.webContents\.send\('slot-header:alert'/);
  assert.doesNotMatch(fn, /executeJavaScript/);
  assert.doesNotMatch(fn, /slot\.wc/);
  // ปุ่มทดสอบอีกทางก็เล่นเสียง+ขึ้นข้อความ
  assert.match(main, /msg\.cmd === 'alertTest'/);
  assert.match(main, /ทดสอบการเตือน/);
});

test('slot header: รับข้อความเตือน โชว์แทนสถานะ 10 วิ แล้วคืนสถานะเดิม', () => {
  assert.match(headerPreload, /onAlert:/);
  assert.match(headerPreload, /'slot-header:alert'/);
  assert.match(header, /api\.onAlert/);
  assert.match(header, /\.status\.alert/);
  assert.match(header, /\.bar\.alerting/);
  assert.match(header, /setTimeout\(\(\) => \{ alertText = ''; paintStatus\(\); \}, 10000\)/);
  assert.match(header, /lastState = state;/);
  assert.match(header, /paintStatus\(\);/);
});

test('alert review: ไม่ใช้ renderAlertsInfo ที่ตาย, ปิดการตายเก็บแยกตามจอ, ยาไม่ crash เมื่อค่าไม่เป็นตัวเลข', () => {
  assert.doesNotMatch(panel, /function renderAlertsInfo/);
  assert.doesNotMatch(panel, /renderAlertsInfo\(\)/);
  assert.doesNotMatch(panel, /alertsInfoList/);
  assert.doesNotMatch(panel, /state\.deathAlert/);
  assert.match(panel, /deathSeen\.get\(state\.selectedTabId\)/);
  assert.match(panel, /rec\.dismissedAt = rec\.at/);
  assert.match(panel, /Number\.isFinite\(Number\(ec\.hpPotEtaMin\)\)/);
  assert.match(panel, /Number\.isFinite\(Number\(ec\.spPotEtaMin\)\)/);
  // เกิน ±ตามเกณฑ์ที่ตั้ง ไม่ใช่ตัวเลขตายตัว 3
  assert.doesNotMatch(panel, /เกิน ±3 EXP ลด/);
  assert.match(panel, /filter\(\(a\) => notifyKeys\.has\(a\.key\)\)\.map/);
});

test('alert review main: หัวจอผิดจอไม่ตกไปจอล่าสุด, ทดสอบเคารพสวิตช์ปิด', () => {
  const fn2 = main.slice(main.indexOf('function showAlertOnSlotHeader'), main.indexOf('function notifyUser'));
  assert.doesNotMatch(fn2, /lastSlotFocus/);
  assert.match(main, /if \(!Number\.isInteger\(index\) \|\| index < 0 \|\| index >= slots\.length\) \{[\s\S]{0,200}?return;/);
  assert.match(main, /if \(msg\.sound !== false\) playAlertSound\(msg\.soundStyle\);/);
  assert.match(main, /if \(msg\.gameText !== false\) showAlertOnSlotHeader/);
});

test('alert review header/css: สถานะคืนค่าเดิมเสมอเมื่อไม่มีเตือน, ไม่มี CSS info ที่ตาย', () => {
  assert.match(header, /bar\.classList\.toggle\('alerting', !!alertText\)/);
  assert.doesNotMatch(header, /statusEl\.className = 'status alert';[\s\S]{0,200}bar\.classList\.add\('alerting'\)/);
  assert.doesNotMatch(css, /\.alerts-info-/);
  assert.doesNotMatch(css, /\.alerts-head \{/);
});

test('alert sounds: เลือกแบบเสียงได้ 5 แบบ ค่าเริ่มต้นเดิม เก็บในคีย์เดิม', () => {
  assert.match(panel, /soundStyle: ALERT_SOUND_IDS\.has\(raw\.soundStyle\) \? raw\.soundStyle : 'message'/);
  assert.match(panel, /soundStyle: 'message'/);
  assert.match(panel, /id: 'message'.*แบบข้อความสั้น/);
  assert.match(panel, /id: 'bell'/);
  assert.match(panel, /id: 'double'/);
  assert.match(panel, /id: 'low'/);
  assert.match(panel, /id: 'ripe'/);
  assert.match(panel, /data-alert-sound-style/);
  assert.match(panel, /data-alert-sound-preview/);
  // ขณะเปิดรายการเลือกเสียงอยู่ ห้ามวาดหน้าตั้งค่าใหม่ทับ (summary ทุก 500ms) เดี๋ยวรายการยุบก่อนเลือกเสร็จ
  assert.match(panel, /function alertsSettingsEditing\(\)/);
  assert.match(panel, /el\.dataset\.alertSoundStyle !== undefined/);
  assert.match(panel, /el\.dataset\.alertTh !== undefined/);
  assert.match(panel, /if \(alertsSettingsEditing\(\)\) return;/);
  assert.match(panel, /soundStyle: state\.alertSettings\.soundStyle \|\| 'message'/);
  // คีย์ localStorage เดิม ไม่เปลี่ยน
  assert.match(panel, /'nc-telemetry-alert-settings'/);
});

test('alert sounds main: ทุกแบบสร้างด้วย WebAudio ค่าแปลกกลับแบบข้อความ', () => {
  for (const id of ['message', 'bell', 'double', 'low', 'ripe']) {
    assert.match(main, new RegExp(`${id}:`));
  }
  assert.match(main, /880, 659\.25|f: 880.*659\.25/);
  assert.match(main, /ALERT_SOUND_PATTERNS\[style\] \? style : 'message'/);
  assert.match(main, /playAlertSound\(msg\.soundStyle\)/);
  assert.match(main, /alertSoundScript\(soundStyle\)/);
  assert.doesNotMatch(main, /\.wav|\.mp3|new Audio\(/);
});
