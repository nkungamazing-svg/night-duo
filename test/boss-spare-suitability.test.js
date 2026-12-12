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

test('spare-map options reuse the main catalog level, EXP, and fit text', () => {
  // one shared label builder feeds every spare-map fill site
  assert.match(source, /function bossEscapeOptionLabel\(entry\) \{/);
  assert.match(source, /hasStats && Number\.isFinite\(entry\.exp\) \? 'EXP ' \+ entry\.exp \+ '%'/);
  assert.match(source, /Object\.hasOwn\(mapFitStates, entry\.fit\) \? mapFitStates\[entry\.fit\]\.text/);
  assert.match(source, /return mapLabel\(entry\.name\) \+ \(parts\.length \? ' · ' \+ parts\.join\(' · '\) : ''\);/);
  assert.equal((source.match(/fillBossEscapeMaps\(/g) || []).length, 6,
    'definition plus initial fill, catalog reload, change handler, and main-map changes share one filler');
  assert.doesNotMatch(source, /bossEscapeCandidate\(entry\)\)\s*\n\s*\.map\(entry => `<option value="\$\{entry\.name\}">\$\{entry\.name\}<\/option>`\)/);
});

test('spare maps sort suitable first, then EXP descending, then name', () => {
  assert.match(source, /\.filter\(entry => bossEscapeCandidate\(entry\) && entry\.name !== mainMap\);/);
  assert.match(source, /const fitRank = entry => entry\.fit === 'fit' \? 0 : 1;/);
  assert.match(source, /candidates\.sort\(\(a, b\) => fitRank\(a\) - fitRank\(b\) \|\|/);
  assert.match(source, /\(Number\.isFinite\(b\.exp\) \? b\.exp : -1\) - \(Number\.isFinite\(a\.exp\) \? a\.exp : -1\)/);
  assert.match(source, /String\(a\.name\)\.localeCompare\(String\(b\.name\)\)/);
  assert.match(source, /candidates\.map\(entry => `<option value="\$\{entry\.name\}">\$\{bossEscapeOptionLabel\(entry\)\}<\/option>`\)\.join\(''\);/);
});

test('main farm map is excluded from spare-map candidates', () => {
  assert.match(source, /const mainMap = mapSelect\.value;/);
  assert.match(source, /\.filter\(entry => bossEscapeCandidate\(entry\) && entry\.name !== mainMap\)/);
  assert.match(source, /bossEscapeMapSelect\.value = choice && candidates\.some\(entry => entry\.name === choice\) \? choice : '';/);
  // rebuild spare list whenever the main picker changes value
  assert.equal((source.match(/fillBossEscapeMaps\(bossEscapeMapSelect\.value\)/g) || []).length, 4);
  // a boss-escape map pushed from main is ignored when it equals this slot's main map
  assert.match(source, /if \(!bossEscapeMapSelect\.value && bossEscapeToggle\.checked\) \{/);
  // ช่องเลือกเป็นหลัก: ค่ากลางจาก main เป็นแค่ค่าตกช่องว่าง และไม่มีการส่งค่าตอนเปิดจอไปทับค่ากลาง
  assert.match(source, /const readBossEscapeMap = \(\) => bossEscapeMapSelect\.value \|\| bossEscapeMap;/);
  assert.doesNotMatch(source, /if \(bossEscapeMapSelect\.value\) writeBossEscapeMap\(bossEscapeMapSelect\.value\);/);
});

test('picked spare map shows a suitability hint under the select', () => {
  assert.match(source, /<small class="boss-escape-suitability" id="nightcamp-boss-suitability" data-boss-suitability hidden><\/small>/);
  assert.match(source, /aria-describedby="nightcamp-boss-suitability"/);
  assert.match(source, /bossEscapeSuitability\.textContent = picked \? bossEscapeOptionLabel\(picked\) : '';/);
  assert.match(source, /bossEscapeSuitability\.hidden = !picked;/);
});

test('dashboard: status lives only in the bottom bar, old shell layers are gone', () => {
  assert.equal((source.match(/<p role="status" data-status-text data-status-state=/g) || []).length, 1);
  assert.match(source, /\.settings > \[data-status-text\] \{/);
  assert.doesNotMatch(source, /header::after \{ content:'พร้อมฟาร์ม'/);
  assert.doesNotMatch(source, /shell ใหม่ทั้งแผง/);
  assert.doesNotMatch(source, /เพรียวแน่นแบบเดสก์ท็อป/);
  assert.match(source, /label\.cb-row, \.settings \.cb-filler \{ display:flex[^}]*min-height:32px/);
  assert.match(source, /\.boss-escape-suitability \{ color:var\(--dash-green\);/);
});
