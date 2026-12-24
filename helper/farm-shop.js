/* Copyright (c) 2026 Androidmodthai. All rights reserved. */
/* SPDX-License-Identifier: LicenseRef-Androidmodthai-Proprietary */
/* Written authorization from the rights holder is required to modify, bypass licensing, or redistribute this software. See LICENSE.txt. */
// ร้านค้า ฝาก ขาย และซ่อม — แยกจาก farm.js ขั้น 4 (ย้ายตรง ๆ ไม่เปลี่ยนค่าหรือลำดับการเรียก)
// ไฟล์นี้โหลดหลัง farm-maps.js ใน bundle เดียวกัน จึงเรียกชื่อเดิมจาก farm.js ได้ตรง ๆ

let repairProbeAt = 0;
let repairProbeValue = null;
function resetRepairProbe() {
  // หลังซ่อม ให้เว้นการเตือนหนึ่งรอบก่อนอ่านค่าความทนใหม่ กัน loop จาก snapshot ที่ยังไม่อัปเดต
  repairProbeAt = performance.now();
  repairProbeValue = false;
}

function closeShopWindows(signal) {
  for (const key of shopWindowKeys) {
    const panel = gameWindow(key);
    if (!panel) continue;
    const close = visible('button[data-sqb="close"][aria-label="Close"]', panel) ||
      visible('button[data-sqb="close"]', panel);
    if (close && !close.disabled && close.getAttribute('aria-disabled') !== 'true') {
      pressWindowClose(signal, close, 'กดปิดหน้าต่างร้านค้าไม่ได้');
    }
  }
}

// ปิดหน้าจอขายอุปกรณ์หลายชิ้นที่เหลือค้างหลังขายเสร็จ: bulk, bag, equip
// วิธีหลัก: กดปุ่มกากบาท [data-sqb="close"] ของหน้าขายหลายชิ้น (bulk) เองก่อน
// ปุ่มจริง: <button class="ghost wb" data-sqb="close" aria-label="ปิด"> (ปุ่มปิดของหน้า ขายหลายชิ้น)
// ค้นในหน้า bulk ก่อน แล้วค่อย bag/equip; ตก I ได้ครั้งเดียวเฉพาะตอน bag ยังเปิดอยู่
// I เป็น toggle: ห้ามกดซ้ำเมื่อ bag ปิดแล้ว จะเปิดกระเป๋าใหม่ทันที
// ปิดไม่ได้ก็ปล่อยผ่าน ไม่หยุดรอบ: ขั้นต่อไปในร้านอาจยังใช้หน้าต่างร้านต่อ
async function dismissEquipSaleWindows(signal) {
  const deadline = performance.now() + 9000;
  let closedSince;
  let triedBagToggle = false;
  let crossFailedLastRound = false;
  // ปุ่มปิดของหน้า ขายหลายชิ้น ตามปุ่มจริงที่ให้มา: aria-label="ปิด" ไม่ใช่ "Close"
  const bulkCloseButton = () => {
    const bulk = gameWindow('bulk');
    if (!bulk) return null;
    return visible('button[data-sqb="close"][aria-label="ปิด"]', bulk) ||
      visible('button[data-sqb="close"]', bulk);
  };
  while (!signal.aborted && performance.now() < deadline) {
    checkAlive();
    const now = performance.now();
    if (!equipSaleWindowKeys.some(gameWindow)) {
      crossFailedLastRound = false;
      if (closedSince == null) closedSince = now;
      if (now - closedSince >= 750) return;
    } else {
      closedSince = undefined;
      // วิธีหลักรอบแรก: กดปุ่มกากบาทของหน้า bulk เองเลย (ปุ่มที่ให้มา aria-label="ปิด")
      // กดสำเร็จจบรอบทันที ไม่กด I ซ้ำในรอบเดียวกัน
      const bulkClose = bulkCloseButton();
      if (bulkClose && !bulkClose.disabled && bulkClose.getAttribute('aria-disabled') !== 'true') {
        try {
          pressWindowClose(signal, bulkClose, 'กดปิดหน้าขายหลายชิ้นไม่ได้');
          await new Promise(resolve => setTimeout(resolve, 300));
          continue;
        } catch { crossFailedLastRound = true; /* กดปุ่มปิด bulk ไม่สำเร็จ: ลอง I ต่อ */ }
      }
      // ตอน bag ยังเปิดอยู่เท่านั้น (I เป็น toggle: bag ปิดแล้วห้ามกดซ้ำ จะเปิดใหม่)
      // กด I ไม่สำเร็จค่อยตกไปกดกากบาท bag/equip ต่อในรอบเดียวกัน
      if (!triedBagToggle && gameWindow('bag')) {
        const bagButton = visible('#sq [data-a="I"]');
        const bagOk = bagButton && !bagButton.disabled && bagButton.getAttribute('aria-disabled') !== 'true';
        // รอบแรก bag เปิดอยู่: กด I เลย รอบถัดไปหลังกด I: bag ควรปิด ถ้ายังเปิดแปลว่า I ไม่ปิดให้
        if (bagOk && (!crossFailedLastRound || !triedBagToggle)) {
          try {
            press(signal, bagButton, 'กดปิดกระเป๋าไม่ได้');
            triedBagToggle = true;
            await new Promise(resolve => setTimeout(resolve, 300));
            continue;
          } catch { triedBagToggle = true; /* กด I ไม่สำเร็จ: กดกากบาทต่อ */ }
        }
      }
      let crossTriedThisRound = false;
      let crossFailedThisRound = false;
      for (const key of equipSaleWindowKeys) {
        const panel = gameWindow(key);
        if (!panel) continue;
        crossTriedThisRound = true;
        const close = visible('button[data-sqb="close"][aria-label="ปิด"]', panel) ||
          visible('button[data-sqb="close"][aria-label="Close"]', panel) ||
          visible('button[data-sqb="close"]', panel);
        if (close && !close.disabled && close.getAttribute('aria-disabled') !== 'true') {
          try { pressWindowClose(signal, close, 'กดปิดหน้าต่างขายอุปกรณ์ไม่ได้'); } catch { crossFailedThisRound = true; }
        } else {
          crossFailedThisRound = true;
        }
      }
      crossFailedLastRound = crossTriedThisRound && crossFailedThisRound;
      // ถ้าเพิ่งกด I ไปแล้ว bag ยังไม่ปิดในรอบนี้ ห้ามกด I ซ้ำ (toggle จะเปิดใหม่หลังปิดช้า)
      if (triedBagToggle && gameWindow('bag') && !crossFailedLastRound) crossFailedLastRound = true;
    }
    await new Promise(resolve => setTimeout(resolve, 300));
  }
  if (equipSaleWindowKeys.some(gameWindow)) {
    say('ปิดหน้าจอขายอุปกรณ์ไม่ครบ · ไปขั้นต่อไป');
    requestSnapshot('close-failed');
  }
}
async function dismissSaleWindows(signal) {
  const deadline = performance.now() + 6000;
  let closedSince;
  let triedShopCross = false;
  let triedShopKey = false;
  while (!signal.aborted && performance.now() < deadline) {
    checkAlive();
    const now = performance.now();
    if (shopWindowKeys.some(gameWindow)) {
      closedSince = undefined;
      const shop = shopWindow();
      const canvas = shop && triedShopCross && !triedShopKey && modeSelect.value === 'farm' && visible('canvas#view');
      if (canvas) {
        triedShopKey = true;
        await nightCampMining.holdKeys(canvas, ['b'], 55, signal).catch(() => {});
      } else {
        closeShopWindows(signal);
        if (shop) triedShopCross = true;
      }
    } else {
      if (closedSince == null) closedSince = now;
      if (now - closedSince >= 750) return;
    }
    await new Promise(resolve => setTimeout(resolve, 300));
  }
}

const walkToCocoButton = shop => gameButton(ThaiPatterns.walkToCoco,
  shop, { includeDisabled: true });

async function openUncleCocoShop(signal, selectSell = false, onTravelPoll) {
  return debugStep('open-shop', { selectSell }, () => openUncleCocoShopInner(signal, selectSell, onTravelPoll));
}
async function openUncleCocoShopInner(signal, selectSell = false, onTravelPoll) {
  if (gameWindow('news')) await dismissNewsWindow(signal);
  const shop = await openWindow(signal, 'B', shopWindow, onTravelPoll);
  if (selectSell) {
    const tab = visible('button[data-tab="sell"]', shop);
    if (tab && !tab.classList.contains('on')) press(signal, tab, 'เปิดแท็บขายไม่ได้');
  }
  try {
    const walk = walkToCocoButton(shop);
    if (walk) {
      press(signal, walk, 'เดินไปหาลุงโกโก้ไม่ได้');
      walkingToDestination = true;
    }
    await waitFor(signal, () => {
      const current = shopWindow();
      return current && !walkToCocoButton(current);
    }, 150000, 'ยังเดินไปไม่ถึงร้านลุงโกโก้', 400, false, onTravelPoll);
  } finally {
    // เคลียร์ธงเดินทุกทาง: เดิมเคลียร์เฉพาะตอนสำเร็จ หมดเวลาจะค้าง true ข้ามรอบ
    walkingToDestination = false;
  }
}

// เดินไปร้านลุงโกโก้ผ่าน bridge: คำสั่งเดินออกครั้งเดียวก่อนรอบแรก (ผู้เรียกสั่งแล้ว)
// รอบลองใหม่ต้องสั่งเดินซ้ำก่อนรอ ไม่งั้นเดินสะดุดกลางทางแล้วรอเปล่าจนครบ 60 วิวนซ้ำ (log 20:46-20:58)
async function walkToCocoViaCamp(signal, runStep) {
  let retryWalk = false;
  await runStep(async () => {
    const current = campState();
    if (current && current.shop && current.shop.canStock) return true;
    if (retryWalk) {
      const again = campBridge({ action: 'walk-shop' });
      if (!again || !again.ok) throw new GameWaitTimeout('ยังเดินไปถึงร้านลุงโกโก้ไม่ได้');
    }
    retryWalk = true;
    return waitFor(signal, () => {
      const state = campState();
      return state && state.shop && state.shop.canStock;
    }, 60000, 'ยังเดินไปถึงร้านลุงโกโก้ไม่ได้', 300);
  });
}

async function returnToShop(signal) {
  try {
    checkAlive();
    dismissFarmReport(signal);
    if (!atForestCampNow()) {
      say('กำลังวาร์ปกลับค่าย 20 เหรียญ');
      await warpToForestCamp(signal);
    }
  } catch (error) {
    if (signal.aborted || !(error instanceof CharacterDown)) throw error;
    await respawn(signal, 'ฟื้นแล้ว · กำลังไปหาลุงโกโก้');
  }
  if (autoOn()) press(signal, hudAuto(), 'ปิด AUTO ในค่ายไม่ได้');
  const shopState = campState();
  let directWalk = false;
  if (shopState && shopState.shop && shopState.shop.api && !shopState.shop.canStock) {
    const walked = campBridge({ action: 'walk-shop' });
    if (walked && walked.ok && walked.walking) {
      directWalk = true;
      say('กำลังเดินไปร้านลุงโกโก้');
      await walkToCocoViaCamp(signal, farmStepRunner(signal));
    }
  }
  if (!directWalk) say('กำลังเดินไปร้านลุงโกโก้');
  await openUncleCocoShop(signal);
  return 'ถึงร้านลุงโกโก้แล้ว';
}

