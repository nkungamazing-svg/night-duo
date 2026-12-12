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
  const version = pkg.version.replace(/\./g, '\\.');
  assert.match(read('README.md'), new RegExp(`^# NightCamp Dual v${version}`, 'm'));
});

test('CHANGELOG and help history include the current version', () => {
  const pkg = JSON.parse(read('package.json'));
  const version = pkg.version.replace(/\./g, '\\.');
  assert.match(read('CHANGELOG.md'), new RegExp(`^## ${version}`, 'm'));
  assert.match(read('help.html'), new RegExp(`<b>${version}</b>`));
});

test('build release notes carry the current version', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.match(pkg.build.releaseInfo.releaseNotes, new RegExp(`v${pkg.version.replace(/\./g, '\\.')}`));
});

test('help page reads the version from the app instead of hardcoding it', () => {
  const help = read('help.html');
  assert.ok(help.includes('data-app-version'));
  assert.equal(/NightCamp Dual v\d+\.\d+\.\d+\s*—/.test(help), false);
});

test('installer does not bundle shared secret files', () => {
  const pkg = JSON.parse(read('package.json'));
  const files = pkg.build.files;
  assert.equal(files.includes('notify-shared.json'), false);
  assert.equal(files.includes('ocr-shared.json'), false);
  assert.equal(files.includes('lib/**/*'), true);
});

test('installer bundles monster images for the MR.Camp status bar', () => {
  const pkg = JSON.parse(read('package.json'));
  // รูปมอนในแถบสถานะอ่านจาก telemetry/assets/m/<id>.webp ผ่าน nightcamp://assets/monsters/...
  // ไฟล์ต้องอยู่ใน build.files ไม่งั้นตัวติดตั้งจะไม่มีรูปให้แถบสถานะ (ข้อความเดิมยังอยู่ แต่รูปจะไม่โชว์)
  assert.equal(pkg.build.files.includes('telemetry/**/*'), true);
  const dir = path.join(root, 'telemetry', 'assets', 'm');
  const images = fs.readdirSync(dir).filter((name) => name.endsWith('.webp'));
  assert.ok(images.length > 0, 'telemetry/assets/m must contain monster images');
  assert.ok(images.every((name) => /^[a-z0-9_]+\.webp$/.test(name)), 'monster image names must match the bridge pattern');
});

test('installer bundles the Task Manager preload', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.build.files.includes('process-window-preload.js'), true);
  assert.match(read('main.js'), /process-window-preload\.js/);
});

test('every app HTML page declares a Content-Security-Policy', () => {
  for (const file of ['index.html', 'help.html', 'slot-header.html', 'wiki.html', 'pricebook.html', 'telemetry/panel.html']) {
    assert.match(read(file), /Content-Security-Policy/i, `${file} is missing CSP`);
  }
});

test('helper bundle loads Thai patterns before farm.js', () => {
  const bridge = read('helper-bridge.js');
  assert.ok(bridge.indexOf("'thai-patterns.js'") < bridge.indexOf("'farm.js'"));
  assert.ok(bridge.indexOf("'farm-data.js'") < bridge.indexOf("'farm-maps.js'"));
  assert.ok(bridge.indexOf("'farm-maps.js'") < bridge.indexOf("'farm-shop.js'"));
  assert.ok(bridge.indexOf("'farm-shop.js'") < bridge.indexOf("'farm-potions.js'"));
  assert.ok(bridge.indexOf("'farm-potions.js'") < bridge.indexOf("'farm-loop.js'"));
  assert.ok(bridge.indexOf("'farm-loop.js'") < bridge.indexOf("'farm-quest.js'"));
  assert.ok(bridge.indexOf("'farm-quest.js'") < bridge.indexOf("'farm-mining-mode.js'"));
  assert.ok(bridge.indexOf("'farm-mining-mode.js'") < bridge.indexOf("'farm-history.js'"));
  assert.ok(bridge.indexOf("'farm-history.js'") < bridge.indexOf("'farm-travel.js'"));
  assert.ok(bridge.indexOf("'farm-travel.js'") < bridge.indexOf("'farm-run.js'"));
  assert.ok(bridge.indexOf("'farm-run.js'") < bridge.indexOf("'farm.js'"));
});
