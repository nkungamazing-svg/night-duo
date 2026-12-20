/* Copyright (c) 2026 Androidmodthai. All rights reserved. */
/* SPDX-License-Identifier: LicenseRef-Androidmodthai-Proprietary */
/* Written authorization from the rights holder is required to modify, bypass licensing, or redistribute this software. See LICENSE.txt. */
// เส้นทางวาร์ป/โหลดแคตตาล็อกแมพ/คำขอไปหาบอส — แยกจาก farm.js ขั้น 6
let lastMapCatalogProbeAt = 0;
let lastCompleteMapCatalogRefreshAt = 0;
const MAP_CATALOG_REFRESH_MS = 30000;

function checkAlive() {
  if (returnToCamp()) throw new CharacterDown('ตัวละครล้ม');
}

function checkRunning(signal) {
  if (signal.aborted || ((run?.signal === signal || autoHandoff?.signal === signal) &&
    !nightCampLicense.allowed())) throw new Error('หยุดแล้ว');
}

async function waitFor(signal, read, timeoutMs, error, intervalMs = 250, recovering = false, onPoll) {
  const deadline = performance.now() + timeoutMs;
  do {
    checkRunning(signal);
    if (run?.signal === signal && modeSelect.value === 'farm') dismissFarmReport(signal);
    if (!recovering) checkAlive();
    onPoll?.();
    const result = read();
    if (result) return result;
    await new Promise(resolve => setTimeout(resolve, intervalMs));
  } while (performance.now() < deadline);
  throw new GameWaitTimeout(error);
}

function farmStepRunner(signal) {
  if (!autoRestartToggle.checked) return runOnce;
  return async function runStep(action, { allowDefeated = false, confirmationOnly = false } = {}) {
    // เพดานจบจริง: ลองปกติ farmRetryLimit ครั้ง (รอ 10 วิ) แล้วกู้ต่อ (รอ 30 วิ) ได้อีก farmRecoveryLimit ครั้ง
    // ครบเพดานแล้วโยนข้อผิดพลาดเดิมจบ ไม่วนรอ 30 วิไม่จบเหมือนเดิม
    // confirmationOnly (ยืนยันการขาย/ฝาก/ซ่อมผ่าน verifyGameAction) ยังจบที่ลองปกติครบตามเดิม ไม่เปลี่ยนพฤติกรรม
    for (let retry = 0; ; retry++) {
      try {
        return await action();
      } catch (error) {
        if (signal.aborted || !(error instanceof GameWaitTimeout)) throw error;
        const recovering = retry >= farmRetryLimit;
        if (recovering && confirmationOnly) {
          throw new Error(error.message + ` · ลองใหม่ครบ ${farmRetryLimit} ครั้งแล้ว`);
        }
        if (retry >= farmRetryLimit + farmRecoveryLimit) {
          throw new Error(error.message + ` · ลองใหม่ครบ ${farmRetryLimit + farmRecoveryLimit} ครั้งแล้ว`);
        }
        const delay = recovering ? farmRecoveryDelayMs : farmRetryDelayMs;
        const retryMessage = recovering ? 'รอกู้การทำงานต่อ' : `ลองใหม่ ${retry + 1}/${farmRetryLimit}`;
        say(`${error.message} · ${retryMessage} ใน ${delay / 1000} วินาที`);
        const retryAt = performance.now() + delay;
        const retryHeal = travelHealPoll(signal);
        await waitFor(signal, () => {
          const now = performance.now();
          if (now >= retryAt) return true;
          if (!allowDefeated) retryHeal();
          return false;
        }, delay + 1000, error.message, 250, allowDefeated);
      }
    }
  };
}

async function verifyGameAction(signal, runStep, read, timeoutMs, message, intervalMs,
  { protectFromDeath = runStep !== runOnce, onPoll } = {}) {
  try {
    return await runStep(() => waitFor(signal, read, timeoutMs, message, intervalMs, false, onPoll),
      { confirmationOnly: true });
  } catch (error) {
    // A defeat during confirmation must not send the same transaction again.
    if (protectFromDeath && error instanceof CharacterDown) throw new Error(message);
    throw error;
  }
}

async function respawn(signal, resumeMessage, runStep = runOnce, { retryClick = false } = {}) {
  startedAuto = false;
  walkingToDestination = false;
  say('ตัวละครล้ม · กำลังกลับค่าย');
  dismissFarmReport(signal);
  const characterReady = () => Boolean(hudAuto() && currentZone() && weight() !== null &&
    healthRatio({ hudOnly: true }) !== 0);
  const canReturn = action => action && !action.disabled && action.getAttribute('aria-disabled') !== 'true';
  let nextClickAt = 0;
  const requestReturn = action => {
    press(signal, action, 'กดกลับค่ายไม่ได้');
    nextClickAt = performance.now() + 5000;
  };
  await runStep(async () => {
    const button = await waitFor(signal, () => {
      const action = returnToCamp();
      if (!action) return characterReady();
      return canReturn(action) && action;
    }, 20000, 'เกมยังไม่เปิดให้กด Return to Camp', 250, true);
    if (button === true) return;
    requestReturn(button);
    await waitFor(signal, () => {
      const action = returnToCamp();
      if (!action) return characterReady();
      if (retryClick && canReturn(action) && performance.now() >= nextClickAt) requestReturn(action);
      return false;
    }, retryClick ? 60000 : 20000, 'ยังฟื้นตัวละครไม่สำเร็จ กรุณาตรวจหน้าจอเกม', 250, true);
  }, { allowDefeated: true });
  say('ฟื้นแล้ว · ' + resumeMessage);
}

function press(signal, button, error) {
  checkRunning(signal);
  if (!button || button.disabled || button.getAttribute('aria-disabled') === 'true') {
    throw new GameWaitTimeout(error);
  }
  button.click();
}

function pressWarp(signal, button, error) {
  press(signal, button, error);
  lastHelperWarpAt = performance.now();
}

// เฟรมหน้าต่างเกมปิดกากบาทที่ mousedown ก่อน click (แบบเดียวกับ closeFarmMap):
// กด click ตรง ๆ หน้าข่าวสารไม่ปิด · ส่ง mousedown ก่อน ถ้า handler กันค่าเริ่มต้นไว้ถือว่ารับแล้ว ไม่กดซ้ำ
function pressWindowClose(signal, close, error) {
  checkRunning(signal);
  if (!close || close.disabled || close.getAttribute('aria-disabled') === 'true') {
    throw new GameWaitTimeout(error);
  }
  const handled = !close.dispatchEvent(new MouseEvent('mousedown', {
    bubbles: true, cancelable: true, button: 0, buttons: 1
  }));
  if (!handled && close.isConnected) close.click();
}

function closeWindow(signal, key) {
  const window = gameWindow(key);
  if (window) pressWindowClose(signal, visible('button[data-sqb="close"]', window), 'ปิดหน้าต่างเกมไม่ได้');
}

async function openWindow(signal, action, getWindow, onPoll) {
  if (getWindow()) return getWindow();
  // UI ใหม่: ตัวเปิดแผนที่ M เป็น div ใส่ canvas ไม่ใช่ button แล้ว
  const selector = `#sq [data-a="${action}"]`;
  // หน้า AUTO ใช้ตัวช่วยตัวเปิดหน้า AUTO ตัวเดียว (เฟืองบน HUD หรือเมนูเดิม)
  const findOpener = () => action === 'auto' ? autoSettingsButton() : visible(selector);
  if (!findOpener()) {
    press(signal, visible('#sq button[data-a="menu"]'), 'ไม่พบเมนูเกม กรุณาเข้าเล่นก่อน');
  }
  const interval = onPoll ? 100 : 250;
  const menuItem = await waitFor(signal, () => findOpener() || null,
    2500, 'ไม่พบปุ่มในเมนูเกม', interval, false, onPoll);
  press(signal, menuItem, 'เปิดเมนูเกมไม่ได้');
  return waitFor(signal, getWindow, 3000, 'หน้าต่างเกมไม่เปิด', interval, false, onPoll);
}

async function loadMaps(request) {
  const duringRun = typeof request?.throwIfAborted === 'function';
  if (!nightCampLicense.allowed() || scanning || (run && !duringRun)) return;
  scanning = true;
  loadButton.disabled = true;
  if (!duringRun) startButton.disabled = true;
  catalogScan = duringRun ? null : new AbortController();
  const signal = duringRun ? request : catalogScan.signal;
  const characterLevel = farmCharacterLevel();
  const wasOpen = Boolean(mapWindow());
  let originalRegion;
  let map;
  try {
    say('กำลังอ่านแผนที่จากเกม…');
    map = await openWindow(signal, 'M', mapWindow);
    originalRegion = visible('button.tab.on[data-r]', map)?.dataset.r;
    const regions = [...map.querySelectorAll('button.tab[data-r]')]
      .filter(button => button.getClientRects().length)
      .map(button => ({ region: button.dataset.r, group: button.innerText.trim() }));
    if (!regions.length) throw new Error('ไม่พบแท็บภูมิภาค');
    const found = new Map();
    for (const region of regions) {
      if (mapWindow() !== map) throw new Error('แผนที่ปิดระหว่างโหลดรายชื่อ');
      press(signal, regionTab(map, region.region), 'เปิดภูมิภาคไม่ได้');
      const pins = await waitFor(signal, () => {
        if (!regionTab(map, region.region)?.classList.contains('on')) return null;
        const pins = mapPins(map);
        return pins.length && pins;
      }, 2500, 'อ่านแผนที่ในภูมิภาคไม่ได้');
      const visited = new Set();
      for (const { dataset: { map: id } } of pins) {
        if (visited.has(id)) continue;
        const pin = mapPins(map).find(button => button.dataset.map === id);
        if (pin) await readBranch(pin, []);
      }

      async function readBranch(button, parents) {
        const id = button.dataset.map;
        const name = await openMapDetails(signal, map, button);
        visited.add(id);
        const path = [...parents, id];
        if (visible('button[data-go="drops"]', map)) {
          found.set(name, { name, ...region, path, ...readFarmMapStats(map) });
        }
        const children = dungeonButtons(map).map(child => child.dataset.map);
        let parentOpen = true;
        for (const childId of children) {
          if (visited.has(childId)) continue;
          // Selecting a floor replaces the buttons in its parent's details.
          if (!parentOpen) await selectMap(signal, map, name, { ...region, path });
          const child = dungeonButtons(map).find(candidate => candidate.dataset.map === childId);
          if (!child) continue;
          await readBranch(child, path);
          parentOpen = false;
        }
        if (visited.size % 10 === 0) await new Promise(resolve => setTimeout(resolve, 0));
      }
    }
    if (!found.size) throw new Error('ไม่พบแผนที่ที่มีมอนสเตอร์');
    const selected = mapSelect.value;
    const selectedId = maps.get(selected)?.path?.at(-1);
    const namesById = new Map([...found.values()].map(entry => [entry.path.at(-1), entry.name]));
    for (const [name, entry] of maps) {
      const currentName = namesById.get(entry.path?.at(-1));
      if (currentName && currentName !== name) maps.delete(name);
      else {
        delete entry.exp;
        delete entry.fit;
      }
    }
    for (const entry of found.values()) maps.set(entry.name, entry);
    catalogLoaded = true;
    catalogLevel = characterLevel;
    if (typeof updateLoadButton === 'function') updateLoadButton();
    fillBossEscapeMaps(bossEscapeMapSelect.value);
    fillMapPicker(namesById.get(selectedId) || selected);
    saveSettings();
    say('พบแผนที่ฟาร์ม ' + maps.size + ' แห่ง');
  } catch (error) {
    say(error.message);
  } finally {
    try {
      if (!signal.aborted && map && mapWindow() === map) {
        if (wasOpen) regionTab(map, originalRegion)?.click();
        else closeFarmMap(signal);
      }
    } finally {
      scanning = false;
      catalogScan = null;
      if (!duringRun) loadButton.disabled = startButton.disabled = false;
      if (typeof updateLoadButton === 'function') updateLoadButton();
    }
  }
}

