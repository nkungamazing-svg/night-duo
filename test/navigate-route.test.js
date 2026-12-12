'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
// อ่านไฟล์ฟาร์มตามลำดับ bridge (รวมทุกไฟล์ที่เกี่ยวงานฟาร์ม) ให้ข้อความตรงกับที่รันจริงในเกม
const readFarmSource = () => ['thai-patterns.js', 'farm-data.js', 'farm-maps.js', 'farm-shop.js', 'farm-potions.js', 'farm-loop.js', 'farm-quest.js', 'farm-mining-mode.js', 'farm-history.js', 'farm-travel.js', 'farm-run.js', 'farm.js']
  .map(name => fs.readFileSync(path.join(__dirname, '..', 'helper', name), 'utf8')).join('\n');


const source = readFarmSource();
const patterns = require('../helper/thai-patterns');

test('navigateHere matches the real in-game route button label', () => {
  for (const label of ['นำทางไปที่นี่', 'นำทางไปตรงนี้', 'Navigate here']) {
    assert.equal(patterns.navigateHere.test(label), true, label);
  }
  assert.equal(patterns.navigateHere.test('ยกเลิกนำทาง'), false);
  assert.equal(patterns.navigateHere.test('ไปที่นี่_'), false);
});

test('beginMapWalk presses button[data-route] before the walk button', () => {
  assert.match(source, /async function beginMapWalk\(signal, map, id, \{ snapshotOnFailure = false \} = \{\}\)/);
  assert.match(source, /ไม่พบปุ่มนำทางไปที่นี่ · ใช้ทางเดิม/);
  assert.match(source, /requestSnapshot\('begin-walk-failed', stage \+ ' id=' \+ id\)/);
  assert.doesNotMatch(source, /waitFor\(signal, routeButton, 3500, '',/);
  // farm path opts in; mine path must not (no snapshot there by instruction)
  assert.match(source, /await beginMapWalk\(signal, map, id, \{ snapshotOnFailure: true \}\);/);
  assert.match(source, /await beginMapWalk\(signal, map, route\);/);
  assert.match(source, /button\[data-route="[\s\S]{0,40}CSS\.escape\(id\)/);
  assert.match(source, /gameButton\(ThaiPatterns\.navigateHere, map\)/);
  assert.match(source, /press\(signal, route, 'กดปุ่มนำทางไปที่นี่ไม่ได้'\)/);
  assert.match(source, /กดนำทางแล้ว · รอปุ่มเดินไป/);
  // route press must come before the drops/walk wait in source order.
  // Scope to beginMapWalk so same-named waits elsewhere cannot satisfy this,
  // and normalize CRLF: farm.js is CRLF, so a literal LF needle never matches.
  const normalized = source.replaceAll('\r\n', '\n');
  const fnStart = normalized.indexOf('async function beginMapWalk(signal, map, id,');
  const fnEnd = normalized.indexOf('function dismissFarmReport', fnStart);
  assert.ok(fnStart >= 0 && fnEnd > fnStart, 'beginMapWalk body not found');
  const body = normalized.slice(fnStart, fnEnd);
  const routeIdx = body.indexOf("press(signal, route, 'กดปุ่มนำทางไปที่นี่ไม่ได้')");
  // anchor on the drops wait call itself: the bare word visible also occurs in
  // the routeButton helper above the press, which would invert the order check
  const dropsIdx = body.indexOf("viewDrops = await waitFor(signal, () =>");
  const walkIdx = body.indexOf("walk = await waitFor(signal, () => {");
  assert.ok(routeIdx >= 0 && dropsIdx > routeIdx && walkIdx > routeIdx,
    'route press must precede drops and walk waits');
});
