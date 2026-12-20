const test = require('node:test');
const assert = require('node:assert/strict');
const LC = require('../telemetry/lib/lab-calc.js');

test('statCost rises', () => {
  assert.equal(LC.statCost(1, 2), 2);
  assert.ok(LC.statCost(1, 11) > LC.statCost(1, 2));
});

test('calcStats returns numbers', () => {
  const s = LC.calcStats({ level: 50, str: 30, int: 50, dex: 30, luk: 10, vit: 20, agi: 10 });
  assert.ok(Number.isFinite(s.matk));
  assert.ok(s.matk > 0);
  assert.ok(s.critRate >= 0);
});

test('calcDps uses real skill damage %', () => {
  const build = { level: 50, str: 30, int: 50, dex: 30, luk: 10, vit: 20, agi: 10, skillId: 'q', runeId: '' };
  const stats = LC.calcStats(build);
  const res = LC.calcDps(build, stats);
  assert.ok(Number.isFinite(res.dps));
  assert.ok(res.dps > 0);
  assert.equal(res.damagePct, 520);
  assert.equal(res.usesMatk, false);
});

test('magic skill uses MATK', () => {
  const build = { level: 50, int: 50, skillId: 'fireball', runeId: '' };
  const res = LC.calcDps(build, LC.calcStats(build));
  assert.equal(res.usesMatk, true);
  assert.equal(res.damagePct, 864);
});

test('rune modifiers change dps', () => {
  const build = { level: 50, int: 50, skillId: 'fireball', runeId: 'focus', runeTier: 2 };
  const res = LC.calcDps(build, LC.calcStats(build));
  assert.ok(res.runeText.includes('+50%'));
  assert.ok(res.dps > 0);
});

test('suggestStats respects budget', () => {
  const r = LC.suggestStats(100, 'int', 50);
  assert.ok(r.stats.int > 0);
  assert.ok(r.leftover >= 0);
});

test('real game stat formulas', () => {
  const s = LC.calcStats({ level: 50, str: 30, int: 50, vit: 20, luk: 10, jobId: 'traveler' });
  assert.equal(s.atk, 1.6 * 30 + 0.6 * 50);
  assert.equal(s.matk, 1.6 * 50 + 0.6 * 50);
  assert.equal(s.critRate, 1 + 0.3 * 10);
  assert.equal(s.dmgReduction, 0.2 * 20);
  assert.equal(s.hp, Math.round((35 + 50 * 5 + 50 * 50 * 0.04) * (1 + 20 / 100)));
});

test('stat points and cost match the game', () => {
  assert.equal(LC.statusPointsAt(1), 48);
  assert.equal(LC.statusPointsAt(2), 51);
  assert.equal(LC.statCost(1, 2), 2);
  assert.equal(LC.statCost(11, 12), 3);
  assert.equal(LC.totalStatCost({ str: 1, agi: 1, vit: 1, int: 1, dex: 1, luk: 1 }), 0);
  assert.equal(LC.totalStatCost({ str: 2 }), 2);
});

test('gear advisor recommends level-appropriate items', () => {
  const b = { level: 30, str: 30, int: 50, dex: 30, luk: 10, vit: 20, agi: 10, jobId: 'mage', skillId: 'fireball' };
  const w = LC.recommendWeapons(b, 5);
  assert.ok(w.length > 0);
  assert.ok(w.every((x) => x.item.s === 'weapon' && x.item.lv <= 30));
  assert.ok(w[0].dps >= w[w.length - 1].dps);
  const a = LC.recommendArmor(b, 'top', 3);
  assert.ok(a.length > 0);
  assert.ok(a.every((x) => x.item.s === 'top' && x.item.lv <= 30));
});

test('rune comparison ranks by dps', () => {
  const b = { level: 50, int: 50, skillId: 'fireball' };
  const r = LC.compareRunes(b, 8);
  assert.ok(r.length > 0);
  assert.ok(r[0].dps >= r[r.length - 1].dps);
  assert.ok(r.every((x) => Number.isFinite(x.gainPct)));
});

test('percent gear stats apply as percents', () => {
  const nb = LC.applyItem({ level: 50, str: 50 }, { s: 'top', st: { atk: 0.05, spd: 0.06, skill: 0.1 } }, false);
  assert.equal(nb.gearAtkPct, 5);
  assert.equal(nb.gearSpdPct, 6);
  assert.equal(nb.gearSkillPct, 10);
});

test('item set lookup and pieces', () => {
  const set = LC.setOfItem('top_of_hv_tin');
  assert.ok(set && set.n);
  const pieces = LC.setPieces(set);
  assert.equal(pieces.length, set.pcs.length);
  assert.ok(pieces.some((pc) => pc.id === 'top_of_hv_tin'));
  assert.equal(LC.setOfItem('no_such_item'), null);
});

test('runesForSkill filters by skill and compareRunes ranks vs current rune', () => {
  const ids = LC.runesForSkill('fireball');
  assert.ok(ids.length > 0);
  assert.ok(ids.includes('focus'));
  const b = { level: 50, int: 50, skillId: 'fireball', runeId: 'focus', runeTier: 0 };
  const rows = LC.compareRunes(b, 8, 'fireball');
  assert.ok(rows.length > 0);
  assert.ok(rows.every((r) => ids.includes(r.runeId)));
  const cur = rows.find((r) => r.runeId === 'focus');
  assert.ok(cur);
  assert.ok(Math.abs(cur.gainPct) < 1e-6);
});

test('rune advice uses the equipped rune, not the calculator rune', () => {
  const base = { level: 50, int: 50, dex: 30, skillId: 'fireball' };
  const eq = { kind: 'focus', tier: 1 };
  const a = LC.runeAdviceForSkill(Object.assign({}, base, { runeId: 'split', runeTier: 2 }), 'fireball', eq);
  const b = LC.runeAdviceForSkill(Object.assign({}, base, { runeId: '', runeTier: 0 }), 'fireball', eq);
  assert.ok(a && a.best);
  assert.equal(a.currentRuneId, 'focus');
  assert.equal(a.currentTier, 0);
  assert.equal(a.best.runeId, b.best.runeId);
  assert.equal(a.best.dps, b.best.dps);
  assert.equal(a.best.gainPct, b.best.gainPct);
  const none = LC.runeAdviceForSkill(Object.assign({}, base, { runeId: 'split', runeTier: 2 }), 'fireball', null);
  assert.equal(none.currentRuneId, '');
});

test('boss sets list from wiki data', () => {
  const list = LC.listBossSets();
  assert.ok(list.length >= 6);
  assert.ok(list.every((b) => b.n && b.text && Array.isArray(b.w)));
  assert.ok(list.some((b) => b.hatItem && b.hatItem.n));
});