// ผู้ใช้สั่ง: ไม่ต้องรอเปิดรายการแมพและไม่ต้องอยู่โหมดฟาร์มเพื่อดู %EXP
// มีแคตตาล็อกที่บันทึก map id ไว้แล้ว = คำนวณ %EXP จากสูตรเกมได้ทันทีทุกเลเวล
// แคตตาล็อกยังไม่เคยโหลดจึงยังไม่มี map id ให้คำนวณ · ต้องโหลดแมพครั้งแรกอย่างเดียว
function refreshMapExpForLevel(level) {
  if (!level) return false;
  let changed = false;
  const levelChanged = level !== catalogLevel;
  const gameCatalog = gameMapCatalog(level);
  const selectedMap = mapSelect.value;
  const catalogById = new Map();
  for (const row of gameCatalog) {
    if (!row?.id || !row.name || !Array.isArray(row.path) || !row.path.length) continue;
    catalogById.set(row.id, row);
    const existing = [...maps.values()].find(entry => entry.path?.at(-1) === row.id);
    if (!existing) {
      maps.set(row.name, {
        name: row.name,
        level: row.level,
        group: row.region || 'เกม',
        region: row.region || 'เกม',
        path: row.path,
        exp: Number.isFinite(row.exp) ? row.exp : undefined,
        expTried: !Number.isFinite(row.exp),
      });
      changed = true;
    }
  }
  for (const entry of maps.values()) {
    if (levelChanged) entry.expTried = false;
    const mapId = entry.path?.at(-1);
    if (!mapId) continue;
    const catalogRow = catalogById.get(mapId);
    // A previously unavailable map may appear in NC.MAPS later; trust this fresh catalog result.
    if (entry.expTried && !Number.isFinite(catalogRow?.exp)) continue; // ไม่ลองซ้ำทุก 1 วิ
    const exp = Number.isFinite(catalogRow?.exp) ? catalogRow.exp : gameMapExp(mapId, level);
    if (Number.isFinite(exp)) {
      if (entry.exp !== exp) changed = true;
      entry.exp = exp;
    } else {
      // ค่าที่คำนวณไม่ได้เก็บเดิมไว้ (ไม่ลบ) แต่ไม่ถือเป็นค่าปัจจุบัน
      entry.expTried = true;
    }
    if (Object.hasOwn(entry, 'fit')) { delete entry.fit; changed = true; }
  }
  if (gameCatalog.length || [...maps.values()].some(entry => entry.path?.at(-1))) catalogLoaded = true;
  if (typeof updateLoadButton === 'function') updateLoadButton();
  // Mark this level attempted even when the game has no result, so we don't probe every HUD tick.
  // A later level-up clears expTried and retries with the same saved map IDs.
  catalogLevel = catalogLoaded ? level : null;
  lastCompleteMapCatalogRefreshAt = Date.now();
  // NC.MAPS is the complete source of map IDs. Rebuild both pickers after merging it,
  // including when the user has never opened the in-game map list in MR.Camp.
  fillMapPicker(selectedMap);
  saveSettings();
  return changed;
}

// คำสั่งผู้ใช้: %EXP ต้องมาก่อนเปิดรายการแมพและก่อนเปลี่ยนเลเวล ไม่รอโหมดฟาร์ม
// level ที่เห็นบน HUD เปลี่ยนจากค่าที่ใช้คำนวณครั้งล่าสุด = คำนวณใหม่ทุกแมพจาก map id ที่บันทึกไว้
// catalogLevel ยังเป็น null หลังเปิดโปรแกรมครั้งแรกก็ถือว่าเลเวลเปลี่ยน ต้องคำนวณทันที
// ถ้ายังไม่มี map id ในแคตตาล็อกเลย ให้โหลดแมพครั้งแรกตามเดิม (โหลดครั้งเดียว ไม่โหลดซ้ำทุกเลเวล)
function refreshMapCatalog() {
  if (!hudAuto()) return;
  const level = farmCharacterLevel();
  // Wait until the live HUD has populated its stable character fields before probing JobFit.
  if (level === null || weight() === null || !currentZone()) return;
  const hasMapIds = [...maps.values()].some(entry => entry.path?.at(-1));
  if (!catalogLoaded && !hasMapIds) {
    // Retry if NC.MAPS / JobFit is still booting, but don't scan it on every HUD tick.
    if (Date.now() - lastMapCatalogProbeAt >= 5000) {
      lastMapCatalogProbeAt = Date.now();
      refreshMapExpForLevel(level);
      // If game data is not ready yet, keep the existing first-load path as a fallback.
      if (!maps.size && modeSelect.value === 'farm') void loadMaps();
    }
    return;
  }
  // The game may populate NC.MAPS lazily after startup/map navigation. Refresh its full
  // catalog at a low cadence so newly available map IDs enter both pickers at this level.
  if (Date.now() - lastCompleteMapCatalogRefreshAt >= MAP_CATALOG_REFRESH_MS) {
    refreshMapExpForLevel(level);
    return;
  }
  // เห็นเลเวลปัจจุบันแล้วและยังไม่อยู่โหมดฟาร์ม: คำนวณ %EXP ของปุ่มแมพที่เลือกและรายการไว้ล่วงหน้า
  // ไม่ต้องรอผู้ใช้กดโหมดแมพหรือเปิดรายการก่อน
  if (level !== null && level !== catalogLevel) refreshMapExpForLevel(level);
  else if (level !== null && level === catalogLevel) {
    let missing = false;
    for (const entry of maps.values()) {
      if (!Number.isFinite(entry.exp) && entry.path?.at(-1) && !entry.expTried) { missing = true; break; }
    }
    if (missing) refreshMapExpForLevel(level);
  }
}

