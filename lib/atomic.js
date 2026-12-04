'use strict';

const fs = require('node:fs');
const path = require('node:path');

/* เขียนไฟล์แบบ atomic: เขียน .tmp ก่อนแล้ว rename ทับ
 * กันไฟล์ config เสียหายเมื่อแอปถูกปิด/ไฟดับระหว่างเขียน */
function writeFileAtomic(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  try {
    fs.writeFileSync(tmp, data, 'utf8');
    fs.renameSync(tmp, file);
  } catch (error) {
    try { fs.rmSync(tmp, { force: true }); } catch { /* ignore */ }
    throw error;
  }
}

function writeJsonAtomic(file, value) {
  writeFileAtomic(file, `${JSON.stringify(value, null, 2)}\n`);
}

module.exports = { writeFileAtomic, writeJsonAtomic };
