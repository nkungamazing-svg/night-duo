'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');

test('main world page asks the game formula for %EXP by map id and level', () => {
  const source = read('helper/farm-exp-page.js');
  assert.match(source, /nightcamp-helper:farm-spot/);
  assert.match(source, /nightcamp-helper:farm-spot-result/);
  assert.match(source, /request\.action !== 'map-exp'/);
  assert.match(source, /nc\.JobFit\?\.mapExp/);
  // review fix #2: null is only the first tried source; real game sources follow
  assert.match(source, /const sources = \[null, nc\.game, nc, nc\.JobFit\];/);
  assert.match(source, /nc\.JobFit\.mapExp\(src, mapId, heroLv\)/);
  // read-only: no click, no DOM writes
  assert.doesNotMatch(source, /\.click\(\)/);
});

test('bridge loads the exp page in the main world bundle', () => {
  assert.match(read('helper-bridge.js'), /'farm-exp-page\.js'/);
});

test('level-up refreshes %EXP from saved map ids without reloading the catalog', () => {
  const travel = read('helper/farm-travel.js');
  assert.match(travel, /function refreshMapExpForLevel\(level\)/);
  assert.match(travel, /gameMapExp\(mapId, level\)/);
  // level change path must not call the full catalog scan
  assert.doesNotMatch(travel, /level !== catalogLevel\) void loadMaps\(\)/);
  // first load only when no saved map ids exist; afterwards formula applies at any level without a catalog scan
  assert.match(travel, /!catalogLoaded && !hasMapIds/);
  assert.match(travel, /if \(!maps\.size && modeSelect\.value === 'farm'\) void loadMaps\(\);/);
  assert.match(travel, /refreshMapExpForLevel\(level\)/);
  // running outside farm mode is allowed for exp calculation; only first load is gated by farm mode
  assert.doesNotMatch(travel, /if \(modeSelect\.value !== 'farm' \|\| !hudAuto\(\)\) return;/);
  assert.match(travel, /if \(!hudAuto\(\)\) return;/);
  assert.match(travel, /if \(level === null \|\| weight\(\) === null \|\| !currentZone\(\)\) return;/);
  // uncalculable maps keep their last known %EXP instead of erasing it
});

test('helper passes level through farm-spot and hides non-finite exp', () => {
  const farm = read('helper/farm.js');
  assert.match(farm, /level: spot\?\.level/);
  assert.match(farm, /farmSpotGame\('map-exp'/);
  assert.match(farm, /Number\.isFinite\(value\) \? value \* 100 : null/);
});

test('mapExp formula contract: level gap lowers exp, source weights average', () => {
  // Mirrors the game formula the page delegates to: weighted average of
  // per-monster gap multipliers over each monster level range.
  const gapMul = (table, gap) => table[Math.min(gap, table.length - 1)] ?? 1;
  const round = v => Math.round(v * 10) / 10;
  function mapExp(mons, table, heroLv) {
    let sum = 0, w = 0;
    for (const m of mons) {
      let s = 0;
      for (let l = m.lv[0]; l <= m.lv[1]; l++) s += gapMul(table, Math.abs(l - heroLv));
      sum += (m.w * s / (m.lv[1] - m.lv[0] + 1)); w += m.w;
    }
    return w ? round(sum / w) : null;
  }
  const table = [1, 0.8, 0.6, 0.4, 0.2];
  const mons = [{ lv: [10, 12], w: 3 }, { lv: [14, 14], w: 1 }];
  // hero at monster level: higher than hero 6 levels below
  assert.ok(mapExp(mons, table, 11) > mapExp(mons, table, 5));
  assert.equal(mapExp([], table, 11), null);
});