// คำขอวาร์ปไปแมพบอสจากหน้าบอสใน telemetry (main.js ส่งแมพที่หาเจอแล้วมาให้)
let bossTravelController = null;
function bossDestinationEntry(payload) {
  // ยอมรับเฉพาะแมพที่ telemetry ส่งมาแล้ว main ยืนยันกับเกม: โครง path ต้องตรง mapId ทุกชั้น
  const pathIds = Array.isArray(payload.path) ? payload.path.filter(id => typeof id === 'string' && id) : [];
  if (!payload.mapId || pathIds.at(-1) !== payload.mapId) return null;
  const byPath = (entry) => {
    const ids = entry?.path || [];
    return ids.length === pathIds.length && ids.every((id, i) => id === pathIds[i]);
  };
  let entry = [...maps.values()].find(byPath) ||
    [...maps.values()].find(e => e.path?.at(-1) === payload.mapId);
  if (!entry) {
    if (!payload.name || (!payload.region && payload.purpose !== 'map') || !pathIds.length) return null;
    entry = { name: payload.name, region: payload.region || '', path: [...pathIds] };
  }
  if (entry.path?.at(-1) !== payload.mapId) return null;
  if (Array.isArray(entry.path) && entry.path.length && !byPath(entry)) {
    entry = { ...entry, path: [...pathIds] };
  }
  // ภาคจาก main (MapWin.regOf) ชนะภาคในแคตตาล็อกที่อาจว่าง/ไม่ตรง: ไม่งั้นเลือกแท็บภาคผิดแล้วหาหมุดไม่เจอ
  if (payload.region && entry.region !== payload.region) {
    entry = { ...entry, region: payload.region };
  }
  return entry;
}
function requestBossTravel(payload) {
  // ต้องมาจาก telemetry ผ่าน main เท่านั้น: ไม่มีรหัสนี้ = ไม่เดินทางอัตโนมัติ
  if (!payload || payload.source !== 'telemetry') return;
  if (!Number.isInteger(payload.tabId)) return;
  if (typeof payload.mapId !== 'string' || !payload.mapId) return;
  if (!nightCampLicense.allowed()) return say('ยังใช้งานไม่ได้ · ตรวจไลเซนส์ก่อน');
  // ปุ่ม "ไปแมพ" จากการ์ดแนะนำใน telemetry ใช้เส้นทางเดิม แต่ข้อความต่างจากไปหาบอส
  const forMap = payload.purpose === 'map';
  // งานปัจจุบันกำลังวิ่ง: หยุดให้เองเหมือนผู้ใช้กดปุ่ม "หยุด" แล้วรอให้จบจริงก่อนไปหาบอส
  // (เดิมปฏิเสธทันที ผู้ใช้ต้องกดหยุดแล้วกดแมพบอสซ้ำเอง)
  if (scanning) return say(forMap ? 'กำลังอ่านแผนที่ · รอสักครู่แล้วกดไปแมพอีกครั้ง' : 'กำลังอ่านแผนที่ · รอสักครู่แล้วกดแมพบอสอีกครั้ง');
  if (recording) return say('กำลังจำรูปสายแร่ · กดยกเลิกก่อน');
  const entry = bossDestinationEntry(payload);
  const destination = entry?.name;
  if (!destination) return say(forMap ? 'แมพจาก telemetry ไม่ตรงกับเกม · ไม่เดินทาง' : 'แมพบอสจาก telemetry ไม่ตรงกับเกม · ไม่เดินทาง');
  if (bossTravelController) bossTravelController.abort();
  const controller = new AbortController();
  bossTravelController = controller;
  // เลิกวาร์ปเมื่อผู้ใช้กดเริ่ม MR.Camp งานปกติใหม่: กันชนกับ run หลัก
  // (run ที่สั่งหยุดเพื่อไปหาบอสในบล็อกด้านล่างไม่นับ)
  const stopRequestedRun = run;
  const giveWay = setInterval(() => { if (run && run !== stopRequestedRun) controller.abort(); }, 500);
  void (async () => {
    try {
      if (run) {
        say(forMap ? 'หยุดงานปัจจุบันแล้วไปแมพ · ' + mapLabel(entry.name) : 'หยุดงานปัจจุบันแล้วไปหาบอส · ' + mapLabel(entry.name));
        run.userStop = true;
        run.abort();
        // รอให้ runHelper จบและปล่อย UI จริงก่อนแตะหน้าจอเกม ไม่งั้นสองงานชนกัน
        let waited = 0;
        while (run && !controller.signal.aborted) {
          await new Promise(resolve => setTimeout(resolve, 200));
          waited += 200;
          if (waited >= 30000) throw new Error(forMap ? 'งานปัจจุบันยังไม่หยุด · ไม่ไปแมพ' : 'งานปัจจุบันยังไม่หยุด · ไม่ไปหาบอส');
        }
        if (controller.signal.aborted) return;
      }
      const runStep = farmStepRunner(controller.signal);
      await runStep(async () => {
        if (forMap) await stopAutoBefore(controller.signal, runStep, 'เกมยังไม่หยุด AUTO ก่อนไปแมพ');
        else await stopAutoBefore(controller.signal, runStep, 'เกมยังไม่หยุด AUTO ก่อนไปหาบอส');
      });
      const label = forMap ? 'แมพ' : (payload.bossName ? 'บอส ' + payload.bossName : 'แมพบอส');
      say(forMap
        ? 'กำลังไปแมพ · ' + mapLabel(destination) + ' · จาก telemetry'
        : 'กำลังไปหา' + label + ' · ' + mapLabel(destination) + ' · จาก telemetry');
      if (!farmWarpToggle.checked) say('ไม่ได้ติ๊ก "วาร์ปเมื่อทำได้" · จะเดินไปแทน');
      maps.set(destination, entry);
      mapSelect.value = destination;
      if (forMap) {
        // ไปแมพจากการ์ดแนะนำ: จำแมพนี้เป็นแมพฟาร์มทันที ให้ MR.Camp ทำงานแมพนี้ต่อ
        // ห้าม fillMapPicker กลางเส้นทาง: การสร้าง options ใหม่ทำให้ travel พัง
        saveSettings();
      }
      const warpPlan = farmWarpToggle.checked ? { revivedAt: null, sent: false } : null;
      await runStep(() => travel(controller.signal, destination, null, warpPlan, null));
      if (controller.signal.aborted) return;
      const liveAfter = farmSpotGame('read');
      const bossMapId = entry.path?.at(-1);
      if (bossMapId && liveAfter?.map && liveAfter.map !== bossMapId) {
        return say((forMap ? 'ยังไม่ถึงแมพ · อยู่ ' : 'ยังไม่ถึงแมพบอส · อยู่ ') + (liveAfter.map || 'ไม่ทราบแมพ'));
      }
      // ถึงแมพแล้ว: เปิด AUTO ทันทีด้วยทางเดิมของสายฟาร์ม (Whole Map + มอนทั้งหมด)
      // เช็ก map id จริงก่อน: อ่านได้แต่ไม่ตรง = ยังไม่เปิดเด็ดขาด
      if (bossMapId && liveAfter?.map === bossMapId) {
        say((forMap ? 'map id ตรงแมพ · ถึง ' : 'map id ตรงแมพบอส · ถึง ') + mapLabel(destination) + ' แล้ว · กำลังเปิด AUTO');
      } else {
        say(forMap ? 'ถึง' + mapLabel(destination) + 'แล้ว · กำลังเปิด AUTO' : 'ถึงแมพของ' + label + 'แล้ว · กำลังเปิด AUTO');
      }
      if (!autoOn()) {
        await runStep(() => startFarming(controller.signal, null, null));
      }
      say(forMap
        ? 'กำลังฟาร์มที่ ' + mapLabel(destination) + ' · ไปแมพจาก telemetry'
        : 'กำลังฟาร์มที่ ' + mapLabel(destination) + ' · แมพบอส · ไม่กลับไปฟาร์มเดิม');
    } catch (error) {
      if (!controller.signal.aborted) say((forMap ? 'ไปแมพไม่สำเร็จ · ' : 'ไปหาบอสไม่สำเร็จ · ') + (error?.message || error));
    } finally {
      clearInterval(giveWay);
      if (bossTravelController === controller) bossTravelController = null;
    }
  })();
}

async function waitForPostReviveWarp(signal, revivedAt, onPoll) {
  const readyAt = Math.max((revivedAt ?? 0) + postReviveWarpSettleMs, lastHelperWarpAt + helperWarpCooldownMs);
  const ready = () => performance.now() >= readyAt && farmSpotGame('warp-ready') !== false;
  if (ready()) return;
  say('ฟื้นแล้ว · กำลังรอเกมพร้อมวาร์ป');
  try {
    await waitFor(signal, ready, 6000, 'เกมยังไม่พร้อมวาร์ปหลังฟื้นตัวละคร', 100, false, onPoll);
  } catch (error) {
    // รอครบแล้วยังไม่ขึ้นพร้อมวาร์ป: ถ้าตัวละครไม่ตายและอยู่ที่ค่าย/จุดเกิดแล้ว ให้เดินหน้าต่อ
    // การเปิดแผนที่และกดวาร์ปขั้นต่อไปเช็กปุ่มจริงอีกชั้นอยู่แล้ว ไม่ติดอยู่หน้าขั้นรอนี้
    const alive = !(returnToCamp()) && healthRatio({ hudOnly: true }) !== 0;
    if (!(error instanceof GameWaitTimeout) || !alive || !atForestCampNow()) throw error;
  }
}

async function confirmFarmWarp(signal, destination, departure, arrived, spot, onPoll, afterRevive, watching) {
  const checkAfter = performance.now() + 8000;
  const outcome = await waitFor(signal, () => {
    if (arrived(departure)) return 'arrived';
    if (watching) {
      const state = farmSpotGame('warp-state');
      if (state === 'not-queued' || state === 'temporary-refusal' || state === 'refused') return state;
    }
    // A different subzone inside camp is not evidence of arrival after reviving.
    const zone = currentZone();
    if (performance.now() >= checkAfter && (spot ? farmSpotGame('read') : zone)) return 'unconfirmed';
    if (!afterRevive && !spot && zone && zone !== departure.zone) return 'unconfirmed';
  }, 10000, 'เกมยังโหลดหลังสั่งวาร์ปไป ' + mapLabel(destination), 150, false, onPoll);
  if (outcome !== 'unconfirmed' || spot) return outcome;
  await openWindow(signal, 'M', mapWindow, onPoll);
  const readUntil = performance.now() + 1500;
  await waitFor(signal, () => arrived(departure) || performance.now() >= readUntil,
    1800, 'ยังอ่านตำแหน่งหลังวาร์ปไม่ได้', 100, false, onPoll);
  return arrived(departure) ? 'arrived' : 'unconfirmed';
}

// จุดวาร์ปใกล้ปลายทางที่สุดตามเส้นทางแมพ: ancestor ร่วมที่ยาวที่สุดของ path ปลายทาง
// (แมพที่ยังไม่เคยไปจะไม่มีปุ่มวาร์ป แต่แมพพ่อ/ปู่บนเส้นทางมักวาร์ปได้)
function nearestWarpAncestors(entry) {
  const path = Array.isArray(entry?.path) ? entry.path.filter(id => typeof id === 'string' && id) : [];
  if (path.length < 2) return [];
  const targetId = path.at(-1);
  const byId = new Map();
  for (const candidate of maps.values()) {
    const cpath = Array.isArray(candidate.path) ? candidate.path.filter(id => typeof id === 'string' && id) : [];
    if (cpath.length) byId.set(cpath.at(-1), candidate);
  }
  const out = [];
  for (let shared = path.length - 1; shared >= 1; shared--) {
    const ancestorId = path[shared - 1];
    if (ancestorId === targetId) continue;
    const candidate = byId.get(ancestorId) || { name: ancestorId, region: entry.region, path: path.slice(0, shared) };
    const cpath = candidate.path || [];
    if (cpath.length && cpath.length !== shared) continue;
    if (!cpath.every((mapId, index) => mapId === path[index])) continue;
    out.push({ entry: candidate, id: ancestorId, shared, remaining: path.length - shared });
  }
  return out.sort((a, b) => b.shared - a.shared);
}

function nearestWarpAncestor(entry) {
  return nearestWarpAncestors(entry)[0] || null;
}

// ตัวหมายบนหมุดแมพ: เกมบอกตรง ๆ ว่าแมพนั้น "เคยมาแล้ว · วาร์ปได้"
// UI เดิมอยู่บน <i class="mw-seen" data-nat-title=...> UI ใหม่ย้ายไป title= ตรง ๆ
function warpablePinIds(map) {
  const ids = new Set();
  const scope = map && map.querySelectorAll ? map : document;
  for (const mark of scope.querySelectorAll('i.mw-seen')) {
    const title = mark.getAttribute('data-nat-title') || mark.getAttribute('title') || '';
    if (!title.includes('เคยมาแล้ว') || !title.includes('วาร์ปได้')) continue;
    const pin = mark.closest('button[data-map]');
    const id = pin?.dataset.map;
    if (typeof id === 'string' && id) ids.add(id);
  }
  return ids;
}

