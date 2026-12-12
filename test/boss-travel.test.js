'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { readFarmSource } = require('./farm-source.js');

const farm = readFarmSource();
const main = fs.readFileSync(path.join(__dirname, '..', 'main.js'), 'utf8');
const panel = fs.readFileSync(path.join(__dirname, '..', 'telemetry', 'panel.js'), 'utf8');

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

test('multi-map boss (e.g. Silas, 8 maps): explicit picked map wins over BOSSES.maps list', () => {
  // main.js: เกณฑ์เดิมบังคับ resolved มีตัวเดียว -> บอสหลายแมพถูกทิ้ง (map='') MR.Camp ไม่วาป
  assert.match(main, /const explicitMap = asMap\(initialMap\);/);
  assert.match(main, /const map = explicitMap \|\| \(resolved\.length === 1 \? resolved\[0\] : ''\);/);
});

test('boss detail page: multi-map boss opens a map picker instead of warping to first map only', () => {
  // Both the detail page and the race row share one picker path now.
  assert.match(panel, /showBossMapPickerFromDetail\(\{ mon: '', area: '', areaName: '', mapName: '', name \}, state\.bossDetailId\)/);
  assert.match(panel, /function showBossMapPickerFromDetail\(pending, bossId\)/);
  assert.match(panel, /maps\.length <= 1/);
});

test('boss race row: multi-map boss map button enables the button and opens the shared picker (Silas, 8 maps)', () => {
  assert.match(panel, /data-boss-boss="\$\{esc\(art\.id \|\| ''\)\}"/);
  assert.match(panel, /btn\.dataset\.bossBoss/);
  assert.match(panel, /showBossMapPickerFromDetail\(\{ mon, area, areaName, mapName: '', name \}, bossId\)/);
  // A known multi-map boss with no area/map id from the race feed must stay clickable.
  assert.match(panel, /const canMap = Boolean\(b\.mapId \|\| b\.key \|\| b\.area \|\| b\.mapName\)/);
  assert.match(panel, /\(canOpen && \(BOSS_DETAIL_BY_ID\.get\(art\.id\)\?\.maps\?\.length \|\| 0\) > 1\)/);
  assert.equal(panel.match(/showBossMapPickerFromDetail\(/g).length, 3, 'one definition + two call sites');
});

test('boss names with a trailing Lv suffix resolve to the boss', async () => {
  const { bossArtOf, isKnownBoss } = await import('../telemetry/lib/boss-art.js');
  const { BOSS_DETAIL_BY_ID } = await import('../telemetry/lib/boss-details.js');
  assert.equal(bossArtOf('ซิลาส จอมเวทสปอร์ Lv 48')?.id, 'silas');
  assert.equal(bossArtOf('Silas, the Spore Mage Lv 48')?.id, 'silas');
  assert.equal(bossArtOf('SILAS, THE SPORE MAGE LV.48')?.id, 'silas');
  assert.equal(bossArtOf('Bat King Lv 22')?.id, 'bat_king');
  assert.equal(bossArtOf('Glowshroom King Lv 14')?.id, 'mushking');
  assert.equal(bossArtOf('Scorpion King Lv 20')?.id, 'scorpion_king');
  assert.equal(isKnownBoss('ซิลาส จอมเวทสปอร์ Lv 48'), true);
  assert.equal(BOSS_DETAIL_BY_ID.get('silas')?.maps?.length, 8);
  assert.equal(bossArtOf('Lv 48'), null);
  assert.equal(isKnownBoss('Lv 48'), false);
});

test('sleeping slot with MR.Camp enabled receives boss travel without waking', () => {
  // ต้องการ: จอหลับทำงานต่อแบบหลับ (เครื่องเบา บังคับ 2 จอ หลับจอนึง) ห้ามปลุกจอ
  // เดิม: เงื่อนไข slot.sleeping ตัดจอหลับทิ้ง คำสั่งวาปหายทั้งที่ MR.Camp เปิดไว้
  assert.match(main, /if \(!found \|\| typeof found !== 'object' \|\| !found\.map \|\| !slot\.helperEnabled\) return;/);
  assert.doesNotMatch(main, /!found\.map \|\| !slot\.helperEnabled \|\| slot\.sleeping/);
  assert.doesNotMatch(main, /if \(slot\.sleeping && slot\.helperEnabled\) setSlotSleep\(slot, false\);/);
  assert.doesNotMatch(main, /if \(targetSlot\.sleeping\) setSlotSleep\(targetSlot, false\);/);
  assert.doesNotMatch(main, /for \(const s of targets\) if \(s\.sleeping && s\.helperEnabled\) setSlotSleep\(s, false\);/);
});
