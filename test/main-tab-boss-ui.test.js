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

function panelSlice(name) {
  const at = source.indexOf(`data-helper-panel="${name}"`);
  assert.ok(at >= 0, 'missing panel ' + name);
  const next = source.indexOf('data-helper-panel="', at + 1);
  return next > at ? source.slice(at, next) : source.slice(at);
}

test('boss escape toggle and spare map live on the main tab, not settings', () => {
  const main = panelSlice('main');
  const settings = panelSlice('settings');
  assert.match(main, /data-boss-escape/);
  assert.match(main, /data-boss-escape-map/);
  assert.match(main, /หนีบอสไปแมพสำรอง/);
  assert.match(main, /แมพสำรองหนีบอส/);
  // ปุ่มเริ่มปักล่างสุดเหนือแถบเมนู กลุ่มหนีบอสอยู่ในการ์ดเลื่อนหน้าหลักเหนือทิป
  assert.ok(main.indexOf('boss-escape-group') < main.indexOf('data-main-tip'),
    'boss group must sit above the tip on main');
  assert.doesNotMatch(settings, /data-boss-escape/);
  // controls are still wired exactly once (one checkbox + one select in markup)
  assert.equal((source.match(/<select data-boss-escape-map/g) || []).length, 1);
  assert.equal((source.match(/<input type="checkbox" data-boss-escape>/g) || []).length, 1);
  // แถวแมพสำรองโผล่เฉพาะตอนติ๊กหนีบอสไว้
  assert.match(source, /data-boss-escape-map-row hidden/);
  assert.match(source, /const syncBossEscapeMapRow = \(\) => \{/);
  assert.match(source, /bossEscapeMapRow\.hidden = !bossEscapeToggle\.checked/);
  assert.match(source, /bossEscapeToggle\.addEventListener\('change'[\s\S]{0,120}?syncBossEscapeMapRow\(\);/);
  // เริ่มใหม่เมื่อหยุดอยู่หน้าหลักคนละครึ่งกับวาร์ปไปแมพฟาร์ม ไม่ค้างในหน้าตั้งค่า
  assert.match(main, /<input type="checkbox" data-auto-restart> เริ่มใหม่เมื่อหยุด/);
  assert.doesNotMatch(settings, /data-auto-restart/);
  assert.match(main, /class="cb-grid">\s*<label class="cb-row" title="ใช้เหรียญตามราคาที่เกมแสดง/);
});

test('mode select shares the โหมดการทำงาน heading row on main', () => {
  const main = panelSlice('main');
  assert.match(main, /<div class="mode-head">\s*<span class="section-title">โหมดการทำงาน<\/span>\s*<select aria-label="โหมดการทำงาน" data-mode>/);
  assert.equal((source.match(/<select aria-label="โหมดการทำงาน" data-mode>/g) || []).length, 1, 'mode select must exist exactly once');
  assert.match(source, /\.settings \.mode-head \{ display:flex;/);
  // heading row only clears the title margin; the dash title already has no border
  assert.match(source, /\.settings \.mode-head \.section-title \{ flex:1 1 auto; margin:0; \}/);
  assert.doesNotMatch(source, /\.mode-head \.section-title \{[^}]*border-bottom/);
  // the select moved out, so no rule may target a select inside mode-row any more
  assert.doesNotMatch(source, /\.mode-row select/);
  // map picker and pin stay on the row below the heading
  assert.ok(main.indexOf('data-mode') < main.indexOf('data-map-picker'), 'mode select must come before the map picker row');
});

test('ไปร้าน moved to settings, half a row with ตั้งค่าเติมยา', () => {
  const main = panelSlice('main');
  const settings = panelSlice('settings');
  assert.doesNotMatch(main, /data-go-shop/);
  assert.match(settings, /<div class="shop-restock-row">\s*<button type="button" data-go-shop[^>]*>ไปร้าน<\/button>\s*<button type="button" data-restock-edit/);
  assert.equal((source.match(/data-go-shop title=/g) || []).length, 1, 'exactly one ไปร้าน button');
  // auto columns: one visible button fills the row, two visible buttons split it half and half
  assert.match(source, /\.settings \.shop-restock-row \{ display:grid; grid-auto-flow:column; grid-auto-columns:1fr;/);
  assert.doesNotMatch(source, /\.shop-restock-row \{[^}]*grid-template-columns:1fr 1fr/);
  assert.doesNotMatch(source, /\.main-actions/);
  // the restock-edit button still toggles with the เติมยา checkbox
  assert.match(source, /restockEdit\.hidden = !restockEnabled/);
  // no CSS targets the old class and the row buttons reuse the dashboard button face
  assert.doesNotMatch(source, /\.restock-edit \{/);
  assert.doesNotMatch(source, /class="restock-edit"/);
  assert.match(source, /\.settings \.shop-restock-row button \{ min-height:32px; \}/);
});

test('dashboard keeps a slim desktop size and focus visible', () => {
  assert.match(source, /\.main-start \{ order:20;/);
  // dashboard layer: tabs 34px, start 42px, rows/buttons 32px, one status in the top bar
  assert.match(source, /\/\* --- แดชบอร์ดควบคุมงาน MR\.Camp/);
  assert.match(source, /\.tabs button \{ width:auto; min-height:34px/);
  assert.match(source, /button\[data-start\] \{ min-height:42px/);
  assert.match(source, /label\.cb-row, \.settings \.cb-filler \{ display:flex[^}]*min-height:32px/);
  assert.match(source, /\.settings button \{ min-height:32px/);
  assert.match(source, /:focus-visible \{[^}]*outline:2px solid var\(--dash-focus\)/);
  // checked rows highlight so the active state reads at a glance
  assert.match(source, /:has\(> input\[type="checkbox"\]:checked\)/);
});
