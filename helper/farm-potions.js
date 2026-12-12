/* Copyright (c) 2026 Androidmodthai. All rights reserved. */
/* SPDX-License-Identifier: LicenseRef-Androidmodthai-Proprietary */
/* Written authorization from the rights holder is required to modify, bypass licensing, or redistribute this software. See LICENSE.txt. */
// เติมยา ต้มยา และสั่งซื้อ — แยกจาก farm.js ขั้น 4 (ย้ายตรง ๆ ไม่เปลี่ยนค่าหรือลำดับการเรียก)
// ไฟล์นี้โหลดหลัง farm-shop.js ใน bundle เดียวกัน จึงเรียกชื่อเดิมจาก farm.js ได้ตรง ๆ

const readNumber = text => /^\d+(?:,\d{3})*$/.test(text || '') ? Number(text.replaceAll(',', '')) : null;
const potionShopKey = ({ index, size }) => potionColors[index].toLowerCase() +
  (size === 'S' ? '' : '_' + size.toLowerCase());
const shopCoins = () => {
  const shop = shopWindow();
  const value = shop && visible('[data-f="coins"]', shop);
  return readNumber((value || visible('#sq [data-a="I"] [data-f="coins"]'))?.textContent.trim());
};

function potionStock(potion) {
  let stock;
  const receive = event => { stock = event.detail; };
  document.addEventListener('nightcamp-helper:potion-stock-result', receive, { once: true });
  try {
    document.dispatchEvent(new CustomEvent('nightcamp-helper:potion-stock', { detail: potionShopKey(potion) }));
  } finally {
    document.removeEventListener('nightcamp-helper:potion-stock-result', receive);
  }
  if (Number.isSafeInteger(stock) && stock >= 0) return stock;
  const { index, size } = potion;
  const slot = visible(`#sq button[data-a="pot${index + 1}"]`);
  const englishLabel = `${potionColors[index]} Potion ${size}`;
  const thaiLabel = `${farmPotions[index]}${potionSizeThai[size] || ''}`;
  const entry = slot?.getAttribute('title')?.split('·').find(text => {
    const label = text.trim();
    return label.startsWith(englishLabel + ' ') || label.startsWith(thaiLabel) ||
      (label.startsWith(farmPotions[index]) && label.includes(potionSizeThai[size] || ''));
  });
  return readNumber(entry?.trim().split(/\s+/).at(-1));
}

// the page's own words for a bottle: "ยาแดงเล็ก" (Thai) or "Red Potion S" (English)
const potionSizeThai = { S: 'เล็ก', M: 'กลาง', L: 'ใหญ่' };
function brewRow(panel, potion) {
  // A brewable batch carries data-brewn="<bottle id>:<batches>"; the row is the .it around it.
  const hooked = panel.querySelector(`[data-brewn^="${CSS.escape(potionShopKey(potion))}:"]`);
  if (hooked) return hooked.closest('.it');
  // A batch the hero cannot brew yet renders no hook: find the row by its bottle name instead.
  const thai = farmPotions[potion.index] + potionSizeThai[potion.size];
  const english = `${potionColors[potion.index]} Potion ${potion.size}`;
  const rows = [...panel.querySelectorAll('.it')];
  const labelOf = row => (row.querySelector('.n')?.textContent || row.innerText).trim();
  return rows.find(row => {
    const label = labelOf(row);
    return label.startsWith(thai) || label.startsWith(english);
  }) || rows.find(row => {
    const label = labelOf(row);
    return label.startsWith(farmPotions[potion.index]) && label.includes(potionSizeThai[potion.size]);
  }) || null;
}

async function withBrewWindow(signal, potion, action, runStep) {
  let brewError;
  try {
    await runStep(async () => {
      const panel = await openCrafting(signal);
      if (!visible('[data-f="sub"]', panel) || !brewRow(panel, potion)?.getClientRects().length) {
        // The fold button's aria-label is localised ("ย่อ" / "Unfold"): the data-sqb hook is the stable part.
        const fold = visible('button[data-sqb="fold"]', panel);
        if (fold) press(signal, fold, 'ขยายหน้า Crafting ไม่ได้');
        if (!craftControl('button[data-cgo="brew"]')) {
          const pages = craftControl('button[data-crail="1"]');
          if (pages) press(signal, pages, 'เปิดเมนู Crafting ไม่ได้');
        }
        const tab = await waitFor(signal, () => craftControl('button[data-cgo="brew"]'),
          2500, 'ไม่พบแท็บ Brew', 100);
        press(signal, tab, 'เปิดแท็บ Brew ไม่ได้');
      }
      await waitFor(signal, () => {
        const current = craftWindow();
        return current && brewRow(current, potion)?.getClientRects().length;
      }, 3000, 'เกมยังไม่แสดงสูตรยาในหน้า Brew', 100);
    });
    return await action();
  } catch (error) {
    brewError = error;
    throw error;
  } finally {
    try {
      if (brewError || signal.aborted) await dismissCraftingWindow();
      else await runStep(() => dismissCraftingWindow());
    } catch (closeError) {
      if (!brewError) throw closeError;
      brewError.message += ' · ' + closeError.message;
    }
  }
}