// คลังของ: ปุ่ม "ฝากทั้งหมด" ต้องกดยืนยันอีกกรอบภายใน 1-2 วินาที
// หน้าต่างคลังมีแท็บ อุปกรณ์ / วัสดุ / ยา — ฝากวัสดุต้องอยู่แท็บวัสดุ
const depositLabel = /^ฝาก(?:วัสดุ|อุปกรณ์)?ทั้งหมด$|^Deposit all$/i;
const depositConfirmLabel = /^กดอีกครั้ง|^กดซ้ำ|^Press again/i;
const depositTabLabel = /^(?:วัสดุ|คลังวัสดุ|Materials)$/i;
const depositEquipTabLabel = /^(?:อุปกรณ์|คลังอุปกรณ์|Equipment)$/i;
// ค้นทั้งร้านและหน้าต่างคลัง เพราะหน้าต่างคลังเปิดพร้อมร้าน
const storageRoot = () => visible('#sq [data-sq="store"]') || shopWindow() || visible('#sq');
const storageButtons = () => {
  const root = storageRoot();
  if (!root) return [];
  return [...root.querySelectorAll('button, [data-tab]')].filter(button =>
    button.getClientRects().length && getComputedStyle(button).visibility === 'visible');
};
const depositPrimary = () => storageButtons().find(button =>
  !button.disabled && depositLabel.test(button.innerText.trim()) &&
  !depositConfirmLabel.test(button.innerText)) || null;
const storeTabForStorage = kind => {
  const store = visible('#sq [data-sq="store"]');
  if (!store) return null;
  const label = kind === 'อุปกรณ์' ? depositEquipTabLabel : depositTabLabel;
  return [...store.querySelectorAll('button, [data-tab]')].find(button =>
    button.getClientRects().length && getComputedStyle(button).visibility === 'visible' &&
    label.test(button.innerText.trim())) || null;
};
const activeStoreTab = kind => {
  const tab = storeTabForStorage(kind);
  return tab && tab.classList.contains('on') ? tab : null;
};
// ปุ่มฝากทั้งหมดปิดอยู่ = แท็บนี้ไม่มีของให้ฝาก เกมปิดปุ่มไว้เอง (log 12:48)
// เช็กเฉพาะในแท็บที่กำลังฝากขึ้น on จริงเท่านั้น ปุ่มปิดอีกแท็บห้ามตัดสินว่าแท็บนี้ว่าง
const depositEmptyOnTab = kind => {
  if (!activeStoreTab(kind)) return null;
  const store = visible('#sq [data-sq="store"]');
  return [...store.querySelectorAll('button')].find(button =>
    button.getClientRects().length && getComputedStyle(button).visibility === 'visible' &&
    button.disabled && button.getAttribute('aria-disabled') !== 'true' &&
    depositLabel.test(button.innerText.trim()) &&
    !depositConfirmLabel.test(button.innerText)) || null;
};
const depositConfirm = () => storageButtons().find(button =>
  !button.disabled && depositConfirmLabel.test(button.innerText.trim())) || null;
const depositTab = () => storageButtons().find(button =>
  depositTabLabel.test(button.innerText.trim())) || null;
const depositEquipTab = () => storageButtons().find(button =>
  depositEquipTabLabel.test(button.innerText.trim())) || null;
// แท็บว่างจริงไหม: เช็กเฉพาะแท็บที่กำลังฝาก ห้ามตัดสินจากปุ่มของอีกแท็บ
// ฝากอุปกรณ์แต่ติดอยู่แท็บวัสดุ ปุ่มฝากวัสดุยังกดได้ -> เดิมตีว่าว่างแล้วข้ามเงียบ ไม่เคยฝากอุปกรณ์
// ข้อความว่างเฉพาะของแท็บนั้นเท่านั้น (ไม่มีอุปกรณ์ / ไม่มีวัสดุ) จึงข้ามเงียบได้
const storageEmptyOnTab = kind => {
  const root = visible('#sq [data-sq="store"]') || shopWindow();
  if (!root) return false;
  const text = (root.innerText || root.textContent || '');
  if (kind === 'อุปกรณ์' && /ไม่มีอุปกรณ์|no equipment/i.test(text)) return true;
  if (kind === 'วัสดุ' && /ไม่มีวัสดุ|no materials/i.test(text)) return true;
  return false;
};

async function openStorageWindow(signal, onPoll, kind = 'วัสดุ') {
  return debugStep('open-storage', { kind }, () => openStorageWindowInner(signal, onPoll, kind));
}
async function openStorageWindowInner(signal, onPoll, kind = 'วัสดุ') {
  // log 20:32: หน้าขายอุปกรณ์ bulk/bag/equip ค้างทับอยู่ ปุ่มฝากในคลังโดนบังจนหาไม่เจอ
  // ปิดหน้าค้างก่อนเสมอ แล้วค่อยหาคลัง/ปุ่มฝากต่อ
  if (equipSaleWindowKeys.some(gameWindow)) await dismissEquipSaleWindows(signal);
  // หลังขายอุปกรณ์ bulk/bag/equip ปิดแล้ว แต่ร้าน/คลังอาจถูกปิดตามไปด้วย
  // (log 12:32: store เปิดอยู่ตอน dump ขายอุปกรณ์ แต่ขั้นฝากวัสดุต่อมาหาปุ่มฝากไม่เจอ)
  // ฝากวัสดุ = store ต้องอยู่แท็บวัสดุ ฝากอุปกรณ์ = store ต้องอยู่แท็บอุปกรณ์
  // ต้องรอจนแท็บเป้าหมายขึ้น on จริงเท่านั้นจึงคืน true เหมือน depositOnTab
  // ห้ามคืน true จากปุ่มฝากใด ๆ บนจอ ไม่งั้นขั้นถัดไปเช็กแท็บผิด/หาปุ่มไม่เจอแล้วหยุดรอบ
  const store = visible('#sq [data-sq="store"]');
  if (activeStoreTab(kind)) return true;
  // ร้านเปิดแต่คลังยังไม่เปิด: เปิดร้านก่อนผ่าน openUncleCocoShop (openWindow B + เดินถึงร้าน)
  const shop = shopWindow();
  if (shop && !store) {
    await openUncleCocoShop(signal, true, onPoll);
    if (activeStoreTab(kind)) return true;
  }
  // คลังเปิดอยู่แต่ผิดแท็บ หรือยังไม่ active: กดแท็บเป้าหมายแล้วรอ on จริง
  const targetTab = storeTabForStorage(kind);
  if (targetTab) {
    press(signal, targetTab, 'เปิดแท็บ' + kind + 'ในคลังไม่ได้');
    try {
      await waitFor(signal, () => activeStoreTab(kind), 4000,
        'เปิดแท็บ' + kind + 'ในคลังไม่ได้ · แท็บยังไม่ active', 100, false, onPoll);
      return true;
    } catch (error) {
      if (!(error instanceof GameWaitTimeout) || signal.aborted) throw error;
      return false;
    }
  }
  // หน้าต่างคลังเปิดมาพร้อมร้านลุงโกโก้ ไม่ต้องกดเพิ่ม
  // ปุ่มฝากของอีกแท็บกดได้อยู่ก็ไม่รับเป็นสำเร็จ ต้องแท็บเป้าหมาย active เท่านั้น
  // (log 12:32: คลังอยู่แท็บอุปกรณ์ ปุ่มฝากวัสดุเห็นได้จากแท็บนั้นแต่ห้ามฝากผิดแท็บ)
  if (depositPrimary() && activeStoreTab(kind)) return true;
  // เปิดแท็บฝากของในหน้าต่างร้าน ถ้าเกมแยกแท็บไว้
  const tab = [...document.querySelectorAll('#sq [data-tab]')].find(element =>
    element.getClientRects().length && (element.dataset.tab === 'store' ||
      /ฝาก|คลัง|Storage|Stash/i.test(element.innerText || '')));
  if (tab && !tab.classList.contains('on')) press(signal, tab, 'เปิดแท็บฝากของไม่ได้');
  if (depositPrimary() && activeStoreTab(kind)) return true;
  // หาปุ่มเปิดคลังในเกม (ปุ่มข้อความ ไม่อิงคำสั้น ๆ ที่ชนกับ HUD)
  const open = gameButton(/^(?:ฝากวัสดุทั้งหมด|เปิดคลัง|คลังของ|Storage|Stash|Warehouse)/i,
    visible('#sq') || document);
  if (open) press(signal, open, 'เปิดหน้าต่างคลังไม่ได้');
  if (depositEmptyOnTab(kind)) return true;
  try {
    await waitFor(signal, depositPrimary, 3500, 'ไม่พบปุ่มฝากวัสดุทั้งหมด', 150, false, onPoll);
    return true;
  } catch (error) {
    if (!(error instanceof GameWaitTimeout) || signal.aborted) throw error;
    return false;
  }
}

// เกมทยอยย้ายของเข้าคลังทีละชิ้น น้ำหนักจะลดเป็นขั้น ๆ หลังกดยืนยัน
// อ่านน้ำหนักซ้ำจนนิ่ง (เท่าเดิมติดต่อกัน 1.5 วินาทีและต่ำกว่าเดิม) ก่อนถือว่าฝากครบ
// ถ้าเช็กแค่น้ำหนักลดครั้งแรกแล้วปิดหน้าต่าง ของที่เหลืออาจยังค้างในกระเป๋า
function depositSettleRead(before) {
  let lastLoad = before;
  let stableSince;
  return () => {
    const load = weight();
    if (load === null) return false;
    if (load !== lastLoad) {
      lastLoad = load;
      stableSince = undefined;
      return false;
    }
    if (before !== null && load >= before) return false;
    if (stableSince == null) stableSince = performance.now();
    return performance.now() - stableSince >= 1500 ? load : false;
  };
}

