'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { readFarmSource } = require('./farm-source.js');

const source = readFarmSource();

test('history dialog has a 7-day summary view like the reference', () => {
  assert.match(source, /data-history-summary/);
  assert.match(source, /สรุป 7 วัน/);
  assert.match(source, /data-summary-body/);
  assert.match(source, /เหรียญสุทธิ/);
  assert.match(source, /ของหายาก/);
  assert.match(source, /function renderFarmSummary\(\)/);
  assert.match(source, /farmDailyKey/);
  assert.match(source, /function tickFarmDaily\(/);
  // regression: old tick added 1/60 per status message and read coins only in shop -> all zero
  assert.doesNotMatch(source, /entry\.minutes \+= 1 \/ 60/);
  assert.match(source, /farmDailyLastTickAt/);
  assert.match(source, /Math\.min\(\(now - farmDailyLastTickAt\) \/ 60000, 5\)/);
  assert.match(source, /farmDailyExpPercent/);
  assert.match(source, /farmDailyCoins/);
  // regression: trackingFarm was never set to true, so every column stayed 0
  assert.match(source, /trackingFarm = true/);
  assert.match(source, /if \(!autoOn\(\)\) \{ farmDailyLastTickAt = null; return; \}/);
  assert.match(source, /data-f="who"/);
  // telemetry-style: poll HUD and accumulate deltas, do not depend only on say() messages
  assert.match(source, /setInterval\(\(\) => \{ try \{ tickFarmDaily\(''\); \} catch \{\} \}, 5000\)/);
  assert.match(source, /farmDailyHudText/);
  assert.match(source, /exp \+ 100 - farmDailyExpStart/);
});

test('7-day summary table fits the panel without clipped headers (photo regression)', () => {
  assert.match(source, /\[data-history-summary-view\] \{ overflow-x:auto; \}/);
  assert.match(source, /\.settings \[data-history-summary-view\] \.farm-summary-table \{ min-width:520px; \}/);
  assert.match(source, /\.farm-summary-table thead th \{ white-space: normal/);
  assert.match(source, /\.farm-summary-table th:nth-child\(4\)/);
  assert.match(source, /ไม่มีข้อมูล/);
  assert.doesNotMatch(source, /empty\.textContent = '—'/);
  assert.match(source, /ฝากอุปกรณ์ไม่ได้สวมทุกครั้งที่กลับค่าย/);
});

test('voice alert settings live in settings tab, not history', () => {
  const settings = source.slice(source.indexOf('data-helper-panel="settings"'), source.indexOf('data-helper-panel="test"'));
  const history = source.slice(source.indexOf('data-helper-panel="history"'), source.indexOf('</details>'));
  assert.match(settings, /data-settings-section="voice"[\s\S]{0,400}?data-stop-voice/);
  assert.match(settings, /data-voice-preview/);
  assert.doesNotMatch(history, /data-stop-voice|data-voice-preview|data-voice-feedback/);
});

test('settings rows with selects stay on one line and fill the grid (settings photo)', () => {
  assert.match(source, /cb-with-select/);
  assert.match(source, /\.cb-row\.cb-with-select \{ flex-wrap: nowrap/);
  assert.match(source, /\.cb-row > select \{ flex:none; margin-left:auto/);
  assert.match(source, /cb-filler/);
  assert.match(source, /<span>วาร์ปเลือดน้อย<\/span>/);
  assert.doesNotMatch(source, /วาร์ปกลับเมื่อเลือดน้อย/);
  // description text has no frame; it is not a setting row
  assert.doesNotMatch(source, /cb-row cb-filler/);
  assert.match(source, /<span>ยาแดงระหว่างทาง<\/span>/);
  assert.doesNotMatch(source, /ยาแดงระหว่างทาง HP/);
  // same frame color = same function group (user request)
  assert.match(source, /grp-potion/);
  assert.match(source, /grp-shop/);
  assert.match(source, /grp-sell-equip/);
  const sellEquipRows = source.match(/grp-sell-equip/g) || [];
  assert.ok(sellEquipRows.length >= 3, 'sell-equip group must color sell + keep-best + enhanced rows');
  assert.match(source, /<span>ขายวัสดุเมื่อกระเป๋าถึง<\/span>/);
});