// Brew closes its panel on cancellation as well. Repair shares the same close mechanics during its active run.
async function dismissCraftingWindow({ signal = new AbortController().signal, quietMs = 350,
  failure = 'ปิดหน้าต่าง Crafting ไม่สำเร็จ' } = {}) {
  if (!craftWindow()) return;
  const closeDeadline = performance.now() + 10000;
  const verifyDeadline = closeDeadline + quietMs + 250;
  let closedSince;
  let nextCloseAt = 0;
  let clickedClose = false;
  let triedShortcut = false;
  while (performance.now() < verifyDeadline) {
    if (signal.aborted) throw new Error('หยุดแล้ว');
    const panel = craftWindow();
    const now = performance.now();
    if (!panel) {
      if (closedSince == null) closedSince = now;
      if (now - closedSince >= quietMs) return;
    } else {
      closedSince = undefined;
      if (now >= nextCloseAt && now < closeDeadline) {
        const canvas = clickedClose && !triedShortcut && visible('canvas#view');
        if (canvas) {
          triedShortcut = true;
          await nightCampMining.holdKeys(canvas, ['y'], 55, signal);
          nextCloseAt = performance.now() + 700;
        } else {
          const close = visible('button[data-sqb="close"]', panel);
          if (close && !close.disabled && close.getAttribute('aria-disabled') !== 'true') {
            pressWindowClose(signal, close, 'กดปิดหน้า Crafting ไม่ได้');
            clickedClose = true;
            nextCloseAt = now + 700;
          }
        }
      }
    }
    await new Promise(resolve => setTimeout(resolve, 150));
  }
  throw new GameWaitTimeout(failure);
}

function brewBalance(panel = craftWindow()) {
  const available = panel && visible('[data-f="sub"]', panel)?.textContent.trim()
    .match(/(?:You have\s+([\d,]+)\s+monster materials?|มีวัสดุมอนอยู่\s*([\d,]+)\s*ชิ้น)/i);
  const materials = readNumber(available?.[1] || available?.[2]);
  const coins = readNumber(visible('#sq [data-a="I"] [data-f="coins"]')?.textContent.trim());
  return { materials, coins };
}

function checkBrewBudget(potions, panel, balance) {
  const { materials, coins } = balance;
  // When the page does not print the material total the game already greys a batch that cannot be brewed.
  if (materials === null) return;

  let materialsNeeded = 0;
  let coinsNeeded = 0;
  for (const potion of potions) {
    const recipe = brewRow(panel, potion)?.innerText.match(/([\d,]+)\s*(?:pcs?|ชิ้น)\s*\+\s*([\d,]+)\s*(?:Coins?|เหรียญ)/i);
    const perBatchMaterials = readNumber(recipe?.[1]);
    const perBatchCoins = readNumber(recipe?.[2]);
    if (perBatchMaterials === null || perBatchCoins === null) {
      throw new Error(`อ่านสูตร${farmPotions[potion.index]} ${potion.size} ไม่ได้`);
    }
    const batches = potion.quantity / 10 * potion.times;
    materialsNeeded += perBatchMaterials * batches;
    coinsNeeded += perBatchCoins * batches;
  }
  const missingMaterials = Math.max(0, materialsNeeded - materials);
  const missingCoins = coins === null ? 0 : Math.max(0, coinsNeeded - coins);
  if (missingMaterials || missingCoins) {
    const details = [`วัสดุ ${materials}/${materialsNeeded}`];
    if (coins !== null) details.push(`เหรียญ ${coins}/${coinsNeeded}`);
    if (missingMaterials) details.push(`ขาดวัสดุแลกยา ${missingMaterials} ชิ้น`);
    if (missingCoins) details.push(`ขาด ${missingCoins} เหรียญ`);
    throw new Error(`ของไม่พอเติมยา · ${details.join(' · ')} · หยุดที่ค่ายก่อนแลกยา`);
  }
  if (coins === null) throw new Error('อ่านยอดเหรียญสำหรับแลกยาไม่ได้');
}

function brewProgress(potion, before) {
  const stock = potionStock(potion);
  if (stock !== null && stock >= before.stock + potion.quantity) return 'confirmed';
  const { materials, coins } = brewBalance();
  if (stock === before.stock && materials === before.materials && coins === before.coins) return 'unchanged';
  return 'pending';
}

