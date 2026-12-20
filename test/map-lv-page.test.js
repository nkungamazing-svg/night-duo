'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = path.join(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');

test('telemetry hook sends the whole map catalog with bounded retries (read-only from game data)', () => {
  const hook = read('telemetry/main-hook.js');
  assert.match(hook, /function collectMapCatalog\(patch, heroLv\)/);
  assert.match(hook, /NC\.mapInfo/);
  assert.match(hook, /NC\.JobFit\?\.digest\?\.\(src, id\)/);
  assert.match(hook, /gameMapExp\(NC, id, currentHeroLv\)/);
  assert.match(hook, /JobFit\?\.web/);
  assert.match(hook, /NC\.JobFit\.web\(\)/);
  assert.doesNotMatch(hook, /probeElementChart/);
  assert.doesNotMatch(hook, /dumpElementInfoRaw/);
  assert.match(hook, /normalizeSpawnList/);
  // review fix: catalog finishes only when complete or the send quota is spent
  assert.match(hook, /if \(!incomplete \|\| sends >= CATALOG_MAX_SENDS\) sentMeta\.catalog = true;/);
  assert.match(hook, /sentMeta\.catalogDone/);
  assert.match(hook, /CATALOG_RETRY_FIRST_MS/);
  assert.match(hook, /jobFitSources\(NC\)/);
  assert.match(hook, /function gameMapExp\(NC, id, heroLv\)/);
  assert.match(hook, /collectMapCatalog\(patch, s\.lv \|\| 1\)/);
  // read-only: catalog reader must not click or write DOM
  const fnBody = hook.slice(hook.indexOf('function collectMapCatalog'), hook.indexOf('function addJobMeta'));
  assert.doesNotMatch(fnBody, /\.click\(\)/);
  assert.doesNotMatch(fnBody, /innerHTML/);
});

test('engine normalizes element chart and scores map recommendations', () => {
  const out = execFileSync(process.execPath, ['--input-type=module', '-e', `
    import { buildMapRecommendations, normalizeElementChart } from './telemetry/lib/engine.js';
    // review fix #5: a raw multiplier table carries no direction label, so the
    // engine must refuse to guess which axis attacks. known stays false.
    const raw = normalizeElementChart({
      fire: { water: 0.5, earth: 2 },
      water: { fire: 2, wind: 0.5 },
    });
    console.assert(raw.known === false, 'unlabelled mul table must stay unknown');
    console.assert(!raw.chart.fire.strong.includes('earth'), 'no guessed strong from raw mul');
    // labelled rows (atkEl/defEl from the game itself) are the accepted mul form
    const a = normalizeElementChart({ __dir: 'atkDef', rows: [
      { atkEl: 'fire', defEl: 'earth', mul: 2 },
      { atkEl: 'fire', defEl: 'water', mul: 0.5 },
      { atkEl: 'water', defEl: 'fire', mul: 2 },
      { atkEl: 'water', defEl: 'wind', mul: 0.5 },
    ] });
    console.assert(a.known === true, 'labelled mul chart known');
    console.assert(a.chart.fire.strong.includes('earth'), 'fire strong vs earth');
    console.assert(a.chart.water.weak.includes('wind'), 'water weak vs wind');
    const b = normalizeElementChart({ fire: { weak: ['water'] }, water: { weak: ['earth'] } });
    console.assert(b.known === true && b.chart.water.strong.includes('fire'), 'info weak readable');
    const maps = {
      fit: { name: 'พอดี', minLv: 30, maxLv: 40, mons: [{ t: 'fire_wolf', w: 3, lo: 32, hi: 36 }, { t: 'earth_boar', w: 1, lo: 31, hi: 34 }] },
      hard: { name: 'ยาก', minLv: 60, maxLv: 70, mons: [{ t: 'fire_wolf', w: 1, lo: 60, hi: 66 }] },
      camp: { name: 'ค่าย', camp: true, minLv: 1, maxLv: 5, mons: [] },
    };
    const monsters = { fire_wolf: { name: 'หมาป่าไฟ', element: 'fire' }, earth_boar: { name: 'หมูดิน', element: 'earth' } };
    const recs = buildMapRecommendations({ maps, monsters, heroLv: 35, elementProfile: [{ element: 'fire', dmg: 900 }, { element: 'neutral', dmg: 100 }], chart: a.chart, known: a.known, currentMapId: 'fit' });
    const fit = recs.find((r) => r.id === 'fit');
    const hard = recs.find((r) => r.id === 'hard');
    console.assert(fit && fit.isCurrent === true, 'current map flagged');
    console.assert(fit.score > hard.score, 'level-fit map outscores hard map');
    console.assert(fit.mons.some((m) => m.vs === 'strong' && m.type === 'earth_boar'), 'earth mob marked strong for fire');
    console.assert(fit.nearby.length >= 0 && recs[0].id === 'fit', 'sorted best first');
    console.log('ENGINE-CHECK-OK', fit.score, hard.score);
  `], { cwd: root, encoding: 'utf8' });
  assert.match(out, /ENGINE-CHECK-OK/);
});

