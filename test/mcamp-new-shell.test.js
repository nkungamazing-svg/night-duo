'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

// อ่านไฟล์ฟาร์มตามลำดับ bridge (รวมทุกไฟล์ที่เกี่ยวงานฟาร์ม) ให้ข้อความตรงกับที่รันจริงในเกม
const readFarmSource = () => ['thai-patterns.js', 'farm-data.js', 'farm-maps.js', 'farm-shop.js', 'farm-potions.js', 'farm-loop.js', 'farm-quest.js', 'farm-mining-mode.js', 'farm-history.js', 'farm-travel.js', 'farm-run.js', 'farm.js']
  .map(name => fs.readFileSync(path.join(__dirname, '..', 'helper', name), 'utf8')).join('\n')
  .replace(/\r\n/g, '\n');

const source = readFarmSource();

test('dashboard: tabs under the header, scrolling content, status pinned last', () => {
  // tokens are defined once in the dashboard block; values live in DESIGN.md
  assert.match(source, /\.settings \{ --dash-bg:/);
  assert.match(source, /\.settings header \{ order:-2; flex:none; display:flex;/);
  assert.doesNotMatch(source, /grid-template-areas:"head actions"/);
  assert.doesNotMatch(source, /grid-area:status/);
  // the status row wraps instead of cutting long text
  assert.match(source, /white-space:normal; overflow-wrap:anywhere/);
  assert.doesNotMatch(source, /\[data-status-text\] \{[^}]*text-overflow:ellipsis/);
  assert.match(source, /\.settings \.tabs \{ position:static; order:-1;/);
  assert.match(source, /\.settings > \[data-status-text\] \{ order:40;/);
  assert.match(source, /\.settings \.tab-panel \{ flex:1 1 auto;[^}]*overflow-y:auto;/);
  assert.doesNotMatch(source, /header::after/);
  // ลำดับใน DOM: header -> tabs -> panels -> main-start -> status (order คุมอีกชั้น)
  const headerAt = source.indexOf('<header>');
  const tabsAt = source.indexOf('data-helper-tab="main"');
  const startAt = source.indexOf('class="main-start"');
  const statusAt = source.indexOf('data-status-text data-status-state="ready"');
  assert.ok(headerAt >= 0 && tabsAt > headerAt && startAt > tabsAt && statusAt > startAt,
    'menu tabs must sit under the header and status last');
  // ป้ายสถานะยังเป็น <p role=status> ตัวเดียว ไม่อยู่ใน header แล้ว
  assert.equal((source.match(/<p role="status" data-status-text/g) || []).length, 1);
});

test('dashboard: status is a readable box, header buttons read as buttons', () => {
  // status: ink on panel-2 with a border, not muted text on the header
  assert.match(source, /\[data-status-text\] \{[^}]*border:1px solid var\(--dash-line\);[^}]*background:var\(--dash-panel-2\);[^}]*color:var\(--dash-ink\);[^}]*font-size:13px; font-weight:600/);
  assert.doesNotMatch(source, /\[data-status-text\] \{[^}]*text-overflow:ellipsis/);
  assert.match(source, /data-status-state="running"[^}]*color:var\(--dash-gold\)/);
  // จุดสีสถานะ: ค่าเริ่มต้นเขียวคือ ready/done อยู่แล้ว เหลือกติกสีทองเฉพาะ running กฎเดียว
  assert.match(source, /data-status-state="running"\]::before \{ background:var\(--dash-gold\); \}/);
  assert.doesNotMatch(source, /data-status-state="error"\]::before \{ background:var\(--dash-red\); \}/);
  assert.doesNotMatch(source, /data-status-state="skipped"\]::before/);
  assert.match(source, /data-status-state="done"[^}]*color:var\(--dash-green\)/);
  assert.match(source, /data-status-state="error"[^}]*color:var\(--dash-red\)/);
  assert.match(source, /data-status-state="warn"[^}]*color:#ffab5e/);
  assert.match(source, /data-status-state="stopped"[^}]*color:var\(--dash-muted\)/);
  assert.match(source, /data-status-state="skipped"[^}]*color:var\(--dash-faint\)/);
  assert.match(source, /status\.dataset\.statusState =/);
  // ข้อความสถานะที่ผู้ใช้เห็นต้องเรียก MR.Camp ไม่ใช่ Helper (ชื่อโปรแกรมเก่า)
  assert.match(source, /say\('หยุด MR\.Camp แล้ว · ' \+ error\.message\)/);
  assert.match(source, /say\('หยุด MR\.Camp แล้ว · AUTO ของเกมยังทำงาน'\)/);
  assert.doesNotMatch(source, /หยุด Helper แล้ว/);
  // ชื่อฟังก์ชันภายในยังเป็น Helper/RunHelper เหมือนเดิม ห้ามเปลี่ยนตามข้อความ
  assert.match(source, /function runHelper\(controller, action, farmDestination\)/);
  // ข้อความกำลังฟาร์มต่อท้ายด้วยตัวที่เกมตีอยู่จาก [data-f="afs"] (เปลี่ยนเรื่อย ๆ)
  assert.match(source, /visible\('#sq \[data-f="afs"\]'\)\?\.innerText/);
  assert.match(source, /farmTargetText/);
  assert.match(source, /withFarmTarget/);
  assert.match(source, /\/\^กำลังฟาร์มที่\\s\//);
  assert.match(source, /const base = status\.textContent\.replace/);
  assert.match(source, /if \(!\/\^กำลังฟาร์มที่\\s\/\.test\(status\.textContent/);
  assert.match(source, /setInterval\(\(\) => \{/);
  // ข้าม (skipped) และไม่สำเร็จ (error) ต้องมาก่อนสำเร็จ เพราะข้อความมีคำว่า สำเร็จ อยู่ข้างใน
  // แดงแคบ ๆ: ห้ามใช้คำกว้าง ๆ แบบ ไม่ได้/ไม่สำเร็จ/ผิดพลาด เพราะข้อความปกติที่เดินต่อเองจะแดงไปด้วย
  assert.match(source, /หยุดรอตรวจด้วยตัวเอง\|หยุดที่ค่าย\|ลองใหม่ครบ\|ทดสอบ\.\*ไม่สำเร็จ\|คัดลอกไม่สำเร็จ\|สั่งซ่อมไม่สำเร็จ\|ไปหาบอสไม่สำเร็จ\|เกมหยุด AUTO/);
  assert.doesNotMatch(source, /\/ไม่สำเร็จ\|ผิดพลาด\|ไม่ได้\|ไม่พบปุ่ม\|ลองใหม่\.\*\\\/|หยุดที่ค่าย\//);
  // ข้อความที่เดินต่อเองต้องไม่หลุดไป error: วาร์ปไม่ได้ · เดินต่อ และไม่สำเร็จที่ข้ามไปขั้นต่อไป
  assert.match(source, /วาร์ปไปจุดใกล้สุดตามป้ายทางไปไม่สำเร็จ · ลองจุดถัดไปตามป้ายทางไป/);
  const skipAt = source.indexOf("? 'skipped' :");
  const errorAt = source.indexOf("? 'error' :");
  const doneAt = source.indexOf("? 'done' :");
  assert.ok(skipAt >= 0 && errorAt > skipAt && doneAt > errorAt,
    'skipped and error must win over done');
  // header buttons: lighter face and a stronger edge than the header bar
  assert.match(source, /\.min-btn \{[^}]*min-width:30px; min-height:30px/);
  assert.match(source, /\.min-btn \{[^}]*background:#1b2230; border:1px solid #39445c/);
  assert.doesNotMatch(source, /hdr-start/);
  assert.doesNotMatch(source, /data-header-start/);
});

test('dashboard: top tabs keep the four labels, no emoji tabs', () => {
  assert.match(source, /\.tabs button\.is-active \{ background:transparent; color:var\(--dash-gold\); box-shadow:inset 0 -2px 0 var\(--dash-gold\)/);
  for (const label of ['หลัก', 'ตั้งค่า', 'ทดสอบ', 'ประวัติ']) {
    assert.match(source, new RegExp(`data-helper-tab="[^"]+"[^>]*>${label}<\\/button>`));
  }
  assert.doesNotMatch(source, />🏠 หลัก</);
});

test('dashboard: start button is pinned above the status bar, warp toggle above boss escape', () => {
  const mainAt = source.indexOf('data-helper-panel="main"');
  const bossAt = source.indexOf('<div class="boss-escape-group">');
  const tipAt = source.indexOf('data-main-tip');
  const startAt = source.indexOf('class="main-start"');
  const tabsAt = source.indexOf('data-helper-panel="settings"');
  assert.ok(mainAt >= 0 && startAt > tipAt && tipAt > bossAt, 'start bar must sit after the main content');
  assert.ok(startAt < tabsAt, 'start bar must sit before the settings panel / bottom tabs');
  assert.doesNotMatch(source, /class="hero-start"/);
  assert.equal((source.match(/data-start>/g) || []).length, 1, 'one start button only');
  assert.match(source, /<button type="button" data-start>▶ เริ่มฟาร์ม<\/button>/);
  // ปุ่มเดียวกัน: เริ่ม = ทอง (กฎหลัก), หยุด = แดง via .is-stop ต้องใส่งานรันและถอดตอนจบ
  assert.match(source, /button\[data-start\] \{[^}]*background:var\(--dash-gold\);/);
  assert.match(source, /button\[data-start\]\.is-stop \{ background:var\(--dash-red\);/);
  assert.match(source, /startButton\.textContent = 'หยุด';\s*startButton\.classList\.add\('is-stop'\);/);
  assert.match(source, /startButton\.textContent = 'เริ่ม';\s*startButton\.classList\.remove\('is-stop'\);/);
  // ติ๊กวาร์ปอยู่ก่อนหนีบอสในหน้าหลัก (มีผลตอนเริ่มงาน ต้องเห็นก่อนกดเริ่ม)
  const warpAt = source.indexOf('<input type="checkbox" data-farm-warp>');
  assert.ok(warpAt > mainAt && warpAt < bossAt, 'farm warp toggle must sit above boss escape on main');
});

test('dashboard: plain sections, test grid, no card nesting', () => {
  assert.match(source, /section\[data-farm-settings\][^}]*background:transparent/);
  assert.match(source, /\.test-actions \{ display: grid; grid-template-columns: repeat\(3, 1fr\);/);
});

test('dashboard: map fit states keep their own colors', () => {
  // distinct border colors only; exact shades live in farm.js, not here
  const colors = [...source.matchAll(/button\[data-map-fit="(fit|hard|easy)"\] \{ border-color:(#[0-9a-f]{6});/g)];
  assert.equal(colors.length, 3, 'each fit state needs its own rule');
  assert.equal(new Set(colors.map(([, , color]) => color)).size, 3, 'fit states must stay distinct');
});

test('dashboard: jitter explained once as a short tip at the bottom of main', () => {
  const mainAt = source.indexOf('data-helper-panel="main"');
  const tipAt = source.indexOf('data-main-tip');
  const settingsAt = source.indexOf('data-helper-panel="settings"');
  assert.ok(mainAt >= 0 && tipAt > mainAt && tipAt < settingsAt, 'tip must sit at the bottom of the main tab');
  assert.equal((source.match(/data-main-tip/g) || []).length, 1);
  assert.match(source, /class="main-tip"/);
  // tip styles live in the dashboard block on tokens, not as loose hex before it
  assert.match(source, /\.settings \.main-tip \{[^}]*border: 1px solid var\(--dash-line\);[^}]*background: var\(--dash-panel-2\);[^}]*color: var\(--dash-muted\);/);
  assert.match(source, /\.settings \.main-tip strong \{ color: var\(--dash-gold\);/);
  assert.doesNotMatch(source, /(?<!\.settings )\.main-tip strong \{ color: #ffd184/);
  assert.match(source, /โปรแกรมสุ่มเกณฑ์ทุกอย่างนิดหน่อยในแต่ละรอบ/);
  // the long ±5 paragraphs stay out of the restock dialog
  assert.doesNotMatch(source, /ตอนซื้อจริงสุ่มบวก/);
  assert.doesNotMatch(source, /เกณฑ์ % ทุกตัว/);
});