function nearbyWarpablePins(map, targetId, seenById) {
  const panel = mapWindow() || map;
  if (!panel || !targetId || !seenById || !seenById.size) return [];
  const pins = mapPins(panel);
  const targetPin = pins.find(pin => pin.dataset.map === targetId);
  if (!targetPin) return [];
  const targetRect = targetPin.getBoundingClientRect();
  const byId = new Map();
  for (const candidate of maps.values()) {
    const candidateId = candidate.path?.at(-1);
    if (typeof candidateId === 'string' && candidateId) byId.set(candidateId, candidate);
  }
  const targetEntry = byId.get(targetId);
  return pins
    .filter(pin => pin.dataset.map && pin.dataset.map !== targetId && seenById.has(pin.dataset.map))
    .map(pin => {
      const rect = pin.getBoundingClientRect();
      return {
        id: pin.dataset.map,
        entry: byId.get(pin.dataset.map) || { name: mapName(pin) || pin.dataset.map, region: targetEntry?.region, path: [pin.dataset.map] },
        distance: Math.hypot(rect.left + rect.width / 2 - targetRect.left - targetRect.width / 2, rect.top + rect.height / 2 - targetRect.top - targetRect.height / 2)
      };
    })
    .filter(item => item.entry?.name)
    .sort((a, b) => a.distance - b.distance);
}

// ป้าย "ทางไป N วาร์ป:" ใน HUD เกม (#sq [data-a="w-map"] .xl) บอก chain จริงจากเกม
// ตัวอย่าง: ทางไป 4 วาร์ป: A > B > C > D (ลูกศร <i class="qi" data-q="chev_r"> คั่น)
// ใช้ป้ายนี้หาจุดวาร์ปใกล้ปลายทาง แทนการเดาจากระยะหมุดบนหน้าจอ
function routeHintText() {
  // ป้าย "ทางไป N วาร์ป:" อยู่ได้ทั้งบน HUD (#sq) และในหน้าต่างแผนที่
  // หา .xl ตัวที่ข้อความมี "ทางไป" จริง ไม่สนว่าแผนที่เปิดอยู่หรือไม่
  const candidates = document.querySelectorAll('#sq [data-a="w-map"] .xl, [data-a="w-map"] .xl, .xl');
  let el = [...candidates].find(node => /ทางไป|Route/i.test(node.textContent || ''));
  if (!el) {
    const box = document.querySelector('#sq [data-a="w-map"]');
    if (box && /ทางไป|Route/i.test(box.textContent || '')) el = box;
  }
  if (!el) return '';
  // ชื่อแมพอยู่ใน <b> คั่นด้วย <i class="qi" data-q="chev_r"> (ไม่มีข้อความ)
  // textContent จึงติดกันหมด ต้องแทรกตัวคั่นก่อนอ่าน
  const clone = el.cloneNode(true);
  for (const icon of clone.querySelectorAll('i.qi')) {
    icon.replaceWith(document.createTextNode(' > '));
  }
  return clone.textContent.replace(/\s+/g, ' ').trim();
}

function routeHintChain() {
  const text = routeHintText();
  const match = text.match(/ทางไป\s*\d+\s*วาร์ป\s*:\s*(.+)|Route[^:]*:\s*(.+)/i);
  const body = (match?.[1] || match?.[2] || '').trim();
  if (!body) return [];
  const parts = body.split(/[>›»]/).map(name => name.trim()).filter(Boolean);
  if (parts.length > 1) return parts;
  // ไม่มีตัวคั่น (ชื่อแมพติดกัน): แยกด้วยชื่อแมพที่รู้จักใน catalog
  const known = new Set();
  for (const entry of maps.values()) {
    known.add(entry.name);
    if (thaiMapNames[entry.name]) known.add(thaiMapNames[entry.name]);
  }
  for (const thai of Object.values(thaiMapNames)) known.add(thai);
  const names = [...known].filter(name => name.length > 1).sort((a, b) => b.length - a.length);
  const out = [];
  let rest = body;
  while (rest) {
    const hit = names.find(name => rest.startsWith(name));
    if (hit) {
      out.push(hit);
      rest = rest.slice(hit.length).trim();
    } else {
      const space = rest.indexOf(' ');
      if (space < 0) break;
      rest = rest.slice(space + 1).trim();
    }
  }
  return out.length > 1 ? out : parts;
}

// หา entry ใน catalog จากชื่อที่ป้าย "ทางไป" บอก (รองรับชื่อไทย/อังกฤษ)
function routeHintEntries() {
  const chain = routeHintChain();
  const out = [];
  for (const name of chain) {
    const entry = maps.get(name) || maps.get(canonicalMapName(name)) ||
      [...maps.values()].find(candidate => mapMatches(candidate.name, name) || mapMatches(name, candidate.name));
    if (entry && !out.some(item => item.entry === entry)) out.push({ name, entry, id: entry.path?.at(-1) });
  }
  return out;
}

async function nearestWarpButton(signal, map, nearId, assistBeforeAuto) {
  await waitForWarpCooldown();
  const ready = () => {
    const panel = mapWindow() || map;
    const button = panel && visible(`button[data-warp="${CSS.escape(nearId)}"]`, panel);
    const price = button?.innerText.trim() || '';
    return button && !button.disabled && button.getAttribute('aria-disabled') !== 'true' &&
      /(?:\d|ฟรี|free)/i.test(price) && { button, price };
  };
  try {
    return await waitFor(signal, ready, 6000, 'จุดใกล้สุดยังไม่มีปุ่มวาร์ปที่กดได้', 150, false, assistBeforeAuto);
  } catch (error) {
    if (error instanceof GameWaitTimeout) return null;
    throw error;
  }
}