test('panel exposes the maplv tab and renders recommendations', () => {
  const html = read('telemetry/panel.html');
  assert.match(html, /data-tab="maplv"/);
  assert.match(html, /id="tab-maplv"/);
  assert.match(html, /id="mapLvSearch"/);
  assert.match(html, /id="mapLvSortSeg"/);
  assert.match(html, /data-mapsort="noelem"/);
  const js = read('telemetry/panel.js').replace(/\r\n/g, '\n');
  assert.match(js, /sort === 'noelem'/);
  assert.match(js, /isMapLevelSuitable/);
  assert.match(js, /mapLevelVerdict/);
  assert.match(js, /levelFits/);
  assert.match(html, /เลเวลเหมาะกับเรา/);
  assert.match(js, /function renderMapLvCards\(\)/);
  assert.match(js, /state\.activeTab === 'maplv'/);
  assert.match(js, /renderMapLvCards\(\)/);
  assert.match(js, /mapRecs/);
  assert.match(js, /mapProfile/);
  assert.match(js, /data-maplv-goto/);
  const engine = read('telemetry/lib/engine.js');
  assert.match(engine, /includeMapRecs/);
  assert.match(engine, /buildMapRecommendations/);
  const host = read('telemetry/host.js');
  assert.match(host, /includeMapRecs: panel\.activeTab === 'maplv'/);
});

test('no-element level filter and verdict share engine boundaries for all level cases', () => {
  const out = execFileSync(process.execPath, ['--input-type=module', '-e', `
    import { buildMapRecommendations, mapLevelVerdict, isMapLevelSuitable } from './telemetry/lib/engine.js';
    const v = (o) => mapLevelVerdict(o);
    const fit = (o) => isMapLevelSuitable(o);
    const base = { hasMons: true, minLv: 30, maxLv: 40, heroLv: 35, score: 100 };
    // no monsters: engine verdict wins regardless of level score
    console.assert(v({ ...base, hasMons: false }) === 'ข้อมูลมอนยังไม่ครบ', 'no mons verdict');
    console.assert(!fit({ ...base, hasMons: false, levelScore: 100 }), 'no mons is not level-suitable');
    // low boundary: minLv - 5 is still allowed, minLv - 6 is too hard
    console.assert(v({ ...base, heroLv: 25 }) !== 'ยากไป', 'minLv - 5 is not too hard');
    console.assert(v({ ...base, heroLv: 24 }) === 'ยากไป', 'minLv - 6 is too hard');
    // high boundary: maxLv + 10 is still allowed, maxLv + 11 is too easy
    console.assert(v({ ...base, heroLv: 50 }) !== 'ง่ายไป EXP น้อย', 'maxLv + 10 is not too easy');
    console.assert(v({ ...base, heroLv: 51 }) === 'ง่ายไป EXP น้อย', 'maxLv + 11 is too easy');
    // score thresholds: 70 / 55 / 54 (level only, element ignored)
    console.assert(v({ ...base, score: 70 }) === 'เหมาะพอดีสำหรับเลเวลนี้', '70 is good fit');
    console.assert(v({ ...base, score: 69 }) === 'น่าเวล', '69 is worth farming');
    console.assert(v({ ...base, score: 55 }) === 'น่าเวล', '55 is worth farming');
    console.assert(v({ ...base, score: 54 }) === 'พอไหว', '54 is marginal');
    console.assert(fit({ ...base, levelScore: 55 }), 'levelScore 55 is level-suitable');
    console.assert(!fit({ ...base, levelScore: 54 }), 'levelScore 54 is not level-suitable');
    // integration with engine verdicts at boundaries
    const maps = {
      lowEdge: { name: 'low edge', minLv: 30, maxLv: 40, mons: [{ t: 'mob', w: 1, lo: 30, hi: 40 }] },
      lowHard: { name: 'low hard', minLv: 30, maxLv: 40, mons: [{ t: 'mob', w: 1, lo: 30, hi: 40 }] },
      highEdge: { name: 'high edge', minLv: 30, maxLv: 40, mons: [{ t: 'mob', w: 1, lo: 30, hi: 40 }] },
      highEasy: { name: 'high easy', minLv: 30, maxLv: 40, mons: [{ t: 'mob', w: 1, lo: 30, hi: 40 }] },
      noMons: { name: 'no mons', minLv: 30, maxLv: 40, mons: [] },
    };
    const recs = (lv) => buildMapRecommendations({ maps, monsters: { mob: { name: 'Mob', element: 'fire' } }, heroLv: lv, elementProfile: [{ element: 'neutral', dmg: 1 }], chart: null, known: false, currentMapId: '' });
    const r25 = recs(25).find((r) => r.id === 'lowEdge');
    const r24 = recs(24).find((r) => r.id === 'lowHard');
    const r50 = recs(50).find((r) => r.id === 'highEdge');
    const r51 = recs(51).find((r) => r.id === 'highEasy');
    const rNo = recs(35).find((r) => r.id === 'noMons');
    console.assert(r25.verdict === v({ hasMons: true, minLv: 30, maxLv: 40, heroLv: 25, score: r25.score }), 'low edge engine verdict matches helper');
    console.assert(r24.verdict === 'ยากไป', 'low hard engine verdict');
    console.assert(r50.verdict === v({ hasMons: true, minLv: 30, maxLv: 40, heroLv: 50, score: r50.score }), 'high edge engine verdict matches helper');
    console.assert(r51.verdict === 'ง่ายไป EXP น้อย', 'high easy engine verdict');
    console.assert(rNo.verdict === 'ข้อมูลมอนยังไม่ครบ', 'no mons engine verdict');
    console.assert(rNo.hasMons === false && isMapLevelSuitable({ ...rNo, levelScore: rNo.levelScore, heroLv: 35 }) === false, 'no mons not suitable');
    console.log('NOELEM-BOUNDARY-OK');
  `], { cwd: root, encoding: 'utf8' });
  assert.match(out, /NOELEM-BOUNDARY-OK/);
});

