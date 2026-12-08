'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const patterns = require('../helper/thai-patterns');

test('repairLabel matches Thai and English repair buttons', () => {
  for (const label of ['Repair', 'Repair all', 'ซ่อม', 'ซ่อมทั้งหมด', 'ซ่อมแซม', 'ซ่อมอุปกรณ์']) {
    assert.equal(patterns.repairLabel.test(label), true, label);
  }
  assert.equal(patterns.repairLabel.test('กลับค่าย'), false);
});

test('forestCampZone matches Thai and English camp zones with suffixes', () => {
  const zones = [
    'Forest Camp',
    'ค่ายกลางป่า',
    'ค่ายป่ากลาง',
    'ลานกิลด์',
    'ลานสมาคม',
    'เนินดูดาว',
    'ค่ายกลางป่า · ปลอดภัย',
    'ลานตลาด (ปลอดภัย)'
  ];
  for (const zone of zones) {
    assert.equal(patterns.forestCampZone.test(zone), true, zone);
  }
  assert.equal(patterns.forestCampZone.test('Pumpkin Patch'), false);
});

test('returnToCamp and goThere match Thai labels', () => {
  for (const label of ['Return to Camp', 'กลับค่าย', 'กลับไปที่ค่าย', 'กลับสู่ค่าย', 'กลับแคมป์']) {
    assert.equal(patterns.returnToCamp.test(label), true, label);
  }
  assert.equal(patterns.returnToCamp.test('กลับบ้าน'), false);

  for (const label of ['Go there', 'ไปที่นี่', 'ไปที่นั่น', 'ไปตรงนั้น', 'พาไปที่นั่น']) {
    assert.equal(patterns.goThere.test(label), true, label);
  }
  assert.equal(patterns.goThere.test('ไป'), false);
});

test('walkToCoco matches Thai and English labels', () => {
  assert.equal(patterns.walkToCoco.test('Walk to Uncle Coco'), true);
  assert.equal(patterns.walkToCoco.test('เดินไปหาลุงโกโก้'), true);
  assert.equal(patterns.walkToCoco.test('Walk to Smith'), false);
});

test('mapFit patterns match Thai level hints', () => {
  assert.equal(patterns.mapFit.fit.test('เลเวลเหมาะ'), true);
  assert.equal(patterns.mapFit.fit.test('Level fits you right now'), true);
  assert.equal(patterns.mapFit.hard.test('มอนสเตอร์ยังเก่งกว่า'), true);
  assert.equal(patterns.mapFit.easy.test('ง่ายไป EXP น้อย'), true);
  assert.equal(patterns.mapFit.easy.test('Too easy, low EXP'), true);
});

test('map level and EXP tags match Thai + English game builds', () => {
  assert.equal('Lv. 1-10'.match(patterns.mapLevel)[1], '1-10');
  assert.equal('เลเวล 20–30'.match(patterns.mapLevel)[1], '20–30');
  assert.equal('EXP +5%'.match(patterns.mapExp)[1], '5');
  assert.equal('EXP 6.5%'.match(patterns.mapExp)[1], '6.5');
  assert.equal('EXP ในพื้นที่ 4%'.match(patterns.mapExp)[1], '4');
  assert.equal('EXP here 7%'.match(patterns.mapExp)[1], '7');
  assert.equal(patterns.mapExp.test('EXP น้อย'), false);
});
