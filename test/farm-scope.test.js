'use strict';

// Scope regression for the farm.js split (steps 1-6):
// the extracted files (farm-data.js .. farm-run.js) are defined at
// bundle top level, OUTSIDE mountNightCampHelper(), in bridge order before
// farm.js. Their functions reference panel locals declared inside the mount
// (travelHealToggle, maps, say, activeSellAt, ...). This test runs the real
// bundle in a vm with a minimal DOM stub, lets mountNightCampHelper() run to
// completion, then calls the extracted functions for real. The mount wrapper
// opens in farm-data.js and its closer + the nightCampLicense.watch(...) call
// sit at the end of farm.js, so every extracted function sees panel locals.
// String-match tests alone cannot
// catch this class of breakage, hence the actual execution here.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const FILES = ['license-gate.js', 'mining-catalog.js', 'mining-vision.js', 'mining-spots.js', 'mining.js',
  'thai-patterns.js', 'farm-data.js', 'farm-maps.js', 'farm-shop.js', 'farm-potions.js',
  'farm-loop.js', 'farm-quest.js', 'farm-mining-mode.js', 'farm-history.js', 'farm-travel.js', 'farm-run.js', 'farm.js'];

function bundleWithProbe() {
  let body = FILES.map(name => `// ---- ${name} ----\n` +
    fs.readFileSync(path.join(__dirname, '..', 'helper', name), 'utf8')).join('\n');
  const retAt = body.indexOf('\n  return (active, code) => {');
  assert.ok(retAt >= 0, 'mount return marker not found');
  const probe = '\n  globalThis.__scopeProbe = { travelHealPoll, activeSellAt, activeLowWarpAt, activeRepairAt, ' +
    'say, rollRunThresholds, depositEmptyOnTab, questEvent, gameUsesThai, mapArea, readNumber, ' +
    'farm, sellMaterials, farmUntilHeavy, restockSettings, purchaseSettings, ' +
    'weight, renderFarmHistory, farmDailyEntry, renderFarmSummary, farmWatchTick, tickFarmDaily, ' +
    'checkAlive, loadMaps, refreshMapCatalog, requestBossTravel, travel, startFarming, ' +
    'waitForPostReviveWarp, warpToForestCamp, startHelper, runHelper, scheduleFarmRestart, testBlocked, dismissStuckWindowsForTest, ' +
    'saveSettings, mapSelect, ' +
    'statusEl: status };\n';
  return body.slice(0, retAt) + probe + body.slice(retAt);
}

function makeEl(tag) {
  const el = {
    tagName: (tag || 'div').toUpperCase(), children: [], dataset: {}, style: { setProperty() {} }, options: [],
    value: '', textContent: '', innerText: '', disabled: false, hidden: false, checked: false, open: false,
    offsetWidth: 420, offsetHeight: 300, offsetLeft: 12, offsetTop: 166,
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    className: '',
    addEventListener() {}, removeEventListener() {}, dispatchEvent: () => true,
    appendChild(c) { el.children.push(c); return c; },
    append(...cs) { for (const c of cs) el.children.push(c); },
    cloneNode: () => makeEl('div'), replaceChildren(...cs) { el.children = cs; }, replaceWith() {},
    querySelector: (sel) => sel === '[data-status-text-value]' ? null : makeEl('div'), querySelectorAll: () => [],
    getBoundingClientRect: () => ({ left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }),
    getClientRects: () => [{}], setAttribute() {}, getAttribute: () => null, removeAttribute() {},
    focus() {}, blur() {}, click() {}, showModal() {}, close() {}, closest: () => null, contains: () => false,
    attachShadow() { return makeEl('shadowroot'); },
  };
  return el;
}