async function travel(signal, destination, assistBeforeAuto, warpPlan, spot) {
  // ผู้เรียกที่ส่ง assistBeforeAuto มาจะได้ยา+เช็กความจำเป็นเดิมผ่านตัวนั้น
  // ผู้เรียกที่ส่ง null (ไปแมพบอส/หนีบอส) เดิมไม่มีตัวกินยาระหว่างเดินเลย:
  // เติมเฉพาะตัวกินยาระหว่างทาง (เคารพติ๊ก+เกณฑ์เดิม) ห้ามเรียก checkFarmNeeds ของสายฟาร์ม
  assistBeforeAuto = assistBeforeAuto || walkHealPoll(signal);
  // Saved points use the game world's map ID. The map header can still show the previous world.
  const preferWarp = warpPlan && !warpPlan.sent;
  const afterRevive = warpPlan && warpPlan.revivedAt !== null;
  const entry = maps.get(destination);
  let targetMap = spot?.map || entry?.path?.at(-1);
  const arrived = departure => {
    // ยืนยันด้วย map ID จากเกมก่อนเสมอ: ชื่อโซนในเกมไทยอาจเป็น "ลานหินเล็ก"
    // หรือ "ทางเข้า..." ทำให้การเทียบชื่อพลาดแล้ว MC เข้าใจว่ายังเดินทางอยู่
    const live = farmSpotGame('read');
    const actualMap = live?.map;
    if (targetMap && actualMap) return actualMap === targetMap;
    if (actualMap === 'camp' && !forestCampZone.test(destination)) return false;
    return atDestination(destination, departure);
  };
  // เช็กถึงจุดวาร์ปใกล้สุด: เชื่อ live map id ก่อน ชื่อโซนเป็นทางสำรอง (ใช้ร่วม 3 จุดใน travel)
  const arrivedNearWarp = (nearId, name, departure) => () => {
    const live = farmSpotGame('read')?.map;
    return live ? live === nearId : atDestination(name, departure);
  };
  if (preferWarp && afterRevive && !arrived()) await waitForPostReviveWarp(signal, warpPlan.revivedAt, assistBeforeAuto);
  if (spot) {
    await waitFor(signal, () => farmSpotGame('read'), 8000,
      'ยังอ่านตำแหน่งตัวละครก่อนเดินทางไม่ได้', 150, false, assistBeforeAuto);
  }
  if (!arrived()) {
    let map = await openWindow(signal, 'M', mapWindow);
    if (arrived()) {
      if (mapMatches(mapArea(map), destination)) rememberFarmArea(currentZone(), destination);
    } else {
      let id = await selectMap(signal, map, destination, entry);
      if (spot && id !== spot.map) throw new Error('แผนที่หรือชั้นที่เลือกไม่ตรงกับจุดฟาร์มที่บันทึกไว้');
      // ใช้ id จริงที่เกมเลือก เพื่อยืนยันการวาร์ปโดยไม่ต้องพึ่งชื่อโซนภาษาไทย
      targetMap = id;
      const warpButton = () => {
        const panel = mapWindow();
        return panel && visible(`button[data-warp="${CSS.escape(id)}"]`, panel);
      };
      const warpOffer = () => {
        const button = warpButton();
        const price = button?.innerText.trim() || '';
        // The game prints the cost as "20 เหรียญ" (Thai) or "Warp · 20" / "Free" (English).
        return button && !button.disabled && button.getAttribute('aria-disabled') !== 'true' &&
          /(?:\d|ฟรี|free)/i.test(price) && { button, price };
      };
      const readWarpOffer = async () => {
        const offer = warpOffer();
        if (offer || !afterRevive || !warpButton()) return offer;
        say('กำลังรอราคาและปุ่มวาร์ปไป ' + mapLabel(destination));
        try {
          return await waitFor(signal, warpOffer, 1800, 'ปุ่มวาร์ปยังใช้งานไม่ได้', 100, false, assistBeforeAuto);
        } catch (error) {
          if (!(error instanceof GameWaitTimeout) || signal.aborted) throw error;
          return null;
        }
      };
      let offer = preferWarp && await readWarpOffer();
      if (preferWarp && afterRevive && !offer) {
        say(warpButton() ? 'ปุ่มวาร์ปยังใช้งานไม่ได้ · เดินต่อ' : 'ไม่พบปุ่มวาร์ปไป ' + mapLabel(destination) + ' · เดินต่อ');
      }
      for (let attempt = 0; offer && attempt < warpAttemptLimit; attempt++) {
        const departure = { zone: currentZone(), area: mapArea(map), map: farmSpotGame('read')?.map ?? null };
        say('กำลังวาร์ปไป ' + mapLabel(destination) + ' · ' + offer.price.replace(/\s+/g, ' '));
        const watching = afterRevive && farmSpotGame('warp-watch', { map: id }) === true;
        let outcome;
        try {
          pressWarp(signal, offer.button, 'กดวาร์ปไป ' + mapLabel(destination) + ' ไม่ได้');
          warpPlan.sent = true; // Warp that never moved the character may be tried again below.
          if (watching) farmSpotGame('warp-state'); // Restore the native send function immediately after the click.
          outcome = await confirmFarmWarp(signal, destination, departure, arrived, spot,
            assistBeforeAuto, afterRevive, watching);
        } finally {
          if (watching) farmSpotGame('warp-unwatch');
        }
        if (outcome === 'arrived') {
          if (mapMatches(mapArea(mapWindow()), destination)) rememberFarmArea(currentZone(), destination);
          await dismissFarmMap(signal);
          return;
        }
        // ตรวจว่าเกมย้ายแมพจริงไหม: ถ้ายังอยู่แมพเดิม (เช่นเซิร์ฟปิงเยอะ) ให้ลองวาร์ปใหม่
        const liveMap = farmSpotGame('read')?.map ?? null;
        const sameMap = !liveMap || !departure.map || liveMap === departure.map;
        if (sameMap && attempt + 1 < warpAttemptLimit) {
          say('ยังอยู่แมพเดิมหลังวาร์ป · ลองวาร์ปใหม่ ' + (attempt + 1) + '/' + (warpAttemptLimit - 1));
          await waitForPostReviveWarp(signal, warpPlan.revivedAt, assistBeforeAuto);
          map = await openWindow(signal, 'M', mapWindow, assistBeforeAuto);
          if (arrived(departure)) {
            await dismissFarmMap(signal);
            return;
          }
          id = await selectMap(signal, map, destination, entry);
          offer = await readWarpOffer();
          if (!offer) say('ปุ่มวาร์ปยังใช้งานไม่ได้ · เดินต่อ');
          continue;
        }
        if (afterRevive) {
          say(outcome === 'unconfirmed' ? 'เกมยังไม่ยืนยันว่าถึงแมพหลังวาร์ป · เดินต่อ' : 'เกมไม่รับวาร์ป · เดินต่อ');
        } else if (attempt > 0) {
          say('วาร์ปไม่สำเร็จ ' + (attempt + 1) + ' รอบ · เดินไปแทน');
        }
        map = await openWindow(signal, 'M', mapWindow, assistBeforeAuto);
        if (arrived(departure)) {
          await dismissFarmMap(signal);
          return;
        }
        id = await selectMap(signal, map, destination, entry);
        offer = null;
      }
      if (afterRevive && mapWindow() !== map) {
        map = await openWindow(signal, 'M', mapWindow, assistBeforeAuto);
        id = await selectMap(signal, map, destination, entry);
      }
      if (atDestination(destination, { zone: null, area: null })) {
        if (mapMatches(mapArea(mapWindow()), destination)) rememberFarmArea(currentZone(), destination);
        await dismissFarmMap(signal);
        return;
      }
      // วาร์ปตรงปลายทางไม่ได้ (ยังไม่เคยไป): หาจุดวาร์ปใกล้สุดบนเส้นทางก่อนเดิน
      if (preferWarp && !spot) {
        if (!catalogLoaded && !scanning) {
          say('ยังไม่มีรายการแมพ · กำลังอ่านจากเกมเพื่อหาจุดวาร์ปใกล้สุด');
          await loadMaps(signal);
        }
        const liveEntry = maps.get(destination) || entry;
        const seenById = warpablePinIds(mapWindow() || map);
        const ancestors = nearestWarpAncestors(liveEntry)
          .sort((a, b) => (seenById.has(b.id) ? 1 : 0) - (seenById.has(a.id) ? 1 : 0));
        const nearby = nearbyWarpablePins(mapWindow() || map, id, seenById);
        // ป้าย "ทางไป" บอก chain จริง แต่ป้ายจะขึ้นหลังกดปุ่มนำทางเท่านั้น
        // (button[data-route="<ปลายทาง>"] ชื่อ "นำทางไปที่นี่") ต้องกดนำทางก่อนอ่านป้าย
        let routeChain = routeHintChain();
        if (!routeChain.length) {
          const panel = mapWindow() || map;
          const routeBtn = panel && (visible('button[data-route="' + CSS.escape(id) + '"]', panel) ||
            gameButton(ThaiPatterns.navigateHere, panel));
          if (routeBtn && !routeBtn.disabled) {
            press(signal, routeBtn, 'กดปุ่มนำทางไปที่นี่ไม่ได้');
            say('กดนำทางก่อนดูเส้นทาง · ไป ' + mapLabel(destination));
            try {
              await waitFor(signal, () => routeHintChain().length ? true : null, 4000, '', 250, false, assistBeforeAuto);
            } catch (routeError) {
              if (signal.aborted || !(routeError instanceof GameWaitTimeout)) throw routeError;
            }
            routeChain = routeHintChain();
            if (!routeChain.length) {
              say('กดนำทางแล้วแต่ป้ายทางไปยังไม่ขึ้น · ลองวิธีอื่นต่อ');
            }
          }
        }
        const routeEntries = routeHintEntries();
        // ลองทุกจุดในสาย "ทางไป" จากใกล้ปลายทางสุดไปไกลสุด:
        // จุดใกล้สุดวาร์ปไม่ได้ (ยังไม่เคยไป) ให้ลองจุดถัดไป ไม่ใช่เดินจากจุดปัจจุบันทันที
        const routeCandidates = routeEntries.slice().reverse()
          .filter((item, index, arr) => item.id && item.id !== id &&
            !mapMatches(item.entry.name, destination) &&
            arr.findIndex(other => other.id === item.id) === index);
        const routeNear = routeCandidates[0] || null;
        if (routeNear) {
          say('ป้ายทางไปบอกจุดใกล้สุด ' + mapLabel(routeNear.entry.name) + ' · chain: ' + routeChain.map(name => mapLabel(name)).join(' > '));
        }
        if (!ancestors.length && !nearby.length && !routeNear) {
          say('ไม่รู้จักเส้นทางพ่อของแมพนี้ · ไม่ลองจุดวาร์ปใกล้สุด และไม่มีหมุดข้างๆ ที่วาร์ปได้');
          map = await openWindow(signal, 'M', mapWindow, assistBeforeAuto);
          id = await selectMap(signal, map, destination, liveEntry);
          targetMap = id;
        } else if (routeNear && !ancestors.length) {
          let warpedRoute = false;
          for (let ci = 0; ci < routeCandidates.length; ci++) {
            const routeCand = routeCandidates[ci];
            if (signal.aborted) throw new Error('หยุดแล้ว');
            if (ci === 0) {
              say('วาร์ปตรงไป ' + mapLabel(destination) + ' ไม่ได้ · ใช้จุดใกล้สุดตามป้ายทางไป ' + mapLabel(routeCand.entry.name));
            } else {
              say('จุดใกล้สุดตามป้ายทางไปวาร์ปไม่ได้ · ลองจุดถัดไปตามป้ายทางไป ' + mapLabel(routeCand.entry.name));
            }
            let nearId;
            let nearOffer = null;
            try {
              map = await openWindow(signal, 'M', mapWindow, assistBeforeAuto);
              nearId = await selectMap(signal, map, routeCand.entry.name, routeCand.entry);
              nearOffer = await nearestWarpButton(signal, map, nearId, assistBeforeAuto);
            } catch (nearError) {
              if (signal.aborted || !(nearError instanceof GameWaitTimeout)) throw nearError;
              nearOffer = null;
            }
            if (!nearOffer) {
              say('จุดตามป้ายทางไป ' + mapLabel(routeCand.entry.name) + ' วาร์ปไม่ได้ · ลองจุดถัดไปตามป้ายทางไป');
              continue;
            }
            say('กำลังวาร์ปไปจุดใกล้สุด ' + mapLabel(routeCand.entry.name) + ' · ' + nearOffer.price.replace(/\s+/g, ' ') + ' · ตามป้ายทางไป');
            await waitForWarpCooldown();
            const dep = { zone: currentZone(), area: mapArea(map), map: farmSpotGame('read')?.map ?? null };
            pressWarp(signal, nearOffer.button, 'กดวาร์ปไปจุดตามป้ายทางไปไม่ได้');
            warpPlan.sent = true;
            try {
              await waitFor(signal, arrivedNearWarp(nearId, routeCand.entry.name, dep), 12000, 'วาร์ปไปจุดตามป้ายทางไปไม่สำเร็จ', 250, false, assistBeforeAuto);
              say('ถึงจุดใกล้สุดตามป้ายทางไปแล้ว · เดินต่อไป ' + mapLabel(destination));
              warpedRoute = true;
              break;
            } catch (nearError) {
              if (signal.aborted || !(nearError instanceof GameWaitTimeout)) throw nearError;
              say('วาร์ปไปจุดใกล้สุดตามป้ายทางไปไม่สำเร็จ · ลองจุดถัดไปตามป้ายทางไป');
            }
          }
          if (!warpedRoute) say('จุดใกล้สุดตามป้ายทางไปทุกจุดวาร์ปไม่ได้ · เดินจากจุดปัจจุบัน');
          map = await openWindow(signal, 'M', mapWindow, assistBeforeAuto);
          id = await selectMap(signal, map, destination, entry);
          targetMap = id;
        } else if (!ancestors.length) {
          say('วาร์ปตรงไป ' + mapLabel(destination) + ' ไม่ได้ · หาจุดวาร์ปใกล้สุดข้างๆ ' + mapLabel(nearby[0].entry.name));
          let warpedNearby = false;
          for (const nearPin of nearby.slice(0, 3)) {
            if (signal.aborted) throw new Error('หยุดแล้ว');
            let nearId;
            let nearOffer = null;
            try {
              map = await openWindow(signal, 'M', mapWindow, assistBeforeAuto);
              nearId = await selectMap(signal, map, nearPin.entry.name, nearPin.entry);
              nearOffer = await nearestWarpButton(signal, map, nearId, assistBeforeAuto);
            } catch (nearError) {
              if (signal.aborted || !(nearError instanceof GameWaitTimeout)) throw nearError;
              nearOffer = null;
            }
            if (!nearOffer) {
              say('หมุดข้างๆ ' + mapLabel(nearPin.entry.name) + ' วาร์ปไม่ได้ · ลองหมุดถัดไป');
              continue;
            }
            say('กำลังวาร์ปไปหมุดข้างๆ ' + mapLabel(nearPin.entry.name) + ' · ' + nearOffer.price.replace(/\s+/g, ' ') + ' · ตัวหมายวาร์ปได้');
            await waitForWarpCooldown();
            const dep = { zone: currentZone(), area: mapArea(map), map: farmSpotGame('read')?.map ?? null };
            pressWarp(signal, nearOffer.button, 'กดวาร์ปไปหมุดข้างๆ ไม่ได้');
            warpPlan.sent = true;
            try {
              await waitFor(signal, arrivedNearWarp(nearId, nearPin.entry.name, dep), 12000, 'วาร์ปไปหมุดข้างๆ ไม่สำเร็จ', 250, false, assistBeforeAuto);
              say('ถึงหมุดข้างๆ แล้ว · เดินต่อไป ' + mapLabel(destination));
              warpedNearby = true;
            } catch (nearError) {
              if (signal.aborted || !(nearError instanceof GameWaitTimeout)) throw nearError;
              say('วาร์ปไปหมุดข้างๆ ไม่สำเร็จ · เดินจากจุดปัจจุบัน');
            }
            break;
          }
          if (!warpedNearby) say('จุดใกล้สุดวาร์ปไม่ได้ · เดินจากจุดปัจจุบัน');
          map = await openWindow(signal, 'M', mapWindow, assistBeforeAuto);
          id = await selectMap(signal, map, destination, entry);
          targetMap = id;
        } else {
        for (const near of ancestors) {
          if (signal.aborted) throw new Error('หยุดแล้ว');
          if (near.id === id) continue;
          if (near === ancestors[0]) {
            say('วาร์ปตรงไป ' + mapLabel(destination) + ' ไม่ได้ · หาจุดวาร์ปใกล้สุด');
          }
          let nearId;
          let nearOffer = null;
          try {
            map = await openWindow(signal, 'M', mapWindow, assistBeforeAuto);
            nearId = await selectMap(signal, map, near.entry.name, near.entry);
            nearOffer = await nearestWarpButton(signal, map, nearId, assistBeforeAuto);
          } catch (nearError) {
            if (signal.aborted || !(nearError instanceof GameWaitTimeout)) throw nearError;
            nearOffer = null;
          }
          if (!nearOffer) {
            if (near !== ancestors.at(-1)) {
              say('อีกจุดที่ใกล้กว่าวาร์ปไม่ได้ · ลองจุดถัดไป ' + mapLabel(near.entry.name));
            } else {
              say('จุดใกล้สุดวาร์ปไม่ได้ · เดินจากจุดปัจจุบัน');
            }
            continue;
          }
          say('กำลังวาร์ปไปจุดใกล้สุด ' + mapLabel(near.entry.name) + ' · ' + nearOffer.price.replace(/\s+/g, ' ') +
            (seenById.has(near.id) ? ' · ตัวหมายวาร์ปได้' : ''));
          await waitForWarpCooldown();
          const dep = { zone: currentZone(), area: mapArea(map), map: farmSpotGame('read')?.map ?? null };
          pressWarp(signal, nearOffer.button, 'กดวาร์ปไปจุดใกล้สุดไม่ได้');
          warpPlan.sent = true;
          try {
            await waitFor(signal, arrivedNearWarp(nearId, near.entry.name, dep), 12000, 'วาร์ปไปจุดใกล้สุดไม่สำเร็จ', 250, false, assistBeforeAuto);
            say('ถึงจุดวาร์ปใกล้สุดแล้ว · เดินต่อไป ' + mapLabel(destination));
          } catch (nearError) {
            if (signal.aborted || !(nearError instanceof GameWaitTimeout)) throw nearError;
            say('วาร์ปไปจุดใกล้สุดไม่สำเร็จ · เดินจากจุดปัจจุบัน');
          }
          break;
        }
        // ไม่ว่าจะวาร์ปจุดใกล้สุดได้หรือเดินจากจุดปัจจุบัน ต้องกลับไปเลือกปลายทางก่อนสั่งเดิน
        map = await openWindow(signal, 'M', mapWindow, assistBeforeAuto);
        id = await selectMap(signal, map, destination, entry);
        targetMap = id;
        }
      }
      say('กำลังเดินไป ' + mapLabel(destination));
      const departure = { zone: currentZone(), area: mapArea(map) };
      await beginMapWalk(signal, map, id, { snapshotOnFailure: true });
      walkingToDestination = true;
      await dismissFarmMap(signal);
      await waitForFarmArrival(signal, destination, departure, assistBeforeAuto, spot, id);
      walkingToDestination = false;
    }
  }
  await dismissFarmMap(signal);
}

