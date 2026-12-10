'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const farm = fs.readFileSync(path.join(__dirname, '..', 'helper', 'farm.js'), 'utf8');
const main = fs.readFileSync(path.join(__dirname, '..', 'main.js'), 'utf8');

test('main sends the resolved boss map to MR.Camp on slots with MR.Camp enabled', () => {
  assert.match(main, /nightcamp-helper:boss-travel/);
  assert.match(main, /slot\.helperEnabled/);
  assert.match(main, /bossMapPath/);
  assert.match(main, /found\.map/);
});

test('boss map is dispatched to every MR.Camp slot, not only the selected telemetry tab', () => {
  // user report: two slots open, map button sent to both, but only one warped
  // cause: main restricted dispatch to slots[bossTabIndex] (the selected tab)
  assert.doesNotMatch(main, /slot !== preferredSlot/);
  assert.doesNotMatch(main, /const preferredSlot =/);
  assert.match(main, /if \(!Number\.isInteger\(bossTabIndex\)\) return;/);
  assert.match(main, /targets\.forEach\(\(slot, i\) => \{/);
  // provenance stays: integer tabId is still required and sent with the payload
  assert.match(main, /tabId: bossTabIndex,/);
});

test('main returns the resolved map object instead of only true', () => {
  assert.match(main, /return \{ ok: true, map: map \|\| ''/);
});

test('slots without MR.Camp keep the old behavior (game map only, no boss-travel dispatch)', () => {
  const dispatchIndex = main.indexOf('nightcamp-helper:boss-travel');
  assert.ok(dispatchIndex > 0);
  const guardIndex = main.indexOf('!slot.helperEnabled', dispatchIndex - 600);
  assert.ok(guardIndex >= 0 && guardIndex < dispatchIndex);
});

test('MR.Camp boss travel reuses travel() with the warp toggle', () => {
  assert.match(farm, /function bossDestinationEntry\(/);
  assert.match(farm, /function requestBossTravel\(/);
  assert.match(farm, /nightcamp-helper:boss-travel/);
  assert.match(farm, /travel\(controller\.signal, destination, null, warpPlan, null\)/);
  assert.match(farm, /farmWarpToggle\.checked \? \{ revivedAt: null, sent: false \} : null/);
  // pressing a boss map while a run is active stops that run and travels
  // (it must not reject and demand a manual stop + re-press)
  assert.match(farm, /run\.userStop = true;[\s\S]{0,200}run\.abort\(\);/);
  assert.match(farm, /หยุดงานปัจจุบันแล้วไปหาบอส/);
  assert.match(farm, /while \(run && !controller\.signal\.aborted\)/);
  assert.match(farm, /run !== stopRequestedRun/);
  assert.doesNotMatch(farm, /MR\.Camp กำลังทำงานอยู่ · กดหยุดก่อนแล้วกดแมพบอสอีกครั้ง/);
  // telemetry provenance and exact-map checks
  assert.match(farm, /payload\.source !== 'telemetry'/);
  assert.match(farm, /Number\.isInteger\(payload\.tabId\)/);
  assert.match(main, /source: 'telemetry'/);
  assert.doesNotMatch(farm, /byName\(payload\.name\)/);
  assert.match(farm, /pathIds\.at\(-1\) !== payload\.mapId/);
  assert.match(farm, /liveAfter\.map !== bossMapId/);
});

test('boss travel stops AUTO before traveling and turns AUTO on after arrival', () => {
  assert.match(farm, /stopAutoBefore\(controller\.signal, runStep, 'เกมยังไม่หยุด AUTO ก่อนไปหาบอส'\)/);
  assert.match(farm, /if \(!autoOn\(\)\) \{[\s\S]{0,120}await runStep\(\(\) => startFarming\(controller\.signal, null, null\)\);/);
  assert.match(farm, /map id ตรงแมพบอส · ถึง/);
  assert.match(farm, /liveAfter\.map !== bossMapId/);
});