test('boss set lookup by item id', () => {
  const b = LC.bossSetOfItem('hat_hc_boss_batking');
  assert.ok(b && b.n && b.text && b.hatItem);
  assert.equal(LC.bossSetOfItem('top_traveler'), null);
});

test('monster cards list from wikimer lab data', () => {
  const cards = LC.listCards();
  assert.ok(cards.length >= 450);
  assert.ok(cards.every((c) => c.id && c.n && Array.isArray(c.rows)));
  const boss = cards.find((c) => c.id === 'ant_queen');
  assert.ok(boss && boss.boss === 1 && boss.sk && boss.d && boss.rows.length);
  assert.ok(cards.some((c) => c.boss === 0 && c.rows.length && c.d));
});

test('weapon advisor baseline ignores manual weapon atk', () => {
  const b = { level: 30, int: 50, skillId: 'fireball', weaponAtk: 999, weaponMatk: 999, weaponName: '' };
  const w1 = LC.recommendWeapons(b, 5);
  const w2 = LC.recommendWeapons(Object.assign({}, b, { weaponAtk: 0, weaponMatk: 0 }), 5);
  assert.equal(w1[0].gainPct, w2[0].gainPct);
  assert.ok(w1[0].gainPct > 0);
});

test('every monster card has a local image (variants use base art with hue)', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const { monsterArtOf, MONSTER_ART_ALIAS } = require('../telemetry/lib/monster-art.js');
  const { MONSTER_IMAGE_IDS } = require('../telemetry/lib/monster-images.js');
  const cards = LC.listCards();
  const missing = [];
  for (const c of cards) {
    const art = monsterArtOf(c.id);
    const file = path.join(__dirname, '..', 'telemetry', 'assets', 'm', art.id + '.webp');
    if (!MONSTER_IMAGE_IDS.has(art.id) || !fs.existsSync(file)) missing.push(c.id);
    if (/·|ร่าง/.test(c.n) && c.id !== 'sb_lumen3' && !MONSTER_ART_ALIAS[c.id]) missing.push(c.id + ' (no alias)');
  }
  assert.deepEqual(missing, []);
});

test('board, boss relics and boss items come from the wikimer lab data', () => {
  const board = LC.boardInfo(70);
  assert.equal(board.branches.length, 4);
  assert.ok(board.branches.every((b) => b.key && b.n && b.small && b.gain && b.price));
  assert.equal(board.lv[0], 40);
  assert.equal(board.reset, 50000);
  assert.equal(board.points, board.lv.filter((x) => x <= 70).length);
  const relics = LC.bossRelics();
  assert.equal(relics.list.length, 10);
  assert.equal(relics.wear, 2);
  assert.ok(relics.list.every((r) => r.key && r.n && r.gain && r.price));
  const items = LC.listBossItems();
  assert.equal(items.length, 301);
  assert.ok(items.every((it) => it.id && it.n && it.s));
  assert.ok(items.some((it) => it.s === 'weapon'));
});

test('board simulator caps steps, counts points by level and warns when over', () => {
  const s0 = LC.boardSim({}, 58);
  assert.equal(s0.points, 2);
  assert.equal(s0.used, 0);
  assert.equal(s0.over, 0);
  assert.equal(s0.nextLv, 60);
  const s1 = LC.boardSim({ dot: 2 }, 58);
  const dot = s1.rows.find((r) => r.key === 'dot');
  assert.equal(dot.steps, 2);
  assert.equal(dot.full, false);
  assert.ok(dot.stepTotal.includes('+10%'));
  assert.equal(s1.over, 0);
  const s2 = LC.boardSim({ dot: 3, runes: 1 }, 58);
  assert.equal(s2.used, 4);
  assert.equal(s2.over, 2);
  assert.equal(s2.rows.find((r) => r.key === 'dot').full, true);
  const s3 = LC.boardSim({ dot: 5, runes: -2 }, 90);
  assert.equal(s3.used, 3);
  assert.equal(s3.points, 6);
  assert.equal(s3.over, 0);
});

test('game build grab maps to a lab build and card effects change DPS', () => {
  const pack = {
    me: { name: 'Hero' },
    buildFull: {
      name: 'Hero', job: 'ranger', lv: 60,
      base: { str: 10, agi: 10, vit: 20, int: 5, dex: 60, luk: 30 },
      skills: { rg_piercer: 5, gale: 3 },
      equip: { weapon: { id: 'bw_honeycomb' }, top: { id: 'top_ranger' } },
      worn: { acc: { id: 'ring_x', rows: [] } },
      buildLoot: { runes: { rg_piercer: ['focus:2:0:0'] }, pas: 'zombie', pas2: 'acorn_squirrel', pas3: '' },
    },
  };
  const b = LC.labBuildFromGame(pack);
  assert.equal(b.jobId, 'ranger');
  assert.equal(b.level, 60);
  assert.equal(b.weaponName, 'ธนูรวงผึ้ง');
  assert.equal(b.skillId, 'rg_piercer');
  assert.equal(b.runeId, 'focus');
  assert.equal(b.runeTier, 1);
  assert.deepEqual(b.cardIds, ['zombie', 'acorn_squirrel']);
  assert.equal(b.dex, 60);
  assert.equal(b.gear.top, 'top_ranger');
  assert.equal(b.gear.acc, 'ring_x');
  assert.equal(b.gear.weapon, undefined);
  const mods = LC.cardModsOf(['acorn_squirrel']);
  assert.equal(mods.amp.earth, 7);
  const critCard = LC.cardSimList().find((c) => c.critDmg > 0);
  assert.ok(critCard);
  const base = LC.calcDps(b).dps;
  const withCrit = LC.calcDps({ ...b, cardIds: [critCard.id] }).dps;
  assert.ok(withCrit > base);
  const windCard = LC.cardSimList().find((c) => c.amp.wind > 0);
  assert.ok(windCard);
  assert.ok(LC.calcDps({ ...b, cardIds: [windCard.id] }).dps > LC.calcDps({ ...b, cardIds: [] }).dps);
  const weapons = LC.listSimWeapons(60, 'ranger');
  assert.ok(weapons.length > 0 && weapons.every((it) => it.s === 'weapon' && it.lv <= 60));
});

