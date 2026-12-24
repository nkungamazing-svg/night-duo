'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { buildPresence, jobIcon, xpPctFor, expText, clipText, JOB_LINES } = require('../lib/presence');

const slot = (index, sleeping = false) => ({ index, sleeping });

test('idle presence shows sleep state without game title or app version', () => {
  const presence = buildPresence({ activeSlots: [], version: '2.0.2', screenCount: 2 });

  assert.equal(presence.details, 'พักอยู่');
  assert.equal(presence.state, '2 จอหลับ');
  assert.equal(presence.smallImageKey, 'status_sleep');
  assert.equal(presence.sig, 'idle|2|normal');
});

test('single screen shows hero, levels, EXP percentages and map', () => {
  const presence = buildPresence({
    activeSlots: [slot(0)],
    tabById: new Map([[0, { heroName: 'YasuoSobig', lv: 83, jobLv: 17, mapName: 'Marshmallow' }]]),
    slotHero: () => ({
      lv: 83,
      lvMax: 99,
      xp: 4200,
      xpNext: 10000,
      jobLv: 17,
      jobMax: 50,
      jobXp: 1700,
      jobXpNext: 2000
    }),
    version: '2.0.2',
    screenCount: 1
  });

  assert.equal(presence.details, '⚔️ Lv.83');
  assert.equal(presence.state, '📍Marshmallow · EXP 42% · Job 85%');
  assert.equal(presence.largeImageText, 'Marshmallow');
  assert.equal(presence.smallImageKey, 'status_playing');
});

test('single screen falls back to levels when EXP data is unavailable', () => {
  const presence = buildPresence({
    activeSlots: [slot(0)],
    tabById: new Map([[0, { heroName: 'A', lv: 10, jobLv: 2 }]]),
    slotHero: () => ({}),
    screenCount: 1
  });

  assert.equal(presence.details, '⚔️ Lv.10');
  assert.equal(presence.state, '📍กำลังโหลดข้อมูลแมพ');
});

test('EXP percentages handle maxed levels and missing counters', () => {
  assert.equal(xpPctFor({ lv: 99, lvMax: 99, xp: 0, xpNext: 0 }, 'base'), 100);
  assert.equal(xpPctFor({ jobLv: 50, jobMax: 50, jobXp: 0, jobXpNext: 0 }, 'job'), 100);
  assert.equal(xpPctFor({ xp: 0, xpNext: 0 }, 'base'), null);
  assert.equal(xpPctFor({ xp: 9999, xpNext: 10000 }, 'base'), 99);
  assert.equal(xpPctFor({ xpNext: 10000 }, 'base'), null);
  assert.equal(expText({ xp: 4200, xpNext: 10000 }), 'EXP 42%');
  assert.equal(expText(null), '');
});

test('night mode keeps the first hero and EXP even with two sleeping screens', () => {
  const presence = buildPresence({
    activeSlots: [slot(0, true), slot(1, true)],
    tabById: new Map([
      [0, { heroName: 'A', lv: 83, jobLv: 17, mapName: 'Marshmallow' }],
      [1, { heroName: 'B', lv: 41, jobLv: 9, mapName: 'Marshmallow' }]
    ]),
    slotHero: (index) => index === 0 ? {
      lv: 83,
      lvMax: 99,
      xp: 4200,
      xpNext: 10000,
      jobLv: 17,
      jobMax: 50,
      jobXp: 1700,
      jobXpNext: 2000
    } : null,
    nightActive: true,
    version: '2.0.8',
    screenCount: 2
  });

  assert.equal(presence.details, '🌙 Night Mode · 2 จอ · ⚔️ Lv.83 | ⚔️ Lv.41');
  assert.equal(presence.state, '📍Marshmallow');
  assert.equal(presence.smallImageKey, 'status_nightmode');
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

  assert.equal(presence.details, '2/3 จอ · 🛡️ Lv.83 | 🏹 Lv.41');
  assert.equal(presence.state, '📍กำลังโหลดข้อมูลแมพ');
});

test('multiple screens on different maps keep the state line short', () => {
  const presence = buildPresence({
    activeSlots: [slot(0), slot(1)],
    tabById: new Map([
      [0, { heroName: 'A', lv: 90, job: 'mage', mapName: 'ค่ายกลางป่า' }],
      [1, { heroName: 'B', lv: 88, job: 'priest', mapName: 'ป่าดึกดำบรรพ์' }]
    ]),
    version: '2.0.14',
    screenCount: 2
  });

  assert.equal(presence.details, '2 จอ · 🔮 Lv.90 | ✨ Lv.88');
  assert.equal(presence.state, '📍ค่ายกลางป่า +อีก 1 แมพ');
  assert.equal(presence.largeImageText, 'ค่ายกลางป่า | ป่าดึกดำบรรพ์');
});

test('long map names are clipped without splitting emoji', () => {
  assert.equal(clipText('😀😀😀', 2), '😀…');

  const presence = buildPresence({
    activeSlots: [slot(0)],
    tabById: new Map([[0, { heroName: 'A', lv: 10, mapName: 'แมพ'.repeat(40) }]]),
    screenCount: 1
  });
  assert.ok(Array.from(presence.state).length <= 128);
  assert.match(presence.state, /…/);
});

test('night mode swaps the status image key', () => {
  const presence = buildPresence({
    activeSlots: [slot(0)],
    tabById: new Map([[0, { heroName: 'A', lv: 1 }]]),
    nightActive: true,
    screenCount: 1
  });

  assert.equal(presence.smallImageKey, 'status_nightmode');
  assert.match(presence.sig, /\|status_nightmode\|1$/);
});

test('job icons fall back through name rules and default', () => {
  assert.equal(jobIcon('knight'), '🛡️');
  assert.equal(jobIcon('some-mage'), '🔮');
  assert.equal(jobIcon('ไม่รู้จัก', 'นักบวช'), '✨');
  assert.equal(jobIcon('unknown'), '⚔️');
});

test('every job has its own distinct emoji', () => {
  const ids = JOB_LINES.flatMap((line) => line.ids);
  assert.equal(ids.length, 49, 'expected 49 jobs');
  assert.equal(new Set(ids).size, 49, 'job ids must not repeat');
  const icons = JOB_LINES.map((line) => line.icon);
  assert.equal(new Set(icons).size, icons.length, 'each job needs a different emoji');
  assert.equal(jobIcon('firemage'), '🔥');
  assert.equal(jobIcon('bloodsamurai'), '🩸');
  assert.equal(jobIcon('windsamurai'), '🌪️');
  // 💨 แทน 🥷 เพราะอิโมจิ 🥷 ขึ้นเป็นช่องว่างบน Windows เก่า
  assert.equal(jobIcon('shinobi'), '💨');
  assert.equal(jobIcon('paladin'), '⚜️');
  assert.equal(jobIcon('starshepherd'), '🌟');
  // fallback rules also pick the specific emoji for variant names
  assert.equal(jobIcon('some-firemage'), '🔥');
  assert.equal(jobIcon('', 'Blood Samurai'), '🩸');
  assert.equal(jobIcon('', 'นักบวช'), '✨');
});