async function depositOnTab(signal, runStep, onPoll, { findTab, kind, errorPrefix }) {
  return debugStep('deposit-' + kind, { kind }, () => depositOnTabInner(signal, runStep, onPoll, { findTab, kind, errorPrefix }));
}
async function depositOnTabInner(signal, runStep, onPoll, { findTab, kind, errorPrefix }) {
  if (!await runStep(() => openStorageWindow(signal, onPoll, kind))) {
    throw new Error('ไม่พบหน้าต่างคลัง · กรุณาเปิดคลังของเกมก่อน');
  }
  // หาแท็บหลังหน้าต่างเปิดแล้วเท่านั้น กันหาแท็บจากหน้าต่างที่ยังปิดอยู่ไม่ได้
  // ต้องรอจนแท็บเป้าหมายขึ้น on จริงเท่านั้นจึงฝากต่อ: หาแท็บไม่เจอหรือสลับแท็บไม่ทัน
  // ห้ามฝากบนแท็บเดิม (อาจเป็นอีกชนิดแล้วกดฝากผิดคลัง) ให้โยน error แทน
  const targetTab = findTab();
  debugLog({ stage: 'deposit-tab', kind, tabOn: Boolean(targetTab?.classList.contains('on')), ...debugState() });
  if (!targetTab?.classList.contains('on')) {
    const tabStartedAt = performance.now();
    press(signal, targetTab, errorPrefix + 'ไม่ได้');
    await runStep(() => waitFor(signal, () => findTab()?.classList.contains('on') && findTab(), 4000,
      errorPrefix + 'ไม่ได้ · แท็บยังไม่ active', 100, false, onPoll));
    debugLog({ stage: 'deposit-tab', kind, tabOn: true, ms: Math.round(performance.now() - tabStartedAt), ...debugState() });
  }
  // อ่านน้ำหนักก่อนเช็กแท็บว่าง: น้ำหนักเปลี่ยนระหว่างรอแท็บได้ ห้ามใช้ค่าก่อนหน้าเทียบหลังฝาก
  const before = weight();
  // ไม่มีของในแท็บนี้ให้ฝาก: เกมนิ่ง ไม่มีอะไรจะฝาก ข้ามเงียบ ๆ ไม่กดปุ่มฝาก
  // กันทริปทุกครั้งที่กลับค่ายไม่หยุดรอบแค่เพราะไม่มีอุปกรณ์ให้ฝาก
  // ปุ่มฝากปิดอยู่ก็แปลว่าไม่มีของเหมือนกัน (log 12:48: ปุ่ม disabled ไม่มีอะไรให้ฝาก)
  if (storageEmptyOnTab(kind) || depositEmptyOnTab(kind)) return 'empty';
  say('กำลังฝาก' + kind + 'ทั้งหมดเข้าคลัง');
  for (let attempt = 0; attempt < 3; attempt++) {
    if (depositEmptyOnTab(kind)) return 'empty';
    const attemptStartedAt = performance.now();
    const primary = await runStep(() => waitFor(signal, depositPrimary, 4000,
      'ไม่พบปุ่มฝากทั้งหมดในคลัง', 120, false, onPoll));
    debugLog({ stage: 'deposit-primary', kind, attempt: attempt + 1, primaryMs: Math.round(performance.now() - attemptStartedAt), before, ...debugState() });
    press(signal, primary, 'กดฝาก' + kind + 'ทั้งหมดไม่ได้');
    const pressedAt = performance.now();
    // เกมรอการยืนยันแค่ 1-2 วินาที ต้องกดให้ทัน ไม่งั้นปุ่มกลับเป็นปุ่มแรก
    let confirm;
    try {
      confirm = await waitFor(signal, depositConfirm, 1400, 'เกมไม่แสดงปุ่มยืนยันการฝาก', 50, false, onPoll);
    } catch (error) {
      if (!(error instanceof GameWaitTimeout) || signal.aborted) throw error;
      debugLog({ stage: 'deposit-confirm-timeout', kind, attempt: attempt + 1, confirmMs: Math.round(performance.now() - pressedAt), before, ...debugState() });
      say('ไม่ทันกดยืนยันการฝาก · ลองใหม่ ' + (attempt + 1) + '/3');
      continue;
    }
    press(signal, confirm, 'กดยืนยันการฝาก' + kind + 'ไม่ได้');
    debugLog({ stage: 'deposit-confirmed', kind, attempt: attempt + 1, confirmMs: Math.round(performance.now() - pressedAt), before, ...debugState() });
    // กดยืนยันแล้วน้ำหนักต้องลดภายใน 8 วินาที: ไม่ลด = เกมไม่รับรอบนี้ ให้ข้ามไปขั้นถัดไปทันที
    // ห้ามรอ 90 วินาทีแล้วลองซ้ำจนรอบหยุดค้าง · น้ำหนักลดแล้วค่อยรอยืนยันนิ่งสั้น ๆ ว่าไม่มีของค้าง
    const dropped = await waitFor(signal, () => {
      const load = weight();
      return before !== null && load !== null && load < before;
    }, 8000, 'น้ำหนักหลังฝากยังไม่ลด', 100, false, onPoll)
      .catch(error => {
        if (!(error instanceof GameWaitTimeout) || signal.aborted) throw error;
        return false;
      });
    if (!dropped) {
      debugLog({ stage: 'deposit-weight-not-drop', kind, attempt: attempt + 1, before, weightAfter: weight(), droppedMs: 8000, ...debugState() });
      say('ฝาก' + kind + 'แล้วน้ำหนักไม่ลดภายใน 8 วินาที · ข้ามไปขั้นต่อไป');
      return 'skipped';
    }
    try {
      await verifyGameAction(signal, runStep, depositSettleRead(before),
        8000, 'น้ำหนักหลังฝากยังไม่นิ่ง', 250, { onPoll, protectFromDeath: false });
      say('ฝาก' + kind + 'เข้าคลังครบ ยืนยันน้ำหนักนิ่งแล้ว');
      return;
    } catch (error) {
      if (!(error instanceof GameWaitTimeout) || signal.aborted) throw error;
      // ลดแล้วแต่ยังไม่นิ่งใน 8 วินาที: ถือว่าฝากสำเร็จไปแล้ว อย่ากดซ้ำให้เสียเวลา
      say('ฝาก' + kind + 'เข้าคลังแล้ว · น้ำหนักยังไม่นิ่งสนิท ไปขั้นต่อไป');
      return;
    }
  }
}

async function depositMaterials(signal, runStep = runOnce, onPoll) {
  return depositOnTab(signal, runStep, onPoll, {
    findTab: depositTab, kind: 'วัสดุ', errorPrefix: 'เปิดแท็บวัสดุในคลัง'
  });
}

// ฝากเฉพาะอุปกรณ์ในกระเป๋าที่ยังไม่ได้สวมใส่: ปุ่ม "ฝากทั้งหมด" ของเกมจัดการเอง
// เกมแยกชิ้นที่สวมอยู่ออกจากของในกระเป๋า จึงไม่แตะชิ้นที่สวมใส่
async function depositEquipment(signal, runStep = runOnce, onPoll) {
  return depositOnTab(signal, runStep, onPoll, {
    findTab: depositEquipTab, kind: 'อุปกรณ์', errorPrefix: 'เปิดแท็บอุปกรณ์ในคลัง'
  });
}

// ขายอุปกรณ์: ยืนใกล้ร้านลุงโกโก้ กด I เปิดกระเป๋า -> เลือกหลายชิ้น -> เลือกเกรด -> กดขาย -> กดอีกครั้งยืนยัน
// เปิดใช้เฉพาะเกรดที่ติ๊กไว้ (ค่าเริ่มต้นเกรด 1) และเปิดปุ่มเก็บชิ้นดีสุดเสมอ ไม่แตะปุ่มรวมชิ้นตีบวก
const equipSellPanel = () => {
  const root = visible('#sq [data-sq="shopbag"]') || document;
  return root.querySelector('button') && root !== document ? root : null;
};
// dump จริง 12:59: กระเป๋า shopbag เปิดอยู่ มีปุ่มแค่ 5 ปุ่ม ไม่มีปุ่มข้อความเลือกหลายชิ้นเลย
// ปุ่มนี้อาจไม่ใช่ <button> (div/[role=button]/[data-*] กดได้) หรือข้อความไม่อยู่ใน innerText
// จึงค้น element กดได้ทุกแบบ และเทียบข้อความจาก innerText/textContent/title/aria-label
const equipBagOpen = () => Boolean(visible('#sq [data-sq="shopbag"]'));
// ปุ่มกระเป๋าตัวจริงใน dump: [data-a="I"] ข้อความกระเป๋า ใช้ปุ่มนี้เปิดกระเป๋าแทนปุ่ม I บน canvas
const equipBagButton = () => visible('#sq [data-a="I"]');
// เห็นหน้าต่างแบบที่ผู้ใช้เห็นบนจอ: มีขนาดจริง ไม่ใช่แค่ element ว่าง/ซ่อนอยู่
const equipWindowVisibleOnScreen = key => {
  const el = visible(`#sq [data-sq="${key}"]`);
  if (!el) return false;
  const rect = el.getBoundingClientRect();
  const style = getComputedStyle(el);
  return rect.width >= 50 && rect.height >= 50 && style.display !== 'none' &&
    style.visibility === 'visible' && Number(style.opacity || 1) !== 0;
};
// เห็นกระเป๋าจริงบนจอ: bag (กระเป๋าเรา) หรือ shopbag (กระเป๋าในร้าน) มีขนาดจริงและมีข้อความกระเป๋า/อุปกรณ์
const equipBagVisibleOnScreen = () => {
  const bag = visible('#sq [data-sq="bag"]') || visible('#sq [data-sq="shopbag"]');
  if (!bag || !equipWindowVisibleOnScreen(bag.dataset.sq)) return false;
  const text = (bag.innerText || bag.textContent || '');
  return /กระเป๋า/.test(text) && /อุปกรณ์/.test(text);
};
// เห็นหน้าสวมใส่ equip จริงบนจอ (ชื่อหน้าต่างจริงจาก dump 13:31)
const equipWearVisibleOnScreen = () => equipWindowVisibleOnScreen('equip');
// กด I แล้วต้องเห็นหน้าสวมใส่ equip คู่กับกระเป๋า bag/shopbag ก่อน จึงหาปุ่มเลือกหลายชิ้น
const equipBagPairVisible = () => equipBagVisibleOnScreen() && equipWearVisibleOnScreen();
const equipElText = el => (el?.innerText || el?.textContent || '').replace(/\s+/g, ' ').trim();
const equipElLabel = el => equipElText(el) || el?.getAttribute?.('title') || el?.getAttribute?.('aria-label') || '';
// รูปจริง 5 รูป: ปุ่มเลือกหลายชิ้นอยู่แถวล่างกระเป๋า จอขายชื่อขายหลายชิ้น อุปกรณ์
// เกรดและเก็บชิ้นดีสุดเป็นช่องติ๊ก <input> ไม่ใช่ปุ่ม ปุ่มเหลืองคือขาย N ชิ้น/กดอีกครั้ง: N เหรียญ
// dump จริง 13:31: กระเป๋าจริงชื่อ bag, หน้าสวมใส่ชื่อ equip, shopbag เป็นกระเป๋าเฉพาะร้านเท่านั้น
// รูปจริง: ปุ่มเลือกหลายชิ้นอยู่ล่างหน้าต่าง bag/equip จึงค้นใน bag + equip + shopbag + shop
// HTML จริง: หน้าต่างขายชื่อ bulk, ปุ่มเลือกหลายชิ้นอยู่ใน bag, ปุ่มขาย/เกรด/เก็บดีสุดอยู่ใน bulk
const equipSellRoots = () => {
  const roots = [visible('#sq [data-sq="bulk"]'), visible('#sq [data-sq="bag"]'), visible('#sq [data-sq="equip"]'),
    visible('#sq [data-sq="shopbag"]'), visible('#sq [data-sq="shop"]')].filter(Boolean);
  return roots.length ? roots : [visible('#sq') || document];
};
const equipSellButtons = () => {
  const seen = new Set();
  return equipSellRoots().flatMap(root => [...root.querySelectorAll('button, [role="button"], a, [data-a], [data-sqb], [data-tab]')]
    .filter(el => {
      if (seen.has(el) || !el.getClientRects().length || getComputedStyle(el).visibility !== 'visible') return false;
      seen.add(el);
      return true;
    }));
};
const equipButtonByText = (pattern, { includeDisabled = false } = {}) =>
  equipSellButtons().find(b => (includeDisabled || !b.disabled) &&
    b.getAttribute('aria-disabled') !== 'true' && pattern.test(equipElLabel(b))) || null;
// HTML จริง: <button class="ghost bt" data-f="bulk">เลือกหลายชิ้น</button>
const equipMultiSelectButton = () =>
  equipSellRoots().map(root => root.querySelector('[data-f="bulk"]'))
    .find(el => el && el.getClientRects().length && getComputedStyle(el).visibility === 'visible') ||
  equipButtonByText(/^(?:เลือกหลายชิ้น|หลายชิ้น|Multi-?select|Select multiple)$/i);
// HTML จริง: <button class="ghost tag" data-a="gb:bulk:keep">เก็บชิ้นดีสุดของแต่ละอย่าง</button>
// ไม่แตะปุ่มรวมชิ้นตีบวกตามที่ผู้ใช้สั่ง
const equipBestButton = () =>
  equipSellRoots().map(root => root.querySelector('[data-a="gb:bulk:keep"]'))
    .find(el => el && el.getClientRects().length && getComputedStyle(el).visibility === 'visible') ||
  equipButtonByText(/เก็บชิ้นดีสุด|ดีสุดของแต่ละ|Best.*each|Keep best/i);
