/* Copyright (c) 2026 Androidmodthai. All rights reserved. */
/* SPDX-License-Identifier: LicenseRef-Androidmodthai-Proprietary */
/* Written authorization from the rights holder is required to modify, bypass licensing, or redistribute this software. See LICENSE.txt. */
// หัวใจวงฟาร์ม — แยกจาก farm.js ขั้น 5 (ย้ายตรง ๆ ไม่เปลี่ยนค่าหรือลำดับการเรียก)
// ไฟล์นี้โหลดหลัง farm-potions.js ใน bundle เดียวกัน จึงเรียกชื่อเดิมจาก farm.js ได้ตรง ๆ

async function farm(signal, destination, shouldSell) {
  const spot = savedFarmSpot(destination);
  const runStep = farmStepRunner(signal);
  let revivedAt = null;
  const revive = async message => {
    await respawn(signal, message, runStep, { retryClick: true });
    revivedAt = performance.now();
  };
  const buyingPotions = restockMethod === 'buy';
  const counts = farmPotions.map(() => ({ badge: null, text: '' }));
  const potionShortage = () => {
    const empty = farmPotions.filter((_, index) => {
      const entry = counts[index];
      const badge = visible(`#sq button[data-a="pot${index + 1}"] [data-f="n"]`);
      if (badge) entry.badge = badge;
      const text = entry.badge?.textContent.trim();
      if (/^\d+(?:,\d{3})*$/.test(text || '')) entry.text = text;
      return entry.text === '0';
    });
    return empty.length ? empty.join('และ') + 'หมด' : '';
  };
  let handledWarning = false;
  let retryRepair = false;
  let salePending = false;
  let restockedForSale = false;
  let recheckShopOnReturn = false;
  let reopenAutoPanel = false;
  let nextLowWarpAt = 0;
  let bossEscapeState = null; // { spare, bossMap, bossId, since }
  let nextBossEscapeAt = 0; // เวลาเย็นตัวหลังหนีไม่สำเร็จ กันวนวาร์ปหนีซ้ำตอนบอสยังอยู่ในสแน็ปช็อต
  const bossEscapeEnabled = () => bossEscapeToggle.checked && Boolean(readBossEscapeMap());
  // ฟาร์มที่แมพสำรองต่อ: วาร์ปไปแมพที่เลือก (ต้องวาร์ปตรงได้ ไม่ใช่ดัน) แล้วเปิด AUTO
  const travelToBossEscape = async (spareName) => {
    const spare = maps.get(spareName);
    if (!spare) throw new Error('แมพสำรองหนีบอสไม่มีในรายการแมพ · โหลดแมพก่อน');
    if (autoOn()) press(signal, hudAuto(), 'หยุด AUTO ไม่ได้');
    say('เจอบอสเกิด · หนีไปแมพสำรอง ' + mapLabel(spareName) + ' · แชนแนลเดิม');
    maps.set(spareName, spare);
    const warpPlan = farmWarpToggle.checked ? { revivedAt: null, sent: false } : null;
    await runStep(() => travel(signal, spareName, null, warpPlan, null));
    const spareId = spare.path?.at(-1);
    const live = farmSpotGame('read');
    if (!spareId) throw new Error('แมพสำรองไม่มีรหัสแมพจริง · โหลดแมพก่อน');
    if (!live?.map) throw new Error('ยังยืนยันแมพปัจจุบันไม่ได้หลังวาร์ปหนีบอส');
    if (live.map !== spareId) throw new Error('ยังไม่ถึงแมพสำรอง · อยู่ ' + live.map);
    if (!autoOn()) await runStep(() => startFarming(signal, null, null));
    say('กำลังฟาร์มที่แมพสำรอง ' + mapLabel(spareName) + ' · รอกลับจุดเดิมเมื่อบอสหมดเวลา');
    debugLog({ stage: 'farm-boss-spare', phase: 'end', ...debugState(), dest: String(mapLabel(spareName) || '').slice(0, 80) });
  };
  const checkFarmNeeds = () => {
    const health = healthRatio({ hudOnly: true });
    if (health === 0) throw new CharacterDown('ตัวละครล้ม');
    if (lowWarpEnabled && autoOn() && health !== null && health > 0 && health <= activeLowWarpAt() &&
        performance.now() >= nextLowWarpAt) {
      throw new LowHpWarp();
    }
    checkAlive();
    // หนีบอสตอนฟาร์ม: เห็นบอสมีชีวิตในแมพนี้ขณะ AUTO เปิดอยู่ -> หยุด AUTO แล้วโยนไปขั้นหนี
    // เงื่อนไขต้องครบ: ติ๊กไว้ เลือกแมพสำรองแล้ว อยู่แมพฟาร์มหลัก (ไม่ใช่แมพสำรองเอง) และ AUTO เปิดจริง
    if (bossEscapeEnabled() && autoOn() && !bossEscapeState &&
        performance.now() >= nextBossEscapeAt) {
      const spareName = readBossEscapeMap();
      const spareId = maps.get(spareName)?.path?.at(-1);
      const live = farmSpotGame('read');
      const hereId = live?.map || null;
      if (spareName && hereId && hereId !== spareId) {
        const boss = liveBossHere();
        // boss.map ต้องตรงแมพปัจจุบันเท่านั้น: ถ้าสแน็ปช็อตยังเป็นของแมพเดิมจะ map ไม่ตรงและไม่หนี
        if (boss && boss.map === hereId) throw new BossEscapeNeeded(boss);
      }
    }
    salePending ||= sellToggle.checked && ((weight() ?? 0) >= activeSellAt() || Boolean(weightPrompt()));
    const shortage = potionShortage();
    if (restockEnabled) {
      const checkBeforeSale = !buyingPotions && salePending && !restockedForSale;
      const settings = buyingPotions ? purchaseSettings : restockSettings;
      const potions = settings.map((potion, index) => ({ ...potion, index })).filter(potion => {
        if (potion.size === 'off') return false;
        const stock = potionStock(potion);
        return stock !== null && (stock <= potion.threshold ||
          (checkBeforeSale && stock < minimumPotionsBeforeSale));
      });
      if (potions.length) throw new RestockRequested(potions, shortage);
    }
    if (shortage) throw new PotionsEmpty(shortage);
    const warning = autoRepairToggle.checked && weaponRepairWarning();
    if (!warning) handledWarning = false;
    if (retryRepair || (warning && !handledWarning)) {
      handledWarning = true;
      throw new RepairRequested();
    }
  };
  const healBeforeAuto = travelHealPoll(signal);
  const assistBeforeAuto = () => {
    checkFarmNeeds();
    healBeforeAuto();
  };

  async function ensureFarmAuto(arrivalZone, onPoll = assistBeforeAuto) {
    checkFarmNeeds();
    // วาร์ป UI ใหม่เพิ่งเปลี่ยน: ชื่อโซนในหัว HUD ยังเป็นโซนเก่าชั่วคราว และ map id จริง
    // อาจยังมาไม่ทันจังหวะแรกที่เช็กหลัง travel จบ ถ้าตีว่า "ยังไม่ถึง" ทันทีจะคืน false
    // เงียบ ๆ แล้วลูปหลัก continue -> วนวาร์ป/เดินทางใหม่ ไม่เปิดหน้าต่าง AUTO เลย
    // ให้รอ map id ตรงปลายทางสูงสุด 8 วินาทีก่อนตัดสิน (ยกเว้นมีจุดปักหมุด ซึ่งตรวจแยกอยู่แล้ว)
    const targetMapId = maps.get(destination)?.path?.at(-1);
    const readArrivedByMapId = () => {
      const liveMapId = farmSpotGame('read')?.map;
      if (!targetMapId || typeof liveMapId !== 'string' || !liveMapId) return null;
      return liveMapId === targetMapId;
    };
    if (!spot && readArrivedByMapId() !== true && targetMapId) {
      try {
        await runStep(() => waitFor(signal, () => readArrivedByMapId() === true, 8000,
          'ยังยืนยันแมพปลายทางไม่ได้', 200, false, onPoll), { confirmationOnly: true });
      } catch {
        // ไม่ตรงหรืออ่านไม่ได้เลย ให้โซนเดิมตัดสินต่อตามโค้ดด้านล่าง ไม่เงียบข้าม AUTO
      }
    }
    const zone = currentZone();
    if (readArrivedByMapId() === false) return false;
    if (readArrivedByMapId() !== true && !spot && zone && zone !== arrivalZone && !atDestination(destination)) return false;

    if (autoOn() || reopenAutoPanel) {
      closeWindow(signal, 'auto');
      await waitFor(signal, () => !autoWindow(), 2500, 'ปิดหน้าต่าง Auto Farm ไม่สำเร็จ');
    }
    if (spot && autoOn()) {
      press(signal, hudAuto(), 'หยุด AUTO เพื่อกลับจุดฟาร์มไม่ได้');
      await waitFor(signal, () => !autoOn(), 2500, 'เกมยังไม่หยุด AUTO ก่อนเดินเข้าจุด', 150, false, onPoll);
    }
    if (!autoOn()) {
      reopenAutoPanel = autoRestartToggle.checked;
      if (spot) await walkToSavedFarmSpot(signal, spot, onPoll);
      say('ถึง ' + mapLabel(destination) + ' แล้ว · กำลังเปิด AUTO');
      await startFarming(signal, onPoll, spot);
      say('กำลังฟาร์มที่ ' + mapLabel(destination) + (spot ? ' · จุดที่บันทึก' : ''));
    }
    reopenAutoPanel = false;
    return true;
  }

  while (!signal.aborted) {
    try {
      checkFarmNeeds();
      await runStep(() => waitFor(signal, () => hudAuto() && weight() !== null, 3500,
        'กรุณาเข้าเล่นด้วยตัวละครและใช้หน้าจอเกมแบบเดิม'));
      checkFarmNeeds();
      if (salePending || weight() >= activeSellAt() || weightPrompt()) {
        if (!sellToggle.checked) throw new Error(`กระเป๋าถึง ${Math.round(activeSellAt() * 100)}% ระบบรอให้คุณจัดการของ`);
        await sellMaterials(signal, runStep, { warpBeforeSale: true, onTravelPoll: healBeforeAuto });
        salePending = restockedForSale = false;
        recheckShopOnReturn = true;
      } else {
        closeShopWindows(signal);
      }
      if (repairAll()) await runStep(() => dismissRepairWindow(signal));
      const warpPlan = farmWarpToggle.checked ? { revivedAt, sent: false } : null;
      await runStep(() => travel(signal, destination, assistBeforeAuto, warpPlan, spot));
      revivedAt = null;
      checkFarmNeeds();
      if (repairAll()) await runStep(() => dismissRepairWindow(signal));
      const arrivalZone = currentZone();
      {
        const targetId = maps.get(destination)?.path?.at(-1);
        const liveId = farmSpotGame('read')?.map;
        if (targetId && liveId === targetId) {
          say('map id ตรงปลายทาง · ถึง ' + mapLabel(destination) + ' แล้ว · กำลังเปิด AUTO');
        }
      }
      // Loading a new area can reopen the game map even after AUTO is on.
      const closeArrivalMap = watchFarmMap(signal, 10000);
      closeArrivalMap();
      if (!await runStep(() => ensureFarmAuto(arrivalZone, () => {
        assistBeforeAuto();
        closeArrivalMap();
      }))) continue;
      closeArrivalMap();
      if (recheckShopOnReturn) {
        recheckShopOnReturn = false;
        if (shopWindowKeys.some(gameWindow)) await dismissSaleWindows(signal);
      }
      say('กำลังฟาร์มที่ ' + mapLabel(destination) + (spot ? ' · จุดที่บันทึก' : ''));
      const recordLoot = event => recordFarmLoot(event, signal, destination);
      document.addEventListener('nightcamp-helper:farm-loot', recordLoot);
      document.dispatchEvent(new CustomEvent('nightcamp-helper:farm-loot-listen', { detail: true }));
      try {
        await farmUntilHeavy(signal, checkFarmNeeds, ensureFarmAuto, healBeforeAuto, closeArrivalMap);
      } finally {
        document.dispatchEvent(new CustomEvent('nightcamp-helper:farm-loot-listen', { detail: false }));
        document.removeEventListener('nightcamp-helper:farm-loot', recordLoot);
      }
    } catch (error) {
      if (signal.aborted) throw error;
      if (error instanceof LowHpWarp) {
        try {
          // เลือดต่ำ: ปิดธง AUTO (night-throttle) ก่อนหยุด AUTO/วาร์ปหนีทุกทาง · force กันข้อความปิดรอบก่อนหาย
          reportGameAuto(false, true);
          if (autoOn()) press(signal, hudAuto(), 'หยุด AUTO ไม่ได้');
          const before = healthRatio({ hudOnly: true });
          say(`HP ${before === null ? 'ต่ำ' : Math.round(before * 100) + '%'} · วาร์ปกลับค่ายก่อนตาย`);
          debugLog({ stage: 'farm-low-hp-warp', phase: 'start', ...debugState() });
          await runStep(() => warpToForestCamp(signal, { runStep }));
          const healTarget = Math.min(0.9, activeLowWarpAt() + 0.2);
          for (let attempt = 0; attempt < 12 && !signal.aborted; attempt++) {
            const hp = healthRatio({ hudOnly: true });
            if (hp !== null && hp > healTarget) break;
            if (hp !== null && !useTravelPotion(signal, 1)) break;
            await new Promise(resolve => setTimeout(resolve, 900));
          }
          const healed = healthRatio({ hudOnly: true });
          if (healed === null || (healed > 0 && healed <= healTarget)) {
            throw new Error('วาร์ปหนีแล้วแต่ยังฟื้น HP ไม่พอ · หยุดที่ค่าย');
          }
          nextLowWarpAt = performance.now() + 30000;
          say('ฟื้น HP แล้ว · กลับไปฟาร์มต่อ');
        } catch (lowError) {
          if (!(lowError instanceof CharacterDown) || signal.aborted) throw lowError;
          await revive('HP ต่ำ · กลับไปฟาร์มต่อ');
          nextLowWarpAt = performance.now() + 30000;
        }
        continue;
      }
      if (error instanceof RestockRequested) {
        try {
          const stopped = buyingPotions
            ? await buyPotionsAtCamp(signal, error, sellToggle.checked, runStep)
            : await restockAtCamp(signal, error, potionShortage, runStep);
          // ยายังไม่ถึงเกณฑ์/ช่องลัดยังว่างถูกโยนเป็น error จาก farm-potions.js แล้ว จึงเริ่มรอบใหม่ได้
          if (stopped) return stopped;
          if (buyingPotions) {
            salePending = restockedForSale = false;
            recheckShopOnReturn = true;
            const stillEmpty = potionShortage();
            if (stillEmpty) throw new Error(stillEmpty + 'ในช่องลัด · หยุดที่ค่าย');
          } else {
            restockedForSale = salePending;
          }
        } catch (restockError) {
          if (!(restockError instanceof CharacterDown) || signal.aborted) throw restockError;
          await revive('กำลังกลับค่ายเพื่อเติมยา');
        }
        continue;
      }
      if (error instanceof BossEscapeNeeded) {
        if (bossEscapeState) { bossEscapeState = null; continue; }
        const spareName = readBossEscapeMap();
        const bossId = error.boss?.id ?? null;
        bossEscapeState = { spare: spareName, bossMap: destination, bossId, since: performance.now() };
        try {
          await travelToBossEscape(spareName);
        } catch (escapeError) {
          bossEscapeState = null;
          if (signal.aborted) throw escapeError;
          // หนีไม่สำเร็จ: ห้ามลองหนีซ้ำทันทีตอนบอสยังอยู่ใกล้ตัว รอ 60 วินาทีแล้วระบบฟาร์มปกติจัดการต่อ
          nextBossEscapeAt = performance.now() + 60000;
          say('หนีบอสไปแมพสำรองไม่สำเร็จ · ' + (escapeError?.message || escapeError) + ' · กลับไปฟาร์มต่อที่จุดเดิม');
          continue;
        }
        // ฟาร์มที่แมพสำรองระหว่างรอ: อยู่แมพสำรองเช็กบอสแมพเดิมไม่ได้ (ข้อมูลมอนเป็นของแมพนี้)
        // จึงรอด้วยเวลาเป็นหลักครบรอบเกิดบอส 480 วินาที แล้วกลับจุดเดิม ไม่จอดค่าย
        // ระหว่างรอ ถ้าเลือดต่ำ/ตาย/ยาใกล้หมด ให้ข้อผิดพลาดหลุดกลับวงหลักจัดการเหมือนฟาร์มปกติ
        // (checkFarmNeeds กันโยนหนีซ้ำเองด้วย bossEscapeState ที่ตั้งอยู่)
        const bossTimeoutMs = 8 * 60 * 1000;
        try {
          while (!signal.aborted && performance.now() - bossEscapeState.since < bossTimeoutMs) {
            await new Promise(resolve => setTimeout(resolve, 5000));
            if (signal.aborted) break;
            checkFarmNeeds();
          }
        } catch (waitError) {
          bossEscapeState = null;
          if (waitError instanceof BossEscapeNeeded) continue;
          // ระหว่างรอที่แมพสำรองเลือดต่ำ/ตาย/ยาหมด: ส่งกลับวงหลักจัดการแบบเดิม
          nextBossEscapeAt = performance.now() + 60000;
          throw waitError;
        }
        bossEscapeState = null;
        nextBossEscapeAt = performance.now() + 60000;
        say('บอสหมดเวลาแล้ว · กลับไปฟาร์มที่จุดเดิม');
        continue;
      }
      // ยาช่องลัดหมด: วาร์ปกลับค่ายแล้วโยนต่อเป็น error เพื่อให้เริ่มรอบใหม่ (ไม่หยุดถาวรที่ค่าย)
      if (error instanceof PotionsEmpty) throw new Error(await escapeToCamp(signal, error.message, revive));
      if (error instanceof RepairRequested) {
        retryRepair = false;
        try {
          // ขายของที่ค้างอยู่ก่อนในทริปเดียวกัน จะได้ไม่ต้องวาร์ปกลับค่ายสองรอบ
          if (sellToggle.checked && (salePending || (weight() ?? 0) >= activeSellAt())) {
            await sellMaterials(signal, runStep, { warpBeforeSale: true, onTravelPoll: healBeforeAuto });
            salePending = restockedForSale = false;
            recheckShopOnReturn = true;
          }
          await repairAtCamp(signal, runStep);
        } catch (repairError) {
          if (!(repairError instanceof CharacterDown) || signal.aborted) throw repairError;
          await revive('กำลังกลับไปซ่อมก่อนฟาร์มต่อ');
          retryRepair = true;
        }
        continue;
      }
      if (!(error instanceof CharacterDown)) throw error;
      await revive('กำลังกลับไปฟาร์มที่ ' + destination);
    }
  }
  return 'หยุดแล้ว';
}

