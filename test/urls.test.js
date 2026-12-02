'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { parseUrl, isHttpUrl, isGameOrAuthUrl } = require('../lib/urls');

test('parseUrl rejects invalid URLs', () => {
  assert.equal(parseUrl('not a url'), null);
  assert.equal(parseUrl('https://play.nightcamp.app/').hostname, 'play.nightcamp.app');
});

test('isHttpUrl only allows http(s)', () => {
  assert.equal(isHttpUrl('https://example.com'), true);
  assert.equal(isHttpUrl('http://example.com'), true);
  assert.equal(isHttpUrl('file:///C:/secret.txt'), false);
  assert.equal(isHttpUrl('javascript:alert(1)'), false);
});

test('isGameOrAuthUrl allows game and OAuth hosts only', () => {
  assert.equal(isGameOrAuthUrl('https://play.nightcamp.app/game'), true);
  assert.equal(isGameOrAuthUrl('https://www.nightcamp.app/'), true);
  assert.equal(isGameOrAuthUrl('https://accounts.google.com/signin'), true);
  assert.equal(isGameOrAuthUrl('https://sub.nightcamp.app/'), true);
  assert.equal(isGameOrAuthUrl('https://evil.example.com/'), false);
  assert.equal(isGameOrAuthUrl('https://nightcamp.app.evil.example/'), false);
});
