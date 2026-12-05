'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { labelBuildCode } = require('../lib/build-export');

function encode(value) {
  return Buffer.from(JSON.stringify(value), 'utf8').toString('base64url');
}

function decode(code) {
  return JSON.parse(Buffer.from(code, 'base64url').toString('utf8'));
}

function pack(name) {
  return {
    tool: 'JAMESMER Build Export',
    version: 1,
    me: { name, lv: 50, job: 'knight' },
    buildFull: { name, job: 'knight', lv: 50, skills: { slash: { lv: 5 } } }
  };
}

test('build export labels keep two screens in different lab slots', () => {
  const first = labelBuildCode(encode(pack('Hero')), 0);
  const second = labelBuildCode(encode(pack('Hero')), 1);

  assert.notEqual(first, second);
  assert.equal(decode(first).me.name, 'Hero · จอ 1');
  assert.equal(decode(first).buildFull.name, 'Hero · จอ 1');
  assert.equal(decode(second).me.name, 'Hero · จอ 2');
  assert.equal(decode(second).buildFull.name, 'Hero · จอ 2');
});

test('build export labels preserve the rest of the payload', () => {
  const result = decode(labelBuildCode(encode(pack('Hero')), 2));

  assert.equal(result.tool, 'JAMESMER Build Export');
  assert.equal(result.version, 1);
  assert.deepEqual(result.buildFull.skills, { slash: { lv: 5 } });
  assert.equal(result.buildFull.job, 'knight');
});

test('build export labels fall back to the screen when the build has no name', () => {
  const result = decode(labelBuildCode(encode(pack('   ')), 0));
  assert.equal(result.me.name, 'จอ 1');
  assert.equal(result.buildFull.name, 'จอ 1');
});

test('build export labels leave malformed codes untouched', () => {
  assert.equal(labelBuildCode('not-a-build-code', 0), 'not-a-build-code');
  assert.equal(labelBuildCode('', 0), '');
  assert.equal(labelBuildCode(null, 0), null);
});