// HTML จริงทั้ง 3 สถานะใช้ปุ่มเดียวกัน data-a="gb:bulk:sell"
// ขาย N ชิ้น / กดอีกครั้ง: N เหรียญ / ไม่มีชิ้นที่ตรงเงื่อนไข (disabled + aria-label)
const equipSellActionButton = () =>
  equipSellRoots().map(root => root.querySelector('[data-a="gb:bulk:sell"]'))
    .find(el => el && el.getClientRects().length && getComputedStyle(el).visibility === 'visible') || null;
const equipNoMatchButton = () => {
  const action = equipSellActionButton();
  if (action && (action.disabled || /ไม่มีชิ้นที่ตรงเงื่อนไข/.test(equipElLabel(action)))) return action;
  return equipButtonByText(/ไม่มีชิ้นที่ตรงเงื่อนไข|No items match/i, { includeDisabled: true });
};
const equipSellButton = () => {
  const action = equipSellActionButton();
  if (action && !action.disabled && /^ขาย\s*\d/.test(equipElLabel(action)))
    return action;
  return equipButtonByText(/^ขาย\s*\d[\d,]*\s*ชิ้น$/i) ||
    equipButtonByText(/^ขาย\s*[\d,]+(?:\s*เหรียญ)?$/i);
};
const equipSellConfirm = () => {
  const action = equipSellActionButton();
  if (action && !action.disabled && /^กดอีกครั้ง\s*:/i.test(equipElLabel(action)))
    return action;
  return equipButtonByText(/^กดอีกครั้ง\s*:/i);
};
// จอขายหลายชิ้นชื่อ bulk จริง หาโดยชื่อนี้ก่อน แล้วค่อยหัวข้อขายหลายชิ้น
const equipSellPanelEl = () =>
  visible('#sq [data-sq="bulk"]') || (() => {
    const sq = visible('#sq') || document;
    return [...sq.querySelectorAll('[data-sq], div, section')].find(el =>
      el.getClientRects().length && getComputedStyle(el).visibility === 'visible' &&
      /ขายหลายชิ้น/.test(equipElText(el).slice(0, 120))) || null;
  })();
const equipCheckboxes = () => {
  const panel = equipSellPanelEl();
  const roots = panel ? [panel, ...equipSellRoots()] : equipSellRoots();
  const seen = new Set();
  const boxes = [];
  for (const root of roots) {
    for (const input of root.querySelectorAll('input[type="checkbox"], [role="checkbox"]')) {
      if (seen.has(input)) continue;
      seen.add(input);
      boxes.push(input);
    }
  }
  return boxes;
};
const equipCheckboxLabel = input => {
  const label = input.closest('label');
  return equipElLabel(label || input);
};
const equipCheckboxFor = pattern => equipCheckboxes().find(input => pattern.test(equipCheckboxLabel(input))) || null;
// HTML จริง: <button class="ghost tag" data-a="gb:bulk:g1">เกรด 1</button>
// ปุ่มเกรดเป็น button ไม่ใช้ <input> จึงค้นด้วย data-a นี้ก่อน แล้วค่อยค้นข้อความ/checkbox
const equipGradeTagButton = grade =>
  equipSellRoots().map(root => root.querySelector(`[data-a="gb:bulk:g${grade}"]`))
    .find(el => el && el.getClientRects().length && getComputedStyle(el).visibility === 'visible') || null;
const equipGradeCheckbox = grade =>
  equipCheckboxFor(new RegExp('เกรด\\s*' + grade + '\\b'));
const equipBestCheckbox = () => equipCheckboxFor(/เก็บชิ้นดีสุด/);
// HTML จริง: <button class="ghost tag" data-a="gb:bulk:ref">รวมชิ้นที่ตีบวกแล้ว</button>
const equipEnhancedButton = () =>
  equipSellRoots().map(root => root.querySelector('[data-a="gb:bulk:ref"]'))
    .find(el => el && el.getClientRects().length && getComputedStyle(el).visibility === 'visible') ||
  equipButtonByText(/รวมชิ้นที่ตีบวกแล้ว/);
const equipGradeButton = grade => equipGradeTagButton(grade) || equipGradeCheckbox(grade) ||
  equipButtonByText(new RegExp('เกรด\\s*' + grade + '\\b'));
// ปุ่มเกรดจริง: ตอนเลือกมี <img src=".../ui_check.png"> และพื้นหลัง rgb(29,61,140)
// ตอนยังไม่เลือกไม่มีทั้งสองอย่าง จะเช็กไอคอนติ๊กก่อน แล้วค่อยพื้นหลัง/Class/aria
const equipGradeOn = button => {
  if (!button) return false;
  if (button.querySelector('img[src*="ui_check"]')) return true;
  if (button.checked === true || button.getAttribute('aria-checked') === 'true' ||
      button.classList.contains('on') || button.getAttribute('aria-pressed') === 'true' ||
      button.dataset?.on === '1') return true;
  const bg = getComputedStyle(button).backgroundColor || '';
  return /rgb\(29,\s*61,\s*140\)/.test(bg);
};

// แผงตัวกรองการขาย (.ap-pane) คือระบบขายของเกม ถ้าไม่ตั้งแผงนี้จะขายไม่ได้
// ตั้งทุกกลุ่มเท่ากัน: เกรด 1=ธรรมดา 2=ถึงหายาก 3=ถึงมหากาพย์ 4=ถึงตำนาน
// เลือกค่าที่สูงที่สุดตามเกรดที่ติ๊ก เช่น ติ๊กเฉพาะเกรด 1 -> ธรรมดา
const equipFilterLevelByGrade = { 1: 'common', 2: 'rare', 3: 'epic', 4: 'legend' };
const equipFilterPane = () => {
  // log 20:32: ไม่พบแผง ทั้งที่หน้าขาย bulk เปิดอยู่จริง (ปุ่มเกรด gb:bulk:* อยู่ใน dump)
  // selector .ap-pane อย่างเดียวอาจไม่ตรง DOM จริงของเกมรอบนี้ จึงหาจาก document ทั้งก้อน
  // และยอมรับ host ที่มี data-ap อยู่ข้างในเป็นแผงตัวกรองด้วย
  const scopes = [visible('#sq'), document].filter(Boolean);
  for (const scope of scopes) {
    const pane = [...scope.querySelectorAll('.ap-pane')]
      .find(el => el.getClientRects().length && getComputedStyle(el).visibility === 'visible');
    if (pane) return pane;
  }
  for (const scope of scopes) {
    const host = [...scope.querySelectorAll('[data-ap]')]
      .map(el => el.closest('.ap-pane') || el.parentElement)
      .find(el => el && el.getClientRects().length && getComputedStyle(el).visibility === 'visible');
    if (host) return host;
  }
  return visible('#sq .ap-pane');
};
// ตัวเลือกในแผงเป็น <span data-ap=... data-ap-v=...> สถานะเปิดคือ class on
const equipFilterOption = (kind, value) => {
  const pane = equipFilterPane();
  if (!pane) return null;
  return [...pane.querySelectorAll(`[data-ap="${kind}"]`)]
    .find(el => (el.dataset.apV || '') === value) || null;
};
const equipFilterIsOn = el => Boolean(el && el.classList.contains('on'));

