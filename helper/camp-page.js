/* Copyright (c) 2026 Androidmodthai. All rights reserved. */
/* SPDX-License-Identifier: LicenseRef-Androidmodthai-Proprietary */
/* Written authorization from the rights holder is required to modify, bypass licensing, or redistribute this software. See LICENSE.txt. */
(() => {
  'use strict';

  // Runs in the game's main world so the isolated-world Helper can read the
  // merchant and forge state exactly, and press the same server actions the
  // game's own windows press (NC.Shop.buy / NC.DurUI.repairAll / NC.Travel).
  if (window.__nightCampCampPage) return;
  window.__nightCampCampPage = true;

  const nc = () => window.NC;
  const gameOf = () => window.NC?.game || null;
  const playerOf = () => gameOf()?.player || null;
  const int = (value) => {
    const n = Number(value);
    return Number.isFinite(n) ? Math.trunc(n) : 0;
  };
  const toast = () => String(document.querySelector('#toast')?.textContent || '').trim().slice(0, 240);
  // Durability can be a percent (15), a ratio (0.15) or an object ({ pct: 15 }).
  const durPct = (value) => {
    if (value && typeof value === 'object') {
      value = value.pct ?? value.percent ?? value.cur ?? value.now ?? value.ratio ?? value.value;
    }
    const n = Number(value);
    if (!Number.isFinite(n)) return null;
    return n > 0 && n < 1 ? Math.round(n * 100) : n;
  };

  function repairRows() {
    try {
      const rows = nc()?.DurUI?.rows?.();
      return Array.isArray(rows) ? rows.map((row) => ({
        slot: typeof row?.slot === 'string' ? row.slot : '',
        pct: int(row?.pct),
        coins: int(row?.coins),
        name: String(row?.it?.name || '')
      })) : [];
    } catch {
      return [];
    }
  }

  function state({ rows = false } = {}) {
    const game = gameOf();
    const player = playerOf();
    if (!game || !player) return null;
    const api = nc();
    const dur = player.dur && typeof player.dur === 'object' ? player.dur : {};
    // เผื่อเกมเก็บความทนไว้เฉพาะในรายการหน้า Repair (DurUI.rows) ไม่ได้อยู่ใน player.dur
    const rowValues = (() => {
      try {
        const list = nc()?.DurUI?.rows?.();
        return Array.isArray(list) ? list.map((row) => durPct(row?.pct)) : [];
      } catch {
        return [];
      }
    })();
    const values = [...Object.values(dur).map(durPct), ...rowValues]
      .filter((value) => value !== null);
    const shop = api?.Shop || {};
    const durUI = api?.DurUI || {};
    const potions = (shop.POTIONS || []).map((q) => ({
      id: String(q.id || ''),
      name: String(q.name || q.id || ''),
      price: int(q.price),
      have: int(shop.have ? shop.have(player, q) : 0)
    })).filter((q) => q.id);
    const repair = {
      api: typeof durUI.repairAll === 'function',
      near: typeof durUI.near === 'function' ? !!durUI.near(game) : false,
      minDur: values.length ? Math.min(...values) : null,
      quote: (() => {
        try {
          const q = durUI.quote?.();
          return q ? { n: int(q.n), coins: int(q.coins) } : null;
        } catch {
          return null;
        }
      })(),
      rows: rows ? repairRows() : []
    };
    return {
      mapId: String(game.mapId || ''),
      camp: !!((api?.MAPS || {})[game.mapId] || {}).camp,
      coins: int(player.coins),
      toast: toast(),
      shop: {
        api: typeof shop.buy === 'function',
        near: typeof shop.canTrade === 'function' ? !!shop.canTrade(game) : false,
        canStock: (typeof shop.canStock === 'function' && !!shop.canStock(game)) ||
          (typeof shop.canTrade === 'function' && !!shop.canTrade(game)),
        pending: !!shop.buyPending,
        buyMax: int(shop.BUY_MAX) || 100,
        potions
      },
      repair
    };
  }

  function walkShop() {
    const game = gameOf();
    const player = playerOf();
    const api = nc();
    if (!game || !player || game.mapId !== 'camp') return { ok: false, message: 'ต้องอยู่ที่ค่ายก่อน' };
    if (api?.Shop?.canTrade?.(game)) return { ok: true, arrived: true };
    const npc = api?.Shop?.npc;
    if (!npc || typeof api?.Travel?.go !== 'function') {
      return { ok: false, unsupported: true, message: 'เกมไม่มีเส้นทางเดินไปร้าน' };
    }
    const radius = Math.max(40, int(api.Shop.talk) - 8);
    const walked = api.Travel.go(game, { map: 'camp', x: int(npc.x), y: int(npc.y), r: radius, name: 'ลุงโกโก้' });
    return walked === true ? { ok: true, walking: true } : { ok: false, message: 'เกมเริ่มเดินไปร้านไม่ได้' };
  }

  function buy(request) {
    const game = gameOf();
    const player = playerOf();
    const api = nc();
    const shop = api?.Shop;
    if (!game || !player) return { ok: false, message: 'ยังไม่เข้าเกม' };
    if (typeof shop?.buy !== 'function') return { ok: false, unsupported: true, message: 'เกมไม่มีคำสั่งซื้อร้านค้า' };
    const canStock = typeof shop.canStock === 'function' && shop.canStock(game);
    const canTrade = typeof shop.canTrade === 'function' && shop.canTrade(game);
    if (!canStock && !canTrade) return { ok: false, away: true, message: 'ยังอยู่ไกลร้านลุงโกโก้' };
    const item = (shop.POTIONS || []).find((q) => q.id === request.id);
    const count = int(request.n);
    const max = int(shop.BUY_MAX) || 100;
    if (!item || count < 1 || count > max) return { ok: false, message: 'จำนวนยาที่จะซื้อไม่ถูกต้อง' };
    if (shop.buyPending) return { ok: false, busy: true, message: 'กำลังรอผลซื้อของ' };
    const cost = int(item.price) * count;
    if (int(player.coins) < cost) {
      return { ok: false, message: `เหรียญไม่พอซื้อยา · มี ${int(player.coins)} ต้องใช้ ${cost}` };
    }
    if (shop.buy(game, item.id, count) !== true) {
      return { ok: false, message: toast() || 'เกมไม่รับคำสั่งซื้อ' };
    }
    return { ok: true, started: true, cost };
  }

  function autoLines(request) {
    const game = gameOf();
    const player = playerOf();
    const auto = nc()?.Auto;
    if (!game || !player) return { ok: false, message: 'ยังไม่เข้าเกม' };
    if (!auto || !auto.set || typeof auto.set !== 'object') {
      return { ok: false, unsupported: true, message: 'เกมไม่มีค่าตั้ง AUTO ให้ปรับ' };
    }
    const ratio = (value) => {
      const n = Number(value);
      return Number.isFinite(n) ? Math.min(1, Math.max(0, Math.round(n * 100) / 100)) : null;
    };
    const hp = ratio(request.hp);
    const sp = ratio(request.sp);
    if (hp === null || sp === null) return { ok: false, message: 'ค่าเส้นยาไม่ถูกต้อง' };
    auto.set.hpPot = hp;
    auto.set.spPot = sp;
    auto.set.rest = request.rest === true;
    if (typeof auto.saveSet === 'function') auto.saveSet();
    return { ok: true, hp: auto.set.hpPot, sp: auto.set.spPot, rest: auto.set.rest === true };
  }

  function autoSkillSet(request) {
    const game = gameOf();
    const player = playerOf();
    const auto = nc()?.Auto;
    if (!game || !player) return { ok: false, message: 'ยังไม่เข้าเกม' };
    if (!auto || !auto.set || typeof auto.set !== 'object') {
      return { ok: false, unsupported: true, message: 'เกมไม่มีค่าตั้ง AUTO ให้ปรับ' };
    }
    const clone = (value) => value === undefined ? undefined : JSON.parse(JSON.stringify(value));
    const save = () => { if (typeof auto.saveSet === 'function') auto.saveSet(); };
    if (request.mode === 'manual') {
      // โหมดสกิลแทนเกม: เก็บค่าเดิมครบก่อน แล้วตั้งตีธรรมดาอย่างเดียว
      const saved = {
        skills: clone(auto.set.skills), skillOnly: clone(auto.set.skillOnly),
        slots: clone(auto.set.slots), keepBuffs: clone(auto.set.keepBuffs)
      };
      auto.set.skills = false;
      auto.set.skillOnly = false;
      if (auto.set.slots && typeof auto.set.slots === 'object' && !Array.isArray(auto.set.slots)) {
        for (const key of Object.keys(auto.set.slots)) auto.set.slots[key] = false;
      }
      save();
      return { ok: true, saved };
    }
    if (request.mode === 'restore') {
      const saved = request.saved;
      if (!saved || typeof saved !== 'object' || Array.isArray(saved)) {
        return { ok: false, message: 'ไม่มีค่าตั้ง AUTO เดิมให้คืน' };
      }
      for (const key of ['skills', 'skillOnly', 'slots', 'keepBuffs']) {
        if (key in saved) auto.set[key] = clone(saved[key]);
      }
      save();
      return { ok: true };
    }
    return { ok: false, message: 'ไม่รู้จักโหมดปรับสกิล AUTO' };
  }

  function repair() {
    const game = gameOf();
    const player = playerOf();
    const api = nc();
    const durUI = api?.DurUI;
    if (!game || !player) return { ok: false, message: 'ยังไม่เข้าเกม' };
    if (typeof durUI?.repairAll !== 'function' || typeof durUI?.near !== 'function' ||
        typeof durUI?.quote !== 'function') {
      return { ok: false, unsupported: true, message: 'เกมไม่มีคำสั่งซ่อม' };
    }
    if (!durUI.near(game)) {
      if (typeof api.CraftGo?.walkForge !== 'function') {
        return { ok: false, unsupported: true, message: 'เกมไม่มีเส้นทางเดินไปโรงตีเหล็ก' };
      }
      api.CraftGo.walkForge('repair');
      return { ok: true, walking: true };
    }
    const quote = durUI.quote?.();
    if (!quote || !(quote.n > 0)) return { ok: true, done: true, n: 0 };
    if (int(player.coins) < int(quote.coins)) {
      return { ok: false, message: `เหรียญไม่พอซ่อม · ต้องใช้ ${int(quote.coins)}` };
    }
    durUI.repairAll();
    return { ok: true, started: true, n: int(quote.n), coins: int(quote.coins) };
  }

  document.addEventListener('nightcamp-helper:camp', (event) => {
    if (event.target !== document || typeof event.detail !== 'string') return;
    let result;
    try {
      const request = JSON.parse(event.detail);
      if (!request || typeof request !== 'object') throw new Error('คำขอไม่ถูกต้อง');
      if (request.action === 'state') {
        const current = state({ rows: request.rows === true });
        result = current
          ? { ok: true, state: current }
          : { ok: false, message: 'ยังอ่านข้อมูลร้านและโรงตีเหล็กไม่ได้ · เข้าเกมด้วยตัวละครก่อน' };
      } else if (request.action === 'auto-lines') result = autoLines(request);
      else if (request.action === 'auto-skills') result = autoSkillSet(request);
      else if (request.action === 'walk-shop') result = walkShop();
      else if (request.action === 'buy') result = buy(request);
      else if (request.action === 'repair') result = repair();
      else result = { ok: false, message: 'ไม่รู้จักคำสั่ง' };
    } catch (error) {
      result = { ok: false, message: String(error && error.message || error) };
    }
    document.dispatchEvent(new CustomEvent('nightcamp-helper:camp-result', {
      detail: JSON.stringify(result)
    }));
  });
})();
