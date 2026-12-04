'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { buildPresence, jobIcon, hpIconFor } = require('../lib/presence');

const slot = (index, sleeping = false) => ({ index, sleeping });

test('idle presence shows sleep state and screen count', () => {
  const presence = buildPresence({ activeSlots: [], version: '2.0.2', screenCount: 2 });

  assert.equal(presence.details, 'พักอยู่');
  assert.equal(presence.state, '⚙️2.0.2 · 2 🖥️');
  assert.equal(presence.smallImageKey, 'status_sleep');
  assert.equal(presence.sig, 'idle|2');
});

test('single screen shows hero, level, job level, HP and map', () => {
  const presence = buildPresence({
    activeSlots: [slot(0)],
    tabById: new Map([[0, { heroName: 'YasuoSobig', lv: 83, jobLv: 17, mapName: 'Marshmallow' }]]),
    slotHero: () => ({ hp: 850, maxHp: 1000, dead: false }),
    version: '2.0.2',
    screenCount: 1
  });

  assert.equal(presence.details, 'YasuoSobig Lv.83 (17) · ❤️ 850/1000');
  assert.equal(presence.state, '📌Marshmallow · 1 🖥️');
  assert.equal(presence.smallImageKey, 'status_playing');
});

test('two screens show job icon and level joined with a bar', () => {
  const presence = buildPresence({
    activeSlots: [slot(0), slot(1)],
    tabById: new Map([
      [0, { heroName: 'A', lv: 83, job: 'knight' }],
      [1, { heroName: 'B', lv: 41, job: 'archer' }]
    ]),
    version: '2.0.2',
    screenCount: 3
  });

  assert.equal(presence.details, '🛡️ 83 | 🏹 41');
  assert.equal(presence.state, '⚙️2.0.2 · 3 🖥️');
});

test('night mode swaps the status image key', () => {
  const presence = buildPresence({
    activeSlots: [slot(0)],
    tabById: new Map([[0, { heroName: 'A', lv: 1 }]]),
    nightActive: true,
    screenCount: 1
  });

  assert.equal(presence.smallImageKey, 'status_nightmode');
  assert.match(presence.sig, /status_nightmode$/);
});

test('HP icon follows the ratio and dead state', () => {
  assert.equal(hpIconFor({ hp: 900, maxHp: 1000 }), '❤️');
  assert.equal(hpIconFor({ hp: 500, maxHp: 1000 }), '🧡');
  assert.equal(hpIconFor({ hp: 100, maxHp: 1000 }), '🩸');
  assert.equal(hpIconFor({ hp: 0, maxHp: 1000, dead: true }), '💀');
  assert.equal(hpIconFor(null), '');
});

test('job icons fall back through name rules and default', () => {
  assert.equal(jobIcon('knight'), '🛡️');
  assert.equal(jobIcon('some-mage'), '🔮');
  assert.equal(jobIcon('ไม่รู้จัก', 'นักบวช'), '✨');
  assert.equal(jobIcon('unknown'), '⚔️');
});