async function waitForFarmArrival(signal, destination, departure, assistBeforeAuto, spot, targetMapId) {
  const liveMapId = () => farmSpotGame('read')?.map;
  // เชื่อ map id จริงจากเกมก่อนชื่อโซนภาษาไทย: id ตรง = ถึงแล้ว ไม่ต้องเดาชื่ออีก
  const expectedMap = spot?.map || targetMapId || maps.get(destination)?.path?.at(-1);
  const arrivedByMapId = () => {
    const live = liveMapId();
    if (typeof live !== 'string' || !live) return null; // อ่านไม่ได้ -> เข้า fallback ชื่อ
    if (expectedMap) return live === expectedMap;
    return null;
  };
  if (arrivedByMapId() === true) return;
  const nextAreaCheck = new Map();
  const closeTravelMap = watchFarmMap(signal);
  const deadline = performance.now() + 180000;
  const timeout = spot ? 'ยังยืนยันว่าเดินถึงแมพหรือชั้นของจุดฟาร์มไม่ได้' : 'ยังยืนยันว่าเดินถึง ' + mapLabel(destination) + ' ไม่ได้';
  if (spot) {
    await waitFor(signal, () => {
      if (farmSpotGame('read')?.map === spot.map) return true;
      closeTravelMap();
    }, 180000, timeout, 300, false, assistBeforeAuto);
    return;
  }
  while (performance.now() < deadline) {
    const result = await waitFor(signal, () => {
      const byId = arrivedByMapId();
      if (byId === true) return true;
      if (byId === false) { closeTravelMap(); return false; }
      if (atDestination(destination, departure)) return true;
      const zone = currentZone();
      if (zone && zone !== departure.zone && performance.now() >= (nextAreaCheck.get(zone) ?? 0) &&
          !forestCampZone.test(zone) && !maps.has(zone) && !maps.has(canonicalMapName(zone)) &&
          !farmSubzones.has(zone) && !farmSubzones.has(canonicalMapName(zone))) return zone;
      closeTravelMap();
    }, Math.max(1, deadline - performance.now()), timeout, 300, false, assistBeforeAuto);
    if (result === true) return;

    // live map id ตรงกับปลายทางแล้ว แม้ชื่อโซนยังไม่ตรง
    if (arrivedByMapId() === true) return;

    // The world-map header can lag the HUD when a new subzone first appears.
    nextAreaCheck.set(result, performance.now() + 5000);
    let arrived = false;
    try {
      await openWindow(signal, 'M', mapWindow, assistBeforeAuto);
      const refreshUntil = performance.now() + 1500;
      const outcome = await waitFor(signal, () => {
        if (arrivedByMapId() === true) return 'arrived';
        if (currentZone() !== result || !mapWindow()) return 'changed';
        if (atDestination(destination, departure)) return 'arrived';
        return performance.now() >= refreshUntil && 'pending';
      }, 1750, timeout, 100, false, assistBeforeAuto);
      if (arrivedByMapId() === true) arrived = true;
      if (outcome === 'changed' && currentZone() === result && !mapWindow()) {
        nextAreaCheck.set(result, Infinity);
      }
      if (outcome === 'arrived') {
        if (mapMatches(mapArea(mapWindow()), destination)) rememberFarmArea(result, destination);
        arrived = true;
      }
    } catch (error) {
      if (!(error instanceof GameWaitTimeout) || signal.aborted) throw error;
    } finally {
      if (!signal.aborted) await dismissFarmMap(signal);
    }
    if (arrivedByMapId() === true) return;
    if (arrived && currentZone() === result) return;
  }
  throw new GameWaitTimeout(timeout);
}

function useTravelPotion(signal, threshold = activeTravelHealAt()) {
  if (autoOn()) return false;
  const hp = healthRatio({ hudOnly: true });
  if (!(hp > 0 && hp <= threshold)) return false;
  const potion = visible('#sq button[data-a="pot1"]');
  if (!potion || potion.disabled || potion.getAttribute('aria-disabled') === 'true') return false;
  const count = visible('[data-f="n"]', potion)?.textContent.trim();
  if (!count || !/^\d+(?:,\d{3})*$/.test(count) || Number(count.replaceAll(',', '')) <= 0) return false;
  press(signal, potion, 'กดใช้ยาแดงระหว่างเดินทางไม่ได้');
  return true;
}

function closeFarmMap(signal) {
  if (signal.aborted) return false;
  const map = mapWindow();
  const close = map && (visible('button[data-sqb="close"][aria-label="Close"]', map) ||
    visible('button[data-sqb="close"]', map));
  if (!close || close.disabled || close.getAttribute('aria-disabled') === 'true') return false;
  // The game's window frame handles the cross on mousedown, before click.
  const handled = !close.dispatchEvent(new MouseEvent('mousedown', {
    bubbles: true, cancelable: true, button: 0, buttons: 1
  }));
  if (!handled && mapWindow() === map && close.isConnected) press(signal, close, 'ปิด World Map ไม่ได้');
  return true;
}