async function waitForBrewResult(signal, potion, before, allowRetry, label) {
  const startedAt = performance.now();
  const retryAt = startedAt + brewRetryAfterMs;
  const deadline = startedAt + brewConfirmTimeoutMs;
  let canRetry = allowRetry;
  let announcedWait = false;
  const potionName = `${farmPotions[potion.index]} ${potion.size}`;
  const message = `เกมยังไม่ยืนยันจำนวนยาที่แลก · ${potionName} ${potion.quantity} ขวด · หยุดที่ค่าย`;
  try {
    for (;;) {
      if (signal.aborted) throw new Error('หยุดแล้ว');
      checkAlive();
      const progress = brewProgress(potion, before);
      if (progress === 'confirmed') return progress;
      // A debit or an unreadable balance means the first exchange may still be settling.
      if (progress !== 'unchanged') canRetry = false;
      const now = performance.now();
      if (now >= deadline) throw new GameWaitTimeout(message);
      if (canRetry && now >= retryAt) return 'retry';
      if (!announcedWait && now - startedAt >= 8000) {
        say(`${label} · รอยืนยัน ${potion.quantity} ขวด`);
        announcedWait = true;
      }
      // Check the latest stock before timing out when a background timer wakes up late.
      await new Promise(resolve => setTimeout(resolve, 250));
    }
  } catch (error) {
    if (autoRestartToggle.checked && error instanceof CharacterDown) throw new Error(message);
    throw error;
  }
}

async function exchangePotion(signal, potion, remaining, readyAt, label) {
  const key = potionShopKey(potion);
  const selector = `[data-brewn="${key}:${potion.quantity / 10}"]`;
  let before;
  for (let attempt = 0; attempt < 2; attempt++) {
    const ready = await waitFor(signal, () => {
      if (before && brewProgress(potion, before) !== 'unchanged') return { settling: true };
      const panel = craftWindow();
      if (!panel) throw new Error('หน้า Crafting ปิดระหว่างเติมยา');
      if (performance.now() < readyAt || /(?:^|\n)\s*(?:Combat|ต่อสู้)\s*·/i.test(panel.innerText)) return null;
      const button = visible(selector, panel);
      // The button's own label is "Brew 50" / "ต้ม 50": the data-brewn recipe hook carries the batch.
      return button && !button.disabled && button.getAttribute('aria-disabled') !== 'true' && { panel, button };
    }, 15000, 'เกมยังไม่เปิดให้แลกยา · ตรวจสถานะ Combat', 200);
    if (ready.settling) {
      await waitForBrewResult(signal, potion, before, false, label);
      return;
    }

    const balance = brewBalance(ready.panel);
    checkBrewBudget(remaining, ready.panel, balance);
    const stock = potionStock(potion);
    if (stock === null) throw new Error('อ่านจำนวนยาในช่องลัดก่อนแลกไม่ได้');
    if (before && (stock !== before.stock || balance.materials !== before.materials || balance.coins !== before.coins)) {
      await waitForBrewResult(signal, potion, before, false, label);
      return;
    }
    if (before == null) before = { ...balance, stock };

    say(attempt ? label + ' · ลองกดอีกครั้ง' : label);
    press(signal, ready.button, 'กด Brew ไม่ได้');
    if (await waitForBrewResult(signal, potion, before, attempt === 0, label) === 'confirmed') return;
  }
}

async function restockAtCamp(signal, request, potionShortage, runStep) {
  const potions = jitteredPotionOrder(request.potions);
  if (autoOn()) {
    startedAuto = true;
    press(signal, hudAuto(), 'หยุด AUTO เพื่อเติมยาไม่ได้');
    await runStep(() => waitFor(signal, () => !autoOn(), 2500, 'เกมยังไม่หยุด AUTO ก่อนเติมยา', 100));
  }

  dismissFarmReport(signal);
  say('กำลังวาร์ปกลับค่ายกลางป่าเพื่อไปจุดคราฟยา');
  await jitterPause(signal, 3000, 8000);
  await warpToForestCamp(signal, { runStep });
  await withBrewWindow(signal, potions[0], async () => {
    let nextBrewAt = performance.now() + brewPauseMs;
    for (const [index, potion] of potions.entries()) {
      for (let round = 0; round < potion.times; round++) {
        const remaining = [{ ...potion, times: potion.times - round }, ...potions.slice(index + 1)];
        const label = `กำลังเติม${farmPotions[potion.index]} ${potion.size} · ครั้งที่ ${round + 1}/${potion.times}`;
        await jitterPause(signal, 600, 1600);
        await exchangePotion(signal, potion, remaining, nextBrewAt, label);
        nextBrewAt = performance.now() + brewPauseMs;
      }
      if ((potionStock(potion) ?? 0) <= potion.threshold) {
        throw new Error(`เติมแล้วแต่${farmPotions[potion.index]} ${potion.size} ยังไม่เกินเกณฑ์ · หยุดที่ค่าย`);
      }
    }
  }, runStep);
  const stillEmpty = potionShortage();
  if (stillEmpty) return stillEmpty + 'ในช่องลัด · หยุดที่ค่าย';
  say('เติมยาแล้ว');
}

