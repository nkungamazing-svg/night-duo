/* Copyright (c) 2026 Androidmodthai. All rights reserved. */
/* SPDX-License-Identifier: LicenseRef-Androidmodthai-Proprietary */
/* Written authorization from the rights holder is required to modify, bypass licensing, or redistribute this software. See LICENSE.txt. */
(() => {
  'use strict';

  // The game's own return-to-farm routine uses an 80-unit arrival radius.
  const arrivalRadius = 80;
  const potionFields = new Map([
    ['red', 'potions'], ['red_m', 'potionsM'], ['red_l', 'potionsL'],
    ['blue', 'spPotions'], ['blue_m', 'spPotionsM'], ['blue_l', 'spPotionsL']
  ]);
  document.addEventListener('nightcamp-helper:potion-stock', event => {
    if (event.target !== document) return;
    const field = potionFields.get(event.detail);
    const game = window.NC?.game;
    const stock = field && game && !game.warping && !game.hold ? game.player?.[field] : null;
    document.dispatchEvent(new CustomEvent('nightcamp-helper:potion-stock-result', {
      detail: Number.isSafeInteger(stock) && stock >= 0 ? stock : null
    }));
  });

  let ownTarget;
  let warpWatch;

  function watchWarp(world, map) {
    if (typeof world?.send !== 'function' || typeof world.refusalOf !== 'function' ||
        !Array.isArray(world.eventHooks)) return false;
    const original = world.send;
    let command;
    let state = 'not-queued';
    function watchSend(action, ...args) {
      const result = original.call(this, action, ...args);
      if (action?.action === 'travel' && action.mapId === map) {
        command = action;
        state = 'queued';
      }
      return result;
    }
    function onResult(event) {
      if (!command || !world.refusalOf(command, event)) return;
      const message = String(event.message || '');
      state = /^(?:character cannot travel|ตอนนี้ย้ายแมพไม่ได้ ลองใหม่อีกครั้ง)[.!]?$/i.test(message.trim())
        ? 'temporary-refusal' : 'refused';
    }
    function restore() {
      if (world.send === watchSend) world.send = original;
    }
    world.send = watchSend;
    world.eventHooks.push(onResult);
    warpWatch = {
      state() {
        restore();
        return state;
      },
      close() {
        restore();
        const index = world.eventHooks.indexOf(onResult);
        if (index >= 0) world.eventHooks.splice(index, 1);
      }
    };
    return true;
  }

  document.addEventListener('nightcamp-helper:farm-spot', event => {
    let response = null;
    try {
      if (event.target !== document || typeof event.detail !== 'string') return;
      const request = JSON.parse(event.detail);
      // EXP requests are answered by farm-exp-page.js only. If this listener answers
      // first (even with null), farm.js's one-shot receiver closes before the real result.
      if (request.action === 'map-exp' || request.action === 'map-catalog') return;
      const nc = window.NC;
      const game = nc?.game;
      const travel = nc?.Travel;
      if (request.action === 'stop') {
        if (ownTarget && travel?.target === ownTarget) travel.stop('');
        ownTarget = undefined;
      } else if (request.action === 'warp-watch') {
        warpWatch?.close();
        warpWatch = undefined;
        if (typeof request.map === 'string') response = watchWarp(nc?.OnlineWorld, request.map);
      } else if (request.action === 'warp-state') {
        response = warpWatch?.state() ?? null;
      } else if (request.action === 'warp-unwatch') {
        warpWatch?.close();
        warpWatch = undefined;
      } else if (request.action === 'warp-ready') {
        // พร้อมวาร์ปเมื่อเกมไม่กำลังวาร์ป/ไม่ล็อก และตัวละครไม่ตาย · ไม่ผูก OnlineWorld.ready
        // ธง ready ของโลกออนไลน์ค้างเป็นเท็จได้แม้ตัวละครฟื้นและยืนในค่ายแล้ว ทำให้รอบค้างที่ขั้นรอ
        // เกมปฏิเสธวาร์ปเองอยู่แล้ว (watchWarp) ถ้าส่งเร็วเกิน จึงกันแค่สภาพที่วาร์ปไม่ได้จริงที่นี่
        response = Boolean(game?.world && !game.warping && !game.hold &&
          game.player?.dead <= 0 && Number.isFinite(game.player?.x) && Number.isFinite(game.player?.y));
      } else if (request.action === 'boss') {
        // รายชื่อมอนที่มีชีวิตในแมพนี้ + ธงบอสแบบเดียวกับ telemetry/main-hook.js
        // บอสตัวจริงต้องไม่ใช่ระดับถึก/แชมป์ และต้องเป็นบอสตามธงเกมหรือมีธงชนิดบอส
        // เงื่อนไขความสดใช้ธงที่ main-hook.js ใช้จริง: ออนไลน์เปิด + ตัวละครในสน็ปช็อตไม่ตาย/มี HP
        // และ snap.mapId ตรง game.mapId ไม่งั้นสแน็ปช็อตค้างอาจฟ้องบอสของแมพเดิม
        // ไม่ใช้ OnlineWorld.ready เพราะ main-hook.js ไม่ได้ใช้ธงนั้น ถ้าไม่มีจริงหนีบอสจะเงียบไปเลย
        const snap = nc?.OnlineWorld?.snap;
        response = null;
        if (nc?.Online?.enabled && (!nc.Online.status || nc.Online.status === 'online') &&
            game?.world && !game.warping && !game.hold &&
            game.player?.dead <= 0 && snap && snap.self && snap.self.dead <= 0 && snap.self.hp > 0 &&
            snap.mapId === game.mapId && Array.isArray(snap.monsters)) {
          const found = [];
          for (const m of snap.monsters) {
            if (!m || m.dead > 0 || m.dummy) continue;
            const type = typeof m.type === 'string' ? m.type : '';
            const mobName = m.name || nc?.MONSTERS?.[type]?.name || '';
            const elite = !!(m.elite || m.champ || /ระดับ/.test(mobName) ||
              nc?.MONSTERS?.[type]?.eliteOf || /(?:^|_)(?:elite|champ)(?:_|$)/.test(type));
            if (elite) continue;
            const isBoss = !!(m.boss || nc?.BOSSES?.[type] || nc?.DUNGEON_BOSSES?.[type] ||
              nc?.STORY_BOSSES?.[type] || m.rootBoss || m.storyBoss || m.worldBoss ||
              m.guildBoss || m.dungeonBoss || /^sb_/.test(type));
            if (isBoss) found.push({ id: m.id ?? null, type, name: mobName || type, map: snap.mapId });
          }
          response = found.length ? found : null;
        }
      } else if (request.action === 'target') {
        // เป้าที่กำลังตีอยู่ตอนนี้: ชื่อจาก HUD [data-f=afs] จับคู่กับมอนมีชีวิต/ตายในสแน็ปช็อตเพื่อเอา type (รหัสไฟล์รูป)
        const snap = nc?.OnlineWorld?.snap;
        const hud = document.querySelector('#sq [data-f="afs"]');
        const hudName = hud ? String(hud.innerText || hud.textContent || '').replace(/\s+/g, ' ').trim().replace(/^ตี\s*[·:]\s*/, '') : '';
        if (hudName && snap && Array.isArray(snap.monsters)) {
          const hit = snap.monsters.find(m => m && !m.dummy &&
            (m.name === hudName || nc?.MONSTERS?.[m.type]?.name === hudName));
          if (hit && typeof hit.type === 'string') response = { type: hit.type };
        }
      } else if (game?.world && !game.warping && !game.hold && typeof game.mapId === 'string') {
        const player = game.player;
        if (player && player.dead <= 0 && Number.isFinite(player.x) && Number.isFinite(player.y)) {
          const sameSpotMap = request.map === game.mapId && Number.isFinite(request.x) && Number.isFinite(request.y);
          const distance = sameSpotMap ? Math.hypot(player.x - request.x, player.y - request.y) : null;
          if (request.action === 'read' || request.action === 'capture') {
            response = { map: game.mapId, x: player.x, y: player.y, distance,
              near: distance !== null && distance <= arrivalRadius, walking: Boolean(ownTarget && travel?.target === ownTarget) };
            if (request.action === 'capture') {
              const path = [game.mapId];
              let parent = nc.MAPS?.[game.mapId]?.parent;
              while (typeof parent === 'string' && parent && !path.includes(parent) && nc.MAPS?.[parent]) {
                path.unshift(parent);
                parent = nc.MAPS[parent].parent;
              }
              const region = nc.MapWin?.regOf?.(game.mapId);
              response.name = nc.MAPS?.[game.mapId]?.name;
              response.region = region;
              response.path = path;
              response.group = nc.MapWin?.kit?.regions?.find(entry => entry.id === region)?.name;
            }
          } else if (sameSpotMap && request.action === 'walk' && !game.paused && typeof travel?.go === 'function') {
            let { x, y } = request;
            if (!game.world.fits(x, y, 20)) {
              const end = nc.Auto?.findPath?.(game, player.x, player.y, x, y)?.at(-1);
              if (end && Math.hypot(end[0] - x, end[1] - y) < arrivalRadius && game.world.fits(end[0], end[1], 20)) {
                [x, y] = end;
              }
            }
            const remainingRadius = arrivalRadius - Math.hypot(x - request.x, y - request.y);
            if (remainingRadius > 0 && game.world.fits(x, y, 20)) {
              ownTarget = { map: game.mapId, x, y, r: remainingRadius, name: 'จุดฟาร์ม' };
              response = travel.go(game, ownTarget) === true;
            }
          } else if (sameSpotMap && request.action === 'anchor' && nc.Auto?.on && nc.Auto.set?.range === 'near' &&
              typeof nc.Auto.setHome === 'function') {
            nc.Auto.setHome(request.x, request.y);
            const home = nc.Auto.home?.();
            response = home?.[0] === request.x && home?.[1] === request.y;
          }
        }
      }
    } catch {
      // The Helper reports an unavailable position or a failed route.
    }
    document.dispatchEvent(new CustomEvent('nightcamp-helper:farm-spot-result', { detail: JSON.stringify(response) }));
  });
})();
