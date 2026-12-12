'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const renderer = fs.readFileSync(path.join(__dirname, '..', 'renderer.js'), 'utf8');

function fnBody(name) {
  const start = renderer.indexOf(`function ${name}(`);
  assert.ok(start >= 0, `missing ${name}`);
  const next = renderer.indexOf('\nfunction ', start + 1);
  return next > start ? renderer.slice(start, next) : renderer.slice(start);
}

test('hiding a tool window keeps the tools tab and the selected tool', () => {
  const setToolOpen = fnBody('setToolOpen');
  assert.doesNotMatch(setToolOpen, /selectedTool\s*=\s*null/);
  assert.match(setToolOpen, /bridge\.setToolVisible\(name, Boolean\(open\)\)/);
  assert.doesNotMatch(setToolOpen, /bridge\.closeTool\(/);
});

test('the tools tab renders while a hidden tool is still open', () => {
  assert.match(fnBody('renderWorkspaceTabs'), /state\.openTools\.some\(\(name\) => TOOL_KEYS\.includes\(name\)\)/);
  // Main keeps a hidden tool in `opened`, so the saved tab survives a restart too.
  const main = fs.readFileSync(path.join(__dirname, '..', 'main.js'), 'utf8');
  assert.match(main, /opened: Object\.keys\(toolViews\)\.filter\(\(key\) => Boolean\(toolViews\[key\]\)\)/);
});

test('closing all tools is still the way to remove the tab', () => {
  const closeAll = fnBody('closeAllTools');
  assert.match(closeAll, /bridge\.closeTool\(name\)/);
  assert.match(closeAll, /state\.openTools = \[\]/);
  assert.match(renderer, /if \(closeId === 'tools'\) \{\s*closeAllTools\(\);/);
});