function shopPurchaseButton() {
  const shop = shopWindow();
  return (shop && visible('button[data-cgo="1"]', shop)) || null;
}

// เกมเวอร์ชันใหม่วางแถวตะกร้าไว้นอก footer ของปุ่มซื้อ
// จึงต้องค้นทั้งหน้าต่างร้าน ไม่ใช่แค่ parent ของปุ่ม
const shopCart = () => shopWindow();

function openPotionCart(signal, runStep) {
  return runStep(async () => {
    const tab = await waitFor(signal, () => {
      const shop = shopWindow();
      return shop && visible('button[data-tab="buy"]', shop);
    }, 3000, 'ไม่พบแท็บ Buy ของลุงโกโก้', 150);
    if (!tab.classList.contains('on')) press(signal, tab, 'เปิดแท็บ Buy ไม่ได้');
    return waitFor(signal, () => shopCart() && shopPurchaseButton(), 3000,
      'ร้านยังไม่แสดงตะกร้าซื้อยา', 150);
  });
}

function shopCartMatches(order) {
  const cart = shopCart();
  if (!cart) return false;
  const rows = [...cart.querySelectorAll('[data-cid]')];
  return rows.length === order.length && order.every(potion => rows.some(row =>
    row.getAttribute('data-cid') === potion.key &&
    Number(row.querySelector('input')?.value) === potion.quantity &&
    readNumber(row.querySelector('.pr')?.textContent.trim()) === potion.quantity * potion.price));
}

const purchaseRejected = toast => /^Purchase failed\.\s*Please try again[.!]?$/i.test(toast?.textContent.trim() || '') ||
  /ซื้อไม่สำเร็จ/.test(toast?.textContent.trim() || '');

function cartAlreadyPrepared(order) {
  if (shopCartMatches([])) return false;
  if (purchaseRejected(document.querySelector('#toast')) && shopCartMatches(order)) return true;
  throw new Error('ตะกร้าร้านไม่ว่างหรือยังอ่านไม่ได้ · ตรวจตะกร้าก่อนซื้อยา');
}

async function fillPotionCart(signal, order) {
  for (const { key, quantity, price } of order) {
    const shop = shopWindow();
    const add = shop && visible(`button[data-cart="${key}"]`, shop);
    if (!add || add.disabled || add.getAttribute('aria-disabled') === 'true') {
      throw new Error('ร้านยังไม่เปิดให้ใส่ยาในตะกร้า');
    }
    press(signal, add, 'ใส่ยาในตะกร้าไม่ได้');
    const numberField = () => {
      const cart = shopCart();
      return cart && visible(`input[data-inp="cart:${key}"]`, cart);
    };
    const input = await waitFor(signal, numberField, 3000, 'ไม่พบช่องจำนวนยาในตะกร้า', 100);
    if (Number(input.value) !== quantity) {
      input.focus({ preventScroll: true });
      input.value = String(quantity);
      input.dispatchEvent(new Event('input', { bubbles: true }));
      if (input.isConnected) input.dispatchEvent(new Event('change', { bubbles: true }));
      if (input.isConnected) input.blur();
    }
    await waitFor(signal, () => {
      const current = numberField();
      const row = current?.closest(`[data-cid="${key}"]`);
      return Number(current?.value) === quantity &&
        readNumber(row?.querySelector('.pr')?.textContent.trim()) === price * quantity;
    }, 3000, 'จำนวนหรือราคายาในตะกร้าไม่ตรง · ตรวจตะกร้าก่อนซื้อ', 100);
  }
}

// เส้นทาง DOM: เกมอาจอัปเดตเหรียญก่อนหรือยาขึ้นตะกร้าก่อน ตรวจแบบค่อยผ่านเหมือน bridge
// ยังคงต้องเห็นครบทั้งยา เหรียญ และตะกร้าว่าง ก่อนถือว่าเสร็จ — อาการเดียวห้ามจบ
function domBuyProgress({ deliveredTotal, totalQuantity, spent, totalCost, cartEmpty }) {
  const haveDone = Number.isSafeInteger(deliveredTotal) && deliveredTotal >= totalQuantity;
  const coinDone = Number.isSafeInteger(spent) && spent >= totalCost;
  return { haveDone, coinDone, cartEmpty: cartEmpty === true, done: haveDone && coinDone && cartEmpty === true };
}

