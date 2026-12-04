'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { writeJsonAtomic, writeFileAtomic } = require('../lib/atomic');

test('writeJsonAtomic writes a complete JSON file and leaves no temp files', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nc-atomic-'));
  const file = path.join(dir, 'nested', 'config.json');

  writeJsonAtomic(file, { name: 'cyan', count: 2 });

  assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')), { name: 'cyan', count: 2 });
  assert.deepEqual(fs.readdirSync(path.dirname(file)), ['config.json']);

  writeFileAtomic(file, 'plain');
  assert.equal(fs.readFileSync(file, 'utf8'), 'plain');
  fs.rmSync(dir, { recursive: true, force: true });
});
