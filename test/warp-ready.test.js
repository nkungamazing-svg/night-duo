'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const spotSource = fs.readFileSync(path.join(root, 'helper', 'farm-spot-page.js'), 'utf8')
  .replace(/\r\n/g, '\n');
// อ่านไฟล์ฟาร์มตามลำดับ bridge (รวมทุกไฟล์ที่เกี่ยวงานฟาร์ม) ให้ข้อความตรงกับที่รันจริงในเกม
const readFarmSource = () => ['thai-patterns.js', 'farm-data.js', 'farm-maps.js', 'farm-shop.js', 'farm-potions.js', 'farm-loop.js', 'farm-quest.js', 'farm-mining-mode.js', 'farm-history.js', 'farm-travel.js', 'farm-run.js', 'farm.js']
  .map(name => fs.readFileSync(path.join(__dirname, '..', 'helper', name), 'utf8')).join('\n')
  .replace(/\r\n/g, '\n');

const farmSource = readFarmSource();

// Run the real spot page and ask warp-ready directly.
function warpReady(game, extraNc = {}) {
  const listeners = {};
  const doc = {
    addEventListener(type, fn) { listeners[type] = fn; },
    dispatchEvent(event) { this.result = event; }
  };
  const sandbox = {
    document: doc,
    CustomEvent: class {
      constructor(type, options = {}) { this.type = type; this.detail = options.detail; }
    },
    Map, Number, Boolean, JSON
  };
  sandbox.window = { NC: { game, ...extraNc } };
  vm.createContext(sandbox);
  vm.runInContext(spotSource, sandbox);
  listeners['nightcamp-helper:farm-spot']({
    target: doc,
    detail: JSON.stringify({ action: 'warp-ready' })
  });
  return JSON.parse(doc.result.detail);
}

const alive = (overrides = {}) => ({
  world: {}, warping: false, hold: false, mapId: 'camp',
  player: { dead: 0, x: 120, y: 240 }, ...overrides
});

test('warp-ready does not depend on OnlineWorld.ready', () => {
  // Real case: revived at camp, ready flag stuck false, snapshot still the old map.
  assert.equal(warpReady(alive(), {
    OnlineWorld: { ready: false, snap: { mapId: 'old', self: { dead: 1, hp: 0 } } },
    Online: { enabled: false }
  }), true);
  // Real code in this branch must not read OnlineWorld/snap (comments may name it).
  const branch = spotSource.slice(
    spotSource.indexOf("request.action === 'warp-ready'"),
    spotSource.indexOf("request.action === 'boss'"));
  assert.doesNotMatch(branch.replace(/\/\/.*$/gm, ''), /OnlineWorld|\.snap\b|Online\?\.enabled/);
});

test('warp-ready is false when the game really cannot warp', () => {
  assert.equal(warpReady(alive({ warping: true })), false);
  assert.equal(warpReady(alive({ hold: true })), false);
  assert.equal(warpReady(alive({ world: null })), false);
  assert.equal(warpReady(alive({ player: { dead: 1, x: 1, y: 2 } })), false);
  assert.equal(warpReady(alive({ player: { dead: 0, x: NaN, y: 2 } })), false);
  assert.equal(warpReady(undefined), false);
});

test('post-revive wait continues from camp after timeout, otherwise rethrows', () => {
  const fn = farmSource.slice(
    farmSource.indexOf('async function waitForPostReviveWarp'),
    farmSource.indexOf('async function confirmFarmWarp'));
  assert.match(fn, /const readyAt = Math\.max\(\(revivedAt \?\? 0\) \+ postReviveWarpSettleMs, lastHelperWarpAt \+ helperWarpCooldownMs\);/);
  assert.match(fn, /const ready = \(\) => performance\.now\(\) >= readyAt && farmSpotGame\('warp-ready'\) !== false;/);
  assert.match(fn, /await waitFor\(signal, ready, 6000,/);
  assert.match(fn, /const alive = !\(returnToCamp\(\)\) && healthRatio\(\{ hudOnly: true \}\) !== 0;/);
  assert.match(fn, /if \(!\(error instanceof GameWaitTimeout\) \|\| !alive \|\| !atForestCampNow\(\)\) throw error;/);
  assert.ok(fn.indexOf('await waitFor(signal, ready, 6000') < fn.indexOf('const alive ='),
    'fallback must run only after the wait times out');
});
