'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
// อ่านไฟล์ฟาร์มตามลำดับ bridge (รวมทุกไฟล์ที่เกี่ยวงานฟาร์ม) ให้ข้อความตรงกับที่รันจริงในเกม
const readFarmSource = () => ['thai-patterns.js', 'farm-data.js', 'farm-maps.js', 'farm-shop.js', 'farm-potions.js', 'farm-loop.js', 'farm-quest.js', 'farm-mining-mode.js', 'farm-history.js', 'farm-travel.js', 'farm-run.js', 'farm.js']
  .map(name => fs.readFileSync(path.join(__dirname, '..', 'helper', name), 'utf8')).join('\n');

const source = readFarmSource();

test('panel shields keyboard events so typing in MR.Camp does not reach the game', () => {
  // panel-level capture shield over all three key phases
  assert.match(source, /panel\.addEventListener\(type, event => \{/);
  assert.match(source, /panel\.contains\(event\.target\)/);
  // one shared key-type list drives panel shield, map controls and dialogs
  assert.match(source, /const KEY_TYPES = \['keydown', 'keyup', 'keypress'\];/);
  assert.match(source, /for \(const type of KEY_TYPES\)/);
  assert.match(source, /function shieldKeyboard\(els\)/);
  assert.match(source, /el\.addEventListener\(type, event => event\.stopPropagation\(\)\)/);
  // capture phase flag present on the shield listener
  assert.match(source, /panel\.contains\(event\.target\)\) event\.stopPropagation\(\);\s*\}, true\);/);
});

test('map search controls are shielded for all key phases', () => {
  assert.match(source, /shieldKeyboard\(\[mapSearch, mapResults, mapSort\]\);/);
});

test('dialogs are shielded for all key phases', () => {
  // exactly one call: a duplicate only re-adds the same listeners
  assert.equal((source.match(/shieldKeyboard\(restockDialog\);/g) || []).length, 1);
});
