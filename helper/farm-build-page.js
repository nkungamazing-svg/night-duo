/* Copyright (c) 2026 Androidmodthai. All rights reserved. */
/* SPDX-License-Identifier: LicenseRef-Androidmodthai-Proprietary */
/* Written authorization from the rights holder is required to modify, bypass licensing, or redistribute this software. See LICENSE.txt. */
(() => {
  'use strict';

  // Runs in the game's main world so it can read window.NC. The isolated-world
  // Helper asks for the build with a DOM event and receives the encoded code.
  if (window.__nightcampBuildExport) return;
  window.__nightcampBuildExport = true;

  const pick = (source, keys) => {
    const result = {};
    if (!source || typeof source !== 'object') return result;
    for (const key of keys) if (source[key] !== undefined) result[key] = source[key];
    return result;
  };

  const readStorage = key => {
    try {
      return JSON.parse(window.localStorage.getItem(key) || 'null');
    } catch {
      return null;
    }
  };

  function collectBuild() {
    const nc = window.NC;
    const online = nc && nc.Online;
    const self = online && online.snap && online.snap.self;
    if (!self || !self.job) return null;

    const bag = Array.isArray(online.bag) ? online.bag : [];
    const worn = {};
    const equip = {};
    const skills = {};
    const fashion = { hair: 1, fhat: 1, frobe: 1 };

    for (const slot in self.wu || {}) {
      for (const item of bag) {
        if (item && String(item.u) === String(self.wu[slot])) {
          worn[slot] = pick(item, ['id', 'rows', 'ref', 'g', 'taint', 'rv', 'dm']);
          break;
        }
      }
    }
    for (const slot in self.equip || {}) {
      if (self.equip[slot] && !fashion[slot]) equip[slot] = { id: self.equip[slot] };
    }
    for (const id in self.skills || {}) {
      const value = self.skills[id];
      const level = typeof value === 'number' ? value : value && value.lv;
      if (level > 0) skills[id] = { lv: level };
    }

    let auto = null;
    try {
      auto = nc.Auto && nc.Auto.set ? nc.Auto.set : readStorage('nightcamp.auto.v1');
    } catch {
      auto = null;
    }
    const premium = readStorage('nightcamp.autoprem.v1');
    const name = String(self.name || '');
    const build = pick(self, ['job', 'lv', 'jobLv', 'base', 'derived', 'hotbar', 'buffs']);
    build.name = name;
    build.skills = skills;
    build.equip = equip;
    build.worn = worn;
    build.buildLoot = pick(self.buildLoot, ['runes', 'keystone', 'relics', 'relicsOn',
      'pas', 'pas2', 'pas3', 'slots', 'artV', 'ammoElement', 'ammoShots']);

    const loot = self.buildLoot || {};
    const slots = Array.isArray(loot.slots) ? loot.slots : [];
    const artPts = {};
    const arts = {};
    const cardId = /^[a-z0-9_]{1,40}$/;
    const copyCards = (source, target) => {
      let count = 0;
      if (!source || typeof source !== 'object') return;
      for (const id in source) {
        if (cardId.test(id) && (source[id] | 0) > 0 && count++ < 1500) target[id] = source[id] | 0;
      }
    };
    copyCards(loot.arts, arts);
    copyCards(loot.artPts, artPts);
    const perSlotPts = {};
    const perSlotArts = {};
    for (const slot of slots) {
      if (typeof slot !== 'string') continue;
      perSlotPts[slot] = artPts[slot] = (loot.artPts || {})[slot] | 0;
      perSlotArts[slot] = arts[slot] = (loot.arts || {})[slot] | 0;
    }
    build.buildLoot.artPts = artPts;
    build.buildLoot.arts = arts;
    build.auto = pick(auto, ['skills', 'skillOnly', 'slots', 'keepBuffs']);
    if (premium && premium[name]) {
      build.autoPremium = {};
      build.autoPremium[name] = pick(premium[name], ['skillMode', 'skillOrder']);
    }
    build.at = new Date().toISOString();

    return {
      tool: 'JAMESMER Build Export',
      version: 1,
      at: build.at,
      me: { name, lv: self.lv, jobLv: self.jobLv, job: self.job },
      buildFull: build
    };
  }

  const encode = value => window.btoa(unescape(encodeURIComponent(JSON.stringify(value))))
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

  document.addEventListener('nightcamp-helper:build-request', event => {
    if (event.target !== document) return;
    let detail;
    try {
      const pack = collectBuild();
      detail = pack
        ? { ok: true, code: encode(pack), name: pack.me.name || '' }
        : { ok: false, message: 'ยังอ่านข้อมูลตัวละครไม่ได้ · เข้าเกมด้วยตัวละครก่อน' };
    } catch (error) {
      detail = { ok: false, message: 'อ่านข้อมูลบิลด์ไม่สำเร็จ: ' + String(error && error.message || error) };
    }
    document.dispatchEvent(new CustomEvent('nightcamp-helper:build-result', {
      detail: JSON.stringify(detail)
    }));
  });
})();
