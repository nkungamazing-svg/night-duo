/* Copyright (c) 2026 Androidmodthai. All rights reserved. */
/* SPDX-License-Identifier: LicenseRef-Androidmodthai-Proprietary */
/* Written authorization from the rights holder is required to modify, bypass licensing, or redistribute this software. See LICENSE.txt. */
// เควสเนื้อเรื่อง — แยกจาก farm.js ขั้น 5 (ย้ายตรง ๆ ไม่เปลี่ยนค่าหรือลำดับการเรียก)
// ไฟล์นี้โหลดหลัง farm-loop.js ใน bundle เดียวกัน จึงเรียกชื่อเดิมจาก farm.js ได้ตรง ๆ

const questTracker = () => visible('#sq [data-f="wk"]');
const storySceneWindow = () => visible('#sq [data-sq="story"]');
const questRewardWindow = () => visible('#sq [data-sq="questdone"]');
const questRewardButton = () => {
  const panel = questRewardWindow();
  return panel && (visible('button[data-a="ok"]', panel) ||
    gameButton(/^(?:Claim Reward|รับรางวัล)$/i, panel));
};
const questInterruption = () => storySceneWindow() || questRewardButton();
const questEvent = () => questInterruption() || storyStep();
const nativeStoryAuto = () => autoOn() &&
  /AUTO/i.test(visible('#sq [data-f="afs"]')?.innerText.trim() || '');
const statusWindow = () => visible('#sq [data-sq="status"]');
const statObjective = /\b(?:spend|allocate|assign)\s+(?:\d+\s+)?(?:stat|attribute)\s+points?\b|(?:แจก|ลง|เพิ่ม|ใช้|อัป|อัพ)\s*(?:\d+\s*)?(?:แต้มสเตตัส|แต้มค่าสถานะ|สเตตัส|ค่าสถานะ|แต้ม)/i;
const campWarpObjective = /^(?:Step\s*\d+\s*:\s*)?Warp\s+(?:back\s+)?to\s+(?:Forest\s+)?Camp\b|วาร์ป(?:กลับ|ไป|มายัง)?(?:ที่)?ค่าย/i;

function storyStep() {
  const tracker = questTracker();
  const row = tracker && visible('div[data-a="w-step"]', tracker);
  if (!row) return null;
  const badge = visible('span[data-a="w-step"]', row);
  const [heading, ...body] = row.innerText.trim().split('\n');
  const action = badge?.innerText.trim() || '';
  const name = heading.startsWith(action) ? heading.slice(action.length).trim() : heading.trim();
  const objective = body.join(' ').trim();
  return { button: badge || row, name, objective, key: `${name}\n${objective}` };
}

async function advanceStoryScene(signal) {
  const scenePage = panel => {
    const count = panel.querySelector('[data-f="count"]')?.textContent.trim();
    const title = panel.querySelector('[data-f="title"]')?.textContent.trim();
    return count ? `${title}\n${count}` : panel.innerText.trim();
  };
  const ready = await waitFor(signal, () => {
    const panel = storySceneWindow();
    if (!panel) return true;
    const next = visible('button[data-c="next"]:enabled', panel);
    return next && /^(Next|Continue|ต่อไป|ถัดไป|ดำเนินต่อ|ดำเนินการต่อ)$/i.test(next.innerText.trim()) && { panel, next };
  }, 4000, 'ฉากเนื้อเรื่องรอปุ่ม Next หรือ Continue', 100);
  if (ready === true) return;
  const page = scenePage(ready.panel);
  const title = ready.panel.querySelector('[data-f="title"]')?.textContent.trim();
  say('กำลังผ่านฉากเนื้อเรื่อง' + (title ? ' · ' + title : ''));
  press(signal, ready.next, 'กดไปหน้าถัดไปของฉากไม่ได้');
  await waitFor(signal, () => {
    const panel = storySceneWindow();
    return !panel || scenePage(panel) !== page;
  }, 4500, 'ฉากเนื้อเรื่องยังไม่เปลี่ยนหน้า' + (title ? ' · ' + title : ''), 100);
}

