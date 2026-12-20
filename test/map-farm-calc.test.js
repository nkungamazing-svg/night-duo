'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = path.join(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8').replace(/\r\n/g, '\n');

test('wiki farm formula: gap table, refill curve and spawn data are bundled', () => {
  const calc = read('telemetry/lib/map-farm-calc.js');
  assert.match(calc, /FARM_GAP_TABLE/);
  assert.match(calc, /farmGapMul/);
  assert.match(calc, /farmRefillK/);
  assert.match(calc, /wiki-farm-spawns\.js/);
  assert.doesNotMatch(calc, /type:\s*'json'/, 'panel CSP blocks JSON module fetch (connect-src none) — use .js module');
  assert.doesNotMatch(read('telemetry/lib/engine.js'), /type:\s*'json'/, 'panel CSP blocks JSON module fetch (connect-src none) — use .js module');
  const spawns = JSON.parse(read('telemetry/lib/wiki-farm-spawns.json'));
  assert.equal(spawns.respawn, 22);
  assert.deepEqual(spawns.gap, [[3, 1], [8, 0.7], [14, 0.4], [20, 0.2], [999, 0.05]]);
  assert.ok(Array.isArray(spawns.maps) && spawns.maps.length >= 150, 'bundled spawn maps');
  const flesh = spawns.maps.find(m => m.id === 'flesh');
  assert.ok(flesh && flesh.s.length > 50, 'flesh spawns bundled');
  assert.ok(flesh.t.some(t => t[0] === 'fl_eye' && t[2] === 0), 'normal type kept');
  assert.ok(flesh.t.some(t => t[2] === 1), 'boss type flagged for exclusion from averages');
});