async function equipApplySellFilter(signal, grades) {
  const pane = equipFilterPane();
  if (!pane) {
    say('ไม่พบแผงตัวกรองการขาย · ข้ามการตั้งระดับขาย');
    equipDebugDump('sell-filter-not-found');
    return false;
  }
  // แท็บอุปกรณ์ในแผงนี้ต้องเปิดอยู่ก่อน
  const gearTab = equipFilterOption('ftab', 'gear');
  if (gearTab && !equipFilterIsOn(gearTab)) {
    press(signal, gearTab, 'เปิดแท็บอุปกรณ์ในตัวกรองการขายไม่ได้');
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  const level = equipFilterLevelByGrade[Math.max(...grades)] || '';
  const option = equipFilterOption('gearall', level);
  if (!option) {
    equipDebugDump('sell-filter-option-not-found');
    say('ไม่พบระดับขายในตัวกรองการขาย · ข้ามขั้นนี้');
    return false;
  }
  if (!equipFilterIsOn(option)) press(signal, option, 'ตั้งระดับขายในตัวกรองการขายไม่ได้');
  await new Promise(resolve => setTimeout(resolve, 300));
  const after = equipFilterOption('gearall', level);
  if (after && !equipFilterIsOn(after)) {
    say('อ่านระดับขายจากตัวกรองการขายไม่ได้ · ใช้ค่าที่กดล่าสุด: ' + level);
  }
  return equipFilterIsOn(after);
}

// Debug dump ตอนหาปุ่มเลือกหลายชิ้นไม่เจอ: ส่งรายชื่อปุ่ม ข้อความ และหน้าต่างที่เห็นจริง
// selector ปัจจุบันเดามาจากคำอธิบาย อาจไม่ตรง DOM จริง ให้ข้อมูลจริงก่อนแก้ selector ต่อ
function equipDebugDump(stage) {
  try {
    const sq = visible('#sq') || document.querySelector('#sq');
    const windows = sq ? [...sq.querySelectorAll('[data-sq]')]
      .filter(el => el.getClientRects().length && getComputedStyle(el).visibility === 'visible')
      .map(el => el.dataset.sq) : [];
    const scopeRoots = [...new Set([
      visible('#sq [data-sq="bag"]'), visible('#sq [data-sq="equip"]'),
      visible('#sq [data-sq="shopbag"]'), visible('#sq [data-sq="shop"]'),
      ...windows.map(key => visible(`#sq [data-sq="${key}"]`)), sq
    ].filter(Boolean))];
    const normalize = el => (el?.innerText || el?.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80);
    const buttons = scopeRoots.flatMap(root => [...root.querySelectorAll('button, [role="button"], a, [data-a], [data-sqb], [data-tab]')]
      .filter(b => b.getClientRects().length && getComputedStyle(b).visibility === 'visible'));
    const seen = new Set();
    const lines = [];
    for (const button of buttons) {
      const text = normalize(button);
      const winKey = button.closest('[data-sq]')?.dataset.sq || '(no-window)';
      const line = `[${winKey}] "${text}" disabled=${button.disabled} aria-disabled=${button.getAttribute('aria-disabled') || '-'} class=${(button.className || '').toString().slice(0, 60)} data-a=${button.dataset?.a || '-'} data-sqb=${button.dataset?.sqb || '-'} data-tab=${button.dataset?.tab || '-'}`;
      if (seen.has(line)) continue;
      seen.add(line);
      lines.push(line);
      if (lines.length >= 110) break;
    }
    // bag/shopbag โดยเฉพาะ: ปุ่มซ่อนอยู่, element ที่กดได้แต่ไม่ใช่ button, และข้อความทั้งหมดในกระเป๋า
    // dump 13:31: ปุ่มล่าง bag ถูกตัดที่ 60 บรรทัด และค้นเฉพาะ shopbag จึงไม่เห็นปุ่มเลือกหลายชิ้น
    const bag = visible('#sq [data-sq="bag"]') || visible('#sq [data-sq="shopbag"]');
    if (bag) {
      const bagKey = bag.dataset.sq || 'shopbag';
      const bagText = normalize(bag).slice(0, 300);
      lines.push(`[shopbag-text] "${bagText}"`);
      lines.push(`[bag-text] "${bagText}"`);
      const clickable = [...bag.querySelectorAll('[role="button"], a, [data-a], [data-sqb], [data-tab], [onclick]')];
      for (const el of clickable.slice(0, 30)) {
        lines.push(`[${bagKey}-clickable] <${el.tagName.toLowerCase()}> "${normalize(el).slice(0, 80)}" class=${(el.className || '').toString().slice(0, 60)}`);
      }
      const hidden = [...bag.querySelectorAll('button')].filter(b => !b.getClientRects().length ||
        getComputedStyle(b).visibility !== 'visible' || getComputedStyle(b).display === 'none');
      for (const el of hidden.slice(0, 20)) {
        lines.push(`[${bagKey}-hidden-button] "${normalize(el).slice(0, 80)}" class=${(el.className || '').toString().slice(0, 60)}`);
      }
    }
    if (stage === 'sell-filter-not-found') {
      // หาแผงตัวกรองไม่เจอทั้งที่หน้าขาย bulk เปิดอยู่ (log 20:28:38)
      // dump ปุ่มอย่างเดียวไม่เห็นแผง .ap-pane / ตัวเลือก data-ap เพราะเป็น span ไม่ใช่ปุ่ม
      // เพิ่ม dump โครงแผงและตัวเลือกทุกตัวที่เห็นจริง เพื่อหา selector จริงในรอบหน้า
      // จำกัดจำนวนเหมือนส่วนอื่นของ dump: เดิมวนทุกตัวไม่จำกัด ทะลุเพดานรวม 120 บรรทัดของ dump
      for (const pane of [...document.querySelectorAll('.ap-pane')].slice(0, 10)) {
        const style = getComputedStyle(pane);
        lines.push(`[filter-pane] class=${(pane.className || '').toString().slice(0, 80)} ` +
          `display=${style.display} visibility=${style.visibility} size=${Math.round(pane.getBoundingClientRect().width)}x${Math.round(pane.getBoundingClientRect().height)} ` +
          `sq=${pane.closest('[data-sq]')?.dataset.sq || '-'} text="${normalize(pane).slice(0, 120)}"`);
      }
      for (const el of [...document.querySelectorAll('[data-ap]')].slice(0, 40)) {
        const style = getComputedStyle(el);
        lines.push(`[filter-option] data-ap=${el.dataset.ap || '-'} data-ap-v=${el.dataset.apV || '-'} ` +
          `class=${(el.className || '').toString().slice(0, 60)} display=${style.display} ` +
          `visibility=${style.visibility} text="${normalize(el).slice(0, 80)}"`);
      }
      const bulk = visible('#sq [data-sq="bulk"]');
      if (bulk) lines.push(`[bulk-text] "${normalize(bulk).slice(0, 300)}"`);
    }
    const header = 'DEBUG equip ' + stage + ' windows=[' + [...new Set(windows)].join(',') + '] visibleButtons=' + buttons.length;
    const entries = [header, ...lines.map(line => 'DEBUG button ' + line)];
    equipDebugEntries.push(...entries.map(message => ({ at: Date.now(), message })));
    if (equipDebugEntries.length > 120) equipDebugEntries.splice(0, equipDebugEntries.length - 120);
    // อย่าสแปมแผง: ข้อความบรรทัดเดียวพอ รายละเอียดอยู่ใน Debug Info ตอนผู้ใช้คัดลอก
    say(header);
    requestSnapshot('equip-debug', stage);
    console.log('__NIGHTCAMP_EQUIP_DEBUG__' + JSON.stringify({
      at: Date.now(), stage, windows: [...new Set(windows)],
      buttons: lines, totalVisible: buttons.length
    }));
  } catch (error) {
    try { console.log('__NIGHTCAMP_EQUIP_DEBUG_ERROR__' + String(error && error.message || error)); } catch {}
  }
}

async function sellEquipment(signal, runStep = runOnce, onPoll) {
  return debugStep('sell-equipment', {}, () => sellEquipmentInner(signal, runStep, onPoll));
}
async function sellEquipmentInner(signal, runStep = runOnce, onPoll) {
  const grades = sellEquipGradeInputs.filter(box => box.checked).map(box => Number(box.dataset.sellEquipGrade));
  if (!grades.length) { say('ไม่เลือกเกรดอุปกรณ์สำหรับขาย · ข้ามการขายอุปกรณ์'); return; }
  // กันหน้าค้างข้ามรอบ: ถ้ารอบก่อนปิดหน้าขายไม่สำเร็จ bulk/bag/equip จะค้างทับร้าน
  // รอบใหม่ห้ามเริ่มจากจอค้าง (panelOpen จะเข้าใจผิดว่าหน้าขายเปิดอยู่แล้ว) ให้ปิดก่อนเสมอ
  if (equipSaleWindowKeys.some(gameWindow)) await dismissEquipSaleWindows(signal);
  // 1) ลำดับจริง: เดินถึงลุงโกโก้จนหน้าร้านเปิดก่อน แล้วกด I อีกครั้งเพื่อเปิดกระเป๋าเรา
  // ปุ่มเลือกหลายชิ้นอยู่ในกระเป๋า กด I ก่อนหน้าร้านเปิดหรือหาปุ่มจากหน้าร้านจะไม่เจอ
  // โค้ดเก่าข้ามการกด I เมื่อเห็นปุ่มขายค้างในหน้าร้าน จึงค้างอยู่หน้ากระเป๋า/ร้าน
  const canvas = visible('canvas#view');
  if (!canvas) throw new Error('ไม่พบหน้าจอเกมสำหรับเปิดกระเป๋า (ปุ่ม I)');
  const panelOpen = () => equipBestButton() && (equipSellButton() || equipNoMatchButton());
  // ชั้นเดียวที่ retry ได้: ทุกรอบลองใหม่ต้องเริ่มจากหน้าร้าน -> กด I เปิดกระเป๋า -> กดเลือกหลายชิ้น
  // เดิมกด I ครั้งเดียวตอนเริ่ม การลองซ้ำของ helper จึงวนรอปุ่มเดิมโดยไม่เปิดกระเป๋าใหม่
  await runStep(async () => {
    // ขั้น 1: ต้องยืนถึงร้านลุงโกโก้ก่อนกด I (ปุ่มเดินไปหาลุงโกโก้หายเมื่อถึงร้าน)
    // dump จริง 23:11: ตอนเริ่มขั้นนี้ปุ่ม 'พาเดินไปหาลุงโกโก้' ยังอยู่ disabled=false
    //   แปลว่าตัวไม่ได้อยู่ร้าน แม้หน้าร้านจะเปิดค้างอยู่ (ไม่พิสูจน์ว่าขั้นก่อนหน้าทำค้าง)
    // ใช้ openUncleCocoShop ที่มีอยู่แล้ว: เปิดร้านถ้ายังปิด กดเดินถ้าปุ่มยังอยู่
    // รอจนถึงร้านสูงสุด 150 วิแทนโค้ดกดปุ่มเดินและรอซ้ำที่เคยเขียนไว้ตรงนี้
    try {
      await openUncleCocoShop(signal, true, onPoll);
    } catch (error) {
      equipDebugDump('shop-not-open');
      throw error;
    }
    say('หน้าต่างขายขึ้นแล้ว · กำลังกดปุ่มกระเป๋าเปิดกระเป๋า');
    // ขั้น 2: กดปุ่มกระเป๋า [data-a="I"] ต้องเห็นหน้าสวมใส่ equip คู่กระเป๋าจริงบนจอก่อน ห้ามข้ามไปหาปุ่ม
    if (panelOpen()) return;
    if (!equipBagPairVisible()) {
      const bagButton = await runStep(() => waitFor(signal, equipBagButton, 8000,
        'ไม่พบปุ่มกระเป๋า data-a=I', 250, false, onPoll));
      press(signal, bagButton, 'กดปุ่มกระเป๋าเปิดกระเป๋าไม่ได้');
      try {
        await waitFor(signal, equipBagPairVisible, 12000,
          'กดปุ่มกระเป๋าแล้วไม่เห็นสวมใส่ equip คู่กระเป๋าบนจอ · ลองเปิดกระเป๋าใหม่', 250, false, onPoll);
      } catch (error) {
        equipDebugDump('bag-pair-not-open');
        throw error;
      }
    }
    say('เห็นหน้าสวมใส่คู่กระเป๋าบนจอแล้ว · กำลังหาปุ่มเลือกหลายชิ้น');
    let lastBagPressAt;
    try {
      await waitFor(signal, () => {
        if (panelOpen()) return true;
        const button = equipMultiSelectButton();
        if (!button) {
          // กดปุ่มกระเป๋าใหม่เฉพาะตอนไม่เห็นคู่ equip+bag บนจอ และกดเป็นจังหวะ ไม่กดรัว
          // ถ้าเห็นคู่แล้วแต่ยังไม่มีปุ่ม ให้รอต่อ (dump จะบอกหลังหมดเวลา) ไม่กดปิดกระเป๋า
          if (!equipBagPairVisible() && equipBagButton() &&
              (lastBagPressAt == null || performance.now() - lastBagPressAt >= 1200)) {
            lastBagPressAt = performance.now();
            press(signal, equipBagButton(), 'กดปุ่มกระเป๋าเปิดกระเป๋าไม่ได้');
          }
          return false;
        }
        say('กดเลือกหลายชิ้นแล้ว');
        press(signal, button, 'กดเลือกหลายชิ้นไม่ได้');
        return true;
      }, 20000, 'ไม่พบปุ่มเลือกหลายชิ้นในกระเป๋า (ต้องยืนใกล้ร้านลุงโกโก้)', 300, false, onPoll);
    } catch (error) {
      // dump ในขั้นนี้เลย ไม่ใช่หลัง retry จบ: ผู้ใช้กดคัดลอก Debug Info ระหว่างลองใหม่ได้
      equipDebugDump('multi-select-not-found');
      throw error;
    }
    // หลังกดเลือกหลายชิ้น ไม่บังคับว่าปุ่มขายต้องโผล่ทันที เกมบางแบบซ่อนปุ่มชั่วคราว
    // ขั้นถัดไปจะรอปุ่มเก็บชิ้นดีสุดและผลขายเอง ถ้าไม่เห็นจะรายงานขั้นนั้นแทนการวนซ้ำตรงนี้
  });
  say('กำลังขายอุปกรณ์เกรด ' + grades.join(','));
  // 3) ตั้งเก็บชิ้นดีสุดและรวมชิ้นตีบวกตามช่องในหน้าตั้งค่า (ค่าเริ่มต้น: เก็บดีสุดเปิด ตีบวกปิด)
  // dump จริง 13:04: กดเลือกหลายชิ้นผ่านแล้ว แต่ปุ่มนี้หาไม่เจอและไม่มี dump ของขั้นนี้
  // ถ้าเกมไม่มีปุ่มจริง ให้เตือนแล้วไปต่อ ไม่หยุดขายทั้งรอบ
  const wantKeepBest = sellEquipKeepBestToggle.checked;
  let best = equipBestCheckbox() || equipBestButton();
  if (!best) {
    try {
      best = await runStep(() => waitFor(signal, () => equipBestCheckbox() || equipBestButton(), 15000,
        'ไม่พบช่องเก็บชิ้นดีสุดของแต่ละอย่าง', 300, false, onPoll));
    } catch (error) {
      equipDebugDump('keep-best-not-found');
      say('ไม่พบปุ่มเก็บชิ้นดีสุด · ข้ามขั้นนี้');
    }
  }
  if (best) {
    const bestOn = best.tagName === 'INPUT' ? best.checked : equipGradeOn(best);
    if (bestOn !== wantKeepBest) press(signal, best, wantKeepBest ? 'เปิดเก็บชิ้นดีสุดไม่ได้' : 'ปิดเก็บชิ้นดีสุดไม่ได้');
  }
  await new Promise(resolve => setTimeout(resolve, 250));
  const wantEnhanced = sellEquipEnhancedToggle.checked;
  const enhanced = equipEnhancedButton();
  if (enhanced) {
    const enhancedOn = equipGradeOn(enhanced);
    if (enhancedOn !== wantEnhanced) press(signal, enhanced, wantEnhanced ? 'เปิดรวมชิ้นตีบวกไม่ได้' : 'ปิดรวมชิ้นตีบวกไม่ได้');
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  // 4) ติ๊กเฉพาะเกรดที่เลือก ปิดเกรดที่ไม่ได้เลือกถ้าเกมเปิดค้างไว้ (ช่องติ๊ก <input> ตามรูป)
  for (const grade of [1, 2, 3, 4]) {
    const want = grades.includes(grade);
    let button = equipGradeButton(grade);
    if (!button) continue;
    const on = equipGradeOn(button);
    if (want === on) continue;
    press(signal, button, 'เปลี่ยนเกรด ' + grade + ' ไม่ได้');
    await new Promise(resolve => setTimeout(resolve, 300));
    button = equipGradeButton(grade);
    // สถานะเปิด/ปิดของปุ่มเกรดอ่านจาก class/attr ได้ไม่ครบทุกแบบของเกม
    // ถ้าอ่านแล้วยังตรงข้ามกับที่ต้องการ ให้ลองกดอีกครั้งสั้น ๆ แทนการหยุดทันที
    if (button && equipGradeOn(button) !== want) {
      press(signal, button, 'เปลี่ยนเกรด ' + grade + ' ไม่ได้');
      await new Promise(resolve => setTimeout(resolve, 300));
      button = equipGradeButton(grade);
      if (button && equipGradeOn(button) !== want) {
        say('อ่านสถานะเกรด ' + grade + ' ไม่ได้ · ใช้ค่าที่กดล่าสุด');
      }
    }
  }
  // 4.5) ตั้งตัวกรองการขายในเกม (.ap-pane) ตามเกรดที่เลือก ถ้าไม่ตั้งเกมจะไม่ขาย
  await equipApplySellFilter(signal, grades);
  // 5) ไม่มีของตรงเงื่อนไข -> ไม่กดขาย ปิดจอขายหลายชิ้น/กระเป๋า
  let none;
  try {
    none = await runStep(() => waitFor(signal,
      () => equipNoMatchButton() || equipSellButton(), 15000, 'จอขายอุปกรณ์ไม่แสดงผล', 300, false, onPoll));
  } catch (error) {
    equipDebugDump('sell-result-not-found');
    throw error;
  }
  if (equipNoMatchButton()) {
    say('ไม่มีอุปกรณ์เกรด ' + grades.join(',') + ' ที่ตรงเงื่อนไข');
    // ภาพจริง 21:06: จอขายหลายชิ้นขึ้นว่าไม่มีชิ้นที่ตรงเงื่อนไข ปุ่มขายเป็น disabled
    // ห้าม return ตรงนี้: เดิมกดกากบาท shopbag อย่างเดียว หน้าขายค้างแล้วรอบถัดไปพัง
    // ต้องตกไปปิดด้วย dismissEquipSaleWindows เหมือนตอนขายสำเร็จ (ปุ่ม bulk aria-label="ปิด")
  } else if (none) {
    const before = weight();
    const countMatch = (none.innerText || none.textContent || '').match(/ขาย\s*([\d,]+)\s*ชิ้น/);
    const count = countMatch ? readNumber(countMatch[1]) : null;
    say('กำลังขายอุปกรณ์ ' + (count ?? '?') + ' ชิ้น เกรด ' + grades.join(','));
    press(signal, none, 'กดขายอุปกรณ์ไม่ได้');
    const confirm = await runStep(() => waitFor(signal, equipSellConfirm, 3000, 'เกมไม่แสดงปุ่มกดอีกครั้งเพื่อยืนยันขายอุปกรณ์', 80, false, onPoll));
    press(signal, confirm, 'กดยืนยันขายอุปกรณ์ไม่ได้');
    await verifyGameAction(signal, runStep, () => {
      const load = weight();
      return before !== null && load !== null && load < before;
    }, 15000, 'น้ำหนักยังไม่ลดหลังขายอุปกรณ์', 300, { onPoll });
    say('ขายอุปกรณ์แล้ว · เกรด ' + grades.join(','));
  }
  // หลังขาย (หรือไม่มีของตรงเงื่อนไข): ปิดจอ bulk + กระเป๋า bag + หน้าใส่ equip ให้เหลือแต่หน้าร้าน
  await dismissEquipSaleWindows(signal);
}

// หยุด AUTO ก่อนเข้าหน้าต่างร้าน/ซ่อม: ถ้าเกมไม่รับการกดรอบแรก ให้กดซ้ำทุกรอบ retry
async function stopAutoBefore(signal, runStep, error, onTravelPoll) {
  if (!autoOn()) { debugLog({ stage: 'stop-auto', phase: 'already-off' }); return; }
  startedAuto = true;
  await debugStep('stop-auto', {}, () => runStep(() => {
    if (autoOn()) press(signal, hudAuto(), error);
    return waitFor(signal, () => !autoOn(), 2500, error, 100, false, onTravelPoll);
  }));
}

let nextTravelPotionAt = 0;
const travelHealPoll = signal => () => {
  if (travelHealToggle.checked && performance.now() >= nextTravelPotionAt &&
      (walkingToDestination || !forestCampZone.test(currentZone() || '')) && useTravelPotion(signal)) {
    nextTravelPotionAt = performance.now() + 1000;
  }
};
// ระหว่างเดินไปแมพ/จุดขุด/จุดปักหมุด (นอกค่าย): กินยาตามค่าที่ตั้งไว้และจังหวะเว้น 1 วินาทีเดียวกับ travelHealPoll
// เว้นเฉพาะหน้าร้านในค่ายเหมือนตัวลองใหม่เดิม จึงไม่ใส่ heal ให้ทางเดินในค่าย (ไปร้านโกโก้/ช่างตีเหล็ก): ใส่ไปก็ไม่ทำงาน
// กดยาไม่สำเร็จระหว่างเดินต้องไม่หยุดรอบเดิน จึงครอบ try/catch ไว้ชั้นนอกสุด
const walkHealPoll = signal => {
  const heal = travelHealPoll(signal);
  return () => {
    try {
      if (forestCampZone.test(currentZone() || '')) return;
      heal();
    } catch { /* กดยาไม่ได้ระหว่างเดิน: ไม่หยุดรอบเดิน */ }
  };
};

async function sellMaterials(signal, runStep = runOnce, { forPurchase = false, warpBeforeSale = false, onTravelPoll, sellMaterialsToo = true } = {}) {
  // Night Mode: ปิด throttle ก่อนงานกลับค่ายทุกเส้นทาง (ขาย/ฝากที่ต้องกดยืนยันภายใน 1-2 วินาที)
  // ส่งซ้ำแม้ธงเดิมเป็น false: กัน main ค้าง throttle จากข้อความปิดที่หายไปก่อนถึงขั้นนี้
  reportGameAuto(false, true);
  debugLog({ stage: 'camp-start', phase: 'start', forPurchase, warpBeforeSale, sellMaterialsToo, ...debugState() });
  clearCampRunPath();
  if (sellMaterialsToo) setCampRunStep('sellMaterials');
  say('กำลังไปหาลุงโกโก้');
  dismissFarmReport(signal);
  if (warpBeforeSale) {
    await stopAutoBefore(signal, runStep, 'เกมยังไม่หยุด AUTO ก่อนขาย', onTravelPoll);
    if (!atForestCampNow()) say('กำลังวาร์ปกลับค่าย 20 เหรียญเพื่อขาย');
    await warpToForestCamp(signal, { runStep, onPoll: onTravelPoll });
    say('กำลังเดินไปร้านลุงโกโก้เพื่อขาย');
  } else if (!forPurchase) {
    const heavyWalk = weightPrompt();
    if (heavyWalk) {
      press(signal, heavyWalk, 'เริ่มเดินไปขายไม่ได้');
      walkingToDestination = true;
      await runStep(() => waitFor(signal, () => shopWindow() || atForestCampNow(),
        180000, 'เดินกลับค่ายไม่สำเร็จ', 650));
    }
  }
  await runStep(() => openUncleCocoShop(signal, true, onTravelPoll));
  const sellAll = () => {
    const shop = shopWindow();
    return shop && visible('button[data-sellall]', shop);
  };
  const saleAmount = button => readNumber(button?.innerText.match(/([\d,]+)\s*$/)?.[1]);
  // ทริปอุปกรณ์ล้วน: ไม่รอและไม่กดปุ่มขายวัสดุเลย เปิดร้านแล้วไปขั้นอุปกรณ์ทันที
  const sale = sellMaterialsToo
    ? await runStep(() => waitFor(signal, () => {
        const button = sellAll();
        return button && (!button.disabled || forPurchase && saleAmount(button) === 0) && button;
      }, 150000, 'ยังขายวัสดุไม่ได้ที่ร้านลุงโกโก้', 400))
    : null;
  const amount = sale ? saleAmount(sale) : 0;
  // ขั้นที่เหลือเดินตามลำดับจิ๊กซอ (campOrder) หลังขั้นขายวัสดุที่ล็อกเป็นขั้นแรกของฟังก์ชันอยู่แล้ว
  // ขั้นเสริมพลาดได้เฉพาะตอนซื้อยา (!forPurchase ต้องโยนต่อ)
  const clearStep = async (label, action, id) => {
    setCampRunStep(id);
    const startedAt = performance.now();
    debugLog({ stage: 'camp-step', phase: 'start', step: id, label, ...debugState() });
    try {
      const outcome = await action();
      // ฝากไม่มีของ ('empty') และฝากแล้วน้ำหนักไม่ลด ('skipped') = ข้าม ไม่ใช่เสร็จสมบูรณ์
      if (outcome === 'empty' || outcome === 'skipped') skippedCampRunStep(id);
      else doneCampRunStep(id);
      debugLog({ stage: 'camp-step', phase: 'end', step: id, label, result: outcome === 'empty' || outcome === 'skipped' ? outcome : 'ok', ms: Math.round(performance.now() - startedAt), ...debugState() });
    } catch (error) {
      debugLog({ stage: 'camp-step', phase: 'fail', step: id, label, ms: Math.round(performance.now() - startedAt), error: String(error?.message || error).slice(0, 120), ...debugState() });
      if (campRunState[id] === 'running') delete campRunState[id];
      refreshCampPath();
      if (!forPurchase || signal.aborted) throw error;
      say(label + 'ไม่สำเร็จ · ข้ามไปขั้นต่อไป (' + (error?.message || error) + ')');
    }
  };
  const clearHeavyBag = async ({ forceDepositMaterials = false } = {}) => {
    if (forceDepositMaterials) clearCampRunPath();
    for (const id of campOrder) {
      if (id === 'sellEquip' && sellEquipToggle.checked) {
        await clearStep('ขายอุปกรณ์', () => sellEquipment(signal, runStep, onTravelPoll), 'sellEquip');
      } else if (id === 'depositEquip' && depositEquipToggle.checked) {
        await clearStep('ฝากอุปกรณ์', () => depositEquipment(signal, runStep, onTravelPoll), 'depositEquip');
      } else if (id === 'depositMaterials' && depositMaterialsToggle.checked &&
        (forceDepositMaterials || (weight() ?? 0) >= activeSellAt())) {
        await clearStep('ฝากวัสดุ', () => depositMaterials(signal, runStep, onTravelPoll), 'depositMaterials');
      } else if (id === 'repair' && autoRepairToggle.checked &&
        ((repairEveryToggle && repairEveryToggle.checked) || weaponRepairWarning())) {
        await clearStep('ซ่อม', () => repairAtCampFromShop(signal, runStep), 'repair');
      }
    }
  };
  // ขายก่อนซื้อยาแม้ยอดขายวัสดุเป็น 0: กระเป๋าอาจหนักด้วยอุปกรณ์ล้วน ต้องล้างต่อด้วยขายอุปกรณ์/ฝากอุปกรณ์ ไม่งั้นซื้อยาเสร็จแล้วหนักเกินจนบอทหยุดเอง
  if (!sellMaterialsToo) {
    await clearHeavyBag();
    clearCampRunPath();
    return clearHeavyBag;
  }
  if (amount === 0) {
    say('ไม่มีวัสดุขาย · ข้ามไปขั้นต่อไป');
    doneCampRunStep('sellMaterials');
    await clearHeavyBag();
    clearCampRunPath();
    return clearHeavyBag;
  }
  // เงินสดถึงเกณฑ์ที่ตั้งไว้: ฝากวัสดุแทนขาย (ตายเสียเงินสด 1% ของเงินทั้งหมด)
  // เกณฑ์ 0 = ปิด · อ่านเงินสดไม่ได้ = ขายตามเดิม ไม่เดาว่าถึงเกณฑ์
  const cashNow = shopCoins();
  if (sellCoinLimit > 0 && cashNow !== null && cashNow >= sellCoinLimit) {
    say('เงินสด ' + cashNow.toLocaleString() + ' เหรียญถึงเกณฑ์ ' + sellCoinLimit.toLocaleString() + ' · ฝากวัสดุแทนขาย กันตายเสีย 1%');
    doneCampRunStep('sellMaterials');
    await clearHeavyBag({ forceDepositMaterials: true });
    clearCampRunPath();
    if (!forPurchase && (weight() ?? 0) >= activeSellAt()) {
      throw new Error(`ฝากแล้วแต่น้ำหนักยังถึง ${Math.round(activeSellAt() * 100)}% กรุณาจัดการของ`);
    }
    return clearHeavyBag;
  }
  const before = weight();
  const coinsBefore = cashNow;
  if (forPurchase && coinsBefore === null) throw new Error('อ่านยอดเหรียญก่อนขายวัสดุไม่ได้');
  say('กำลังขายวัสดุทั้งหมด ' + amount + ' เหรียญ');
  const sellStartedAt = performance.now();
  press(signal, sale, 'เปิดยืนยันการขายไม่ได้');
  // เกมเวอร์ชันใหม่: กดขายวัสดุทั้งหมดแล้วเปิดหน้าต่าง [data-sq="confirm"] หัวข้อ "ขายวัสดุทั้งหมด"
  // พร้อมปุ่ม "ยืนยันขาย" (button[data-a="yes"]) แทนปุ่มขายเดิมที่เปลี่ยนข้อความเป็น "กดอีกครั้ง"
  const saleDialogConfirm = () => {
    const dialog = visible('#sq [data-sq="confirm"]');
    if (!dialog) return null;
    const title = dialog.querySelector('[data-f="title"]')?.textContent || '';
    const button = visible('button[data-a="yes"]', dialog);
    if (!/ขายวัสดุทั้งหมด|ยืนยันขาย/.test(title) || !button || button.disabled ||
        button.getAttribute('aria-disabled') === 'true') return null;
    return button;
  };
  const confirm = await waitFor(signal, () => {
    const dialogButton = saleDialogConfirm();
    if (dialogButton) return dialogButton;
    const button = sellAll();
    return button && !button.disabled && /Press again|กดอีกครั้ง|กดซ้ำ|กดยืนยัน|ยืนยันอีกครั้ง/i.test(button.innerText) &&
      saleAmount(button) === amount &&
      button;
  }, 3000, 'เกมไม่แสดงยอดยืนยันเดิม จึงหยุดรอบขาย', 60);
  debugLog({ stage: 'sell-materials-confirm', confirmMs: Math.round(performance.now() - sellStartedAt), amount, ...debugState() });
  press(signal, confirm, 'ยืนยันการขายไม่ได้');
  await verifyGameAction(signal, runStep, () => {
    const load = weight();
    const saleButton = sellAll();
    // ยืนยันว่าน้ำหนักลด หรือปุ่มขายถูก disable (ขายเสร็จแล้ว)
    const weightDecreased = load !== null && load < before;
    const buttonDisabled = !saleButton || saleButton.disabled;
    const coinsIncreased = !forPurchase || (shopCoins() ?? 0) > coinsBefore;
    return weightDecreased || (buttonDisabled && coinsIncreased);
  }, 30000, 'ยังยืนยันไม่ได้ว่าน้ำหนักลดหลังขาย');
  debugLog({ stage: 'sell-materials', phase: 'end', ms: Math.round(performance.now() - sellStartedAt), amount, before, weightAfter: weight(), ...debugState() });
  doneCampRunStep('sellMaterials');
  await clearHeavyBag();
  clearCampRunPath();
  if (!forPurchase) await dismissSaleWindows(signal);
  if (!forPurchase && (weight() ?? 0) >= activeSellAt()) {
    throw new Error(`ขายแล้วแต่น้ำหนักยังถึง ${Math.round(activeSellAt() * 100)}% กรุณาฝากของในคลัง`);
  }
  return clearHeavyBag;
}

function domDurabilityPercent() {
  // อ่านเฉพาะปุ่มในหน้าต่าง craft ที่เปิดอยู่: ปิดหน้าต่างแล้วปุ่มเก่าค้างในเอกสารกับค่าจากรอบก่อน (เช่น 87% หลังซ่อมแล้ว)
  const panel = craftWindow();
  if (!panel) return null;
  const buttons = [...panel.querySelectorAll('[data-durone]')];
  const percents = buttons.map(button => {
    if (!button.getClientRects().length || getComputedStyle(button).visibility !== 'visible') return null;
    const row = button.parentElement;
    const percent = [...(row?.querySelectorAll('b') || [])]
      .map(node => Number(node.textContent.trim().replace('%', '')))
      .find(value => Number.isFinite(value));
    return Number.isFinite(percent) ? percent : null;
  }).filter(value => value !== null);
  return percents.length ? Math.min(...percents) : null;
}

// ความทนต่ำสุดจากข้อความในหน้าต่างซ่อม (เช่น "อาวุธ ทน 15%")
function textDurabilityPercent() {
  const durability = /(?:Weapon durability|อาวุธ[\s\t]*ทน(?:ทาน)?|ความทนทาน(?:ของ)?อาวุธ|ทนทาน(?:ของ)?อาวุธ)\s*[:：]?\s*(\d{1,3})\s*%/i;
  const panel = craftWindow();
  if (!panel) return null; // สแกนเฉพาะหน้าต่าง craft ที่เปิดอยู่ ไม่กวาดปุ่มทั้งเอกสาร
  for (const button of panel.querySelectorAll('button')) {
    // Thai build labels the button "ซ่อม" / "ซ่อมทั้งหมด".
    if (!ThaiPatterns.repairLabel.test(button.innerText.trim()) ||
        !button.getClientRects().length || getComputedStyle(button).visibility !== 'visible') continue;
    let context = button.parentElement;
    for (let depth = 0; context && depth < 4; depth++, context = context.parentElement) {
      const match = (context.innerText || '').match(durability);
      if (match) return Number(match[1]);
    }
  }
  return null;
}

function weaponRepairWarning() {
  // อ่านทุก 1.2 วินาที กันการกวาด DOM ถี่เกินไประหว่างฟาร์ม
  const now = performance.now();
  if (now - repairProbeAt < 1200) return repairProbeValue === true;
  repairProbeAt = now;
  // ใช้ค่าความทนจริงจากเกมก่อน (ไม่ต้องเปิดหน้า Repair)
  const current = campState();
  let percent = current && current.repair && Number.isFinite(current.repair.minDur)
    ? current.repair.minDur : null;
  if (percent === null) percent = domDurabilityPercent();
  if (percent === null) percent = textDurabilityPercent();
  repairProbeValue = percent !== null && percent <= activeRepairAt();
  return repairProbeValue;
}

// ความทนต่ำสุดที่อ่านได้ตอนนี้: จากเกมก่อน แล้วค่อยจากหน้า Repair
function repairableDurability() {
  const state = campState();
  const fromGame = state && state.repair && Number.isFinite(state.repair.minDur)
    ? state.repair.minDur : null;
  if (fromGame !== null) return fromGame;
  const fromDom = domDurabilityPercent();
  return fromDom !== null ? fromDom : textDurabilityPercent();
}

const craftControl = selector => {
  const panel = craftWindow();
  return panel && visible(selector, panel);
};
const repairAll = () => craftControl('button[data-durfix="1"]');
const walkToSmith = () => craftControl('button[data-durwalk="1"]');
const nothingToRepair = button => {
  if (!button) return false;
  const text = String(button.innerText || '');
  const matched = text.match(/([\d,]+)\s*(?:ชิ้น|pcs?|items?)/i);
  const count = matched ? Number(matched[1].replaceAll(',', '')) : null;
  return button.disabled || button.getAttribute('aria-disabled') === 'true' ||
    /ไม่มีของที่ต้องซ่อม|nothing to repair/i.test(text) || count === 0 || !/\d/.test(text);
};

async function openCrafting(signal) {
  if (!craftWindow()) {
    const canvas = visible('canvas#view');
    if (canvas) await nightCampMining.holdKeys(canvas, ['y'], 55, signal);
  }
  return openWindow(signal, 'Y', craftWindow);
}

const dismissRepairWindow = signal => dismissCraftingWindow({
  signal, quietMs: 700, failure: 'ปิดหน้า Repair ไม่สำเร็จ · หยุดก่อนเดินกลับแมพฟาร์ม'
});

// ซ่อมผ่านคำสั่งของเกมโดยตรง: เดินไปหาป๋าหมูหริ่งเอง แล้วกดซ่อมทั้งหมด
// เร็วกว่าเปิดหน้า Crafting และไม่ต้องพึ่ง data-durfix ที่อาจเปลี่ยน
// รูปจริง 20:31: หน้าซ่อมเปิดค้างอยู่แล้ว ของต้องซ่อม 1 ชิ้น (คทาเบ้าหลอม 74%)
// แต่ bridge ยังบอกว่าไม่ใกล้โรงตีเหล็ก รอเดิน 45 วินาทีแล้วลองใหม่วน 3/3 ไม่จบ
// เดิม await runStep(waitFor...) ไม่ดัก GameWaitTimeout จึงไม่เคยตกไปหน้า Repair
// แก้: ถ้าเดินไม่ถึงในเวลาที่ให้ ให้คืน false ทันที แล้วให้หน้าซ่อมเป็นทางต่อเหมือนเดิม
async function repairViaCampBridge(signal, runStep) {
  let current = campState();
  if (!current || current.mapId !== 'camp' || !current.repair || !current.repair.api) return false;
  let action = campBridge({ action: 'repair' });
  if (!action || action.unsupported) return false;
  if (action.ok && action.walking) {
    say('กำลังเดินไปหาป๋าหมูหริ่ง');
    // รอครั้งเดียวจบ ไม่ใช้ runStep: ตัวลองใหม่วนทำรอบกู้ไม่จบ (เห็นจริง 20:32-20:34)
    // เดินไม่ถึงใน 45 วิ คืน false ให้ไปหน้า Repair ต่อทันที
    try {
      await waitFor(signal, () => {
        const state = campState();
        return state && state.repair && state.repair.near && state;
      }, 45000, 'ยังเดินไปถึงโรงตีเหล็กไม่ได้', 300);
    } catch (error) {
      if (signal.aborted || !(error instanceof GameWaitTimeout)) throw error;
      return false;
    }
    action = campBridge({ action: 'repair' });
  }
  if (!action || action.unsupported || !action.ok) {
    if (action && action.unsupported) return false;
    throw new Error(action && action.message ? action.message : 'สั่งซ่อมไม่สำเร็จ');
  }
  if (action.done) {
    resetRepairProbe();
    return true;
  }
  if (!action.started) return false;
  say('กำลังซ่อม ' + action.n + ' ชิ้น · ' + action.coins + ' เหรียญ');
  // เกมอาจส่งผลซ่อมช้า หรือรับการกดครั้งแรกไม่ครบ
  // ตรวจหลายทาง: ยอดค้างเป็น 0, ความทนเพิ่มขึ้น, หรือปุ่มในหน้า Repair ขึ้นว่าซ่อมครบแล้ว
  const beforeDur = repairableDurability();
  const repaired = () => {
    const state = campState();
    if (!state || !state.repair) return false;
    // เช็กปุ่มหน้าซ่อมก่อน: หลังซ่อมสำเร็จปุ่มขึ้น "ไม่มีของที่ต้องซ่อม" แม้ bridge ยังส่งยอดค้างเก่าหรือค่าความทนจากปุ่มเก่ายังค้าง
    if (nothingToRepair(repairAll()) === true) return true;
    if (state.repair.quote && state.repair.quote.n === 0) return true;
    const after = repairableDurability();
    if (beforeDur !== null && after !== null && after > beforeDur) return true;
    return false;
  };
  let lastError = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt) {
      const again = campBridge({ action: 'repair' });
      if (again && again.ok && again.started) say('กดซ่อมซ้ำ · ยังเหลือ ' + again.n + ' ชิ้น');
    }
    try {
      await verifyGameAction(signal, runStep, repaired, 12000,
        'ยังยืนยันว่าซ่อมครบไม่ได้ · ตรวจหน้า Repair', 250, { protectFromDeath: true });
      lastError = null;
      break;
    } catch (error) {
      if (signal.aborted || !(error instanceof GameWaitTimeout)) throw error;
      lastError = error;
    }
  }
  if (lastError) throw lastError;
  resetRepairProbe();
  say('ซ่อมอุปกรณ์แล้ว');
  return true;
}

