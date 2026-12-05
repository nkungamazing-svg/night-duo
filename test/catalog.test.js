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

test('every wiki skill points at an icon in the skill atlas', async () => {
  const { SKILLS, SKILL_ATLAS } = await import('../telemetry/lib/catalog.js');
  const missing = Object.entries(SKILLS)
    .filter(([, skill]) => !skill.icon || !(skill.icon in SKILL_ATLAS.index))
    .map(([id]) => id);
  assert.deepEqual(missing, []);
});

test('basic attack uses the bundled sword icon', () => {
  const panel = fs.readFileSync(path.join(root, 'telemetry', 'panel.js'), 'utf8');
  const asset = path.join(root, 'telemetry', 'assets', 'basic-attack.webp');
  assert.match(panel, /__basic__:\s*'assets\/basic-attack\.webp'/);
  assert.ok(fs.existsSync(asset), 'basic-attack.webp missing');
  assert.ok(fs.statSync(asset).size > 1000, 'basic-attack.webp is empty');
});

test('reaction icons combine the two source elements', async () => {
  const { REACTION_META } = await import('../telemetry/lib/engine.js');
  const panel = fs.readFileSync(path.join(root, 'telemetry', 'panel.js'), 'utf8');
  const valid = new Set(['neutral', 'fire', 'water', 'wind', 'earth', 'holy', 'shadow', 'poison', 'ghost']);

  assert.equal(Object.keys(REACTION_META).length, 8);
  for (const [key, meta] of Object.entries(REACTION_META)) {
    assert.equal(meta.pair?.length, 2, `${key} needs two elements`);
    assert.notEqual(meta.pair[0], meta.pair[1], `${key} needs two different elements`);
    for (const element of meta.pair) assert.ok(valid.has(element), `${key} uses unknown element ${element}`);
  }
  assert.match(panel, /game-icon--combo/);
  assert.match(panel, /combo-half--a/);
  assert.match(panel, /reactionIcon\(r\.key, 16\)/);
});

test('DoT tag does not collide with the global status dot class', () => {
  const panel = fs.readFileSync(path.join(root, 'telemetry', 'panel.js'), 'utf8');
  const css = fs.readFileSync(path.join(root, 'telemetry', 'panel.css'), 'utf8');
  assert.match(panel, /class="cat-tag dot-tag"/);
  assert.doesNotMatch(panel, /class="cat-tag dot"/);
  assert.match(css, /\.cat-tag\.dot-tag/);
});

test('element icons from the wiki are bundled for synthetic skill rows', () => {
  const panel = fs.readFileSync(path.join(root, 'telemetry', 'panel.js'), 'utf8');
  assert.match(panel, /assets\/elements\//);
  for (const element of ['neutral', 'fire', 'water', 'wind', 'earth', 'holy', 'shadow', 'poison', 'ghost']) {
    const asset = path.join(root, 'telemetry', 'assets', 'elements', `${element}.webp`);
    assert.ok(fs.existsSync(asset), `${element}.webp missing`);
    assert.ok(fs.statSync(asset).size > 1000, `${element}.webp is empty`);
  }
});
