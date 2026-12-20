'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { readFarmSource } = require('./farm-source.js');

const farm = readFarmSource();
const main = fs.readFileSync(path.join(__dirname, '..', 'main.js'), 'utf8');
const panel = fs.readFileSync(path.join(__dirname, '..', 'telemetry', 'panel.js'), 'utf8');
const host = fs.readFileSync(path.join(__dirname, '..', 'telemetry', 'host.js'), 'utf8');
const panelCss = fs.readFileSync(path.join(__dirname, '..', 'telemetry', 'panel.css'), 'utf8');
const panelHtml = fs.readFileSync(path.join(__dirname, '..', 'telemetry', 'panel.html'), 'utf8');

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

test('recommended map card has one travel button: warp when MR.Camp is on, map window only when off', () => {
  assert.match(panel, /data-maplv-travel-map="\$\{esc\(r\.id\)\}"/);
  assert.doesNotMatch(panel, /data-maplv-open-map/);
  assert.doesNotMatch(panel, /maplv-open-game/);
  assert.match(panel, /\$\{esc\(travelTitle\)\}/);
  // travel sends the selected slot so main checks that slot's MR.Camp status
  assert.match(panel, /travelRecommendedMap'[\s\S]{0,180}tabId: state\.selectedTabId/);
  assert.match(panel, /state\.tabs\.find\(\(t\) => t\.tabId === state\.selectedTabId\)/);
  assert.match(panel, /helperEnabled/);
  assert.match(panel, /MR\.Camp ปิดอยู่ในจอที่เลือก · กดแล้วจะเปิดแผนที่นี้ในเกมอย่างเดียว/);
  assert.match(panelCss, /\.maplv-travel \{/);
  assert.match(panelCss, /\.maplv-detail-actions \{/);
  assert.doesNotMatch(panelCss, /\.maplv-open-game/);
  assert.match(panelHtml, /ถ้าเปิด MR\.Camp จะวาร์ป\/เดินทางไปแมพนั้นและบันทึกเป็นแมพฟาร์มทันที/);
  // host exposes per-slot helper status to the panel
  assert.match(host, /helperEnabled: Boolean\(slot\.helperEnabled\)/);
  assert.match(host, /helperRunning: Boolean\(slot\.helperRunning\)/);
});

test('recommended map travel opens the map window when MR.Camp is off and warps only when on', () => {
  const start = main.indexOf("msg.cmd === 'travelRecommendedMap'");
  const end = main.indexOf('void telemetryHost.handleCommand', start);
  assert.ok(start > 0 && end > start);
  const block = main.slice(start, end);
  assert.match(block, /const index = Number\(msg\.tabId\);/);
  assert.match(block, /const target = Number\.isInteger\(index\) \? slots\[index\] : null;/);
  // map window opens in the same script; helper off stops there without a dialog
  assert.match(block, /N\.MapWin\.open\(\);/);
  assert.match(block, /N\.MapWin\.select\(id\);/);
  assert.match(block, /opened = true;/);
  assert.match(block, /if \(!target\.helperEnabled\) \{[\s\S]{0,240}if \(!found\.opened\) fail\('เปิดแมพในเกมไม่สำเร็จ'/);
  assert.doesNotMatch(block, /ยังไม่ได้เปิด MR\.Camp ในจอ/);
  assert.match(block, /source: 'telemetry',\s*purpose: 'map',/);
  assert.match(block, /path: Array\.isArray\(found\.path\) \? found\.path : \[\]/);
  assert.match(block, /nightcamp-helper:boss-travel/);
  assert.match(block, /target\.wc\.executeJavaScript\(script, true\)/);
  assert.match(block, /target\.wc\.executeJavaScript\(dispatch, true\)/);
  assert.doesNotMatch(block, /slots\.filter/);
  assert.doesNotMatch(block, /NightCamp helper/);
});

test('MR.Camp map travel reuses the boss travel route with map wording and keeps boss path intact', () => {
  assert.match(farm, /payload\.purpose === 'map'/);
  assert.match(farm, /กำลังไปแมพ · /);
  assert.match(farm, /ไปแมพจาก telemetry/);
  assert.match(farm, /stopAutoBefore\(controller\.signal, runStep, 'เกมยังไม่หยุด AUTO ก่อนไปแมพ'\)/);
  assert.match(farm, /stopAutoBefore\(controller\.signal, runStep, 'เกมยังไม่หยุด AUTO ก่อนไปหาบอส'\)/);
  assert.match(farm, /travel\(controller\.signal, destination, null, warpPlan, null\)/);
  assert.match(farm, /payload\.purpose !== 'map'/);
});

test('MR.Camp map travel saves the destination as the farm map and keeps farming it', () => {
  const start = farm.indexOf('function requestBossTravel(payload)');
  const end = farm.indexOf('async function waitForPostReviveWarp', start);
  const block = farm.slice(start, end);
  assert.match(block, /if \(forMap\) \{\s*\/\/ ไปแมพจากการ์ดแนะนำ: จำแมพนี้เป็นแมพฟาร์มทันที[\s\S]{0,220}saveSettings\(\);/);
  assert.doesNotMatch(block, /fillMapPicker\(destination\)/);
  assert.match(block, /maps\.set\(destination, entry\);/);
  assert.match(block, /mapSelect\.value = destination;/);
  assert.match(block, /startFarming\(controller\.signal, null, null\)/);
});

test('telemetry travel prefers the main-verified region over a stale catalog region', () => {
  const expPage = fs.readFileSync(path.join(__dirname, '..', 'helper', 'farm-exp-page.js'), 'utf8');
  assert.match(farm, /if \(payload\.region && entry\.region !== payload\.region\) \{/);
  assert.match(farm, /entry = \{ \.\.\.entry, region: payload\.region \};/);
  // map catalog reads the same region id source as the game's map tabs
  assert.match(expPage, /nc\?\.MapWin\?\.regOf\?\.\(id\)/);
  assert.match(expPage, /if \(!region\) region = String\(map\.region \|\| map\.area \|\| ''\);/);
  // when the warp toggle is off, say so in the MR.Camp status
  assert.match(farm, /ไม่ได้ติ๊ก "วาร์ปเมื่อทำได้" · จะเดินไปแทน/);
});