// เดินไปหาป๋าหมูหริ่งจากหน้า Repair: รวมตรรกะสองจุดเดิม (repairAtCampFromShop + repairAtCamp) ไว้ที่เดียว
// HTML จริง: ปุ่ม data-durwalk="1" พาเดินไปหาป๋าหมูหริ่ง มีเฉพาะตอนยังเดินไม่ถึง เดินถึงแล้วปุ่มหาย
// พฤติกรรมเดิมทุกข้อ: ไม่มีปุ่มหรือไม่มีอะไรต้องซ่อม -> คืนปุ่มเดิมทันที · เห็นปุ่ม -> กดแล้วรอ 25 วินาที
// ครบเวลาแล้วยังเห็นปุ่ม -> กดปุ่มเดิมอีกครั้งแล้วรอต่อ 25 วินาที · ถ้ายังไม่ถึงโยนข้อความเดิมจบ ห้ามวนไม่จบ
// สำคัญ: ห้ามส่งการรอเดินผ่าน runStep ตรง ๆ เพราะตัวรันลองใหม่วนไม่มีจบ (ขึ้น รอกู้การทำงานต่อ)
// รอบจริง 20:32-20:34: ข้อความ รอกู้การทำงานต่อ วน 3 รอบแล้วผู้ใช้ต้องกดหยุดเอง
// แก้: รอเดินโดยตรง ไม่ส่งผ่านตัวรันลองใหม่วน ให้ timeout ของการรอเองจบ แล้วกดปุ่มซ้ำตามตรรกะด้านล่างนี้
async function walkToSmithAndWait(signal, button) {
  const walk = walkToSmith();
  if (!walk || nothingToRepair(button)) return button;
  say('กำลังเดินไปหาช่างตีเหล็ก (Papa Muri)');
  press(signal, walk, 'กดเดินไปหาช่างตีเหล็กไม่ได้');
  walkingToDestination = true;
  try {
    for (let attempt = 0; ; attempt++) {
      try {
        return await waitFor(signal, () => !walkToSmith() && repairAll(), 25000,
          'ยังเดินไปไม่ถึงช่างตีเหล็ก', 150);
      } catch (error) {
        if (signal.aborted || !(error instanceof GameWaitTimeout) || attempt >= 1) throw error;
        const again = walkToSmith();
        if (!again) throw error;
        say('ยังเดินไม่ถึงป๋าหมูหริ่ง · กดปุ่มพาเดินอีกครั้ง');
        press(signal, again, 'กดเดินไปหาช่างตีเหล็กไม่ได้');
      }
    }
  } finally {
    walkingToDestination = false;
  }
}

