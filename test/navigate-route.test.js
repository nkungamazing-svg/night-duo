'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '..', 'helper', 'farm.js'), 'utf8');
const patterns = require('../helper/thai-patterns');

test('navigateHere matches the real in-game route button label', () => {
  for (const label of ['นำทางไปที่นี่', 'นำทางไปตรงนี้', 'Navigate here']) {
    assert.equal(patterns.navigateHere.test(label), true, label);
  }
  assert.equal(patterns.navigateHere.test('ยกเลิกนำทาง'), false);
  assert.equal(patterns.navigateHere.test('ไปที่นี่_'), false);
});

test('beginMapWalk presses button[data-route] before the walk button', () => {
  assert.match(source, /async function beginMapWalk\(signal, map, id\)/);
  assert.match(source, /button\[data-route="[\s\S]{0,40}CSS\.escape\(id\)/);
  assert.match(source, /gameButton\(ThaiPatterns\.navigateHere, map\)/);
  assert.match(source, /press\(signal, route, 'กดปุ่มนำทางไปที่นี่ไม่ได้'\)/);
  assert.match(source, /กดนำทางแล้ว · รอปุ่มเดินไป/);
  // route press must come before the drops/walk wait in source order
  const routeIdx = source.indexOf("press(signal, route, 'กดปุ่มนำทางไปที่นี่ไม่ได้')");
  const walkIdx = source.indexOf("waitFor(signal, () => {\n      const selected = visible('button[data-mdmap].on', map);");
  assert.ok(routeIdx > 0 && walkIdx > routeIdx, 'route press must precede walk wait');
});
