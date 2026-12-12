'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
// อ่านไฟล์ฟาร์มตามลำดับ bridge (รวมทุกไฟล์ที่เกี่ยวงานฟาร์ม) ให้ข้อความตรงกับที่รันจริงในเกม
const readFarmSource = () => ['thai-patterns.js', 'farm-data.js', 'farm-maps.js', 'farm-shop.js', 'farm-potions.js', 'farm-loop.js', 'farm-quest.js', 'farm-mining-mode.js', 'farm-history.js', 'farm-travel.js', 'farm-run.js', 'farm.js']
  .map(name => fs.readFileSync(path.join(__dirname, '..', 'helper', name), 'utf8')).join('\n');

const source = readFarmSource();

test('walk arrival trusts the live game map id from travel()', () => {
  assert.match(source, /await waitForFarmArrival\(signal, destination, departure, assistBeforeAuto, spot, id\);/);
  assert.match(source, /async function waitForFarmArrival\(signal, destination, departure, assistBeforeAuto, spot, targetMapId\)/);
  assert.match(source, /const expectedMap = spot\?\.map \|\| targetMapId \|\| maps\.get\(destination\)\?\.path\?\.\at\(-1\);/);
  assert.match(source, /const arrivedByMapId = \(\) => \{/);
  assert.match(source, /if \(arrivedByMapId\(\) === true\) return;/);
  assert.match(source, /const byId = arrivedByMapId\(\);[\s\S]{0,200}if \(byId === true\) return true;/);
});

test('walk arrival falls back to zone name only when live map id is unreadable', () => {
  assert.match(source, /if \(typeof live !== 'string' \|\| !live\) return null;/);
  assert.match(source, /if \(expectedMap\) return live === expectedMap;/);
  assert.match(source, /if \(atDestination\(destination, departure\)\) return true;/);
});
