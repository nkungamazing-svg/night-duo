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

test('watchdog restart goes through the existing round-restart path without a cap', () => {
  // ยกเลิกทั้งรอบด้วยสัญญาณเฉพาะ แล้ว scheduleFarmRestart เดิมเริ่มใหม่ ไม่จำกัดจำนวนครั้ง
  assert.match(farm, /run\.abort\(farmWatchRecoverSignal\)/);
  assert.match(farm, /const byWatchdog = signal\.reason === farmWatchRecoverSignal/);
  assert.match(farm, /failed: failed \|\| byWatchdog/);
  assert.match(farm, /aborted: signal\.aborted && !byWatchdog/);
  assert.match(farm, /allowRestart: byWatchdog/);
  assert.match(farm, /scheduleFarmRestart\(/);
  // กดหยุดเอง/หมดไลเซนส์ต้องไม่หลุดไปเป็นเริ่มใหม่อัตโนมัติ
  assert.match(farm, /userStopped: userStopped && !byWatchdog/);
  // เคส watchdog เริ่มรอบใหม่ได้แม้ไม่ได้ติ๊กเริ่มใหม่อัตโนมัติไว้
  assert.match(farm, /!autoRestartToggle\.checked && !allowRestart/);
  // เริ่มใหม่ได้ไม่จำกัด: ไม่มีเพดานและไม่มีโค้ดตายของเพดานเก่า
  assert.match(farm, /let watchRestartCount = 0/);
  assert.doesNotMatch(farm, /farmRestartLimit|restartCap|farmWatchResetCounts|watchdogGaveUp/);
  assert.doesNotMatch(farm, /เริ่มใหม่อัตโนมัติครบ|farmWatchLog\('give-up'/);
  // ตัวนับของ watchdog ไม่ถูกล้างตอนเริ่มรอบ
  assert.doesNotMatch(farm.slice(farm.indexOf('runStartedAt = performance.now()'), farm.indexOf('runStartedAt = performance.now()') + 200),
    /watchRestartCount = 0/);
  // ไม่ส่งเสียงหยุดและไม่แจ้ง Discord ตอน watchdog จะเริ่มรอบใหม่เอง
  assert.match(farm, /signal\.reason !== farmWatchRecoverSignal &&\s+stopVoiceToggle\.checked/);
  assert.match(farm, /noDiscordNotify: noDiscordNotify \|\| willAutoRestart/);
  // farmUntilHeavy กำลังกู้ AUTO ที่ดับอยู่ ห้าม watchdog นับซ้ำ
  assert.match(farm, /เกมหยุด AUTO · \/\.test\(message \|\| ''\)\) farmWatchReset\(\)/);
});

test('empty shortcut potions escape to camp then restart instead of stopping forever', () => {
  assert.match(farm, /if \(error instanceof PotionsEmpty\) throw new Error\(await escapeToCamp\(signal, error\.message, revive\)\);/);
  assert.doesNotMatch(farm, /if \(error instanceof PotionsEmpty\) return escapeToCamp/);
});

test('automatic restarts notify only in the early rounds and show no growing attempt number', () => {
  assert.match(farm, /const farmRestartNotifyLimit = 3;/);
  assert.match(farm, /const farmRestartNotifyResetMs = 10 \* 60 \* 1000;/);
  assert.match(farm, /const quietRestart = willAutoRestart && restartCount >= farmRestartNotifyLimit;/);
  assert.match(farm, /noDiscordNotify: noDiscordNotify \|\| willAutoRestart/);
  // ส่งเหตุการณ์เริ่มใหม่ให้ main รวมเป็น Discord ข้อความเดียว
  assert.match(farm, /__NIGHTCAMP_HELPER_RESTART__/);
  assert.match(farm, /stopVoiceToggle\.checked && !quietRestart\) void playStopVoice\(\)/);
  assert.match(farm, /if \(performance\.now\(\) - runStartedAt >= farmRestartNotifyResetMs\) resetRestartStreak\(\);/);
  // ข้อความเริ่มใหม่ไม่มีเลขครั้งที่โตขึ้น
  assert.doesNotMatch(farm, /วินาที \(/);
  assert.doesNotMatch(farm, /เริ่มฟาร์มใหม่อัตโนมัติ · ลอง/);
  assert.doesNotMatch(farm, /เริ่มใหม่ผ่านระบบเดิม · ครั้งที่/);
});

test('repeated auto restarts show the count and reason with a stop button', () => {
  assert.match(farm, /data-restart-alert hidden/);
  assert.match(farm, /data-restart-alert-title/);
  assert.match(farm, /data-restart-alert-reason/);
  assert.match(farm, /data-restart-stop>ไม่ต้องเริ่มใหม่<\/button>/);
  assert.match(farm, /function renderRestartAlert\(\)/);
  assert.match(farm, /function resetRestartStreak\(\)/);
  assert.match(farm, /restartAlertTitle\.textContent = 'เริ่มใหม่ให้เองติดกัน ' \+ restartCount \+ ' ครั้ง'/);
  assert.match(farm, /lastRestartReasonCount > 1 \? ' · ซ้ำ ' \+ lastRestartReasonCount \+ ' ครั้ง'/);
  assert.match(farm, /if \(reasonText === lastRestartReason\) lastRestartReasonCount \+= 1;/);
  assert.match(farm, /renderRestartAlert\(\);/);
  // ครั้งแรกสีสงบ บอกว่าจะเริ่มใหม่ให้เอง · ครั้งที่ 2 ขึ้นไปค่อยขึ้นแถบส้มพร้อมจำนวนครั้ง
  assert.match(farm, /restartAlert\.classList\.toggle\('is-calm', restartCount === 1\)/);
  assert.match(farm, /restartAlertTitle\.textContent = 'เดี๋ยวเริ่มฟาร์มใหม่ให้เอง'/);
  assert.match(farm, /\.settings \.restart-alert\.is-calm \{[^}]*border-color:#2b5a72/);
  // แถบเตือนต้องซ่อนได้จริง (กฎ display:flex อยู่หลัง [hidden] ต้องมีกฎซ่อนเฉพาะตามหลัง)
  assert.match(farm, /\.settings \.restart-alert\[hidden\] \{ display:none; \}/);
  assert.ok(farm.indexOf('.settings .restart-alert[hidden]') > farm.indexOf('.settings .restart-alert {'),
    'hidden rule must come after the restart alert display rule');
  assert.match(farm, /data-auto-restart> เริ่มใหม่เมื่อหยุด<\/label>/);
  assert.match(farm, /class="auto-restart-hint">ถ้าบอทหยุดเอง ระบบจะเริ่มฟาร์มใหม่ให้ใน 30 วินาที · กด “ไม่ต้องเริ่มใหม่” เพื่อยกเลิก/);
  assert.match(farm, /scheduleFarmRestart\(\{[\s\S]{0,300}?reason:/);
  const stopAt = farm.indexOf("restartStopButton?.addEventListener('click'");
  assert.ok(stopAt >= 0, 'expected restart stop button handler');
  const stopBody = farm.slice(stopAt, stopAt + 600);
  assert.match(stopBody, /clearTimeout\(restartTimer\)/);
  assert.match(stopBody, /run\.userStop = true/);
  assert.match(stopBody, /resetRestartStreak\(\)/);
});

test('restart countdown shows remaining seconds and stops cleanly', () => {
  assert.match(farm, /function showRestartCountdown\(seconds\)/);
  assert.match(farm, /function stopRestartCountdown\(\)/);
  assert.match(farm, /clearInterval\(restartCountdown\)/);
  assert.match(farm, /restartAt = Date\.now\(\) \+ farmRestartDelayMs;/);
  assert.match(farm, /restartCountdown = setInterval\(\(\) => \{/);
  assert.match(farm, /showRestartCountdown\(left\)/);
  assert.match(farm, /'จะเริ่มฟาร์มใหม่เองใน ' \+ seconds \+ ' วิ · ไม่ต้องกดอะไร'/);
  // ระหว่างรอ ปุ่มหลักบอกว่ารอเริ่มใหม่และกดไม่ได้ (ไม่ชวนให้เข้าใจว่าหยุดถาวร)
  assert.match(farm, /startButton\.textContent = 'รอเริ่มใหม่… ' \+ seconds \+ ' วิ'/);
  assert.match(farm, /startButton\.classList\.add\('is-waiting'\)/);
  // startHelper, ปุ่มหยุดเริ่มใหม่ และเวลาที่ครบกำหนด ต้องล้าง interval
  assert.match(farm, /function startHelper\(action, farmDestination\) \{\s*stopRestartCountdown\(\);/);
  assert.match(farm, /function resetRestartStreak\(\) \{\s*stopRestartCountdown\(\);/);
  const stopAt = farm.indexOf("restartStopButton?.addEventListener('click'");
  const stopBody = farm.slice(stopAt, stopAt + 400);
  assert.match(stopBody, /stopRestartCountdown\(\)/);
  const timerAt = farm.indexOf('restartTimer = setTimeout(() => {');
  const timerBody = farm.slice(timerAt, timerAt + 600);
  assert.match(timerBody, /stopRestartCountdown\(\)/);
  // สลับโหมด/ไลเซนส์หลุดระหว่างรอ: ต้องคืนปุ่มและแถบเตือน ไม่ให้ค้างสถานะ 'รอเริ่มใหม่'
  assert.match(timerBody, /if \(run\) return;/);
  assert.match(timerBody, /if \(modeSelect\.value !== 'farm' \|\| !nightCampLicense\.allowed\(\)\) \{ resetRestartStreak\(\); return; \}/);
  // แถบเตือนครั้งแรกบอกเวลาเริ่มใหม่จากค่าหน่วงเดียวกับระบบ (ไม่ hardcode 30)
  assert.match(farm, /restartAlertReason\.textContent = 'จะเริ่มใน ' \+ \(farmRestartDelayMs \/ 1000\) \+ ' วินาที · ไม่ต้องกดอะไร'/);
  assert.match(farm, /restartAlertReason\.textContent = 'เริ่มฟาร์มใหม่แล้ว · ไม่ต้องกดอะไร'/);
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
