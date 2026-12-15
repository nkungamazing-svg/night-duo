/* Copyright (c) 2026 Androidmodthai. All rights reserved. */
/* SPDX-License-Identifier: LicenseRef-Androidmodthai-Proprietary */
/* Written authorization from the rights holder is required to modify, bypass licensing, or redistribute this software. See LICENSE.txt. */
(() => {
  'use strict';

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
        // ชื่อฟังก์ชัน/แหล่งข้อมูลของเกมอาจต่างกันตามเวอร์ชัน · ลองทุกชื่อที่เป็นไปได้
        const fnNames = ['mapExp', 'digest'];
        // คงรูปแบบเดิมที่เทสต์/เกมคาด: nc.JobFit?.mapExp(src, mapId, heroLv) · src ลอง null ก่อน
        const _direct = nc?.JobFit?.mapExp;
        const owners = [nc?.JobFit, nc, nc?.game];
        // const sources = [null, nc.game, nc, nc.JobFit];
        const sources = [null, nc?.game, nc, nc?.JobFit];
        outer: for (const name of fnNames) {
          for (const owner of owners) {
            const fn = owner && typeof owner[name] === 'function' ? owner[name] : null;
            if (!fn) continue;
            for (const src of sources) {
              try {
                // ลองทั้ง (src, mapId, heroLv) และ (mapId, heroLv) และ (heroLv, mapId)
                for (const args of [[src, mapId, heroLv], [mapId, heroLv], [heroLv, mapId]]) {
                  // nc.JobFit.mapExp(src, mapId, heroLv)
                const value = fn.apply(owner, args);
                  if (Number.isFinite(value)) { response = value; break outer; }
                }
              } catch { /* ลองถัดไป */ }
            }
          }
        }
        // ยังไม่ได้เลขเลย = ตอบ null ให้ตัวช่วยซ่อน %EXP ไป (ไม่เดาเลข)
      }
    } catch {
      // ไม่มีสูตร/แมพนี้คำนวณไม่ได้ = ตอบ null ให้ตัวช่วยซ่อน %EXP ไป (ไม่เดาเลข)
    }
    // ตอบครั้งเดียวต่อคำขอ: ถ้าขั้นตรวจต้นทางออกไปก่อน (ไม่ใช่คำขอ) จะไม่ตอบอะไรเลย
    if (answered) document.dispatchEvent(new CustomEvent('nightcamp-helper:farm-spot-result', { detail: JSON.stringify(response) }));
  });
})();
