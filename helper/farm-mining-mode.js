/* Copyright (c) 2026 Androidmodthai. All rights reserved. */
/* SPDX-License-Identifier: LicenseRef-Androidmodthai-Proprietary */
/* Written authorization from the rights holder is required to modify, bypass licensing, or redistribute this software. See LICENSE.txt. */
// ขุดแร่ — แยกจาก farm.js ขั้น 5 (ย้ายตรง ๆ ไม่เปลี่ยนค่าหรือลำดับการเรียก)
// ไฟล์นี้โหลดหลัง farm-quest.js ใน bundle เดียวกัน จึงเรียกชื่อเดิมจาก farm.js ได้ตรง ๆ

function mapArea(map) {
  return map?.querySelector('[data-f="where"]')?.textContent
    .replace(/^(?:Currently at|อยู่ที่)\s*/i, '').trim();
}

function miningMapEntry(name) {
  const known = {
    'Firefly Farm': { region: 'woods', path: ['homefarm'] },
    'Fieldside Quarry F1': { region: 'woods', path: ['homefarm', 'quarry1'] },
    'Red Rock Cliffs': { region: 'south', path: ['canyon'] },
    'Sleeping Volcano': { region: 'south', path: ['volcano'] }
  };
  const id = nightCampMiningMapIds.get(name);
  return known[name] || maps.get(name) || [...maps.values()].find(entry =>
    (id && entry.path?.at(-1) === id) || mapMatches(entry.name, name));
}

function mapMatches(actual, requested) {
  if (!actual || !requested) return false;
  const wanted = new Set(mapAliases(requested));
  return mapAliases(actual).some(alias => wanted.has(alias));
}

async function miningStatus(signal) {
  const life = await openWindow(signal, 'H', lifeWindow);
  try {
    // Life-skill tabs carry data-s; the Thai build labels them "ขุดแร่ Lv 3+", the English one "Mining Lv 3".
    const tab = await waitFor(signal, () => visible('[data-s="mine"]', life) ||
      gameButton(/^(?:Mining|ขุดแร่)/i, life),
    2000, 'อ่าน Mining Lv ไม่ได้ · เปิด Life Skill → Mining');
    const label = tab.innerText;
    const level = Number(label.match(/(?:Lv\.?|เลเวล|ระดับ)\s*(\d+)/i)?.[1] ?? label.match(/\d+/)?.[0]);
    press(signal, tab, 'เปิดแท็บ Mining ไม่ได้');
    const toolNames = ['Iron', 'Steel', 'Moonsilver', 'Meteor'];
    const toolThai = ['อีเต้อเหล็ก', 'อีเต้อเหล็กกล้า', 'อีเต้อเงินจันทร์', 'อีเต้อดาวตก'];
    const pickaxe = await waitFor(signal, () => {
      const shown = life.innerText;
      const english = shown.match(/\b(Iron|Steel|Moonsilver|Meteor)\s+Pickaxe\b/i)?.[1];
      if (english) return english;
      // "อีเต้อเหล็ก" is a prefix of "อีเต้อเหล็กกล้า": take the longest match.
      return toolThai.filter(name => shown.includes(name)).sort((a, b) => b.length - a.length)[0] || null;
    }, 2200, 'อ่านพลั่วที่ใส่อยู่ไม่ได้ · ตรวจที่ Life Skill → Mining');
    const tier = Math.max(0, toolThai.includes(pickaxe) ? toolThai.indexOf(pickaxe)
      : toolNames.findIndex(name => name.toLowerCase() === pickaxe.toLowerCase()));
    return { level, tier };
  } finally {
    await dismissLifeSkill(signal);
  }
}

async function dismissLifeSkill(signal) {
  for (const attempt of [1, 2, 3]) {
    const life = lifeWindow();
    if (life) {
      const close = visible('[data-sqb="close"]', life);
      if (close) pressWindowClose(signal, close, 'กดปิดหน้า Life Skill ไม่ได้');
    }
    if (signal.aborted) return;
    // The game can redraw the window after the Mining tab refreshes.
    await new Promise(resolve => setTimeout(resolve, 160));
    if (!lifeWindow()) {
      await new Promise(resolve => setTimeout(resolve, 170));
      if (!lifeWindow() || signal.aborted) return;
    }
    if (attempt === 2 && !signal.aborted && lifeWindow()) {
      const canvas = visible('canvas#view');
      if (canvas) await nightCampMining.holdKeys(canvas, ['h'], 55, signal);
    }
  }
  if (lifeWindow()) throw new Error('หน้าต่าง Life Skill ยังเปิดอยู่ · หยุดก่อนเริ่มเดิน');
}