async function confirmPotionOrder(signal, order, totalCost, runStep) {
  const beforeCoins = shopCoins();
  const beforeStock = order.map(potionStock);
  if (beforeCoins === null || beforeStock.some(stock => stock === null)) {
    throw new Error('อ่านยอดยาและเหรียญก่อนยืนยันซื้อไม่ได้');
  }
  if (beforeCoins < totalCost) throw new Error(`เหรียญไม่พอซื้อยา · มี ${beforeCoins} ต้องใช้ ${totalCost}`);

  const totalQuantity = order.reduce((sum, potion) => sum + potion.quantity, 0);
  const message = 'เกมยังไม่ยืนยันยอดซื้อยา · ตรวจตะกร้าและกระเป๋า';
  const attemptLimit = autoRestartToggle.checked ? farmRetryLimit : 1;
  const toast = document.querySelector('#toast');
  let retryAt = null;
  let sent = 0;
  let received = 0;
  const observer = toast && new MutationObserver(() => {
    if (!purchaseRejected(toast)) {
      if (/(?:^Bought\s|ซื้อแล้ว|ซื้อสำเร็จ)/i.test(toast.textContent.trim())) retryAt = null;
      return;
    }
    retryAt = performance.now() + shopRetryDelayMs;
    say('เกมปฏิเสธการซื้อยา · กำลังตรวจยอดกับตะกร้า');
  });
  observer?.observe(toast, { childList: true, characterData: true, subtree: true });
  const send = pending => {
    const confirm = shopPurchaseButton();
    if (!confirm || confirm.disabled || confirm.getAttribute('aria-disabled') === 'true') {
      throw new Error('ร้านยังไม่ให้ยืนยันซื้อยา · ตรวจกระเป๋าและตะกร้า');
    }
    if (!shopCartMatches(pending)) throw new Error('สินค้าในตะกร้าเปลี่ยน · ตรวจตะกร้าก่อนซื้อยา');
    observer?.takeRecords();
    retryAt = null;
    sent++;
    press(signal, confirm, 'กดยืนยันซื้อยาไม่ได้');
  };

  try {
    say(`กำลังซื้อยา ${totalQuantity} ขวด · ${totalCost} เหรียญ`);
    send(order);
    while (true) {
      const result = await verifyGameAction(signal, runStep, () => {
        const balance = shopCoins();
        const stocks = order.map(potionStock);
        const delivered = stocks.map((stock, index) => stock === null ? null : stock - beforeStock[index]);
        const current = delivered.reduce((sum, value, index) =>
          sum + Math.min(order[index].quantity, Math.max(0, value ?? 0)), 0);
        // เกมอัปเดตยอดยากับเหรียญไม่พร้อมกัน: ใช้ domBuyProgress ตรวจแบบค่อยผ่าน
        // ต้องเห็นครบทั้งยา เหรียญลดครบ และตะกร้าว่าง ก่อนจบ อาการเดียวห้ามจบ
        const spentNow = balance !== null ? beforeCoins - balance : null;
        const progress = domBuyProgress({
          deliveredTotal: current, totalQuantity, spent: spentNow, totalCost,
          cartEmpty: shopCartMatches([]),
        });
        if (progress.done) return 'done';

        // Retry only after a fresh rejection and only for quantities still in the cart.
        if (retryAt !== null && performance.now() >= retryAt &&
            delivered.every((value, index) => value !== null && value >= 0 && value <= order[index].quantity)) {
          const pending = order.map((potion, index) => ({ ...potion, quantity: potion.quantity - delivered[index] }))
            .filter(potion => potion.quantity > 0);
          const spent = delivered.reduce((sum, count, index) => sum + count * order[index].price, 0);
          const confirm = shopPurchaseButton();
          if (balance === beforeCoins - spent && pending.length && shopCartMatches(pending) &&
              confirm && !confirm.disabled && confirm.getAttribute('aria-disabled') !== 'true') {
            return { pending, balance, stocks };
          }
        }
        if (current <= received) return false;
        received = current;
        say(`กำลังรับยา ${received}/${totalQuantity} ขวด`);
        return 'progress';
      }, 8000, message, 150, { protectFromDeath: true });
      if (result === 'done') return;
      if (result === 'progress') continue;
      if (shopCoins() !== result.balance || order.some((potion, index) => potionStock(potion) !== result.stocks[index])) continue;
      if (sent === attemptLimit) throw new Error('เกมปฏิเสธการซื้อยา · รายการที่ยังไม่สำเร็จอยู่ในตะกร้า');
      say(`เกมปฏิเสธรายการก่อนหน้า · ลองซื้อยอดค้าง ${sent + 1}/${attemptLimit}`);
      send(result.pending);
    }
  } catch (error) {
    if (retryAt !== null && error.message.startsWith(message)) {
      throw new Error('เกมปฏิเสธการซื้อยา · ยอดยา เหรียญ หรือตะกร้ายังยืนยันไม่ได้');
    }
    throw error;
  } finally {
    observer?.disconnect();
  }
}

