'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '..', 'helper', 'farm.js'), 'utf8');

test('equipment deposit tab is matched by its own label', () => {
  assert.match(source, /depositEquipTabLabel = \/\^\(\?:อุปกรณ์\|คลังอุปกรณ์\|Equipment\)\$\//);
  assert.match(source, /const depositEquipTab = \(\) => storageButtons\(\)\.find/);
});

test('deposit primary button accepts the equipment-all label', () => {
  assert.match(source, /ฝาก\(\?:วัสดุ\|อุปกรณ์\)\?ทั้งหมด/);
});

test('equipment deposit reuses the shared confirm flow after selecting its tab', () => {
  assert.match(source, /async function depositEquipment\(signal, runStep = runOnce, onPoll\)/);
  assert.match(source, /findTab: depositEquipTab, kind: 'อุปกรณ์'/);
  // the tab is looked up after the storage window is opened
  assert.match(source, /const tab = findTab\(\);/);
});

test('equipment deposit runs after selling only when the bag is still heavy and the option is on', () => {
  assert.match(source, /depositEquipToggle\.checked && weight\(\) >= sellAt[\s\S]{0,120}depositEquipment\(signal, runStep, onTravelPoll\)/);
});

test('deposit waits until the weight settles before finishing (items land one by one)', () => {
  assert.match(source, /function depositSettleRead\(before\)/);
  assert.match(source, /stableSince/);
  assert.match(source, /verifyGameAction\(signal, runStep, depositSettleRead\(before\)/);
});

test('deposit equipment setting is persisted and has a test button', () => {
  assert.match(source, /data-deposit-equip/);
  assert.match(source, /depositEquip: depositEquipToggle\.checked/);
  assert.match(source, /data-test-deposit-equip/);
  assert.match(source, /action: 'depositEquip'/);
});
