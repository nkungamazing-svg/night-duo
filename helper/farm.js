/* Copyright (c) 2026 Androidmodthai. All rights reserved. */
/* SPDX-License-Identifier: LicenseRef-Androidmodthai-Proprietary */
/* Written authorization from the rights holder is required to modify, bypass licensing, or redistribute this software. See LICENSE.txt. */

  const learnedFarmAreas = readFarmAreas();
  // สุ่ม ±5 ให้จังหวะและเกณฑ์ไม่ซ้ำเป๊ะทุกครั้ง (หน้าตั้งค่ายังโชว์ค่าที่ผู้ใช้ตั้งเสมอ)
  // shift(value, amount, min, max) = value + จำนวนเต็มสุ่มใน -amount..+amount แล้วจำกัดใน [min, max]
  // หน่วยตามค่าที่ตั้ง: เกณฑ์ % ใช้ 0.05, คะแนนซ่อมและจำนวนขวดใช้ 5
  function shift(value, amount, min, max) {
    return Math.min(max, Math.max(min, value + Math.round((Math.random() * 2 - 1) * amount)));
  }
  // จำนวนซื้อ/ต้มต่อชนิด: สุ่ม ±5 ขวด ไม่ต่ำกว่า 1 (ต้นฉบับตรวจเพดานร้านมาแล้วที่จุดซื้อ)
  const jitteredPotionOrder = potions =>
    potions.map(potion => ({ ...potion, quantity: shift(potion.quantity, 5, 1, potion.quantity + 5) }));
  // รอสุ่มหน่วงในช่วง [minMs, maxMs] เช็กหยุด/ตายทุก 250 ms เหมือน waitFor
  async function jitterPause(signal, minMs, maxMs) {
    const until = performance.now() + minMs + Math.random() * (maxMs - minMs);
    while (performance.now() < until) {
      checkRunning(signal);
      checkAlive();
      await new Promise(resolve => setTimeout(resolve, Math.min(250, until - performance.now())));
    }
  }
  // เกณฑ์ % สุ่มครั้งเดียวตอนเริ่มรอบ แล้วใช้ค่าคงที่ตลอดรอบ (สุ่มตอนตรวจซ้ำจะกระโดดจนทริกผิดจังหวะ)
  // ถ้ายังไม่มีรอบทำงาน (กดทดสอบตรง) ให้ใช้ค่าที่ตั้งไว้ตรง ๆ
  let runThresholds = null;
  function rollRunThresholds() {
    runThresholds = {
      sellAt: shift(sellAt, 0.05, 0.4, 0.9),
      repairAt: shift(repairAt, 5, 10, 100),
      travelHealAt: shift(travelHealAt, 0.05, 0.3, 0.7),
      lowWarpAt: shift(lowWarpAt, 0.05, 0.1, 0.4),
      hpPotion: shift(hpPotion, 0.05, 0, 1),
      spPotion: shift(spPotion, 0.05, 0, 1),
    };
  }
  const activeSellAt = () => runThresholds ? runThresholds.sellAt : sellAt;
  const activeRepairAt = () => runThresholds ? runThresholds.repairAt : repairAt;
  const activeTravelHealAt = () => runThresholds ? runThresholds.travelHealAt : travelHealAt;
  const activeLowWarpAt = () => runThresholds ? runThresholds.lowWarpAt : lowWarpAt;
  const runOnce = action => action();
  let run;
  let runDone;
  let licenseStop;
  let autoHandoff;
  let restartTimer = null;
  let restartCountdown = null; // setInterval นับถอยหลังก่อนเริ่มใหม่
  let restartAt = 0; // เวลาที่จะเริ่มใหม่ (ms)
  let restartCount = 0;
  let lastRestartReason = ''; // ข้อความสาเหตุของรอบที่ล้มล่าสุด ใช้แสดงในแถบเตือนเริ่มใหม่
  let lastRestartReasonCount = 0; // สาเหตุเดิมซ้ำติดกันกี่ครั้ง
  let runStartedAt = 0;
  let farmRun = null; // รอบฟาร์มล่าสุด { action, destination } ไว้เริ่มใหม่เมื่อบอทหยุดเอง
  let shopTripPending = false;
  let scanning = false;
  let catalogScan;
  let startedAuto = false;
  let recording;
  let walkingToDestination = false;
  let lastHelperWarpAt = -Infinity;
  let nextReportCloseAt = 0;
  let tryReportCross = false;
  let trackingFarm = false;
  let farmSayCount = 0; // นับข้อความ say() ไว้ให้ watchdog ฝั่งขั้นงานรู้ว่ามีคืบหน้า
  let farmHistory = [];
  let farmLoot = [];
  let farmDaily = [];
  let stopVoice;
  let preferences = {};
  try {
    preferences = JSON.parse(localStorage.getItem(preferencesKey)) || {};
  } catch {
    // The helper still works when browser storage is unavailable.
  }
  try {
    const history = JSON.parse(localStorage.getItem(farmHistoryKey));
    if (Array.isArray(history)) {
      farmHistory = history.filter(entry => Number.isSafeInteger(entry?.at) &&
        entry.at >= 0 && entry.at <= 8640000000000000 && typeof entry.message === 'string')
        .slice(0, farmHistoryLimit);
    }
  } catch {
    // Keep an in-memory history if storage is unavailable.
  }
  try {
    const saved = JSON.parse(localStorage.getItem(farmLootKey));
    if (Array.isArray(saved)) farmLoot = saved.slice(0, farmLootLimit).map(normalizeFarmLoot).filter(Boolean);
  } catch {
    // Loot history is still available in the current tab.
  }
  try {
    const savedDaily = JSON.parse(localStorage.getItem(farmDailyKey));
    if (Array.isArray(savedDaily)) {
      farmDaily = savedDaily.filter(entry => typeof entry?.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(entry.day))
        .map(entry => ({
          day: entry.day,
          minutes: Number.isFinite(entry.minutes) ? Math.max(0, entry.minutes) : 0,
          expPercent: Number.isFinite(entry.expPercent) ? Math.max(0, entry.expPercent) : 0,
          netCoins: Number.isFinite(entry.netCoins) ? entry.netCoins : 0,
          kills: Number.isFinite(entry.kills) ? Math.max(0, entry.kills) : 0,
          deaths: Number.isFinite(entry.deaths) ? Math.max(0, entry.deaths) : 0,
          rare: Number.isFinite(entry.rare) ? Math.max(0, entry.rare) : 0
        })).slice(0, farmDailyLimit);
    }
  } catch {
    // Daily summary remains in memory for this tab.
  }
  let panelSide = preferences.panelSide === 'right' ? 'right' : 'left';
  let restockEnabled = preferences.restockEnabled === true;
  let restockMethod = preferences.restockMethod === 'buy' ? 'buy' : 'brew';
  let noDiscordNotify = preferences.noDiscordNotify === true;
  const savedMinimumPotionsBeforeSale = preferences.minimumPotionsBeforeSale;
  let minimumPotionsBeforeSale = Number.isSafeInteger(savedMinimumPotionsBeforeSale) &&
    savedMinimumPotionsBeforeSale >= 0 ? savedMinimumPotionsBeforeSale : 300;
  let restockSettings = potionColors.map((_, index) => {
    const saved = preferences.restockSettings?.[index];
    return {
      size: ['off', 'S', 'M', 'L'].includes(saved?.size) ? saved.size : 'S',
      threshold: Number.isSafeInteger(saved?.threshold) && saved.threshold >= 0 ? saved.threshold : 10,
      quantity: brewAmounts.includes(saved?.quantity) ? saved.quantity : 50,
      times: Number.isSafeInteger(saved?.times) && saved.times > 0 ? saved.times : 1
    };
  });
  let purchaseSettings = potionColors.map((_, index) => {
    const saved = preferences.purchaseSettings?.[index];
    return {
      size: ['off', 'S', 'M', 'L'].includes(saved?.size) ? saved.size : restockSettings[index].size,
      threshold: Number.isSafeInteger(saved?.threshold) && saved.threshold >= 0 ? saved.threshold : restockSettings[index].threshold,
      quantity: Number.isSafeInteger(saved?.quantity) && saved.quantity > 0 ? saved.quantity : 100
    };
  });
  let sellAt = ratioPref(preferences.sellAt, 0.85, 0.4, 0.85);
  // เกณฑ์เงินสด: ถึงเกณฑ์นี้แล้วฝากวัสดุแทนขาย กันตายเสียเงินสด 1% ของเงินทั้งหมด
  // 0 = ปิด (ขายตามเดิมทุกครั้ง) · อ่านผิด/อ่านไม่ได้ = ขายตามเดิม ไม่เดา
  let sellCoinLimit = coinPref(preferences.sellCoinLimit);
  let campOrder = campStepOrder(preferences.campOrder);
  let repairAt = [10, 20, 30, 50].includes(Number(preferences.repairAt)) ? Number(preferences.repairAt) : 20;
  let travelHealAt = ratioPref(preferences.travelHealAt, 0.5, 0.3, 0.7);
  let lowWarpEnabled = preferences.lowWarp === true;
  let lowWarpAt = ratioPref(preferences.lowWarpAt, 0.2, 0.1, 0.4);
  let hpPotion = ratioPref(preferences.hpPotion, 0.5, 0, 1);
  let spPotion = ratioPref(preferences.spPotion, 0.2, 0, 1);
  let autoRest = preferences.autoRest === true;
  // โหมดสกิลล็อกไว้ชั่วคราว: เปิดใช้ไม่ได้จนกว่าจะปลดล็อก · ค่าเดิมยังบันทึกไว้ ไม่แตะเกม
  // ปลดล็อกในอนาคต: เปลี่ยนตัวนี้ตัวเดียวกลับ false (หรืออ่าน prefs) ให้ค่าที่บันทึกไว้กลับมาทำงานทันที
  const skillModeLocked = true;
  let skillModeEnabled = false;
  let skillPressOrder = skillModeOrder(preferences.skillPressOrder);
  let skillEnabled = skillEnabledSet(preferences.skillEnabled);
  let skillSeconds = skillSecondsMap(preferences.skillSeconds);
  let buff9Enabled = preferences.buff9Enabled === true;
  let buff9Minutes = clampedIntPref(preferences.buff9Minutes, 30, 1, 240);
  let buff9Kind = timedSlotKindPref(preferences.buff9Kind, 'exp');
  let buff0Enabled = preferences.buff0Enabled === true;
  let buff0Minutes = clampedIntPref(preferences.buff0Minutes, 30, 1, 240);
  let buff0Kind = timedSlotKindPref(preferences.buff0Kind, 'job');
  // เวลากดปุ่ม 9/0 ครั้งล่าสุดของรอบนี้ (-Infinity = ยังไม่เคยกดในรอบนี้ ให้กดครั้งแรกทันทีเมื่อติ๊ก) · เก็บในความจำเท่านั้น ไม่บันทึก
  let buff9LastPressedAt = -Infinity;
  let buff0LastPressedAt = -Infinity;

  const panel = document.createElement('aside');
  panel.dataset.nightcampHelper = '';

  const helperToggleStyle = document.createElement('style');
  helperToggleStyle.textContent = 'html.nightcamp-helper-off [data-nightcamp-helper]{display:none!important}';
  document.head.append(helperToggleStyle);
  panel.style.cssText = 'position:fixed;top:166px;left:12px;z-index:2147483647;max-width:calc(100vw - 12px)';
  const helperPhrases = ['ยินดีรับใช้', 'วันนี้อากาศดี', 'พร้อมลุย', 'ลุยเลย!', 'ขอให้โชคดี', 'พักบ้างนะ', 'ฟาร์มสนุกดี', 'ตั้งใจทำงาน', 'คืนนี้สดใส', 'ระวังมอนนะ'];
  const pickHelperPhrase = () => helperPhrases[Math.floor(Math.random() * helperPhrases.length)];
  const logo = (typeof chrome !== 'undefined' && chrome.runtime && typeof chrome.runtime.getURL === 'function')
    ? chrome.runtime.getURL('nightcamp-logo.png')
    : 'nightcamp-logo.png';
  const testIconUrl = name => (typeof chrome !== 'undefined' && chrome.runtime && typeof chrome.runtime.getURL === 'function')
    ? chrome.runtime.getURL(name) : name;
  const root = panel.attachShadow({ mode: 'open' });
  root.innerHTML = `
    <style>
      :host { font: 13.5px/1.45 'Segoe UI', system-ui, sans-serif; color: #e8edf5; pointer-events: auto }
      details { width: fit-content; max-width: calc(100vw - 12px) }
      :host(.dock-right) details { display: flex; flex-direction: column; align-items: flex-end; }
      summary { display: block; box-sizing: border-box; width: 54px; height: 54px; padding: 0;
        overflow: hidden; border: 1px solid #3d4f6f; border-radius: 14px; background: linear-gradient(135deg, #1a2332, #0f1724);
        box-shadow: 0 4px 12px #0008, 0 0 0 1px rgba(255,215,0,0.06);
        cursor: grab; touch-action: none; user-select: none; transition: box-shadow .2s ease, transform .15s ease; }
      summary:hover { box-shadow: 0 6px 16px rgba(0,0,0,0.4), 0 0 0 1px rgba(255,215,0,0.12), 0 0 12px rgba(255,215,0,0.15); transform: translateY(-1px); }
      summary::-webkit-details-marker { display: none }
      summary:active { cursor: grabbing }
      summary img { display: block; width: 100%; height: 100%; object-fit: cover; pointer-events: none }
      .settings { width: 420px; max-width: calc(100vw - 34px); max-height: min(520px, calc(100vh - 100px));
        overflow-y: auto; margin-top: 5px; border: 1px solid #61749a; border-radius: 9px;
        padding: 7px 9px; background: #172841; box-shadow: 0 5px 16px #0007; font-size: 12.5px; box-sizing: border-box; }
      .settings [hidden], dialog [hidden] { display: none }
      header { color: #ffda82; font-weight: 700 }
      small { color: #bed0e8; font-weight: 400 }
      select, button, input[type="search"], dialog input[type="number"] { box-sizing: border-box; width: 100%; margin: 6px 0;
        padding: 6px 8px; border-radius: 5px; font: inherit }
      button { background: #ffcc55; color: #14233a; border: 0; font-weight: 700; cursor: pointer }
      button[data-record] { background: #253d5b; color: #f4f6fc }
      .settings select, .settings button, .settings input[type="search"] { margin: 3px 0; padding: 4px 6px }
      .utility-row { display: flex; gap: 5px; justify-content: flex-end; margin-top: 3px }
      .utility-row button, button[data-load-maps] { width: auto; font-size: 11.5px;
        background: #283f60; color: #f4f6fc }
      button[data-load-maps].first-load { background: #ff9f43; color: #14233a }
       .farm-spot-actions { justify-content: flex-start; flex-wrap: wrap; }
      button[data-go-shop]:disabled { opacity: .55; cursor: default }
      button[data-map-picker]::after { content: '▾'; flex: none }
      button[data-map-picker][aria-expanded="true"]::after { content: '▴' }
      .map-picker-menu { padding: 4px; border: 1px solid #2d3f5a; border-radius: 8px; background: #0a1420; }
      input[type="search"] { background: #f4f6fc; color: #14233a; border: 1px solid #8799b3 }
      .map-results { max-height: 112px; overflow-y: auto;
        border-radius: 6px; padding: 2px; background: #0a1420; border: 1px solid #2d3f5a; }
      .map-results button { display: flex; flex-wrap: wrap; align-items: baseline; gap: 1px 6px;
        margin: 0; text-align: left; background: transparent;
        color: #f4f6fc; font-weight: 500; overflow-wrap: anywhere }
      .map-results button:hover, .map-results button:focus-visible { background: #365173 }
      .map-result-meta { color: #b9cee9; font-size: 10px; font-weight: 400; white-space: nowrap }
      .map-results button[data-map-fit="fit"] { color: #a5e6b6 }
      .map-results button[data-map-fit="hard"] { color: #ffb0b0 }
      .map-results button[data-map-fit="easy"] { color: #aebbcf }
      .map-result-fit { font-size: 10px; font-weight: 400 }
      .map-picker-exp { flex: none; font-size: 10px; font-weight: 700; color: #14233a; background: #ffd166; border-radius: 99px; padding: 1px 6px; white-space: nowrap }
      .map-picker-fit { flex: none; font-size: 10px; font-weight: 700; white-space: nowrap }
      .map-picker-fit.fit { color: #a5e6b6 } .map-picker-fit.hard { color: #ffb0b0 } .map-picker-fit.easy { color: #ffe08a }
      .map-results small { display: block; padding: 4px 6px }
      .map-picker-actions { display: flex; gap: 5px; align-items: center; flex-wrap: wrap }
      .map-picker-actions button { flex: none; white-space: nowrap; }
      label { display: block; margin-top: 6px }
      p { margin: 6px 0 0; overflow-wrap: anywhere }
      .ore-info { display: grid; grid-template-columns: 24px 1fr; align-items: center;
        gap: 7px; margin: 6px 0 8px; color: #bed0e8; font-size: 12px }
      .ore-icon { width: 24px; height: 24px; background-repeat: no-repeat }
      .ore-info a { color: #ffda82 }
      .restock-toggle { display: flex; align-items: start; gap: 5px }

      dialog { box-sizing: border-box; width: 460px; max-width: calc(100vw - 24px); max-height: calc(100dvh - 28px);
        overflow: auto;
        background: #10141c; color: #e9edf7; border: 1px solid #1f2637; border-radius: 12px; padding: 16px;
        box-shadow: 0 12px 36px rgba(0,0,0,0.4), 0 0 0 1px rgba(255,215,0,0.04); }
      dialog::backdrop { background: #070e19a8 }
      dialog h2 { color: #ffd184; margin: 0 0 12px; font-size: 17px; font-weight: 700; letter-spacing: 0.2px; }
      dialog fieldset { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 10px;
        border: 1px solid #2a3a4f; border-radius: 6px; margin: 0 0 10px; padding: 5px 10px }
      dialog legend { color: #ffd184; padding: 0 5px }
      dialog input[type="number"], dialog select { border: 1px solid #3a4e6f;
        background: #0e1a2b; color: #eaf1ff; }
      dialog select option { background: #132136; color: #eaf1ff; }
      dialog input[type="checkbox"] { accent-color: #f0a13a; width: 17px; height: 17px; }
      .restock-actions { display: flex; gap: 8px; position: sticky; bottom: -16px; z-index: 1;
        margin: 10px -16px -16px; padding: 10px 16px 16px; background: #10141c; border-top: 1px solid #1f2637; }
      .restock-actions button { min-height: 34px; border-radius: 9px; background: #141926;
        border: 1px solid #1f2637; color: #e9edf7; font-size: 13px; font-weight: 600; }
      .restock-actions button:hover { background: #1b2230; border-color: #2f3a4e; }
      .restock-actions button[type="submit"] { background: #ffd184; border-color: #ffd184; color: #1a1206; font-weight: 700; }
      .restock-actions button[type="submit"]:hover { background: #ffdfa0; border-color: #ffdfa0; }
      .farm-history { list-style: none; margin: 8px 0; padding: 0 }
      .farm-summary-table { width: 100%; border-collapse: collapse; font-size: 11.5px; margin: 6px 0 }
      .farm-summary-table th, .farm-summary-table td { padding: 4px 6px; border-bottom: 1px solid #2d3f5a; text-align: right; white-space: nowrap }
      .farm-summary-table th:first-child, .farm-summary-table td:first-child { text-align: left }
      .farm-history li { padding: 6px 4px; border-bottom: 1px solid #2d3f5a; overflow-wrap: anywhere; transition: background .12s ease; }
      .farm-history li:hover { background: #1a2840; }
      .farm-history time { display: block; color: #bed0e8; font-size: 11px }
      .farm-loot li { display: grid; grid-template-columns: 30px minmax(0, 1fr); align-items: center; gap: 8px }
      .farm-loot img { width: 30px; height: 30px; object-fit: contain }
      /* --- UI system unified (ทุกหน้า) --- */
      .settings { --muted:#a9c6e5; --faint:#93a6c2; }
      .settings :is(p, small, label, .tab-hint) { color:var(--muted); }
      .settings details, .settings section { margin:0; }
      .settings .tab-panel { min-width:0; }
      .settings .cb-grid { display:grid; grid-template-columns:1fr 1fr; gap:6px; margin:4px 0; }
      .settings .cb-grid > .cb-row { margin-top:0; min-width:0; }
      .settings .cb-row span, .settings .cb-row { overflow-wrap:anywhere; }
      .farm-summary-table { table-layout:fixed; }
      .farm-summary-table th, .farm-summary-table td { overflow:hidden; text-overflow:ellipsis; }
      /* Photos in Downloads/หน้าจอ: dialog 460px squeezed 7 columns; headers clipped.
         Give summary dialog more width, explicit column widths, and allow header wrap. */
      .farm-summary-table th:nth-child(1), .farm-summary-table td:nth-child(1) { width: 21%; }
      .farm-summary-table th:nth-child(2), .farm-summary-table td:nth-child(2) { width: 11%; }
      .farm-summary-table th:nth-child(3), .farm-summary-table td:nth-child(3) { width: 12%; }
      .farm-summary-table th:nth-child(4), .farm-summary-table td:nth-child(4) { width: 20%; }
      .farm-summary-table th:nth-child(5), .farm-summary-table td:nth-child(5) { width: 11%; }
      .farm-summary-table th:nth-child(6), .farm-summary-table td:nth-child(6) { width: 11%; }
      .farm-summary-table th:nth-child(7), .farm-summary-table td:nth-child(7) { width: 14%; }
      .farm-summary-table thead th { white-space: normal; overflow-wrap: anywhere; line-height: 1.25; }
      .farm-summary-table tr.no td { color: #7e92b0; }
      .farm-summary-table tr.no td:nth-child(2) { text-align: left; }
      /* Long checkbox labels with a trailing % select: keep select on first line, label wraps. */
      .settings .cb-row > select { flex:none; margin-left:auto; min-width:58px; width:58px; }
      .settings .cb-grid .cb-row { align-items: flex-start; }
      /* Settings rows with a trailing select: label wraps, select stays on the first line. */
      .settings .cb-row.cb-with-select { flex-wrap: nowrap; align-items: center; }
      .settings .cb-row.cb-with-select > span { min-width: 0; overflow-wrap: anywhere; }
      .settings .cb-filler { color: var(--faint); font-size: 11px; border: 0; background: transparent; padding: 3px 5px; display: flex; align-items: center; }
      .settings .cb-long-deposit { flex-wrap: wrap; }
      .settings .cb-long-deposit > span { min-width: 0; }
      /* --- compact dark layout + tabs --- */
      .settings { width: 420px; max-width: calc(100vw - 30px);
        overscroll-behavior: contain; scroll-padding-top: 46px; box-sizing: border-box; }
      .settings label { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 6px;
        margin-top: 6px; font-size: 12.5px; line-height: 1.4; color: #d6e3f5; }
      .settings label > select, .settings label > input { margin-top: 3px; }
      .settings select { min-height: 32px; }
      .settings select, .settings input[type="search"], .settings input[type="number"] {
        background: #0e1a2b; color: #eaf1ff; border: 1px solid #3a4e6f; }
      .settings select option { background: #132136; color: #eaf1ff; }
      .settings button { min-height: 36px; padding: 7px 9px; border: 1px solid #2d3f5a;
        background: #1e2d44; color: #eaf1ff; font-size: 12.5px; font-weight: 600;
        border-radius: 8px; touch-action: manipulation; user-select: none;
        transition: background .12s ease, border-color .12s ease, transform .08s ease, box-shadow .12s ease;
        overflow-wrap: break-word; white-space: normal; word-break: break-word; }
      .settings button:hover { background: #263a56; border-color: #4a658c; box-shadow: 0 2px 6px rgba(0,0,0,0.2); }
      .settings button:active { transform: translateY(1px); background: #1a2b42; }
      .settings button:focus-visible, .settings select:focus-visible, .settings input:focus-visible {
        outline: 2px solid #ffd700; outline-offset: 2px; box-shadow: 0 0 0 4px rgba(255,215,0,0.15); }
      .settings button:disabled { opacity: .5; cursor: not-allowed; transform: none; }
      .tab-panel[hidden] { display: none; }
      .tab-hint { margin: 2px 0 4px; color: #93a6c2; font-size: 11.5px; line-height: 1.5; }
      .section-title { display: block; margin: 6px 0 2px; padding: 4px 8px; border-radius: 8px; background: linear-gradient(90deg, rgba(255,215,0,0.15), rgba(255,215,0,0.02)); color: #ffd700; font-size: 12px; font-weight: 700; letter-spacing: 0.4px; box-shadow: 0 1px 4px rgba(0,0,0,0.2); text-shadow: 0 0 8px rgba(255,215,0,0.25); }
      .mode-row { display: flex; align-items: center; gap: 6px; margin: 4px 0 6px; flex-wrap: wrap; }
      .mode-row button[data-map-picker] { flex: 1 1 auto; min-width: 0; }
      .potion-row { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin: 4px 0; }
      .potion-row label { margin-top: 0; font-size: 11.5px; }
      .potion-row select { min-height: 30px; font-size: 11.5px; }
      /* more visible checkboxes */
      .settings .grade-chip { display:inline-flex; align-items:center; gap:2px; margin-left:2px; padding:2px 7px 2px 3px;
        border:1px solid var(--dash-line); border-radius:999px; background:var(--dash-panel-2); cursor:pointer; }
      .settings .grade-chip:has(input:checked) { border-color:#4a3a1c; background:#141a22; color:var(--dash-ink); }
      .check-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin: 4px 0; align-items: center; }
      .check-grid label { margin-top: 0; }
      .map-picker-btn, .save-spot-btn { width: auto !important; min-height: 30px; padding: 4px 8px; font-size: 11.5px; font-weight: 600; border-radius: 6px; cursor: pointer; white-space: nowrap; flex: none; }
      .test-actions { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4px; }
      .test-actions button { width: 100%; min-width: 0; min-height: 30px; font-size: 11px;
        padding: 4px 6px; white-space: normal; line-height: 1.2; overflow-wrap: break-word; word-break: break-word;
        text-align: left; display: flex; align-items: center; gap: 4px; border-radius: 6px;
        transition: background .15s ease, border-color .15s ease, transform .1s ease, box-shadow .15s ease; }
      .test-actions button:hover { background: #263a56; border-color: #5a7aa6; transform: translateY(-1px); box-shadow: 0 2px 6px rgba(0,0,0,0.2); }
      .test-actions .test-btn-icon { flex: none; width: 18px; height: 18px; object-fit: contain; border-radius: 3px; background: #000; }
      .test-log { list-style: none; margin: 4px 0 6px; padding: 0; max-height: 100px; overflow-y: auto;
        border: 1px solid #2d3f5a; border-radius: 6px; background: #0a1420; padding: 4px 6px; font-size: 11px; }
      .test-log li { padding: 2px 0; border-bottom: 1px dashed #1f2f4a; color: #a9c6e5; }
      .test-log li:last-child { border-bottom: 0; }
      .test-log time { color: #7c8aa4; margin-right: 4px; font-variant-numeric: tabular-nums; }
      button[data-map-picker] { display: flex; align-items: center; justify-content: space-between; gap: 5px;
        text-align: left; min-height: 27px }
      .map-picker-actions select { flex:1; min-width:0; box-sizing:border-box; background: #0e1a2b; color: #eaf1ff; border: 1px solid #3a4e6f; }
      .settings .map-results button { background: transparent; border: 0; color: #eaf1ff; }
      .settings .map-results button:hover, .settings .map-results button:focus-visible { background: #2b4466; }
      .settings .utility-row { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin-top: 6px; }
      .settings .utility-row > button { width: 100%; min-height: 34px; overflow-wrap: break-word; white-space: normal; word-break: break-word; }
      .settings .utility-row > button:only-child { grid-column: 1 / -1; }
      .settings small { color: #93a6c2; font-size: 11px; }
      .settings .restock-toggle { display: flex; align-items: center; gap: 6px; }
      .settings .discord-mute { display: flex; align-items: center; gap: 6px; margin: 9px 0 0;
        padding: 7px 8px; border: 1px solid #2a3d5a; border-radius: 7px;
        background: #0d1929; font-size: 11.5px; color: #c9d7ea; }
      /* no pulse: keep appearance calm / not like a bot overlay */
      summary.is-running { box-shadow: 0 3px 10px #0007, inset 0 0 0 1px #ffffff0d; }
      /* status dot on floating button */
      summary { position: relative; }
      summary::after { content: ''; position: absolute; right: 4px; bottom: 4px; width: 10px; height: 10px;
        border-radius: 50%; background: #6b7a90; border: 2px solid rgba(13,25,41,0.9);
        transition: background .25s, box-shadow .25s; }
      summary.is-running::after { background: #4ade80; box-shadow: 0 0 6px rgba(74,222,128,0.5); }
      /* no hover scale: keep calm */
      /* slide/fade panel open (override UA display:none so transitions run) */
      .settings { display: block !important; }
      details.is-minimized .settings { display: none !important; }
      details .settings { box-sizing: border-box; max-height: 0; opacity: 0; overflow: hidden;
        transform: translateY(-6px); margin-top: 0;
        transition: max-height .24s ease, opacity .18s ease, transform .18s ease, margin .18s ease;
        pointer-events: none; }
      details[open] .settings { max-height: min(520px, calc(100vh - 100px));
        opacity: 1; transform: translateY(0); margin-top: 5px; pointer-events: auto; overflow-y: auto; }
      /* minimize mode */
      details.is-minimized .settings { display: none !important; }
      details.is-minimized summary { width: 40px; height: 40px; border-radius: 50% !important; overflow: hidden; padding: 0; clip-path: circle(50%); }
      details.is-minimized summary img { border-radius: 50% !important; object-fit: cover; width: 100%; height: 100%; clip-path: circle(50%); display: block; }
      details.is-minimized summary::before { display: none; }
      /* contrast bump */
      .test-log { font-size: 11.5px; }
      .test-log li { line-height: 1.45; }
      /* minimize button */
      /* keep copy/debug buttons visible while scrolling long test log */
      .copy-row { display: flex; gap: 5px; position: sticky; bottom: 0;
        background: #172841; padding-top: 4px; z-index: 2; }
      .copy-row button { flex: 1 1 0; min-height: 26px; font-size: 11.5px; }
      /* empty state styling */
      .test-log li:only-child { color: #7c8aa4; font-style: italic; text-align: center; }
      /* drag affordance */
      summary { cursor: grab; }
      summary::before { content: '⋮⋮'; position: absolute; top: 2px; left: 50%; transform: translateX(-50%);
        font-size: 8px; color: #6b7a90; letter-spacing: -1px; pointer-events: none; opacity: 0.6; }
          @media (prefers-reduced-motion: reduce) { *, *::before, *::after { animation-duration: 0.01ms !important; animation-iteration-count: 1 !important; transition-duration: 0.01ms !important; }
            /* ยกเว้นลูกเล่นเส้นกลับค่าย: ลูกศรวิ่ง เส้นประวิ่ง แสงวงกลมเลข ต้องเคลื่อนไหวในเกมแม้ระบบเปิดลดการเคลื่อนไหว */
            .settings .camp-flow-arrow { animation-duration:3.2s !important; animation-iteration-count:infinite !important; }
            .settings .camp-flow::after { animation-duration:1.1s !important; animation-iteration-count:infinite !important; }
            .settings .camp-step::before { animation-duration:3.2s !important; animation-iteration-count:infinite !important; } }
      /* --- แดชบอร์ดควบคุมงาน MR.Camp — โทเคนตาม DESIGN.md (โหมด Operate)
         บล็อกนี้อยู่ท้ายสุดและชนะกฎ .settings ด้านบนทั้งหมด: แก้ .settings ให้แก้ที่นี่
         ห้ามเพิ่มกฎ .settings เปล่า ๆ หลังบล็อกนี้ (ยกเว้นกฎ :host(.dock-apart) ด้านล่าง) --- */
      .settings { --dash-bg:#080a0f; --dash-panel:#10141c; --dash-panel-2:#141926; --dash-line:#1f2637; --dash-line-soft:#171d29;
        --dash-ink:#e9edf7; --dash-muted:#ccd7e8; --dash-faint:#c0cce0; --dash-gold:#ffd184;
        --dash-green:#3ddc97; --dash-red:#ff5d73; --dash-focus:#ffd184; --dash-radius:9px;
        display:flex !important; flex-direction:column; gap:0; padding:0; overflow:hidden !important;
        background:linear-gradient(160deg, rgba(26,38,60,.62), rgba(8,12,22,.72));
        -webkit-backdrop-filter:blur(22px) saturate(160%) brightness(.62); backdrop-filter:blur(22px) saturate(160%) brightness(.62);
        border:1px solid rgba(255,255,255,.28); border-radius:10px;
        box-shadow:0 16px 40px rgba(0,0,0,.55), inset 0 1px 0 rgba(255,255,255,.22); font-size:13px; line-height:1.5; }
      @supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
        .settings { background:var(--dash-bg); }
      }
      @media (prefers-reduced-transparency: reduce) {
        .settings { background:var(--dash-bg); -webkit-backdrop-filter:none; backdrop-filter:none; }
        .settings header, .settings .tabs, .settings .main-start { background:var(--dash-panel); }
        .settings header .head-face, .settings header .head-brand-icon {
          background:var(--dash-panel-2); -webkit-backdrop-filter:none; backdrop-filter:none;
        }
      }
      .settings header { order:-2; flex:none; display:flex; align-items:center; gap:6px 8px;
        margin:0; padding:11px 12px 12px; border:0; border-bottom:1px solid var(--dash-line);
        border-radius:0; background:rgba(16,20,28,.48); box-shadow:none; }
      .settings header .head-left { display:flex; align-items:center; gap:8px; min-width:0; margin-right:auto; }
      .settings header .head-face { width:34px; height:34px; flex:none; border-radius:0; object-fit:cover; }
      .settings header .head-left .head-title { font-weight:700; color:var(--dash-gold); white-space:nowrap; }
      .settings header .head-brand-icon { width:34px; height:34px; flex:none; border-radius:7px; object-fit:cover; }
      .settings header .head-brand-icon[hidden] { display:none; }
      .settings header .head-face, .settings header .head-brand-icon {
        border:1px solid rgba(255,255,255,.28);
        background:linear-gradient(160deg, rgba(26,38,60,.55), rgba(8,12,22,.65));
        -webkit-backdrop-filter:blur(12px) saturate(150%); backdrop-filter:blur(12px) saturate(150%);
        box-shadow:inset 0 1px 0 rgba(255,255,255,.22), 0 2px 6px rgba(0,0,0,.3);
      }
      .settings header [data-head-meta] { font-size:12px; color:var(--dash-muted); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; display:flex; align-items:center; gap:6px; margin-left:2px; }
      .settings header [data-head-meta][hidden] { display:none; }
      .settings header .head-coin[hidden], .settings header .head-weight[hidden] { display:none; }
      .settings header [data-head-name] { font-weight:600; color:var(--dash-ink); }
      .settings header [data-head-coins], .settings header [data-head-load] { transition:color .45s ease; }
      .settings header [data-head-meta][data-coins-near] [data-head-coins] { color:#ffab5e; font-weight:700; }
      .settings header [data-head-meta][data-coins-at] [data-head-coins] { color:var(--dash-gold); font-weight:700; }
      .settings header [data-head-meta][data-load-near] [data-head-load] { color:#ffab5e; font-weight:700; }
      .settings header [data-head-meta][data-load-at] [data-head-load] { color:var(--dash-red); font-weight:700; }
      .settings header .head-coin, .settings header .head-weight { width:15px; height:15px; flex:none; object-fit:contain; vertical-align:-2px; border-radius:3px; background:#000; }
      .settings [data-setting-coin] { width:15px; height:15px; flex:none; object-fit:contain; border-radius:3px; background:#000; }
      .settings header [data-helper-phrase] { display:none; }
      .settings > [data-status-text] { order:40; flex:none; min-width:0; margin:8px 12px 10px; padding:8px 10px 8px 26px;
        border:1px solid var(--dash-line); border-radius:8px; background:var(--dash-panel-2); color:var(--dash-ink); font-size:13px; font-weight:600; line-height:1.5;
        white-space:normal; overflow-wrap:anywhere; position:relative; min-height:32px; box-shadow: inset 0 1px 3px rgba(0,0,0,.25);
        display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden; }
      .settings > [data-status-text]::before { content:''; position:absolute; left:12px; top:14px; width:7px; height:7px;
        border-radius:50%; background:var(--dash-green); }
      .settings > [data-status-text][data-status-state="running"]::before { background:var(--dash-gold); }
      /* รูปมอนในแถบสถานะ: 18px อยู่หน้าข้อความ ซ่อนจนโหลดสำเร็จ · ไม่มีรูปไม่กระทบข้อความ */
      .settings > [data-status-text] [data-status-monster-img] { width:18px; height:18px; border-radius:4px; object-fit:contain; vertical-align:-4px; margin-right:5px; background:transparent; }
      /* สีข้อความตามสถานะจริง: ready พร้อม · running กำลังทำ · done เสร็จ · error พัง · warn เตือน · stopped/skipped หยุด/ข้าม */
      .settings > [data-status-text][data-status-state="running"] { color:var(--dash-gold); border-color:#54452a; }
      .settings > [data-status-text][data-status-state="done"] { color:var(--dash-green); border-color:#2a6b4d; }
      .settings > [data-status-text][data-status-state="error"] { color:var(--dash-red); border-color:#6e2a36; }
      .settings > [data-status-text][data-status-state="warn"] { color:#ffab5e; border-color:#6e4a2a; }
      .settings > [data-status-text][data-status-state="stopped"] { color:var(--dash-muted); }
      .settings > [data-status-text][data-status-state="skipped"] { color:var(--dash-faint); }
      .settings .head-actions { display:flex; gap:6px; flex:none; }
      .settings .head-actions .min-btn { width:auto; min-width:30px; min-height:30px; padding:0; border-radius:8px;
        font-size:14px; font-weight:700; background:#1b2230; border:1px solid #39445c; color:var(--dash-ink); box-shadow:0 1px 3px rgba(0,0,0,.35); }
      .settings .head-actions .min-btn:hover { background:#232c3d; border-color:#55627e; color:#fff; }
      .settings .main-tip { margin: 14px 0 0; padding: 9px 10px; border: 1px solid var(--dash-line); border-radius: var(--dash-radius);
        background: var(--dash-panel-2); color: var(--dash-muted); font-size: 12px; line-height: 1.55; }
      .settings .main-tip strong { color: var(--dash-gold); font-weight: 700; }
      .settings .tabs { position:static; order:-1; display:grid; grid-template-columns:repeat(4,1fr); gap:0; flex:none;
        margin:0; padding:0 6px; border:0; border-bottom:1px solid var(--dash-line); border-radius:0;
        background:rgba(16,20,28,.48); box-shadow:none; }
      .settings .tabs button { width:auto; min-height:34px; margin:0; padding:4px 2px; border:0; border-radius:0;
        background:transparent; color:var(--dash-muted); font-size:13px; font-weight:600;
        box-shadow:inset 0 -2px 0 transparent; transition:color .14s ease; }
      .settings .tabs button:hover { background:transparent; color:var(--dash-ink); }
      .settings .tabs button.is-active { background:transparent; color:var(--dash-gold); box-shadow:inset 0 -2px 0 var(--dash-gold); }
      .settings .tab-panel { flex:1 1 auto; min-height:0; overflow-y:auto; padding:14px 12px 16px;
        scrollbar-width:thin; scrollbar-color:#2b3446 transparent; }
      .settings .tab-panel::-webkit-scrollbar { width:8px; }
      .settings .tab-panel::-webkit-scrollbar-thumb { background:#2b3446; border-radius:8px; }
      .settings .tab-panel::-webkit-scrollbar-thumb:hover { background:#3a465c; }
      .settings .tab-panel::-webkit-scrollbar-track { background:transparent; }
      .settings .settings-jump { position:sticky; top:0; z-index:3; display:flex; flex-wrap:nowrap; align-items:center; gap:4px;
        overflow-x:auto; scrollbar-width:none; margin:0 -12px 12px; padding:8px 12px;
        border-bottom:1px solid var(--dash-line); background:var(--dash-panel); box-shadow:0 4px 10px rgba(0,0,0,.25); }
      .settings .settings-jump::-webkit-scrollbar { display:none; }
      .settings .settings-jump button { flex:1 1 0; min-width:max-content; width:auto; margin:0; min-height:28px; padding:3px 8px;
        font-size:11.5px; font-weight:600; border-radius:7px; background:var(--dash-panel-2); border-color:var(--dash-line); white-space:nowrap; }
      .settings .settings-jump button:hover { background:#263a56; border-color:var(--dash-gold); color:var(--dash-gold); }
      .settings .settings-jump button[hidden] { display:none; }
      .settings .tab-panel:has(> .settings-jump) { padding-top:0; }
      .settings [data-settings-section] { scroll-margin-top:52px; }
      .settings section[data-farm-settings], .settings section[data-mine-settings], .settings section[data-quest-settings] {
        padding:0; border:0; border-radius:0; background:transparent; }
      .settings .section-title { display:block; margin:20px 0 8px; padding:0 0 6px;
        border:0; border-bottom:1px solid var(--dash-line); background:transparent; color:var(--dash-faint);
        font-size:12px; font-weight:600; letter-spacing:.02em; text-transform:none;
        text-shadow:none; box-shadow:none; text-align:left; }
      .settings .section-title:first-child { margin-top:0; }
      .settings label.cb-row, .settings .cb-filler { display:flex; align-items:center; gap:4px 8px; flex-wrap:wrap;
        min-height:32px; margin-top:4px; padding:6px 10px; border-radius:var(--dash-radius);
        border:1px solid var(--dash-line-soft); background:var(--dash-panel-2); font-size:13px; }
      .settings label.cb-row { transition:background .14s ease, border-color .14s ease; }
      .settings label.cb-row:hover { background:#1a212d; border-color:var(--dash-line); }
      .settings label.cb-row:has(> input[type="checkbox"]:checked) { border-color:#54452a; background:#181d26; }
      .settings .cb-grid, .settings .check-grid { gap:6px; margin-top:6px; }
      .settings :is(select, input[type="search"], input[type="number"]) { min-height:28px; border-radius:8px;
        border:1px solid var(--dash-line); background:var(--dash-bg); color:var(--dash-ink); font-size:13px;
        font-variant-numeric:tabular-nums; }
      .settings button { min-height:32px; border-radius:var(--dash-radius); border:1px solid var(--dash-line);
        background:var(--dash-panel-2); color:var(--dash-ink); font-size:13px; font-weight:600; box-shadow:none; }
      .settings button:hover { background:#1b2230; border-color:#2f3a4e; }
      .settings button[data-start] { min-height:42px; border-radius:var(--dash-radius); font-size:14px; font-weight:700;
        background:var(--dash-gold); border-color:var(--dash-gold); color:#1a1206; letter-spacing:.1px;
        box-shadow:0 1px 0 rgba(255,255,255,.18) inset, 0 6px 16px rgba(0,0,0,.32); }
      .settings button[data-start]:hover { background:#ffdfa0; border-color:#ffdfa0; }
      .settings button[data-start].is-stop { background:var(--dash-red); border-color:var(--dash-red); color:#fff5f5; }
      .settings button[data-start].is-stop:hover { background:#ff7286; border-color:#ff7286; }
      .settings button[data-start]:disabled { background:#1a1d24; border-color:#262b36; color:#6b7385; }
      .settings button[data-start].is-waiting { background:#143049; border-color:#2b5a72; color:#bfe6ff; opacity:1; }
      .settings .main-start { order:20; flex:none; padding:8px 12px 10px; border-top:1px solid var(--dash-line); background:rgba(16,20,28,.48); }
      .settings .main-start button[data-start] { width:100%; }
      .settings .restart-alert { display:flex; align-items:center; gap:8px; margin-bottom:8px; padding:7px 9px;
        border:1px solid #6e4a2a; border-radius:8px; background:rgba(255,171,94,.08); color:#ffcf9e; font-size:12px; line-height:1.45; }
      .settings .restart-alert-text { flex:1 1 0; min-width:0; display:flex; flex-direction:column; gap:2px; overflow-wrap:anywhere; }
      .settings .restart-alert-text b { font-size:12.5px; font-weight:700; color:#ffab5e; }
      .settings .restart-alert-text span { color:#e6b88f; }
      .settings .restart-alert button { flex:none; width:auto; margin:0; white-space:nowrap; min-height:28px; padding:0 10px; font-size:12px; }
      .settings .restart-alert.is-calm { border-color:#2b5a72; background:rgba(86,190,255,.08); color:#cfe6f5; }
      .settings .restart-alert.is-calm .restart-alert-text b { color:#8fdcff; }
      .settings .restart-alert.is-calm .restart-alert-text span { color:#a9cfe2; }
      .settings .auto-restart-hint { display:block; margin-top:6px; color:var(--dash-muted); font-size:11.5px; line-height:1.5; }
      .settings .shop-restock-row { display:grid; grid-auto-flow:column; grid-auto-columns:1fr; gap:6px; margin-top:6px; }
      .settings .shop-restock-row button { min-height:32px; }
      .settings .mode-head { display:flex; align-items:center; gap:8px; }
      .settings .mode-head .section-title { flex:1 1 auto; margin:0; }
      .settings .mode-head select { flex:none; width:auto; min-width:104px; min-height:30px; }
      .settings .boss-escape-group { gap:6px; margin-top:14px; padding:10px; border:1px solid #24382e;
        border-radius:var(--dash-radius); background:#0d1411; }
      .settings .boss-escape-map { color:#a3b8ab; font-size:12px; }
      .settings .boss-escape-map [data-boss-escape-search] { display:block; width:100%; box-sizing:border-box; margin:5px 0; }
      .settings .boss-escape-map [data-boss-escape-map] { display:block; width:100%; box-sizing:border-box; }
      .settings .boss-escape-suitability { color:var(--dash-green); font-size:12px; }
      .settings .mode-row button { min-height:32px; border-radius:var(--dash-radius); }
      .settings .map-picker-menu { padding:8px; border:1px solid var(--dash-line); border-radius:var(--dash-radius); background:var(--dash-panel); }
      .settings .map-results button[data-map-fit="fit"] { border-color:#2a6b4d; background:#0f241a; }
      .settings .map-results button[data-map-fit="hard"] { border-color:#6e3a30; background:#241311; }
      .settings .map-results button[data-map-fit="easy"] { border-color:#5a4a1e; background:#1d1809; }
      .settings .test-actions { gap:6px; }
      .settings .test-group + .test-group { margin-top:12px; }
      .settings .test-group-title { display:block; margin:0 0 6px; color:var(--dash-faint); font-size:11.5px; font-weight:600; letter-spacing:.02em; }
      .settings .test-actions button:only-child { grid-column:1 / -1; }
      .settings .test-actions button.is-secondary { background:transparent; color:var(--dash-muted); border-color:var(--dash-line); }
      .settings .test-actions button.is-secondary:hover { color:var(--dash-ink); background:var(--dash-panel-2); border-color:var(--dash-line); }
      .settings .test-actions button:disabled { opacity:.45; cursor:not-allowed; }
      .settings .history-views { display:grid; grid-template-columns:repeat(3,1fr); gap:4px; margin:0 0 12px; }
      .settings .history-views button { min-height:30px; padding:4px 2px; font-size:12px; }
      .settings .history-views button[aria-pressed="true"] { background:#181d26; border-color:#54452a; color:var(--dash-gold); }
      .settings .history-views button[aria-pressed="false"] { background:var(--dash-panel-2); border-color:var(--dash-line); color:var(--dash-muted); }
      .settings [data-history-summary-view] { overflow-x:auto; }
      .settings [data-history-summary-view] .farm-summary-table { min-width:520px; }
      .settings .farm-history li { padding:6px 8px; border:1px solid var(--dash-line-soft); border-radius:var(--dash-radius); background:var(--dash-panel-2); }
      .settings .farm-history time { color:var(--dash-faint); }
      .settings dialog { border-radius:16px; }
      .settings :is(button, select, input):focus-visible {
        outline:2px solid var(--dash-focus); outline-offset:2px; box-shadow:0 0 0 4px rgba(255,209,132,.18); }
      .settings ::selection { background:#3a3018; color:#ffeec4; }
      .settings .cb-row.grp-potion { border-color:#43303a; background:var(--dash-panel-2); }
      .settings .cb-row.grp-shop { border-color:#43391f; background:var(--dash-panel-2); }
      .settings .cb-row.grp-sell-equip { border-color:#33304f; background:var(--dash-panel-2); }
      .settings .cb-row.grp-potion:hover, .settings .cb-row.grp-shop:hover,
      .settings .cb-row.grp-sell-equip:hover { background:#1a212d; }
      .settings .camp-flow { position:relative; display:grid; gap:8px; margin-top:6px; padding-left:24px;
        --camp-line-top:29px; --camp-line-h:0px; }
      /* เส้นเส้นทางกลับค่าย: เส้นพื้นฐาน #54452a โชว์รางเต็มจาก "กลับค่าย" ลงจบที่ขอบบน "กลับไปฟาร์ม" (ไม่ลากผ่านกล่องเส้นทาง) */
      .settings .camp-flow::before { content:""; position:absolute; left:9px; top:var(--camp-line-top, 29px); width:2px;
        height:var(--camp-line-h, 0px); background:#54452a; border-radius:2px; }
      /* ลูกเล่นเส้นวิ่ง: เส้นทองประวิ่งลงตามทิศงานจริง กลับค่าย → ขั้น 1–5 → กลับไปฟาร์ม (วิ่งเฉพาะตอนทำงานจริง/ทดสอบ/กำลังลาก) */
      .settings .camp-flow::after { content:""; position:absolute; left:9px; top:var(--camp-line-top, 29px); width:2px;
        height:var(--camp-line-h, 0px); border-radius:2px; pointer-events:none;
        background-image:linear-gradient(to bottom, var(--dash-gold) 0 7px, transparent 7px 14px);
        background-size:2px 14px; background-repeat:repeat; animation:campDashFlow 1.1s linear infinite; animation-play-state:paused; }
      @keyframes campDashFlow { from { background-position:0 -14px; } to { background-position:0 0; } }
      /* หัวลูกศรตัววิ่ง: สามเหลี่ยมทองเดินทางลงเส้นตามจังหวะ แล้ววนกลับขึ้นบน (ระยะจริงจาก JS ใน --camp-line-h) */
      .settings .camp-flow-arrow { position:absolute; left:4px; top:0; z-index:1; width:0; height:0; display:none;
        border-left:6px solid transparent; border-right:6px solid transparent;
        border-top:9px solid var(--dash-gold); pointer-events:none;
        transform:translateY(var(--camp-line-top, 29px));
        animation:campArrowRun 3.2s ease-in-out infinite; }
      /* keyframes ใช้ transform ต่อเนื่อง: ต้นทางคือ --camp-line-top และปลายทางบวก --camp-line-h ลบ 9px (ความสูงหัวลูกศร) ที่ JS วัดจากกล่องจริง ไม่ใช้ตัวแปรก้าว */
      @keyframes campArrowRun {
        0% { transform:translateY(var(--camp-line-top, 29px)); opacity:1; }
        82% { transform:translateY(calc(var(--camp-line-top, 29px) + var(--camp-line-h, 0px) - 9px)); opacity:1; }
        92% { transform:translateY(calc(var(--camp-line-top, 29px) + var(--camp-line-h, 0px) - 9px)); opacity:0; }
        93% { transform:translateY(var(--camp-line-top, 29px)); opacity:0; }
        100% { transform:translateY(var(--camp-line-top, 29px)); opacity:1; } }
      /* หัวลูกศรประจำที่ชี้ลงเข้ากล่องจุดจบ "กลับไปฟาร์ม" (เส้นผ่าน กลับค่าย → 1–5 → จุดจบ) */
      .settings .camp-endpoint:not(.camp-endpoint--start) { position:relative; }
      .settings .camp-endpoint:not(.camp-endpoint--start)::before { content:""; position:absolute; left:-20px; top:-9px;
        width:0; height:0; border-left:6px solid transparent; border-right:6px solid transparent;
        border-top:9px solid var(--dash-gold); }
      /* ลูกเล่นเส้นกลับค่ายวิ่งแม้ระบบลดการเคลื่อนไหว (ยกเว้นที่กฎบรรทัด ~365 ด้านบน) — ไม่ซ่อนลูกศร/ไม่หยุดเส้นประ/แสงวงกลม */
      .settings .camp-endpoint { padding:8px 10px; border:1px solid #54452a; border-radius:var(--dash-radius);
        background:#181d26; color:var(--dash-gold); font-size:13px; font-weight:700; }
      .settings .camp-endpoint-head { display:flex; align-items:center; gap:8px; }
      .settings .camp-endpoint [data-camp-reset], .settings .camp-endpoint [data-camp-test] { width:auto; padding:2px 8px; min-height:24px;
        font-size:11.5px; font-weight:600; background:transparent; border:1px solid #54452a; color:var(--dash-gold); }
      .settings .camp-endpoint:not(.camp-endpoint--start) { display:flex; align-items:center; }
      .settings .camp-endpoint [data-camp-test] { margin-left:auto; }
      .settings .camp-endpoint [data-camp-start-caret] { margin-left:auto; flex:none; width:34px; height:34px; padding:0; border-radius:50%;
        border:1px solid #54452a; background:transparent; color:var(--dash-gold); font-size:16px; font-weight:700; line-height:1; cursor:pointer;
        display:flex; align-items:center; justify-content:center; }
      .settings .camp-endpoint [data-camp-reset]:hover, .settings .camp-endpoint [data-camp-test]:hover,
      .settings .camp-endpoint [data-camp-start-caret]:hover { background:#1b2230; border-color:var(--dash-gold); }
      .settings .camp-start-body { display:none; margin-top:8px; }
      .settings .camp-endpoint.is-open .camp-start-body { display:block; }
      .settings .camp-start-list { margin:0; padding-left:18px; color:var(--dash-muted); font-size:12px; font-weight:400; line-height:1.55; }
      .settings .camp-steps { display:grid; gap:8px; }
      .settings .camp-step { position:relative; padding:8px 10px; border:1px solid var(--dash-line-soft); border-radius:var(--dash-radius);
        background:var(--dash-panel-2); }
      .settings .camp-step::before { content:attr(data-camp-num); position:absolute; left:-24px; top:8px;
        width:20px; height:20px; border-radius:50%; border:1px solid var(--dash-line); z-index:3;
        background:var(--dash-panel); color:var(--dash-faint); font-size:11px; font-weight:700;
        display:flex; align-items:center; justify-content:center;
        animation:campNumGlow 3.2s ease-in-out var(--camp-glow-delay, 0s) infinite paused; }
      /* สว่างเฉพาะ 0% = จังหวะหัวลูกศรแตะศูนย์กลางวงพอดี (delay ติดลบใน JS เลื่อนเฟรมนี้ไปเวลาแตะจริง) นอกนั้นมืด */
      @keyframes campNumGlow {
        0% { border-color:var(--dash-gold); background:#2a2113; color:var(--dash-gold); box-shadow:0 0 7px 1px #ffd18466; text-shadow:0 0 5px #ffd18488; }
        8% { border-color:var(--dash-line); background:var(--dash-panel); color:var(--dash-faint); box-shadow:none; text-shadow:none; }
        92% { border-color:var(--dash-line); background:var(--dash-panel); color:var(--dash-faint); box-shadow:none; text-shadow:none; }
        100% { border-color:var(--dash-gold); background:#2a2113; color:var(--dash-gold); box-shadow:0 0 7px 1px #ffd18466; text-shadow:0 0 5px #ffd18488; } }
      /* ลูกเล่นเส้นวิ่งเฉพาะตอนทำงานจริง/ทดสอบ (summary.is-running ตามสถานะเส้นทาง) หรือกำลังลากขั้นอยู่เท่านั้น — ว่างอยู่/หยุดแล้ว = หยุดนิ่ง */
      details:has(> summary.is-running) .settings .camp-flow::after,
      details:has(.camp-step.dragging) .settings .camp-flow::after { animation-play-state:running; }
      details:has(> summary.is-running) .settings .camp-flow-arrow,
      details:has(.camp-step.dragging) .settings .camp-flow-arrow { display:block; }
      details:has(> summary.is-running) .settings .camp-step::before,
      details:has(.camp-step.dragging) .settings .camp-step::before { animation-play-state:running; }
      .settings .camp-step.is-open { border-color:#54452a; }
      .settings .camp-step.is-open::before { animation:none; }
      .settings .camp-step.is-open::before { border-color:#54452a; color:var(--dash-gold); }
      .settings .camp-step:not(.camp-step--locked) { cursor:grab; }
      .settings .camp-step:not(.camp-step--locked):active { cursor:grabbing; }
      .settings .camp-step--locked { cursor:default; border-color:#54452a; }
      .settings .camp-step.dragging { border-color:#ffbe5c; box-shadow:0 0 0 2px #ffbe5c88, 0 3px 10px #0008; opacity:.85; }
      .settings .camp-step-head { display:flex; align-items:center; gap:8px; width:100%; margin:0; padding:0;
        color:var(--dash-ink); font-size:13px; font-weight:700; text-align:left; user-select:none; }
      .settings .camp-step:not(.camp-step--locked) .camp-step-head:hover { color:var(--dash-gold); }
      .settings .camp-step-head .camp-step-caret { margin-left:auto; flex:none; width:34px; height:34px; padding:0; border-radius:50%;
        border:1px solid var(--dash-line); background:var(--dash-panel); color:var(--dash-gold); font-size:16px; font-weight:700;
        display:flex; align-items:center; justify-content:center; line-height:1; cursor:pointer; }
      .settings .camp-step-head .camp-step-caret:hover { border-color:var(--dash-gold); }
      .settings .camp-step-move { flex:none; width:26px; min-height:26px; padding:0; border-radius:6px;
        border:1px solid var(--dash-line); background:var(--dash-panel); color:var(--dash-muted);
        font-size:12px; font-weight:700; display:inline-flex; align-items:center; justify-content:center; cursor:pointer; }
      .settings .camp-step-move:hover:not(:disabled) { border-color:var(--dash-gold); color:var(--dash-gold); }
      .settings .camp-step-move:disabled { opacity:.35; cursor:default; }
      .settings .camp-step-head .camp-step-state { color:var(--dash-muted); font-size:11px; font-weight:400; }
      .settings .camp-path { margin-top:10px; padding:8px 10px; border:1px solid var(--dash-line-soft);
        border-radius:var(--dash-radius); background:var(--dash-panel-2); }
      .settings .camp-path-label { display:block; color:var(--dash-faint); font-size:11px; margin-bottom:6px; }
      .settings .camp-path-chips { display:flex; flex-wrap:wrap; gap:4px; align-items:center; }
      .settings .camp-path-chip { padding:2px 8px; border-radius:999px; border:1px solid var(--dash-line);
        background:var(--dash-panel); color:var(--dash-muted); font-size:12px; }
      .settings .camp-path-chip.is-first { border-color:#54452a; background:#181d26; color:var(--dash-gold); font-weight:700; }
      .settings .camp-path-chip.is-open { border-color:var(--dash-gold); color:var(--dash-gold); }
      .settings .camp-path-chip.is-done { border-color:#2a6b4d; background:#0f241a; color:var(--dash-green); }
      .settings .camp-path-chip.is-running { border-color:var(--dash-gold); background:#ffd184; color:#1a1206; font-weight:700; }
      .settings .camp-path-chip.is-skipped { border-color:var(--dash-line); background:transparent; color:var(--dash-faint); text-decoration:line-through; }
      .settings .camp-path-arrow { color:var(--dash-gold); font-size:12px; font-weight:700; }
      .settings .camp-step-body { display:none; margin-top:6px; }
      .settings .camp-step.is-open .camp-step-body { display:block; }
      .settings .camp-step-body .camp-step-detail { display:grid; gap:4px; margin-top:4px; }
      .settings .camp-step-body .camp-step-detail .cb-row { margin-top:0; }
      .settings .camp-step-main, .settings .camp-step-note { display:flex; align-items:center; gap:4px 8px; flex-wrap:wrap;
        min-height:28px; font-size:13px; }
      .settings .camp-step-note { color:var(--dash-muted); }
      .settings .farm-spot-label { display:block; margin-top:6px; padding:6px 10px; border:1px solid #54452a;
        border-radius:var(--dash-radius); background:#181d26; color:var(--dash-gold); font-size:12px; }
      .settings .farm-spot-label[hidden] { display:none; }
      .settings input[type="checkbox"] { flex:none; width:18px; height:18px; margin:0 2px 0 0;
        accent-color:var(--dash-gold); cursor:pointer; }
      .settings .cb-row.is-important { border-color:#54452a; background:#181d26; color:var(--dash-ink); }
      .settings .cb-row.is-important:hover { border-color:#6b5a34; background:#1a202a; }
      .settings .map-picker-btn, .settings .save-spot-btn { background:var(--dash-panel-2); border:1px solid var(--dash-line); color:var(--dash-ink); }
      .settings .map-picker-btn:hover, .settings .save-spot-btn:hover { background:#1b2230; border-color:#2f3a4e; }

      /* --- จัดกลุ่มตัวเลือก + ซ่อนค่าที่ใช้น้อยไว้หลังปุ่มกาง (ไม่เปลี่ยน data-* เดิม) --- */
      .settings .opt-group { display:grid; gap:6px; margin:8px 0 0; padding:10px; border:1px solid var(--dash-line-soft);
        border-radius:var(--dash-radius); background:var(--dash-panel); }
      .settings .opt-group > .section-title { margin-top:0; }
      .settings .cb-grid, .settings .check-grid { margin-top:0; }
      .settings .more-toggle { display:flex; align-items:center; justify-content:space-between; gap:8px; width:100%;
        min-height:34px; margin:2px 0 0; padding:7px 10px; border:1px dashed var(--dash-line); border-radius:var(--dash-radius);
        background:transparent; color:var(--dash-muted); font-size:12.5px; font-weight:600; cursor:pointer; }
      .settings .more-toggle:hover { color:var(--dash-ink); border-color:var(--dash-gold); background:var(--dash-panel-2); }
      .settings .more-toggle .more-caret { flex:none; display:inline-flex; align-items:center; justify-content:center;
        width:22px; height:22px; box-sizing:border-box; border-radius:50%; border:1px solid var(--dash-line);
        color:var(--dash-gold); font-weight:700; line-height:1; }
      .settings .more-body { display:none; }
      /* โหมดสกิลพับเก็บ: กลุ่มซ่อนทั้งกลุ่มจนกว่าจะปลดล็อก · โค้ดและค่าเดิมยังอยู่ครบ */
      .settings [data-skill-mode-group][hidden] { display:none !important; }
      /* โหมดสกิลล็อก: ลายน้ำแดงบังทั้งกลุ่ม เนื้อหาดูได้อย่างเดียว · คลาส is-locked ตั้งจาก skillModeLocked ใน JS (ปลดล็อก = ลายน้ำหายเอง) */
      .settings [data-skill-mode-group].is-locked { position:relative; overflow:hidden; }
      .settings [data-skill-mode-group].is-locked .skill-mode-watermark { position:absolute; inset:0; z-index:5; display:grid; place-items:center; pointer-events:none; }
      .settings [data-skill-mode-group].is-locked .skill-mode-watermark span { transform:rotate(-18deg); color:rgba(248,113,113,.72); font-size:34px; font-weight:900; letter-spacing:2px; text-shadow:0 1px 0 rgba(0,0,0,.55); user-select:none; white-space:nowrap; }
      .settings .skill-row { display:flex; align-items:center; gap:6px; min-height:40px; margin-top:4px;
        padding:6px 8px; border:1px solid var(--dash-line-soft); border-radius:var(--dash-radius);
        background:var(--dash-panel-2); font-size:13px; }
      .settings .skill-row .skill-num { font-weight:800; color:var(--dash-gold); min-width:16px; text-align:center; flex:none; }
      .settings .skill-row .skill-icon { width:28px; height:28px; flex:none; object-fit:contain; border-radius:5px; border:1px solid var(--dash-line-soft); }
      .settings .skill-row .skill-text { display:grid; gap:1px; min-width:0; flex:1 1 auto; }
      .settings .skill-row .skill-name { font-weight:600; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
      .settings .skill-row .skill-cd { color:var(--dash-muted); font-size:11.5px; white-space:nowrap; }
      .settings .skill-row .skill-controls { display:flex; align-items:center; gap:4px; flex:none; margin-left:auto; }
      .settings .skill-row .skill-seconds { width:62px; flex:none; margin:0; text-align:center; }
      .settings .skill-row .skill-step { width:26px; min-width:26px; padding:2px 4px; font-weight:700; }
      .settings .skill-row .skill-move { padding:2px 6px; }
      .settings .skill-row button { width:auto; min-width:30px; min-height:26px; padding:2px 8px; flex:none; }
      .settings .buff-row input[type="number"] { width:72px; }
      .settings .opt-group.is-open .more-body { display:grid; gap:6px; }
      /* --- แยกจอแบบในรูป: ไม่มีปุ่มไอคอนลอย แผงชิดบน-ล่างเต็มจอ เกมหดไปข้างที่ไม่มีแผง ---
         summary (ไอคอนลอย) ถูกซ่อนในโหมดนี้ และแผง settings สูงเต็ม 100vh ชิดขอบ 0px ทั้งบนและล่าง
         โหมดครึ่งจอ: แผงทับเกมเฉย ๆ ไม่แตะ panelLeft/panelTop ที่บันทึกไว้ --- */
      :host(.dock-apart) details { width: min(420px, calc(100vw - 12px)); height: 100vh; }
      :host(.dock-apart) details summary { display: none !important; }
      :host(.dock-apart) details .settings { width: 420px; max-width: calc(100vw - 12px);
        height: 100vh; max-height: 100vh; margin-top: 0; border-radius: 0; border-top-width: 0; border-bottom-width: 0; }
      :host(.dock-apart) details[open] .settings { height: 100vh; max-height: 100vh; }
      :host(.dock-apart) details.is-minimized { height: auto; }
      :host(.dock-apart) details:not([open]) .settings { display: none !important; }
      :host(.dock-apart) { pointer-events: none; }
      /* dialog is a sibling of details, so it needs its own pointer-events back */
      :host(.dock-apart) dialog { pointer-events: auto; }
      :host(.dock-apart) details { position: relative; transition: transform .24s cubic-bezier(.2,.8,.2,1); }
      :host(.dock-apart.dock-right.dock-hidden) details { transform: translateX(calc(100% - 18px)); }
      :host(.dock-apart.dock-left.dock-hidden) details { transform: translateX(calc(-100% + 18px)); }
      /* hidden: clip the 19px of panel edge that stays on screen until the slide ends, then hide it */
      :host(.dock-apart.dock-hidden) details .settings { clip-path: inset(0 0 0 19px);
        visibility: hidden; transition: visibility 0s linear .24s; }
      /* dock-tab อยู่นอก .settings โทเคน --dash-* จึงไปไม่ถึง: ค่าทองด้านล่างตั้งใจให้ตรง --dash-gold / สว่าง #ffdfa0 / ตัวหนังสือ #1a1206 */
      /* พื้นที่กด 28px แต่ตัวทองที่เห็นยัง 18px (::after) */
      .dock-tab { display: none; }
      :host(.dock-apart) .dock-tab { --tab-gold-left: 0px; display: flex; align-items: center; justify-content: center;
        position: absolute; top: 50%; transform: translateY(-50%); width: 28px; height: 60px; padding: 0; margin: 0;
        border: 0; background: transparent; color: #1a1206; font-size: 18px; font-weight: 700; line-height: 1;
        cursor: pointer; z-index: 6; }
      :host(.dock-apart) .dock-tab::after { content: ''; position: absolute; top: 0; left: var(--tab-gold-left);
        width: 18px; height: 100%; box-sizing: border-box; border: 1px solid #ffd184; background: #ffd184;
        box-shadow: 0 0 10px rgba(255,209,132,.35), 0 4px 12px rgba(0,0,0,.45); z-index: 0; }
      :host(.dock-apart) .dock-tab::before { position: absolute; top: 50%; left: var(--tab-gold-left);
        transform: translateY(-50%); width: 18px; text-align: center; z-index: 1; pointer-events: none; }
      :host(.dock-apart.dock-right) .dock-tab { left: -16px; --tab-gold-left: 6px; }
      :host(.dock-apart.dock-right) .dock-tab::after { border-radius: 9px 0 0 9px; border-right-width: 0; }
      :host(.dock-apart.dock-right.dock-hidden) .dock-tab { left: -10px; --tab-gold-left: 10px; }
      :host(.dock-apart.dock-left) .dock-tab { right: -16px; --tab-gold-left: 4px; }
      :host(.dock-apart.dock-left) .dock-tab::after { border-radius: 0 9px 9px 0; border-left-width: 0; }
      :host(.dock-apart.dock-left.dock-hidden) .dock-tab { right: -10px; --tab-gold-left: 0px; }
      :host(.dock-apart.dock-right:not(.dock-hidden)) .dock-tab::before { content: '›'; }
      :host(.dock-apart.dock-right.dock-hidden) .dock-tab::before { content: '‹'; }
      :host(.dock-apart.dock-left:not(.dock-hidden)) .dock-tab::before { content: '‹'; }
      :host(.dock-apart.dock-left.dock-hidden) .dock-tab::before { content: '›'; }
      :host(.dock-apart) .dock-tab:hover::after { background: #ffdfa0; }
      :host(.dock-apart) .dock-tab:focus-visible { outline: none; }
      :host(.dock-apart) .dock-tab:focus-visible::after { outline: 2px solid #ffd184; outline-offset: 2px; }
      :host(.dock-apart.dock-right) details { align-items: stretch; width: 420px; max-width: calc(100vw - 12px); pointer-events: none; }
      :host(.dock-apart.dock-right) details > * { pointer-events: auto; }
      :host(.dock-apart.dock-left) details { align-items: stretch; width: 420px; max-width: calc(100vw - 12px); pointer-events: none; }
      :host(.dock-apart.dock-left) details > * { pointer-events: auto; }
</style>
    <details>
      <summary aria-label="MR.Camp" title="คลิกเพื่อเปิด · ลากเพื่อย้าย">
        <img src="${logo}" alt="" draggable="false">
      </summary>
      <button type="button" class="dock-tab" data-dock-tab title="พับ MR.Camp" aria-label="พับ MR.Camp" aria-expanded="true"></button>
      <div class="settings">
      <header><div class="head-left"><img data-head-face class="head-face" alt="" width="34" height="34" hidden><img data-head-brand-icon class="head-brand-icon" src="${logo}" alt="" width="34" height="34" draggable="false" onerror="this.remove()"><span class="head-title" data-head-title>MR.Camp</span><small data-head-meta hidden><span data-head-name></span><span data-head-level></span><span data-head-job></span><img data-head-coin class="head-coin" src="${testIconUrl('head-coin.webp')}" width="15" height="15" alt="" hidden onload="this.hidden=false" onerror="this.remove()"><span data-head-coins></span><img data-head-weight class="head-weight" src="${testIconUrl('head-weight.png')}" width="15" height="15" alt="" hidden onload="this.hidden=false" onerror="this.remove()"><span data-head-load></span></small><small data-helper-phrase>${pickHelperPhrase()}</small></div><div class="head-actions"><button type="button" class="min-btn" data-panel-side title="ย้ายแผงไปด้านขวา" aria-label="ย้ายแผงไปด้านขวา">⇥</button><button type="button" class="min-btn" data-minimize title="พับ MR.Camp" aria-label="พับ MR.Camp">‹</button></div></header>
      <div class="tabs" role="tablist" aria-label="เมนู MR.Camp">
        <button type="button" class="is-active" data-helper-tab="main" role="tab" aria-selected="true">หลัก</button>
        <button type="button" data-helper-tab="settings" role="tab" aria-selected="false">ตั้งค่า</button>
        <button type="button" data-helper-tab="test" role="tab" aria-selected="false">ทดสอบ</button>
        <button type="button" data-helper-tab="history" role="tab" aria-selected="false">ประวัติ</button>
      </div>
      <div class="tab-panel" data-helper-panel="main">
<div class="opt-group">
      <div class="mode-head">
      <span class="section-title">โหมดการทำงาน</span>
        <select aria-label="โหมดการทำงาน" data-mode>
          <option value="farm">ฟาร์ม</option>
          <option value="mine">ขุด</option>
          <option value="quest">เควส</option>
        </select>
      </div>
      <div class="mode-row">
        <button type="button" data-map-picker aria-expanded="false" aria-controls="nightcamp-map-picker" class="map-picker-btn">แมพ</button>
        <button type="button" data-toggle-farm-spot class="save-spot-btn" title="จำตำแหน่งตัวละครตอนนี้เป็นจุดฟาร์ม">ปักหมุด</button>
      </div>
      <div class="cb-grid">
        <label class="cb-row" title="ใช้เหรียญตามราคาที่เกมแสดง ถ้าวาร์ปไม่ได้จะเดิน"><input type="checkbox" data-farm-warp> วาร์ปเมื่อทำได้</label>
        <label class="cb-row is-important" title="ถ้าบอทหยุดเองจากข้อผิดพลาด จะเริ่มฟาร์มใหม่อัตโนมัติ (ไม่จำกัดจำนวนครั้ง)"><input type="checkbox" data-auto-restart> เริ่มใหม่เมื่อหยุด</label>
      </div>
      <small class="auto-restart-hint">ถ้าบอทหยุดเอง ระบบจะเริ่มฟาร์มใหม่ให้เองใน 30 วินาที ไม่จำกัดครั้ง กด “หยุดเริ่มใหม่” ได้ทุกเมื่อ</small>
      </div>
      <select aria-label="แผนที่ฟาร์ม" hidden></select>
      <small class="farm-spot-label" data-farm-spot-label hidden></small>
      <div id="nightcamp-map-picker" class="map-picker-menu" data-map-menu hidden>
        <input type="search" data-map-search aria-label="ค้นหาแผนที่ฟาร์ม" aria-controls="nightcamp-map-results"
          placeholder="พิมพ์ชื่อแมพ…" autocomplete="off" spellcheck="false">
        <div class="map-results" id="nightcamp-map-results" data-map-results role="group"
          aria-label="ผลการค้นหาแผนที่" hidden></div>
         <div class="map-picker-actions">
           <select data-map-sort aria-label="เรียงผลค้นหาแมพ">
             <option value="match">ตามคำค้น</option>
             <option value="level-asc">เลเวลน้อยก่อน</option>
             <option value="level-desc">เลเวลมากก่อน</option>
             <option value="exp-desc">EXP มากก่อน</option>
             <option value="exp-asc">EXP น้อยก่อน</option>
           </select>
           <button type="button" data-load-maps>โหลดแมพจากเกม</button>
         </div>
         <div class="utility-row farm-spot-actions">
           <button type="button" data-hide-farm-map>ลบแมพที่เลือก</button>
           <button type="button" data-restore-farm-maps hidden>คืนแมพที่ลบ</button>
         </div>
      </div>

      <div class="opt-group" data-opt-group-more>
        <button type="button" class="more-toggle" data-more-toggle aria-expanded="false"><span>เพิ่มเติม · หนีบอส</span><span class="more-caret" aria-hidden="true">+</span></button>
        <div class="more-body">
      <div class="boss-escape-group">
        <label class="cb-row boss-escape-toggle" title="เจอบอสเกิดตอนฟาร์ม: หยุด AUTO แล้ววาร์ปไปแมพสำรองที่เลือกไว้ในแชนแนลเดิม ฟาร์มต่อที่นั่น บอสหมดเวลาแล้วกลับจุดเดิม ไม่จอดค่าย"><input type="checkbox" data-boss-escape> <span>หนีบอสไปแมพสำรอง</span></label>
        <label class="boss-escape-map" data-boss-escape-map-row hidden title="แมพสำรองตอนหนีบอส ต้องวาร์ปได้และไม่เป็นดัน เลือกจากแมพที่เหมาะกับเลเวล EXP ขึ้น เหมาะสมกับเวลา ใช้แมพเดียวกันทุกจอ (เก็บในไฟล์กลางของโปรแกรม)"><span>แมพสำรองหนีบอส</span><input type="search" data-boss-escape-search placeholder="ค้นหาแมพสำรอง…" autocomplete="off" aria-label="ค้นหาแมพสำรอง"><select data-boss-escape-map aria-describedby="nightcamp-boss-suitability" aria-label="แมพสำรองหนีบอส"></select></label>
        <small class="boss-escape-suitability" id="nightcamp-boss-suitability" data-boss-suitability hidden></small>
      </div>
        </div>
      </div>
      <p class="main-tip" data-main-tip><strong>💡 ทิป:</strong> โปรแกรมสุ่มเกณฑ์ทุกอย่างนิดหน่อยในแต่ละรอบ (เช่น ขาย 85% อาจเริ่มที่ 80–90%) เพื่อให้จังหวะไม่ซ้ำเดิม ค่าที่ตั้งไว้ไม่เปลี่ยนครับ</p>
      </div>
      <div class="main-start">
        <div class="restart-alert" data-restart-alert hidden>
          <div class="restart-alert-text"><b data-restart-alert-title></b><span data-restart-alert-reason></span></div>
          <button type="button" data-restart-stop>หยุดเริ่มใหม่</button>
        </div>
        <button type="button" data-start>▶ เริ่มฟาร์ม</button>
      </div>
      <p role="status" data-status-text data-status-state="ready"><img data-status-monster-img alt="" width="18" height="18" hidden><span data-status-text-value>พร้อม</span></p>
      <div class="tab-panel" data-helper-panel="settings" hidden>
      <div class="settings-jump" role="group" aria-label="ไปยังหัวข้อตั้งค่า">
        <button type="button" data-settings-jump="potions">ยา & พัก</button>
        <button type="button" data-settings-jump="camp">ขาย & ซ่อม</button>
        <button type="button" data-settings-jump="mine" hidden>ขุดแร่</button>
        <button type="button" data-settings-jump="quest" hidden>เควส</button>
        <button type="button" data-settings-jump="voice">เสียงเตือน</button>
      </div>
      <section data-farm-settings>
      <div class="opt-group" data-settings-section="potions">
        <span class="section-title">ยา & การพัก</span>
          <div class="potion-row">
            <label>ยาแดง <select data-hp-potion>${ratioOptions(1)}</select></label>
            <label>ยาฟ้า <select data-sp-potion>${ratioOptions(1)}</select></label>
          </div>
          <div class="check-grid">
            <label class="cb-row"><input type="checkbox" data-auto-rest> นั่งพักเมื่อยาหมด</label>

          </div>
          <button type="button" class="more-toggle" data-more-toggle aria-expanded="false"><span>ยาเพิ่มเติม · ระหว่างทางและเติมยา</span><span class="more-caret" aria-hidden="true">+</span></button>
          <div class="more-body">
          <div class="cb-grid">
            <label class="cb-row cb-with-select grp-potion"><input type="checkbox" data-travel-heal> <span>ยาแดงระหว่างทาง</span> <select data-travel-heal-at>${travelHealAtOptions}</select></label>
            <label class="cb-row cb-with-select grp-potion"><input type="checkbox" data-low-warp> <span>วาร์ปเลือดน้อย</span> <select data-low-warp-at>${lowWarpAtOptions}</select></label>
            <label class="cb-row restock-toggle grp-potion"><input type="checkbox" data-restock> เติมยา</label>
            <span class="cb-filler" aria-hidden="true">เติมยาเมื่อยาหมดก่อนขาย</span>
          </div>

          <div class="shop-restock-row">
            <button type="button" data-go-shop title="วาร์ปกลับค่ายกลางป่า 20 เหรียญ แล้วเดินไปร้านลุงโกโก้">ไปร้าน</button>
            <button type="button" data-restock-edit hidden>ตั้งค่าเติมยา</button>
          </div>
          </div>
      </div>
      <div class="opt-group" data-skill-mode-group hidden>
        <button type="button" class="more-toggle" data-more-toggle aria-expanded="false"><span>โหมดสกิล · กำลังพัฒนา</span><span class="more-caret" aria-hidden="true">+</span></button>
        <div class="skill-mode-watermark" aria-hidden="true"><span>กำลังพัฒนา</span></div>
        <div class="more-body">
        <p class="tab-hint">กำลังพัฒนา · เปิดใช้ไม่ได้ชั่วคราวครับ ค่าเดิมที่ตั้งไว้ยังเก็บไว้ไม่หาย</p>
        <label class="cb-row"><input type="checkbox" data-skill-mode> เปิดโหมดสกิล</label>
        <p class="tab-hint">เปิดโหมดสกิลแล้วเกมจะตีธรรมดาอย่างเดียว (เราเก็บค่า AUTO เดิมในเกมไว้และคืนให้ตอนปิดโหมดหรือจบรอบ) แล้วเราจะกดสกิลเองตามลำดับและวินาทีที่ตั้งไว้เฉพาะตอน AUTO เปิดอยู่ · วินาทีต่อสกิล = ช่วงห่างขั้นต่ำของสกิลนั้น กด −/+ ทีละ 0.5 วิ (0 หรือ “อัตโนมัติ” = กดทันทีที่สกิลพร้อม) · ตัวเลขคูลดาวน์ใต้ชื่อสกิลคือเวลาคูลดาวน์ที่เห็นสดจากปุ่มในเกม</p>
        <div data-skill-rows></div>
        <label class="cb-row buff-row"><input type="checkbox" data-buff9> <span>ปุ่ม 9 ใส่อะไรก็ได้ตามที่ต้องการ</span> <select data-buff9-kind aria-label="ชนิดของช่อง 9"><option value="exp">บัฟคูณ EXP</option><option value="job">บัฟคูณ Job</option><option value="buff">บัฟอื่น</option><option value="food">อาหาร</option><option value="potion">ยา</option></select><span>ทุก</span> <input type="number" data-buff9-minutes min="1" max="240" step="1" inputmode="numeric"> <span>นาที</span></label>
        <label class="cb-row buff-row"><input type="checkbox" data-buff0> <span>ปุ่ม 0 ใส่อะไรก็ได้ตามที่ต้องการ</span> <select data-buff0-kind aria-label="ชนิดของช่อง 0"><option value="exp">บัฟคูณ EXP</option><option value="job">บัฟคูณ Job</option><option value="buff">บัฟอื่น</option><option value="food">อาหาร</option><option value="potion">ยา</option></select><span>ทุก</span> <input type="number" data-buff0-minutes min="1" max="240" step="1" inputmode="numeric"> <span>นาที</span></label>
        </div>
      </div>
      <div class="opt-group" data-settings-section="camp">
        <span class="section-title">ขาย & ซ่อม</span>
          <p class="tab-hint">ลากทั้งแถบของขั้นเพื่อสลับลำดับ · กดปุ่ม + / − ด้านขวาเพื่อเปิดค่าข้างใน (ทีละขั้น) · ขั้นขายวัสดุล็อกไว้ ย้ายไม่ได้</p>
          <div class="camp-flow" data-camp-flow><span class="camp-flow-arrow" data-camp-flow-arrow aria-hidden="true"></span>
            <div class="camp-endpoint camp-endpoint--start" aria-label="จุดเริ่ม">
              <div class="camp-endpoint-head"><span>กลับค่าย</span><button type="button" data-camp-start-caret aria-expanded="false" title="ดูเหตุที่ทำให้กลับค่าย" aria-label="ดูเหตุที่ทำให้กลับค่าย">+</button><button type="button" data-camp-reset title="เรียงขั้นกลับค่ายเป็นลำดับแรก ขายวัสดุ → ขายอุปกรณ์ → ฝากอุปกรณ์ → ฝากวัสดุ → ซ่อม">ค่าเริ่มต้น</button></div>
              <div class="camp-start-body"><ul class="camp-start-list">
                <li>กระเป๋าหนักถึงเกณฑ์ขาย <b data-camp-start-sellat></b></li>
                <li>ยาหมดหรือยาใกล้หมด</li>
                <li>เลือดต่ำตอนเปิดวาร์ปหนีตาย <b data-camp-start-lowwarpat></b></li>
                <li>ความทนต่ำ ต้องซ่อม <b data-camp-start-repairat></b></li>
                <li>เติมยาแบบคราฟ ต้องไปจุดคราฟ</li>
                <li>เควสสั่งให้วาร์ปไปค่าย</li>
                <li>ตัวละครล้ม ใช้ปุ่มกลับค่ายของเกม</li>
                <li>กดปุ่มไปร้าน หรือปุ่มทดสอบเอง</li>
              </ul></div>
            </div>
            <div class="camp-step camp-step--locked" data-camp-fixed="sellMaterials" data-camp-num="1">
              <div class="camp-step-head" title="ล็อกไว้ ย้ายลำดับไม่ได้">
                <span class="camp-step-title">ขายวัสดุ</span><span class="camp-step-state">ล็อกขั้นแรก</span><button type="button" class="camp-step-caret" data-camp-caret aria-expanded="false" title="เปิด/ปิดรายละเอียด" aria-label="เปิดรายละเอียด ขายวัสดุ">+</button>
              </div>
              <div class="camp-step-body">
                <span class="camp-step-note">ล็อกไว้เป็นขั้นแรก ย้ายลำดับไม่ได้ · ต้องเปิดร้านลุงโกโก้และอ่านยอดเงินก่อน จึงจะขายหรือฝากวัสดุแทนขายได้</span>
                <label class="camp-step-main" title="ขายวัสดุเมื่อกระเป๋าถึงเกณฑ์ที่ตั้งไว้"><input type="checkbox" data-sell> <span>ขายวัสดุเมื่อกระเป๋าถึง</span> <select data-sell-at>${sellAtOptions}</select></label>
                <label class="cb-row cb-with-select grp-shop" title="เงินสดในตัวถึงเกณฑ์นี้แล้วจะฝากวัสดุแทนขาย เพราะตายแล้วเสียเงินสด 1% ของเงินทั้งหมด · 0 หรือว่าง = ปิด ขายตามเดิม"><span>ฝากแทนขายเมื่อเงินสดถึง</span> <input type="number" data-sell-coin-limit min="0" step="1000" inputmode="numeric" placeholder="0 = ปิด"> <img class="head-coin" data-setting-coin src="${testIconUrl('head-coin.webp')}" width="15" height="15" alt="เหรียญ" title="เหรียญ" hidden onload="this.hidden=false" onerror="this.remove()"></label>
              </div>
            </div>
            <div class="camp-steps" data-camp-steps>
              <div class="camp-step" data-camp-step="sellEquip" draggable="true">
                <div class="camp-step-head" title="ลากทั้งแถบเพื่อสลับลำดับ หรือกดปุ่มลูกศรขึ้น–ลง"><span class="camp-step-title">ขายอุปกรณ์</span><button type="button" class="camp-step-move" data-camp-move="-1" title="เลื่อนขึ้น" aria-label="เลื่อน ขายอุปกรณ์ ขึ้น">↑</button><button type="button" class="camp-step-move" data-camp-move="1" title="เลื่อนลง" aria-label="เลื่อน ขายอุปกรณ์ ลง">↓</button><button type="button" class="camp-step-caret" data-camp-caret aria-expanded="false" title="เปิด/ปิดรายละเอียด" aria-label="เปิดรายละเอียด ขายอุปกรณ์">+</button></div>
                <div class="camp-step-body">
                  <label class="camp-step-main" title="ทุกครั้งที่กลับค่ายไปขายของหรือซื้อยา ตอนอยู่ร้านลุงโกโก้และติ๊กช่องนี้ไว้ จะขายอุปกรณ์ตามเกรดที่ติ๊ก ไม่รอให้กระเป๋าหนักถึงเกณฑ์"><input type="checkbox" data-sell-equip> ขายอุปกรณ์ทุกครั้งที่กลับค่าย</label>
                  <div class="camp-step-detail">
                    <span data-sell-equip-grades></span>
                    <label class="cb-row grp-sell-equip" title="เปิดปุ่มเก็บชิ้นดีสุดของแต่ละอย่างในจอขายหลายชิ้น"><input type="checkbox" data-sell-equip-keepbest checked> เก็บชิ้นดีสุดของแต่ละอย่าง</label>
                    <label class="cb-row grp-sell-equip" title="เปิดปุ่มรวมชิ้นที่ตีบวกแล้วในจอขายหลายชิ้น"><input type="checkbox" data-sell-equip-enhanced> รวมชิ้นที่ตีบวกแล้ว</label>
                  </div>
                </div>
              </div>
              <div class="camp-step" data-camp-step="depositEquip" draggable="true">
                <div class="camp-step-head" title="ลากทั้งแถบเพื่อสลับลำดับ หรือกดปุ่มลูกศรขึ้น–ลง"><span class="camp-step-title">ฝากอุปกรณ์</span><button type="button" class="camp-step-move" data-camp-move="-1" title="เลื่อนขึ้น" aria-label="เลื่อน ฝากอุปกรณ์ ขึ้น">↑</button><button type="button" class="camp-step-move" data-camp-move="1" title="เลื่อนลง" aria-label="เลื่อน ฝากอุปกรณ์ ลง">↓</button><button type="button" class="camp-step-caret" data-camp-caret aria-expanded="false" title="เปิด/ปิดรายละเอียด" aria-label="เปิดรายละเอียด ฝากอุปกรณ์">+</button></div>
                <div class="camp-step-body">
                  <label class="camp-step-main" title="ทุกครั้งที่กลับค่ายไปขายของหรือซื้อยา ตอนอยู่ร้านลุงโกโก้และติ๊กช่องนี้ไว้ จะฝากอุปกรณ์ในกระเป๋า (ไม่รวมที่สวมอยู่) เข้าคลัง ไม่รอให้กระเป๋าหนักถึงเกณฑ์"><input type="checkbox" data-deposit-equip> ฝากอุปกรณ์ไม่ได้สวมทุกครั้งที่กลับค่าย</label>
                </div>
              </div>
              <div class="camp-step" data-camp-step="depositMaterials" draggable="true">
                <div class="camp-step-head" title="ลากทั้งแถบเพื่อสลับลำดับ หรือกดปุ่มลูกศรขึ้น–ลง"><span class="camp-step-title">ฝากวัสดุ</span><button type="button" class="camp-step-move" data-camp-move="-1" title="เลื่อนขึ้น" aria-label="เลื่อน ฝากวัสดุ ขึ้น">↑</button><button type="button" class="camp-step-move" data-camp-move="1" title="เลื่อนลง" aria-label="เลื่อน ฝากวัสดุ ลง">↓</button><button type="button" class="camp-step-caret" data-camp-caret aria-expanded="false" title="เปิด/ปิดรายละเอียด" aria-label="เปิดรายละเอียด ฝากวัสดุ">+</button></div>
                <div class="camp-step-body">
                  <label class="camp-step-main" title="ติ๊กไว้แล้ว ตอนอยู่ร้านลุงโกโก้จะฝากวัสดุเมื่อยังหนักถึงเกณฑ์ขาย หรือเงินสดถึงเกณฑ์ฝากแทนขาย · ไม่ติ๊กจะไม่ฝากวัสดุเลย"><input type="checkbox" data-deposit-materials> ฝากวัสดุเมื่อยังหนักถึงเกณฑ์</label>
                </div>
              </div>
              <div class="camp-step" data-camp-step="repair" draggable="true">
                <div class="camp-step-head" title="ลากทั้งแถบเพื่อสลับลำดับ หรือกดปุ่มลูกศรขึ้น–ลง"><span class="camp-step-title">ซ่อม</span><button type="button" class="camp-step-move" data-camp-move="-1" title="เลื่อนขึ้น" aria-label="เลื่อน ซ่อม ขึ้น">↑</button><button type="button" class="camp-step-move" data-camp-move="1" title="เลื่อนลง" aria-label="เลื่อน ซ่อม ลง">↓</button><button type="button" class="camp-step-caret" data-camp-caret aria-expanded="false" title="เปิด/ปิดรายละเอียด" aria-label="เปิดรายละเอียด ซ่อม">+</button></div>
                <div class="camp-step-body">
                  <label class="camp-step-main" title="ซ่อมเมื่อความทนของอาวุธเหลือถึงเปอร์เซ็นต์ที่ตั้งไว้"><input type="checkbox" data-auto-repair> ซ่อมเมื่ออาวุธเหลือ <select data-repair-at>${repairAtOptions}</select></label>
                  <label class="camp-step-main" title="ติ๊กแล้วทุกครั้งที่กลับค่ายจะเดินไปซ่อมทันที ไม่รอความทนต่ำกว่าที่ตั้งไว้ · ไม่มีอะไรต้องซ่อมจะข้ามเอง"><input type="checkbox" data-repair-every> ซ่อมทุกครั้งที่กลับค่าย</label>
                </div>
              </div>
            </div>
            <div class="camp-endpoint" aria-label="จุดจบ"><span>กลับไปฟาร์ม</span><button type="button" data-camp-test title="ลองรันงานกลับค่ายตามลำดับที่ลากเรียงไว้: ขายวัสดุขั้นแรก แล้วขั้นที่เหลือตามลำดับจิ๊กซอ">ทดสอบ</button></div>
            <div class="camp-path" data-camp-path>
              <span class="camp-path-label">เส้นทางปัจจุบัน</span>
              <span class="camp-path-chips" data-camp-path-chips></span>
            </div>
          </div>
      </div>
      </section>
      <section data-mine-settings hidden>
      <div class="opt-group" data-settings-section="mine">
        <span class="section-title">ขุดแร่</span>
        <div class="cb-grid">
          <label>แร่ที่ต้องการขุด <select data-ore></select></label>
          <label>จุดขุด <select data-mine-map></select></label>
        </div>
        <div class="ore-info">
          <span class="ore-icon" data-ore-icon aria-hidden="true"></span>
          <div><span data-ore-details></span>
            <a href="https://play.nightcamp.app/wiki/life.html#mine" target="_blank" rel="noopener">คู่มือขุดแร่</a>
          </div>
        </div>
        <div class="cb-grid">
          <label class="cb-row"><input type="checkbox" data-warp> ใช้วาร์ปด้วยเหรียญเกม</label>
          <label class="cb-row"><input type="checkbox" data-hop> เปลี่ยนแชนแนลเมื่อหาแร่ไม่เจอ</label>
        </div>
        <label>เมื่อกระเป๋าถึง 70%
          <select data-mine-materials>
            <option value="keep">เก็บวัสดุไว้</option>
            <option value="sell">ขายวัสดุทั้งหมด</option>
          </select>
        </label>
        <button type="button" data-record hidden>จำรูปสายแร่</button>
        <small data-known-spots>ยังไม่มีจุดแร่ที่จำไว้</small>
      </div>
      </section>
      <section data-quest-settings hidden>
      <div class="opt-group" data-settings-section="quest">
        <span class="section-title">เควส</span>
        <p>ใช้ Quest AUTO ของเกม เมื่อเควสให้แจกแต้มจะรีเซ็ต แล้วลง STR ก่อน AGI</p>
      </div>
      </section>
      <div class="opt-group voice-alert-group" data-settings-section="voice">
        <span class="section-title">เสียงเตือน</span>
        <label class="cb-row"><input type="checkbox" data-stop-voice> เปิดเสียงเตือนเมื่อบอทหยุดเอง</label>
        <p data-voice-feedback role="status" hidden></p>
        <div class="utility-row">
          <button type="button" data-voice-preview>ทดสอบเสียง</button>
        </div>
      </div>
      </div>

      <div class="tab-panel" data-helper-panel="test" hidden>
        <span class="section-title">ทดสอบการทำงาน</span>
        <p class="tab-hint">ทดสอบการทำงานจริง 1 ครั้ง · ใช้เหรียญ/เวลาในเกมตามปกติ</p>
        <div class="test-group">
          <span class="test-group-title">ทดสอบในเกม</span>
          <div class="test-actions">
          <button type="button" data-test-sell title="ทดสอบทำตามที่ติ๊กไว้ที่ร้านทันที 1 ครั้ง: ขายวัสดุเมื่อติ๊กขายวัสดุ, ฝากวัสดุเมื่อน้ำหนักถึงเกณฑ์, ขาย/ฝากอุปกรณ์ตามที่ติ๊ก"><img class="test-btn-icon" src="${testIconUrl('status-shop.png')}" width="18" height="18" alt="" hidden onload="this.hidden=false" onerror="this.remove()">กลับร้านตามที่ติ๊ก</button>
          <button type="button" data-test-sell-equip title="ทดสอบขายอุปกรณ์ตามเกรดที่ติ๊กไว้ทันที 1 ครั้ง (ยืนใกล้ร้านลุงโกโก้)"><img class="test-btn-icon" src="${testIconUrl('status-shop.png')}" width="18" height="18" alt="" hidden onload="this.hidden=false" onerror="this.remove()">ขายอุปกรณ์</button>
          <button type="button" data-test-deposit-equip title="ทดสอบฝากอุปกรณ์ที่ไม่ได้สวมเข้าคลังทันที 1 ครั้ง (“ฝากทั้งหมด” ฝากเฉพาะของในกระเป๋า เกมไม่แตะชิ้นที่สวมอยู่)"><img class="test-btn-icon" src="${testIconUrl('status-shop.png')}" width="18" height="18" alt="" hidden onload="this.hidden=false" onerror="this.remove()">ฝากอุปกรณ์</button>
          <button type="button" data-test-repair title="ทดสอบซ่อมอาวุธทันที 1 ครั้ง"><img class="test-btn-icon" src="${testIconUrl('status-repair.png')}" width="18" height="18" alt="" hidden onload="this.hidden=false" onerror="this.remove()">ซ่อมอาวุธ</button>
          <button type="button" data-test-warp title="ทดสอบวาร์ปไปค่ายกลางป่า 1 ครั้ง">วาร์ป</button>
          <button type="button" data-test-restock title="ทดสอบเติมยาที่ค่าย 1 ครั้ง">เติมยา</button>
          <button type="button" data-test-mine title="ทดสอบขุดแร่ 1 รอบ"><img class="test-btn-icon" src="${testIconUrl('status-ore.webp')}" width="18" height="18" alt="" hidden onload="this.hidden=false" onerror="this.remove()">ขุดแร่</button>
          <button type="button" data-test-quest title="ทดสอบ Quest อัตโนมัติของเกม">เควสอัตโนมัติ</button>
          </div>
        </div>
        <div class="test-group">
          <span class="test-group-title">จัดการหน้าจอ</span>
          <div class="test-actions">
            <button type="button" data-test-snapshot class="is-secondary" title="ถ่ายจอของจอนี้ตอนนี้ เก็บไว้ศึกษาในโฟลเดอร์ logs ของโปรแกรม พร้อมจด log">ถ่ายจอ</button>
            <button type="button" data-test-close-news class="is-secondary" title="ทดสอบปิดหน้าต่างที่ค้างของจอนี้เท่านั้น: ข่าวสาร, ขายหลายชิ้น/กระเป๋า/สวมใส่, สรุปฟาร์ม, แผนที่, Crafting/Repair, Life Skill, AUTO. ไม่วาร์ป ไม่ขายของ. หน้าร้าน/คลังให้ใช้ปุ่มปิดร้านและคลังแยกต่างหาก">ปิดจอที่ค้าง</button>
            <button type="button" data-test-close-shop class="is-secondary" title="ทดสอบปิดหน้าร้านและหน้าต่างคลังของจอนี้เท่านั้น (shop/shopbag/store). ไม่ขายของ ไม่ฝากของ">ปิดร้านและคลัง</button>
          </div>
        </div>
        <div class="test-group">
          <span class="test-group-title">ส่งข้อความและบันทึก</span>
          <div class="test-actions">
            <button type="button" data-test-discord title="ส่ง DM ทดสอบด้วยค่าที่บันทึกไว้">ส่ง Discord</button>
          </div>
          <label class="discord-mute"><input type="checkbox" data-no-discord> ไม่ส่งข้อความ Discord</label>
          <small>สถานะล่าสุด</small>
          <p role="status" data-test-status>พร้อม</p>
          <small>บันทึกทดสอบ (ล่าสุด 5 รายการ)</small>
          <ul class="test-log" data-test-log></ul>
          <div class="copy-row">
            <button type="button" data-test-copy title="คัดลอกสถานะและบันทึกทดสอบทั้งหมด">คัดลอกบันทึก</button>
            <button type="button" data-test-debug title="คัดลอกข้อมูลดีบัก (zone/weight/auto/level + log)">คัดลอกข้อมูลดีบัก</button>
            <button type="button" data-test-send-log title="ส่งบันทึกเหตุการณ์ล่าสุดของ MR.Camp ลงไฟล์ logs/slots.log (ใช้ได้ในโหมด Night)">ส่ง log ล่าสุด</button>
          </div>
        </div>
      </div>
      <div class="tab-panel" data-helper-panel="history" hidden>
        <span class="section-title">ประวัติฟาร์ม</span>
        <div class="history-views" role="group" aria-label="เลือกประวัติที่ต้องการดู">
          <button type="button" data-history-activity aria-pressed="true">สถานะฟาร์ม</button>
          <button type="button" data-history-loot aria-pressed="false">รูนและการ์ด</button>
          <button type="button" data-history-summary aria-pressed="false">สรุป 7 วัน</button>
        </div>
        <section data-history-summary-view hidden>
          <p data-summary-current>ยังไม่ได้เปิด AUTO</p>
          <table class="farm-summary-table">
            <thead><tr><th>วัน</th><th>ฟาร์ม</th><th>EXP</th><th>เหรียญสุทธิ</th><th>มอน</th><th>ตาย</th><th>ของหายาก</th></tr></thead>
            <tbody data-summary-body></tbody>
          </table>
          <p class="tab-hint">EXP เป็น % ของเลเวลที่เริ่มรอบ · เหรียญสุทธิ = ได้ − ใช้ · ของหายาก = รูนและการ์ดที่เก็บได้ · เก็บในเครื่องนี้</p>
        </section>
        <section data-history-activity-view>
          <p data-history-empty>ยังไม่มีประวัติการฟาร์ม</p>
          <ul class="farm-history" data-history-list hidden></ul>
        </section>
        <section data-history-loot-view hidden>
          <p data-loot-empty>ยังไม่ได้รับรูนหรือการ์ดระหว่างฟาร์ม</p>
          <ul class="farm-history farm-loot" data-loot-list hidden></ul>
        </section>
      </div>
      </div>
    </details>
    <dialog aria-labelledby="restock-title" data-restock-dialog>
      <form data-restock-form>
        <h2 id="restock-title">ตั้งค่าเติมยาอัตโนมัติ</h2>
        <label>วิธีเติมยา <select data-restock-method><option value="brew">แลกยา</option><option value="buy">ซื้อยาจากลุงโกโก้</option></select></label>
        <section data-brew-settings>
        <label>เติมก่อนขายเมื่อเหลือต่ำกว่า (ขวด)
          <input data-minimum-potions-before-sale type="number" min="0" step="1" required
            aria-describedby="restock-before-sale-help">
        </label>
        <small id="restock-before-sale-help">ใช้กับขนาดยาแดงและยาฟ้าที่เลือก ตั้ง 0 เพื่อข้ามการเติมก่อนขาย</small>
        ${potionSettingsOrder.map(index => `
          <fieldset data-restock-potion="${index}">
            <legend>${farmPotions[index]}</legend>
            <label>ขนาดยา <select name="size">${potionSizeOptions}</select></label>
            <label>กลับเมื่อเหลือไม่เกิน <input name="threshold" type="number" min="0" step="1" required></label>
            <label>ขวดต่อครั้ง <select name="quantity">${brewAmounts.map(amount => `<option>${amount}</option>`).join('')}</select></label>
            <label>จำนวนครั้งที่แลก <input name="times" type="number" min="1" step="1" required></label>
          </fieldset>`).join('')}
        </section>
        <section data-purchase-settings hidden>
          ${potionSettingsOrder.map(index => `
            <fieldset data-purchase-potion="${index}">
              <legend>${farmPotions[index]} (${index === 0 ? 'HP' : 'SP'})</legend>
              <label>ขนาดยา <select name="size">${potionSizeOptions}</select></label>
              <label>กลับเมื่อเหลือไม่เกิน <input name="threshold" type="number" min="0" step="1" required></label>
              <label>ซื้อครั้งละ (ขวด) <input name="quantity" type="number" min="1" max="${shopQuantityLimit}" step="1" required></label>
            </fieldset>`).join('')}
        </section>
        <p role="alert" data-restock-error hidden></p>
        <div class="restock-actions">
          <button type="button" data-restock-cancel class="restock-cancel">ยกเลิก</button>
          <button type="submit">ตกลง</button>
        </div>
      </form>
    </dialog>
  `;

  const disclosure = root.querySelector('details');
  const helperPhrase = root.querySelector('[data-helper-phrase]');
  disclosure.addEventListener('toggle', () => {
    if (disclosure.open && helperPhrase) helperPhrase.textContent = pickHelperPhrase();
  });
  const summary = root.querySelector('summary');
  const minimizeButton = root.querySelector('[data-minimize]');
  const MINIMIZED_KEY = 'nightcamp-helper-minimized-v1';
  let minimized = false;
  try { minimized = localStorage.getItem(MINIMIZED_KEY) === '1'; } catch {}
  function applyMinimized() {
    disclosure.classList.toggle('is-minimized', minimized);
    if (minimizeButton) minimizeButton.textContent = minimized ? '+' : '−';
    if (minimizeButton) minimizeButton.title = minimized ? 'ขยายแผง' : 'ย่อแผง';
  }
  if (minimized) applyMinimized();
  if (minimizeButton) {
    minimizeButton.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (panel.classList.contains('dock-apart')) { setDockHidden(true); return; }
      minimized = !minimized;
      try { localStorage.setItem(MINIMIZED_KEY, minimized ? '1' : '0'); } catch {}
      applyMinimized();
    });
  }
  // When minimized, clicking the floating button expands the panel again.
  summary.addEventListener('click', (event) => {
    if (!minimized) return;
    event.preventDefault();
    event.stopPropagation();
    minimized = false;
    try { localStorage.setItem(MINIMIZED_KEY, '0'); } catch {}
    applyMinimized();
    disclosure.open = true;
  }, true);
  // Keep tooltip in sync with minimized state.
  const origApply = applyMinimized;
  applyMinimized = function () {
    origApply();
    summary.title = minimized
      ? 'MR.Camp (ย่อ) — คลิกเพื่อขยาย'
      : (run ? 'MR.Camp · ทำงานอยู่ — คลิกเพื่อเปิด · ลากเพื่อย้าย'
             : 'MR.Camp — คลิกเพื่อเปิด · ลากเพื่อย้าย');
  };
  applyMinimized();
  const historyPanel = root.querySelector('[data-helper-panel="history"]');
  const historyList = root.querySelector('[data-history-list]');
  const historyEmpty = root.querySelector('[data-history-empty]');
  const historyActivityButton = root.querySelector('[data-history-activity]');
  const historyLootButton = root.querySelector('[data-history-loot]');
  const historySummaryButton = root.querySelector('[data-history-summary]');
  const historyActivityView = root.querySelector('[data-history-activity-view]');
  const historyLootView = root.querySelector('[data-history-loot-view]');
  const historySummaryView = root.querySelector('[data-history-summary-view]');
  const summaryBody = root.querySelector('[data-summary-body]');
  const summaryCurrent = root.querySelector('[data-summary-current]');
  const lootList = root.querySelector('[data-loot-list]');
  const lootEmpty = root.querySelector('[data-loot-empty]');
  const stopVoiceToggle = root.querySelector('[data-stop-voice]');
  const noDiscordToggle = root.querySelector('[data-no-discord]');
  const voiceFeedback = root.querySelector('[data-voice-feedback]');
  stopVoiceToggle.checked = preferences.stopVoice !== false;
  noDiscordToggle.checked = noDiscordNotify;
  const modeSelect = root.querySelector('[data-mode]');
  const farmSettings = root.querySelector('[data-farm-settings]');
  const mineSettings = root.querySelector('[data-mine-settings]');
  const questSettings = root.querySelector('[data-quest-settings]');
  const miningMaterials = root.querySelector('[data-mine-materials]');
  const oreSelect = root.querySelector('[data-ore]');
  const oreIcon = root.querySelector('[data-ore-icon]');
  const oreDetails = root.querySelector('[data-ore-details]');
  const mineMapSelect = root.querySelector('[data-mine-map]');
  const warpToggle = root.querySelector('[data-warp]');
  const hopToggle = root.querySelector('[data-hop]');
  const recordButton = root.querySelector('[data-record]');
  const knownSpotsLabel = root.querySelector('[data-known-spots]');
  const mapSelect = root.querySelector('select[aria-label="แผนที่ฟาร์ม"]');
  const mapPicker = root.querySelector('[data-map-picker]');
  const mapMenu = root.querySelector('[data-map-menu]');
  const mapSearch = root.querySelector('[data-map-search]');
  const mapSort = root.querySelector('[data-map-sort]');
  const mapResults = root.querySelector('[data-map-results]');
  const toggleFarmSpotButton = root.querySelector('[data-toggle-farm-spot]');
  const clearFarmSpotButton = root.querySelector('[data-clear-farm-spot]');
  const farmSpotLabel = root.querySelector('[data-farm-spot-label]');
  const hideFarmMapButton = root.querySelector('[data-hide-farm-map]');
  const restoreFarmMapsButton = root.querySelector('[data-restore-farm-maps]');
  const farmWarpToggle = root.querySelector('[data-farm-warp]');
  const hpPotionSelect = root.querySelector('[data-hp-potion]');
  const spPotionSelect = root.querySelector('[data-sp-potion]');
  const autoRestToggle = root.querySelector('[data-auto-rest]');
  const sellToggle = root.querySelector('[data-sell]');
  const depositEquipToggle = root.querySelector('[data-deposit-equip]');
  const depositMaterialsToggle = root.querySelector('[data-deposit-materials]');
  const sellEquipToggle = root.querySelector('[data-sell-equip]');
  const sellEquipKeepBestToggle = root.querySelector('[data-sell-equip-keepbest]');
  const sellEquipEnhancedToggle = root.querySelector('[data-sell-equip-enhanced]');
  const sellEquipGradesBox = root.querySelector('[data-sell-equip-grades]');
  const sellEquipGrades = [1, 2, 3, 4].map(grade => {
    const label = document.createElement('label');
    label.className = 'grade-chip';
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.dataset.sellEquipGrade = String(grade);
    box.checked = grade === 1;
    label.append(box, document.createTextNode(' เกรด ' + grade));
    sellEquipGradesBox?.append(label);
    return box;
  });
  const sellEquipGradeInputs = [...sellEquipGrades];
  const sellAtSelect = root.querySelector('[data-sell-at]');
  const sellCoinLimitInput = root.querySelector('[data-sell-coin-limit]');
  const campStepsBox = root.querySelector('[data-camp-steps]');
  const campStepEls = campStepsBox
    ? [...campStepsBox.querySelectorAll('[data-camp-step]')]
    : [];
  const campAllStepEls = () => [...root.querySelectorAll('[data-camp-fixed], [data-camp-step]')];
  const campPathChips = root.querySelector('[data-camp-path-chips]');
  // ชิปเส้นทาง + บล็อกขั้น: สถานะงานจริง (is-running กำลังทำ · is-done เสร็จ · is-skipped ข้ามเพราะไม่มีของ/ไม่ลด)
  let campRunState = {};
  const setCampRunStep = id => {
    for (const key of Object.keys(campRunState)) {
      if (campRunState[key] === 'running' && key !== id) delete campRunState[key];
    }
    if (id) campRunState[id] = 'running';
    refreshCampPath();
  };
  const doneCampRunStep = id => {
    if (campRunState[id] === 'running') campRunState[id] = 'done';
    refreshCampPath();
  };
  const skippedCampRunStep = id => {
    if (campRunState[id] === 'running') campRunState[id] = 'skipped';
    refreshCampPath();
  };
  const clearCampRunPath = () => { campRunState = {}; refreshCampPath(); };
  const refreshCampMoveButtons = () => {
    if (!campStepsBox) return;
    const steps = [...campStepsBox.querySelectorAll('[data-camp-step]')];
    steps.forEach((el, index) => {
      const up = el.querySelector('[data-camp-move="-1"]');
      const down = el.querySelector('[data-camp-move="1"]');
      if (up) up.disabled = index === 0;
      if (down) down.disabled = index === steps.length - 1;
    });
  };
  const refreshCampNumbers = () => {
    const all = campAllStepEls();
    all.forEach((el, index) => { el.dataset.campNum = String(index + 1); });
    refreshCampMoveButtons();
    refreshCampPath();
    refreshCampLine();
  };
  // วัดระยะเส้นจริงจากกลางกล่องเริ่ม "กลับค่าย" ถึงขอบบนกล่องจบ "กลับไปฟาร์ม" ตั้ง --camp-line-h ให้เส้นและลูกศรวิ่งตรงเป๊ะทุกความสูง
  const refreshCampLine = () => {
    const flow = root.querySelector('[data-camp-flow]');
    if (!flow) return;
    const startEl = flow.querySelector('.camp-endpoint--start');
    const endEl = flow.querySelector('.camp-endpoint:not(.camp-endpoint--start)');
    if (!startEl || !endEl) return;
    if (!startEl.offsetParent && !flow.offsetParent) return;
    const flowRect = flow.getBoundingClientRect();
    if (!flowRect.height) return;
    const startMid = startEl.getBoundingClientRect().top + startEl.offsetHeight / 2 - flowRect.top;
    const endTop = endEl.getBoundingClientRect().top - flowRect.top;
    const lineH = Math.max(0, Math.round(endTop - startMid));
    flow.style.setProperty('--camp-line-top', Math.round(startMid) + 'px');
    flow.style.setProperty('--camp-line-h', lineH + 'px');
    for (const step of flow.querySelectorAll('[data-camp-step], [data-camp-fixed]')) {
      const stepRel = step.getBoundingClientRect().top + 18 - flowRect.top;
      // ตั้งจังหวะแสงวงกลมให้สว่างเฉพาะตอนหัวลูกศรแตะศูนย์กลางวงนี้พอดี: ลูกศรใช้ ease-in-out (cubic-bezier .42,0,.58,1) 82% ของรอบ ระยะสัดส่วนจึงต้องแปลงกลับเป็นเวลา (หา t ที่ bezier-y = สัดส่วนระยะ) แล้ว delay ติดลบเลื่อนเฟรมสว่าง (0%) ไปเวลานั้น
      const frac = lineH > 0 ? Math.max(0, Math.min(1, (stepRel - startMid) / lineH)) : 0;
      let bt = frac;
      for (let iter = 0; iter < 5; iter++) {
        const u = 1 - bt;
        const bx = 3 * u * u * bt * 0.42 + 3 * u * bt * bt * 0.58 + bt * bt * bt;
        const dbx = 3 * u * u * 0.42 + 6 * u * bt * (0.58 - 0.42) + 3 * bt * bt * (1 - 0.58);
        bt -= (bx - frac) / (dbx || 0.001);
      }
      // delay ต้องเป็น (เวลาแตะ - 3.2s) ไม่ใช่ -เวลาแตะ: เฟรมสว่าง 0% จึงเกิดตรงเวลาที่หัวลูกศรแตะศูนย์กลางวงนี้ แล้ววนซ้ำตรงทุก 3.2s
      step.style.setProperty('--camp-glow-delay', (Math.max(0, Math.min(1, bt)) * 0.82 * 3.2 - 3.2).toFixed(3) + 's');
    }
  };
  const refreshCampPath = () => {
    if (!campPathChips) return;
    const all = campAllStepEls();
    const names = all.map(el => {
      const id = el.dataset.campFixed || el.dataset.campStep || '';
      const run = id ? campRunState[id] : '';
      return { el, id, run,
        name: el.querySelector('.camp-step-title')?.textContent.trim() || id };
    });
    // reuse chip elements (don't wipeChild -> status class stays) · ลำดับงานจริง = campOrder + ล็อกแรก
    const byId = new Map([...campPathChips.querySelectorAll('[data-camp-chip]')]
      .map(chip => [chip.dataset.campChip, chip]));
    const frag = document.createDocumentFragment();
    names.forEach(({ el, id, run, name }, index) => {
      if (index > 0) {
        const arrow = document.createElement('span');
        arrow.className = 'camp-path-arrow';
        arrow.textContent = '→';
        frag.append(arrow);
      }
      let chip = byId.get(id);
      if (!chip) {
        chip = document.createElement('span');
        chip.dataset.campChip = id;
      }
      chip.className = 'camp-path-chip' +
        (index === 0 ? ' is-first' : '') +
        (el.classList.contains('is-open') ? ' is-open' : '') +
        (run === 'running' ? ' is-running' : run === 'done' ? ' is-done' : run === 'skipped' ? ' is-skipped' : '');
      chip.textContent = name;
      frag.append(chip);
    });
    campPathChips.replaceChildren(frag);
  };
  const setCampStepOpen = (stepEl, open) => {
    stepEl.classList.toggle('is-open', open);
    const caret = stepEl.querySelector('[data-camp-caret]');
    if (caret) {
      caret.setAttribute('aria-expanded', String(open));
      caret.textContent = open ? '−' : '+';
    }
  };
  // เปิดได้ทีละขั้น: กดปุ่ม + / − ของขั้นนั้นกางขั้นนั้นและปิดขั้นอื่นทั้งหมด (กดหัวข้อไม่เปิด ใช้ลากสลับลำดับ)
  for (const el of campAllStepEls()) {
    el.querySelector('[data-camp-caret]')?.addEventListener('click', () => {
      const willOpen = !el.classList.contains('is-open');
      for (const other of campAllStepEls()) setCampStepOpen(other, false);
      if (willOpen) setCampStepOpen(el, true);
      refreshCampPath();
      refreshCampLine();
    });
  }
  // Night Mode: หยุดเฉพาะการอัปเดตหน้าต่างถี่ของตัวช่วย ไม่หยุดงานฟาร์มและการอ่านเกมของขั้นงาน
  setInterval(() => { if (!globalThis.__NIGHTCAMP_HELPER_NIGHT_MODE__) refreshCampLine(); }, 400);
  // ไม่รอโหมดฟาร์มและไม่รอเปิดรายการแมพ: เห็นเลเวลบน HUD แล้วคำนวณ %EXP จากสูตรเกมทันทีที่เลเวลเปลี่ยน
  // refreshMapCatalog ใช้เฉพาะเลเวล HUD กับ map id ที่บันทึกไว้ ไม่เปิดแผนที่ในเกมและไม่เรียก loadMaps ถ้ามี map id แล้ว
  setInterval(() => { refreshMapCatalog(); }, 1000);
  const applyCampOrder = () => {
    if (!campStepsBox) return;
    const byId = new Map(campStepEls.map(el => [el.dataset.campStep, el]));
    for (const id of campOrder) {
      const el = byId.get(id);
      if (el) campStepsBox.append(el);
    }
    refreshCampNumbers();
  };
  applyCampOrder();
  const moveCampStep = (el, direction) => {
    if (!campStepsBox || !el) return;
    const steps = [...campStepsBox.querySelectorAll('[data-camp-step]')];
    const from = steps.indexOf(el);
    const to = from + direction;
    if (from < 0 || to < 0 || to >= steps.length) return;
    if (direction < 0) steps[to].before(el);
    else steps[to].after(el);
    campOrder = campStepOrder([...campStepsBox.querySelectorAll('[data-camp-step]')].map(node => node.dataset.campStep));
    refreshCampNumbers();
    saveSettings();
    const sameDir = el.querySelector(`[data-camp-move="${direction}"]`);
    const otherDir = el.querySelector(`[data-camp-move="${-direction}"]`);
    (sameDir && !sameDir.disabled ? sameDir : otherDir)?.focus();
  };
  // ตัวเลขในรายการกลับค่าย = ค่าที่ผู้เล่นตั้ง (ไม่รวมการสุ่ม ±5% ตอนเริ่มรอบ)
  const campStartNumbers = {
    sellat: root.querySelector('[data-camp-start-sellat]'),
    repairat: root.querySelector('[data-camp-start-repairat]'),
    lowwarpat: root.querySelector('[data-camp-start-lowwarpat]'),
  };
  const refreshCampStartNumbers = () => {
    if (campStartNumbers.sellat) campStartNumbers.sellat.textContent = Math.round(sellAt * 100) + '%';
    if (campStartNumbers.repairat) campStartNumbers.repairat.textContent = repairAt + '%';
    if (campStartNumbers.lowwarpat) campStartNumbers.lowwarpat.textContent =
      Math.round(lowWarpAt * 100) + '% ' + (lowWarpEnabled ? '(เปิด)' : '(ปิด)');
  };
  refreshCampStartNumbers();
  const campStart = root.querySelector('.camp-endpoint--start');
  const campStartCaret = campStart?.querySelector('[data-camp-start-caret]');
  campStartCaret?.addEventListener('click', () => {
    const open = campStart.classList.toggle('is-open');
    campStartCaret.setAttribute('aria-expanded', String(open));
    campStartCaret.textContent = open ? '−' : '+';
  });
  root.querySelector('[data-camp-reset]')?.addEventListener('click', () => {
    campOrder = campStepOrder(campStepIds);
    applyCampOrder();
    saveSettings();
  });
  const autoRepairToggle = root.querySelector('[data-auto-repair]');
  const repairEveryToggle = root.querySelector('[data-repair-every]');
  const repairAtSelect = root.querySelector('[data-repair-at]');
  const travelHealToggle = root.querySelector('[data-travel-heal]');
  const travelHealAtSelect = root.querySelector('[data-travel-heal-at]');
  const lowWarpToggle = root.querySelector('[data-low-warp]');
  const bossEscapeToggle = root.querySelector('[data-boss-escape]');
  const bossEscapeMapRow = root.querySelector('[data-boss-escape-map-row]');
  const syncBossEscapeMapRow = () => {
    if (bossEscapeMapRow) bossEscapeMapRow.hidden = !bossEscapeToggle.checked;
  };
  const bossEscapeMapSelect = root.querySelector('[data-boss-escape-map]');
  const bossEscapeMapSearch = root.querySelector('[data-boss-escape-search]');
  // ค่ากลางจาก main: ใช้เฉพาะตอนช่องเลือกของจอนั้นว่าง (ประกาศตรงนี้เพราะ fillBossEscapeMaps เรียกตั้งแต่เปิดจอ)
  let bossEscapeMap = '';
  const bossEscapeSuitability = root.querySelector('[data-boss-suitability]');
  const lowWarpAtSelect = root.querySelector('[data-low-warp-at]');
  const autoRestartToggle = root.querySelector('[data-auto-restart]');
  const skillModeToggle = root.querySelector('[data-skill-mode]');
  const skillRowsBox = root.querySelector('[data-skill-rows]');
  const buff9Toggle = root.querySelector('[data-buff9]');
  const buff9KindSelect = root.querySelector('[data-buff9-kind]');
  const buff9MinutesInput = root.querySelector('[data-buff9-minutes]');
  const buff0Toggle = root.querySelector('[data-buff0]');
  const buff0KindSelect = root.querySelector('[data-buff0-kind]');
  const buff0MinutesInput = root.querySelector('[data-buff0-minutes]');
  // ล็อกโหมดสกิลจากธงตัวเดียว: ลายน้ำ (คลาส is-locked) + ปิดทุกตัวควบคุมในกลุ่ม · ปลดล็อกเปลี่ยนธงเดียวทุกอย่างคืนเอง
  const skillModeGroup = root.querySelector('[data-skill-mode-group]');
  if (skillModeGroup) {
    skillModeGroup.classList.toggle('is-locked', skillModeLocked);
    skillModeGroup.hidden = skillModeLocked;
  }
  for (const el of [skillModeToggle, buff9Toggle, buff9KindSelect, buff9MinutesInput, buff0Toggle, buff0KindSelect, buff0MinutesInput]) {
    if (el) el.disabled = skillModeLocked;
  }
  // ปุ่มสกิลจริงในเกม: รูป/ชื่อ/คูลดาวน์อ่านจาก title ของปุ่ม — อ่านอย่างเดียว ไม่กด ไม่แก้เกม
  const skillGameButton = (id) => document.querySelector('#sq button[data-a="slot"][data-k="' + id + '"]');
  const skillGameVisible = (btn) => Boolean(btn && btn.getClientRects().length &&
    getComputedStyle(btn).visibility === 'visible');
  // ช่องว่างในเกม (ไม่มีสกิล): ปุ่มโชว์เปล่า ไม่มีรูปและไม่มีชื่อจริงใน title → ไม่สร้างแถวตั้งค่าเลย
  // ชื่อหลังตัดป้ายปุ่มลัดแล้วว่าง = ไม่มีสกิล · รูปต้องมี src จริงและโหลดได้ (icon ที่มีแต่ src ว่าง/พังไม่นับ)
  // หมายเหตุ: img ที่ยังโหลดไม่เสร็จ (complete=false) ตอนเปิดจอครั้งแรกอาจทำให้สกิลจริงหายชั่วคราว
  //   refreshSkillRows ทุก 500ms จะวาดกลับมาเองเมื่อรูปโหลดเสร็จ ไม่ใช่หายถาวร
  const skillGameHasSkill = (btn, id) => {
    if (!skillGameVisible(btn)) return false;
    if (skillGameName(btn, id) !== id.toUpperCase()) return true;
    const img = btn.querySelector('img');
    const src = img?.getAttribute?.('src') || img?.src || '';
    return Boolean(src && img.complete !== false && img.naturalWidth !== 0);
  };
  // ชื่อสกิล: title ของปุ่มในเกม ตัวคั่นชิ้นคือ · (หรือ | / •) ชิ้นแรกคือชื่อ (เช่น "ทะเลเพลิง · Lv 10 · SP 45 · คูลดาวน์ 4 วิ")
  // ชื่อนำหน้าด้วยป้ายปุ่มลัด ("Q: ทะเลเพลิง") หรือตามด้วย "(Q)" ให้ตัดป้ายทิ้ง เหลือชื่อสกิลตรงตามตัวอย่าง
  // ไม่มี title/ว่าง = ป้ายปุ่มลัดเดิม ไม่เดาจากข้อความอื่นในปุ่มที่อาจเป็นเวลา/SP
  const skillGameTitle = (btn) => btn?.getAttribute?.('title') || btn?.title || '';
  const skillGameName = (btn, id) => {
    const named = skillGameTitle(btn).split(/[\u00b7|\u2022]/)[0]?.trim()
      .replace(/^[A-Za-z0-9]\s*[:\-]\s*/, '').replace(/\s*\([A-Za-z0-9]{1,2}\)\s*$/, '').trim() || '';
    return named || id.toUpperCase();
  };
  // คูลดาวน์จาก title ชิ้นที่ขึ้นต้นด้วย "คูลดาวน์" คือเวลาตามที่เกมบอก · ไม่มีชิ้นนั้น = ยังไม่รู้ ไม่ใช้ [data-f="cdt"] ที่เป็นเวลาเหลือ
  // รองรับ "คูลดาวน์: 4 วิ" / หน่วย "นาที" (แปลงเป็นวินาที) · ชิ้นที่เป็นเปอร์เซ็นต์ (เช่นลดคูลดาวน์ −15%) ไม่ใช่เวลารอ อ่านเป็นไม่รู้
  const skillCooldownFromTitle = (btn) => {
    const part = skillGameTitle(btn).split(/[\u00b7|\u2022]/)
      .map(s => s.trim()).find(s => s.startsWith('คูลดาวน์') || /^cooldown\b|^cd[\s:.]/i.test(s));
    if (!part || part.includes('%')) return null;
    const match = part.match(/(\d+(?:\.\d+)?)\s*(\u0e19\u0e32\u0e17\u0e35|\u0e27\u0e34\u0e19\u0e32\u0e17\u0e35|\u0e27\u0e34|ms|m|s)?/i);
    if (!match) return null;
    const unit = (match[2] || '').toLowerCase();
    const n = Number(match[1]) * (unit === '\u0e19\u0e32\u0e17\u0e35' || unit === 'm' ? 60 : unit === 'ms' ? 0.001 : 1);
    return Number.isFinite(n) && n > 0 ? n : null;
  };
  const skillCooldownText = (btn) => {
    const n = skillCooldownFromTitle(btn);
    return n !== null ? 'คูลดาวน์ ' + n + ' วิ' : 'คูลดาวน์ - วิ';
  };
  const skillSecondsText = (id) => skillSeconds[id] ? String(skillSeconds[id]) + ' วิ' : 'อัตโนมัติ';
  const renderSkillRows = () => {
    if (!skillRowsBox) return;
    const visibleButtons = skillPressOrder.map(id => [id, skillGameButton(id)])
      .filter(([id, btn]) => skillGameHasSkill(btn, id));
    let shown = 0;
    skillRowsBox.replaceChildren(...visibleButtons.flatMap(([id, btn]) => {
      shown += 1;
      const row = document.createElement('div');
      row.className = 'skill-row';
      row.dataset.skillRow = id;
      const box = document.createElement('input');
      box.type = 'checkbox';
      box.disabled = skillModeLocked;
      box.dataset.skillEnabled = id;
      box.setAttribute('aria-label', 'ใช้สกิล ' + id.toUpperCase());
      box.checked = skillEnabled.has(id);
      const num = document.createElement('span');
      num.className = 'skill-num';
      num.textContent = String(shown);
      const imgEl = btn.querySelector('img');
      const icon = document.createElement('img');
      icon.className = 'skill-icon';
      icon.alt = '';
      icon.draggable = false;
      icon.dataset.skillIcon = id;
      const iconSrc = imgEl?.getAttribute?.('src') || imgEl?.src || '';
      if (iconSrc) icon.src = iconSrc;
      icon.hidden = !iconSrc;
      icon.onerror = () => { icon.hidden = true; };
      icon.onload = () => { icon.hidden = false; };
      const textBox = document.createElement('div');
      textBox.className = 'skill-text';
      const name = document.createElement('span');
      name.className = 'skill-name';
      name.dataset.skillName = id;
      name.textContent = skillGameName(btn, id);
      const cd = document.createElement('span');
      cd.className = 'skill-cd';
      cd.dataset.skillCd = id;
      cd.textContent = skillCooldownText(btn);
      textBox.append(name, cd);
      const controls = document.createElement('div');
      controls.className = 'skill-controls';
      const minus = document.createElement('button');
      minus.type = 'button';
      minus.disabled = skillModeLocked;
      minus.className = 'skill-step';
      minus.dataset.skillMinus = id;
      minus.textContent = '−';
      minus.setAttribute('aria-label', 'ลดเวลาสกิล ' + id.toUpperCase() + ' ลง 0.5 วินาที');
      const seconds = document.createElement('input');
      seconds.type = 'text';
      seconds.disabled = skillModeLocked;
      seconds.inputMode = 'decimal';
      seconds.className = 'skill-seconds';
      seconds.dataset.skillSeconds = id;
      seconds.value = skillSecondsText(id);
      seconds.setAttribute('aria-label', 'วินาทีต่อสกิล ' + id.toUpperCase() + ' (0 หรือ อัตโนมัติ = กดทันทีที่พร้อม)');
      const plus = document.createElement('button');
      plus.type = 'button';
      plus.disabled = skillModeLocked;
      plus.className = 'skill-step';
      plus.dataset.skillPlus = id;
      plus.textContent = '+';
      plus.setAttribute('aria-label', 'เพิ่มเวลาสกิล ' + id.toUpperCase() + ' ขึ้น 0.5 วินาที');
      const up = document.createElement('button');
      up.type = 'button';
      up.disabled = skillModeLocked || shown === 1;
      up.className = 'skill-move';
      up.dataset.skillUp = id;
      up.textContent = 'ขึ้น';
      up.setAttribute('aria-label', 'เลื่อนสกิล ' + id.toUpperCase() + ' ขึ้น');
      const down = document.createElement('button');
      down.type = 'button';
      down.disabled = skillModeLocked || shown === visibleButtons.length;
      down.className = 'skill-move';
      down.dataset.skillDown = id;
      down.textContent = 'ลง';
      down.setAttribute('aria-label', 'เลื่อนสกิล ' + id.toUpperCase() + ' ลง');
      controls.append(minus, seconds, plus, up, down);
      row.append(box, num, icon, textBox, controls);
      return [row];
    }));
  };
  const refreshSkillRows = () => {
    if (!skillRowsBox) return;
    const order = skillPressOrder;
    const visibleIds = order.filter(id => skillGameHasSkill(skillGameButton(id), id));
    const shownIds = [...skillRowsBox.querySelectorAll('.skill-row')].map(el => el.dataset.skillRow);
    if (shownIds.join(',') !== visibleIds.join(',')) { renderSkillRows(); return; }
    for (const id of visibleIds) {
      const btn = skillGameButton(id);
      const el = skillRowsBox.querySelector('[data-skill-cd="' + id + '"]');
      if (el) el.textContent = skillCooldownText(btn);
      const nameEl = skillRowsBox.querySelector('[data-skill-name="' + id + '"]');
      if (nameEl) nameEl.textContent = skillGameName(btn, id);
    }
  };
  // Night Mode: หยุดเฉพาะการรีเฟรชแถวสกิลทุก 500 มิลลิวินาที ไม่เปลี่ยนการทำงานของขั้นงานฟาร์ม
  setInterval(() => { if (!globalThis.__NIGHTCAMP_HELPER_NIGHT_MODE__) refreshSkillRows(); }, 500);
  const restockToggle = root.querySelector('[data-restock]');
  const restockEdit = root.querySelector('[data-restock-edit]');
  const restockDialog = root.querySelector('[data-restock-dialog]');
  const restockForm = root.querySelector('[data-restock-form]');
  const restockMethodSelect = root.querySelector('[data-restock-method]');
  const brewSettingsSection = root.querySelector('[data-brew-settings]');
  const purchaseSettingsSection = root.querySelector('[data-purchase-settings]');
  const restockError = root.querySelector('[data-restock-error]');
  const minimumPotionsBeforeSaleInput = root.querySelector('[data-minimum-potions-before-sale]');
  const restockFields = potionColors.map((_, index) => Object.fromEntries(
    ['size', 'threshold', 'quantity', 'times'].map(name => [name,
      root.querySelector(`[data-restock-potion="${index}"] [name="${name}"]`)])));
  const purchaseFields = potionColors.map((_, index) => Object.fromEntries(
    ['size', 'threshold', 'quantity'].map(name => [name,
      root.querySelector(`[data-purchase-potion="${index}"] [name="${name}"]`)])));
  const startButton = root.querySelector('[data-start]');
  const testRepairButton = root.querySelector('[data-test-repair]');
  const testSellButton = root.querySelector('[data-test-sell]');
  const testDepositEquipButton = root.querySelector('[data-test-deposit-equip]');
  const testSellEquipButton = root.querySelector('[data-test-sell-equip]');
  const testCampFlowButton = root.querySelector('[data-camp-test]');
  const testWarpButton = root.querySelector('[data-test-warp]');
  const testRestockButton = root.querySelector('[data-test-restock]');
  const testMineButton = root.querySelector('[data-test-mine]');
  const testQuestButton = root.querySelector('[data-test-quest]');
  const testDiscordButton = root.querySelector('[data-test-discord]');
  const testSnapshotButton = root.querySelector('[data-test-snapshot]');
  const testCloseNewsButton = root.querySelector('[data-test-close-news]');
  const testCloseShopButton = root.querySelector('[data-test-close-shop]');
  const testActionButtons = [...root.querySelectorAll('[data-helper-panel="test"] .test-actions button')];
  function setTestActionsDisabled(disabled) {
    for (const button of testActionButtons) button.disabled = disabled;
  }
  const goShopButton = root.querySelector('[data-go-shop]');
  const testLogEntries = [];
  const equipDebugEntries = [];
  function renderTestLog() {
    if (!testLogList) return;
    const items = testLogEntries.slice(-5).reverse();
    testLogList.replaceChildren(...items.map(entry => {
      const li = document.createElement('li');
      const time = document.createElement('time');
      const at = new Date(entry.at);
      time.textContent = at.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
      li.append(time, document.createTextNode(entry.message));
      return li;
    }));
    if (!items.length) {
      const li = document.createElement('li');
      li.textContent = 'ยังไม่มีบันทึก';
      testLogList.replaceChildren(li);
    }
  }
  const loadButton = root.querySelector('[data-load-maps]');
  const status = root.querySelector('[role="status"]');
  const restartAlert = root.querySelector('[data-restart-alert]');
  const restartAlertTitle = root.querySelector('[data-restart-alert-title]');
  const restartAlertReason = root.querySelector('[data-restart-alert-reason]');
  const restartStopButton = root.querySelector('[data-restart-stop]');
  const testStatus = root.querySelector('[data-test-status]');
  const testLogList = root.querySelector('[data-test-log]');
  const testCopyButton = root.querySelector('[data-test-copy]');
  const testDebugButton = root.querySelector('[data-test-debug]');
  const testSendLogButton = root.querySelector('[data-test-send-log]');
  const maps = new Map(starterMaps.map(entry => [entry.name, entry]));
  const cachedMaps = Array.isArray(preferences.catalog) ? preferences.catalog : [];
  for (const entry of cachedMaps) {
    if (typeof entry?.name === 'string' && typeof entry.region === 'string' &&
        typeof entry.group === 'string' && Array.isArray(entry.path) &&
        entry.path.length > 0 && entry.path.every(id => typeof id === 'string')) {
      maps.set(entry.name, entry);
    }
  }
  let catalogLoaded = preferences.mapCatalogVersion === mapCatalogVersion && cachedMaps.length > 0;
  let catalogLevel = Number.isSafeInteger(preferences.mapCatalogLevel) ? preferences.mapCatalogLevel : null;
  function updateLoadButton() {
    if (!loadButton) return;
    if (catalogLoaded) {
      loadButton.classList.remove('first-load');
      loadButton.textContent = 'โหลดแมพจากเกม';
    } else {
      loadButton.classList.add('first-load');
      loadButton.textContent = 'โหลดแมพครั้งแรก';
    }
  }
  updateLoadButton();
  const farmSpots = new Map((Array.isArray(preferences.farmSpots) ? preferences.farmSpots : [])
    .filter(spot => typeof spot?.map === 'string' && typeof spot.name === 'string' &&
      Number.isFinite(spot.x) && Number.isFinite(spot.y))
    .map(spot => [spot.map, spot]));
  const hiddenFarmMaps = new Set(Array.isArray(preferences.hiddenFarmMaps) ?
    preferences.hiddenFarmMaps.filter(key => typeof key === 'string') : []);
  const ores = nightCampOreCatalog;
  const oreSamples = { ...preferences.oreSamples };
  const builtinOres = new Set(['Copper Ore', 'Quartz']);
  if (mapMenu) mapMenu.hidden = true;
  mapSort.value = Object.hasOwn(mapSortModes, preferences.mapSort) ? preferences.mapSort : 'match';
  fillMapPicker(preferences.map);
  farmWarpToggle.checked = preferences.farmWarp === true;
  hpPotionSelect.value = String(hpPotion);
  spPotionSelect.value = String(spPotion);
  autoRestToggle.checked = autoRest;
  skillModeToggle.checked = skillModeEnabled;
  buff9Toggle.checked = buff9Enabled;
  if (buff9KindSelect) buff9KindSelect.value = buff9Kind;
  buff9MinutesInput.value = String(buff9Minutes);
  buff0Toggle.checked = buff0Enabled;
  if (buff0KindSelect) buff0KindSelect.value = buff0Kind;
  buff0MinutesInput.value = String(buff0Minutes);
  renderSkillRows();
  sellToggle.checked = preferences.sell === true;
  depositEquipToggle.checked = preferences.depositEquip === true;
  // เก่า: ไม่มีค่า = ฝากวัสดุเมื่อหนักถึงเกณฑ์เหมือนเดิม ไม่ตัดทริปที่เคยพึ่งการฝากวัสดุ
  depositMaterialsToggle.checked = preferences.depositMaterials !== false;
  sellEquipToggle.checked = preferences.sellEquip === true;
  // ค่าเริ่มต้น: เก็บชิ้นดีสุดเปิด, รวมชิ้นตีบวกปิด (พฤติกรรมเดิมก่อนมีช่องนี้)
  sellEquipKeepBestToggle.checked = preferences.sellEquipKeepBest !== false;
  sellEquipEnhancedToggle.checked = preferences.sellEquipEnhanced === true;
  for (const box of sellEquipGradeInputs) {
    box.checked = Array.isArray(preferences.sellEquipGrades)
      ? preferences.sellEquipGrades.includes(Number(box.dataset.sellEquipGrade))
      : box.dataset.sellEquipGrade === '1';
  }
  sellAtSelect.value = String(sellAt);
  if (sellCoinLimitInput) sellCoinLimitInput.value = sellCoinLimit ? String(sellCoinLimit) : '';
  autoRepairToggle.checked = preferences.autoRepair === true;
  if (repairEveryToggle) repairEveryToggle.checked = preferences.repairEvery === true;
  repairAtSelect.value = String(repairAt);
  travelHealToggle.checked = preferences.travelHeal === true;
  travelHealAtSelect.value = String(travelHealAt);
  lowWarpToggle.checked = lowWarpEnabled;
  lowWarpAtSelect.value = String(lowWarpAt);
  const bossEscapeEnabled = preferences.bossEscape === true;
  const bossEscapeMapName = typeof preferences.bossEscapeMap === 'string' ? preferences.bossEscapeMap : '';
  bossEscapeToggle.checked = bossEscapeEnabled;
  // เปิดกลุ่มหนีบอสที่ซ่อนไว้ (ใช้ตอนเริ่มโปรแกรมและตอนติ๊กเปิดหนีบอส)
  const openBossGroup = () => {
    const bossGroup = root.querySelector('[data-opt-group-more]');
    if (!bossGroup) return;
    bossGroup.classList.add('is-open');
    bossGroup.querySelector('[data-more-toggle]')?.setAttribute('aria-expanded', 'true');
    const caret = bossGroup.querySelector('.more-caret');
    if (caret) caret.textContent = '−';
  };
  if (bossEscapeEnabled) openBossGroup();
  syncBossEscapeMapRow();
  fillBossEscapeMaps(bossEscapeMapName);
  lowWarpAtSelect.disabled = !lowWarpEnabled;
  autoRestartToggle.checked = preferences.autoRestart === true;
  restockToggle.checked = restockEnabled;
  if (restockEdit) restockEdit.hidden = !restockEnabled;
  modeSelect.value = ['mine', 'quest'].includes(preferences.mode) ? preferences.mode : 'farm';
  miningMaterials.value = preferences.miningMaterials === 'sell' ? 'sell' : 'keep';
  oreSelect.append(new Option('ขุดทั้งหมดตามเลเวล', 'all'));
  for (const [name, ore] of ores) oreSelect.append(new Option(name + ' · Lv ' + ore.level, name));
  oreSelect.value = ores.has(preferences.ore) ? preferences.ore : 'all';
  warpToggle.checked = preferences.warp !== false;
  hopToggle.checked = preferences.miningHop !== false;
  fillMiningMaps(nightCampMiningMapAliases.get(preferences.mineMap) || preferences.mineMap);
  const saveSettings = () => {
    try {
      localStorage.setItem(preferencesKey, JSON.stringify({
        map: mapSelect.value, mapSort: mapSort.value, farmWarp: farmWarpToggle.checked,
        stopVoice: stopVoiceToggle.checked, noDiscordNotify,
        farmSpots: [...farmSpots.values()],
        hiddenFarmMaps: [...hiddenFarmMaps],
        sell: sellToggle.checked, depositEquip: depositEquipToggle.checked, depositMaterials: depositMaterialsToggle.checked,
        sellEquip: sellEquipToggle.checked,
        sellEquipGrades: sellEquipGradeInputs.filter(box => box.checked).map(box => Number(box.dataset.sellEquipGrade)),
        sellEquipKeepBest: sellEquipKeepBestToggle.checked,
        sellEquipEnhanced: sellEquipEnhancedToggle.checked,
        autoRepair: autoRepairToggle.checked, repairEvery: !!(repairEveryToggle && repairEveryToggle.checked),
        travelHeal: travelHealToggle.checked, autoRestart: autoRestartToggle.checked,
        sellAt, sellCoinLimit, campOrder, repairAt, travelHealAt, lowWarp: lowWarpEnabled, lowWarpAt,
        bossEscape: bossEscapeToggle.checked, bossEscapeMap: bossEscapeMapSelect.value,
        hpPotion, spPotion, autoRest,
        skillModeEnabled, skillPressOrder,
        skillEnabled: skillPressOrder.filter(id => skillEnabled.has(id)), skillSeconds,
        buff9Enabled, buff9Minutes, buff9Kind, buff0Enabled, buff0Minutes, buff0Kind,
        restockEnabled, restockMethod, restockSettings, purchaseSettings, minimumPotionsBeforeSale,
        mode: modeSelect.value, miningMaterials: miningMaterials.value, ore: oreSelect.value,
        mineMap: mineMapSelect.value, warp: warpToggle.checked, miningHop: hopToggle.checked, oreSamples,
        panelSide,
        panelLeft: Number.parseFloat(panel.style.left), panelTop: Number.parseFloat(panel.style.top),
        catalog: [...maps.values()].filter(entry => entry.group),
        mapCatalogVersion: catalogLoaded ? mapCatalogVersion : undefined,
        mapCatalogLevel: catalogLoaded ? catalogLevel : undefined
      }));
    } catch {
      // Keep the current settings for this page.
    }
  };
  mapSelect.addEventListener('change', () => {
    setMapMenu(false);
    saveSettings();
  });
  mapPicker.addEventListener('click', () => {
    if (mapPicker.disabled) return;
    setMapMenu(mapMenu ? mapMenu.hidden : true);
    if (!mapMenu.hidden) {
      mapSearch.focus();
      refreshMapCatalog();
    }
  });
  mapSearch.addEventListener('input', renderMapSearch);
  toggleFarmSpotButton.addEventListener('click', () => {
    if (run) return;
    const spot = savedFarmSpot(mapSelect.value);
    if (spot) {
      farmSpots.delete(spot.map);
      updateFarmSpotLabel();
      saveSettings();
      say('ลบจุดฟาร์มที่บันทึกแล้ว');
      return;
    }
    const zone = currentZone();
    const position = farmSpotGame('capture');
    if (!position || returnToCamp()) {
      say('ยังอ่านตำแหน่งไม่ได้ · ให้เข้าเกมและยืนที่จุดฟาร์มก่อน');
      return;
    }
    const knownMap = [...maps.values()].find(entry => entry.path?.at(-1) === position.map);
    let name = knownMap?.name;
    if (!name) {
      const label = zone && maps.has(zone) && !maps.get(zone).path ? zone : position.name || zone || position.map;
      name = maps.get(label)?.path ? label + ' (' + position.map + ')' : label;
      maps.set(name, {
        name, path: position.path, region: position.region || '',
        group: position.group || 'แมพที่บันทึก'
      });
    }
    hiddenFarmMaps.delete(position.map);
    hiddenFarmMaps.delete(name);
    farmSpots.set(position.map, { map: position.map, name, zone: zone || name, x: position.x, y: position.y });
    setMapMenu(false);
    fillMapPicker(name);
    saveSettings();
    updateFarmSpotLabel();
    say('บันทึกแมพและจุดฟาร์ม · ' + mapLabel(name));
  });
  hideFarmMapButton.addEventListener('click', () => {
    if (run) return;
    const entry = maps.get(mapSelect.value);
    if (!entry) return;
    hiddenFarmMaps.add(entry.path?.at(-1) || entry.name);
    fillMapPicker();
    saveSettings();
    say('นำ ' + mapLabel(entry.name) + ' ออกจากรายการแล้ว');
  });
  restoreFarmMapsButton.addEventListener('click', () => {
    if (run || !hiddenFarmMaps.size) return;
    hiddenFarmMaps.clear();
    fillMapPicker(mapSelect.value);
    saveSettings();
    say('คืนแมพที่ลบเข้ารายการแล้ว');
  });
  // กันแป้นพิมพ์รั่วไปเกม: ชนิดปุ่มที่ต้องหยุด + ตัวดักร่วมทุกจุด (แผง, ช่องค้นหา, dialog)
  const KEY_TYPES = ['keydown', 'keyup', 'keypress'];
  function shieldKeyboard(els) {
    for (const el of Array.isArray(els) ? els : [els])
      for (const type of KEY_TYPES) el.addEventListener(type, event => event.stopPropagation());
  }
  mapSort.addEventListener('change', () => {
    renderMapSearch();
    saveSettings();
  });
  mapSort.addEventListener('keydown', event => event.stopPropagation());
  mapSearch.addEventListener('keydown', event => {
    event.stopPropagation();
    if (event.key === 'Escape') {
      event.preventDefault();
      setMapMenu(false);
      mapPicker.focus();
    } else if (event.key === 'Enter' || event.key === 'ArrowDown') {
      event.preventDefault();
      const first = mapResults.querySelector('button');
      if (event.key === 'Enter') first?.click();
      else first?.focus();
    }
  });
  mapResults.addEventListener('keydown', event => {
    event.stopPropagation();
    if (event.key === 'Escape') {
      event.preventDefault();
      setMapMenu(false);
      mapPicker.focus();
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      const next = event.key === 'ArrowUp'
        ? event.target.previousElementSibling || mapSearch : event.target.nextElementSibling;
      next?.focus();
    }
  });
  shieldKeyboard([mapSearch, mapResults, mapSort]);
  farmWarpToggle.addEventListener('change', saveSettings);
  hpPotionSelect.addEventListener('change', () => {
    hpPotion = ratioPref(hpPotionSelect.value, hpPotion, 0, 1);
    saveSettings();
    applyAutoPotionLines();
  });
  spPotionSelect.addEventListener('change', () => {
    spPotion = ratioPref(spPotionSelect.value, spPotion, 0, 1);
    saveSettings();
    applyAutoPotionLines();
  });
  autoRestToggle.addEventListener('change', () => {
    autoRest = autoRestToggle.checked;
    saveSettings();
    applyAutoPotionLines();
  });
  sellToggle.addEventListener('change', saveSettings);
  depositEquipToggle.addEventListener('change', saveSettings);
  depositMaterialsToggle.addEventListener('change', saveSettings);
  sellEquipToggle.addEventListener('change', saveSettings);
  // ลากสลับลำดับได้ทั้งแถบหัวข้อของขั้น · ปุ่ม + / − และช่องตั้งค่าข้างในห้ามลาก (กันชนกับเปิด/ปิดและตั้งค่า)
  let draggedCampStep = null;
  for (const el of campStepEls) {
    el.addEventListener('pointerdown', event => {
      el.draggable = !event.target.closest('input, select, textarea, label, button');
    });
    for (const moveButton of el.querySelectorAll('[data-camp-move]')) {
      moveButton.addEventListener('click', event => {
        event.preventDefault();
        event.stopPropagation();
        moveCampStep(el, Number(moveButton.dataset.campMove));
      });
    }
    el.addEventListener('dragstart', event => {
      draggedCampStep = el;
      el.classList.add('dragging');
      if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
    });
    el.addEventListener('dragend', () => {
      draggedCampStep = null;
      el.classList.remove('dragging');
      campOrder = campStepOrder(
        [...campStepsBox.querySelectorAll('[data-camp-step]')].map(node => node.dataset.campStep));
      refreshCampNumbers();
      saveSettings();
    });
    el.addEventListener('dragover', event => {
      if (!draggedCampStep || draggedCampStep === el) return;
      event.preventDefault();
      const rect = el.getBoundingClientRect();
      const after = (event.clientY || 0) > rect.top + rect.height / 2;
      if (after) el.after(draggedCampStep);
      else el.before(draggedCampStep);
    });
  }
  for (const box of sellEquipGradeInputs) box.addEventListener('change', saveSettings);
  sellAtSelect.addEventListener('change', () => {
    sellAt = ratioPref(sellAtSelect.value, sellAt, 0.4, 0.85);
    refreshCampStartNumbers();
    saveSettings();
  });
  sellCoinLimitInput?.addEventListener('change', () => {
    sellCoinLimit = coinPref(sellCoinLimitInput.value);
    sellCoinLimitInput.value = sellCoinLimit ? String(sellCoinLimit) : '';
    saveSettings();
  });
  autoRepairToggle.addEventListener('change', saveSettings);
  repairEveryToggle?.addEventListener('change', saveSettings);
  repairAtSelect.addEventListener('change', () => {
    repairAt = Number(repairAtSelect.value) || repairAt;
    refreshCampStartNumbers();
    saveSettings();
  });
  travelHealToggle.addEventListener('change', saveSettings);
  travelHealAtSelect.addEventListener('change', () => {
    travelHealAt = ratioPref(travelHealAtSelect.value, travelHealAt, 0.3, 0.7);
    saveSettings();
  });
  lowWarpToggle.addEventListener('change', () => {
    lowWarpEnabled = lowWarpToggle.checked;
    lowWarpAtSelect.disabled = !lowWarpEnabled;
    refreshCampStartNumbers();
    saveSettings();
  });
  lowWarpAtSelect.addEventListener('change', () => {
    lowWarpAt = ratioPref(lowWarpAtSelect.value, lowWarpAt, 0.1, 0.4);
    refreshCampStartNumbers();
    saveSettings();
  });
  autoRestartToggle.addEventListener('change', saveSettings);
  // โหมดสกิลล็อกไว้ชั่วคราว: ตัวติ๊กปิดสนิท (disabled) จึงไม่มีทางเปิดสดระหว่างล็อก
  skillModeToggle.addEventListener('change', () => {
    if (skillModeLocked) { skillModeEnabled = false; skillModeToggle.checked = false; return; }
    const wasEnabled = skillModeEnabled;
    skillModeEnabled = skillModeToggle.checked;
    saveSettings();
    // สลับสดกลางรอบฟาร์ม: เปิด = เก็บค่าเดิมเกมแล้วตั้งตีธรรมดา · ปิด = คืนค่าเดิมทันที (ไม่ต้องรอจบรอบ)
    if (skillModeEnabled && !wasEnabled) {
      if (!applySkillModeAuto()) say('เปิดโหมดสกิลไม่ได้ · เกมไม่มีค่าตั้ง AUTO ให้ปรับ');
    } else if (!skillModeEnabled && wasEnabled) {
      restoreSkillModeAuto();
    }
  });
  skillRowsBox.addEventListener('click', event => {
    if (skillModeLocked) return;
    const stepBtn = event.target.closest?.('button[data-skill-minus], button[data-skill-plus]');
    const stepId = stepBtn?.dataset.skillMinus || stepBtn?.dataset.skillPlus;
    if (stepId) {
      const delta = stepBtn.dataset.skillPlus ? 0.5 : -0.5;
      skillSeconds[stepId] = clampedHalfSecondPref((skillSeconds[stepId] || 0) + delta);
      const input = skillRowsBox.querySelector('[data-skill-seconds="' + stepId + '"]');
      if (input) input.value = skillSecondsText(stepId);
      saveSettings();
      return;
    }
    const move = event.target.closest?.('button[data-skill-up], button[data-skill-down]');
    const upId = move?.dataset.skillUp;
    const id = upId || move?.dataset.skillDown;
    if (!id) return;
    const visibleIds = skillPressOrder.filter(one => skillGameHasSkill(skillGameButton(one), one));
    const visibleIndex = visibleIds.indexOf(id);
    if (visibleIndex < 0) return;
    const other = skillPressOrder.indexOf(visibleIds[visibleIndex + (upId ? -1 : 1)]);
    if (other < 0) return;
    const index = skillPressOrder.indexOf(id);
    [skillPressOrder[index], skillPressOrder[other]] =
      [skillPressOrder[other], skillPressOrder[index]];
    renderSkillRows();
    saveSettings();
  });
  skillRowsBox.addEventListener('change', event => {
    if (skillModeLocked) return;
    const enabledId = event.target.dataset?.skillEnabled;
    if (enabledId) {
      if (event.target.checked) skillEnabled.add(enabledId);
      else skillEnabled.delete(enabledId);
      saveSettings();
      return;
    }
    const secondsId = event.target.dataset?.skillSeconds;
    if (secondsId) {
      const parsed = clampedHalfSecondPref(event.target.value);
      if (parsed === null) { event.target.value = skillSecondsText(secondsId); return; }
      skillSeconds[secondsId] = parsed;
      event.target.value = skillSecondsText(secondsId);
      saveSettings();
    }
  });
  // ปุ่ม 9/0 ใช้ชุดผูกเดียวกัน: ติ๊กเปิด/ปิด + ชนิดที่ใส่อยู่ในช่อง + นาที (1–240 ค่าเริ่ม 30)
  // ชนิด EXP/Job = กันกดซ้ำเมื่อบัฟชื่อนั้นยังอยู่บนแถบบัฟ · ชนิดอื่น (อาหาร/ยา/บัฟอื่น) = ใช้รอบนาทีอย่างเดียว ไม่เดาชื่อบัฟ
  const buffRowState = (slot) => {
    if (slot === 'pot3') return { enabled: buff9Enabled, minutes: buff9Minutes, last: buff9LastPressedAt,
      pattern: timedSlotPattern(buff9Kind), mark: () => { buff9LastPressedAt = performance.now(); } };
    return { enabled: buff0Enabled, minutes: buff0Minutes, last: buff0LastPressedAt,
      pattern: timedSlotPattern(buff0Kind), mark: () => { buff0LastPressedAt = performance.now(); } };
  };
  const pressBuffSlotIfDue = (signal, slot) => {
    if (skillModeLocked) return false;
    const state = buffRowState(slot);
    if (!state.enabled) return false;
    if (buffActive(state.pattern)) return false;
    if (performance.now() - state.last < state.minutes * 60000) return false;
    const button = visible('#sq button[data-a="' + slot + '"]');
    if (!button || button.disabled || button.getAttribute?.('aria-disabled') === 'true') return false;
    const countText = visible('[data-f="n"]', button)?.textContent.trim() || '';
    if (!/^\d+(?:,\d{3})*$/.test(countText) || Number(countText.replaceAll(',', '')) <= 0) return false;
    press(signal, button, 'กดปุ่ม ' + (slot === 'pot3' ? '9' : '0') + ' ไม่ได้');
    state.mark();
    return true;
  };
  const bindBuffRow = (toggle, kindSelect, input, applyEnabled, applyKind, applyMinutes) => {
    toggle.addEventListener('change', () => {
      if (skillModeLocked) return;
      applyEnabled(toggle.checked);
      saveSettings();
    });
    if (kindSelect) kindSelect.addEventListener('change', () => {
      if (skillModeLocked) return;
      const kind = timedSlotKindPref(kindSelect.value, timedSlotKinds[0]);
      applyKind(kind);
      kindSelect.value = kind;
      saveSettings();
    });
    input.addEventListener('change', () => {
      if (skillModeLocked) return;
      const minutes = clampedIntPref(input.value, 30, 1, 240);
      applyMinutes(minutes);
      input.value = String(minutes);
      saveSettings();
    });
  };
  bindBuffRow(buff9Toggle, buff9KindSelect, buff9MinutesInput,
    value => { buff9Enabled = value; }, value => { buff9Kind = timedSlotKindPref(value, buff9Kind); }, value => { buff9Minutes = value; });
  bindBuffRow(buff0Toggle, buff0KindSelect, buff0MinutesInput,
    value => { buff0Enabled = value; }, value => { buff0Kind = timedSlotKindPref(value, buff0Kind); }, value => { buff0Minutes = value; });
  bossEscapeToggle.addEventListener('change', () => {
    syncBossEscapeMapRow();
    // เปิดกลุ่ม "เพิ่มเติม" ให้เห็นแถวเลือกแมพสำรองทันที (กลุ่มนี้ซ่อนหนีบอสไว้)
    if (bossEscapeToggle.checked) openBossGroup();
    saveSettings();
  });
  bossEscapeMapSelect.addEventListener('change', () => {
    if (bossEscapeMapSearch) bossEscapeMapSearch.value = '';
    filterBossEscapeMaps();
    fillBossEscapeMaps(bossEscapeMapSelect.value);
    writeBossEscapeMap(bossEscapeMapSelect.value);
    saveSettings();
  });
  bossEscapeMapSearch?.addEventListener('input', filterBossEscapeMaps);
  function showRestockMethod() {
    const buying = restockMethodSelect.value === 'buy';
    if (brewSettingsSection) brewSettingsSection.hidden = buying;
    if (purchaseSettingsSection) purchaseSettingsSection.hidden = !buying;
    minimumPotionsBeforeSaleInput.disabled = buying;
    for (const fields of restockFields) for (const field of Object.values(fields)) field.disabled = buying;
    for (const fields of purchaseFields) for (const field of Object.values(fields)) field.disabled = !buying;
    if (restockError) restockError.hidden = true;
  }
  function showRestockSettings() {
    restockMethodSelect.value = restockMethod;
    minimumPotionsBeforeSaleInput.value = String(minimumPotionsBeforeSale);
    for (const [index, fields] of restockFields.entries()) {
      for (const [name, field] of Object.entries(fields)) field.value = String(restockSettings[index][name]);
    }
    for (const [index, fields] of purchaseFields.entries()) {
      for (const [name, field] of Object.entries(fields)) field.value = String(purchaseSettings[index][name]);
    }
    showRestockMethod();
    restockDialog.showModal();
  }
  restockMethodSelect.addEventListener('change', showRestockMethod);
  restockToggle.addEventListener('change', () => {
    if (restockToggle.checked) showRestockSettings();
    else {
      restockEnabled = false;
      if (restockEdit) restockEdit.hidden = true;
      saveSettings();
    }
  });
  restockEdit.addEventListener('click', showRestockSettings);
  restockDialog.addEventListener('close', () => {
    restockToggle.checked = restockEnabled;
    if (restockEdit) restockEdit.hidden = !restockEnabled;
  });
  shieldKeyboard(restockDialog);
  root.querySelector('[data-restock-cancel]').addEventListener('click', () => restockDialog.close());
  restockForm.addEventListener('submit', event => {
    event.preventDefault();
    const buying = restockMethodSelect.value === 'buy';
    const minimum = buying ? minimumPotionsBeforeSale : minimumPotionsBeforeSaleInput.valueAsNumber;
    if (!Number.isSafeInteger(minimum) || minimum < 0) {
      restockError.textContent = 'ใส่จำนวนขวดก่อนขายเป็นจำนวนเต็มตั้งแต่ 0 ขึ้นไป';
      if (restockError) restockError.hidden = false;
      return;
    }
    const settings = (buying ? purchaseFields : restockFields).map(fields => ({
      size: fields.size.value, threshold: Number(fields.threshold.value), quantity: Number(fields.quantity.value),
      ...(buying ? {} : { times: Number(fields.times.value) })
    }));
    const valid = settings.some(potion => potion.size !== 'off') && settings.every(({ size, threshold, quantity, times }) =>
      ['off', 'S', 'M', 'L'].includes(size) && Number.isSafeInteger(threshold) && threshold >= 0 &&
      (buying ? Number.isSafeInteger(quantity) && quantity > 0 && quantity <= shopQuantityLimit : brewAmounts.includes(quantity) &&
        Number.isSafeInteger(quantity * times) && times > 0 && Number.isInteger(times)));
    if (!valid) {
      restockError.textContent = 'เลือกขนาดยาอย่างน้อยหนึ่งชนิดและตรวจจำนวนที่ตั้งไว้';
      if (restockError) restockError.hidden = false;
      return;
    }
    minimumPotionsBeforeSale = minimum;
    restockMethod = buying ? 'buy' : 'brew';
    if (buying) purchaseSettings = settings;
    else restockSettings = settings;
    restockEnabled = true;
    saveSettings();
    restockDialog.close();
  });
  warpToggle.addEventListener('change', saveSettings);
  hopToggle.addEventListener('change', saveSettings);
  mineMapSelect.addEventListener('change', () => {
    showOreDetails();
    showKnownSpots();
    saveSettings();
  });
  miningMaterials.addEventListener('change', saveSettings);
  oreSelect.addEventListener('change', () => {
    fillMiningMaps(mineMapSelect.value);
    showKnownSpots();
    saveSettings();
  });
  modeSelect.addEventListener('change', () => {
    setMapMenu(false);
    updateMode();
    if (modeSelect.value === 'mine') showKnownSpots();
    saveSettings();
    say('พร้อม');
    if (modeSelect.value === 'farm' && !catalogLoaded && hudAuto()) void loadMaps();
  });

  updateMode();
  historyActivityButton.addEventListener('click', () => showFarmHistory(false));
  historyLootButton.addEventListener('click', () => showFarmHistory(true));
  historySummaryButton?.addEventListener('click', () => showFarmHistory('summary'));
  stopVoiceToggle.addEventListener('change', saveSettings);
  noDiscordToggle.addEventListener('change', () => {
    noDiscordNotify = noDiscordToggle.checked;
    saveSettings();
  });
  root.querySelector('[data-voice-preview]').addEventListener('click', async () => {
    if (voiceFeedback) voiceFeedback.hidden = true;
    if (await playStopVoice()) return;
    voiceFeedback.textContent = 'เล่นเสียงไม่ได้ · ลองรีเฟรชเกมแล้วทดสอบอีกครั้ง';
    if (voiceFeedback) voiceFeedback.hidden = false;
  });
  // แป้นพิมพ์ที่พิมพ์ใน MR.Camp ต้องไม่รั่วไปเกม (เกมเปิดหน้าต่างตามปุ่ม เช่น M/I):
  // ดักที่แผงทั้งแผงแบบ capture หยุด keydown/keyup/keypress เฉพาะเหตุการณ์ที่เป้าอยู่ในแผง
  for (const type of KEY_TYPES) {
    panel.addEventListener(type, event => {
      if (panel.contains(event.target)) event.stopPropagation();
    }, true);
  }
  const DOCK_HIDDEN_KEY = 'nightcamp-helper-dock-hidden-v1';
  let panelDockHidden = false;
  function readDockHidden() {
    try { return localStorage.getItem(DOCK_HIDDEN_KEY) === '1'; } catch { return false; }
  }
  function writeDockHidden(hidden) {
    try { localStorage.setItem(DOCK_HIDDEN_KEY, hidden ? '1' : '0'); } catch {}
  }
  document.body.append(panel);
  document.documentElement.classList.remove('nightcamp-helper-off');
  positionPanel(preferences.panelLeft, preferences.panelTop);
  disclosure.addEventListener('toggle', () => positionPanel());
  window.addEventListener('resize', () => positionPanel());
  let drag;
  let movedPanel = false;
  summary.addEventListener('pointerdown', event => {
    if (event.button !== 0) return;
    movedPanel = false;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY,
      left: panel.offsetLeft, top: panel.offsetTop };
    summary.setPointerCapture(event.pointerId);
  });
  summary.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    const x = event.clientX - drag.x;
    const y = event.clientY - drag.y;
    if (!movedPanel && Math.hypot(x, y) < 5) return;
    movedPanel = true;
    // ลากจริงเท่านั้นจึงปลดการจัดชิดขอบ (คลิกเปิดเมนูต้องยังชิดด้านเดิม)
    panel.classList.remove('dock-left', 'dock-right', 'dock-apart');
    panelDockHidden = false;
    panel.classList.remove('dock-hidden');
    writeDockHidden(false);
    positionPanel(drag.left + x, drag.top + y);
  });
  function endDrag(event) {
    if (drag?.id !== event.pointerId) return;
    drag = null;
    if (movedPanel) {
      saveSettings();
      // ปล่อยเมาส์ = พุ่งเข้าขอบที่ใกล้ที่สุดทันที
      if (!disclosure.open) dockPanel(true);
    } else {
      scheduleDock(300);
    }
  }
  summary.addEventListener('pointerup', endDrag);
  summary.addEventListener('pointercancel', event => {
    endDrag(event);
    movedPanel = false;
  });
  summary.addEventListener('click', event => {
    if (!movedPanel) return;
    event.preventDefault();
    movedPanel = false;
  });

  // โหมดครึ่งจอ: แผงทับจอเกมเฉย ๆ ไม่แตะขนาด/ตำแหน่งเกมเลย (ชื่อตำแหน่งที่บันทึก panelLeft/panelTop ไม่ถูกแตะ)
  // พับ = details เลื่อนออกนอกขอบเหลือแท็บ 18px พร้อมอนิเมชัน · ปุ่มย่อในโหมดนี้เรียก setDockHidden(true)
  function setDockHidden(hidden) {
    panelDockHidden = Boolean(hidden);
    panel.classList.toggle('dock-hidden', panelDockHidden);
    writeDockHidden(panelDockHidden);
    const tab = root.querySelector('[data-dock-tab]');
    if (tab) {
      const label = panelDockHidden ? 'เปิด MR.Camp' : 'พับ MR.Camp';
      tab.title = label;
      tab.setAttribute('aria-label', label);
      tab.setAttribute('aria-expanded', String(!panelDockHidden));
    }
  }
  // กด Esc ในแผง = พับเก็บ (ข้ามถ้ามี dialog หรือช่องเลือกแผนที่เปิดอยู่ ซึ่ง Esc ต้องปิดอันนั้นก่อน)
  panel.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || event.defaultPrevented) return;
    if (root.querySelector('dialog[open]') || (mapMenu && !mapMenu.hidden)) return;
    if (!panel.classList.contains('dock-apart') || panelDockHidden) return;
    event.preventDefault();
    event.stopPropagation();
    setDockHidden(true);
    root.querySelector('[data-dock-tab]')?.focus({ preventScroll: true });
  }, true);
  function applyDockApart(open) {
    panel.classList.toggle('dock-apart', open);
    if (!open) { setDockHidden(false); return; }
    const side = panelSide;
    panel.classList.toggle('dock-left', side === 'left');
    panel.classList.toggle('dock-right', side === 'right');
    const width = Math.min(420, Math.max(240, window.innerWidth - 12));
    panel.style.transform = '';
    panel.style.top = '0px';
    panel.style.left = side === 'left' ? '0px' : Math.max(0, window.innerWidth - width) + 'px';
    panel.style.setProperty('--nc-panel-max', window.innerHeight + 'px');
  }
  function positionPanel(left = panel.offsetLeft, top = panel.offsetTop) {
    if (panel.classList.contains('dock-apart') && disclosure.open) {
      applyDockApart(true);
      return;
    }
    if (!Number.isFinite(left)) left = 12;
    if (!Number.isFinite(top)) top = 166;
    panel.style.left = Math.max(6, Math.min(left, window.innerWidth - panel.offsetWidth - 6)) + 'px';
    const maxTop = disclosure.open
      ? Math.max(6, window.innerHeight - 74 - 220)
      : Math.max(6, window.innerHeight - panel.offsetHeight - 6);
    top = Math.max(6, Math.min(top, maxTop));
    panel.style.top = top + 'px';
    // Keep the scrolling panel inside the game viewport; otherwise the bottom
    // actions (เริ่ม / ทดสอบ) sit off-screen and cannot be clicked.
    // 74px = summary button (54) + its gap/margin (5) + bottom breathing room (15).
    panel.style.setProperty('--nc-panel-max', Math.max(220, window.innerHeight - top - 74) + 'px');
  }

  /* --- แท็บ หลัก / ทดสอบ / ประวัติ --- */
  const tabButtons = [...root.querySelectorAll('[data-helper-tab]')];
  const tabPanels = [...root.querySelectorAll('[data-helper-panel]')];
  const showHelperTab = name => {
    for (const button of tabButtons) {
      const active = button.dataset.helperTab === name;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-selected', String(active));
    }
    for (const tabPanel of tabPanels) if (tabPanel) {
      const active = tabPanel.dataset.helperPanel === name;
      tabPanel.hidden = !active;
      if (active) tabPanel.scrollTop = 0;
    }
    if (name === 'history') {
      const view = historyLootView && !historyLootView.hidden ? true
        : (historySummaryView && !historySummaryView.hidden ? 'summary' : false);
      showFarmHistory(view);
    }
    positionPanel();
  };
  for (const button of tabButtons) {
    button.addEventListener('click', () => showHelperTab(button.dataset.helperTab));
  }
  for (const button of root.querySelectorAll('[data-settings-jump]')) {
    button.addEventListener('click', () => {
      const section = root.querySelector(`[data-settings-section="${button.dataset.settingsJump}"]`);
      if (!section) return;
      section.scrollIntoView({ block: 'start', behavior: 'smooth' });
    });
  }
  // ปุ่ม "เพิ่มเติม" เปิด/ปิดกลุ่มตัวเลือกที่ไม่ใช้บ่อย (data-more-toggle) — ไม่แตะค่าหรือ listener เดิม
  for (const toggle of root.querySelectorAll('[data-more-toggle]')) {
    toggle.addEventListener('click', () => {
      const group = toggle.closest('.opt-group');
      if (!group) return;
      const open = group.classList.toggle('is-open');
      toggle.setAttribute('aria-expanded', String(open));
      const caret = toggle.querySelector('.more-caret');
      if (caret) caret.textContent = open ? '−' : '+';
      positionPanel();
    });
  }

  /* --- ยุบเข้าขอบจอเมื่อพับแผงและไม่ได้ใช้งาน --- */
  panel.style.transition = 'transform 280ms cubic-bezier(.2, .8, .2, 1)';
  let docked = false;
  let pointerInside = false;
  let focusInside = false;
  let dockTimer = 0;

  const dockDialogOpen = () => restockDialog.open;
  const canDock = () => !disclosure.open && !drag && !dockDialogOpen()
    && !pointerInside && !focusInside;

  function dockSide() {
    const center = panel.offsetLeft + panel.offsetWidth / 2;
    return center <= window.innerWidth / 2 ? 'left' : 'right';
  }

  function undockPanel() {
    clearTimeout(dockTimer);
    dockTimer = 0;
    if (!docked) return;
    docked = false;
    // เก็บ class ด้านไว้ เพื่อให้แผงเปิดออกจากขอบด้านเดิมและปุ่มยังชิดขอบ
    panel.classList.remove('is-docked');
    panel.style.transform = '';
  }

  // ย้ายตัวแผงไปชิดขอบจริง (ไม่ใช่แค่ translate หลบเล็กน้อย)
  // แล้วค่อย translate ให้เหลือติ่งโผล่ — ค่า panelLeft/panelTop ที่บันทึกไว้ไม่ถูกแตะ
  function applyDockPosition(side) {
    panel.classList.remove('dock-apart');
    setDockHidden(false);
    panel.classList.toggle('dock-left', side === 'left');
    panel.classList.toggle('dock-right', side === 'right');
    const left = side === 'left' ? 0 : Math.max(0, window.innerWidth - panel.offsetWidth);
    panel.style.left = `${left}px`;
    const top = Math.max(6, Math.min(panel.offsetTop, window.innerHeight - panel.offsetHeight - 6));
    panel.style.top = `${top}px`;
    panel.style.transform = side === 'left'
      ? 'translateX(calc(-100% + 15px))'
      : 'translateX(calc(100% - 15px))';
  }

  function dockPanel(force = false) {
    clearTimeout(dockTimer);
    dockTimer = 0;
    if (!force && !canDock()) return;
    docked = true;
    panel.classList.add('is-docked');
    applyDockPosition(dockSide());
  }

  function scheduleDock(delay = 300) {
    clearTimeout(dockTimer);
    dockTimer = 0;
    if (!canDock()) return;
    dockTimer = setTimeout(dockPanel, delay);
  }

  panel.addEventListener('pointerenter', () => {
    pointerInside = true;
    undockPanel();
  });
  panel.addEventListener('pointerleave', () => {
    pointerInside = false;
    scheduleDock(180);
  });
  panel.addEventListener('focusin', () => {
    focusInside = true;
    undockPanel();
  });
  panel.addEventListener('focusout', () => {
    focusInside = false;
    scheduleDock(180);
  });
  document.addEventListener('pointermove', event => {
    if (!docked) return;
    const rect = panel.getBoundingClientRect();
    const pad = 32;
    if (event.clientX >= rect.left - pad && event.clientX <= rect.right + pad &&
        event.clientY >= rect.top - pad && event.clientY <= rect.bottom + pad) {
      undockPanel();
      pointerInside = false;
      clearTimeout(dockTimer);
      dockTimer = setTimeout(() => { if (!pointerInside && !focusInside) dockPanel(); }, 700);
    }
  }, true);
  window.addEventListener('resize', () => {
    if (docked) applyDockPosition(dockSide());
  });

  summary.addEventListener('pointerdown', undockPanel);
  disclosure.addEventListener('toggle', () => {
    applyDockApart(disclosure.open);
    if (disclosure.open) {
      undockPanel();
    } else {
      // ปิดเมนูแล้วปลดโฟกัสที่ค้างอยู่ในแผง ไม่งั้นแผงจะค้างไม่ยอมยุบเข้าขอบ
      if (root.activeElement && typeof root.activeElement.blur === 'function') {
        root.activeElement.blur();
      }
      focusInside = false;
      scheduleDock(120);
    }
  });
  for (const dialog of [restockDialog]) {
    dialog.addEventListener('close', () => scheduleDock(180));
  }
  for (const selector of ['[data-restock-edit]']) {
    root.querySelector(selector)?.addEventListener('click', () => {
      pointerInside = true;
      undockPanel();
    });
  }
  restockToggle.addEventListener('change', () => {
    if (restockToggle.checked) {
      pointerInside = true;
      undockPanel();
    }
  });
  // เปิดแผงค้างในคอลัมน์ขวาตั้งแต่เริ่ม ไม่ต้องกดไอคอนลอย — ล้างค่าย่อที่บันทึกไว้ด้วย
  if (minimized) {
    minimized = false;
    try { localStorage.setItem(MINIMIZED_KEY, '0'); } catch {}
    applyMinimized();
  }
  const panelSideButton = root.querySelector('[data-panel-side]');
  function syncMinimizeButton() {
    if (!minimizeButton) return;
    const atRight = panelSide === 'right';
    minimizeButton.textContent = atRight ? '›' : '‹';
    minimizeButton.title = 'พับ MR.Camp';
    minimizeButton.setAttribute('aria-label', minimizeButton.title);
  }
  function syncPanelSideButton() {
    if (!panelSideButton) return;
    const atRight = panelSide === 'right';
    panelSideButton.textContent = atRight ? '⇤' : '⇥';
    panelSideButton.title = atRight ? 'ย้ายแผงไปด้านซ้าย' : 'ย้ายแผงไปด้านขวา';
    panelSideButton.setAttribute('aria-label', panelSideButton.title);
    syncMinimizeButton();
  }
  syncPanelSideButton();
  panelSideButton?.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    panelSide = panelSide === 'left' ? 'right' : 'left';
    saveSettings();
    syncPanelSideButton();
    if (panel.classList.contains('dock-apart') && disclosure.open) applyDockApart(true);
  });
  root.querySelector('[data-dock-tab]')?.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    setDockHidden(!panelDockHidden);
  });
  disclosure.open = true;
  applyDockApart(true);
  setDockHidden(readDockHidden());
  undockPanel();

  function fillMiningMaps(selected) {
    const available = oreSelect.value === 'all'
      ? [...new Set([...ores.values()].flatMap(ore => ore.maps))]
      : ores.get(oreSelect.value).maps;
    mineMapSelect.replaceChildren(new Option('แผนที่ที่อยู่ตอนนี้', 'here'));
    // value ต้องเป็นชื่ออังกฤษ (ใช้ค้น entry) แต่ข้อความที่แสดงแปลตามภาษาเกม
    for (const name of available) mineMapSelect.append(new Option(mapLabel(name), name));
    mineMapSelect.value = selected === 'here' || available.includes(selected) ? selected : available[0];
    if (recordButton) recordButton.hidden = oreSelect.value === 'all';
    recordButton.textContent = oreSamples[oreSelect.value] ? 'บันทึกรูปสายแร่ใหม่' : 'จำรูปสายแร่';
    showOreDetails();
  }

  function showOreDetails() {
    const ore = ores.get(oreSelect.value);
    const floorLevel = nightCampMiningFloors.get(mineMapSelect.value) || 0;
    if (ore) {
      // Native 24×24 preview tiles from the Wiki's material atlas.
      oreIcon.style.backgroundImage = 'url("https://play.nightcamp.app/wiki/data/wiki_mats.webp?v=20261121070657180")';
      oreIcon.style.backgroundSize = '2040px 408px';
      oreIcon.style.backgroundPosition = `-${24 * ore.iconColumn}px -96px`;
      oreDetails.textContent = `Mining Lv ${Math.max(ore.level, floorLevel)} · พลั่ว ${ore.pickaxe}+ · ${ore.hits} ครั้ง · `;
    } else {
      oreIcon.style.backgroundImage = 'url("https://play.nightcamp.app/wiki/assets/p/l_ore.webp")';
      oreIcon.style.backgroundSize = 'contain';
      oreIcon.style.backgroundPosition = 'center';
      oreDetails.textContent = floorLevel ? 'ชั้นนี้ต้อง Mining Lv ' + floorLevel + '+ · ' : '';
    }
  }

  function updateMode() {
    const mode = modeSelect.value;
    if (farmSettings) farmSettings.hidden = mode !== 'farm';
    if (mineSettings) mineSettings.hidden = mode !== 'mine';
    if (questSettings) questSettings.hidden = mode !== 'quest';
    for (const button of root.querySelectorAll('[data-settings-jump]')) {
      const target = button.dataset.settingsJump;
      const modeFor = target === 'potions' || target === 'camp' ? 'farm' : target;
      button.hidden = ['farm', 'mine', 'quest'].includes(modeFor) && mode !== modeFor;
    }
  }

  const mapSelector = '#sq [data-sq="map"]';
  const shopWindowKeys = ['shop', 'shopbag', 'store'];
  // หน้าจอตอนขายอุปกรณ์หลายชิ้น: ปิด bulk/กระเป๋า/หน้าใส่หลังขายเสร็จด้วย
  const equipSaleWindowKeys = ['bulk', 'bag', 'equip'];
  const gameWindow = key => visible(`#sq [data-sq="${key}"]`);
  const mapWindow = () => visible(mapSelector);
  const shopWindow = () => gameWindow('shop');
  const autoWindow = () => visible('#sq [data-sq="auto"]');
  const craftWindow = () => visible('#sq [data-sq="craft"]');

  // ถามข้อมูลร้าน/โรงตีเหล็กจาก main world (camp-page.js อ่าน window.NC ได้)
  // response เป็น synchronous เพราะ listener ตอบกลับทันที; null = ยังไม่มี bridge
  function campBridge(payload) {
    let response;
    const receive = event => {
      try { response = JSON.parse(event.detail); } catch { response = null; }
    };
    document.addEventListener('nightcamp-helper:camp-result', receive, { once: true });
    try {
      document.dispatchEvent(new CustomEvent('nightcamp-helper:camp', { detail: JSON.stringify(payload) }));
    } catch {
      response = null;
    } finally {
      document.removeEventListener('nightcamp-helper:camp-result', receive);
    }
    return response;
  }
  function campState({ rows = false } = {}) {
    const response = campBridge({ action: 'state', rows });
    return response && response.ok && response.state ? response.state : null;
  }
  function applyAutoPotionLines() {
    return campBridge({ action: 'auto-lines', hp: runThresholds?.hpPotion ?? hpPotion,
      sp: runThresholds?.spPotion ?? spPotion, rest: autoRest });
  }
  // ค่าเดิมชุดสกิลของเกมที่เก็บไว้ตอนเปิดโหมดสกิล (null = ยังไม่เก็บ) · เก็บในความจำเท่านั้น ไม่บันทึกใส่ preferences
  let savedAutoSkillSet = null;
  const applySkillModeAuto = () => {
    if (skillModeLocked || !skillModeEnabled) return false;
    const result = campBridge({ action: 'auto-skills', mode: 'manual' });
    if (!result || result.ok !== true || !result.saved) return false;
    savedAutoSkillSet = result.saved;
    return true;
  };
  const restoreSkillModeAuto = () => {
    if (!savedAutoSkillSet) return false;
    const result = campBridge({ action: 'auto-skills', mode: 'restore', saved: savedAutoSkillSet });
    const ok = Boolean(result && result.ok === true);
    if (ok) savedAutoSkillSet = null;
    return ok;
  };
  const skillLastPressedAt = {};
  const pressSkillIfDue = (signal, id) => {
    if (skillModeLocked || !skillModeEnabled || !skillEnabled.has(id)) return false;
    const configured = skillSeconds[id] || 0;
    // อัตโนมัติ (0 วิ) = กดทันทีที่ปุ่มพร้อมทุกครั้งที่เห็นว่ากดได้ · ค่าวินาที = อย่างน้อยตามนั้นนับจากครั้งก่อน
    if (configured > 0 && performance.now() - (skillLastPressedAt[id] ?? -Infinity) < configured * 1000) return false;
    const button = skillGameButton(id);
    if (!skillGameVisible(button) || button.disabled || button.getAttribute?.('aria-disabled') === 'true') return false;
    try {
      press(signal, button, 'กดสกิล ' + id.toUpperCase() + ' ไม่ได้');
    } catch { return false; }
    skillLastPressedAt[id] = performance.now();
    return true;
  };
  const pressSkillsIfDue = (signal) => {
    if (!skillModeEnabled) return;
    for (const id of skillPressOrder) pressSkillIfDue(signal, id);
  };
  const lifeWindow = () => visible('#sq [data-sq="life"]');
  const channelWindow = () => visible('#sq [data-sq="chan"]');
  const weightPrompt = () => visible('#sq [data-sq="premstop"] button[data-pjs="walk"]');
  const hudAuto = () => visible('#sq button[data-a="autoT"]');
  // UI ใหม่: ปุ่มตั้งค่า AUTO (เฟือง) ย้ายขึ้น HUD บนขวา — ตัวเปิดหน้า AUTO มีสองแบบ
  // data-a="autoS" (หน้าใหม่) และ data-a="auto" เดิมในเมนูเกม ยังต้องรองรับทั้งคู่
  const autoSettingsButton = () => visible('#sq button[data-a="autoS"]') || visible('#sq button[data-a="auto"]');
  const currentZone = () => visible('#sq [data-f="zone"]')?.textContent.trim();
  const genericZone = zone => /\b(?:entrance|exit)\b|ทางเข้า|ทางออก/i.test(zone || '');

  function atDestination(destination, departure) {
    const zone = currentZone();
    if (mapMatches(zone, destination) || mapMatches(subzoneParent(zone), destination)) return true;
    // The map can still show the last farming area just after returning to camp.
    if (!zone || forestCampZone.test(zone) || maps.has(zone) || maps.has(canonicalMapName(zone))) return false;

    const recommendation = visible('#sq [data-a="w-map"]')?.innerText;
    if (recommendation && /\bYou are here\b|คุณอยู่ที่นี่|อยู่ที่นี่|คุณอยู่นี่/i.test(recommendation) &&
        recommendation.split('\n').some(line => mapMatches(line, destination))) return true;

    const visibleArea = mapArea(mapWindow());
    if (visibleArea) return mapMatches(visibleArea, destination);

    if (departure?.zone && zone !== departure.zone && !genericZone(zone) &&
        mapMatches(learnedFarmAreas.get(zone) || learnedFarmAreas.get(canonicalMapName(zone)), destination)) return true;

    // A game build may refresh the map header while the panel is hidden.
    const hiddenArea = departure?.area && mapArea(document.querySelector(mapSelector));
    return Boolean(zone && zone !== departure?.zone && !mapMatches(hiddenArea, departure?.area) &&
      mapMatches(hiddenArea, destination));
  }

  // ชื่อโซนซ้ำกันได้: แมพฟาร์ม "ป่ารากดำ" มีโซน "ลานกองไฟ" ชื่อเดียวกับค่าย
  // จึงต้องยืนยันด้วย map ID ของเกมก่อน แล้วค่อยใช้ชื่อโซนเป็นทางสำรอง
  function atForestCampNow() {
    const live = farmSpotGame('read');
    if (live && typeof live.map === 'string') return live.map === 'camp';
    const state = campState();
    if (state && state.mapId) return state.mapId === 'camp';
    const area = mapArea(mapWindow());
    if (area) return mapMatches(area, 'Forest Camp');
    return forestCampZone.test(currentZone() || '');
  }
  const autoOn = () => {
    const button = hudAuto();
    if (!button) return false;
    // UI ใหม่: ปุ่ม AUTO ติดคลาส on ตอนเปิดอยู่ · UI เดิมดูป้าย ON ใน [data-f="afon"]
    if (button.classList.contains('on')) return true;
    const label = button.querySelector('[data-f="afon"]');
    return Boolean(label && !label.hidden && label.getClientRects().length);
  };

  function showKnownSpots(zone = mineMapSelect.value === 'here' ? currentZone() : mineMapSelect.value) {
    const types = oreSelect.value === 'all' ? [...ores.keys()] : [oreSelect.value];
    const count = zone ? nightCampMiningSpots.inZone(zone, types).length : 0;
    knownSpotsLabel.textContent = count ? `จำจุดแร่แล้ว ${count} จุด · ${mapLabel(zone)}` : 'ยังไม่มีจุดแร่ที่จำไว้';
  }

  function gameButton(pattern, scope = document, { includeDisabled = false } = {}) {
    return [...scope.querySelectorAll('button')].find(button =>
      (includeDisabled || !button.disabled) && button.getClientRects().length &&
      getComputedStyle(button).visibility === 'visible' &&
      pattern.test(button.innerText.trim()));
  }

  function fillMapPicker(selected) {
    mapSelect.replaceChildren();
    const groups = new Map();
    const available = [];
    for (const entry of maps.values()) {
      if (isHiddenFarmMap(entry)) continue;
      available.push(entry.name);
      let group = groups.get(entry.region);
      if (!group) {
        group = document.createElement('optgroup');
        group.label = mapLabel(entry.group || 'Campfire Forest');
        groups.set(entry.region, group);
        mapSelect.append(group);
      }
      group.append(new Option(mapLabel(entry.name), entry.name));
    }
    mapSelect.value = available.includes(selected) ? selected :
      available.includes('Pumpkin Patch') ? 'Pumpkin Patch' : available[0] || '';
    // แมพหลักเปลี่ยน -> แมพสำรองต้องตัดแมพนั้นออกและล้างค่าที่ซ้ำให้
    fillBossEscapeMaps(bossEscapeMapSelect.value);
    renderMapSearch();
  }

  function isHiddenFarmMap(entry) {
    return hiddenFarmMaps.has(entry.name) || hiddenFarmMaps.has(entry.path?.at(-1));
  }

  function setMapMenu(open) {
    if (mapMenu) mapMenu.hidden = !open;
    mapPicker.setAttribute('aria-expanded', String(open));
    mapSearch.value = '';
    renderMapSearch();
  }

  function savedFarmSpot(name) {
    const id = maps.get(name)?.path?.at(-1);
    return id ? farmSpots.get(id) : [...farmSpots.values()].find(spot => spot.name === name);
  }

  function updateFarmSpotLabel() {
    const spot = savedFarmSpot(mapSelect.value);
    if (toggleFarmSpotButton) {
      toggleFarmSpotButton.textContent = spot ? 'ลบหมุด' : 'ปักหมุด';
      toggleFarmSpotButton.title = spot ? 'ลบจุดฟาร์มที่บันทึกไว้ของแมพนี้' : 'จำตำแหน่งตัวละครตอนนี้เป็นจุดฟาร์ม';
    }
    if (farmSpotLabel) farmSpotLabel.hidden = !spot;
    if (farmSpotLabel) farmSpotLabel.textContent = spot ? 'จุดที่บันทึก · ' + mapLabel(spot.zone || spot.name) : '';
  }

  function farmSpotGame(action, spot) {
    let response;
    const receive = event => { response = JSON.parse(event.detail); };
    document.addEventListener('nightcamp-helper:farm-spot-result', receive, { once: true });
    try {
      document.dispatchEvent(new CustomEvent('nightcamp-helper:farm-spot', { detail: JSON.stringify({
        action, map: spot?.map, x: spot?.x, y: spot?.y, level: spot?.level
      }) }));
    } finally {
      document.removeEventListener('nightcamp-helper:farm-spot-result', receive);
    }
    return response;
  }

  // ถาม %EXP ของแมพจากสูตรเกมเอง (NC.JobFit.mapExp ผ่าน farm-exp-page.js)
  // คืน null = เกมคำนวณแมพนี้ไม่ได้ · ห้ามแต่งเลขเอง
  function gameMapExp(mapId, heroLevel) {
    try {
      const value = farmSpotGame('map-exp', { map: mapId, level: heroLevel });
      // NC.JobFit.mapExp returns a multiplier (e.g. 0.95), while MR.Camp labels expect percent.
      return Number.isFinite(value) ? value * 100 : null;
    } catch { return null; }
  }
  function gameMapCatalog(heroLevel) {
    try {
      const value = farmSpotGame('map-catalog', { level: heroLevel });
      return Array.isArray(value) ? value : [];
    } catch { return []; }
  }

  // บอสเกิดในแมพปัจจุบัน: อ่านจากสแน็ปช็อตเกมผ่าน farm-spot-page (action 'boss')
  // คืน null = อ่านไม่ได้/ไม่มีบอส ต้องไม่หนี ไม่มีข้อมูลห้ามเดา
  function liveBossHere() {
    try {
      const found = farmSpotGame('boss');
      return Array.isArray(found) && found.length ? found[0] : null;
    } catch { return null; }
  }

  // แมพสำรองที่ปลอดภัย: มี EXP เหมาะกับเลเวล (fit) และค่า EXP เป็นบวก ไม่ใช่ดัน
  // ดันแยกด้วยโครง path: ดันมีชั้นย่อยที่ต้องเลือกต่อ ใช้เฉพาะแมพตื้นที่วาร์ปตรงได้
  // ข้อความในช่องเลือกแมพ: ชื่อแมพ + เลเวล + EXP + ความเหมาะสม (ชุดเดียวกับรายการแมพหลัก)
  // มีเฉพาะตอนแคตตาล็อกตรงเลเวลปัจจุบันเท่านั้น ไม่งั้นตัดส่วนที่ไม่มีออก ไม่แต่งเลขเอง
  function bossEscapeOptionLabel(entry) {
    const hasStats = catalogLevel !== null && catalogLevel === farmCharacterLevel();
    const approxExp = hasStats && !Number.isFinite(entry.exp) ? estimateFarmMapExp(entry.level, catalogLevel) : null;
    const expLabel = hasStats && Number.isFinite(entry.exp) ? 'EXP ' + entry.exp + '%'
      : Number.isFinite(approxExp) ? 'EXP ≈' + approxExp + '%' : '';
    const parts = [entry.level, expLabel,
      hasStats && Object.hasOwn(mapFitStates, entry.fit) ? mapFitStates[entry.fit].text : '']
      .filter(Boolean);
    return mapLabel(entry.name) + (parts.length ? ' · ' + parts.join(' · ') : '');
  }
  function fillBossEscapeMaps(choice) {
    // แมพหลักที่เลือกอยู่จะไม่โผล่ในแมพสำรอง (หนีบอสไปแมพเดียวกันไม่มีประโยชน์)
    const mainMap = mapSelect.value;
    const candidates = [...maps.values()].filter(entry => bossEscapeCandidate(entry) && entry.name !== mainMap);
    // แมพที่เหมาะกับเลเวลมาก่อน แล้ว EXP มากไปน้อย · ไม่มีข้อมูลให้เรียงตามชื่อไว้ก่อน
    const fitRank = entry => entry.fit === 'fit' ? 0 : 1;
    candidates.sort((a, b) => fitRank(a) - fitRank(b) ||
      (Number.isFinite(b.exp) ? b.exp : -1) - (Number.isFinite(a.exp) ? a.exp : -1) ||
      String(a.name).localeCompare(String(b.name)));
    bossEscapeMapSelect.innerHTML = '<option value="">— ยังไม่เลือกแมพสำรอง —</option>' +
      candidates.map(entry => `<option value="${entry.name}">${bossEscapeOptionLabel(entry)}</option>`).join('');
    bossEscapeMapSelect.value = choice && candidates.some(entry => entry.name === choice) ? choice : '';
    if (!bossEscapeMapSelect.value) bossEscapeMap = '';
    const picked = maps.get(bossEscapeMapSelect.value);
    bossEscapeSuitability.textContent = picked ? bossEscapeOptionLabel(picked) : '';
    bossEscapeSuitability.hidden = !picked;
    filterBossEscapeMaps();
  }
  function filterBossEscapeMaps() {
    if (!bossEscapeMapSelect) return;
    const query = normalizeMapName(bossEscapeMapSearch?.value || '');
    for (const option of bossEscapeMapSelect.options) {
      if (!option.value) { option.hidden = false; continue; }
      option.hidden = !!query && !normalizeMapName(option.textContent || '').includes(query);
    }
  }
  function bossEscapeCandidate(entry) {
    if (!entry || !entry.path?.length) return false;
    if (entry.name === 'Forest Camp' || /camp/i.test(entry.path.at(-1) || '')) return false;
    // ใช้ map path จาก NC.MAPS ได้ทุกความลึก; ตัวเดินทางจะไล่เลือกแต่ละชั้นตาม path
    return true;
  }
  function estimateFarmMapExp(levelText, heroLevel) {
    const levels = String(levelText || '').match(/\d+/g)?.map(Number) || [];
    if (!levels.length || !Number(heroLevel)) return null;
    const midpoint = levels.length > 1 ? (levels[0] + levels[1]) / 2 : levels[0];
    return Math.round(Math.max(20, Math.min(95, 95 - Math.abs(Number(heroLevel) - midpoint) * 4)));
  }

  function atSavedFarmSpot(spot, position = farmSpotGame('read', spot)) {
    return position?.map === spot.map && !position.walking && position.near;
  }

  async function walkToSavedFarmSpot(signal, spot, onPoll) {
    // เดินเข้าจุดปักหมุดกินยาระหว่างเดินเสมอ: ไม่มี onPoll ให้ใช้ตัวกินยาระหว่างทางนอกค่าย
    const poll = onPoll || walkHealPoll(signal);
    const position = await waitFor(signal, () => {
      const current = farmSpotGame('read', spot);
      return current?.map === spot.map && current;
    }, 8000, 'ยังยืนยันว่าเข้าแมพหรือชั้นของจุดฟาร์มไม่ได้', 150, false, poll);
    if (atSavedFarmSpot(spot, position)) return;
    const error = 'เดินไม่ถึงจุดฟาร์มที่บันทึกไว้';
    say('กำลังเดินไปจุดที่บันทึก · ' + mapLabel(spot.zone || spot.name));
    if (!farmSpotGame('walk', spot)) throw new Error(error + ' · เกมหาเส้นทางเข้าจุดไม่ได้');
    try {
      let stoppedAt;
      await waitFor(signal, () => {
        const current = farmSpotGame('read', spot);
        if (!current) return false;
        if (atSavedFarmSpot(spot, current)) return true;
        if (current.map !== spot.map) throw new Error(error + ' · ตัวละครเปลี่ยนแมพ');
        if (current.walking) stoppedAt = undefined;
        else {
          // The last position update may arrive just after the game's route ends.
          if (stoppedAt == null) stoppedAt = performance.now();
          if (performance.now() - stoppedAt >= 1000) {
            throw new Error(error + ' · ยังห่าง ' + Math.round(current.distance) + ' หน่วย');
          }
        }
      }, 45000, error, 150, false, poll);
    } catch (failure) {
      if (failure instanceof GameWaitTimeout) throw new Error(error);
      throw failure;
    } finally {
      farmSpotGame('stop');
    }
  }

  function selectedMapStatsText(entry) {
    // ป้ายบนแมพที่เลือก: EXP + ความเหมาะที่เลเวลปัจจุบันเท่านั้น (ไม่มีเลขเกมก็ไม่แสดง)
    if (!entry || catalogLevel === null || catalogLevel !== farmCharacterLevel()) return null;
    const parts = [];
    if (Number.isFinite(entry.exp)) parts.push('EXP ' + entry.exp + '%');
    else {
      const estimate = estimateFarmMapExp(entry.level, catalogLevel);
      if (Number.isFinite(estimate)) parts.push('EXP ≈' + estimate + '%');
    }
    if (Object.hasOwn(mapFitStates, entry.fit)) parts.push(mapFitStates[entry.fit].text);
    return parts.length ? parts.join(' · ') : null;
  }
  function renderMapSearch() {
    const query = normalizeMapName(mapSearch.value);
    const selectedEntry = maps.get(mapSelect.value);
    const selectedStats = selectedMapStatsText(selectedEntry);
    // ปุ่มแมพที่เลือกต้องบอก EXP/ความเหมาะทันที ไม่ต้องเปิดรายการก่อน (ค่าเดิมที่หายหลังเวลอัพจะกลับมาหลัง refreshMapExpForLevel)
    mapPicker.textContent = '';
    const pickerName = document.createElement('span');
    pickerName.textContent = mapLabel(mapSelect.value) || 'เลือกแมพฟาร์ม';
    mapPicker.append(pickerName);
    if (selectedStats) {
      const expSpan = document.createElement('span');
      expSpan.className = 'map-picker-exp';
      const estimate = estimateFarmMapExp(selectedEntry.level, catalogLevel);
      expSpan.textContent = Number.isFinite(selectedEntry.exp) ? 'EXP ' + selectedEntry.exp + '%'
        : Number.isFinite(estimate) ? 'EXP ≈' + estimate + '%' : '';
      expSpan.hidden = !Number.isFinite(selectedEntry.exp);
      expSpan.hidden = !Number.isFinite(selectedEntry.exp) && !Number.isFinite(estimate);
      expSpan.title = Number.isFinite(selectedEntry.exp) ? 'EXP จากสูตรเกมที่เลเวลปัจจุบัน' : 'ค่า EXP โดยประมาณจากช่วงเลเวลแมพ';
      mapPicker.append(expSpan);
      if (Object.hasOwn(mapFitStates, selectedEntry.fit)) {
        const fitSpan = document.createElement('span');
        fitSpan.className = 'map-picker-fit ' + selectedEntry.fit;
        fitSpan.textContent = mapFitStates[selectedEntry.fit].text;
        mapPicker.append(fitSpan);
      }
    }
    mapPicker.setAttribute('aria-label', mapSelect.value ? 'เลือกแมพฟาร์ม · ' + mapLabel(mapSelect.value) + (selectedStats ? ' · ' + selectedStats : '') : 'เลือกแมพฟาร์ม');
    hideFarmMapButton.disabled = !mapSelect.value;
    if (restoreFarmMapsButton) restoreFarmMapsButton.hidden = !hiddenFarmMaps.size;
    updateFarmSpotLabel();
    mapResults.replaceChildren();
    if (mapResults) mapResults.hidden = mapMenu.hidden;
    if (mapMenu.hidden) return;

    const words = query.split(' ');
    const hasCurrentStats = catalogLevel !== null && catalogLevel === farmCharacterLevel();
    const sort = mapSortModes[mapSort.value];
    const results = [];
    for (const entry of maps.values()) {
      if (isHiddenFarmMap(entry)) continue;
      const { name, level, exp } = entry;
      const key = normalizeMapName(name + ' ' + mapLabel(name));
      if (words.every(word => key.includes(word))) {
        const rank = query ? (key === query ? 0 : key.startsWith(query) ? 1 : 2) : Number(name !== mapSelect.value);
        const range = sort?.field === 'level' ? /^Lv (\d+)(?:–(\d+)|(\+))?$/.exec(level) : null;
        const value = sort?.field === 'level' ? Number(range?.[1]) :
          hasCurrentStats && sort?.field === 'exp' ? exp : undefined;
        const rangeEnd = range?.[3] ? Infinity : Number(range?.[2] ?? range?.[1]);
        results.push({ entry, rank, value, rangeEnd });
      }
    }
    results.sort((a, b) => {
      if (sort) {
        const hasA = Number.isFinite(a.value);
        const hasB = Number.isFinite(b.value);
        if (hasA !== hasB) return hasA ? -1 : 1;
        if (hasA && a.value !== b.value) return sort.direction * (a.value - b.value);
        if (hasA && sort.field === 'level' && a.rangeEnd !== b.rangeEnd) {
          return sort.direction * (a.rangeEnd - b.rangeEnd);
        }
      }
      return a.rank - b.rank;
    });
    for (const { entry: { name, level, exp, fit } } of results) {
      const result = document.createElement('button');
      result.type = 'button';
      result.textContent = mapLabel(name);
      const expLabel = hasCurrentStats && Number.isFinite(exp) ? 'EXP ' + exp + '%' : '';
      if (level || expLabel) {
        const metadata = document.createElement('span');
        metadata.className = 'map-result-meta';
        metadata.textContent = [level, expLabel].filter(Boolean).join(' · ');
        if (expLabel) metadata.title = 'EXP here ' + exp + '%';
        result.append(metadata);
      }
      if (hasCurrentStats && Object.hasOwn(mapFitStates, fit)) {
        result.setAttribute('data-map-fit', fit);
        const suitability = document.createElement('span');
        suitability.className = 'map-result-fit';
        suitability.textContent = mapFitStates[fit].text;
        result.append(suitability);
      }
      result.addEventListener('click', () => {
        if (mapSelect.disabled || !maps.has(name) || isHiddenFarmMap(maps.get(name))) return;
        mapSelect.value = name;
        fillBossEscapeMaps(bossEscapeMapSelect.value);
        setMapMenu(false);
        saveSettings();
        mapPicker.focus();
      });
      mapResults.append(result);
    }
    if (!results.length) {
      const message = document.createElement('small');
      message.textContent = 'ไม่พบชื่อแผนที่';
      mapResults.append(message);
    }
  }

  recordButton.addEventListener('click', async () => {
    if (!nightCampLicense.allowed()) return;
    if (recording) return recording.abort(new Error('ยกเลิกการจำรูป'));
    const canvas = visible('canvas#view');
    const ore = oreSelect.value;
    if (!canvas || run || ore === 'all') return;
    const controller = new AbortController();
    recording = controller;
    const timeout = setTimeout(() => controller.abort(new Error('หมดเวลารอคลิกสายแร่')), 18000);
    startButton.disabled = oreSelect.disabled = true;
    recordButton.textContent = 'ยกเลิก';
    try {
      say('คลิกตรงกลางก้อน ' + ore + ' เพื่อจำรูป');
      oreSamples[ore] = await nightCampMining.recordOre(canvas, controller.signal);
      saveSettings();
      say('จำรูป ' + ore + ' แล้ว');
    } catch (error) {
      say(error.message);
    } finally {
      clearTimeout(timeout);
      recording = null;
      startButton.disabled = oreSelect.disabled = false;
      fillMiningMaps(mineMapSelect.value);
    }
  });

  disclosure.addEventListener('toggle', () => {
    if (disclosure.open && modeSelect.value === 'mine') showKnownSpots();
    if (disclosure.open) refreshMapCatalog();
  });
  loadButton.addEventListener('click', loadMaps);

  document.addEventListener('nightcamp-helper:boss-travel', event => {
    let payload = null;
    try { payload = JSON.parse(event.detail); } catch { payload = null; }
    if (payload && event.target === document) requestBossTravel(payload);
  });

  // คำสั่งจาก Discord (main.js ตรวจแล้วว่าเป็นเจ้าของแอปเท่านั้นก่อนส่งมา)
  // รับเฉพาะ source 'discord' ที่มี requestId แล้วตอบกลับด้วย nightcamp-helper:remote-result รหัสเดียวกัน
  document.addEventListener('nightcamp-helper:remote-command', event => {
    if (event.target !== document) return;
    let payload = null;
    try { payload = JSON.parse(event.detail); } catch { payload = null; }
    if (!payload || payload.source !== 'discord') return;
    const requestId = typeof payload.requestId === 'string' && payload.requestId ? payload.requestId : null;
    if (!requestId) return;
    const reply = (data) => {
      try {
        console.log('__NIGHTCAMP_HELPER_REMOTE_RESULT__' + JSON.stringify({ requestId, ...data }));
      } catch { /* ignore */ }
      try {
        document.dispatchEvent(new CustomEvent('nightcamp-helper:remote-result', {
          detail: JSON.stringify({ requestId, ...data })
        }));
      } catch { /* ignore */ }
    };
    if (payload.action === 'status') {
      // อ่านสดครั้งเดียวต่อค่า: ค่าไหนอ่านไม่ได้ให้เป็น null/ว่าง แล้ว main จะบอกว่าไม่ทราบ ไม่เดาแทน
      const safe = (read, fallback) => { try { return read(); } catch { return fallback; } };
      const liveWeight = safe(() => weight(), null);
      const liveAuto = safe(() => autoOn(), null);
      const hpRatio = safe(() => healthRatio({ hudOnly: true }), null);
      const readPotions = slot => {
        const text = safe(() => visible(`#sq button[data-a="pot${slot}"] [data-f="n"]`)?.textContent.trim(), '') || '';
        return /^\d+$/.test(text) ? Number(text) : null;
      };
      const openWins = safe(() => [...document.querySelectorAll('#sq [data-sq]')]
        .filter(el => el.getClientRects().length && getComputedStyle(el).visibility === 'visible')
        .map(el => el.dataset.sq), []);
      reply({
        ok: true,
        action: 'status',
        running: Boolean(run),
        // เวลาตั้งแต่เริ่มรอบนี้ (วินาที) ใช้บอกว่ารันมานานแค่ไหนแล้ว
        runSeconds: run && runStartedAt ? Math.max(0, Math.round((performance.now() - runStartedAt) / 1000)) : null,
        auto: liveAuto,
        hpPct: hpRatio === null || hpRatio === undefined ? null : Math.round(hpRatio * 100),
        zone: safe(() => currentZone(), '') || '',
        channel: safe(() => currentChannel(), null),
        pot1: readPotions(1),
        pot2: readPotions(2),
        weightPct: liveWeight === null || liveWeight === undefined ? null : Math.round(liveWeight * 100),
        expPct: safe(() => farmDailyExpPercent(), null),
        coins: safe(() => farmDailyCoins(), null),
        openWindows: openWins.filter(Boolean),
        mode: modeSelect.value,
        mapSelected: mapSelect.value || '',
        bossTravel: Boolean(bossTravelController),
        statusText: String(status.textContent || '').trim().slice(0, 200)
      });
      return;
    }
    if (payload.action === 'stop') {
      const wasRunning = Boolean(run);
      const wasBossTravel = Boolean(bossTravelController);
      if (bossTravelController) bossTravelController.abort();
      if (run) {
        run.userStop = true;
        run.abort();
        startButton.disabled = true;
      }
      if (!wasRunning && !wasBossTravel) {
        reply({ ok: false, action: 'stop', message: 'MR.Camp ไม่ได้ทำงานอยู่' });
      } else {
        reply({ ok: true, action: 'stop', message: wasRunning ? 'กำลังหยุด MR.Camp' : 'กำลังหยุดการเดินทางไปหาบอส' });
      }
      return;
    }
    if (payload.action === 'start') {
      if (!nightCampLicense.allowed()) return reply({ ok: false, action: 'start', message: 'ยังใช้งานไม่ได้ · ตรวจไลเซนส์ก่อน' });
      if (run) return reply({ ok: false, action: 'start', message: 'MR.Camp กำลังทำงานอยู่แล้ว' });
      if (bossTravelController) return reply({ ok: false, action: 'start', message: 'กำลังเดินทางไปหาบอสอยู่ · รอให้จบก่อน' });
      if (scanning) return reply({ ok: false, action: 'start', message: 'กำลังอ่านแผนที่ · รอสักครู่' });
      if (recording) return reply({ ok: false, action: 'start', message: 'กำลังจำรูปสายแร่ · ยกเลิกก่อน' });
      if (shopTripPending) return reply({ ok: false, action: 'start', message: 'กำลังไปร้านอยู่ · รอสักครู่' });
      if (modeSelect.value === 'farm' && !mapSelect.value) {
        return reply({ ok: false, action: 'start', message: 'ยังไม่ได้เลือกแมพฟาร์ม · เปิด MR.Camp ในโปรแกรมไปเลือกก่อน' });
      }
      startButton.click();
      reply({
        ok: Boolean(run),
        action: 'start',
        message: run
          ? 'เริ่มแล้ว · ' + (modeSelect.value === 'farm' ? mapSelect.value : modeSelect.value)
          : 'เริ่มไม่สำเร็จ · ' + String(status.textContent || '').trim()
      });
      return;
    }
  });

  document.addEventListener('nightcamp-helper:boss-escape-map', event => {
    if (event.target !== document) return;
    let payload = null;
    try { payload = JSON.parse(event.detail); } catch { payload = null; }
    if (!payload || payload.source !== 'main' || typeof payload.map !== 'string') return;
    bossEscapeMap = payload.map;
    // ช่องว่างเท่านั้นถึงเติมค่ากลางลงช่อง ห้ามทับค่าที่จอนี้เลือกไว้
    if (!bossEscapeMapSelect.value && bossEscapeToggle.checked) {
      bossEscapeMapSelect.value = bossEscapeMap !== mapSelect.value && maps.has(bossEscapeMap) ? bossEscapeMap : '';
    }
  });
  try { console.log('__NIGHTCAMP_HELPER_BOSS_ESCAPE_GET__'); } catch {}

  startButton.addEventListener('click', () => {
    if (!nightCampLicense.allowed()) return say('ยังใช้งานไม่ได้ · ตรวจไลเซนส์ก่อน');
    if (scanning) return say('กำลังอ่านแผนที่ · รอสักครู่แล้วกดอีกครั้ง');
    if (recording) return say('กำลังจำรูปสายแร่ · กดยกเลิกก่อน');
    if (run) {
      run.userStop = true;
      run.abort();
      startButton.disabled = true;
      resetRestartStreak();
      return;
    }
    if (shopTripPending) return;
    resetRestartStreak();
    if (modeSelect.value === 'quest') return startHelper(followStoryQuests);
    if (modeSelect.value === 'mine') return startHelper(signal => mine(signal, miningMaterials.value === 'sell'));
    if (!mapSelect.value) return say('เลือกแมพฟาร์มหรือบันทึกจุดตรงนี้ก่อนเริ่ม');
    const destination = mapSelect.value;
    return startHelper(signal => farm(signal, destination, sellToggle.checked), destination);
  });

  restartStopButton?.addEventListener('click', () => {
    stopRestartCountdown();
    if (restartTimer) {
      clearTimeout(restartTimer);
      restartTimer = null;
    }
    if (run) {
      run.userStop = true;
      run.abort();
      startButton.disabled = true;
    }
    resetRestartStreak();
    say('ปิดเริ่มใหม่อัตโนมัติแล้ว · หยุดรอตรวจด้วยตัวเอง');
  });

  testRepairButton.addEventListener('click', () => {
    if (!nightCampLicense.allowed() || run || scanning || recording) return testBlocked();

    console.log('__NIGHTCAMP_HELPER_TEST_START__' + JSON.stringify({ at: Date.now(), action: 'repair' }));
    void startHelper(async signal => {
      await repairAtCamp(signal, farmStepRunner(signal));
      console.log('__NIGHTCAMP_HELPER_TEST_DONE__' + JSON.stringify({ at: Date.now(), action: 'repair', result: 'ok' }));
      return 'ทดสอบซ่อมอาวุธเสร็จ';
    }).catch(err => {
      console.log('__NIGHTCAMP_HELPER_TEST_ERROR__' + JSON.stringify({ at: Date.now(), action: 'repair', error: String(err && err.message || err) }));
      say('ทดสอบซ่อมอาวุธไม่สำเร็จ');
    });
  });

  testSellButton.addEventListener('click', () => {
    if (!nightCampLicense.allowed() || run || scanning || recording) return testBlocked();
    // บันทึกสิ่งที่ติ๊กไว้ก่อนเริ่มทุกครั้ง: ชื่อติ๊ก + ค่าจริงตอนกด
    const sellMaterialsToo = sellToggle.checked;
    const sellEquip = sellEquipToggle.checked;
    const depositEquip = depositEquipToggle.checked;
    const sellEquipGrades = sellEquipGradeInputs.filter(box => box.checked).map(box => Number(box.dataset.sellEquipGrade));
    const ticks = [
      sellMaterialsToo ? 'ขายวัสดุ' : null,
      sellEquip ? 'ขายอุปกรณ์' : null,
      depositEquip ? 'ฝากอุปกรณ์' : null,
    ].filter(Boolean);
    console.log('__NIGHTCAMP_HELPER_TEST_START__' + JSON.stringify({
      at: Date.now(), action: 'sell',
      ticks: {
        sellMaterials: sellMaterialsToo,
        sellEquip, sellEquipGrades,
        depositEquip,
        sellAt: Math.round(activeSellAt() * 100) + '%',
      },
    }));
    void startHelper(async signal => {
      if (!ticks.length) {
        throw new Error('ยังไม่ได้ติ๊กขายวัสดุ ขายอุปกรณ์ หรือฝากอุปกรณ์ · ติ๊กก่อนกดปุ่มนี้');
      }
      say('ทดสอบกลับร้าน: ' + ticks.join(' · ') +
        (sellEquip && sellEquipGrades.length ? ' (เกรด ' + sellEquipGrades.join(',') + ')' : ''));
      await sellMaterials(signal, farmStepRunner(signal), { warpBeforeSale: true, sellMaterialsToo });
      console.log('__NIGHTCAMP_HELPER_TEST_DONE__' + JSON.stringify({
        at: Date.now(), action: 'sell', result: 'ok', ticks: ticks.slice(),
      }));
      return 'ทดสอบกลับร้านตามที่ติ๊กเสร็จ: ' + ticks.join(' · ');
    }).catch(err => {
      console.log('__NIGHTCAMP_HELPER_TEST_ERROR__' + JSON.stringify({
        at: Date.now(), action: 'sell', ticks: ticks.slice(),
        error: String(err && err.message || err),
      }));
      say('ทดสอบกลับร้านไม่สำเร็จ');
    });
  });

  if (testCampFlowButton) {
    testCampFlowButton.addEventListener('click', () => {
      if (!nightCampLicense.allowed() || run || scanning || recording) return testBlocked();
      console.log('__NIGHTCAMP_HELPER_TEST_START__' + JSON.stringify({ at: Date.now(), action: 'campFlow' }));
      void startHelper(async signal => {
        const runStep = farmStepRunner(signal);
        // ทางเดียวกับงานจริงทุกจุด: stop AUTO + วาร์ป + เปิดร้านอยู่ใน sellMaterials โดยส่ง onTravelPoll เดียวกัน
        await sellMaterials(signal, runStep, { warpBeforeSale: true, onTravelPoll: travelHealPoll(signal), sellMaterialsToo: sellToggle.checked });
        console.log('__NIGHTCAMP_HELPER_TEST_DONE__' + JSON.stringify({ at: Date.now(), action: 'campFlow', result: 'ok' }));
        return 'ทดสอบลำดับกลับค่ายเสร็จ';
      }).catch(err => {
        console.log('__NIGHTCAMP_HELPER_TEST_ERROR__' + JSON.stringify({ at: Date.now(), action: 'campFlow', error: String(err && err.message || err) }));
        say('ทดสอบลำดับกลับค่ายไม่สำเร็จ');
      });
    });
  }

  if (testDepositEquipButton) {
    testDepositEquipButton.addEventListener('click', () => {
      if (!nightCampLicense.allowed() || run || scanning || recording) return testBlocked();

      console.log('__NIGHTCAMP_HELPER_TEST_START__' + JSON.stringify({ at: Date.now(), action: 'depositEquip' }));
      void startHelper(async signal => {
        const runStep = farmStepRunner(signal);
        await stopAutoBefore(signal, runStep, 'เกมยังไม่หยุด AUTO ก่อนฝากอุปกรณ์');
        if (!atForestCampNow()) say('กำลังวาร์ปกลับค่าย 20 เหรียญเพื่อฝากอุปกรณ์');
        await warpToForestCamp(signal, { runStep });
        say('กำลังเดินไปร้านลุงโกโก้เพื่อฝากอุปกรณ์');
        await runStep(() => openUncleCocoShop(signal, true));
        await depositEquipment(signal, runStep);
        console.log('__NIGHTCAMP_HELPER_TEST_DONE__' + JSON.stringify({ at: Date.now(), action: 'depositEquip', result: 'ok' }));
        return 'ทดสอบฝากอุปกรณ์เสร็จ';
      }).catch(err => {
        console.log('__NIGHTCAMP_HELPER_TEST_ERROR__' + JSON.stringify({ at: Date.now(), action: 'depositEquip', error: String(err && err.message || err) }));
        say('ทดสอบฝากอุปกรณ์ไม่สำเร็จ');
      });
    });
  }

  if (testSellEquipButton) {
    testSellEquipButton.addEventListener('click', () => {
      if (!nightCampLicense.allowed() || run || scanning || recording) return testBlocked();
      console.log('__NIGHTCAMP_HELPER_TEST_START__' + JSON.stringify({ at: Date.now(), action: 'sellEquip' }));
      void startHelper(async signal => {
        const runStep = farmStepRunner(signal);
        await stopAutoBefore(signal, runStep, 'เกมยังไม่หยุด AUTO ก่อนขายอุปกรณ์');
        if (!atForestCampNow()) say('กำลังวาร์ปกลับค่าย 20 เหรียญเพื่อขายอุปกรณ์');
        await warpToForestCamp(signal, { runStep });
        say('กำลังเดินไปร้านลุงโกโก้เพื่อขายอุปกรณ์');
        await runStep(() => openUncleCocoShop(signal, true));
        await sellEquipment(signal, runStep);
        console.log('__NIGHTCAMP_HELPER_TEST_DONE__' + JSON.stringify({ at: Date.now(), action: 'sellEquip', result: 'ok' }));
        return 'ทดสอบขายอุปกรณ์เสร็จ';
      }).catch(err => {
        console.log('__NIGHTCAMP_HELPER_TEST_ERROR__' + JSON.stringify({ at: Date.now(), action: 'sellEquip', error: String(err && err.message || err) }));
        say('ทดสอบขายอุปกรณ์ไม่สำเร็จ');
      });
    });
  }

  if (testWarpButton) {
    testWarpButton.addEventListener('click', () => {
      if (!nightCampLicense.allowed() || run || scanning || recording) return testBlocked();

      console.log('__NIGHTCAMP_HELPER_TEST_START__' + JSON.stringify({ at: Date.now(), action: 'warp' }));
      void startHelper(async signal => {
        const runStep = farmStepRunner(signal);
        const ok = await warpToForestCamp(signal, { runStep });
        console.log('__NIGHTCAMP_HELPER_TEST_DONE__' + JSON.stringify({ at: Date.now(), action: 'warp', result: ok ? 'ok' : 'failed' }));
        return ok ? 'ทดสอบ Warp สำเร็จ' : 'ทดสอบ Warp ไม่สำเร็จ';
      }).catch(err => {
        console.log('__NIGHTCAMP_HELPER_TEST_ERROR__' + JSON.stringify({ at: Date.now(), action: 'warp', error: String(err && err.message || err) }));
        say('ทดสอบ Warp ไม่สำเร็จ');
      });
    });
  }

  if (testRestockButton) {
    testRestockButton.addEventListener('click', () => {
      if (!nightCampLicense.allowed() || run || scanning || recording) return testBlocked();

      console.log('__NIGHTCAMP_HELPER_TEST_START__' + JSON.stringify({ at: Date.now(), action: 'restock' }));
      void startHelper(async signal => {
        const runStep = farmStepRunner(signal);
        if (restockMethod === 'buy') {
          const potions = purchaseSettings
            .map((s, index) => ({ index, size: s.size, threshold: s.threshold, quantity: s.quantity }))
            .filter(p => p.size !== 'off' && p.quantity > 0);
          if (!potions.length) throw new Error('ยังไม่ได้ตั้งค่ายาซื้อใน settings');
          await buyPotionsAtCamp(signal, { potions }, sellToggle.checked, runStep);
        } else {
          const potions = restockSettings
            .map((s, index) => ({ index, size: s.size, threshold: s.threshold, quantity: s.quantity, times: s.times }))
            .filter(p => p.size !== 'off');
          if (!potions.length) throw new Error('ยังไม่ได้ตั้งค่ายาใน settings');
          await restockAtCamp(signal, { potions }, () => false, runStep);
        }
        console.log('__NIGHTCAMP_HELPER_TEST_DONE__' + JSON.stringify({ at: Date.now(), action: 'restock', result: 'ok' }));
        return restockMethod === 'buy' ? 'ทดสอบซื้อยาสำเร็จ' : 'ทดสอบ Restock สำเร็จ';
      }).catch(err => {
        console.log('__NIGHTCAMP_HELPER_TEST_ERROR__' + JSON.stringify({ at: Date.now(), action: 'restock', error: String(err && err.message || err) }));
        say('ทดสอบ Restock ไม่สำเร็จ');
      });
    });
  }

  if (testMineButton) {
    testMineButton.addEventListener('click', () => {
      if (!nightCampLicense.allowed() || run || scanning || recording) return testBlocked();
      console.log('__NIGHTCAMP_HELPER_TEST_START__' + JSON.stringify({ at: Date.now(), action: 'mine' }));
      void startHelper(async signal => {
        const result = await mine(signal, false);
        console.log('__NIGHTCAMP_HELPER_TEST_DONE__' + JSON.stringify({ at: Date.now(), action: 'mine', result: String(result) }));
        return result || 'ทดสอบขุดแร่เสร็จ';
      }).catch(err => {
        console.log('__NIGHTCAMP_HELPER_TEST_ERROR__' + JSON.stringify({ at: Date.now(), action: 'mine', error: String(err && err.message || err) }));
        say('ทดสอบขุดแร่ไม่สำเร็จ');
      });
    });
  }

  if (testQuestButton) {
    testQuestButton.addEventListener('click', () => {
      if (!nightCampLicense.allowed() || run || scanning || recording) return testBlocked();
      console.log('__NIGHTCAMP_HELPER_TEST_START__' + JSON.stringify({ at: Date.now(), action: 'quest' }));
      void startHelper(async signal => {
        await followStoryQuests(signal);
        console.log('__NIGHTCAMP_HELPER_TEST_DONE__' + JSON.stringify({ at: Date.now(), action: 'quest', result: 'ok' }));
        return 'ทดสอบ Auto Quest เสร็จ';
      }).catch(err => {
        console.log('__NIGHTCAMP_HELPER_TEST_ERROR__' + JSON.stringify({ at: Date.now(), action: 'quest', error: String(err && err.message || err) }));
        say('ทดสอบ Auto Quest ไม่สำเร็จ');
      });
    });
  }

  testDiscordButton.addEventListener('click', () => {
    if (!nightCampLicense.allowed()) return;
    if (noDiscordNotify) {
      say('ปิดการส่ง Discord อยู่ · ติ๊ก “ไม่ส่งข้อความ Discord” ออกก่อนทดสอบ');
      return;
    }
    try {
      console.log('__NIGHTCAMP_HELPER_DISCORD_TEST__' + JSON.stringify({ at: Date.now() }));
      say('ส่งคำขอทดสอบ Discord แล้ว · ดู DM');
    } catch (err) {
      console.log('__NIGHTCAMP_HELPER_TEST_ERROR__' + JSON.stringify({ at: Date.now(), action: 'discord', error: String(err && err.message || err) }));
      say('ส่งคำขอทดสอบ Discord ไม่ได้');
    }
  });

  if (testCopyButton) {
    testCopyButton.addEventListener('click', async () => {
      const lines = [
        `MR.Camp test log — ${new Date().toLocaleString('th-TH')}`,
        `สถานะล่าสุด: ${testStatus ? testStatus.textContent : ''}`,
        '',
        ...testLogEntries.map(e => `${new Date(e.at).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })} · ${e.message}`)
      ];
      const text = lines.join('\n');
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(text);
          say('คัดลอกบันทึกแล้ว');
        } else {
          say('ไม่รองรับการคัดลอกในเบราว์เซอร์นี้');
        }
      } catch (err) {
        console.log('__NIGHTCAMP_HELPER_TEST_ERROR__' + JSON.stringify({ at: Date.now(), action: 'copy', error: String(err && err.message || err) }));
        say('คัดลอกไม่สำเร็จ');
      }
    });
  }

  function buildDebugInfoText() {
      const zone = currentZone() || '(ไม่ทราบ)';
      const w = weight();
      const weightText = w === null ? '(ไม่ทราบ)' : `${Math.round(w * 100)}%`;
      const auto = autoOn() ? 'เปิด' : 'ปิด';
      const level = farmCharacterLevel();
      const levelText = level === null ? '(ไม่ทราบ)' : `Lv.${level}`;
      const mode = modeSelect ? modeSelect.value : '(ไม่ทราบ)';
      const map = mapSelect ? (mapSelect.value || '(ยังไม่เลือก)') : '(ไม่ทราบ)';
      const equipDebugLines = equipDebugEntries.slice(-110)
        .map(e => `${new Date(e.at).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })} · ${e.message}`);
      const lines = [
        `MR.Camp Debug Info — ${new Date().toLocaleString('th-TH')}`,
        `Mode: ${mode}`,
        `Map: ${map}`,
        `Zone: ${zone}`,
        `Weight: ${weightText}`,
        `Auto: ${auto}`,
        `Level: ${levelText}`,
        `Status: ${testStatus ? testStatus.textContent : ''}`,
        '',
        '--- Test Log (ล่าสุด) ---',
        ...testLogEntries.slice(-10).map(e =>
          `${new Date(e.at).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })} · ${e.message}`
        ),
        '',
        '--- Equip Debug Dump (ล่าสุด) ---',
        ...(equipDebugLines.length ? equipDebugLines : ['(ไม่มี — ยังไม่เคยหาปุ่มเลือกหลายชิ้นไม่เจอ)']),
        '',
        '--- Farm History (ล่าสุด 5) ---',
        ...farmHistory.slice(0, 5).map(e => `${new Date(e.at).toLocaleString('th-TH')} · ${e.message}`)
      ];
      return lines.join('\n');
  }

  if (testDebugButton) {
    testDebugButton.addEventListener('click', async () => {
      const text = buildDebugInfoText();
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(text);
          say('คัดลอก Debug Info แล้ว');
        } else {
          say('ไม่รองรับการคัดลอกในเบราว์เซอร์นี้');
        }
      } catch (err) {
        console.log('__NIGHTCAMP_HELPER_TEST_ERROR__' + JSON.stringify({ at: Date.now(), action: 'debug-copy', error: String(err && err.message || err) }));
        say('คัดลอกไม่สำเร็จ');
      }
    });
  }

  // ส่งบันทึกเหตุการณ์ล่าสุดของ MR.Camp ลงไฟล์ logs/slots.log (ใช้ได้ในโหมด Night) · main เขียนผ่าน nightLogBatch
  if (testSendLogButton) {
    testSendLogButton.addEventListener('click', () => {
      try {
        console.log('__NIGHTCAMP_HELPER_LOG_DUMP__' + JSON.stringify({ at: Date.now(), text: buildDebugInfoText() }));
        say('ส่ง log ล่าสุดลงไฟล์แล้ว · ดูในโฟลเดอร์ logs');
      } catch (err) {
        console.log('__NIGHTCAMP_HELPER_TEST_ERROR__' + JSON.stringify({ at: Date.now(), action: 'send-log', error: String(err && err.message || err) }));
        say('ส่ง log ล่าสุดไม่สำเร็จ');
      }
    });
  }

  async function dismissStuckWindowsForTest(signal) {
    const closed = [];
    if (gameWindow('news')) { await dismissNewsWindow(signal); if (!gameWindow('news')) closed.push('news'); }
    if (equipSaleWindowKeys.some(gameWindow)) {
      await dismissEquipSaleWindows(signal);
      if (!equipSaleWindowKeys.some(gameWindow)) closed.push('bulk/bag/equip');
    }
    if (gameWindow('report')) {
      dismissFarmReport(signal);
      await new Promise(resolve => setTimeout(resolve, 300));
      dismissFarmReport(signal);
      if (!gameWindow('report')) closed.push('report');
    }
    if (mapWindow()) { await dismissFarmMap(signal); if (!mapWindow()) closed.push('map'); }
    if (craftWindow()) {
      try { await dismissCraftingWindow({ signal }); if (!craftWindow()) closed.push('craft'); } catch { /* ปิด Crafting ไม่สำเร็จ: ปล่อยให้สรุปสุดท้ายฟ้อง */ }
    }
    if (lifeWindow()) {
      try { await dismissLifeSkill(signal); if (!lifeWindow()) closed.push('life'); } catch { /* เช่นกัน */ }
    }
    if (autoWindow()) { closeWindow(signal, 'auto'); if (!autoWindow()) closed.push('auto'); }
    // หน้าต่างอื่นที่มีปุ่มกากบาทมาตรฐาน แต่ไม่ได้อยู่ในเส้นทางหลัก: ปิดแบบเดียวกับ closeWindow เดิม
    for (const key of ['chan', 'questdone', 'status', 'skill', 'journal']) {
      if (gameWindow(key)) {
        try { closeWindow(signal, key); } catch { /* ปุ่มปิดไม่ได้/ไม่มีปุ่ม: ข้าม */ }
        await new Promise(resolve => setTimeout(resolve, 200));
        if (!gameWindow(key)) closed.push(key);
      }
    }
    const stillOpen = [
      gameWindow('news') ? 'news' : null,
      ...equipSaleWindowKeys.filter(gameWindow),
      gameWindow('report') ? 'report' : null,
      mapWindow() ? 'map' : null,
      craftWindow() ? 'craft' : null,
      lifeWindow() ? 'life' : null,
      autoWindow() ? 'auto' : null,
      gameWindow('chan') ? 'chan' : null,
      gameWindow('questdone') ? 'questdone' : null,
      gameWindow('status') ? 'status' : null,
      gameWindow('skill') ? 'skill' : null,
      gameWindow('journal') ? 'journal' : null,
    ].filter(Boolean);
    return { closed, stillOpen };
  }



  if (testCloseNewsButton) {
    testCloseNewsButton.addEventListener('click', () => {
      if (!nightCampLicense.allowed() || run || scanning || recording) return testBlocked();

      console.log('__NIGHTCAMP_HELPER_TEST_START__' + JSON.stringify({ at: Date.now(), action: 'closeWindows' }));
      void startHelper(async signal => {
        const { closed, stillOpen } = await dismissStuckWindowsForTest(signal);
        const ok = !stillOpen.length;
        console.log('__NIGHTCAMP_HELPER_TEST_DONE__' + JSON.stringify({ at: Date.now(), action: 'closeWindows', result: ok ? 'ok' : 'failed', closed, stillOpen }));
        if (!gameWindow('news') && !equipSaleWindowKeys.some(gameWindow) && !gameWindow('report') && !mapWindow() &&
            !craftWindow() && !lifeWindow() && !autoWindow() && !closed.length) return 'ไม่มีจอที่ค้างในจอนี้';
        return ok ? 'ปิดจอที่ค้างแล้ว: ' + closed.join(', ') : 'ยังปิดไม่ได้: ' + stillOpen.join(', ');
      }).catch(err => {
        console.log('__NIGHTCAMP_HELPER_TEST_ERROR__' + JSON.stringify({ at: Date.now(), action: 'closeWindows', error: String(err && err.message || err) }));
        say('ทดสอบปิดจอที่ค้างไม่สำเร็จ');
      });
    });
  }

  if (testCloseShopButton) {
    testCloseShopButton.addEventListener('click', () => {
      if (!nightCampLicense.allowed() || run || scanning || recording) return testBlocked();

      console.log('__NIGHTCAMP_HELPER_TEST_START__' + JSON.stringify({ at: Date.now(), action: 'closeShop' }));
      void startHelper(async signal => {
        if (!shopWindowKeys.some(gameWindow)) return 'ไม่มีหน้าร้าน/คลังในจอนี้';
        await dismissSaleWindows(signal);
        const closed = !shopWindowKeys.some(gameWindow);
        console.log('__NIGHTCAMP_HELPER_TEST_DONE__' + JSON.stringify({ at: Date.now(), action: 'closeShop', result: closed ? 'ok' : 'failed' }));
        return closed ? 'ปิดร้านและคลังแล้ว' : 'ปิดร้านและคลังไม่สำเร็จ';
      }).catch(err => {
        console.log('__NIGHTCAMP_HELPER_TEST_ERROR__' + JSON.stringify({ at: Date.now(), action: 'closeShop', error: String(err && err.message || err) }));
        say('ทดสอบปิดร้านและคลังไม่สำเร็จ');
      });
    });
  }

  if (testSnapshotButton) {
    // ตัวปล่อยจริงไม่ต้องเห็นปุ่มนี้: โปรแกรมหลักตั้งธงปิดไว้แล้ว
    if (globalThis.__NIGHTCAMP_SNAPSHOT_DISABLED__) testSnapshotButton.hidden = true;
    testSnapshotButton.addEventListener('click', () => {
      requestSnapshot('manual');
      say('กำลังถ่ายจอไว้ศึกษา · ดูไฟล์ในโฟลเดอร์ logs');
    });
  }

  goShopButton.addEventListener('click', async () => {
    if (!nightCampLicense.allowed() || scanning || recording || shopTripPending || modeSelect.value !== 'farm') return;
    shopTripPending = goShopButton.disabled = true;
    try {
      if (run) {
        run.abort(switchToShop);
        startButton.disabled = true;
        await runDone;
      }
      if (nightCampLicense.allowed()) await startHelper(returnToShop);
    } finally {
      shopTripPending = goShopButton.disabled = false;
    }
  });

  // ออกจากโหมดอื่นกลับมาโหมดฟาร์ม: ถ้าเลเวลเปลี่ยนตอนอยู่โหมดอื่น ให้คำนวณ %EXP ทันที ไม่รอเปิดรายการแมพ
  // เรียกท้าย mount หลัง const hudAuto/farmCharacterLevel พร้อมแล้ว กัน ReferenceError ตอนเปิดโปรแกรม
  refreshMapCatalog();
  return (active, code) => {
    if (active) return;
    if (restockDialog.open) restockDialog.close();
    if (run && !licenseStop) {
      const message = code === 'expired' ? 'หยุดแล้ว · ไลเซนส์หมดอายุ'
        : code === 'revoked' ? 'หยุดแล้ว · ไลเซนส์ถูกระงับ' : 'หยุดแล้ว · ระบบรอยืนยันไลเซนส์';
      licenseStop = { message };
      const stopAuto = modeSelect.value === 'farm' || startedAuto;
      run.abort(licenseLocked);
      autoHandoff?.abort(licenseLocked);
      if (stopAuto) licenseStop.autoStopped = stopAutoOnLicenseLoss(startedAuto);
    }
    catalogScan?.abort(licenseLocked);
    recording?.abort(licenseLocked);
  };
}

try {
  nightCampLicense.watch(mountNightCampHelper());
} catch (e) {
  console.error('[farm.js] mount failed:', e, e.stack);
  if (document.body) {
    const d = document.createElement('div');
    d.style.cssText = 'position:fixed;top:0;left:0;z-index:2147483647;background:red;color:white;padding:8px;font-size:12px;max-width:100vw;word-break:break-all';
    d.textContent = 'MR.Camp error: ' + (e && e.message ? e.message : e) + (e && e.stack ? '\n' + e.stack.split('\n').slice(0,5).join('\n') : '');
    document.body.appendChild(d);
  }
}
