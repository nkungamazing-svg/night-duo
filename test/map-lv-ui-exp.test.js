'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8').replace(/\r\n/g, '\n');

test('maplv page guides the user to try skills first and shows readable cards', () => {
  const panel = read('telemetry/panel.js');
  const css = read('telemetry/panel.css');
  const html = read('telemetry/panel.html');
  // step guide: try skills first so the analyzer knows the main element
  assert.match(panel, /ลองใช้สกิลก่อน/);
  assert.match(panel, /รู้ธาตุหลักแล้ว/);
  assert.match(panel, /ไปตีด้วยสกิลหลักสักครู่/);
  assert.match(panel, /maplv-exp/);
  assert.match(panel, /EXP แมพ/);
  assert.match(panel, /maplv-bar/);
  assert.match(panel, /maplv-vs strong/);
  assert.match(panel, /maplv-vs weak/);
  assert.match(panel, /ชนะธาตุ/);
  assert.match(panel, /แพ้ธาตุ/);
  // details stay behind a card click so the list is scannable first
  assert.match(panel, /data-maplv-pick="\$\{esc\(r\.id\)\}"/);
  assert.match(panel, /state\.mapLvOpen/);
  assert.match(panel, /data-maplv-profile-toggle/);
  assert.match(panel, /state\.mapLvProfileOpen/);
  assert.match(css, /\.maplv-detail \{/);
  assert.match(html, /ปุ่ม “ไปแมพ” ทำงานตามสถานะ MR\.Camp/);
  // readable colors and visuals
  assert.match(css, /\.maplv-card \{/);
  assert.match(css, /\.maplv-mon\.vs-strong/);
  assert.match(css, /\.maplv-mon\.vs-weak/);
  assert.match(css, /\.maplv-exp \{/);
  assert.match(css, /\.maplv-mon \.mon-face \{ width: 20px/);
  // monster and element images are used bigger than the old 14px chips
  assert.match(panel, /class="mon-face"/);
  assert.match(panel, /elementIcon\(m\.element, 14\)/);
  assert.match(panel, /assets\/m\//);
  assert.match(panel, /assets\/elements\//);
});

test('undead element has an icon file and is in the icon set', () => {
  const panel = read('telemetry/panel.js');
  assert.match(panel, /const ELEMENT_ICON_IDS = new Set\(\[[^\]]*'undead'[^\]]*\]\);/);
  assert.ok(fs.existsSync(path.join(root, 'telemetry/assets/elements/undead.webp')), 'undead.webp must exist');
});

test('MR.Camp selected map shows EXP and suitability without opening the list', () => {
  const farm = read('helper/farm.js');
  assert.match(farm, /function selectedMapStatsText\(entry\)/);
  assert.match(farm, /map-picker-exp/);
  assert.match(farm, /map-picker-fit/);
  assert.match(farm, /EXP ' \+ selectedEntry\.exp \+ '%'/);
  // only show when catalog level matches the character level (no guessed numbers)
  assert.match(farm, /catalogLevel !== farmCharacterLevel\(\)/);
  assert.match(farm, /Number\.isFinite\(entry\.exp\)/);
});

test('MR.Camp opening the map list recalculates missing EXP from the game formula', () => {
  const travel = read('helper/farm-travel.js');
  const farm = read('helper/farm.js');
  assert.match(travel, /level === catalogLevel/);
  assert.match(travel, /Number\.isFinite\(entry\.exp\)/);
  assert.match(travel, /refreshMapExpForLevel\(level\)/);
  // user order: exp must be ready before mode/list gating, recalculated on every level change
  assert.match(travel, /if \(!hudAuto\(\)\) return;/);
  assert.doesNotMatch(travel, /modeSelect\.value !== 'farm' \|\| !hudAuto/);
  assert.match(farm, /setInterval\(\(\) => \{ refreshMapCatalog\(\); \}, 1000\)/);
  assert.match(farm, /refreshMapCatalog\(\);\s*return \(active, code\)/);
});
