'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '..', 'helper', 'farm.js'), 'utf8');

test('ensureFarmAuto starts AUTO when the live map id matches the destination', () => {
  assert.match(source, /async function ensureFarmAuto\(arrivalZone, onPoll = assistBeforeAuto\)/);
  assert.match(source, /const targetMapId = maps\.get\(destination\)\?\.path\?\.\at\(-1\);/);
  assert.match(source, /const liveMapId = farmSpotGame\('read'\)\?\.map;/);
  assert.match(source, /const arrivedByMapId = typeof liveMapId === 'string' && liveMapId && targetMapId\s*\?\s*liveMapId === targetMapId : null;/);
  assert.match(source, /if \(arrivedByMapId === false\) return false;/);
  assert.match(source, /if \(arrivedByMapId !== true && !spot && zone && zone !== arrivalZone && !atDestination\(destination\)\) return false;/);
  assert.match(source, /say\('ถึง ' \+ mapLabel\(destination\) \+ ' แล้ว · กำลังเปิด AUTO'\);[\s\S]{0,120}await startFarming\(signal, onPoll, spot\);/);
});

test('main farm loop logs map-id arrival before opening AUTO', () => {
  assert.match(source, /map id ตรงปลายทาง · ถึง/);
  assert.match(source, /กำลังเปิด AUTO/);
});
