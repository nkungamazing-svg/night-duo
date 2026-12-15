/* Copyright (c) 2026 Androidmodthai. All rights reserved. */
/* SPDX-License-Identifier: LicenseRef-Androidmodthai-Proprietary */
/* Written authorization from the rights holder is required to modify, bypass licensing, or redistribute this software. See LICENSE.txt. */
(() => {
  'use strict';

  // cache ฟังก์ชันสูตรที่พบครั้งแรก: undefined = ยังไม่ลอง, null = ไม่พบ, function = พบแล้ว
  let foundFn = undefined;

  // main world อ่านสูตร %EXP ของเกมเอง (NC.JobFit.mapExp) ตาม map id + เลเวลผู้เล่น
  // ตัวช่วย isolated world ไม่มีทางแตะ window.NC จึงขอผ่านอีเวนต์เดิมแบบ farm-spot
  // ตอบเฉพาะตัวเลขที่เกมคำนวณให้ · ไม่แก้สถานะเกม ไม่เปิดหน้าต่างใด ๆ
  document.addEventListener('nightcamp-helper:farm-spot', event => {
    let response = null;
    let answered = false;
    try {
      if (event.target !== document || typeof event.detail !== 'string') return;
      const request = JSON.parse(event.detail);
      if (request.action !== 'map-exp') return;
      answered = true;
      const nc = window.NC;
      const heroLv = Number(request.level);
      const mapId = typeof request.map === 'string' && request.map ? request.map : null;
      if (mapId && Number.isFinite(heroLv) && heroLv > 0) {
        if (foundFn === null) {
          response = null;
        } else if (typeof foundFn === 'function') {
          try {
            const v = foundFn(mapId, heroLv);
            if (Number.isFinite(v)) response = v;
          } catch { /* ฟังก์ชันที่ cache ใช้ไม่ได้แล้ว รีเซ็ต */ foundFn = undefined; }
        } else {
          // ชื่อฟังก์ชัน/แหล่งข้อมูลของเกมอาจต่างกันตามเวอร์ชัน · ลองทุกชื่อที่เป็นไปได้
          const fnNames = ['mapExp', 'digest'];
          // ลอง nc.JobFit?.mapExp (src, mapId, heroLv) เป็นหลัก
          const owners = [nc?.JobFit, nc, nc?.game];
          // const sources = [null, nc.game, nc, nc.JobFit];
          const sources = [null, nc?.game, nc, nc?.JobFit];
          let picked = null; // { fn, owner, src, order }
          outer: for (const name of fnNames) {
            for (const owner of owners) {
              const fn = owner && typeof owner[name] === 'function' ? owner[name] : null;
              if (!fn) continue;
              for (const src of sources) {
                try {
                  // ลองทั้ง (src, mapId, heroLv) และ (mapId, heroLv) และ (heroLv, mapId)
                  for (const order of [0, 1, 2]) {
                    const args = order === 0 ? [src, mapId, heroLv]
                      : order === 1 ? [mapId, heroLv]
                      : [heroLv, mapId];
                    // nc.JobFit.mapExp(src, mapId, heroLv)
                    const value = fn.apply(owner, args);
                    if (Number.isFinite(value)) { response = value; picked = { fn, owner, src, order }; break outer; }
                  }
                } catch { /* ลองถัดไป */ }
              }
            }
          }
          if (picked) {
            const { fn, owner, src, order } = picked;
            foundFn = (m, l) => {
              const args = order === 0 ? [src, m, l]
                : order === 1 ? [m, l]
                : [l, m];
              return fn.apply(owner, args);
            };
          } else if (nc) {
            foundFn = null;
          }
          // ยังไม่ได้เลขเลย = ตอบ null ให้ตัวช่วยซ่อน %EXP ไป (ไม่เดาเลข)
        }
      }
    } catch {
      // ไม่มีสูตร/แมพนี้คำนวณไม่ได้ = ตอบ null ให้ตัวช่วยซ่อน %EXP ไป (ไม่เดาเลข)
    }
    // ตอบครั้งเดียวต่อคำขอ: ถ้าขั้นตรวจต้นทางออกไปก่อน (ไม่ใช่คำขอ) จะไม่ตอบอะไรเลย
    if (answered) document.dispatchEvent(new CustomEvent('nightcamp-helper:farm-spot-result', { detail: JSON.stringify(response) }));
  });
})();