test('skill level scales damage % from game data', () => {
  const base = { level: 50, str: 30, skillId: 'q' };
  const lv1 = LC.calcDps({ ...base, skillLv: 1 });
  const lv10 = LC.calcDps({ ...base, skillLv: 10 });
  assert.equal(lv1.damagePct, 250);
  assert.equal(lv10.damagePct, 520);
  assert.ok(lv10.dps > lv1.dps);
  const fb = LC.calcDps({ level: 50, int: 50, skillId: 'fireball', skillLv: 10 });
  assert.equal(fb.damagePct, 864);
  assert.ok(Math.abs(fb.castBase - 0.8) < 1e-9);
});

test('weapon coating and target element use the game element table', () => {
  const base = { level: 50, int: 50, skillId: 'fireball', skillLv: 10 };
  const plain = LC.calcDps(base).dps;
  const vsWater = LC.calcDps({ ...base, targetEl: 'water' }).dps;
  const vsEarth = LC.calcDps({ ...base, targetEl: 'earth' }).dps;
  assert.ok(Math.abs(vsWater / plain - 0.5) < 1e-9);
  assert.ok(Math.abs(vsEarth / plain - 1.3) < 1e-9);
  const coated = LC.calcDps({ ...base, coating: 'water', targetEl: 'fire' }).dps;
  assert.ok(Math.abs(coated / plain - 1.3) < 1e-9);
  assert.equal(LC.calcDps({ ...base, coating: 'water', targetEl: 'fire' }).attackEl, 'water');
});

test('party mode multi hits 5 targets only for area skills', () => {
  const fb = { level: 50, int: 50, skillId: 'fireball', skillLv: 10 };
  const single = LC.calcDps(fb).dps;
  const multi = LC.calcDps({ ...fb, partyMode: 'multi' }).dps;
  assert.ok(Math.abs(multi / single - 5) < 1e-9);
  const q = { level: 50, str: 30, skillId: 'q', skillLv: 10 };
  assert.equal(LC.calcDps({ ...q, partyMode: 'multi' }).dps, LC.calcDps(q).dps);
});

test('board steps and boss relics change estimated DPS with notes', () => {
  const base = { level: 50, int: 50, skillId: 'fireball', skillLv: 10, runeId: 'focus', runeTier: 2 };
  const plain = LC.calcDps(base);
  const rune3 = LC.calcDps({ ...base, board: { runes: 3, dot: 0, rhythm: 0, pierce: 0 } });
  assert.ok(rune3.dps > plain.dps);
  assert.ok(rune3.modsNotes.some((n) => n.includes('ล้นรูน')));
  const dot3 = LC.calcDps({ ...base, board: { dot: 3, runes: 0, rhythm: 0, pierce: 0 } });
  assert.ok(Math.abs(dot3.boardRelicMult - 0.7) < 1e-9);
  const pact = LC.calcDps({ ...base, relics: ['pact'] });
  assert.ok(Math.abs(pact.boardRelicMult - 1.12) < 1e-9);
  const frostFire = LC.calcDps({ ...base, relics: ['frost'] });
  assert.ok(Math.abs(frostFire.boardRelicMult - 0.7) < 1e-9);
  const frostWater = LC.calcDps({ ...base, skillId: 'q', str: 30, relics: ['frost'] });
  assert.ok(Math.abs(frostWater.boardRelicMult - 1) < 1e-9);
  const two = LC.calcDps({ ...base, relics: ['pact', 'shell', 'twin'] });
  assert.ok(Math.abs(two.boardRelicMult - 1.12 * 0.9) < 1e-9);
});

test('game build grab also returns skill level, board and relic keys', () => {
  const pack = {
    me: { name: 'Hero' },
    buildFull: {
      name: 'Hero', job: 'ranger', lv: 60,
      base: { str: 10, agi: 10, vit: 20, int: 5, dex: 60, luk: 30 },
      skills: { rg_piercer: 7 },
      equip: { weapon: { id: 'bw_honeycomb' } },
      buildLoot: { runes: { rg_piercer: ['focus:2:0:0'] }, pas: '', pas2: '', pas3: '', keystone: { dot: 1, pierce: 2, runes: 0, rhythm: 0 }, relicsOn: { pact: true, shell: true, twin: true } },
    },
  };
  const b = LC.labBuildFromGame(pack);
  assert.equal(b.skillLv, 7);
  assert.equal(b.board.pierce, 2);
  assert.deepEqual(b.relics, ['pact', 'shell']);
  assert.equal(b.partyMode, 'single');
});

test('cooldown sets the minimum cycle time and rune haste speeds up cooldown and cast', () => {
  const q = LC.calcDps({ level: 50, str: 30, dex: 30, skillId: 'q', skillLv: 10 });
  assert.equal(q.cdBase, 1);
  assert.ok(Math.abs(q.cycleTime - 1) < 1e-9);
  assert.ok(Math.abs(q.dps - (q.directDps + q.normalDps)) < 1e-9);
  const fb = { level: 50, int: 50, dex: 30, skillId: 'fireball', skillLv: 10 };
  const plain = LC.calcDps(fb);
  const hasted = LC.calcDps({ ...fb, runeId: 'haste', runeTier: 2 });
  assert.equal(plain.cdBase, 0);
  assert.ok(hasted.castTime < plain.castTime);
  const thunder = LC.calcDps({ level: 50, int: 50, dex: 0, skillId: 'thunder', skillLv: 10 });
  const thunderFast = LC.calcDps({ level: 50, int: 50, dex: 0, skillId: 'thunder', skillLv: 10, runeId: 'haste', runeTier: 2 });
  assert.ok(thunderFast.cooldown < thunder.cooldown);
});

test('tick and field skills use their tick interval and DoT multipliers', () => {
  const base = { level: 50, str: 30, dex: 30, skillId: 'venomdust', skillLv: 10 };
  const r = LC.calcDps(base);
  assert.equal(r.isTick, true);
  assert.equal(r.tickInterval, 0.5);
  assert.ok(Math.abs(r.tickCount - 10) < 1e-9);
  const dot3 = LC.calcDps({ ...base, board: { dot: 3, runes: 0, rhythm: 0, pierce: 0 } });
  assert.ok(Math.abs(dot3.dotMult - 1.8) < 1e-9);
  assert.ok(Math.abs(dot3.directDps / r.directDps - 1.8) < 1e-9);
  const fang = LC.calcDps({ ...base, relics: ['fang'] });
  assert.ok(Math.abs(fang.fangPoison - 1.3) < 1e-9);
  assert.ok(Math.abs(fang.directDps / r.directDps - 1.3) < 1e-9);
  const wl = LC.calcDps({ level: 50, int: 50, dex: 30, skillId: 'wl_soulburn', skillLv: 10 });
  assert.equal(wl.isTick, true);
  assert.ok(wl.dps > 0);
});

