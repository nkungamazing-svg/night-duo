import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { LAB_JOBS } from '../telemetry/lib/lab-jobs.js';
import { SKILLS, JOBS } from '../telemetry/lib/catalog.js';
import { jobPath, jobSkillTree, checkSkillBuild, autoSkillOrder, POINTS_PER_JOB_LEVEL } from '../telemetry/lib/lab-skill-plan.js';
import LabCalc from '../telemetry/lib/lab-calc.js';
import LabStore from '../telemetry/lib/lab-store.js';

test('every job and catalog skill has a tree row and every prerequisite resolves inside the job path', () => {
  for (const jobId of Object.keys(JOBS)) assert.ok(LAB_JOBS[jobId] && LAB_JOBS[jobId].sk, `missing job ${jobId}`);
  for (const id of Object.keys(SKILLS)) {
    const job = SKILLS[id].job;
    if (!job) continue;
    assert.ok(LAB_JOBS[job] && LAB_JOBS[job].sk[id], `missing skill ${id} in ${job}`);
  }
  for (const jobId of Object.keys(LAB_JOBS)) {
    const path = jobPath(jobId);
    assert.equal(path[path.length - 1], jobId);
    const tree = jobSkillTree(jobId);
    for (const jid of path) {
      for (const [sid, row] of Object.entries(LAB_JOBS[jid].sk || {})) {
        for (const [rid, lv] of row.req || []) {
          assert.ok(Number.isInteger(lv) && lv >= 1, `${sid} bad req level`);
          assert.ok(path.some((p) => LAB_JOBS[p].sk[rid]), `${jobId}: ${sid} requires ${rid} outside its path`);
        }
      }
    }
  }
});

test('skill build check validates cross-job prerequisites, max levels and point budget', () => {
  const base = { ar_bowmastery: 1, ar_doubleshot: 5, ar_owl: 5, gale: 5, rg_piercer: 5, rg_truesight: 5 };
  const ok = checkSkillBuild('ranger', base, 12);
  assert.equal(ok.ok, true);
  assert.equal(ok.spent, 10, 'only current job skills count toward the current job budget');
  assert.equal(ok.pathSpent, 26);
  assert.equal(ok.available, (12 - 1) * POINTS_PER_JOB_LEVEL);
  assert.equal(ok.remaining, ok.available - 10);
  const missing = checkSkillBuild('ranger', { rg_truesight: 5 }, 12);
  assert.equal(missing.ok, false);
  const bad = missing.issues.find((x) => x.type === 'missing-req' && x.skillId === 'rg_truesight');
  assert.ok(bad);
  assert.equal(bad.reqId, 'ar_owl');
  assert.equal(bad.have, 0);
  const lowOw = checkSkillBuild('ranger', { ar_owl: 2, rg_truesight: 5 }, 12);
  assert.ok(lowOw.issues.some((x) => x.type === 'missing-req' && x.need === 5 && x.have === 2));
  const over = checkSkillBuild('ranger', base, 5);
  assert.equal(over.available, 4);
  assert.equal(over.over, 6);
  assert.ok(over.issues.some((x) => x.type === 'over-budget'));
  const maxed = checkSkillBuild('ranger', { rg_triple: 99 }, 50);
  assert.ok(maxed.issues.some((x) => x.type === 'overmax' && x.max === SKILLS.rg_triple.max));
  const orderBad = checkSkillBuild('ranger', base, 12, ['rg_truesight', 'rg_piercer', 'gale', 'ar_owl']);
  assert.ok(orderBad.issues.some((x) => x.type === 'order-req' && x.skillId === 'rg_truesight' && x.reqId === 'ar_owl'));
  const orderGood = checkSkillBuild('ranger', base, 12, ['ar_owl', 'ar_bowmastery', 'gale', 'rg_piercer', 'rg_truesight', 'ar_doubleshot']);
  assert.ok(!orderGood.issues.some((x) => x.type === 'order-req'));
  const unknown = checkSkillBuild('ranger', { not_a_skill: 3, rg_triple: 1 }, 0);
  assert.deepEqual(unknown.unknown, ['not_a_skill']);
  assert.equal(unknown.hasJobLv, false);
  assert.equal(unknown.available, null);
  assert.equal(unknown.spent, 1);
  const badInput = checkSkillBuild('ranger', { rg_triple: NaN, rg_piercer: 'x', __proto__: { polluted: 1 } }, 'abc');
  assert.equal(badInput.spent, 0);
  assert.equal(({}).polluted, undefined);
});

