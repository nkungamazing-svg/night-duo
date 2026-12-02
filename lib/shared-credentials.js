'use strict';

/**
 * Credentials ที่ใช้ร่วมกันระหว่างการพัฒนาเท่านั้น
 *
 * ห้ามอ่านจากไฟล์ที่ถูกบรรจุลง installer (notify-shared.json / ocr-shared.json)
 * เพราะผู้ใช้ปลายทางสามารถแกะ token ออกจากไฟล์ติดตั้งได้
 * ตัวติดตั้งที่แจกจ่ายจะไม่มี token/key ใด ๆ — ผู้ใช้ต้องใส่ของตัวเองในแอป
 * หรือตั้ง environment variable เฉพาะเครื่องผู้พัฒนา
 */

function envValue(name) {
  return String(process.env[name] || '').trim();
}

function loadBotToken() {
  return envValue('NIGHTCAMP_BOT_TOKEN');
}

function loadOcrKey() {
  return envValue('NIGHTCAMP_OCR_KEY');
}

module.exports = { loadBotToken, loadOcrKey };