function watchFarmMap(signal, duration = Infinity) {
  const deadline = performance.now() + duration;
  let nextCloseAt = 0;
  return () => {
    const now = performance.now();
    if (now < deadline && now >= nextCloseAt && closeFarmMap(signal)) nextCloseAt = now + 500;
  };
}

async function dismissFarmMap(signal) {
  if (!closeFarmMap(signal)) return;
  await new Promise(resolve => setTimeout(resolve, 180));
  closeFarmMap(signal);
}

async function selectMap(signal, map, destination, entry, onPoll) {
  const region = regionTab(map, entry.region);
  if (region && !region.classList.contains('on')) {
    press(signal, region, 'เปิดภูมิภาคของแผนที่ไม่ได้');
  }
  const path = entry.path || [];
  const pin = await waitFor(signal, () => mapPins(map).find(pin =>
    path.length ? pin.dataset.map === path[0] : mapMatches(mapName(pin), destination)),
  3000, 'ไม่พบแผนที่ ' + destination, 250, false, onPoll);
  await openMapDetails(signal, map, pin, onPoll);
  for (const id of path.slice(1)) {
    const dungeon = await waitFor(signal, () =>
      dungeonButtons(map).find(button => button.dataset.map === id),
    2500, 'ไม่พบทางเข้าดันเจี้ยน ' + destination, 250, false, onPoll);
    await openMapDetails(signal, map, dungeon, onPoll);
  }
  return path.at(-1) || pin.dataset.map;
}

async function beginMapWalk(signal, map, id, { snapshotOnFailure = false } = {}) {
  // เกมต้องกดปุ่มนำทางก่อน เส้นทางจึงจะขึ้น:
  // <button class="ghost bt pr" data-route="<mapId>">นำทางไปที่นี่</button>
  // กดปุ่มนี้ก่อน แล้วค่อยรอปุ่มเดิน (data-go / Go there) ตามเดิม
  // snapshotOnFailure: เฉพาะเส้นทางฟาร์ม (travel) ถ่ายภาพตอนพลาดไว้ศึกษา
  // ทางขุดแร่ไม่ส่งค่านี้ จึงไม่ถ่ายตามที่สั่งไว้
  const failSnapshot = stage => {
    if (!snapshotOnFailure || signal.aborted) return;
    try { requestSnapshot('begin-walk-failed', stage + ' id=' + id); } catch {}
  };
  const routeButton = () => {
    const byRoute = visible('button[data-route="' + CSS.escape(id) + '"]', map);
    if (byRoute && !byRoute.disabled) return byRoute;
    return gameButton(ThaiPatterns.navigateHere, map);
  };
  let routed = false;
  try {
    const route = await waitFor(signal, routeButton, 3500, 'ไม่พบปุ่มนำทางไปที่นี่ · ใช้ทางเดิม', 150, false);
    press(signal, route, 'กดปุ่มนำทางไปที่นี่ไม่ได้');
    routed = true;
    say('กดนำทางแล้ว · รอปุ่มเดินไป ' + (route.dataset.route || id));
  } catch (error) {
    if (signal.aborted || !(error instanceof GameWaitTimeout)) throw error;
    // ไม่มีปุ่มนำทางในเกมเวอร์ชันนี้ -> ใช้ทางเดิมด้านล่าง
  }
  void routed;
  let viewDrops;
  try {
    viewDrops = await waitFor(signal, () =>
      visible('button[data-go="drops"]', map),
    3000, 'แผนที่นี้ไม่มีรายการมอนสเตอร์สำหรับสั่งเดิน');
    press(signal, viewDrops, 'เปิดรายการมอนสเตอร์ไม่ได้');
  } catch (error) {
    failSnapshot('drops-not-found');
    throw error;
  }
  const walkButtonWaitMs = 12000;
  let walk;
  try {
    walk = await waitFor(signal, () => {
      const selected = visible('button[data-mdmap].on', map);
      if (selected?.dataset.mdmap !== id) return null;
      // Prefer the real "Go there" action. The old fallback picked the first
      // data-go button, which can be a tab/close button instead of walking.
      // UI ใหม่: ปุ่มเดินตรงคือ button[data-walk="<id>"] "เดินอัตโนมัติ"
      // และห้ามกด data-go="best" (ปุ่ม "แมพที่เหมาะกับเรา" ในแถบแท็บ) ผิดปุ่ม
      const autoWalk = visible('button[data-walk="' + CSS.escape(id) + '"]', map);
      if (autoWalk && !autoWalk.disabled) return autoWalk;
      const byLabel = gameButton(ThaiPatterns.autoWalk, map);
      if (byLabel) return byLabel;
      const goThere = gameButton(ThaiPatterns.goThere, map);
      if (goThere) return goThere;
      const nav = gameButton(ThaiPatterns.navigateHere, map);
      if (nav) return nav;
      return [...map.querySelectorAll('button[data-go]')].find(button =>
        button.dataset.go !== 'drops' && button.dataset.go !== 'monsters' && button.dataset.go !== 'best' &&
        !button.dataset.sqb && button.getClientRects().length) || null;
    }, walkButtonWaitMs, 'ไม่พบปุ่มเดินอัตโนมัติไปแผนที่ที่เลือก');
    press(signal, walk, 'เริ่มเดินทางไม่ได้');
  } catch (error) {
    failSnapshot('walk-not-found');
    throw error;
  }
  // Give the game a frame to register navigation before the map closes;
  // closing in the same tick can cancel the walk and leave the bot stuck.
  await new Promise(resolve => setTimeout(resolve, 450));
}

function dismissFarmReport(signal) {
  const panel = gameWindow('report');
  if (!panel) {
    nextReportCloseAt = 0;
    tryReportCross = false;
    return;
  }
  const now = performance.now();
  if (now < nextReportCloseAt) return;
  const ok = visible('button[data-a="ok"]', panel);
  const cross = visible('button[data-sqb="close"]', panel);
  const buttons = tryReportCross ? [cross, ok] : [ok, cross];
  const close = buttons.find(button => button && !button.disabled && button.getAttribute('aria-disabled') !== 'true');
  if (!close) return;
  nextReportCloseAt = now + 450;
  tryReportCross = close !== cross;
  press(signal, close, 'ปิดสรุปรอบฟาร์มไม่ได้');
}

// หน้าข่าวสารเกม [data-sq="news"] ขึ้นเองครั้งแรกที่กลับถึงค่ายกลางป่า (เข้าเกมครั้งแรกล็อกค้าง)
// ปุ่มปิดจริง: <button class="ghost wb" data-sqb="close" aria-label="ปิด"> เหมือนหน้าขายหลายชิ้น
// ปิดก่อนเริ่มเดิน/เปิดร้าน ไม่งั้นหน้าข่าวค้างบัง ต้องกดปิดเองทุกครั้งที่เข้าเกมจากแมพฟาร์ม
async function dismissNewsWindow(signal) {
  const deadline = performance.now() + 4000;
  let closedSince;
  while (!signal.aborted && performance.now() < deadline) {
    checkAlive();
    const now = performance.now();
    const panel = gameWindow('news');
    if (!panel) {
      if (closedSince == null) closedSince = now;
      if (now - closedSince >= 750) return;
    } else {
      closedSince = undefined;
      const close = visible('button[data-sqb="close"][aria-label="ปิด"]', panel) ||
        visible('button[data-sqb="close"]', panel);
      if (close && !close.disabled && close.getAttribute('aria-disabled') !== 'true') {
        try { pressWindowClose(signal, close, 'กดปิดหน้าข่าวสารไม่ได้'); } catch { return; }
      }
    }
    await new Promise(resolve => setTimeout(resolve, 300));
  }
  if (gameWindow('news')) {
    say('ปิดหน้าข่าวสารไม่สำเร็จ · ไปขั้นต่อไป');
    requestSnapshot('news-close-failed');
  }
}

