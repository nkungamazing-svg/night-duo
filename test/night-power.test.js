'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { powerNumber, powerDigits, parsePowerSaveText } = require('../lib/night-power');

test('powerNumber keeps digits and decimals', () => {
  assert.equal(powerNumber('1,250.5%'), 1250.5);
  assert.equal(powerNumber(null), 0);
  assert.equal(powerNumber('n/a'), 0);
});

test('powerDigits repairs common OCR letter swaps', () => {
  assert.equal(powerDigits('7l'), '71');
  assert.equal(powerDigits('1O8'), '108');
  assert.equal(powerDigits('S0B'), '508');
});

test('parsePowerSaveText reads Thai mobile power-save screen', () => {
  const text = [
    'NightCamp',
    'Hero · Lv 70',
    'HP 120/300',
    'SP 40/80',
    'EXP 12.5% (+3.5%)',
    'ยาแดง 10',
    'ยาฟ้า 3',
    'AUTO กำลังฟาร์ม',
    'อยู่ในโหมดนี้ 15 นาที'
  ].join('\n');
  const parsed = parsePowerSaveText(text, text.split('\n').map((line) => ({ text: line })));

  assert.ok(parsed);
  assert.equal(parsed.name, 'Hero');
  assert.equal(parsed.level, 70);
  assert.deepEqual(parsed.hp, { cur: 120, max: 300 });
  assert.deepEqual(parsed.sp, { cur: 40, max: 80 });
  assert.equal(parsed.expPercent, 12.5);
  assert.equal(parsed.expGain, 3.5);
  assert.equal(parsed.potionRed, 10);
  assert.equal(parsed.potionBlue, 3);
  assert.equal(parsed.autoKind, 'farming');
  assert.equal(parsed.farming, true);
  assert.equal(parsed.stayText, '15 นาที');
});

test('parsePowerSaveText repairs OCR level digits', () => {
  const text = 'Hero Lv 7l\nHP 100/200\nAUTO กำลิงฟาร์บ';
  const parsed = parsePowerSaveText(text, text.split('\n').map((line) => ({ text: line })));
  assert.ok(parsed);
  assert.equal(parsed.level, 71);
  assert.deepEqual(parsed.hp, { cur: 100, max: 200 });
  assert.equal(parsed.autoKind, 'farming');
});

test('parsePowerSaveText returns null for unrelated text', () => {
  assert.equal(parsePowerSaveText('hello world', []), null);
  assert.equal(parsePowerSaveText('', []), null);
});