async function ensureCocoForBuy(signal, runStep) {
  let state = campState();
  if (state && state.shop && state.shop.canStock) return true;
  const walked = campBridge({ action: 'walk-shop' });
  if (walked && walked.ok) {
    await runStep(() => waitFor(signal, () => {
      const current = campState();
      return current && current.shop && current.shop.canStock;
    }, 60000, 'ยังเดินไปถึงร้านลุงโกโก้ไม่ได้', 300));
    return true;
  }
  // ไม่มี Travel ในเวอร์ชันเกม: ใช้ปุ่มเดินไปหาลุงโกโก้เดิม
  await runStep(() => openUncleCocoShop(signal));
  state = campState();
  return !!(state && state.shop && state.shop.canStock);
}

// ยืนยันการซื้อผ่าน bridge: เกมอัปเดตยอดยากับยอดเหรียญไม่พร้อมกันเสมอ
// บางรอบเห็นเหรียญลดก่อนยาขึ้น บางรอบยาขึ้นก่อนเหรียญลด
// จึงถือว่าผ่านเมื่อเห็นอาการใดอาการหนึ่งชัด แล้วรอยืนยันอีกอาการต่อ
// อาการชัดของยา: ยาเพิ่มครบจำนวนที่ซื้อ — เหรียญแค่น้อยลงเฉย ๆ ไม่พอถือว่าซื้อสำเร็จ
// อาการชัดของเหรียญ: เหรียญลดครบราคาที่ซื้อ — ยาเพิ่มแค่นิดเดียวไม่พอ
// เงื่อนไขสุดท้ายที่เก็บไว้: ต้องเห็นอีกอาการครบภายในเวลารอ ไม่ซื้อซ้ำถ้ายังไม่แน่ใจ
const BUY_CONFIRM_WAIT_MS = 30000;
const BUY_CONFIRM_POLL_MS = 250;
function buyDelivered(have, beforeHave) {
  return Number.isSafeInteger(have) && Number.isSafeInteger(beforeHave) ? have - beforeHave : null;
}
function buyCoinSpent(coins, beforeCoins) {
  return Number.isSafeInteger(coins) && Number.isSafeInteger(beforeCoins) ? beforeCoins - coins : null;
}
function buyConfirmState({ have, beforeHave, chunk, coins, beforeCoins, cost }) {
  const delivered = buyDelivered(have, beforeHave);
  const spent = buyCoinSpent(coins, beforeCoins);
  const haveDone = delivered !== null && delivered >= chunk;
  const coinDone = spent !== null && spent >= cost;
  return { delivered, spent, haveDone, coinDone, done: haveDone && coinDone };
}

async function buyPotionsViaCampBridge(signal, order, runStep) {
  const state = campState();
  if (!state || !state.shop || !state.shop.api) return false;
  const totalCost = order.reduce((sum, potion) => {
    const item = state.shop.potions.find(q => q.id === potion.key);
    const room = Math.max(0, 9999 - (item ? item.have : 0));
    return sum + potion.price * Math.min(potion.quantity, room);
  }, 0);
  if (!Number.isSafeInteger(totalCost) || totalCost > state.coins) {
    throw new Error(`เหรียญไม่พอซื้อยา · มี ${state.coins} ต้องใช้ ${totalCost}`);
  }
  let current = state;
  for (const potion of order) {
    let remaining = potion.quantity;
    await jitterPause(signal, 800, 2000);
    while (remaining > 0) {
      const before = current.shop.potions.find(q => q.id === potion.key);
      const beforeHave = before ? before.have : 0;
      // เกมเก็บยาสูงสุด 9999 ขวดต่อชนิด · ไม่ซื้อเกินช่องเก็บจนเหรียญหาย
      const room = Math.max(0, 9999 - beforeHave);
      if (room === 0) break;
      const chunk = Math.min(remaining, current.shop.buyMax || 100, room);
      const beforeCoins = current.coins;
      let answer = null;
      for (let attempt = 0; attempt < 60; attempt++) {
        answer = campBridge({ action: 'buy', id: potion.key, n: chunk });
        if (answer && answer.ok) break;
        if (!answer || !answer.busy) break;
        await new Promise(resolve => setTimeout(resolve, 250));
        current = campState() || current;
      }
      if (!answer || !answer.ok) {
        throw new Error(answer && answer.message ? answer.message : 'เกมไม่รับคำสั่งซื้อยา');
      }
      // รอแบบค่อยผ่าน: เห็นอาการใดอาการหนึ่งชัดก่อนให้รออีกอาการต่อ ห้ามซื้อซ้ำระหว่างรอ
      // ถ้าเห็นอาการหนึ่งแล้วอีกอาการไม่ครบในเวลารอ ให้หยุดด้วยข้อความเดิม ไม่กดซื้อซ้ำ
      const cost = potion.price * chunk;
      let sawHave = false;
      let sawCoins = false;
      const confirmed = await waitFor(signal, () => {
        const now = campState();
        if (!now || !now.shop) return false;
        const q = now.shop.potions.find(x => x.id === potion.key);
        if (!q) return false;
        const s = buyConfirmState({
          have: q.have, beforeHave, chunk, coins: now.coins, beforeCoins, cost,
        });
        if (s.haveDone) sawHave = true;
        if (s.coinDone) sawCoins = true;
        if (!sawHave && !sawCoins) return false;
        if (s.done) return true;
        say('เกมยืนยันบางส่วน · ยา +' + (s.delivered ?? '?') + '/' + chunk +
          ' · เหรียญลด ' + (s.spent ?? '?') + '/' + cost + ' · กำลังรอให้ครบ');
        return false;
      }, BUY_CONFIRM_WAIT_MS, 'เกมยังไม่ยืนยันยอดซื้อยา · ตรวจตะกร้าและกระเป๋า', BUY_CONFIRM_POLL_MS);
      if (!confirmed) throw new Error('เกมยังไม่ยืนยันยอดซื้อยา · ตรวจตะกร้าและกระเป๋า');
      current = campState() || current;
      remaining -= chunk;
      if (remaining > 0) await jitterPause(signal, 800, 2000);
    }
  }
  const low = order.find(potion => {
    const q = current.shop.potions.find(x => x.id === potion.key);
    return !q || q.have <= potion.threshold;
  });
  if (low) return `ซื้อแล้วแต่${farmPotions[low.index]} ${low.size} ยังไม่เกินเกณฑ์ · หยุดที่ค่าย`;
  if ((weight() ?? 0) >= activeSellAt()) return `ซื้อยาแล้ว · กระเป๋าถึง ${Math.round(activeSellAt() * 100)}% กรุณาจัดการของ`;
  say('ซื้อยาแล้ว');
  return undefined;
}

