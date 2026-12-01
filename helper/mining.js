/* Copyright (c) 2026 Androidmodthai. All rights reserved. */
/* SPDX-License-Identifier: LicenseRef-Androidmodthai-Proprietary */
/* Written authorization from the rights holder is required to modify, bypass licensing, or redistribute this software. See LICENSE.txt. */
const nightCampMining = (() => {
  'use strict';

  // The canvas shows a blue fill and an amber target. The fill turns pale
  // yellow when it reaches the target. Inspect only the selected vein's area.
  function timingBar({ data, width, height }, previous, scale = 1) {
    const matches = (x, y, color) => {
      if (x < 0 || x >= width || y < 0 || y >= height) return false;
      const i = (y * width + x) * 4;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      if (color === 'blue') return b >= 185 && g >= 145 && b >= r + 28 && b >= g + 14;
      if (color === 'ready') return r >= 210 && g >= 205 && g >= b + 28;
      return r >= 180 && g >= 140 && r >= b + 82 && g >= b + 48;
    };

    const offset = value => Math.round(value * scale);
    function targetAt(end, y) {
      return matches(end - offset(2), y, 'amber') && matches(end - offset(8), y, 'amber') &&
        matches(end - offset(5), y - 1, 'amber') && matches(end - offset(5), y + 1, 'amber') &&
        !matches(end + offset(2), y, 'amber');
    }

    if (previous) {
      const { end, y } = previous;
      if (!targetAt(end, y)) return null;
      return {
        end, y, scale,
        ready: [15, 23, 31, 39, 47].every(x => matches(end - offset(x), y, 'ready')) &&
          matches(end - offset(30), y + 1, 'ready')
      };
    }

    for (let y = 1; y < height - 1; y++) {
      for (let end = offset(49); end < width - offset(2); end++) {
        if (!targetAt(end, y)) continue;
        if ([32, 40, 47].every(x => matches(end - offset(x), y, 'blue')) &&
            matches(end - offset(40), y + 1, 'blue') && !matches(end - offset(55), y, 'blue')) {
          return { end, y, scale, ready: false };
        }
      }
    }
    return null;
  }

  function sendKey(canvas, key, phase) {
    const keyCode = key.toUpperCase().charCodeAt(0);
    canvas.dispatchEvent(new KeyboardEvent(phase, {
      key, code: 'Key' + key.toUpperCase(), keyCode, which: keyCode,
      bubbles: true, cancelable: true, composed: true
    }));
  }

  function delay(ms, signal) {
    return new Promise((resolve, reject) => {
      if (signal.aborted) return reject(signal.reason);
      function stop() {
        clearTimeout(timer);
        reject(signal.reason);
      }
      const timer = setTimeout(() => {
        signal.removeEventListener('abort', stop);
        resolve();
      }, ms);
      signal.addEventListener('abort', stop, { once: true });
    });
  }

  async function holdKeys(canvas, keys, ms, signal) {
    signal.throwIfAborted();
    for (const key of keys) sendKey(canvas, key, 'keydown');
    try {
      await delay(ms, signal);
    } finally {
      for (const key of keys) sendKey(canvas, key, 'keyup');
    }
  }

  function clickSpot(canvas, x, y) {
    const bounds = canvas.getBoundingClientRect();
    const point = { clientX: bounds.left + x, clientY: bounds.top + y,
      bubbles: true, cancelable: true, composed: true, button: 0, detail: 1 };
    canvas.dispatchEvent(new PointerEvent('pointerdown', {
      ...point, buttons: 1, pointerType: 'mouse', pointerId: 1, isPrimary: true
    }));
    canvas.dispatchEvent(new MouseEvent('mousedown', { ...point, buttons: 1 }));
    canvas.dispatchEvent(new PointerEvent('pointerup', {
      ...point, pointerType: 'mouse', pointerId: 1, isPrimary: true
    }));
    canvas.dispatchEvent(new MouseEvent('mouseup', point));
    canvas.dispatchEvent(new MouseEvent('click', point));
  }

  function sampler(canvas) {
    const sample = document.createElement('canvas');
    const context = sample.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('อ่านภาพเกมไม่ได้');
    const bounds = canvas.getBoundingClientRect();
    const height = 677;
    const width = Math.max(1, Math.round(bounds.width * height / bounds.height));
    if (!Number.isFinite(width) || !bounds.width) throw new Error('ไม่พบภาพเกมที่อ่านได้');
    return {
      width, height,
      sameSize() {
        const current = canvas.getBoundingClientRect();
        return current.width === bounds.width && current.height === bounds.height;
      },
      screenPoint(x, y) {
        return [x * bounds.width / width, y * bounds.height / height];
      },
      framePoint(x, y) {
        const current = canvas.getBoundingClientRect();
        return [Math.round((x - current.left) * width / bounds.width),
          Math.round((y - current.top) * height / bounds.height)];
      },
      read(x = 0, y = 0, w = width, h = height) {
        if (sample.width !== w || sample.height !== h) {
          sample.width = w;
          sample.height = h;
        }
        const sx = canvas.width / width;
        const sy = canvas.height / height;
        context.drawImage(canvas, x * sx, y * sy, w * sx, h * sy, 0, 0, w, h);
        return context.getImageData(0, 0, w, h);
      }
    };
  }

  function readScene(vision, signal) {
    return new Promise((resolve, reject) => {
      if (signal.aborted) return reject(signal.reason);
      function stop() {
        cancelAnimationFrame(frame);
        reject(signal.reason);
      }
      const frame = requestAnimationFrame(() => {
        signal.removeEventListener('abort', stop);
        try {
          resolve(vision.read());
        } catch (error) {
          reject(error);
        }
      });
      signal.addEventListener('abort', stop, { once: true });
    });
  }

  function mineVein({ canvas, signal, say, check, vision, ore, scale, requiredHits, onStrike }) {
    const left = Math.max(0, ore.x - 112);
    const top = Math.max(0, ore.y - 91);
    const w = Math.min(224, vision.width - left);
    const h = Math.min(111, vision.height - top);
    // Allow extra timing windows for missed strikes on top of the vein's normal hits.
    const tapLimit = requiredHits + 6;
    const timeLimit = Math.max(35000, tapLimit * 3000);
    return new Promise((resolve, reject) => {
      let frame;
      let bar;
      let taps = 0;
      let ready = false;
      const startedAt = performance.now();
      let lastSeen = startedAt;
      let lastCheck = -Infinity;
      let lastTap = ore.inReach ? startedAt : -Infinity;
      let triedClick = !ore.inReach;
      let sawBar = false;

      function finish(error, result) {
        cancelAnimationFrame(frame);
        signal.removeEventListener('abort', abort);
        if (error) reject(error);
        else resolve(result);
      }

      function abort() {
        finish(signal.reason);
      }

      function step(now) {
        try {
          if (vision.sameSize && !vision.sameSize()) throw new Error('ขนาดหน้าจอเกมเปลี่ยน กรุณากดเริ่มใหม่');
          if (now - lastCheck >= 160) {
            if (check()) return finish(null, 'heavy');
            lastCheck = now;
          }
          const picture = vision.read(left, top, w, h);
          let next = bar && timingBar(picture, bar, bar.scale);
          if (!next && bar && now - lastSeen > 320) {
            bar = null;
            ready = false;
          }
          if (!bar) {
            for (const size of [scale, scale * 0.9, scale * 1.15]) {
              next = timingBar(picture, null, size);
              if (next) break;
            }
          }
          if (next) {
            sawBar = true;
            bar = next;
            lastSeen = now;
            if (next.ready && !ready && now - lastTap >= 240) {
              if (check()) return finish(null, 'heavy');
              void holdKeys(canvas, ['b'], 38, signal).catch(() => {});
              onStrike?.();
              lastTap = now;
              say('กำลังขุด · เคาะตามจังหวะ ' + ++taps + ' ครั้ง');
            }
            ready = next.ready;
          }
          if (!sawBar && !triedClick && now - startedAt > 1200) {
            if (check()) return finish(null, 'heavy');
            triedClick = true;
            clickSpot(canvas, ...vision.screenPoint(ore.x, ore.y));
            lastSeen = now;
          }
          if (now - lastSeen > 2600) return finish(null, taps ? 'done' : 'miss');
          if (taps >= tapLimit || now - startedAt > timeLimit) {
            throw new Error('แถบขุดยังไม่จบหลังเคาะหลายครั้ง กรุณาตรวจว่าเกมรับปุ่ม B');
          }
          frame = requestAnimationFrame(step);
        } catch (error) {
          finish(error);
        }
      }

      if (signal.aborted) return abort();
      signal.addEventListener('abort', abort, { once: true });
      try {
        say('กำลังเริ่มขุด ' + ore.name);
        if (ore.inReach) {
          void holdKeys(canvas, ['b'], 65, signal).catch(() => {});
        } else {
          clickSpot(canvas, ...vision.screenPoint(ore.x, ore.y));
        }
        frame = requestAnimationFrame(step);
      } catch (error) {
        finish(error);
      }
    });
  }

  async function mineNearby({ canvas, signal, say, check, weight, types = ['Copper Ore'], samples = {},
    oreCatalog, zone, onSpot }) {
    const session = new AbortController();
    const active = session.signal;
    const { playerBar, nearbyCopper, oreVeins, distance } = nightCampMiningVision;
    const vision = sampler(canvas);
    const startingZone = zone?.();
    let knownSpots = startingZone ? nightCampMiningSpots.inZone(startingZone, types) : [];
    let player;
    let target;
    let misses = 0;
    let blocked = 0;
    let emptyFrames = 0;
    let steps = 0;
    let pending;
    let unconfirmed = false;
    const excluded = [];

    function stop() {
      session.abort(new Error('หยุดแล้ว'));
    }

    function manual(event) {
      if (event.isTrusted && (event.type === 'pointerdown' ||
          /^(?:Key[WASDB]|Arrow(?:Up|Down|Left|Right)|Escape)$/.test(event.code))) {
        session.abort(new Error('หยุดขุดเมื่อควบคุมตัวละครเอง'));
      }
    }

    function visibility() {
      if (document.hidden) session.abort(new Error('หยุดขุดเมื่อสลับแท็บ'));
    }

    signal.addEventListener('abort', stop, { once: true });
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('keydown', manual, true);
    canvas.addEventListener('pointerdown', manual, true);
    try {
      if (signal.aborted) stop();
      visibility();
      say('กำลังค้นหาสายแร่บนหน้าจอ');
      while (true) {
        active.throwIfAborted();
        if (check()) return 'heavy';
        if (!vision.sameSize()) {
          throw new Error('ขนาดหน้าจอเกมเปลี่ยน กรุณากดเริ่มใหม่');
        }
        const frame = await readScene(vision, active);
        const currentPlayer = playerBar(frame, player);
        const now = performance.now();
        while (excluded.length && excluded[0].until <= now) excluded.shift();
        const notExcluded = ore => ore && excluded.every(previous =>
          Math.hypot(previous.x - ore.x, previous.y - ore.y) > 64);
        const cue = types.includes('Copper Ore') && (currentPlayer || misses === 0)
          ? nearbyCopper(frame, currentPlayer) : null;
        const readyOre = notExcluded(cue) ? cue : null;
        if (!currentPlayer && !readyOre) {
          if (++misses >= 7) throw new Error('อ่านตำแหน่งตัวละครไม่ได้ กรุณาให้เห็นแถบ HP และ SP เหนือตัวละคร');
          await delay(200, active);
          continue;
        }
        player = currentPlayer || player;
        misses = 0;
        const veins = readyOre ? [readyOre] : oreVeins(frame, player, types, samples).filter(notExcluded);
        const match = readyOre || (target && veins.find(ore => ore.name === target.name &&
          Math.hypot(target.x - ore.x, target.y - ore.y) <= 46));
        if (match) {
          target = match;
          emptyFrames = 0;
        } else if (target) {
          // A previously tracked vein must disappear across several frames before retargeting.
          if (++emptyFrames < 3) {
            await delay(155, active);
            continue;
          }
          target = null;
          pending = null;
          emptyFrames = 0;
          blocked = steps = 0;
        }
        if (!target && veins.length) {
          const candidate = veins.find(ore => knownSpots.some(spot =>
            nightCampMiningSpots.matches(frame, ore, spot))) || veins[0];
          if (!pending || pending.name !== candidate.name ||
              Math.hypot(pending.x - candidate.x, pending.y - candidate.y) > 26) {
            pending = candidate;
            if (++emptyFrames >= 5) return unconfirmed ? 'unconfirmed' : 'clear';
            await delay(125, active);
            continue;
          }
          target = candidate;
          pending = null;
          emptyFrames = 0;
        }
        if (!target) {
          if (++emptyFrames >= 5) return unconfirmed ? 'unconfirmed' : 'clear';
          say('กำลังตรวจสายแร่รอบตัว');
          await delay(240, active);
          continue;
        }
        const gap = target.inReach ? 0 : distance(target, player);
        if (gap <= 56 * target.scale) {
          const before = weight();
          let struck = false;
          const result = await mineVein({
            canvas, signal: active, say, check, vision, ore: target, scale: target.scale * 1.14,
            requiredHits: oreCatalog?.get(target.name)?.hits ?? 7,
            onStrike() { struck = true; }
          });
          const collected = weight() > before;
          let remembered = false;
          if (collected && struck && startingZone && startingZone === zone()) {
            const visibleVein = target.inReach && currentPlayer &&
              oreVeins(frame, currentPlayer, [target.name], samples).find(ore =>
                Math.hypot(ore.x - target.x, ore.foot - target.foot) <= 25);
            remembered = nightCampMiningSpots.remember(startingZone, frame, visibleVein || target);
          }
          if (remembered) {
            knownSpots = nightCampMiningSpots.inZone(startingZone, types);
            onSpot?.();
          }
          if (result === 'heavy') return result;
          const workedVein = target;
          excluded.push({ ...workedVein, until: performance.now() + 11000 });
          target = null;
          blocked = steps = 0;
          if (collected) {
            unconfirmed = false;
            say(remembered ? 'เก็บแร่และจำจุดแล้ว · กำลังหาสายถัดไป' : 'เก็บแร่แล้ว กำลังหาสายถัดไป');
          } else {
            const after = await readScene(vision, active);
            const afterPlayer = playerBar(after, player);
            const visibleVeins = afterPlayer ? oreVeins(after, afterPlayer, [workedVein.name], samples) : [];
            if (visibleVeins.some(ore => Math.hypot(ore.x - workedVein.x, ore.y - workedVein.y) < 85)) {
              unconfirmed = true;
            }
            if (workedVein.inReach && nearbyCopper(after, afterPlayer)) unconfirmed = true;
            if (result === 'miss') say('เกมไม่เปิดแถบขุด กำลังลองหาอีกสาย');
          }
          await delay(340, active);
          continue;
        }
        const dx = target.x - player.x, dy = target.foot - player.y;
        if (++steps > 14) return 'unconfirmed';
        const horizontal = Math.abs(dx) >= Math.abs(dy);
        const key = horizontal ? (dx > 0 ? 'd' : 'a') : (dy > 0 ? 's' : 'w');
        say('กำลังเดินไปหา ' + target.name);
        await holdKeys(canvas, [key], Math.min(195, Math.max(65, (gap - 39) * 3)), active);
        await delay(90, active);
        const moved = await readScene(vision, active);
        const nextPlayer = playerBar(moved, player);
        const nearby = nextPlayer && oreVeins(moved, nextPlayer, [target.name], samples)
          .filter(ore => Math.hypot(ore.x - target.x, ore.y - target.y) < 72);
        const sameOre = nearby?.sort((a, b) =>
          Math.hypot(a.x - target.x, a.y - target.y) - Math.hypot(b.x - target.x, b.y - target.y))[0];
        if (sameOre && distance(sameOre, nextPlayer) < gap - 4) {
          blocked = 0;
          player = nextPlayer;
          target = sameOre;
        } else if (++blocked >= 2) return 'unconfirmed';
      }
    } finally {
      signal.removeEventListener('abort', stop);
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('keydown', manual, true);
      canvas.removeEventListener('pointerdown', manual, true);
    }
  }

  function recordOre(canvas, signal) {
    const vision = sampler(canvas);
    return new Promise((resolve, reject) => {
      function finalize() {
        signal.removeEventListener('abort', stop);
        canvas.removeEventListener('pointerdown', pick, true);
      }
      function stop() {
        finalize();
        reject(signal.reason);
      }
      async function pick(event) {
        if (!event.isTrusted || event.button !== 0) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        finalize();
        try {
          const frame = await readScene(vision, signal);
          const colors = nightCampMiningVision.fingerprint(frame, ...vision.framePoint(event.clientX, event.clientY));
          if (!colors) throw new Error('สายแร่อยู่ชิดขอบจอเกินไป');
          resolve(colors);
        } catch (error) {
          reject(error);
        }
      }
      if (signal.aborted) return stop();
      signal.addEventListener('abort', stop, { once: true });
      canvas.addEventListener('pointerdown', pick, true);
    });
  }

  return { mineNearby, recordOre, holdKeys };
})();
