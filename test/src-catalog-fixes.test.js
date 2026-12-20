'use strict';



// Regression tests for code-review finding #2 (mapExp(null) untested in game)



// and finding #4 (map catalog sent once, never retried when incomplete):



// - farm-exp-page and telemetry hook must try real game sources when



//   JobFit.mapExp(null, ...) throws or returns a non-finite value.



// - collectMapCatalog must resend only incomplete maps until complete or



//   the bounded send quota is spent, then stop.



const test = require('node:test');



const assert = require('node:assert/strict');



const fs = require('node:fs');



const path = require('node:path');



const vm = require('node:vm');



const root = path.join(__dirname, '..');



const read = name => fs.readFileSync(path.join(root, name), 'utf8');



// ---------- fake DOM plumbing (same protocol as review-fixes.test.js) ----------



class FakeCustomEvent {



  constructor(type, options = {}) {



    this.type = type;



    this.detail = options.detail;



    this.target = null;



  }



}



function loadExpPage(fakeNC) {



  const listeners = new Map();



  const document = {



    addEventListener(type, fn) {



      if (!listeners.has(type)) listeners.set(type, []);



      listeners.get(type).push(fn);



    },



    removeEventListener(type, fn) {



      const list = listeners.get(type) || [];



      const i = list.indexOf(fn);



      if (i >= 0) list.splice(i, 1);



    },



    dispatchEvent(event) {



      if (event.target === null) event.target = document;



      for (const fn of [...(listeners.get(event.type) || [])]) fn(event);



      return true;



    },



    querySelector() { return null; },



  };



  const window = { NC: fakeNC };



  const context = vm.createContext({ document, window, CustomEvent: FakeCustomEvent, console });



  vm.runInContext(read('helper/farm-exp-page.js'), context, { filename: 'farm-exp-page.js' });



  return document;



}



function askMapExp(document, map, level) {



  let response;



  let calls = 0;



  const receive = event => { calls += 1; response = JSON.parse(event.detail); };



  document.addEventListener('nightcamp-helper:farm-spot-result', receive, { once: true });



  try {



    document.dispatchEvent(new FakeCustomEvent('nightcamp-helper:farm-spot', {



      detail: JSON.stringify({ action: 'map-exp', map, level }),



    }));



  } finally {



    document.removeEventListener('nightcamp-helper:farm-spot-result', receive);



  }



  return { response, calls };



}



test('review #2: mapExp falls back to game sources when null throws', () => {



  const game = { tag: 'game-object' };



  const seen = [];



  const fakeNC = {



    game,



    JobFit: {



      mapExp(src, mapId, heroLv) {



        seen.push(src);



        if (src === null) throw new TypeError('cannot read digest of null');



        if (src === game && mapId === 'map-ok' && heroLv === 42) return 7.5;



        return null;



      },



    },



  };



  const document = loadExpPage(fakeNC);



  const { response, calls } = askMapExp(document, 'map-ok', 42);



  assert.equal(calls, 1);



  assert.equal(response, 7.5);



  assert.equal(seen[0], null, 'null is tried first');



  assert.equal(seen[1], game, 'game object is tried second');



});



test('review #2: mapExp falls back when null returns a non-finite value', () => {



  const game = {};



  const fakeNC = {



    game,



    JobFit: {



      mapExp(src, mapId) {



        if (src === null) return NaN;



        if (src === game && mapId === 'map-ok') return 3.25;



        return null;



      },



    },



  };



  const document = loadExpPage(fakeNC);



  const { response } = askMapExp(document, 'map-ok', 10);



  assert.equal(response, 3.25);



});



test('review #2: all sources failing answers null once (no guessed number)', () => {



  const fakeNC = { game: {}, JobFit: { mapExp() { throw new Error('no formula'); } } };



  const document = loadExpPage(fakeNC);



  const { response, calls } = askMapExp(document, 'map-ok', 10);



  assert.equal(response, null);



  assert.equal(calls, 1);



});



