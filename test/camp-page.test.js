'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'helper', 'camp-page.js'), 'utf8');

function loadCampPage({ auto = true, game = true, dur = null, rows = null } = {}) {
  let handler;
  let result = null;
  const document = {
    addEventListener(type, listener) {
      if (type === 'nightcamp-helper:camp') handler = listener;
    },
    dispatchEvent(event) {
      if (event.type === 'nightcamp-helper:camp-result') result = JSON.parse(event.detail);
    },
    querySelector() {
      return null;
    }
  };
  class CustomEvent {
    constructor(type, init = {}) {
      this.type = type;
      this.detail = init.detail;
      this.target = document;
    }
  }
  const autoApi = auto ? {
    set: { hpPot: 0.5, spPot: 0.2, rest: false },
    saves: 0,
    saveSet() {
      this.saves += 1;
    }
  } : null;
  const nc = {};
  if (game) nc.game = { mapId: 'camp', player: dur ? { dur } : {} };
  if (rows) nc.DurUI = { rows: () => rows };
  if (autoApi) nc.Auto = autoApi;
  const window = { NC: nc };
  vm.runInNewContext(source, { window, document, CustomEvent, JSON, Number, Math, String, Object, Array });
  return {
    auto: autoApi,
    send(payload) {
      result = null;
      handler({ target: document, detail: JSON.stringify(payload) });
      return result;
    }
  };
}

test('camp-page auto-lines applies HP/SP lines, rest and saves the game AUTO settings', () => {
  const page = loadCampPage();
  const result = page.send({ action: 'auto-lines', hp: 1, sp: 0.55, rest: true });
  assert.deepEqual(result, { ok: true, hp: 1, sp: 0.55, rest: true });
  assert.equal(page.auto.set.hpPot, 1);
  assert.equal(page.auto.set.spPot, 0.55);
  assert.equal(page.auto.set.rest, true);
  assert.equal(page.auto.saves, 1);
});

test('camp-page auto-lines rejects invalid values without touching AUTO settings', () => {
  const page = loadCampPage();
  const result = page.send({ action: 'auto-lines', hp: 'x', sp: 0.2, rest: true });
  assert.equal(result.ok, false);
  assert.equal(page.auto.set.hpPot, 0.5);
  assert.equal(page.auto.set.spPot, 0.2);
  assert.equal(page.auto.set.rest, false);
  assert.equal(page.auto.saves, 0);
});

test('camp-page state reads the lowest durability from player.dur', () => {
  const page = loadCampPage({ dur: { weapon: 15, armor: 80 } });
  const result = page.send({ action: 'state' });
  assert.equal(result.ok, true);
  assert.equal(result.state.repair.minDur, 15);
});

test('camp-page state reads durability stored as a ratio and in repair rows', () => {
  const ratioPage = loadCampPage({ dur: { weapon: 0.15 } });
  assert.equal(ratioPage.send({ action: 'state' }).state.repair.minDur, 15);

  const rowsPage = loadCampPage({ dur: { weapon: 90 }, rows: [{ pct: 18 }, { pct: 64 }] });
  assert.equal(rowsPage.send({ action: 'state' }).state.repair.minDur, 18);
});

test('camp-page auto-lines reports unsupported game versions', () => {
  const page = loadCampPage({ auto: false });
  const result = page.send({ action: 'auto-lines', hp: 0.5, sp: 0.2, rest: false });
  assert.equal(result.ok, false);
  assert.equal(result.unsupported, true);
});

test('camp-page auto-skills manual saves game AUTO set then sets normal attack only', () => {
  const page = loadCampPage();
  page.auto.set = { skills: true, skillOnly: false, slots: { q: true, e: true, f: true }, keepBuffs: ['mg_memorize'], hpPot: 0.7 };
  const result = page.send({ action: 'auto-skills', mode: 'manual' });
  assert.equal(result.ok, true);
  assert.deepEqual(result.saved, { skills: true, skillOnly: false, slots: { q: true, e: true, f: true }, keepBuffs: ['mg_memorize'] });
  assert.equal(page.auto.set.skills, false);
  assert.equal(page.auto.set.skillOnly, false);
  assert.deepEqual(page.auto.set.slots, { q: false, e: false, f: false });
  assert.deepEqual(page.auto.set.keepBuffs, ['mg_memorize']);
  assert.equal(page.auto.set.hpPot, 0.7);
  assert.equal(page.auto.saves, 1);
});

test('camp-page auto-skills restore returns the saved game AUTO set', () => {
  const page = loadCampPage();
  page.auto.set = { skills: false, skillOnly: false, slots: { q: false }, keepBuffs: [] };
  const saved = { skills: true, skillOnly: true, slots: { q: true, e: false }, keepBuffs: ['fm_seek'] };
  const result = page.send({ action: 'auto-skills', mode: 'restore', saved });
  assert.equal(result.ok, true);
  assert.equal(page.auto.set.skills, true);
  assert.equal(page.auto.set.skillOnly, true);
  assert.deepEqual(page.auto.set.slots, { q: true, e: false });
  assert.deepEqual(page.auto.set.keepBuffs, ['fm_seek']);
  assert.equal(page.auto.saves, 1);
  const bad = page.send({ action: 'auto-skills', mode: 'restore', saved: null });
  assert.equal(bad.ok, false);
  assert.equal(page.auto.saves, 1);
});