test('real auto order comes from premium order, game auto order or hotbar and ignores unknown/unlearned skills', () => {
  const pack = {
    buildFull: {
      name: 'Hero', job: 'ranger', lv: 60, jobLv: 18,
      skills: { rg_piercer: 5, rg_storm: 2, gale: 5, rg_truesight: 4, ar_owl: 5 },
      auto: { skills: true, slots: { rg_storm: true, rg_piercer: true } },
      autoPremium: { Hero: { skillMode: 1, skillOrder: ['rg_truesight', 'rg_piercer', 'nope', 'rg_triple'] } },
    },
  };
  const b = LabCalc.labBuildFromGame(pack);
  assert.equal(b.jobLv, 18);
  assert.deepEqual(b.skillLevels, { rg_piercer: 5, rg_storm: 2, gale: 5, rg_truesight: 4, ar_owl: 5 });
  assert.deepEqual(b.skillOrder, ['rg_truesight', 'rg_piercer']);

  const pack2 = JSON.parse(JSON.stringify(pack));
  delete pack2.buildFull.autoPremium;
  pack2.buildFull.hotbar = ['gale', 'rg_storm', 'rg_piercer'];
  const info = autoSkillOrder(pack2.buildFull, 'ranger');
  assert.equal(info.source, 'auto.slots');
  assert.deepEqual(info.order, ['rg_storm', 'rg_piercer']);
  pack2.buildFull.auto = { skills: true };
  const info2 = autoSkillOrder(pack2.buildFull, 'ranger');
  assert.equal(info2.source, 'hotbar');
  assert.deepEqual(info2.order, ['gale', 'rg_storm', 'rg_piercer']);
  const fallback = autoSkillOrder({ name: 'X', job: 'ranger', skills: { rg_storm: 2, rg_piercer: 3 } }, 'ranger');
  assert.equal(fallback.source, 'skills-order');
  assert.deepEqual(fallback.order, ['rg_storm', 'rg_piercer']);
  assert.equal(fallback.autoSkills, null);
});

test('calcAllSkills calculates every learned damage skill in order, with per-skill runes and one normal-attack share', () => {
  const pack = {
    me: { name: 'Hero', jobLv: 30 },
    buildFull: {
      name: 'Hero', job: 'ranger', lv: 70,
      base: { str: 10, agi: 40, vit: 20, int: 5, dex: 70, luk: 30 },
      skills: { rg_piercer: 5, rg_storm: 2, gale: 5, rg_truesight: 4, ar_owl: 5, ar_doubleshot: 5 },
      auto: { skills: true },
      autoPremium: { Hero: { skillOrder: ['rg_piercer', 'rg_storm', 'gale'] } },
      buildLoot: { runes: { rg_piercer: ['focus:2:0:0'], gale: ['haste:1:0:0'] } },
    },
  };
  const b = LabCalc.labBuildFromGame(pack);
  const stats = LabCalc.calcStats(b);
  const all = LabCalc.calcAllSkills(b, stats);
  assert.deepEqual(all.order, ['rg_piercer', 'rg_storm', 'gale']);
  assert.equal(all.count, 3, 'buff skills are kept in skillLevels but are not counted as damage skills');
  assert.equal(all.skills[0].id, 'rg_piercer');
  assert.equal(all.skills[0].lv, 5);
  assert.equal(all.skills[0].runeId, 'focus');
  assert.equal(all.skills[1].id, 'rg_storm');
  assert.equal(all.skills[1].lv, 2);
  assert.equal(all.skills[2].runeId, 'haste');
  const sum = all.skills.reduce((s, r) => s + r.dps, 0);
  assert.ok(all.skillDps > 0 && all.skillDps <= sum + 1e-6);
  assert.ok(Math.abs(all.totalDps - (all.skillDps + all.normalDps)) < 1e-6);
  assert.ok(Math.abs(all.skills.reduce((s, r) => s + r.sharePct, 0) - (all.totalDps > 0 ? (all.skillDps / all.totalDps) * 100 : 0)) < 0.01);
  // Normal attacks are counted once, not once per skill.
  const eachNormal = LabCalc.calcDps(Object.assign({}, b, { skillId: 'rg_piercer', skillLv: 5, otherDelaySec: 0 }), stats).normalDps;
  assert.ok(all.normalDps < eachNormal * 3 + 1e-6);
  // Changing the auto order changes which ready skill casts first, so the total DPS changes.
  const rev = LabCalc.calcAllSkills(b, stats, ['gale', 'rg_storm', 'rg_piercer']);
  assert.deepEqual(rev.order, ['gale', 'rg_storm', 'rg_piercer']);
  assert.ok(Math.abs(rev.totalDps - all.totalDps) > 1e-6, 'auto order changes total DPS');
  assert.ok(Math.abs(rev.totalDps - (rev.skillDps + rev.normalDps)) < 1e-6);
  for (const r of rev.skills) assert.ok(Number.isFinite(r.dps) && r.dps >= 0 && Number.isFinite(r.casts));
  // A skill level change changes that skill's DPS.
  const high = LabCalc.calcAllSkills(Object.assign({}, b, { skillLevels: Object.assign({}, b.skillLevels, { rg_storm: 10 }) }), stats);
  const pick = (r) => r.skills.find((x) => x.id === 'rg_storm').dps;
  assert.ok(pick(high) > pick(all));
});