// ซ่อมตอนอยู่ที่ร้านแล้ว (ใช้ในจิ๊กซอ): ไม่วาร์ป ไม่หยุด AUTO ซ้ำ · ใช้หัวใจซ่อมเดิม
async function repairAtCampFromShop(signal, runStep) {
  return debugStep('repair-shop', {}, () => repairAtCampFromShopInner(signal, runStep));
}
async function repairAtCampFromShopInner(signal, runStep) {
  checkAlive();
  await stopAutoBefore(signal, runStep, 'เกมยังไม่หยุด AUTO ก่อนซ่อม');
  dismissFarmReport(signal);
  let bridgeRepaired = false;
  try {
    bridgeRepaired = await repairViaCampBridge(signal, runStep);
  } catch (error) {
    if (signal.aborted) throw error; // verifyGameAction แปลงหมดเวลา (confirmationOnly) เป็น Error ธรรมดา ต้องรับแล้วตกไปหน้า Repair
    say(error.message + ' · ลองซ่อมผ่านหน้า Repair');
  }
  if (bridgeRepaired) {
    await runStep(() => dismissRepairWindow(signal));
    return;
  }
  // ซ่อมทุกครั้ง: คำสั่งตรงยังไม่ได้ยืนยันว่าซ่อมแล้ว อาจไม่มีอะไรต้องซ่อม ให้เปิดหน้า Repair เช็กต่อด้านล่าง
  let button = await runStep(async () => {
    const panel = await openCrafting(signal);
    if (!repairAll()) {
      const repairTab = () => craftControl('button[data-cgo="repair"]');
      const pages = visible('button[data-crail="1"]', panel);
      if (!repairTab() && pages) press(signal, pages, 'เปิดเมนู Crafting ไม่ได้');
      const tab = await waitFor(signal, repairTab, 2500, 'ไม่พบแท็บ Repair', 100);
      press(signal, tab, 'เปิดแท็บ Repair ไม่ได้');
    }
    return waitFor(signal, repairAll, 2500, 'เกมยังไม่แสดงรายการซ่อม', 100);
  });
  button = await walkToSmithAndWait(signal, button);
  if (nothingToRepair(button)) say('ไม่มีอะไรต้องซ่อม · ข้ามไปขั้นต่อไป');
  if (!nothingToRepair(button)) {
    const numbers = button.innerText.match(/\d[\d,]*/g) || [];
    if (numbers.length < 2 || !Number(numbers[0])) throw new Error('อ่านจำนวนอุปกรณ์หรือราคาซ่อมไม่ได้');
    const price = Number(numbers.at(-1).replaceAll(',', ''));
    if (button.disabled || button.getAttribute('aria-disabled') === 'true') {
      throw new Error('กดซ่อมไม่ได้ · ราคาที่เกมแสดง ' + price + ' เหรียญ');
    }
    say('กำลังซ่อม ' + numbers[0] + ' ชิ้น · ' + price + ' เหรียญ');
    press(signal, button, 'กด Repair all ไม่ได้');
    await verifyGameAction(signal, runStep, () => nothingToRepair(repairAll()), 7000,
      'ยังยืนยันว่าซ่อมครบไม่ได้ · ตรวจหน้า Repair', 150);
  }
  await runStep(() => dismissRepairWindow(signal));
}

