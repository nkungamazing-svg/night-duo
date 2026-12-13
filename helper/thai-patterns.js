/* Copyright (c) 2026 Androidmodthai. All rights reserved. */
/* SPDX-License-Identifier: LicenseRef-Androidmodthai-Proprietary */
/* Shared Thai/English UI patterns for MR.Camp (testable outside the game page). */
'use strict';

const ThaiPatterns = (() => {
  // ปุ่มซ่อม: "Repair", "Repair all", "ซ่อม", "ซ่อมทั้งหมด"
  const repairLabel = /^(?:Repair|ซ่อม)/i;

  // โซนค่ายกลางป่า — รองรับทั้งชื่ออังกฤษและไทย และ suffix "· ..." / "(...)"
  const forestCampZone = /^(?:(?:Forest Camp|Campfire Yard|Market Square|Guild Yard|Training Yard|Meeting Yard|Stargazing Hill|ค่ายกลางป่า|ค่ายป่ากลาง|ลานกองไฟ|ลานตลาด|ลานกิลด์|ลานสมาคม|ลานฝึกซ้อม|ลานประชุม|ลานชุมนุม|เนินดูดาว)(?:\s*[·(].*)?)$/i;

  const returnToCamp = /^(?:Return to Camp|กลับค่าย|กลับไปที่ค่าย|กลับสู่ค่าย|กลับแคมป์)(?=$|[\s(\d])/i;
  const goThere = /^(?:Go there|ไปที่นั่น|ไปที่นี่|ไปตรงนั้น|พาไปที่นั่น)$/i;
  // ปุ่มนำทางจริงในเกม: button[data-route="<mapId>"] ชื่อ "นำทางไปที่นี่" / "Navigate here"
  const navigateHere = /^(?:Navigate here|นำทางไปที่นี่|นำทางไปตรงนี้|แสดงเส้นทาง)$/i;
  // ปุ่มเดินอัตโนมัติใน UI แผนที่ใหม่: button[data-walk="<mapId>"] ชื่อ "เดินอัตโนมัติ"
  const autoWalk = /^(?:Auto walk|เดินอัตโนมัติ)$/i;
  const walkToCoco = /Walk to Uncle Coco|โกโก้/i;

  const mapFit = {
    fit: /Level fits you right now|เลเวล(?:เหมาะ|พอดี)/i,
    hard: /Monsters still outclass you|มอน(?:สเตอร์)?(?:ยัง)?(?:เก่ง|แข็ง)กว่า/i,
    easy: /Too easy, low EXP|ง่ายไป|EXP น้อย/i
  };

  // แผงรายละเอียดแผนที่ของเกม: "Lv. 1-10" / "เลเวล 1-10" / "ระดับ 1-10"
  const mapLevel = /^(?:Lv\.?|เลเวล|ระดับ)\s*(\d+(?:\s*[-–—]\s*\d+|\+)?)/i;
  // เกมไทยแสดง "EXP +5%" ส่วนเกมอังกฤษแสดง "EXP here 5%" — รับทั้งสองแบบ
  const mapExp = /^(?:EXP|ค่าประสบการณ์|ประสบการณ์)\s*(?:(?:here|ที่นี่|ณ ที่นี้|ในพื้นที่)\s*)?\+?\s*(\d+(?:\.\d+)?)\s*%$/i;

  return { repairLabel, forestCampZone, returnToCamp, goThere, navigateHere, autoWalk, walkToCoco, mapFit, mapLevel, mapExp };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = ThaiPatterns;
