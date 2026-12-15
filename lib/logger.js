'use strict';

const fs = require('node:fs');
const path = require('node:path');

const DEFAULT_MAX_BYTES = 2 * 1024 * 1024;

/**
 * สร้างฟังก์ชัน appendLog(file, message) ที่เขียน log ลงโฟลเดอร์ที่กำหนด
 * หมุนไฟล์เป็น .old เมื่อเกินขนาดสูงสุด
 */
function createLogger(logDirectory, { maxBytes = DEFAULT_MAX_BYTES } = {}) {
  function appendLog(file, message) {
    writeLines(file, [`${new Date().toISOString()} ${message}`]);
  }

  // เขียนหลายบรรทัดในครั้งเดียว: stat/rename ตรวจครั้งเดียวต่อชุด ไม่ใช่ทุกบรรทัด
  function writeLines(file, lines) {
    try {
      const list = (lines || []).map(String);
      if (!list.length) return;
      fs.mkdirSync(logDirectory, { recursive: true });
      const target = path.join(logDirectory, file);
      try {
        if (fs.statSync(target).size > maxBytes) fs.renameSync(target, `${target}.old`);
      } catch {
        /* ไฟล์ยังไม่มี */
      }
      fs.appendFileSync(target, list.join('\n') + '\n');
    } catch {
      /* เขียน log ไม่ได้: ไม่รบกวนการเล่นเกม */
    }
  }

  appendLog.writeLines = writeLines;
  return appendLog;
}

/**
 * รวมกลุ่มบรรทัดก่อนเขียนจริง เพื่อไม่ให้ main process ต้องแตะดิสก์ทุกข้อความ
 * เก็บไว้ในหน่วยความจำต่อไฟล์ · เขียนครั้งเดียวเมื่อครบจำนวน/ครบเวลา หรือตอนสั่ง flush
 * ไลน์เกินกว่าที่เก็บได้จะทิ้งส่วนหัวที่เก่าที่สุด (กักไว้ไม่ให้หน่วยความจำโตไม่จำกัด)
 * ทุกบรรทัดในชุดเดียวกันใช้เวลาประทับเดียวกัน: ตัวอ่านไฟล์ที่แยกตามเวลาจะเห็นเป็นก้อนเดียว
 */
function createBatchLogger(logDirectory, {
  maxBytes = DEFAULT_MAX_BYTES,
  flushMs = 2000,
  flushLines = 50,
  maxQueuedLines = 500,
  appendLog = null,
} = {}) {
  const writeSync = appendLog || createLogger(logDirectory, { maxBytes });
  const writeBatch = typeof writeSync.writeLines === 'function'
    ? (file, lines) => writeSync.writeLines(file, lines)
    : (file, lines) => { for (const line of lines) writeSync(file, line); };
  const queues = new Map();

  function queueFor(file) {
    let q = queues.get(file);
    if (!q) {
      q = { lines: [], timer: null };
      queues.set(file, q);
    }
    return q;
  }

  function flush(file) {
    if (file) {
      const q = queues.get(file);
      if (!q || !q.lines.length) return 0;
      const lines = q.lines.splice(0, q.lines.length);
      if (q.timer) { clearTimeout(q.timer); q.timer = null; }
      // เวลาประทับในบรรทัด: ใส่ครั้งเดียวต่อชุดให้ไฟล์อ่านง่ายและยังไล่ซ้ำเดิมได้
      const stamp = new Date().toISOString();
      writeBatch(file, lines.map((line) => `${stamp} ${line}`));
      return lines.length;
    }
    let total = 0;
    for (const name of [...queues.keys()]) total += flush(name);
    return total;
  }

  function log(file, message) {
    try {
      const q = queueFor(file);
      q.lines.push(String(message));
      if (q.lines.length > maxQueuedLines) q.lines.splice(0, q.lines.length - maxQueuedLines);
      if (q.lines.length >= flushLines) { flush(file); return; }
      if (!q.timer) {
        q.timer = setTimeout(() => flush(file), flushMs);
        if (typeof q.timer.unref === 'function') q.timer.unref();
      }
    } catch {
      /* บันทึกไม่ได้: ไม่รบกวนการเล่นเกม */
    }
  }

  return { log, flush, pending: (file) => (queues.get(file)?.lines.length || 0) };
}

/**
 * กรองข้อความซ้ำติดกัน + ข้อความ MR.Camp ปกติที่ถี่ออกจากไฟล์ log ตอน Night Mode
 * ข้อความเตือน/หยุด/ผิดพลาดผ่านเสมอ · ข้อความเดิมซ้ำในช่วงเวลาที่กำหนดถูกยุบเป็นครั้งเดียว
 */
function createNightLogFilter({ repeatMs = 60000, now = () => Date.now() } = {}) {
  const ALERT = /(หยุด|เตือน|ผิดพลาด|ล้มเหลว|หมด|ต่ำ|ไม่สำเร็จ|นิ่ง|ตาย|หนี|วาร์ปกลับค่าย|กำลังไปหาลุง|กำลังขาย|กำลังฝาก|กำลังซ่อม|ฟื้น HP)/;
  let lastText = '';
  let lastAt = 0;
  let suppressed = 0;

  function note(text) {
    const t = String(text || '');
    const at = now();
    if (ALERT.test(t)) {
      lastText = t; lastAt = at; suppressed = 0;
      return true;
    }
    if (t && t === lastText && at - lastAt < repeatMs) { suppressed += 1; return false; }
    lastText = t; lastAt = at; suppressed = 0;
    return true;
  }

  return { note, suppressed: () => suppressed };
}

module.exports = { createLogger, createBatchLogger, createNightLogFilter, DEFAULT_MAX_BYTES };