test('rune DoT (poison mist) is added to DPS and scales with DoT board and fang', () => {
  const base = { level: 50, int: 50, str: 30, dex: 30, skillId: 'fireball', skillLv: 10, runeId: 'ngfog', runeTier: 2 };
  const r = LC.calcDps(base);
  assert.ok(r.dotDps > 0);
  assert.ok(Math.abs(r.dps - (r.directDps + r.normalDps + r.dotDps)) < 1e-9);
  const dot3 = LC.calcDps({ ...base, board: { dot: 3, runes: 0, rhythm: 0, pierce: 0 } });
  assert.ok(Math.abs(dot3.dotDps / r.dotDps - 1.8) < 1e-9);
  assert.ok(dot3.directDps < r.directDps);
  const fang = LC.calcDps({ ...base, relics: ['fang'] });
  assert.ok(Math.abs(fang.dotDps / r.dotDps - 1.3) < 1e-9);
});

test('temporary buffs change stats, cast time and crit', () => {
  const base = { level: 50, str: 30, dex: 30, skillId: 'q', skillLv: 10 };
  const r = LC.calcDps(base);
  const atk = LC.calcDps({ ...base, buffAtkPct: 20 });
  assert.ok(Math.abs(atk.directDps / r.directDps - 1.2) < 1e-9);
  const fast = LC.calcDps({ ...base, dex: 0, skillId: 'fireball', int: 50, buffCastPct: 20 });
  const slow = LC.calcDps({ ...base, dex: 0, skillId: 'fireball', int: 50 });
  assert.ok(Math.abs(fast.castTime / slow.castTime - 0.8) < 1e-9);
  const crit = LC.calcDps({ ...base, buffCritPct: 10 });
  assert.ok(Math.abs(crit.critRate - (r.critRate + 10)) < 1e-9);
  const mage = { level: 50, int: 50, dex: 30, skillId: 'fireball', skillLv: 10 };
  const matk = LC.calcDps({ ...mage, buffMatkPct: 20 });
  assert.ok(Math.abs(matk.directDps / LC.calcDps(mage).directDps - 1.2) < 1e-9);
});

test('rhythm board, bell relic and eye relic affect cooldown and direct damage', () => {
  const base = { level: 50, int: 50, dex: 30, skillId: 'thunder', skillLv: 10 };
  const r = LC.calcDps(base);
  const rhythm = LC.calcDps({ ...base, board: { dot: 0, runes: 0, rhythm: 3, pierce: 0 } });
  assert.ok(Math.abs(rhythm.cooldown / r.cooldown - 1.2) < 1e-9);
  const bell = LC.calcDps({ ...base, relics: ['bell'] });
  assert.ok(Math.abs(bell.cooldown / r.cooldown - 1.25) < 1e-9);
  assert.ok(bell.dps < r.dps);
  const fire = { level: 50, int: 50, dex: 30, skillId: 'fireball', skillLv: 10 };
  const eye = LC.calcDps({ ...fire, relics: ['eye'] });
  assert.ok(Math.abs(eye.dps / LC.calcDps(fire).dps - 0.95) < 1e-9);
});

test('tick skills stay tick skills at low skill level and use the table %', () => {
  const lv1 = LC.calcDps({ level: 50, str: 30, dex: 30, skillId: 'venomdust', skillLv: 1 });
  assert.equal(lv1.isTick, true);
  assert.equal(lv1.damagePct, 19);
  assert.ok(Math.abs(lv1.tickCount - 10) < 1e-9);
  const lv10 = LC.calcDps({ level: 50, str: 30, dex: 30, skillId: 'venomdust', skillLv: 10 });
  assert.ok(Math.abs(lv10.directDps / lv1.directDps - 41 / 19) < 1e-9);
});

test('multi-target detection covers skills that name a target count', () => {
  const thunder = LC.calcDps({ level: 50, int: 50, skillId: 'thunder', skillLv: 10, partyMode: 'multi' });
  assert.equal(thunder.isArea, true);
  assert.equal(thunder.targets, 5);
  const q = LC.calcDps({ level: 50, str: 30, skillId: 'q', skillLv: 10, partyMode: 'multi' });
  assert.equal(q.isArea, false);
  assert.equal(q.targets, 1);
});

test('bad inputs are clamped: negative buffs, huge cast buff, bad board steps, duplicate and unknown relics', () => {
  const base = { level: 50, str: 30, dex: 30, skillId: 'q', skillLv: 10 };
  const r = LC.calcDps(base);
  const neg = LC.calcDps({ ...base, buffAtkPct: -50, buffCastPct: -20, buffCritPct: -10 });
  assert.equal(neg.dps, r.dps);
  const over = LC.calcDps({ ...base, buffCastPct: 999 });
  assert.equal(over.buffCastPct, 60);
  const badBoard = LC.calcDps({ ...base, board: { dot: -5, runes: 99, rhythm: 'x', pierce: null } });
  assert.ok(badBoard.dps > 0 && Number.isFinite(badBoard.dps));
  const dup = LC.calcDps({ ...base, relics: ['pact', 'pact', 'nope'] });
  const once = LC.calcDps({ ...base, relics: ['pact'] });
  assert.ok(Math.abs(dup.dps - once.dps) < 1e-9);
  const three = LC.calcDps({ ...base, relics: ['pact', 'shell', 'twin'] });
  assert.ok(Math.abs(three.boardRelicMult - 1.12 * 0.9) < 1e-9);
  const fallback = LC.calcDps({ level: 0, skillId: 'no_such_skill', skillLv: -3 });
  assert.ok(Number.isFinite(fallback.dps) && fallback.dps >= 0);
});

test('rune DoT uses poison element and cards, not the hit element', () => {
  const base = { level: 50, int: 50, str: 30, dex: 30, skillId: 'fireball', skillLv: 10, runeId: 'ngfog', runeTier: 2 };
  const plain = LC.calcDps(base);
  const vsFire = LC.calcDps({ ...base, targetEl: 'fire' });
  assert.ok(Math.abs(vsFire.directDps / plain.directDps - 0.25) < 1e-9);
  assert.ok(Math.abs(vsFire.dotDps / plain.dotDps - 1.25) < 1e-9);
});