async function repairAtCamp(signal, runStep) {
  checkAlive();
  await stopAutoBefore(signal, runStep, 'เกมยังไม่หยุด AUTO ก่อนซ่อม');
  dismissFarmReport(signal);
  say('กำลังกลับค่ายกลางป่าเพื่อซ่อมอุปกรณ์');
  await warpToForestCamp(signal, { runStep });
  if (walkingToDestination) {
    const canvas = visible('canvas#view');
    if (canvas) await nightCampMining.holdKeys(canvas, ['a'], 55, signal);
    walkingToDestination = false;
  }
  let bridgeRepaired = false;
  try {
    bridgeRepaired = await repairViaCampBridge(signal, runStep);
  } catch (error) {
    if (signal.aborted) throw error; // verifyGameAction แปลงหมดเวลา (confirmationOnly) เป็น Error ธรรมดา ต้องรับแล้วตกไปหน้า Repair
    // คำสั่งซ่อมตรงยืนยันผลไม่ได้: ลองทางหน้า Repair ก่อน ไม่หยุดบอททั้งรอบ
    say(error.message + ' · ลองซ่อมผ่านหน้า Repair');
  }
  if (bridgeRepaired) {
    await runStep(() => dismissRepairWindow(signal));
    return;
  }

  let button = await runStep(async () => {
    const panel = await openCrafting(signal);
    if (!repairAll()) {
      const repairTab = () => craftControl('button[data-cgo="repair"]');
      const pages = visible('button[data-crail="1"]', panel);
      if (!repairTab() && pages) press(signal, pages, 'เปิดเมนู Crafting ไม่ได้');
      const tab = await waitFor(signal, repairTab, 2500, 'ไม่พบแท็บ Repair', 100);
      press(signal, tab, 'เปิดแท็บ Repair ไม่ได้');
    }
    return waitFor(signal, repairAll, 2500, 'เกมยังไม่แสดงรายการซ่อม', 100);
  });
  button = await walkToSmithAndWait(signal, button);

  if (!nothingToRepair(button)) {
    const numbers = button.innerText.match(/\d[\d,]*/g) || [];
    if (numbers.length < 2 || !Number(numbers[0])) throw new Error('อ่านจำนวนอุปกรณ์หรือราคาซ่อมไม่ได้');
    const price = Number(numbers.at(-1).replaceAll(',', ''));
    if (button.disabled || button.getAttribute('aria-disabled') === 'true') {
      throw new Error('กดซ่อมไม่ได้ · ราคาที่เกมแสดง ' + price + ' เหรียญ');
    }
    say('กำลังซ่อม ' + numbers[0] + ' ชิ้น · ' + price + ' เหรียญ');
    press(signal, button, 'กด Repair all ไม่ได้');
    await verifyGameAction(signal, runStep, () => nothingToRepair(repairAll()), 7000,
      'ยังยืนยันว่าซ่อมครบไม่ได้ · ตรวจหน้า Repair', 150);
  }
  await runStep(() => dismissRepairWindow(signal));
}
