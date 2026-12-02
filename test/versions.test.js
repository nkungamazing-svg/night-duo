'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

test('package.json and package-lock.json share the same version', () => {
  const pkg = JSON.parse(read('package.json'));
  const lock = JSON.parse(read('package-lock.json'));

  assert.equal(lock.version, pkg.version);
  assert.equal(lock.packages[''].version, pkg.version);
});

test('README documents the current version', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.match(read('README.md'), new RegExp(`v${pkg.version.replace(/\./g, '\\.')}`));
});

test('installer does not bundle shared secret files', () => {
  const pkg = JSON.parse(read('package.json'));
  const files = pkg.build.files;
  assert.equal(files.includes('notify-shared.json'), false);
  assert.equal(files.includes('ocr-shared.json'), false);
  assert.equal(files.includes('lib/**/*'), true);
});

test('helper bundle loads Thai patterns before farm.js', () => {
  const bridge = read('helper-bridge.js');
  assert.ok(bridge.indexOf("'thai-patterns.js'") < bridge.indexOf("'farm.js'"));
});