test('heavy rune adds cast delay and skill rhythm rune subtracts cooldown only', () => {
  const base = { level: 50, int: 50, dex: 30, skillId: 'thunder', skillLv: 10 };
  const heavy = LC.calcDps({ ...base, runeId: 'heavy', runeTier: 2 });
  const r = LC.calcDps(base);
  assert.ok(Math.abs(heavy.castTime / r.castTime - 1.25) < 1e-9);
  const rhythm = LC.calcDps({ ...base, runeId: 'skillrhythm', runeTier: 2 });
  assert.ok(Math.abs(rhythm.cooldown - (r.cooldown - 0.2)) < 1e-9);
  const fb = { level: 50, int: 50, dex: 30, skillId: 'fireball', skillLv: 10, runeId: 'skillrhythm', runeTier: 2 };
  const fbRune = LC.calcDps(fb);
  assert.equal(fbRune.cooldown, 0);
  assert.ok(fbRune.cycleTime >= 0.1);
});

test('target DEF/MDEF reduces damage as percent and magic uses MDEF', () => {
  const base = { level: 50, str: 30, dex: 30, skillId: 'q', skillLv: 10 };
  const stats = Object.assign(LC.calcStats(base), { critRate: 0 });
  const plain = LC.calcDps(base, stats);
  const vsDef = LC.calcDps({ ...base, targetDefPct: 20 }, stats);
  assert.ok(Math.abs(vsDef.defMult - 0.8) < 1e-9);
  assert.ok(Math.abs(vsDef.dps / plain.dps - 0.8) < 1e-9);
  const mage = { level: 50, int: 50, dex: 30, skillId: 'fireball', skillLv: 10 };
  const mstats = Object.assign(LC.calcStats(mage), { critRate: 0 });
  const mp = LC.calcDps(mage, mstats);
  const mdefOnly = LC.calcDps({ ...mage, targetDefPct: 40, targetMdefPct: 30 }, mstats);
  assert.equal(mdefOnly.isMagicDef, true);
  assert.equal(mdefOnly.rawDef, 30);
  assert.ok(Math.abs(mdefOnly.dps / mp.dps - 0.7) < 1e-9);
  const normalDefIgnored = LC.calcDps({ ...mage, targetDefPct: 40, targetMdefPct: 0 }, mstats);
  assert.ok(Math.abs(normalDefIgnored.dps / mp.dps - 1) < 1e-9);
});

test('armor type multipliers use the published table and weapon damage type', () => {
  const weapons = LC.listSimWeapons(99);
  const byWt = (wt) => weapons.find((it) => it.wt === wt);
  const mace = byWt('mace') || byWt('hammer');
  const bow = byWt('bow');
  const sword = byWt('sword') || byWt('axe');
  assert.ok(mace && bow && sword);
  const phys = (w, armor) => LC.calcDps({ level: 50, str: 30, dex: 30, skillId: 'q', skillLv: 10, weaponName: w.n, targetArmor: armor });
  assert.ok(Math.abs(phys(mace, 'heavy').armorMult - 1.25) < 1e-9);
  assert.ok(Math.abs(phys(sword, 'heavy').armorMult - 0.85) < 1e-9);
  assert.ok(Math.abs(phys(bow, 'hide').armorMult - 1.25) < 1e-9);
  assert.ok(Math.abs(phys(sword, 'flesh').armorMult - 1.25) < 1e-9);
  const fb = LC.calcDps({ level: 50, int: 50, dex: 30, skillId: 'fireball', skillLv: 10, targetArmor: 'spirit' });
  assert.equal(fb.dmgType, 'magic');
  assert.ok(Math.abs(fb.armorMult - 1.25) < 1e-9);
  const fbHide = LC.calcDps({ level: 50, int: 50, dex: 30, skillId: 'fireball', skillLv: 10, targetArmor: 'hide' });
  assert.ok(Math.abs(fbHide.armorMult - 0.85) < 1e-9);
});

test('pierce lowers target defense, caps at 50% or 60% with board pierce 3, and pierce board penalizes flesh armor', () => {
  const base = { level: 50, str: 30, dex: 30, skillId: 'q', skillLv: 10, targetDefPct: 20 };
  const stats = Object.assign(LC.calcStats(base), { critRate: 0 });
  const r = LC.calcDps({ ...base, piercePct: 50 }, stats);
  assert.equal(r.piercePct, 50);
  assert.ok(Math.abs(r.effDef - 10) < 1e-9);
  assert.ok(Math.abs(r.defMult - 0.9) < 1e-9);
  const capped = LC.calcDps({ ...base, piercePct: 99 }, stats);
  assert.equal(capped.piercePct, 50);
  const withBoard = LC.calcDps({ ...base, piercePct: 40, board: { dot: 0, runes: 0, rhythm: 0, pierce: 3 } }, stats);
  assert.equal(withBoard.pierceCap, 60);
  assert.equal(withBoard.piercePct, 60);
  assert.equal(withBoard.effDef, 8);
  const flesh = LC.calcDps({ level: 50, str: 30, dex: 30, skillId: 'q', skillLv: 10, targetArmor: 'flesh', board: { dot: 0, runes: 0, rhythm: 0, pierce: 1 } }, stats);
  assert.ok(Math.abs(flesh.boardArmorPenalty - 0.9) < 1e-9);
  const fleshPlain = LC.calcDps({ level: 50, str: 30, dex: 30, skillId: 'q', skillLv: 10, targetArmor: 'flesh' }, stats);
  assert.ok(Math.abs(flesh.dps / fleshPlain.dps - 0.9) < 1e-9);
});

test('target 10+ levels higher takes 1/10 damage; other delay and reaction are applied as estimates', () => {
  const base = { level: 50, str: 30, dex: 30, skillId: 'q', skillLv: 10 };
  const r = LC.calcDps(base);
  const gap = LC.calcDps({ ...base, targetLv: 60 });
  assert.equal(gap.levelGapMult, 0.1);
  assert.ok(Math.abs(gap.dps / r.dps - 0.1) < 1e-9);
  const near = LC.calcDps({ ...base, targetLv: 59 });
  assert.equal(near.levelGapMult, 1);
  assert.ok(Math.abs(near.dps - r.dps) < 1e-9);
  const delayed = LC.calcDps({ ...base, otherDelaySec: 0.5 });
  assert.ok(Math.abs(delayed.cycleTime - (r.castTime + 0.5)) < 1e-9);
  assert.equal(delayed.normalWindow, 0);
  assert.equal(delayed.normalDps, 0);
  assert.ok(Math.abs(delayed.dps - (delayed.directDps + delayed.dotDps)) < 1e-9);
  const delayed2 = LC.calcDps({ ...base, otherDelaySec: 0.8 });
  assert.ok(Math.abs(delayed2.dps / delayed.dps - delayed.cycleTime / delayed2.cycleTime) < 1e-9);
  const rx = LC.calcDps({ level: 50, int: 50, dex: 30, skillId: 'fireball', skillLv: 10, reactionId: 'steam', reactionPct: 20 });
  const noRx = LC.calcDps({ level: 50, int: 50, dex: 30, skillId: 'fireball', skillLv: 10 });
  assert.ok(Math.abs(rx.dps / noRx.dps - 1.2) < 1e-9);
  const badRx = LC.calcDps({ level: 50, int: 50, dex: 30, skillId: 'fireball', skillLv: 10, reactionId: 'nope', reactionPct: 99 });
  assert.equal(badRx.reactionMult, 1);
});

