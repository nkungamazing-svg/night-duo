/* Copyright (c) 2026 Androidmodthai. All rights reserved. */
/* SPDX-License-Identifier: LicenseRef-Androidmodthai-Proprietary */
/* Written authorization from the rights holder is required to modify, bypass licensing, or redistribute this software. See LICENSE.txt. */
// ตัวรันรอบเริ่ม/หยุด เริ่มใหม่เมื่อหยุด และตัวช่วยเช็กก่อนทดสอบ — แยกจาก farm.js ขั้น 6

function startHelper(action, farmDestination) {
  if (restartTimer) {
    clearTimeout(restartTimer);
    restartTimer = null;
  }
  const controller = new AbortController();
  run = controller;
  summary.classList.add('is-running');
  summary.title = 'MR.Camp · ทำงานอยู่ — คลิกเพื่อเปิด · ลากเพื่อย้าย';
  licenseStop = null;
  trackingFarm = Boolean(farmDestination);
  runStartedAt = performance.now();
  farmRun = farmDestination ? { action, destination: farmDestination } : null;
  document.documentElement.classList.remove('nightcamp-helper-off');
  // สุ่มเกณฑ์ % ของรอบนี้ ±5 จุดเปอร์เซ็นต์จากค่าที่ตั้งไว้ (UI ไม่เปลี่ยน)
  rollRunThresholds();
  if (trackingFarm) say('เริ่มฟาร์ม · ' + farmDestination);
  if (trackingFarm) debugLog({ stage: 'farm-start', phase: 'start', ...debugState(), dest: String(farmDestination || '').slice(0, 80) });
  applyAutoPotionLines();
  // โหมดสกิล: เก็บค่า AUTO เดิมในเกมไว้ก่อนเริ่มรอบ แล้วให้เกมตีธรรมดาอย่างเดียว
  if (trackingFarm && skillModeEnabled) {
    if (!applySkillModeAuto()) say('ตั้งตีธรรมดาอย่างเดียวไม่ได้ · เปิดโหมดสกิลต่อโดยไม่แก้ AUTO ของเกม');
  }
  reportHelperState('running', farmDestination || modeSelect.value);
  runDone = runHelper(controller, action, farmDestination);
  return runDone;
}

async function runHelper(controller, action, farmDestination) {
  startButton.blur();
  startButton.textContent = 'หยุด';
  startButton.classList.add('is-stop');
  loadButton.disabled = true;
  setTestActionsDisabled(true);
  modeSelect.disabled = miningMaterials.disabled = oreSelect.disabled = mineMapSelect.disabled =
    warpToggle.disabled = hopToggle.disabled = recordButton.disabled = true;
  // เปลี่ยนสดระหว่างทำงานได้: ติ๊กขาย/ฝาก + เกรด, % ทุกตัว, ยา HP/SP, พัก, วาร์ปเลือดน้อย,
  // ซ่อม, เติมเลือดตอนเดินทาง, วาร์ปหลังตาย, เริ่มใหม่เมื่อหยุด, เติมยาที่ค่าย
  // loop อ่านค่าใหม่ทุกครั้งหรือ handler อัปเดตตัวแปรทันที เลยไม่ต้องกดหยุดก่อน
  // ล็อกต่อ: แมพฟาร์ม/โหมด/จุดปักหมุด/สายแร่ (เปลี่ยนกลางรอบจะหลงปลายทาง)
  mapPicker.disabled = mapSelect.disabled = mapSearch.disabled = mapSort.disabled = true;
  lowWarpAtSelect.disabled = !lowWarpEnabled;
  if (toggleFarmSpotButton) toggleFarmSpotButton.disabled = true;
  setMapMenu(false);
  const { signal } = controller;
  let outcome;
  let failed = false;
  try {
    outcome = await action(signal);
  } catch (error) {
    failed = !signal.aborted;
    outcome = signal.aborted ? 'หยุดแล้ว' : error?.message || 'เกิดข้อผิดพลาดระหว่างทำงาน';
  } finally {
    runThresholds = null;
    trackingFarm = false;
    say(licenseStop?.message || outcome);
    const changingToShop = signal.reason === switchToShop;
    const userStopped = Boolean(controller.userStop) || changingToShop;
    const preserveMonsterAuto = signal.aborted && !changingToShop && !licenseStop && modeSelect.value === 'farm' &&
      signal.reason !== farmWatchRecoverSignal;
    const leavingAutoOn = preserveMonsterAuto && autoOn();
    if (!changingToShop && !preserveMonsterAuto && !licenseStop && startedAuto && autoOn()) hudAuto()?.click();
    if (!leavingAutoOn || walkingToDestination) {
      const map = mapWindow();
      const cancel = map && gameButton(/^Cancel navigation$|^ยกเลิกการนำทาง/i, map);
      if (controller.signal.aborted) cancel?.click();
      if (walkingToDestination) {
        const canvas = visible('canvas#view');
        if (canvas && !returnToCamp() && !(controller.signal.aborted && cancel)) {
          await nightCampMining.holdKeys(canvas, ['a'], 60, new AbortController().signal)
            .catch(() => {});
        }
      }
    }
    walkingToDestination = false;
    if (preserveMonsterAuto && !licenseStop && nightCampLicense.allowed()) {
      autoHandoff = new AbortController();
      try {
        await keepMonsterAutoAfterStop(savedFarmSpot(mapSelect.value), autoHandoff.signal);
      } finally {
        autoHandoff = null;
      }
    }
    if (licenseStop) {
      outcome = licenseStop.message;
      say(outcome);
      await licenseStop.autoStopped;
    }
    // คืนค่า AUTO เดิมชุดสกิลของเกมทุกทางออกของรอบฟาร์ม ไม่ว่าจบแบบไหน
    if (savedAutoSkillSet) restoreSkillModeAuto();
    startedAuto = false;
    // ปิดธง AUTO ก่อนส่ง stopped: ต่อให้ออกจากวง AUTO แบบไม่มี finally ใดเผลอข้าม
    reportGameAuto(false);
    run = null;
    summary.classList.remove('is-running');
    summary.title = 'MR.Camp — คลิกเพื่อเปิด · ลากเพื่อย้าย';
    reportHelperState('stopped', outcome || 'จบงาน', {
      userStopped, noDiscordNotify: noDiscordNotify || signal.reason === farmWatchRecoverSignal });
    startButton.textContent = 'เริ่ม';
    startButton.classList.remove('is-stop');
    modeSelect.disabled = miningMaterials.disabled = oreSelect.disabled = mineMapSelect.disabled =
      warpToggle.disabled = hopToggle.disabled = recordButton.disabled = false;
    loadButton.disabled = startButton.disabled = mapPicker.disabled = mapSelect.disabled = mapSearch.disabled = mapSort.disabled = false;
    farmWarpToggle.disabled = sellToggle.disabled = depositEquipToggle.disabled = depositMaterialsToggle.disabled = sellEquipToggle.disabled = autoRepairToggle.disabled = travelHealToggle.disabled = false;
    if (repairEveryToggle) repairEveryToggle.disabled = false;
    sellAtSelect.disabled = repairAtSelect.disabled = travelHealAtSelect.disabled = hpPotionSelect.disabled =
      bossEscapeToggle.disabled = bossEscapeMapSelect.disabled = false;
      spPotionSelect.disabled = autoRestToggle.disabled = lowWarpToggle.disabled = false;
    lowWarpAtSelect.disabled = !lowWarpEnabled;
    restockToggle.disabled = restockEdit.disabled = autoRestartToggle.disabled = false;
    if (toggleFarmSpotButton) toggleFarmSpotButton.disabled = false;
    setTestActionsDisabled(false);
    if (farmDestination) {
      const stoppedByHelper = !signal.aborted || Boolean(licenseStop) ||
        signal.reason === farmWatchRecoverSignal;
      const stopMessage = stoppedByHelper ? 'บอทหยุดเอง · ' + outcome
        : changingToShop ? 'หยุดฟาร์มเพื่อไปร้าน' : 'กดหยุดฟาร์ม · ' + status.textContent;
      recordFarmEvent(stopMessage);
      if (stoppedByHelper && !userStopped && signal.reason !== farmWatchRecoverSignal &&
          stopVoiceToggle.checked) void playStopVoice();
      const byWatchdog = signal.reason === farmWatchRecoverSignal;
      scheduleFarmRestart({
        failed: failed || byWatchdog,
        aborted: signal.aborted && !byWatchdog,
        stoppedByHelper, userStopped: userStopped && !byWatchdog,
        allowRestart: byWatchdog });
    }
  }
}

