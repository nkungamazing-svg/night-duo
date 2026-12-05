'use strict';

/* ตรวจว่า catalog ที่ generate จากวิกิมีชื่อไทยและไฟล์ไอคอนครบ
 * (panel.js ใช้ catalog นี้แสดงชื่อสกิล/รูนและไอคอนในแผงเทเลเมทรี) */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const catalogPath = path.join(root, 'telemetry', 'lib', 'catalog.js');
const source = fs.readFileSync(catalogPath, 'utf8');

test('wiki catalog has Thai names and atlas indexes', () => {
  assert.match(source, /"q":\{[^}]*"n":"ฟาดเต็มแรง"/);
  assert.match(source, /"split":\{[^}]*"n":"รูนแยก"/);
  assert.match(source, /export const SKILL_ATLAS = \{/);
  assert.match(source, /export const MAT_ATLAS = \{/);
  assert.match(source, /"ic_q":0/);
  assert.match(source, /"bl_rune_split_1":/);
});

test('bundled icon atlases exist', () => {
  for (const file of ['skills.webp', 'mats.webp']) {
    const p = path.join(root, 'telemetry', 'assets', file);
    assert.ok(fs.existsSync(p), `${file} missing`);
    assert.ok(fs.statSync(p).size > 1000, `${file} is empty`);
  }
});
