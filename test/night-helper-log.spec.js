'use strict';

// Night Mode MR.Camp card: the header chips must wrap instead of overflowing
// the card, and the history must show only the latest 3 log lines.
// (The user reported the card overflows in Night Mode.)

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const css = fs.readFileSync(path.join(root, 'styles.css'), 'utf8').replace(/\r\n/g, '\n');
const renderer = fs.readFileSync(path.join(root, 'renderer.js'), 'utf8').replace(/\r\n/g, '\n');
const main = fs.readFileSync(path.join(root, 'main.js'), 'utf8').replace(/\r\n/g, '\n');

function block(selector) {
  const start = css.indexOf(selector + ' {');
  assert.ok(start >= 0, `CSS block not found: ${selector}`);
  const open = css.indexOf('{', start);
  const close = css.indexOf('}', open);
  return css.slice(open + 1, close);
}

test('night helper header wraps chips instead of overflowing one row', () => {
  const head = block('.night-helper-head');
  assert.match(head, /flex-wrap:\s*wrap;/, 'MR.Camp header must wrap');
  assert.doesNotMatch(head, /justify-content:\s*space-between/, 'old single-row spread removed');
  const chip = block('.night-helper-head span');
  assert.match(chip, /white-space:\s*nowrap;/, 'chip text stays on one line');
  const name = block('.night-helper-head strong');
  assert.match(name, /margin-right:\s*auto;/, 'name pushes chips to the right, rest wraps below');
});

test('night mode no longer hides the MR.Camp history list', () => {
  assert.doesNotMatch(css, /body\.night-mode \.night-helper-history\s*\{[^}]*display:\s*none/);
  // the options box and note stay hidden in Night Mode (unchanged behaviour)
  assert.match(css, /body\.night-mode \.night-options,\s*\nbody\.night-mode \.night-card > \.night-note \{\s*\n\s*display: none !important;/);
});

test('history rows are single truncated lines with a fixed time column', () => {
  const list = block('.night-helper-history');
  assert.doesNotMatch(list, /max-height:/, 'no scroll box that grows the card');
  assert.doesNotMatch(list, /overflow-y:\s*auto/, 'history is not a scrolling box anymore');
  const row = block('.night-helper-history li');
  assert.match(row, /display:\s*flex;/, 'row is time + text on one line');
  assert.match(row, /min-width:\s*0;/, 'row can shrink inside the card');
  const textCell = block('.night-helper-history li > span');
  assert.match(textCell, /text-overflow:\s*ellipsis;/, 'long log text truncates');
  assert.match(textCell, /white-space:\s*nowrap;/, 'log text stays on one line');
  const debugText = block('.night-helper-debug [data-night-helper-debug-text]');
  assert.match(debugText, /text-overflow:\s*ellipsis;/, 'latest-debug line truncates too');
});

test('Night Mode shows two log lines while snapshots retain at most three', () => {
  assert.match(renderer, /history\.slice\(0, 2\)/, 'Night Mode card renders the newest 2 entries');
  assert.doesNotMatch(renderer, /history\.slice\(0, 8\)/, 'old 8-entry render removed');
  assert.match(main, /slot\.helperHistory\.slice\(0, 3\)/, 'snapshot only carries the 3 shown lines');
  // full text remains available on hover so truncation loses nothing
  assert.match(renderer, /text\.title = String\(entry && entry\.message \|\| ''\);/);
});
