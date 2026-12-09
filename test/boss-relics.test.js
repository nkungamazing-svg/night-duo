'use strict';

/* ตรวจเรลิกบอส (ของพิเศษจากบอส) ที่ใช้ทำสีกรอบ + ไอคอน + การ์ดข้อดี/ข้อเสียในแท็บ "แข่งล่าบอส"
 * ข้อมูลความสามารถ/ข้อดี/ข้อเสียตรงกับวิกิ systems.html#relics (วิกิไม่มีรูป ไอคอนมาจากผู้ใช้) */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');

test('relics carry gain and price for every element', async () => {
  const { RELICS, RELIC_ORDER, relicOf, relicKeyOf } = await import('../telemetry/lib/boss-relics.js');
  assert.equal(RELIC_ORDER.length, 10);
  assert.deepEqual(Object.keys(RELICS).sort(), [...RELIC_ORDER].sort());
  for (const key of RELIC_ORDER) {
    const r = RELICS[key];
    assert.ok(r.n && r.en, `${key} needs Thai and English name`);
    assert.ok(r.gain && r.price, `${key} needs gain and price`);
  }

  assert.equal(relicKeyOf('lava_dragon', 'fire'), 'ember');
  assert.equal(relicOf('lava_dragon', 'fire').n, 'มงกุฎถ่าน');
  assert.equal(relicKeyOf('frog_queen', 'water'), 'frost');
  assert.equal(relicKeyOf('bat_king', 'shadow'), 'twin');
  assert.equal(relicKeyOf('nyx', 'ghost'), 'bell');
  assert.equal(relicKeyOf('crypt_lord', 'ghost'), 'pact');
  assert.equal(relicKeyOf('victor', 'ghost'), 'pact');
  assert.equal(relicKeyOf('unknown', 'not_an_element'), 'shell');
});

test('relic icons sent by the user are bundled', async () => {
  const { RELICS } = await import('../telemetry/lib/boss-relics.js');
  const items = Object.values(RELICS);
  assert.equal(items.filter((r) => r.img).length, 10);
  for (const item of items) {
    const file = path.join(root, 'telemetry', item.img);
    assert.ok(fs.existsSync(file), `${item.n} icon missing`);
    assert.ok(fs.statSync(file).size > 1000, `${item.n} icon is empty`);
  }
});

test('relic page is its own view tab and the chosen view is remembered', () => {
  const panel = fs.readFileSync(path.join(root, 'telemetry', 'panel.js'), 'utf8');
  const css = fs.readFileSync(path.join(root, 'telemetry', 'panel.css'), 'utf8');
  assert.match(panel, /data-boss-view="relics"/);
  assert.match(panel, /view === 'relics'/);
  assert.match(panel, /bossView: BOSS_UI_INIT\.view/);
  assert.match(panel, /view: \['race', 'fight', 'relics'\]\.includes\(raw\.view\)/);
  assert.match(panel, /BOSS_UI_STORE_KEY/);
  assert.match(panel, /state\.bossRaceElement = el/);
  assert.match(panel, /data-race-element="all"/);
  assert.match(panel, /data-race-element="\$\{el\}"/);
  assert.match(panel, /boss-race-filter-sep/);
  assert.match(css, /\.boss-race-filter-sep/);
});

test('boss tab shows the relic card on rows and in the detail view', () => {
  const panel = fs.readFileSync(path.join(root, 'telemetry', 'panel.js'), 'utf8');
  const css = fs.readFileSync(path.join(root, 'telemetry', 'panel.css'), 'utf8');
  assert.match(panel, /relicOf\(art\.id, art\.el\)/);
  assert.match(panel, /boss-race-row has-boss-drop/);
  assert.match(panel, /bossRelicsCard\(tabs\)/);
  assert.match(panel, /boss-relics-grid/);
  assert.match(panel, /boss-relic-tag is-good/);
  assert.match(panel, /boss-relic-tag is-bad/);
  assert.match(css, /\.boss-race-row\.has-boss-drop \{ border-color: var\(--bd\); \}/);
  assert.match(css, /\.boss-relic-tag\.is-good/);
});
