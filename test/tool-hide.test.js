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

test('startup does not open a tool window by itself', () => {
  const bootAt = renderer.indexOf('(async function boot() {');
  assert.ok(bootAt >= 0, 'expected boot()');
  const bootBody = renderer.slice(bootAt, renderer.indexOf('})();', bootAt));
  assert.doesNotMatch(bootBody, /bridge\.openTool\(/);
  assert.doesNotMatch(renderer, /เปิดเทเลเมทรีเป็นหน้าเครื่องมือแรก/);
});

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
  assert.match(main, /opened: Object\.keys\(toolViews\)\.filter\(\(key\) => toolViews\[key\] && toolViews\[key\]\.closedByUser !== true\)/);
});

test('closing all tools is still the way to remove the tab', () => {
  const closeAll = fnBody('closeAllTools');
  assert.match(closeAll, /bridge\.closeTool\(name\)/);
  assert.match(closeAll, /state\.openTools = \[\]/);
  assert.match(renderer, /if \(closeId === 'tools'\) \{\s*closeAllTools\(\);/);
});

test('telemetry closed with X does not count as still open (tab must disappear)', () => {
  const main = fs.readFileSync(path.join(__dirname, '..', 'main.js'), 'utf8');
  // closeToolView keeps telemetry webContents alive for alerts, but marks it closedByUser
  assert.match(main, /entry\.closedByUser = true/);
  // sendWorkspaceState must exclude a user-closed telemetry entry from "opened"
  const wsAt = main.indexOf('function sendWorkspaceState');
  const wsBody = main.slice(wsAt, main.indexOf('\n}', wsAt));
  assert.match(wsBody, /toolViews\[key\] && toolViews\[key\]\.closedByUser !== true/);
  assert.doesNotMatch(wsBody, /toolViews\[key\]\?\.closedByUser !== true/);
  // reopening telemetry clears the marker so the tab can come back
  assert.match(main, /toolViews\[tool\]\.closedByUser = false/);
});

test('empty tool entries do not count as still open (null entry excluded)', () => {
  const main = fs.readFileSync(path.join(__dirname, '..', 'main.js'), 'utf8');
  const wsAt = main.indexOf('function sendWorkspaceState');
  const wsBody = main.slice(wsAt, main.indexOf('\n}', wsAt));
  // A null entry must not count as opened: the filter must require a real entry.
  assert.match(
    wsBody,
    /opened: Object\.keys\(toolViews\)\.filter\(\(key\) => toolViews\[key\] && toolViews\[key\]\.closedByUser !== true\)/,
  );
  assert.doesNotMatch(wsBody, /Boolean\(toolViews\[key\]\?\.closedByUser !== true\)/);
});
