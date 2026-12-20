'use strict';

// Regression tests for the 2026-12-14 code-review findings #1 and #3:
// #1 farm-spot-page must not answer 'map-exp' with null before farm-exp-page
//    answers with the real value (the isolated-world receiver takes the
//    FIRST 'nightcamp-helper:farm-spot-result' only, {once:true}).
// #3 the LowHpWarp handler must close the game-AUTO flag (forced) before it
//    stops AUTO / warps away, because checkFarmNeeds throws before the
//    farmUntilHeavy finally can run on the camp-warp path.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');

// --- fake DOM event plumbing mirroring farmSpotGame's synchronous protocol ---
class FakeCustomEvent {
  constructor(type, options = {}) {
    this.type = type;
    this.detail = options.detail;
    this.target = null;
  }
}

function loadMainWorldPages() {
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
      // snapshot: listeners added mid-dispatch must not fire for this event
      for (const fn of [...(listeners.get(event.type) || [])]) fn(event);
      return true;
    },
    querySelector() { return null; },
  };
  const window = { NC: { JobFit: { mapExp: (_src, mapId, heroLv) => (mapId === 'map-ok' && heroLv === 42 ? 7.5 : null) } } };
  const context = vm.createContext({ document, window, CustomEvent: FakeCustomEvent, console });
  // Bridge order (helper-bridge.js MAIN_FILES): farm-spot-page.js runs FIRST.
  vm.runInContext(read('helper/farm-spot-page.js'), context, { filename: 'farm-spot-page.js' });
  vm.runInContext(read('helper/farm-exp-page.js'), context, { filename: 'farm-exp-page.js' });
  return { document };
}

// Mirrors farmSpotGame in helper/farm.js (once-listener + finally removal).
function farmSpotGame(document, action, spot) {
  let response;
  let calls = 0;
  const receive = event => { calls += 1; response = JSON.parse(event.detail); };
  document.addEventListener('nightcamp-helper:farm-spot-result', receive, { once: true });
  try {
    document.dispatchEvent(new FakeCustomEvent('nightcamp-helper:farm-spot', {
      detail: JSON.stringify({ action, map: spot?.map, x: spot?.x, y: spot?.y, level: spot?.level }),
    }));
  } finally {
    document.removeEventListener('nightcamp-helper:farm-spot-result', receive);
  }
  return { response, calls };
}

test('review #1: map-exp answer comes from farm-exp-page exactly once', () => {
  const { document } = loadMainWorldPages();
  const { response, calls } = farmSpotGame(document, 'map-exp', { map: 'map-ok', level: 42 });
  assert.equal(calls, 1, 'exactly one farm-spot-result must reach the once-listener');
  assert.equal(response, 7.5, 'value must be the game formula result, not the null from farm-spot-page');
});

test('review #1: unknown map in map-exp still answers null once (no guess)', () => {
  const { document } = loadMainWorldPages();
  const { response, calls } = farmSpotGame(document, 'map-exp', { map: 'map-missing', level: 42 });
  assert.equal(calls, 1);
  assert.equal(response, null);
});

test('review #1: farm-spot-page still answers its own actions (read with no game = null once)', () => {
  const { document } = loadMainWorldPages();
  const { response, calls } = farmSpotGame(document, 'read', { map: 'map-ok', x: 1, y: 2 });
  assert.equal(calls, 1);
  assert.equal(response, null); // window.NC.game absent in the fake context
});

test('review #1: static contract — spot page skips map-exp before dispatching any result', () => {
  const spot = read('helper/farm-spot-page.js');
  const guardAt = spot.indexOf("if (request.action === 'map-exp' || request.action === 'map-catalog') return;");
  const dispatchAt = spot.indexOf("document.dispatchEvent(new CustomEvent('nightcamp-helper:farm-spot-result'");
  assert.ok(guardAt > 0, 'map-exp guard missing in farm-spot-page.js');
  assert.ok(dispatchAt > guardAt, 'guard must run before the result dispatch');
  // the exp page remains the only owner of the map-exp formula call
  assert.match(read('helper/farm-exp-page.js'), /if \(request\.action !== 'map-exp' && request\.action !== 'map-catalog'\) return;/);
});

test('review #3: LowHpWarp handler closes the game-AUTO flag (forced) before stop/warp work', () => {
  const loop = read('helper/farm-loop.js');
  const handlerAt = loop.indexOf('if (error instanceof LowHpWarp)');
  assert.ok(handlerAt > 0, 'LowHpWarp handler missing');
  const segment = loop.slice(handlerAt, handlerAt + 900);
  const closeAt = segment.indexOf('reportGameAuto(false, true);');
  const pressAt = segment.indexOf("press(signal, hudAuto(), 'หยุด AUTO ไม่ได้')");
  const warpAt = segment.indexOf('warpToForestCamp(signal');
  assert.ok(closeAt >= 0, 'forced reportGameAuto(false, true) missing in LowHpWarp handler');
  assert.ok(pressAt > closeAt, 'flag must close BEFORE stopping game AUTO');
  assert.ok(warpAt > closeAt, 'flag must close BEFORE the camp warp');
});

test('review #3: closing uses force=true so a lost earlier close message cannot stick', () => {
  const history = read('helper/farm-history.js');
  // reportGameAuto dedupes identical values unless force is passed
  assert.match(history, /if \(next === helperGameAutoReported && !force\) return;/);
  const loop = read('helper/farm-loop.js');
  const handlerAt = loop.indexOf('if (error instanceof LowHpWarp)');
  assert.match(loop.slice(handlerAt, handlerAt + 900), /reportGameAuto\(false, true\);/);
});