// เริ่มใหม่เมื่อหยุด: เริ่มรอบฟาร์มอีกครั้งเมื่อบอทหยุดเองจากข้อผิดพลาด
// ไม่เริ่มเมื่อผู้ใช้กดหยุด, สลับโหมด หรือไลเซนส์หลุด
function scheduleFarmRestart({ failed, aborted, stoppedByHelper, userStopped,
  allowRestart = false, restartCap = farmRestartLimit }) {
  if (!failed || aborted || !stoppedByHelper || userStopped) return;
  // เคส watchdog ขอเริ่มใหม่เองแม้ผู้ใช้ไม่ได้ติ๊กเริ่มใหม่อัตโนมัติไว้ แต่ยังใช้เพดานเดียวกัน
  if ((!autoRestartToggle.checked && !allowRestart) || !farmRun || restartTimer) return;
  if (performance.now() - runStartedAt >= farmRestartResetMs) restartCount = 0;
  if (restartCount >= restartCap) {
    restartCount = 0;
    say('บอทหยุดเอง · เริ่มใหม่อัตโนมัติครบ ' + restartCap + ' ครั้งแล้ว · รอตรวจด้วยตัวเอง');
    return;
  }
  restartCount += 1;
  const attempt = restartCount;
  const plan = farmRun;
  say('บอทหยุดเอง · เริ่มใหม่ใน ' + (farmRestartDelayMs / 1000) + ' วินาที (' + attempt + '/' + restartCap + ')');
  restartTimer = setTimeout(() => {
    restartTimer = null;
    if (run || modeSelect.value !== 'farm' || !nightCampLicense.allowed()) return;
    say('เริ่มฟาร์มใหม่อัตโนมัติ · ลอง ' + attempt + '/' + restartCap);
    startHelper(plan.action, plan.destination);
  }, farmRestartDelayMs);
}

function testBlocked() {
  if (!nightCampLicense.allowed()) return say('ยังใช้งานไม่ได้ · ตรวจไลเซนส์ก่อน');
  if (run) return say('กำลังทำงานอยู่ · กด “หยุด” ก่อนเริ่มทดสอบ');
  if (scanning) return say('กำลังอ่านแผนที่ · รอสักครู่แล้วกดอีกครั้ง');
  if (recording) return say('กำลังจำรูปสายแร่ · กดยกเลิกก่อน');
}