async function startFarming(signal, assistBeforeAuto, spot) {
  const waitForAuto = (read, timeout, error) => waitFor(signal, read, timeout, error, 100, false, assistBeforeAuto);
  // UI ใหม่: ปุ่ม AUTO บน HUD (data-a="autoT") กดแล้ว AUTO เปิดตรง ๆ ได้
  // สถานะเปิด = มีคลาส on + ป้าย [data-f="afon"] ไม่ hidden (ปิด = ไม่มี on + hidden)
  // ลองทางนี้ก่อนสำหรับฟาร์มทั้งแมพ ถ้าเกมเปิดแผง Auto Farm แทนหรือยังไม่ติด ให้ไหลลงทางแผงเดิมด้านล่าง
  // จุดปักหมุดไม่ใช้ทางนี้ เพราะต้องตั้งรัศมี near และล็อกจุดในแผงก่อน
  if (!spot) {
    applyAutoPotionLines();
    const hud = !autoOn() && hudAuto();
    if (hud) {
      press(signal, hud, 'กดปุ่ม AUTO บนหน้าจอไม่ได้');
      try {
        await waitForAuto(autoOn, 2500, 'เกมไม่ได้เริ่ม AUTO หลังจากกดปุ่ม AUTO');
        startedAuto = true;
        trackingFarm = true;
        farmDailyLastTickAt = Date.now();
        farmDailyCoinsStart = farmDailyCoins();
        farmDailyExpStart = farmDailyExpPercent();
        if (autoWindow()) closeWindow(signal, 'auto');
        return;
      } catch (error) {
        if (signal.aborted) throw error;
        // กด HUD แล้วไม่ติดหรือเกมเปิดแผงแทน: ไปทางแผงเดิมต่อด้านล่าง
      }
    }
  }
  const panel = await openWindow(signal, 'auto', autoWindow, assistBeforeAuto);
  applyAutoPotionLines();
  if (panel.querySelector('[data-f="cols"]') && !visible('[data-f="cols"]', panel)) {
    press(signal, visible('button[data-sqb="fold"]', panel), 'ขยายหน้าต่าง Auto Farm ไม่ได้');
  }
  const control = selector => {
    const window = autoWindow();
    return window && visible(selector, window);
  };
  const controls = selector => {
    const window = autoWindow();
    return window ? [...window.querySelectorAll(selector)].filter(el =>
      el.getClientRects().length && getComputedStyle(el).visibility === 'visible') : [];
  };
  const range = spot ? 'Radius Around You' : 'Whole Map';
  const rangeSelector = `[data-af][data-range="${spot ? 'near' : 'map'}"]`;
  const rangeButton = await waitForAuto(() => control(rangeSelector),
    3500, 'ไม่พบตัวเลือก ' + range + ' ในหน้าต่าง Auto Farm');
  if (!control(rangeSelector + '.on')) press(signal, rangeButton, 'เลือก ' + range + ' ไม่ได้');
  await waitForAuto(() => control(rangeSelector + '.on'), 2500, 'เกมยังไม่เลือก ' + range);

  // หน้าใหม่บนแมพมีมอน (ไร่ฟักทอง): รายชื่อคือ label.mo[data-mon] มี .ck.on ข้างในตอนติ๊ก
  // ปุ่ม "ทั้งหมด" คือ button[data-af][data-all="on"] ไม่ใช่ span
  const monstersShown = () => controls('[data-mon]');
  // แมพไม่มีมอน: เกมแสดงข้อความว่างใน .aw-empty ให้ข้ามการเลือกมอนไปกดเริ่มเหมือนเดิม
  // ต้องแยกทางนี้ออกจากทางมีมอน: ถ้ารอปุ่ม "ทั้งหมด" ทั้งที่รายชื่อว่าง เกมอาจไม่มีปุ่มนั้นเลยจะรอจนหมดเวลาเปล่า
  const emptyMapShown = () => !controls('[data-mon]').length &&
    controls('.aw-empty').some(el => /ไม่มีมอน|No monsters/i.test(el.innerText || ''));
  const allSelected = monsters => monsters.length && monsters.every(m => m.querySelector('.ck.on'));
  // รอแค่อย่างใดอย่างหนึ่งพร้อม: รายชื่อมอนพร้อมปุ่มทั้งหมด หรือข้อความแมพว่าง
  const all = await waitForAuto(() =>
    emptyMapShown() || (controls('[data-mon]').length && control('[data-af][data-all="on"]:enabled')) || null,
    3500, 'เกมยังไม่แสดงรายการมอนสเตอร์');
  // มีมอนและยังเลือกไม่ครบเท่านั้นจึงกด "ทั้งหมด" (เลือกครบอยู่แล้วไม่กดซ้ำ: กดซ้ำอาจสลับกลับเป็นไม่เลือกในบางหน้า)
  if (!emptyMapShown() && !allSelected(monstersShown())) {
    press(signal, all, 'เลือกมอนสเตอร์ทั้งหมดไม่ได้');
    await waitForAuto(() => allSelected(monstersShown()), 2500, 'เกมยังเลือกมอนสเตอร์ไม่ครบ');
  }

  const start = await waitForAuto(() => control('button[data-p3="go"]:enabled'),
    3500, 'ปุ่มเริ่มฟาร์มยังใช้งานไม่ได้');
  if (spot && !atSavedFarmSpot(spot)) throw new Error('ตัวละครออกจากจุดที่บันทึกก่อนเริ่ม AUTO · กดเริ่มใหม่');
  press(signal, start, 'กดปุ่มเริ่มฟาร์มไม่ได้');
  await waitForAuto(autoOn, 3500, 'เกมไม่ได้เริ่ม AUTO หลังจากกดปุ่มเริ่มฟาร์ม');
  startedAuto = true;
  trackingFarm = true;
  farmDailyLastTickAt = Date.now();
  farmDailyCoinsStart = farmDailyCoins();
  farmDailyExpStart = farmDailyExpPercent();
  if (spot && !farmSpotGame('anchor', spot)) {
    // ล็อกจุดไม่สำเร็จ: หยุด AUTO ที่เพิ่งเปิด (กันเข้า try แยก — ถ้าหยุด/ปิดแผงไม่ได้ให้แจ้งสาเหตุล็อกจุดก่อน)
    try { press(signal, hudAuto(), 'หยุด AUTO ไม่ได้'); } catch { /* แจ้งสาเหตุล็อกจุดต่อด้านล่าง */ }
    try { closeWindow(signal, 'auto'); } catch { /* แจ้งสาเหตุล็อกจุดต่อด้านล่าง */ }
    throw new Error('เกมยังล็อกรัศมีที่จุดฟาร์มไม่ได้');
  }

  closeWindow(signal, 'auto');
  await waitFor(signal, () => !autoWindow(), 2500, 'ปิดหน้าต่าง Auto Farm ไม่สำเร็จ');
}

async function stopAutoOnLicenseLoss(mayBeStarting) {
  const deadline = performance.now() + 3500;
  do {
    if (autoOn()) {
      const button = hudAuto();
      if (button && !button.disabled && button.getAttribute('aria-disabled') !== 'true') {
        button.click();
        return;
      }
    } else if (!mayBeStarting) return;
    await new Promise(resolve => setTimeout(resolve, 100));
  } while (performance.now() < deadline);
}

async function keepMonsterAutoAfterStop(spot, signal) {
  if (!autoOn()) {
    if (returnToCamp()) return;
    try {
      await waitFor(signal, () => hudAuto() && currentZone() && weight() !== null,
        3500, 'เกมยังเปลี่ยนพื้นที่อยู่ เปิด AUTO ไม่ได้', 100);
      if (atForestCampNow() || weight() >= activeSellAt() || weightPrompt()) return;
      if (spot && !atSavedFarmSpot(spot)) return;
      await dismissFarmMap(signal);
      if (!autoOn()) await startFarming(signal, undefined, spot);
    } catch (error) {
      if (signal.aborted) return;
      if (!autoOn()) {
        say('หยุด MR.Camp แล้ว · ' + error.message);
        return;
      }
    }
  }
  say('หยุด MR.Camp แล้ว · AUTO ของเกมยังทำงาน');
}

async function escapeToCamp(signal, shortage, revive) {
  try {
    checkAlive();
    if (autoOn()) {
      startedAuto = true;
      press(signal, hudAuto(), 'หยุด AUTO ไม่ได้');
    }
    if (!atForestCampNow()) say(shortage + ' · กำลังวาร์ปกลับค่าย');
    const warped = await warpToForestCamp(signal);
    return shortage + (warped ? ' · วาร์ปถึงค่ายกลางป่าและหยุดแล้ว' : ' · หยุดที่ค่ายกลางป่า');
  } catch (error) {
    if (error instanceof CharacterDown) {
      await revive('ยาหมด · หยุดที่ค่าย');
      return shortage + ' · หยุดที่ค่ายกลางป่า';
    }
    throw new Error(shortage + ' · ' + error.message);
  }
}

async function findCampWarp(signal, onPoll) {
  if (atForestCampNow()) return false;
  onPoll?.();
  if (!mapWindow()) {
    const canvas = visible('canvas#view');
    if (canvas) await nightCampMining.holdKeys(canvas, ['m'], 55, signal);
  }
  const map = await openWindow(signal, 'M', mapWindow, onPoll);
  if (mapMatches(mapArea(map), 'Forest Camp')) {
    await dismissFarmMap(signal);
    return false;
  }
  await selectMap(signal, map, 'Forest Camp', { region: 'woods', path: ['camp'] }, onPoll);
  return waitFor(signal, () => {
    const panel = mapWindow();
    return panel && visible('button[data-warp="camp"]', panel);
  }, 1800, 'ไม่พบปุ่มวาร์ปค่ายกลางป่า', 100, false, onPoll);
}

// รอคูลดาวน์วาร์ปของเกมก่อนกดใหม่
async function waitForWarpCooldown() {
  const wait = lastHelperWarpAt + helperWarpCooldownMs - performance.now();
  if (wait > 0) await new Promise(resolve => setTimeout(resolve, wait));
}

async function warpToForestCamp(signal, { stillRequested = () => true, runStep = runOnce, onPoll } = {}) {
  const atCamp = () => atForestCampNow();
  let warp = await runStep(() => findCampWarp(signal, onPoll));
  if (!warp) {
    // Already at Forest Camp: that is a success, not a failed warp.
    if (atCamp()) {
      walkingToDestination = false;
      await dismissFarmMap(signal);
      if (gameWindow('news')) await dismissNewsWindow(signal);
      return true;
    }
    return false;
  }
  // เซิร์ฟปิงเยอะทำให้กดวาร์ปแล้วไม่ย้ายแมพ: ตรวจแล้วลองใหม่สูงสุด 3 รอบ
  for (let attempt = 0; warp && attempt < warpAttemptLimit; attempt++) {
    if (warp.disabled || warp.getAttribute('aria-disabled') === 'true') {
      throw new Error('ปุ่มวาร์ป 20 เหรียญใช้งานไม่ได้');
    }
    if (!stillRequested()) return false;
    pressWarp(signal, warp, 'กดวาร์ปค่ายกลางป่าไม่ได้');
    try {
      await verifyGameAction(signal, runStep, atCamp, 8000, 'ยังยืนยันว่ากลับถึงค่ายไม่ได้', 150, { onPoll });
      walkingToDestination = false;
      await dismissFarmMap(signal);
      if (gameWindow('news')) await dismissNewsWindow(signal);
      return true;
    } catch (error) {
      if (signal.aborted || error instanceof CharacterDown || attempt + 1 >= warpAttemptLimit) throw error;
    }
    if (atCamp()) {
      walkingToDestination = false;
      await dismissFarmMap(signal);
      if (gameWindow('news')) await dismissNewsWindow(signal);
      return true;
    }
    say('ยังไม่วาร์ปถึงค่าย · ลองวาร์ปใหม่ ' + (attempt + 1) + '/' + (warpAttemptLimit - 1));
    await waitForWarpCooldown();
    await dismissFarmMap(signal);
    warp = await runStep(() => findCampWarp(signal, onPoll));
    if (!warp) {
      if (atCamp()) {
        walkingToDestination = false;
        await dismissFarmMap(signal);
        if (gameWindow('news')) await dismissNewsWindow(signal);
        return true;
      }
      return false;
    }
  }
  walkingToDestination = false;
  await dismissFarmMap(signal);
  if (!atCamp()) throw new Error('ยังไม่วาร์ปถึงค่ายกลางป่า · ตรวจแผนที่ในเกม');
  if (gameWindow('news')) await dismissNewsWindow(signal);
  return true;
}

