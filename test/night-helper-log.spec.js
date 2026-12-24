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
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // แบบเดี่ยว `.sel { ... }` หรือแบบรวม selector ที่มี `.sel, ... { ... }`
  const match = css.match(new RegExp(escaped + '\\s*\\{([^}]*)\\}'))
    || css.match(new RegExp(escaped + '\\s*,[^{}]*\\{([^}]*)\\}'));
  assert.ok(match, `CSS block not found: ${selector}`);
  return match[1];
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

test('history rows and identity line wrap instead of overflowing', () => {
  const list = block('.night-helper-history');
  assert.doesNotMatch(list, /max-height:/, 'no scroll box that grows the card');
  assert.doesNotMatch(list, /overflow-y:\s*auto/, 'history is not a scrolling box anymore');
  const row = block('.night-helper-history li');
  assert.match(row, /display:\s*flex;/, 'row is time + text');
  assert.match(row, /min-width:\s*0;/, 'row can shrink inside the card');
  const textCell = block('.night-helper-history li > span');
  assert.doesNotMatch(textCell, /text-overflow:\s*ellipsis;/, 'log text is not cut off');
  assert.doesNotMatch(textCell, /white-space:\s*nowrap;/, 'log text may wrap to next line');
  assert.match(textCell, /overflow-wrap:\s*anywhere;/, 'long words break inside the card');
  const debugText = block('.night-helper-debug [data-night-helper-debug-text]');
  assert.doesNotMatch(debugText, /text-overflow:\s*ellipsis;/, 'latest-debug line is not cut off');
  assert.match(debugText, /overflow-wrap:\s*anywhere;/, 'latest-debug line wraps inside the card');
  const statsHead = block('.night-stats-head');
  assert.doesNotMatch(statsHead, /text-overflow:\s*ellipsis;/, 'identity line is not cut off');
  assert.doesNotMatch(statsHead, /white-space:\s*nowrap;/, 'identity line may wrap');
  assert.match(statsHead, /overflow-wrap:\s*anywhere;/, 'identity line breaks inside the card');
});

test('Night Mode shows two log lines while snapshots retain at most three', () => {
  assert.match(renderer, /history\.slice\(0, 2\)/, 'Night Mode card renders the newest 2 entries');
  assert.doesNotMatch(renderer, /history\.slice\(0, 8\)/, 'old 8-entry render removed');
  assert.match(main, /slot\.helperHistory\.slice\(0, 3\)/, 'snapshot only carries the 3 shown lines');
  // full text remains available on hover
  assert.match(renderer, /text\.title = String\(entry && entry\.message \|\| ''\);/);
});