test('storm relic boosts lightning rune and fang does not boost non-poison ticks', () => {
  const fb = { level: 50, int: 50, dex: 30, skillId: 'fireball', skillLv: 10, runeId: 'arc', runeTier: 2 };
  const plain = LC.calcDps(fb);
  const storm = LC.calcDps({ ...fb, relics: ['storm'] });
  assert.ok(storm.runeBonus > plain.runeBonus);
  assert.ok(storm.modsNotes.some((n) => /สายฟ้า/.test(n)));
  const stormNote = storm.modsNotes.join(' ');
  assert.ok(!/ยังไม่คิด/.test(stormNote), 'storm relic note must not say the lightning rune boost is ignored');
  assert.ok(/สายฟ้าแรงขึ้น 30%/.test(stormNote));
  assert.ok(storm.modsNotes.some((n) => /รูนสายฟ้าแรงขึ้น 30%.*ประมาณ/.test(n)));
  const nonLightning = LC.calcDps({ ...fb, runeId: 'focus', runeTier: 2, relics: ['storm'] });
  const focus = LC.calcDps({ ...fb, runeId: 'focus', runeTier: 2 });
  assert.ok(nonLightning.runeBonus <= focus.runeBonus);
  const tick = { level: 50, str: 30, dex: 30, skillId: 'sh_shuriken', skillLv: 5 };
  const t0 = LC.calcDps(tick);
  const tFang = LC.calcDps({ ...tick, relics: ['fang'] });
  assert.equal(t0.isTick, true);
  assert.ok(Math.abs(tFang.dps - t0.dps) < 1e-9);
});

test('measurement helpers convert observed values and reject bad input', () => {
  const def = LC.labMeasureDef({ rawDef: 20, pierce: 50, before: 1000, after: 900 });
  assert.equal(def.ok, true);
  assert.ok(Math.abs(def.observedReductionPct - 10) < 1e-9);
  assert.ok(Math.abs(def.expectedReductionPct - 10) < 1e-9);
  assert.ok(Math.abs(def.impliedDefPct - 20) < 1e-9);
  assert.ok(Math.abs(def.diffPts) < 1e-9);
  const defMismatch = LC.labMeasureDef({ rawDef: 20, pierce: 0, before: 1000, after: 850 });
  assert.ok(Math.abs(defMismatch.impliedDefPct - 15) < 1e-9);
  assert.equal(LC.labMeasureDef({ before: 0, after: 500 }).ok, false);
  assert.equal(LC.labMeasureDef({ before: 1000 }).ok, false);
  assert.equal(LC.labMeasureDef({ before: 1000, after: -1 }).ok, false);

  const delay = LC.labMeasureDelay({ measuredSec: 2.4, baseCycleSec: 1.5 });
  assert.equal(delay.ok, true);
  assert.ok(Math.abs(delay.otherDelaySec - 0.9) < 1e-9);
  const fast = LC.labMeasureDelay({ measuredSec: 1, baseCycleSec: 1.5 });
  assert.equal(fast.otherDelaySec, 0);
  assert.equal(LC.labMeasureDelay({ measuredSec: 0, baseCycleSec: 1 }).ok, false);
  assert.equal(LC.labMeasureDelay({ measuredSec: 'abc', baseCycleSec: 1 }).ok, false);

  const rx = LC.labMeasureReaction({ before: 1000, after: 1200 });
  assert.equal(rx.ok, true);
  assert.ok(Math.abs(rx.gainPct - 20) < 1e-9);
  const rxLow = LC.labMeasureReaction({ before: 1000, after: 900 });
  assert.equal(rxLow.rawGainPct < 0, true);
  assert.equal(rxLow.gainPct, 0);
  assert.equal(LC.labMeasureReaction({ before: 1000, after: 999999 }).gainPct, 500);
  assert.equal(LC.labMeasureReaction({ before: 0, after: 1 }).ok, false);

  const arm = LC.labMeasureArmor({ before: 1000, after: 1250, expectedMult: 1.25 });
  assert.equal(arm.ok, true);
  assert.ok(Math.abs(arm.measuredMult - 1.25) < 1e-9);
  assert.ok(Math.abs(arm.diffPct) < 1e-9);
  const armBad = LC.labMeasureArmor({ before: 1000, after: 1000, expectedMult: 0 });
  assert.equal(armBad.ok, false);
  assert.equal(LC.labMeasureArmor({ before: -5, after: 10, expectedMult: 1 }).ok, false);
});

test('measurement helpers clamp extreme values and reject non-finite input', () => {
  const high = LC.labMeasureDef({ rawDef: 999, pierce: -50, before: 100, after: 0 });
  assert.equal(high.ok, true);
  assert.ok(Math.abs(high.impliedDefPct - 100) < 1e-9);
  const fullPierce = LC.labMeasureDef({ rawDef: 20, pierce: 100, before: 1000, after: 850 });
  assert.ok(Math.abs(fullPierce.expectedReductionPct) < 1e-9);
  assert.ok(Math.abs(fullPierce.impliedDefPct - 15) < 1e-9);
  const negativeAfter = LC.labMeasureDef({ rawDef: 10, pierce: 0, before: 100, after: -10 });
  assert.equal(negativeAfter.ok, false);
  assert.equal(LC.labMeasureDef({ rawDef: NaN, pierce: 0, before: 100, after: 50 }).ok, false);
  assert.equal(LC.labMeasureDef({ rawDef: 10, pierce: Infinity, before: 100, after: 50 }).ok, false);
  assert.equal(LC.labMeasureDef({ rawDef: 10, pierce: 0, before: 100, after: Infinity }).ok, false);

  assert.equal(LC.labMeasureDelay({ measuredSec: -1, baseCycleSec: 1 }).ok, false);
  assert.equal(LC.labMeasureDelay({ measuredSec: Infinity, baseCycleSec: 1 }).ok, false);
  assert.equal(LC.labMeasureDelay({ measuredSec: 1.5, baseCycleSec: Infinity }).ok, false);
  const lowDelay = LC.labMeasureDelay({ measuredSec: 0.5, baseCycleSec: 2 });
  assert.equal(lowDelay.ok, true);
  assert.equal(lowDelay.otherDelaySec, 0);
  assert.equal(LC.labMeasureDelay({ measuredSec: 1.2345, baseCycleSec: 1 }).otherDelaySec, 0.23);

  assert.equal(LC.labMeasureReaction({ before: 100, after: NaN }).ok, false);
  assert.equal(LC.labMeasureReaction({ before: Infinity, after: 100 }).ok, false);
  assert.equal(LC.labMeasureReaction({ before: 100, after: 150.5 }).gainPct, 50.5);
  assert.equal(LC.labMeasureReaction({ before: 100, after: 0 }).gainPct, 0);

  assert.equal(LC.labMeasureArmor({ before: 100, after: 0, expectedMult: NaN }).ok, false);
  assert.equal(LC.labMeasureArmor({ before: 100, after: Infinity, expectedMult: 1 }).ok, false);
  const armorLow = LC.labMeasureArmor({ before: 1000, after: 800, expectedMult: 1.25 });
  assert.equal(armorLow.ok, true);
  assert.ok(armorLow.diffPct < 0);
});