test('game build with every job skill and malformed values never breaks DPS or storage', () => {
  const ranger = Object.keys(LAB_JOBS.ranger.sk);
  const skills = {};
  ranger.forEach((id, i) => { skills[id] = (i % 10) + 1; });
  const b = LabCalc.labBuildFromGame({
    buildFull: {
      job: 'ranger', lv: 80,
      skills,
      buildLoot: { runes: { rg_piercer: ['focus:2:0:0'], bad: 'x', __proto__: {} } },
    },
  });
  const all = LabCalc.calcAllSkills(b);
  assert.ok(Array.isArray(all.skills));
  assert.ok(all.count >= 1);
  for (const r of all.skills) {
    assert.ok(Number.isFinite(r.dps) && r.dps >= 0);
    assert.ok(Number.isFinite(r.sharePct));
  }
  assert.ok(Number.isFinite(all.totalDps));
  const broken = LabCalc.calcAllSkills({ jobId: 'ranger', skillId: 'rg_piercer', skillLv: 5, skillLevels: { rg_piercer: NaN, rg_storm: 'bad' }, skillOrder: ['rg_storm', 123] });
  assert.ok(Number.isFinite(broken.totalDps));
  const huge = LabCalc.labBuildFromGame({ buildFull: null, me: null });
  assert.equal(huge.jobLv, 0);
  assert.deepEqual(huge.skillLevels, {});
  assert.ok(huge.skillId);
});

test('lab store sanitizes saved skill levels, runes and auto order', () => {
  const base = {
    level: 50, jobId: 'ranger', skillId: 'rg_piercer', skillLv: 5, jobLv: 0,
    runeId: '', runeTier: 0, gear: {}, board: { dot: 0, runes: 0, rhythm: 0, pierce: 0 }, relics: [],
    skillLevels: {}, skillRunes: {}, skillOrder: [],
  };
  const saved = {
    jobLv: 999,
    skillLevels: { rg_piercer: 5, rg_storm: 999, bad: -1, __proto__: { x: 1 } },
    skillRunes: { rg_piercer: ['focus:2:0:0', 5, '', 'x'.repeat(100)], bad: 'nope' },
    skillOrder: ['rg_piercer', 4, '', 'rg_storm'],
  };
  const out = LabStore.sanitizeLabCalc(saved, base);
  assert.equal(out.jobLv, 50);
  assert.equal(out.skillLevels.rg_piercer, 5);
  assert.equal(out.skillLevels.rg_storm, 20);
  assert.equal(out.skillLevels.bad, undefined);
  assert.equal(({}).x, undefined);
  assert.equal(out.skillRunes.rg_piercer.length, 2);
  assert.equal(out.skillRunes.rg_piercer[1].length, 40);
  assert.equal(out.skillRunes.bad, undefined);
  assert.deepEqual(out.skillOrder, ['rg_piercer', 'rg_storm']);
  const badSaved = LabStore.sanitizeLabCalc({ skillLevels: 'x', skillRunes: [], skillOrder: 'rg_piercer', jobLv: 'abc' }, base);
  assert.deepEqual(badSaved.skillLevels, {});
  assert.deepEqual(badSaved.skillRunes, {});
  assert.deepEqual(badSaved.skillOrder, []);
  assert.equal(badSaved.jobLv, 0);
});