test('wiki farm formula: engine attaches per-minute EXP only for maps with spawns', () => {
  const out = execFileSync(process.execPath, ['--input-type=module', '-e', `
    import { buildMapRecommendations, builtinElementChart } from './telemetry/lib/engine.js';
    import { farmGapMul, farmRefillK, bestFarmRing, bestFarmRingCached, clearFarmRingCache, hasFarmSpawns, FARM_DATA_META } from './telemetry/lib/map-farm-calc.js';
    console.assert(farmGapMul(0) === 1 && farmGapMul(3) === 1, 'same level full exp');
    console.assert(farmGapMul(4) === 0.7 && farmGapMul(8) === 0.7, 'gap 4-8');
    console.assert(farmGapMul(9) === 0.4 && farmGapMul(14) === 0.4, 'gap 9-14');
    console.assert(farmGapMul(15) === 0.2 && farmGapMul(20) === 0.2, 'gap 15-20');
    console.assert(farmGapMul(21) === 0.05 && farmGapMul(99) === 0.05, 'gap 21+ floor');
    console.assert(Math.abs(farmRefillK(1300) - 1) < 1e-9, 'large ring full refill');
    console.assert(farmRefillK(200) === 0.05, 'tiny ring floor');
    console.assert(farmRefillK(0) === 0.05, 'zero ring floor');
    console.assert(hasFarmSpawns('flesh') === true, 'flesh has spawns');
    console.assert(hasFarmSpawns('meteor2') === false, 'meteor2 dungeon has no spawn scan');
    const chart = builtinElementChart();
    const mulOf = (atk, def) => {
      const ELS = ['neutral','fire','water','wind','earth','holy','shadow','poison','ghost','undead'];
      const row = chart.chart[atk];
      if (!row) return 1;
      if (row.strong && row.strong.includes(def)) return 1.3;
      if (row.weak && row.weak.includes(def)) return 0.5;
      return 1;
    };
    const ring = bestFarmRing('flesh', { heroLv: 95, mainEl: 'water', mulOf });
    console.assert(ring && ring.perMin > 0, 'best ring positive');
    console.assert(ring && ring.kpm > 0 && ring.expPerKill > 0, 'ring breakdown present');
    const maps = {
      flesh: { name: 'Flesh', minLv: 90, maxLv: 98, mons: [] },
      meteor2: { name: 'Meteor 2', minLv: 66, maxLv: 72, mons: [] },
    };
    const recs = buildMapRecommendations({ maps, monsters: {}, heroLv: 95, elementProfile: [{ element: 'water', dmg: 900 }], chart: chart.chart, known: true, currentMapId: '' });
    const obsRecs = buildMapRecommendations({ maps, monsters: {}, heroLv: 95, elementProfile: [{ element: 'water', dmg: 900 }], chart: chart.chart, known: true, currentMapId: 'flesh', observed: { dps60: 5000, killsPerMinOwn: 40, xpPerMin: 4000, windowMin: 5 } });
    const obsF = obsRecs.find(r => r.id === 'flesh');
    console.assert(obsF && obsF.farm && obsF.farm.source === 'observed' && obsF.farm.perMin === 4000, 'current map uses observed xp/min');
    console.assert(obsF && obsF.farm && Math.abs(obsF.farm.kpm - 40) < 0.001 && obsF.farm.expPerKill === 100, 'current map uses observed kills and exp/kill');
    const obsLow = buildMapRecommendations({ maps, monsters: {}, heroLv: 95, elementProfile: [{ element: 'water', dmg: 900 }], chart: chart.chart, known: true, currentMapId: 'flesh', observed: { dps60: 5000, killsPerMinOwn: 2, xpPerMin: 4000, windowMin: 5 } });
    const obsLowF = obsLow.find(r => r.id === 'flesh');
    console.assert(obsLowF && obsLowF.farm && (obsLowF.farm.source === undefined || obsLowF.farm.source !== 'observed'), 'too few observed kills does not overwrite estimate');
    const obsShort = buildMapRecommendations({ maps, monsters: {}, heroLv: 95, elementProfile: [{ element: 'water', dmg: 900 }], chart: chart.chart, known: true, currentMapId: 'flesh', observed: { dps60: 5000, killsPerMinOwn: 40, xpPerMin: 4000, windowMin: 0.1 } });
    const obsShortF = obsShort.find(r => r.id === 'flesh');
    console.assert(obsShortF && obsShortF.farm && obsShortF.farm.source !== 'observed', 'short window does not overwrite estimate');
    const rf = recs.find(r => r.id === 'flesh');
    const rm = recs.find(r => r.id === 'meteor2');
    console.assert(rf && rf.farm && rf.farm.perMin > 0, 'flesh card gets per-minute exp');
    console.assert(rm && rm.farm === null, 'meteor2 card has no spawn-based estimate');
    console.assert(rm && rm.hasMons === true, 'meteor2 still filled by wiki catalog fallback');
    console.assert(rf.farm.data && String(rf.farm.data.farmVersion||'').length > 0, 'farm estimate carries data version');
    console.assert(rf.farm.data && String(rf.farm.data.at||'').length === 10 && String(rf.farm.data.at).indexOf('-') === 4, 'farm estimate carries snapshot date for stale warning');
    console.assert(rf.farm.element === 'water', 'farm estimate records main element used');
    clearFarmRingCache();
    const mulOf2 = (a,d)=>1;
    const c1 = bestFarmRingCached('flesh',{heroLv:95,mainEl:'water',mulOf:mulOf2});
    const c2 = bestFarmRingCached('flesh',{heroLv:95,mainEl:'water',mulOf:mulOf2});
    console.assert(c1 === c2 && c1 !== null, 'cached ring reused for same level+element');
    const c3 = bestFarmRingCached('flesh',{heroLv:50,mainEl:'water',mulOf:mulOf2});
    console.assert(c3 !== c1, 'different level recomputes');
    console.assert(FARM_DATA_META && FARM_DATA_META.source.includes('wikimer'), 'data meta exported for UI note');
    console.log('FARM-CALC-OK', rf.farm.perMin, rf.farm.kpm, rf.farm.expPerKill, ring.perMin);
  `], { cwd: root, encoding: 'utf8' });
  assert.match(out, /FARM-CALC-OK/);
});

test('maplv card shows per-minute EXP badge when farm estimate exists', () => {
  const panel = read('telemetry/panel.js');
  const css = read('telemetry/panel.css');
  const html = read('telemetry/panel.html');
  const engine = read('telemetry/lib/engine.js');
  assert.match(panel, /maplv-farm/);
  assert.match(panel, /EXP\/นาที/);
  assert.match(panel, /r\.farm\.perMin/);
  assert.match(css, /\.maplv-farm \{/);
  assert.match(panel, /ปรับเทียบจากแมพปัจจุบัน/, 'tooltip/detail must disclose calibration source');
  assert.match(panel, /DPS จริง/, 'tooltip must disclose observed DPS source');
  assert.match(panel, /ไม่ใช่ค่าจากเกม/, 'estimated EXP must say it is not from the game formula');
  assert.match(panel, /EXP\/นาทีจริง/, 'observed card labels real per-minute EXP');
  assert.match(panel, /mapLvFarmNote/, 'panel shows stale-data note element');
  assert.match(html, /id="mapLvFarmNote"/, 'html provides farm note container');
  assert.match(html, /data-mapsort="expmin"/, 'exp/min sort button exists');
  assert.match(panel, /sort === 'expmin'/, 'panel sorts by per-minute exp');
  assert.match(engine, /bestFarmRingCached/, 'engine uses cached ring (no 300ms recompute per summary)');
  assert.doesNotMatch(engine, /bestFarmRing\(id/, 'engine must not call uncached bestFarmRing per map');
});