function readQuestStats() {
  const panel = statusWindow();
  if (!panel) return null;
  const fields = ['[data-f="left"]', '[data-k="str"] .v', '[data-k="agi"] .v'];
  const values = fields.map(selector => visible(selector, panel)?.textContent.trim());
  if (!values.every(value => /^\d+$/.test(value || ''))) return null;
  const [left, str, agi] = values.map(Number);
  return { left, str, agi };
}

async function assignQuestStats(signal, step) {
  if (autoOn()) {
    press(signal, hudAuto(), 'หยุด Quest AUTO ก่อนแจกแต้มไม่ได้');
    await waitFor(signal, () => !autoOn(), 2500, 'เกมยังไม่หยุด Quest AUTO');
  }
  say(step.name + ' · กำลังรีเซ็ตและแจกแต้ม STR ก่อน AGI');

  if (!statusWindow()) press(signal, visible('#sq [data-a="C"]'), 'ไม่พบปุ่ม Status (C)');
  const panel = await waitFor(signal, statusWindow, 2500, 'เปิด Status ไม่สำเร็จ');
  if (!visible('button[data-tab="stats"]', panel)) {
    press(signal, visible('button[data-sqb="fold"]', panel), 'ขยายหน้าต่าง Status ไม่ได้');
  }
  if (!readQuestStats()) {
    press(signal, visible('button[data-tab="stats"]', panel), 'เปิดแท็บ Stat ไม่ได้');
  }
  const beforeReset = await waitFor(signal, readQuestStats, 2500, 'อ่าน STR, AGI หรือ Points Left ไม่ได้');
  if (storyStep()?.key !== step.key) return;

  const resetPanel = statusWindow();
  // The status window offers "Reset Stats" / "คืนแต้มทั้งหมด"; the data-reset hook marks it in both builds.
  const reset = visible('button[data-reset="1"]', resetPanel) ||
    gameButton(/^(?:Reset Stats|คืนแต้มทั้งหมด)/i, resetPanel);
  press(signal, reset, 'ไม่พบปุ่ม Reset Stats ที่ใช้งานได้');
  let stats = await waitFor(signal, () => {
    const current = readQuestStats();
    return current && (current.left > beforeReset.left || current.str < beforeReset.str ||
      current.agi < beforeReset.agi) && current;
  }, 8000, 'ยังยืนยันการรีเซ็ตไม่ได้ · ตรวจหน้า Status', 100);
  let spent = false;
  for (const stat of ['str', 'agi']) {
    while (stats.left > 0) {
      const currentPanel = statusWindow();
      const plus = currentPanel && visible(`button[data-plus="${stat}"]`, currentPanel);
      if (!plus) throw new Error('ไม่พบปุ่มเพิ่ม ' + stat.toUpperCase());
      if (plus.disabled || plus.getAttribute('aria-disabled') === 'true') break;
      press(signal, plus, 'เพิ่ม ' + stat.toUpperCase() + ' ไม่ได้');
      stats = await waitFor(signal, () => {
        const next = readQuestStats();
        return next && next[stat] === stats[stat] + 1 && next.left < stats.left && next;
      }, 2500, 'เกมยังไม่ยืนยันการเพิ่ม ' + stat.toUpperCase(), 75);
      spent = true;
    }
  }
  if (!spent) throw new Error('แต้มยังไม่พอเพิ่ม STR หรือ AGI');
  closeWindow(signal, 'status');
  say('ลง STR ' + stats.str + ' · AGI ' + stats.agi + ' · เหลือ ' + stats.left + ' แต้ม');
}

async function followStoryQuests(signal) {
  while (!signal.aborted) {
    try {
      return await runStoryQuestSteps(signal);
    } catch (error) {
      if (!(error instanceof CharacterDown) || signal.aborted) throw error;
      await respawn(signal, 'กำลังกลับไปทำเควสเดิม');
    }
  }
  return 'หยุดแล้ว';
}