// ---------- telemetry main-hook catalog retry ----------



// Extract collectMapCatalog + its helpers from the real hook source and run



// them against a fake NC whose data arrives late, like a slow game load.



function extractCatalogFns(hookSource) {



  const a = hookSource.indexOf('  function mapLvRange(mp) {');



  const c = hookSource.indexOf('  // แคตตาล็อกแมพทั้งหมดสำหรับหน้าแมพLv');



  const d = hookSource.indexOf('  function addJobMeta(patch, jobId) {');



  assert.ok(a > 0 && c > a && d > c, 'catalog helper blocks not found in main-hook.js');



  // mapLvRange..catalog carries normalizeSpawnList + jobFit helpers;



  // catalog comment..addJobMeta carries collectMapCatalog.



  return hookSource.slice(a, c) + '\n' + hookSource.slice(c, d);



}



function makeCatalogEnv() {



  const hook = read('telemetry/main-hook.js');



  const sentMeta = {



    s2: false, skills: new Set(), monsters: new Set(), items: new Set(),



    runes: new Set(), mats: new Set(), maps: new Set(), jobs: new Set(),



    catalog: false, catalogAt: 0, catalogDone: null, catalogSends: 0,



  };



  const state = { now: 1000000, nc: null };



  function nc() { return state.nc; }



  function addMonsterMeta(patch, type) { (patch.monsters ||= {})[type] = { name: type }; }



  const api = {};



  const sandbox = {



    sentMeta, nc, addMonsterMeta,



    Date: class extends Date { static now() { return state.now; } },



  };



  const body = extractCatalogFns(hook) + '\n;globalThis.__api = { collectMapCatalog };';



  vm.runInNewContext(body, sandbox);



  api.collect = sandbox.__api.collectMapCatalog;



  return { sentMeta, state, api };



}



function fakeGameNC(ready) {



  // ready=false simulates the game still loading: no spawns, mapExp unusable.



  return {



    MAPS: {



      'map-a': { name: 'A', lvText: 'Lv 10', camp: false },



      'map-b': { name: 'B', lvText: 'Lv 20', camp: false },



      camp: { name: 'Camp', camp: true },



    },



    game: { tag: 'live-game' },



    JobFit: ready



      ? {



          mapExp(src, id) { return src === null ? 5 : 11; },



          digest(src, id) {



            if (src === null) throw new TypeError('null src');



            return { mons: [{ species: 'wolf', w: 2, lv: [10, 12] }] };



          },



        }



      : {



          mapExp() { throw new Error('formula not ready'); },



          digest() { throw new Error('digest not ready'); },



        },



    mapInfo(id) { return ready ? { mons: [{ type: 'wolf', w: 1, lv: [10, 12] }] } : null; },



  };



}



test('review #4: incomplete catalog is resent after the retry gap, complete maps are skipped', () => {



  const { sentMeta, state, api } = makeCatalogEnv();



  // Round 1: game still loading -> nothing readable, catalog must NOT finish.



  state.nc = fakeGameNC(false);



  const patch1 = {};



  api.collect(patch1, 30);



  assert.equal(sentMeta.catalog, false, 'catalog must stay open while data is incomplete');



  assert.equal(sentMeta.catalogSends, 1);



  assert.ok(patch1.maps['map-a'], 'first pass still sends best-effort rows');



  // Too soon: the retry gate holds it back.



  const patchEarly = {};



  api.collect(patchEarly, 30);



  assert.equal(patchEarly.maps, undefined, 'retry gate blocks early resends');



  // Round 2 (5s later, first-retry gap): game data arrived.



  state.now += 5000;



  state.nc = fakeGameNC(true);



  const patch2 = {};



  api.collect(patch2, 30);



  // null was tried first and RETURNED a finite 5 in the fake, so 5 wins by order;



  // the fallback-to-game-source path is proven by the farm-exp tests above.



  assert.equal(patch2.maps['map-a'].expPct, 1100);



  assert.ok(patch2.maps['map-a'].mons.length > 0);



  assert.ok(patch2.maps['camp'] === undefined, 'camp finished in round 1 is not resent');



  assert.ok(sentMeta.catalogDone.has('map-a') && sentMeta.catalogDone.has('camp'));



  assert.equal(sentMeta.catalog, true, 'catalog finishes once every map is complete');



  // Round 3: finished catalog never sends again.



  state.now += 60000;



  const patch3 = {};



  api.collect(patch3, 30);



  assert.equal(patch3.maps, undefined);



});