test('calcDps applies measured DEF scale to physical attacks only', () => {
  const base = { level: 50, str: 30, dex: 30, luk: 10, agi: 10, vit: 20, int: 50, skillId: 'q', skillLv: 10, targetDefPct: 20 };
  const plain = LC.calcDps(base, LC.calcStats(base));
  const scaled = LC.calcDps({ ...base, calibDefPhysScale: 0.75 }, LC.calcStats(base));
  assert.equal(plain.effDef, 20);
  assert.equal(scaled.effDef, 15);
  assert.equal(scaled.calibDefScale, 0.75);
  assert.ok(Math.abs(scaled.defMult - 0.85) < 1e-9);
  // Physical scale must not change magic damage.
  const mage = { level: 50, int: 50, dex: 30, luk: 10, agi: 10, vit: 20, str: 30, skillId: 'fireball', skillLv: 10, targetMdefPct: 30 };
  const mPlain = LC.calcDps(mage, LC.calcStats(mage));
  const mPhys = LC.calcDps({ ...mage, calibDefPhysScale: 0.5 }, LC.calcStats(mage));
  const mCal = LC.calcDps({ ...mage, calibDefMagicScale: 0.5 }, LC.calcStats(mage));
  assert.equal(mPhys.effDef, mPlain.effDef);
  assert.equal(mCal.effDef, 15);
});

test('calcDps ignores invalid DEF/armor calibration values and keeps pierce math', () => {
  const base = { level: 50, str: 30, dex: 30, skillId: 'q', skillLv: 10, targetDefPct: 20, piercePct: 25 };
  const plain = LC.calcDps(base, LC.calcStats(base));
  for (const bad of [0, -2, NaN, Infinity]) {
    const res = LC.calcDps({ ...base, calibDefPhysScale: bad }, LC.calcStats(base));
    assert.equal(res.effDef, plain.effDef, `scale ${bad}`);
  }
  const scaled = LC.calcDps({ ...base, calibDefPhysScale: 0.75 }, LC.calcStats(base));
  assert.ok(Math.abs(scaled.effDef - 15 * 0.75) < 1e-9);
  const high = LC.calcDps({ ...base, calibDefPhysScale: 99 }, LC.calcStats(base));
  assert.equal(high.calibDefScale, 10);
});

test('calcDps uses measured armor multiplier override for matching armor and damage type', () => {
  const sword = LC.listSimWeapons(99).find((it) => it.wt === 'sword') || LC.listSimWeapons(99).find((it) => it.wt === 'axe');
  const base = { level: 50, str: 30, dex: 30, skillId: 'q', skillLv: 10, weaponName: sword.n, targetArmor: 'heavy' };
  const plain = LC.calcDps(base, LC.calcStats(base));
  const dmgType = plain.dmgType;
  assert.ok(dmgType);
  const key = `heavy|${dmgType}`;
  const over = LC.calcDps({ ...base, calibArmorOverrides: { [key]: 0.9 } }, LC.calcStats(base));
  assert.equal(over.armorMult, 0.9);
  assert.equal(over.armorCalib, 0.9);
  assert.equal(over.baseArmorMult, plain.armorMult);
  assert.ok(over.dps !== plain.dps);
  // Wrong armor key or invalid multiplier must not apply.
  const wrong = LC.calcDps({ ...base, calibArmorOverrides: { 'spirit|slash': 0.9, [key]: -1 } }, LC.calcStats(base));
  assert.equal(wrong.armorMult, plain.armorMult);
  assert.equal(wrong.armorCalib, 0);
  // Magic armor override uses magic attack type.
  const fb = LC.calcDps({ level: 50, int: 50, dex: 30, skillId: 'fireball', targetArmor: 'spirit' });
  const fbOver = LC.calcDps({ level: 50, int: 50, dex: 30, skillId: 'fireball', targetArmor: 'spirit', calibArmorOverrides: { 'spirit|magic': 1.1 } });
  assert.equal(fbOver.armorMult, 1.1);
  assert.notEqual(fbOver.armorMult, fb.armorMult);
});

test('calcDps caps calibrated effective defense and never gives negative damage', () => {
  const base = { level: 50, str: 30, dex: 30, skillId: 'q', skillLv: 10, targetDefPct: 90 };
  const res = LC.calcDps({ ...base, calibDefPhysScale: 99 }, LC.calcStats(base));
  assert.equal(res.calibDefScale, 10);
  assert.equal(res.effDef, 100);
  assert.equal(res.defMult, 0);
  assert.ok(Number.isFinite(res.dps));
  assert.ok(res.dps >= 0);
  const low = LC.calcDps({ ...base, calibDefPhysScale: 0.01 }, LC.calcStats(base));
  assert.equal(low.calibDefScale, 0.1);
  assert.ok(Math.abs(low.effDef - 9) < 1e-9);
});

test('calcDps applies farm calibration factor to final DPS and clamps invalid values', () => {
  const base = { level: 50, str: 30, dex: 30, skillId: 'q', skillLv: 10 };
  const plain = LC.calcDps(base, LC.calcStats(base));
  const boosted = LC.calcDps({ ...base, calibFarmFactor: 1.25 }, LC.calcStats(base));
  assert.equal(plain.farmFactor, 1);
  assert.equal(boosted.farmFactor, 1.25);
  assert.ok(Math.abs(boosted.dps / plain.dps - 1.25) < 1e-9);
  for (const bad of [0, -1, NaN, Infinity]) {
    const res = LC.calcDps({ ...base, calibFarmFactor: bad }, LC.calcStats(base));
    assert.equal(res.farmFactor, 1, `farm factor ${bad}`);
  }
  const high = LC.calcDps({ ...base, calibFarmFactor: 99 }, LC.calcStats(base));
  assert.equal(high.farmFactor, 10);
  assert.ok(high.dps > plain.dps);
});