function runBundle() {
  const body = makeEl('body');
  const documentStub = {
    createElement: t => makeEl(t),
    createTextNode: t => ({ textContent: t, nodeType: 3 }),
    createDocumentFragment: () => makeEl('fragment'),
    createComment: t => ({ data: t }),
    elementFromPoint: () => null,
    head: makeEl('head'), body,
    documentElement: { lang: '', dataset: {}, classList: { add() {}, remove() {}, toggle() {}, contains: () => false } },
    activeElement: null,
    querySelector: () => null, querySelectorAll: () => [],
    addEventListener() {}, removeEventListener() {}, dispatchEvent: () => true,
  };
  const storage = new Map();
  const sandbox = {
    console, performance, Promise, Math, JSON, Object, Array, Map, Set, Symbol, Error, TypeError, RangeError,
    Number, String, Boolean, RegExp, Date,
    setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
    document: documentStub, AbortController,
    localStorage: {
      getItem: k => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => storage.set(k, String(v)), removeItem: k => storage.delete(k),
    },
    getComputedStyle: () => ({ visibility: 'visible' }),
    CustomEvent: class { constructor(t, o) { this.type = t; Object.assign(this, o); } },
    KeyboardEvent: class { constructor(t, o) { this.type = t; Object.assign(this, o); } },
    Audio: class { play() {} },
    fetch: async () => ({ ok: false, json: async () => null, text: async () => '' }),
    chrome: {
      runtime: { getURL: n => 'nightcamp://assets/' + n, getManifest: () => ({ version: 'test' }), sendMessage: async () => ({ active: true }) },
      storage: { local: { get: async () => ({}), set: async () => {}, remove: async () => {} } },
    },
    addEventListener() {}, removeEventListener() {},
    innerWidth: 1280, innerHeight: 800,
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    requestAnimationFrame: () => 0, cancelAnimationFrame() {},
    navigator: { userAgent: '' },
    Option: function (t, v) { return { text: t, value: v, textContent: t }; },
    Image: class { constructor() { this.src = ''; } },
    HTMLElement: class {}, Element: class {}, Node: class {},
    location: { href: 'https://play.nightcamp.app/' },
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.self = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(bundleWithProbe(), sandbox, { filename: 'bundle.js' });
  return { sandbox, body, storage };
}

test('bundle mounts and extracted functions see panel locals (scope step 1-6)', () => {
  const { sandbox, body } = runBundle();
  const probe = sandbox.__scopeProbe;
  assert.ok(probe, 'mountNightCampHelper() must run to completion and expose the probe');
  // A real mount failure would leave an error box as a body child.
  assert.ok(!body.children.some(c => String(c.textContent || '').startsWith('MR.Camp error:')),
    'mount must not render the error box');

  // farm-shop.js: travelHealPoll reads travelHealToggle + walkingToDestination + currentZone()
  assert.equal(typeof probe.travelHealPoll, 'function');
  probe.travelHealPoll(() => {})();

  // farm-potions.js: readNumber is pure; active* read runThresholds/sellAt panel locals
  assert.equal(probe.readNumber('1,234'), 1234);
  assert.equal(typeof probe.activeSellAt(), 'number');
  assert.equal(typeof probe.activeLowWarpAt(), 'number');
  assert.equal(typeof probe.activeRepairAt(), 'number');
  probe.rollRunThresholds();
  assert.equal(typeof probe.activeSellAt(), 'number');

  // farm-shop.js helpers run against the (empty) game DOM without ReferenceError
  assert.equal(probe.depositEmptyOnTab('วัสดุ'), null);
  assert.equal(probe.depositEmptyOnTab('อุปกรณ์'), null);

  // farm-quest.js: questEvent -> storyStep -> visible() (DOM stub: no game UI)
  assert.equal(probe.questEvent(), null);
  assert.equal(probe.gameUsesThai(), false);

  // farm-mining-mode.js: mapArea is pure text handling
  assert.equal(probe.mapArea({ querySelector: () => ({ textContent: 'Currently at Forest' }) }), 'Forest');

  // farm-loop.js entry points exist as functions (not invoked: they drive the real game)
  assert.equal(typeof probe.farm, 'function');
  assert.equal(typeof probe.sellMaterials, 'function');
  assert.equal(typeof probe.farmUntilHeavy, 'function');
  assert.equal(typeof probe.say, 'function');
  probe.say('ทดสอบ scope');
  assert.equal(probe.statusEl.textContent, 'ทดสอบ scope');
  assert.equal(probe.statusEl.dataset.statusState, 'ready');

  // panel state created inside the mount is visible to extracted farm-loop code
  assert.equal(probe.restockSettings.length, 2);
  assert.equal(probe.purchaseSettings.length, 2);
});

test('saveSettings is reachable after mount and persists the selected farm map', () => {
  const { sandbox, storage } = runBundle();
  const probe = sandbox.__scopeProbe;
  assert.ok(probe, 'probe exposed');
  assert.equal(typeof probe.saveSettings, 'function');
  assert.ok(probe.mapSelect, 'mapSelect exposed');
  probe.mapSelect.value = 'Pumpkin Patch';
  probe.saveSettings();
  const saved = JSON.parse(storage.get('nightcamp-farm-helper-settings-v1'));
  assert.equal(saved.map, 'Pumpkin Patch');
});

test('step 6 entry points run against the stub DOM without ReferenceError (steps 1-6)', async () => {
  const { sandbox } = runBundle();
  const probe = sandbox.__scopeProbe;
  assert.ok(probe, 'probe exposed');
  // farm-history.js: readers over the empty game DOM (panel locals: historyList etc.)
  assert.equal(probe.weight(), null);
  assert.equal(probe.farmDailyEntry('2099-01-01').day, '2099-01-01');
  probe.renderFarmHistory();
  probe.renderFarmSummary();
  probe.tickFarmDaily('ทดสอบ scope');
  probe.farmWatchTick();
  // farm-travel.js guards
  probe.checkAlive();
  probe.refreshMapCatalog();
  assert.equal(probe.requestBossTravel(null), undefined);
  assert.equal(probe.requestBossTravel({ source: 'not-telemetry' }), undefined);
  // loadMaps proceeds past its guard, then the aborted signal stops it in waitFor.
  await probe.loadMaps({ aborted: true });
  await assert.rejects(() => probe.waitForPostReviveWarp({ aborted: true }, 0), /หยุดแล้ว/);
  await assert.rejects(() => probe.warpToForestCamp({ aborted: true }), /หยุดแล้ว|aborted|หยุด/);
  await assert.rejects(() => probe.travel({ aborted: true }, '', null, null, null));
  await assert.rejects(() => probe.startFarming({ aborted: true }, null, null));
  // farm-run.js: entry points that are safe/idle on the stub
  probe.testBlocked();
  probe.scheduleFarmRestart({ failed: false, aborted: true, stoppedByHelper: false, userStopped: true });
  // runHelper with an idle action: exercises startButton/loadButton/modeSelect/mapSelect
  // disables + say + finally-block resets (all panel locals) without driving the game.
  const ctrl = new AbortController();
  await probe.runHelper(ctrl, async () => 'จบงานจำลอง');
  await probe.dismissStuckWindowsForTest({ aborted: true });
});

test('mount wrapper opens in farm-data.js and closes in farm.js (bundle structure)', () => {
  const data = fs.readFileSync(path.join(__dirname, '..', 'helper', 'farm-data.js'), 'utf8');
  const farm = fs.readFileSync(path.join(__dirname, '..', 'helper', 'farm.js'), 'utf8');
  assert.match(data, /^function mountNightCampHelper\(\) \{\r?\n  'use strict';/m);
  assert.doesNotMatch(farm, /function mountNightCampHelper\(\) \{/);
  // the license watch call must run AFTER the mount body closes, at bundle top level —
  // i.e. in the last lines of farm.js, not inside the mount.
  const watchAt = farm.indexOf('nightCampLicense.watch(mountNightCampHelper())');
  const returnAt = farm.indexOf('return (active, code) => {');
  assert.ok(watchAt > returnAt, 'watch() call must come after the mount return handler');
  assert.ok(farm.trimEnd().endsWith('}'));
});
