'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { readFarmSource } = require('./farm-source.js');

const farm = readFarmSource();

const watchBody = farm.slice(farm.indexOf('function farmWatchTick()'));
const tickBody = watchBody.slice(0, watchBody.indexOf('setInterval(() => { try { farmWatchTick(); }'));

test('full watchdog warns at 90s, reopens AUTO at 180s, restarts the round at 300s', () => {
  assert.match(farm, /farmStuckWarnMs = 90000/);
  assert.match(farm, /farmStuckReopenMs = 180000/);
  assert.match(farm, /farmStuckRestartMs = 300000/);
  assert.match(farm, /farmStuckGraceMs = 15000/);
  assert.match(farm, /farmWatchLog\('warn'/);
  assert.match(farm, /farmWatchLog\('reopen-auto'/);
  assert.match(farm, /farmWatchAbortRun\('farm-stuck'/);
  assert.match(farm, /farmWatchRecoverSignal/);
  assert.match(farm, /modeSelect\.value !== 'farm'\) return false/);
  // ขั้นเปิด AUTO ใหม่: ปิด AUTO อย่างเดียว ให้ farmUntilHeavy เดิมเปิดใหม่เอง ไม่กด Start แข่งกับรอบหลัก
  assert.match(tickBody, /press\(run\.signal, hudAuto\(\)/);
  assert.doesNotMatch(tickBody, /startFarming\(|warpToForestCamp\(|dismissStuckWindowsForTest/);
});

test('watchdog restart goes through the existing round-restart path with its own cap', () => {
  // ยกเลิกทั้งรอบด้วยสัญญาณเฉพาะ แล้ว scheduleFarmRestart เดิมเริ่มใหม่ (เพดาน 3 ครั้ง/รอบ 10 นาทีเท่าเดิม)
  assert.match(farm, /run\.abort\(farmWatchRecoverSignal\)/);
  assert.match(farm, /const byWatchdog = signal\.reason === farmWatchRecoverSignal/);
  assert.match(farm, /failed: failed \|\| byWatchdog/);
  assert.match(farm, /aborted: signal\.aborted && !byWatchdog/);
  assert.match(farm, /allowRestart: byWatchdog/);
  assert.match(farm, /scheduleFarmRestart\(/);
  // กดหยุดเอง/หมดไลเซนส์ต้องไม่หลุดไปเป็นเริ่มใหม่อัตโนมัติ
  assert.match(farm, /userStopped: userStopped && !byWatchdog/);
  // เคส watchdog เริ่มรอบใหม่ได้แม้ไม่ได้ติ๊กเริ่มใหม่อัตโนมัติไว้ แต่ยังติดเพดานเดิม
  assert.match(farm, /!autoRestartToggle\.checked && !allowRestart/);
  assert.match(farm, /restartCap = farmRestartLimit/);
  // เพดานของ watchdog แยกจากตัวนับระบบเดิม ห้ามล้างตอนเริ่มรอบ (ไม่งั้นเพดานไม่เคยถึง)
  assert.match(farm, /let watchRestartCount = 0/);
  assert.match(farm, /watchRestartCount >= farmRestartLimit/);
  assert.match(farm, /farmWatchLog\('give-up'/);
  assert.doesNotMatch(farm.slice(farm.indexOf('runStartedAt = performance.now()'), farm.indexOf('runStartedAt = performance.now()') + 200),
    /farmWatchResetCounts/);
  // ไม่ส่งเสียงหยุดและไม่แจ้ง Discord ตอน watchdog จะเริ่มรอบใหม่เอง
  assert.match(farm, /signal\.reason !== farmWatchRecoverSignal &&\s+stopVoiceToggle\.checked/);
  assert.match(farm, /noDiscordNotify: noDiscordNotify \|\| signal\.reason === farmWatchRecoverSignal/);
  // farmUntilHeavy กำลังกู้ AUTO ที่ดับอยู่ ห้าม watchdog นับซ้ำ
  assert.match(farm, /เกมหยุด AUTO · \/\.test\(message \|\| ''\)\) farmWatchReset\(\)/);
});

test('watchdog does not count normal standing-still steps as stuck farming', () => {
  // ขาย/ฝาก/คราฟ/เดินทาง/แผนที่/ข่าว/หน้าต่าง AUTO หรือ Status ค้างอยู่ = ไม่เข้าฝั่งฟาร์ม
  for (const name of ['shop', 'shopbag', 'store', 'bulk', 'bag', 'equip', 'craft', 'life', 'map', 'chan']) {
    assert.match(farm, new RegExp(`'${name}'`), `blocking window ${name}`);
  }
  assert.match(farm, /farmWatchBlockingWindows\.includes\(name\)/);
  assert.match(farm, /walkingToDestination/);
  assert.match(farm, /scanning \|\| recording/);
  // นั่งพักเมื่อยาหมด (ติ๊ก autoRest + ยาช่องลัดทั้งสองช่อง = 0) ไม่นับเป็นค้าง
  assert.match(farm, /if \(autoRest\)/);
  assert.match(farm, /if \(shortcutEmpty\)/);
  assert.match(farm, /button\[data-a="pot\$\{slot\}"\] \[data-f="n"\]/);
  // ชื่อหน้าต่างที่ไม่มีจริงต้องไม่ค้างในลิสต์ (Brew/Repair เป็นแท็บใน craft)
  const blockList = farm.slice(farm.indexOf('const farmWatchBlockingWindows'), farm.indexOf('let farmWatch'));
  for (const name of ['brew', 'forge', 'repair']) {
    assert.doesNotMatch(blockList, new RegExp(`'${name}'`), `no fake window ${name}`);
  }
});

test('watchdog progress uses real signals: HUD, position, window set, and say() messages', () => {
  assert.match(farm, /exp: farmDailyExpPercent\(\)/);
  assert.match(farm, /coins: typeof coinsRaw === 'number'/);
  assert.match(farm, /load: weight\(\)/);
  assert.match(farm, /zone: currentZone\(\)/);
  assert.match(farm, /farmWatchPosition\(\)/);
  assert.match(farm, /farmWatchMoved\(snapshot\.pos, farmWatch\.pos\)/);
  assert.match(farm, /Math\.hypot\(a\.x - b\.x, a\.y - b\.y\) >= 80/);
  // ข้อความฆ่า/ตายจาก say() รีเซ็ตเวลาให้ฝั่งฟาร์ม
  assert.match(farm, /farmWatchProgress\(\)/);
  // ฝั่งขั้นงานอื่นนับข้อความ say() ใหม่เป็นคืบหน้า
  assert.match(farm, /farmSayCount\+\+/);
  assert.match(farm, /say: farmSayCount/);
  assert.match(farm, /snap\.say !== watch\.say/);
});

test('phase watchdog covers non-farming steps with a longer threshold than real step waits', () => {
  assert.match(farm, /farmPhaseWarnMs = 240000/);
  assert.match(farm, /farmPhaseRestartMs = 300000/);
  assert.match(farm, /function farmPhaseTick\(openWindows\)/);
  assert.match(farm, /farmWatchAbortRun\('phase-stuck'/);
  assert.match(farm, /requestSnapshot\('phase-stuck', detail\)/);
  // ขั้นจริงที่รอนานสุดใช้เวลาไม่เกิน 180 วิ เส้นเตือน/กู้ของขั้นงานต้องอยู่เหนือกว่านั้น
  assert.match(farm, /}, 150000, 'ยังขายวัสดุไม่ได้ที่ร้านลุงโกโก้'/);
  assert.match(farm, /180000, 'เดินกลับค่ายไม่สำเร็จ'/);
});

test('step runner recovery has a hard cap and retry messages do not count as progress', () => {
  // ตัวรันขั้นงาน: ลองปกติครบแล้วกู้ต่อได้อีก farmRecoveryLimit ครั้ง แล้วโยนข้อผิดพลาดเดิมจบ
  // (เดิมกู้ต่อวน 30 วิไม่จบ: retry เพิ่มเรื่อย ๆ ไม่มีเงื่อนไขหยุด)
  assert.match(farm, /const farmRecoveryLimit = 3;/);
  assert.match(farm, /retry >= farmRetryLimit \+ farmRecoveryLimit/);
  assert.match(farm, /ลองใหม่ครบ \$\{farmRetryLimit \+ farmRecoveryLimit\} ครั้งแล้ว/);
  // พฤติกรรมปกติไม่เปลี่ยน: ลองปกติยังรอ 10 วิสูงสุด farmRetryLimit ครั้ง และยืนยันการขายยังจบเร็วกว่า
  assert.match(farm, /const farmRetryDelayMs = 10000;/);
  assert.match(farm, /const farmRetryLimit = 3;/);
  assert.match(farm, /if \(recovering && confirmationOnly\) \{\s*throw new Error\(error\.message/);
  // ข้อความลองใหม่/รอกู้ของตัวรันไม่นับเป็นความคืบหน้าของ phase watchdog อีก
  // (เดิม say() ทุกข้อความดัน farmSayCount ตัววนลองใหม่เลยรีเซ็ตเวลา watchdog ทุก 10/30 วิ)
  assert.match(farm, /farmSayCount\+\+/);
  assert.match(farm, /ลองใหม่/);
  assert.match(farm, /รอกู้การทำงานต่อ/);
  assert.match(farm, /test\(text\)/);
  assert.doesNotMatch(farm, /^\s*farmSayCount\+\+;\s*$/m);
});