test('calcStats returns AGI effective stat and AGI attack speed uses cap and soft cap', () => {
  const b0 = { level: 50, str: 30, agi: 0, dex: 30, luk: 10, skillId: 'q', skillLv: 10 };
  const b50 = { ...b0, agi: 50 };
  const bHigh = { ...b0, agi: 200 };
  const r0 = LC.calcDps(b0);
  const r50 = LC.calcDps(b50);
  const rHigh = LC.calcDps(bHigh);
  assert.equal(r0.attackSpeedMult, 1);
  assert.ok(Math.abs(r50.attackSpeedMult - 1.25) < 1e-9);
  assert.equal(rHigh.attackSpeedMult, 1.5);
  assert.ok(Math.abs(r50.attackInterval - r0.attackInterval / 1.25) < 1e-9);
  assert.equal(rHigh.attackInterval, r0.attackInterval / 1.5);
  // Level 50 soft cap is 57.5; points above it count 40%.
  const st = LC.calcStats({ level: 50, agi: 77 });
  assert.ok(Math.abs(st.effAgi - (57.5 + 19.5 * 0.4)) < 1e-9);
  assert.equal(LC.calcStats(b0).effAgi, 0);
});

test('AGI raises normal-attack DPS through faster attack interval', () => {
  const base = { level: 50, str: 30, agi: 0, dex: 30, luk: 10, skillId: 'q', skillLv: 10 };
  const slow = LC.calcDps(base);
  const fast = LC.calcDps({ ...base, agi: 50 });
  assert.ok(slow.normalWindow > 0);
  assert.ok(slow.normalDps > 0);
  assert.ok(slow.normalHitsPerCycle > 0);
  assert.ok(Math.abs(fast.normalDps / slow.normalDps - 1.25) < 1e-9);
  assert.ok(Math.abs(fast.normalHitsPerCycle / slow.normalHitsPerCycle - 1.25) < 1e-9);
  assert.ok(fast.dps > slow.dps);
  // Normal attacks only fill idle time; filling the gap with other skills removes them.
  const full = LC.calcDps({ ...base, otherDelaySec: 2 });
  assert.equal(full.normalWindow, 0);
  assert.equal(full.normalDps, 0);
  // Normal attack damage respects target defense and armor.
  const target = LC.calcDps({ ...base, targetDefPct: 30, targetArmor: 'heavy' });
  assert.ok(target.normalHitDef < slow.normalHitDef);
  assert.ok(target.normalDps < slow.normalDps);
});

test('combo average and normal hit formula are exposed', () => {
  const r = LC.calcDps({ level: 50, str: 30, agi: 20, dex: 30, luk: 10, skillId: 'q', skillLv: 10 });
  assert.ok(Math.abs(r.comboAvg - (1 + 1.15 + 1.8) / 3) < 1e-9);
  const expectedHits = r.normalWindow / r.attackInterval;
  assert.ok(Math.abs(r.normalHitsPerCycle - expectedHits) < 1e-9);
  assert.ok(Math.abs(r.normalDps - (expectedHits * r.normalHitDef) / r.cycleTime) < 1e-9);
  const noWeapon = LC.calcDps({ level: 50, str: 30, agi: 20, dex: 30, luk: 10, skillId: 'q', skillLv: 10, weaponName: '' });
  assert.equal(r.normalHitDef, noWeapon.normalHitDef);
});

test('DEX accuracy is 88% + 0.15% per point, capped at 100%, and lowers miss damage', () => {
  const stats0 = { ...LC.calcStats({ level: 50, str: 30, dex: 0, luk: 10 }), effDex: 0 };
  const stats30 = { ...LC.calcStats({ level: 50, str: 30, dex: 30, luk: 10 }), effDex: 30 };
  const statsHigh = { ...LC.calcStats({ level: 50, str: 30, dex: 80, luk: 10 }), effDex: 100 };
  const base = { level: 50, str: 30, dex: 0, luk: 10, skillId: 'q', skillLv: 10 };
  const r0 = LC.calcDps(base, stats0);
  const r30 = LC.calcDps(base, stats30);
  const rHigh = LC.calcDps(base, statsHigh);
  assert.ok(Math.abs(r0.accuracyPct - 88) < 1e-9);
  assert.ok(Math.abs(r30.accuracyPct - 92.5) < 1e-9);
  assert.equal(rHigh.accuracyPct, 100);
  assert.ok(Math.abs(r0.hitChance - 0.88) < 1e-9);
  assert.ok(Math.abs(r30.directDps / r0.directDps - (92.5 / 88)) < 1e-9);
  assert.ok(Math.abs(r30.normalHitDef / r0.normalHitDef - (92.5 / 88)) < 1e-9);
  assert.ok(r30.dps > r0.dps);
  assert.ok(rHigh.dps > r30.dps);
});

test('DEX raises DPS through both accuracy and faster cast', () => {
  const base = { level: 50, str: 30, int: 50, dex: 0, luk: 10, skillId: 'fireball', skillLv: 10 };
  const low = LC.calcDps(base);
  const high = LC.calcDps({ ...base, dex: 40 });
  assert.ok(high.accuracyPct > low.accuracyPct);
  assert.ok(high.castTime < low.castTime);
  assert.ok(high.dps > low.dps);
});

test('auto order does not starve other skills when a zero-cooldown skill is first', () => {
  const base = {
    level: 47, jobId: 'firemage', str: 10, agi: 10, vit: 20, int: 80, dex: 30, luk: 10,
    skillId: 'fm_ring', skillLevels: { fireball: 10, fm_pillar: 10, fm_ring: 10 },
    skillOrder: ['fireball', 'fm_pillar', 'fm_ring'],
  };
  const all = LC.calcAllSkills(base, LC.calcStats(base));
  assert.equal(all.count, 3);
  for (const r of all.skills) assert.ok(r.casts > 0, `${r.id} should cast at least once`);
  const fireball = all.skills.find((r) => r.id === 'fireball');
  assert.ok(fireball.sharePct < 99, 'fireball must not take all damage');
  const reordered = LC.calcAllSkills({ ...base, skillOrder: ['fm_ring', 'fm_pillar', 'fireball'] }, LC.calcStats(base));
  assert.notEqual(all.totalDps.toFixed(3), reordered.totalDps.toFixed(3));
});
