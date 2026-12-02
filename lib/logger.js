'use strict';

const fs = require('node:fs');
const path = require('node:path');

const DEFAULT_MAX_BYTES = 2 * 1024 * 1024;

/**
 * สร้างฟังก์ชัน appendLog(file, message) ที่เขียน log ลงโฟลเดอร์ที่กำหนด
 * หมุนไฟล์เป็น .old เมื่อเกินขนาดสูงสุด
 */
function createLogger(logDirectory, { maxBytes = DEFAULT_MAX_BYTES } = {}) {
  return function appendLog(file, message) {
    try {
      fs.mkdirSync(logDirectory, { recursive: true });
      const target = path.join(logDirectory, file);
      try {
        if (fs.statSync(target).size > maxBytes) fs.renameSync(target, `${target}.old`);
      } catch {
        /* ไฟล์ยังไม่มี */
      }
      fs.appendFileSync(target, `${new Date().toISOString()} ${message}\n`);
    } catch {
      /* เขียน log ไม่ได้: ไม่รบกวนการเล่นเกม */
    }
  };
}

module.exports = { createLogger, DEFAULT_MAX_BYTES };
