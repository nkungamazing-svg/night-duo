'use strict';

// Direction safety for the element chart.
// The user supplied the real in-game chart: row = attacker element (data-a),
// column = defender element (data-d), cell = multiplier.
// The engine now embeds that labelled table as its default chart.
// Unlabelled live data from the game must never overwrite it by guessing.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = path.join(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');

function engineCheck(snippet) {
  return execFileSync(process.execPath, ['--input-type=module', '-e', `
    import { buildMapRecommendations, builtinElementChart, normalizeElementChart } from './telemetry/lib/engine.js';
    ${snippet}
    console.log('ENGINE-CHECK-OK');
  `], { cwd: root, encoding: 'utf8' });
}

test('builtin chart matches the real game table direction (water beats fire, fire weak vs water)', () => {
  const out = engineCheck(`
    const b = builtinElementChart();
    console.assert(b.known === true, 'builtin known');
    console.assert(b.chart.water.strong.includes('fire'), 'water strong vs fire x1.3');
    console.assert(b.chart.fire.weak.includes('water'), 'fire weak vs water x0.5');
    console.assert(b.chart.fire.strong.includes('earth'), 'fire strong vs earth x1.3');
    console.assert(b.chart.earth.weak.includes('fire'), 'earth weak vs fire x0.5');
    console.assert(b.chart.wind.strong.includes('water'), 'wind strong vs water x1.3');
    console.assert(b.chart.neutral.weak.includes('ghost'), 'neutral weak vs ghost x0.25');
    console.assert(b.chart.poison.weak.includes('poison'), 'poison weak vs poison x0');
    console.assert(b.chart.holy.strong.includes('undead'), 'holy strong vs undead x1.3');
    console.assert(b.chart.shadow.weak.includes('undead'), 'shadow weak vs undead x0');
    // no flipped directions
    console.assert(!b.chart.fire.strong.includes('water'), 'fire not strong vs water');
    console.assert(!b.chart.water.weak.includes('fire'), 'water not weak vs fire');
    console.assert(b.chart.ghost.strong.includes('ghost'), 'ghost strong vs ghost x1.25');
    console.assert(b.chart.fire.weak.includes('fire'), 'fire weak vs fire x0.25');
  `);
  assert.match(out, /ENGINE-CHECK-OK/);
});

test('builtin chart scores map recommendations with real directions', () => {
  const out = engineCheck(`
    const b = builtinElementChart();
    const recs = buildMapRecommendations({
      maps: { fit: { name: 'พอดี', minLv: 30, maxLv: 40, mons: [{ t: 'earth_boar', w: 1, lo: 31, hi: 34 }, { t: 'water_slime', w: 1, lo: 31, hi: 34 }] } },
      monsters: { earth_boar: { name: 'หมูดิน', element: 'earth' }, water_slime: { name: 'สไลม์น้ำ', element: 'water' } },
      heroLv: 35,
      elementProfile: [{ element: 'fire', dmg: 900 }],
      chart: b.chart, known: b.known, currentMapId: 'fit',
    });
    const fit = recs.find((r) => r.id === 'fit');
    const byType = Object.fromEntries(fit.mons.map((m) => [m.type, m.vs]));
    console.assert(byType.earth_boar === 'strong', 'fire strong vs earth mob, got ' + byType.earth_boar);
    console.assert(byType.water_slime === 'weak', 'fire weak vs water mob, got ' + byType.water_slime);
    console.assert(fit.mons.every((m) => m.vs !== 'unknown'), 'no unknown with builtin chart');
  `);
  assert.match(out, /ENGINE-CHECK-OK/);
});

test('raw multiplier table without direction labels stays unknown in normalize', () => {
  const out = engineCheck(`
    const raw = normalizeElementChart({ fire: { water: 0.5, earth: 2 }, water: { fire: 2, wind: 0.5 } });
    console.assert(raw.known === false, 'raw mul must not be trusted');
    console.assert(raw.chart.fire.strong.length === 0 && raw.chart.fire.weak.length === 0, 'no guessed directions');
  `);
  assert.match(out, /ENGINE-CHECK-OK/);
});

test('labelled rows keep their direction and are not flipped', () => {
  const out = engineCheck(`
    const a = normalizeElementChart({ __dir: 'atkDef', rows: [
      { atkEl: 'fire', defEl: 'earth', mul: 2 },
      { atkEl: 'fire', defEl: 'water', mul: 0.5 },
    ] });
    console.assert(a.known === true, 'labelled rows known');
    console.assert(a.chart.fire.strong.includes('earth'), 'fire strong vs earth');
    console.assert(a.chart.fire.weak.includes('water'), 'fire weak vs water');
    const b = normalizeElementChart([{ atkEl: 'earth', defEl: 'fire', mul: 2 }]);
    console.assert(b.chart.earth.strong.includes('fire') && !b.chart.fire.strong.includes('earth'), 'labels drive direction');
  `);
  assert.match(out, /ENGINE-CHECK-OK/);
});

test('static contract: hook no longer probes game element functions; engine embeds real chart', () => {
  const hook = read('telemetry/main-hook.js').replace(/\r\n/g, '\n');
  assert.doesNotMatch(hook, /function probeElementChart/);
  assert.doesNotMatch(hook, /function dumpElementInfoRaw/);
  assert.doesNotMatch(hook, /patch\.elementMul =/);
  assert.doesNotMatch(hook, /patch\.elementInfo =/);
  const engine = read('telemetry/lib/engine.js').replace(/\r\n/g, '\n');
  assert.match(engine, /GAME_ELEMENT_MUL/);
  assert.match(engine, /builtinElementChart/);
  assert.match(engine, /elementChart: builtinElementChart\(\)/);
  assert.match(engine, /if \(normMul\.known\) this\.meta\.elementChart = normMul;/);
  assert.match(engine, /vs = 'unknown';/);
  const panel = read('telemetry/panel.js').replace(/\r\n/g, '\n');
  assert.match(panel, /vs === 'unknown' \? '<span class="maplv-vs unknown">ธาตุ: ไม่ทราบ<\/span>'/);
});