test('review #4: catalog stops at the bounded quota even if data never arrives', () => {



  const { sentMeta, state, api } = makeCatalogEnv();



  state.nc = fakeGameNC(false);



  for (let round = 0; round < 10; round++) {



    state.now += 31000; // past the steady retry gap each time



    api.collect({}, 30);



  }



  assert.equal(sentMeta.catalog, true, 'quota reached -> catalog closes');



  assert.ok(sentMeta.catalogSends >= 8, `sends bounded, got ${sentMeta.catalogSends}`);



});



test('fallback monster reader: no guessed map fields — catalog tables carry no map field', () => {



  const { state, api } = makeCatalogEnv();



  state.nc = {



    MAPS: {



      'map-a': { name: 'A', lvText: 'Lv 10', camp: false },



      'map-b': { name: 'B', lvText: 'Lv 20', camp: false },



    },



    game: {},



    MONSTERS: {



      wolf: { name: 'Wolf', element: 'earth', map: 'map-a' },



      bat: { name: 'Bat', element: 'shadow', mapId: 'map-a' },



      slime: { name: 'Slime', element: 'water', spawnMap: 'map-a' },



      ghost: { name: 'Ghost', element: 'ghost', roomMap: 'map-a' },



      boar: { name: 'Boar', element: 'earth', map: 'map-b' },



    },



    JobFit: {



      mapExp() { return 5; },



      digest() { return null; },



    },



    mapInfo() { return null; },



  };



  const patch = {};



  api.collect(patch, 10);



  // Real MONSTERS/SPECIES proven by this codebase carry only name/element/eliteOf.



  // No trusted map field exists, so the fallback must assign nothing — never guess.



  assert.equal((patch.maps['map-a'].mons || []).length, 0, 'fallback must not assign monsters by guessed fields');



  assert.equal((patch.maps['map-b'].mons || []).length, 0, 'wrong-map monsters must not leak into the other map');



  const hook = read('telemetry/main-hook.js');



  assert.doesNotMatch(hook, /meta\.map \|\| meta\.mapId \|\| meta\.spawnMap \|\| meta\.roomMap/);



});



test('fallback monster reader: SPECIES fallback also assigns nothing without a real map field', () => {



  const { state, api } = makeCatalogEnv();



  state.nc = {



    MAPS: { 'map-a': { name: 'A', lvText: 'Lv 10', camp: false } },



    game: {},



    SPECIES: {



      wolf: { element: 'earth', map: 'map-a' },



    },



    JobFit: {



      mapExp() { return 5; },



      digest() { return null; },



    },



    mapInfo() { return null; },



  };



  const patch = {};



  api.collect(patch, 10);



  assert.equal((patch.maps['map-a'].mons || []).length, 0);



});



test('review #2/#4: static contract — hook never calls JobFit with only null', () => {



  const hook = read('telemetry/main-hook.js');



  assert.doesNotMatch(hook, /JobFit\?\.(digest|mapExp)\?\.\(null,/);



  assert.doesNotMatch(hook, /JobFit\.mapExp\(null,/);



  assert.match(hook, /jobFitSources\(NC\)/);



  assert.match(hook, /const args of \[\[src, id, heroLv\]/);
  assert.match(hook, /fn\.apply\(owner, args\)/);



});



