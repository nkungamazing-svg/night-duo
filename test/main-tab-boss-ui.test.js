'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { readFarmSource } = require('./farm-source.js');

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
  assert.match(main, /class="cb-grid">\s*<label class="cb-row" title="วาร์ปด้วยเหรียญตามราคาในเกม/);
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

test('more-toggle groups: hidden by default, boss group auto-opens when boss escape is on', () => {
  const toggles = source.match(/data-more-toggle aria-expanded="false"/g) || [];
  assert.equal(toggles.length, 3, 'three more-toggle buttons (boss group + potion extras + skill-mode lock)');
  // group body hidden until .is-open on the opt-group
  assert.match(source, /\.settings \.more-body \{ display:none; \}/);
  assert.match(source, /\.settings \.opt-group\.is-open \.more-body \{ display:grid;/);
  // generic wiring: click toggles is-open, aria-expanded and the caret, then repositions
  assert.match(source, /root\.querySelectorAll\('\[data-more-toggle\]'\);?[\s\S]{0,400}?classList\.toggle\('is-open'\)/);
  assert.match(source, /toggle\.setAttribute\('aria-expanded', String\(open\)\);/);
  assert.match(source, /const group = toggle\.closest\('\.opt-group'\);/);
  assert.match(source, /positionPanel\(\);/);
  // ทิปอยู่ข้างนอกกลุ่มที่ซ่อน เห็นตลอดเหนือปุ่มเริ่ม: ป้ายกลุ่มเหลือแค่หนีบอส
  assert.match(source, /เพิ่มเติม · หนีบอส<\/span>/);
  assert.doesNotMatch(source, /เพิ่มเติม · หนีบอสและทิป/);
  const tipAt = source.indexOf('data-main-tip');
  const moreBodyCloseAt = source.indexOf('</div>', source.indexOf('data-opt-group-more'));
  const startAt = source.indexOf('data-start>');
  assert.ok(tipAt > moreBodyCloseAt, 'tip must sit after the collapsed boss group');
  assert.ok(startAt > tipAt, 'tip must sit above the start button');
  // ทิปไม่อยู่ใน more-body: ช่วงจากเปิดกลุ่มถึงทิปต้องปิด more-body และ opt-group ก่อน
  const between = source.slice(source.indexOf('data-opt-group-more'), tipAt);
  assert.ok(between.includes('</div>\n      </div>'), 'tip must be outside the more-body/opt-group wrappers');
  // the start button never sits inside a hidden more-body
  // the start button sits outside any more-body (main-start bar comes after the tip)
  assert.ok(source.indexOf('data-start>') > source.indexOf('data-main-tip'), 'start button must not be inside a more-body');
  // boss group is found by its original data attr (no extra id), inside shadow root via root
  assert.doesNotMatch(source, /nightcamp-boss-group/);
  assert.match(source, /root\.querySelector\('\[data-opt-group-more\]'\)/);
  assert.equal((source.match(/data-opt-group-more/g) || []).length, 2, 'one markup group + one lookup in openBossGroup');
  // auto-open on init when the saved preference enables boss escape
  assert.match(source, /const openBossGroup = \(\) => \{[\s\S]{0,300}?classList\.add\('is-open'\);[\s\S]{0,300}?setAttribute\('aria-expanded', 'true'\);/);
  assert.match(source, /if \(bossEscapeEnabled\) openBossGroup\(\);/);
  // auto-open when the user ticks boss escape on
  assert.match(source, /bossEscapeToggle\.addEventListener\('change'[\s\S]{0,600}?if \(bossEscapeToggle\.checked\) openBossGroup\(\);/);
  // วงกลมปุ่มกางต้องจัดเครื่องหมาย +/− ตรงกลางทั้งแนวตั้งและแนวนอน
  assert.match(source, /\.more-toggle \.more-caret \{[^}]*display:inline-flex; align-items:center; justify-content:center;/);
  // opt-group boxes exist for main/settings areas and do not change data-* wiring
  assert.equal((source.match(/class="opt-group"/g) || []).length >= 4, true);
});