async function buyPotionsAtCamp(signal, { potions }, shouldSell, runStep) {
  checkAlive();
  if (potions.some(potion => potion.quantity > shopQuantityLimit)) {
    throw new Error('ร้านรับจำนวนซื้อได้ไม่เกิน ' + shopQuantityLimit + ' ขวดต่อชนิด · ตรวจการตั้งค่าเติมยา');
  }
  potions = jitteredPotionOrder(potions);
  dismissFarmReport(signal);
  say('กำลังวาร์ปกลับค่าย 20 เหรียญเพื่อซื้อยา');
  await jitterPause(signal, 3000, 8000);
  // หยุด AUTO ก่อนเปิดแผนที่วาร์ป · เดิมวาร์ปก่อนแล้วหยุด AUTO
  // ระหว่างวาร์ป AUTO ยังเดินต่อและอาจกดปุ่มผิดจังหวะ (log 22:31)
  await stopAutoBefore(signal, runStep, 'เกมยังไม่หยุด AUTO ก่อนซื้อยา');
  await warpToForestCamp(signal, { runStep });
  await stopAutoBefore(signal, runStep, 'เกมยังไม่หยุด AUTO ก่อนซื้อยา');
  // หน้าขายอุปกรณ์ค้างอยู่จะบังหน้าร้าน/ตะกร้า จนยืนยันยอดซื้อไม่ได้ (log 20:32)
  if (equipSaleWindowKeys.some(gameWindow)) await dismissEquipSaleWindows(signal);
  const bridgeReady = campState();
  if (bridgeReady && bridgeReady.shop && bridgeReady.shop.api) {
    let clearHeavyBag = null;
    // ติ๊กขายอุปกรณ์/ฝากอุปกรณ์ไว้: ทุกทริปซื้อยาต้องขายของที่ร้านก่อน
    // ต่อให้ไม่ได้ติ๊กขายวัสดุไว้ ก็ต้องแวะร้านเพื่อให้ขาย/ฝากอุปกรณ์ได้ทุกครั้ง
    const shopTrip = sellToggle.checked || sellEquipToggle.checked || depositEquipToggle.checked || depositMaterialsToggle.checked;
    if (shopTrip) {
      say('กำลังเดินไปร้านลุงโกโก้เพื่อขายของก่อนซื้อยา');
      await runStep(() => openUncleCocoShop(signal));
      // ติ๊กแค่อุปกรณ์ (ไม่ติ๊กขายวัสดุ): เข้าร้านแล้วห้ามขายวัสดุและห้ามฝากวัสดุ
      clearHeavyBag = await sellMaterials(signal, runStep, { forPurchase: true, sellMaterialsToo: sellToggle.checked });
    } else {
      await ensureCocoForBuy(signal, runStep);
    }
    if (shopTrip && !(campState()?.shop?.canStock)) await ensureCocoForBuy(signal, runStep);
    const current = campState();
    if (!current || !current.shop || !current.shop.canStock) {
      throw new Error('ยังอยู่ไกลร้านลุงโกโก้ · ตรวจว่าตัวละครเดินถึงร้านแล้ว');
    }
    const order = potions.map(potion => {
      const key = potionShopKey(potion);
      const item = current.shop.potions.find(q => q.id === key);
      if (!item || !(item.price > 0)) {
        throw new Error(`อ่านราคาซื้อ${farmPotions[potion.index]} ${potion.size} จากเกมไม่ได้`);
      }
      return { ...potion, key, price: item.price };
    });
    let result = await buyPotionsViaCampBridge(signal, order, runStep);
    // ซื้อเพิ่มแล้วยังหนักเกินและติ๊กขาย/ฝากไว้: ล้างซ้ำก่อนยอมหยุด (bridge คืนข้อความหยุดเองเมื่อหนักเกิน)
    const heavyAfterBuy = (weight() ?? 0) >= activeSellAt();
    const stoppedHeavy = typeof result === 'string' && /กระเป๋าถึง/.test(result);
    if (clearHeavyBag && heavyAfterBuy && (stoppedHeavy || !result) &&
        (sellEquipToggle.checked || depositEquipToggle.checked)) {
      say('ซื้อยาแล้วยังหนักเกิน · กำลังลองล้างกระเป๋าอีกครั้ง');
      await clearHeavyBag().catch(() => {});
      if (stoppedHeavy && (weight() ?? 0) < activeSellAt()) result = undefined;
    }
    await dismissSaleWindows(signal);
    if (stoppedHeavy && (weight() ?? 0) >= activeSellAt()) return result;
    if (!result && (weight() ?? 0) >= activeSellAt()) {
      return `ซื้อยาแล้ว · กระเป๋าถึง ${Math.round(activeSellAt() * 100)}% กรุณาจัดการของ`;
    }
    return result;
  }
  say('กำลังเดินไปร้านลุงโกโก้เพื่อซื้อยา');
  await runStep(() => openUncleCocoShop(signal));
  await openPotionCart(signal, runStep);
  const shop = shopWindow();
  const order = potions.map(potion => {
    const key = potionShopKey(potion);
    const price = readNumber(shop?.querySelector(`[data-row="${key}"] .pr`)?.textContent.trim());
    if (!price) throw new Error(`อ่านราคาซื้อ${farmPotions[potion.index]} ${potion.size} ไม่ได้`);
    return { ...potion, key, price };
  });
  let clearHeavyBag = null;
  const shopTrip = sellToggle.checked || sellEquipToggle.checked || depositEquipToggle.checked || depositMaterialsToggle.checked;
  if (shopTrip) {
    cartAlreadyPrepared(order);
    clearHeavyBag = await sellMaterials(signal, runStep, { forPurchase: true, sellMaterialsToo: sellToggle.checked });
    await openPotionCart(signal, runStep);
  }
  const prepared = cartAlreadyPrepared(order);
  const totalCost = order.reduce((sum, potion) => sum + potion.price * potion.quantity, 0);
  const coins = shopCoins();
  if (coins === null) throw new Error('อ่านยอดเหรียญหลังเข้าร้านไม่ได้');
  if (!Number.isSafeInteger(totalCost) || totalCost > coins) {
    throw new Error(`เหรียญไม่พอซื้อยา · มี ${coins} ต้องใช้ ${totalCost}`);
  }

  if (!prepared) {
    await jitterPause(signal, 800, 2000);
    await fillPotionCart(signal, order);
  }
  await jitterPause(signal, 800, 2000);
  await confirmPotionOrder(signal, order, totalCost, runStep);

  await dismissSaleWindows(signal);
  // ซื้อเพิ่มแล้วยังหนักเกินและติ๊กขาย/ฝากไว้: ล้างซ้ำก่อนยอมหยุด (เส้นทาง DOM)
  if (clearHeavyBag && (weight() ?? 0) >= activeSellAt() &&
      (sellEquipToggle.checked || depositEquipToggle.checked)) {
    say('ซื้อยาแล้วยังหนักเกิน · กำลังลองล้างกระเป๋าอีกครั้ง');
    await clearHeavyBag().catch(() => {});
  }
  if ((weight() ?? 0) >= activeSellAt()) return `ซื้อยาแล้ว · กระเป๋าถึง ${Math.round(activeSellAt() * 100)}% กรุณาจัดการของ`;
  const low = potions.find(potion => (potionStock(potion) ?? -1) <= potion.threshold);
  if (low) return `ซื้อแล้วแต่${farmPotions[low.index]} ${low.size} ยังไม่เกินเกณฑ์ · หยุดที่ค่าย`;
  say('ซื้อยาแล้ว');
}