function healthRatio({ hudOnly = false } = {}) {
  const hp = visible('#sq [data-f="hpt"]');
  if (hudOnly && !hp) return null;
  const candidates = hp ? [hp] : document.querySelectorAll('#sq [data-f]');
  for (const element of candidates) {
    if (!hp && element.children.length) continue;
    const match = element.textContent.trim().match(/^(\d[\d,]*)\s*\/\s*(\d[\d,]*)$/);
    if (!match) continue;
    if (!hp) {
      const rect = element.getBoundingClientRect();
      if (rect.width <= 0 || rect.top < 0 || rect.top > 95 || rect.left > 340) continue;
    }
    const max = Number(match[2].replaceAll(',', ''));
    if (max > 0) return Number(match[1].replaceAll(',', '')) / max;
  }
  return null;
}

function channelNumber(text) {
  const match = text?.match(/\bCH\s*(\d+)\b|ช่อง\s*(\d+)/i);
  return match ? Number(match[1] || match[2]) : null;
}

const currentChannel = () => channelNumber(visible('#sq [data-f="ch"]')?.textContent);

async function nextMiningChannel(signal, visited) {
  const current = currentChannel();
  if (!current) throw new Error('อ่านแชนแนลปัจจุบันไม่ได้');
  visited.add(current);
  const openedHere = !channelWindow();
  try {
    if (openedHere) {
      press(signal, visible('#sq [data-a="ch"]'), 'ไม่พบปุ่มแชนแนลในเกม');
    }
    const channelPanel = await waitFor(signal, channelWindow, 3000, 'เปิดหน้าต่างแชนแนลไม่ได้');
    const choices = await waitFor(signal, () => {
      const rows = [...channelPanel.querySelectorAll('[data-f="grid"] [data-chn]')]
        .filter(tile => tile.getClientRects().length)
        .map(tile => {
          const count = tile.innerText.match(/(\d+)\s*\/\s*(\d+)/);
          return count && { tile, id: Number(tile.dataset.chn), players: Number(count[1]), capacity: Number(count[2]) };
        }).filter(Boolean);
      return rows.length ? rows : null;
    }, 4000, 'เกมยังไม่แสดงจำนวนผู้เล่นของแต่ละแชนแนล');
    const choice = choices.filter(row => row.id > 0 && !visited.has(row.id) && row.players < row.capacity)
      .sort((a, b) => a.players - b.players || a.id - b.id)[0];
    if (!choice) return false;
    press(signal, choice.tile, 'เลือกแชนแนลไม่ได้');
    const switchButton = await waitFor(signal, () => {
      const destination = visible('[data-f="to"]', channelPanel)?.textContent;
      if (channelNumber(destination) !== choice.id || currentChannel() !== current) return null;
      const button = visible('button[data-a="go"]', channelPanel);
      return button && !button.disabled && button;
    }, 2200, 'เกมไม่ยืนยันแชนแนลปลายทาง CH ' + choice.id, 100);
    say('ไม่เจอแร่ · กำลังย้าย CH ' + current + ' → CH ' + choice.id);
    press(signal, switchButton, 'กดสลับแชนแนลไม่ได้');
    await waitFor(signal, () => currentChannel() === choice.id && hudAuto() && weight() !== null,
      16000, 'ยังยืนยันการเข้า CH ' + choice.id + ' ไม่ได้', 200);
    say('เข้า CH ' + choice.id + ' แล้ว · ค้นหาสายแร่ต่อ');
    return true;
  } finally {
    const remaining = channelWindow();
    if (openedHere && remaining) {
      visible('[data-sqb="close"]', remaining)?.click();
    }
  }
}

