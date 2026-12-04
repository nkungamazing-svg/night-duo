'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { THEME_PRESETS, DEFAULT_THEME, isThemeName, themeScript } = require('../lib/theme');

test('theme presets have unique ids and a default', () => {
  const ids = THEME_PRESETS.map((preset) => preset.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(ids.includes(DEFAULT_THEME));
  assert.equal(THEME_PRESETS.length, 5);
});

test('themeScript sets accent and gold variables from the preset', () => {
  const preset = THEME_PRESETS.find((item) => item.id === 'emerald');
  const script = themeScript('emerald');

  assert.match(script, new RegExp(`--accent', "${preset.accent}"`));
  assert.match(script, new RegExp(`--gold', "${preset.accent}"`));
  assert.match(script, new RegExp(`--gold-rgb', "${preset.accentRgb}"`));
  assert.match(script, /dataset\.theme = "emerald"/);
});

test('unknown theme falls back to the default preset', () => {
  assert.equal(isThemeName('nope'), false);
  assert.match(themeScript('nope'), new RegExp(`dataset\\.theme = "${DEFAULT_THEME}"`));
});