async function runStoryQuestSteps(signal) {
  if (nativeStoryAuto()) startedAuto = true;
  while (storySceneWindow()) await advanceStoryScene(signal);
  const tracker = await waitFor(signal, questTracker, 3500, 'ไม่พบเมนู Quests ในเกม');
  if (!visible('[data-f="work"]', tracker)) {
    press(signal, visible('[data-a="w-fold"]', tracker), 'เปิดตัวติดตาม Quests ไม่ได้');
  }
  const toggle = visible('span[data-a="w-back"]', tracker);
  if (/^(?:Go on|ไปต่อ|เล่นต่อ|ดำเนินต่อ|ดำเนินการต่อ)$/i.test(toggle?.innerText.trim() || '')) press(signal, toggle, 'เปิดเควสเนื้อเรื่องไม่ได้');

  let lastWalk;
  let step = await waitFor(signal, questEvent, 4000, 'เกมยังไม่แสดงขั้นตอนเควสเนื้อเรื่อง');
  while (!signal.aborted) {
    if (nativeStoryAuto()) startedAuto = true;
    if (storySceneWindow()) {
      await advanceStoryScene(signal);
      step = await waitFor(signal, questEvent, 4000, 'จบฉากแล้ว · เกมยังไม่แสดงเควสถัดไป');
      continue;
    }
    const reward = questRewardButton();
    if (reward) {
      const rewardText = questRewardWindow()?.innerText;
      press(signal, reward, 'กดรับรางวัลเควสไม่ได้');
      await waitFor(signal, () => !questRewardButton() || questRewardWindow()?.innerText !== rewardText,
        3000, 'เกมยังไม่ยืนยันการรับรางวัลเควส');
      step = await waitFor(signal, questEvent, 4000,
        'รับรางวัลแล้ว · เกมยังไม่แสดงเควสถัดไป');
      continue;
    }
    if (!step.key) {
      step = await waitFor(signal, questEvent, 4000, 'เกมยังไม่แสดงเควสถัดไป');
      continue;
    }

    const isStatStep = statObjective.test(step.objective);
    const isCampWarp = campWarpObjective.test(step.objective);
    if (isStatStep || isCampWarp) {
      if (isStatStep) await assignQuestStats(signal, step);
      else {
        say(step.name + ' · วาร์ปค่ายกลางป่า 20 เหรียญ');
        await warpToForestCamp(signal, { stillRequested: () => storyStep()?.key === step.key });
      }
      step = await waitFor(signal, () => {
        const next = storyStep();
        return questInterruption() || (next && next.key !== step.key && next);
      }, 6500, 'เกมยังแสดงขั้นตอนเดิม · ' + step.name + ' · ' + step.objective);
      continue;
    }

    if (!autoOn() || !startedAuto) {
      if (lastWalk === step.key) {
        return 'Quest AUTO รอที่ ' + step.name + (step.objective ? ' · ' + step.objective : '');
      }
      if (autoOn()) {
        press(signal, hudAuto(), 'หยุด AUTO รอบเดิมไม่ได้');
        await waitFor(signal, () => !autoOn(), 2500, 'เกมยังไม่หยุด AUTO รอบเดิม');
      }
      say('กำลังเริ่มเควส ' + step.name);
      const current = await waitFor(signal, questEvent, 4000, 'เกมยังไม่แสดงขั้นตอนเควสถัดไป');
      if (current.key !== step.key) {
        step = current;
        continue;
      }
      press(signal, current.button, 'กดเดินเควสไม่ได้');
      lastWalk = step.key;
      startedAuto = true;
      await waitFor(signal, () => autoOn() || questInterruption() || (storyStep()?.key || step.key) !== step.key,
        4500, 'เกมยังไม่เริ่ม Quest AUTO · ' + step.name);
    } else {
      startedAuto = true;
    }

    say(step.name + (step.objective ? ' · ' + step.objective : ''));
    let autoStoppedAt;
    const result = await waitFor(signal, () => {
      if (questInterruption()) return true;
      const next = storyStep();
      if (next && next.key !== step.key) return next;
      if (autoOn()) {
        autoStoppedAt = undefined;
        return false;
      }
      // AUTO can turn off before the death screen appears.
      if (autoStoppedAt == null) autoStoppedAt = performance.now();
      return performance.now() - autoStoppedAt >= 1200;
    }, 180000, 'เควสยังไม่เปลี่ยน · ' + step.name + (step.objective ? ' · ' + step.objective : ''), 400);
    if (result !== true) step = result;
  }
  return 'หยุดแล้ว';
}