async function farmUntilHeavy(signal, checkFarmNeeds, ensureFarmAuto, healBeforeAuto, closeArrivalMap) {
  let lastFarmZone = currentZone();
  let resumeAt;
  let lastRetryAt = -Infinity;
  // เปิด throttle เฉพาะตอน AUTO ฟาร์มแล้ว และปิดทันทีก่อนออกจากวงนี้ทุกทาง
  try {
  while (!signal.aborted) {
    await new Promise(resolve => setTimeout(resolve, 200));
    if (signal.aborted) return;
    dismissFarmReport(signal);
    checkFarmNeeds();
    // ปุ่ม 9/0 (บัฟคูณ EXP/Job) อยู่ในวงตรวจเดิมนี้: มีบัฟอยู่ = ไม่กดซ้ำ · กดไม่ได้/ไม่มีของ = ข้ามเงียบ ไม่ทำลายรอบฟาร์ม
    try { pressBuffSlotIfDue(signal, 'pot3'); pressBuffSlotIfDue(signal, 'pot4'); } catch { /* ข้ามปุ่ม 9/0 รอบนี้ */ }
    // โหมดสกิลอยู่ในวงเดิม: กดสกิลตามลำดับ/วินาทีที่ตั้งเฉพาะตอน AUTO เปิดอยู่ เกมตีธรรมดาอย่างเดียว
    try { if (autoOn()) pressSkillsIfDue(signal); } catch { /* ข้ามสกิลรอบนี้ */ }
    closeArrivalMap();
    if ((weight() ?? 0) >= activeSellAt() || weightPrompt()) {
      debugLog({ stage: 'farm-heavy', phase: 'end', ...debugState(), reason: 'weight' });
      if (autoOn()) press(signal, hudAuto(), 'หยุด AUTO ไม่ได้');
      startedAuto = false;
      return;
    }
    // The HUD zone may change while AUTO stays within the selected map.
    if (autoOn()) {
      reportGameAuto(true);
      lastFarmZone = currentZone() || lastFarmZone;
      resumeAt = undefined;
      continue;
    }
    reportGameAuto(false);

    const now = performance.now();
    if (resumeAt === undefined) {
      resumeAt = Math.max(now + 1200, lastRetryAt + 10000);
      say('เกมหยุด AUTO · กำลังกู้การฟาร์ม');
      debugLog({ stage: 'farm-auto-recover', phase: 'start', ...debugState() });
    }
    healBeforeAuto();
    const zone = currentZone();
    // The defeat screen can appear after the HUD has already reached zero HP.
    if (now < resumeAt || !hudAuto() || !zone || weight() === null || healthRatio({ hudOnly: true }) === 0) continue;

    dismissFarmReport(signal);
    lastRetryAt = now;
    resumeAt = now + 10000;
    try {
      if (!await ensureFarmAuto(lastFarmZone)) return;
    } catch (error) {
      if (signal.aborted || !(error instanceof GameWaitTimeout)) throw error;
      say('เกมหยุด AUTO · ' + error.message + ' · กำลังรอลองใหม่');
    }
  }
  } finally {
    reportGameAuto(false);
  }
}
