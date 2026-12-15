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
      if (nc && typeof nc.JobFit?.mapExp === 'function' && mapId && Number.isFinite(heroLv) && heroLv > 0) {
        // อาร์กิวเมนต์แรกของเกมคือแหล่งข้อมูล (src) ซึ่งเกมส่งค่าเฉพาะของมันเอง ไม่ใช่ null
        // ลองจากค่า null แล้วต่อด้วยแหล่งข้อมูลจริงของเกมตามลำดับ (อ่านอย่างเดียว) · ค่าแรกที่เกมคำนวณได้เท่านั้น
        const sources = [null, nc.game, nc, nc.JobFit];
        for (const src of sources) {
          try {
            const value = nc.JobFit.mapExp(src, mapId, heroLv);
            if (Number.isFinite(value)) { response = value; break; }
          } catch { /* แหล่งนี้ใช้ไม่ได้ ลองแหล่งถัดไป */ }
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