async function miningTravel(signal, destination, useWarp) {
  if (destination === 'here' || mapMatches(currentZone(), destination)) return;
  const yard = destination === 'Little Stone Yard';
  const name = yard ? 'Firefly Farm' : destination;
  const entry = miningMapEntry(name);
  if (!entry) throw new Error('ไม่พบ ' + name + ' ในเกม · ลองเลือกแผนที่ที่อยู่ตอนนี้');
  let map = await openWindow(signal, 'M', mapWindow);
  const origin = mapArea(map);
  if (mapMatches(origin, name) && !yard) {
    closeWindow(signal, 'map');
    return;
  }
  if (!mapMatches(origin, name) && useWarp) {
    const id = await selectMap(signal, map, name, entry);
    const warp = visible('button[data-warp="' + CSS.escape(id) + '"]', map);
    if (warp && !warp.disabled) {
      const zone = currentZone();
      const requestedAt = performance.now();
      say('กำลังวาร์ปไป ' + name + ' · ' + warp.innerText.trim());
      press(signal, warp, 'กดวาร์ปไม่ได้');
      await waitFor(signal, () => currentZone() !== zone || mapMatches(mapArea(map), name) ||
        performance.now() - requestedAt >= 4500, 6000, 'เกมยังไม่ตอบสนองหลังสั่งวาร์ป', 150);
      map = await openWindow(signal, 'M', mapWindow);
      if (!mapMatches(mapArea(map), name) && !mapMatches(currentZone(), name)) {
        throw new Error('วาร์ปแล้วแต่ยังไม่ถึง ' + name);
      }
      if (!yard) {
        closeWindow(signal, 'map');
        return;
      }
    }
  }
  const walkName = yard ? 'Fieldside Quarry F1' : name;
  const route = await selectMap(signal, map, walkName, miningMapEntry(walkName));
  say('กำลังเดินไป ' + mapLabel(destination));
  await beginMapWalk(signal, map, route);
  walkingToDestination = true;
  await dismissFarmMap(signal);
  const beforeWalk = currentZone();
  if (yard) {
    // Little Stone Yard is a zone inside Firefly Farm, next to the quarry mouth.
    // Stop at the first new zone instead of waiting for an exact label for minutes.
    let reachedZone = mapMatches(beforeWalk, destination) ? beforeWalk : null;
    try {
      if (!reachedZone) {
        reachedZone = await waitFor(signal, () => {
          const zone = currentZone();
          if (mapMatches(zone, destination)) return zone;
          if (zone && zone !== beforeWalk && !forestCampZone.test(zone)) return zone;
          return false;
        }, 45000, 'ยังเดินไป ' + mapLabel(destination) + ' ไม่ได้', 100, false, walkHealPoll(signal));
      }
    } catch (error) {
      if (!(error instanceof GameWaitTimeout) || signal.aborted) throw error;
      throw new Error('เดินไป ' + mapLabel(destination) + ' ไม่ได้ · เกมหยุดที่ ' +
        (currentZone() || 'ไม่ทราบตำแหน่ง') + ' · ลองกดเดินเองหนึ่งครั้ง');
    }
    const canvas = visible('canvas#view');
    if (!canvas) throw new Error('ไม่พบภาพเกมสำหรับหยุดเดิน');
    // Any movement key cancels the game's automatic navigation.
    await nightCampMining.holdKeys(canvas, ['a'], 85, signal);
    walkingToDestination = false;
    if (!mapMatches(reachedZone, destination)) {
      say('ถึง ' + reachedZone + ' · เริ่มค้นหาแร่ใกล้เคียง');
    }
    return;
  }
  const deadline = performance.now() + 160000;
  let leftOrigin = false;
  while (performance.now() < deadline) {
    await waitFor(signal, () => {
      const zone = currentZone();
      if (zone && zone !== beforeWalk) leftOrigin = true;
      return mapMatches(zone, name) || (leftOrigin && /^(?:(?:Entrance|ทางเข้า)(?:\s*[·(].*)?)$/i.test(zone || ''));
    },
    Math.max(100, deadline - performance.now()), 'เดินไม่ถึง ' + name, 240, false, walkHealPoll(signal));
    if (mapMatches(currentZone(), name)) {
      walkingToDestination = false;
      return;
    }
    map = await openWindow(signal, 'M', mapWindow);
    const area = mapArea(map);
    closeWindow(signal, 'map');
    if (mapMatches(area, name)) {
      walkingToDestination = false;
      return;
    }
    await waitFor(signal, () => !/^(?:(?:Entrance|ทางเข้า)(?:\s*[·(].*)?)$/i.test(currentZone() || ''), 22000,
      'เกมหยุดที่ทางเข้า ' + area, 390, false, walkHealPoll(signal));
  }
  throw new Error('เดินไม่ถึง ' + name);
}

async function mine(signal, shouldSell) {
  checkAlive();
  const initialWeight = weight();
  if (initialWeight === null || !hudAuto()) throw new Error('กรุณาเข้าเล่นด้วยตัวละครก่อน');
  if (autoOn()) throw new Error('ปิด AUTO ของเกมก่อนเริ่มขุดแร่');
  if (initialWeight >= activeSellAt() || weightPrompt()) {
    if (!sellToggle.checked) return `กระเป๋าถึง ${Math.round(activeSellAt() * 100)}% · เก็บวัสดุไว้แล้ว`;
    await sellMaterials(signal);
    if (mineMapSelect.value === 'here') {
      return 'ขายวัสดุแล้ว · เลือกจุดขุดจากเมนูเพื่อเดินทางกลับ';
    }
  }
  const destination = mineMapSelect.value;
  const { level, tier } = await miningStatus(signal);
  const floorLevel = nightCampMiningFloors.get(destination) || 0;
  if (floorLevel > level) return destination + ' ต้องมี Mining Lv ' + floorLevel + ' · ตอนนี้ Lv ' + level;
  const selected = oreSelect.value;
  const names = selected === 'all' ? [...ores.keys()] : [selected];
  const byLevel = names.filter(name => ores.get(name).level <= level &&
    (destination === 'here' || ores.get(name).maps.includes(destination)));
  if (!byLevel.length) {
    if (selected !== 'all') return selected + ' ต้องมี Mining Lv ' + ores.get(selected).level + ' · ตอนนี้ Lv ' + level;
    return 'Mining Lv ' + level + ' ยังขุดแร่ในจุดที่เลือกไม่ได้';
  }
  const eligible = byLevel.filter(name => nightCampPickaxes.indexOf(ores.get(name).pickaxe) <= tier);
  if (!eligible.length) {
    if (selected !== 'all') return selected + ' ต้องใช้พลั่ว ' + ores.get(selected).pickaxe + ' ขึ้นไป';
    return 'พลั่วปัจจุบันยังขุดแร่ในจุดที่เลือกไม่ได้';
  }
  const types = eligible.filter(name => builtinOres.has(name) || oreSamples[name]);
  if (!types.length) return 'เลือกชนิดแร่แล้วกด “จำรูปสายแร่” เพื่อสอนโปรแกรมครั้งแรก';
  const unrecorded = eligible.length - types.length;
  if (destination !== 'here' && destination !== 'Little Stone Yard' && !miningMapEntry(destination)) {
    await loadMaps(signal);
  }
  const visitedChannels = new Set();
  let travelNeeded = true;
  while (!signal.aborted) {
    if (destination !== 'Little Stone Yard' && destination !== 'here' && (healthRatio() ?? 1) < 0.55) {
      return 'HP ต่ำกว่า 55% · หยุดก่อนเข้าเหมือง';
    }
    if (travelNeeded) await miningTravel(signal, destination, warpToggle.checked);
    closeWindow(signal, 'map');
    const canvas = visible('canvas#view');
    if (!canvas) throw new Error('ไม่พบภาพเกม');
    const spotZone = () => {
      const zone = currentZone();
      return /^(?:(?:Entrance|ทางเข้า)(?:\s*[·(].*)?)$/i.test(zone || '') ? (destination === 'here' ? null : destination) : zone;
    };
    showKnownSpots(spotZone());
    const before = weight();
    const result = await nightCampMining.mineNearby({
      canvas, signal, say, weight, types, samples: oreSamples, oreCatalog: ores,
      zone: spotZone, onSpot: () => showKnownSpots(spotZone()),
      check() {
        checkAlive();
        if (!hudAuto()) throw new Error('หยุดขุดเพราะหน้าจอเกมเปลี่ยน');
        if (mapWindow() || shopWindow() || channelWindow() || lifeWindow() || autoOn()) {
          throw new Error('หยุดขุด กรุณาปิดหน้าต่างเกมและกลับไปที่สายแร่');
        }
        if (destination !== 'Little Stone Yard' && (healthRatio() ?? 1) < 0.55) {
          throw new Error('HP ต่ำกว่า 55% · หยุดขุดแล้ว');
        }
        const load = weight();
        if (load === null) throw new Error('เกมยังไม่แสดงน้ำหนักกระเป๋า');
        return load >= 0.7 || Boolean(weightPrompt());
      }
    });
    if (result !== 'heavy') {
      const collected = weight() > before;
      if (result === 'unconfirmed') return 'เจอสายแร่แต่ขุดไม่สำเร็จ · ตรวจตำแหน่งหรือแถบจังหวะ';
      if (hopToggle.checked) {
        if (collected) visitedChannels.clear();
        const zone = currentZone();
        if (await nextMiningChannel(signal, visitedChannels)) {
          travelNeeded = currentZone() !== zone;
          continue;
        }
        return 'สำรวจแล้ว ' + visitedChannels.size + ' แชนแนล · ไม่มีแชนแนลว่างที่ยังไม่ได้ลอง';
      }
      const message = collected ? 'เก็บแร่แล้ว · สำรวจรอบนี้เสร็จ'
        : 'สำรวจแล้วไม่พบสายแร่ที่ขุดได้';
      return unrecorded ? message + ' · ยังไม่ได้จำรูปอีก ' + unrecorded + ' ชนิด' : message;
    }
    if (!sellToggle.checked) return `กระเป๋าถึง ${Math.round(activeSellAt() * 100)}% · เก็บวัสดุไว้แล้ว`;
    await sellMaterials(signal);
    if (destination === 'here') return 'ขายวัสดุแล้ว · เลือกจุดขุดจากเมนูเพื่อเดินทางกลับ';
    visitedChannels.clear();
    travelNeeded = true;
  }
  return 'หยุดแล้ว';
}
