'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '..', 'helper', 'farm.js'), 'utf8')
  .replace(/\r\n/g, '\n');

test('dashboard: status bar on top, scrolling content, fixed bottom tabs', () => {
  // tokens are defined once in the dashboard block; values live in DESIGN.md
  assert.match(source, /\.settings \{ --dash-bg:/);
  assert.match(source, /\.settings header \{ order:-1; flex:none; display:grid; grid-template-columns:1fr auto;/);
  assert.match(source, /\.settings header \[data-status-text\] \{ grid-area:status;/);
  // the status row wraps instead of cutting long text
  assert.match(source, /white-space:normal; overflow-wrap:anywhere/);
  assert.doesNotMatch(source, /\[data-status-text\] \{[^}]*text-overflow:ellipsis/);
  assert.match(source, /\.settings \.tabs \{ position:static; order:30;/);
  assert.match(source, /\.settings \.tab-panel \{ flex:1 1 auto;[^}]*overflow-y:auto;/);
  assert.doesNotMatch(source, /header::after/);
});

test('dashboard: status is a readable box, header buttons read as buttons', () => {
  // status: ink on panel-2 with a border, not muted text on the header
  assert.match(source, /\[data-status-text\] \{[^}]*border:1px solid var\(--dash-line\);[^}]*background:var\(--dash-panel-2\);[^}]*color:var\(--dash-ink\);[^}]*font-size:13px; font-weight:600/);
  assert.doesNotMatch(source, /\[data-status-text\] \{[^}]*color:var\(--dash-muted\);[^}]*font-size:12px/);
  // header buttons: lighter face and a stronger edge than the header bar
  assert.match(source, /\.min-btn \{[^}]*min-width:30px; min-height:30px/);
  assert.match(source, /\.min-btn \{[^}]*background:#1b2230; border:1px solid #39445c/);
  assert.match(source, /\.min-btn\.hdr-start \{[^}]*background:#163326; border-color:#357a58/);
});

test('dashboard: bottom tabs keep the four labels, no emoji tabs', () => {
  assert.match(source, /\.tabs button\.is-active \{ background:transparent; color:var\(--dash-gold\); box-shadow:inset 0 -2px 0 var\(--dash-gold\)/);
  for (const label of ['หลัก', 'ตั้งค่า', 'ทดสอบ', 'ประวัติ']) {
    assert.match(source, new RegExp(`data-helper-tab="[^"]+"[^>]*>${label}<\\/button>`));
  }
  assert.doesNotMatch(source, />🏠 หลัก</);
});

test('dashboard: start button stays on the main panel above boss escape', () => {
  const mainAt = source.indexOf('data-helper-panel="main"');
  const heroAt = source.indexOf('class="hero-start"');
  const bossAt = source.indexOf('boss-escape-group', heroAt);
  assert.ok(mainAt >= 0 && heroAt > mainAt && bossAt > heroAt);
  assert.match(source, /<button type="button" data-start>▶ เริ่มฟาร์ม<\/button>/);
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