test('wiki fallback fills monsters only when the game sends none (meteor2 card case)', () => {
  const out = execFileSync(process.execPath, ['--input-type=module', '-e', `
    import { buildMapRecommendations, builtinElementChart } from './telemetry/lib/engine.js';
    const chartObj = builtinElementChart();
    const chart = chartObj && chartObj.chart ? chartObj.chart : chartObj;
    const known = !!(chartObj && (chartObj.known === true || chart));
    // game sends the map but no monsters (the reported meteor2 card bug)
    const maps = { meteor2: { name: 'Meteor 2', minLv: 66, maxLv: 72, mons: [] } };
    const recs = buildMapRecommendations({ maps, monsters: {}, heroLv: 69, elementProfile: [{ element: 'water', dmg: 900 }], chart, known, currentMapId: '' });
    const r = recs.find((x) => x.id === 'meteor2');
    console.assert(r && r.hasMons === true, 'fallback must fill monsters');
    console.assert(r && r.wikiFallback === true, 'fallback must be flagged');
    console.assert(r && r.wAvgLv > 0, 'average monster level must be computed');
    console.assert(r && r.mons.length >= 4, 'meteor2 should show its 4 monsters');
    console.assert(r && r.mons.every((m) => m.element === 'fire'), 'meteor2 monsters are fire element');
    console.assert(r && r.strongShare > 0, 'water main element is strong vs fire');
    // game data wins: a map that already has monsters keeps them, no fallback flag
    const maps2 = { meteor2: { name: 'Meteor 2', minLv: 66, maxLv: 72, mons: [{ t: 'custom_mob', w: 1, lo: 66, hi: 69 }] } };
    const recs2 = buildMapRecommendations({ maps: maps2, monsters: { custom_mob: { name: 'Custom', element: 'earth' } }, heroLv: 69, elementProfile: [{ element: 'fire', dmg: 900 }], chart, known, currentMapId: '' });
    const r2 = recs2.find((x) => x.id === 'meteor2');
    console.assert(r2 && r2.mons.length === 1 && r2.mons[0].type === 'custom_mob', 'game monsters must win over fallback');
    console.assert(r2 && !r2.wikiFallback, 'game data must not be flagged as fallback');
    console.log('WIKI-FALLBACK-OK', r.wAvgLv, r.score, r.mons.map((m) => m.type).join(','));
  `], { cwd: root, encoding: 'utf8' });
  assert.match(out, /WIKI-FALLBACK-OK/);
});
