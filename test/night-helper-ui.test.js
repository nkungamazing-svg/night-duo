'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { readFarmSource } = require('./farm-source.js');

const farm = readFarmSource();
const main = fs.readFileSync(path.join(__dirname, '..', 'main.js'), 'utf8');
const bridge = fs.readFileSync(path.join(__dirname, '..', 'helper-bridge.js'), 'utf8');

test('night mode stops only the two MR.Camp window refresh timers', () => {
  assert.match(farm, /setInterval\(\(\) => \{ if \(!globalThis\.__NIGHTCAMP_HELPER_NIGHT_MODE__\) refreshCampLine\(\); \}, 400\);/);
  assert.match(farm, /setInterval\(\(\) => \{ if \(!globalThis\.__NIGHTCAMP_HELPER_NIGHT_MODE__\) refreshSkillRows\(\); \}, 500\);/);
  assert.doesNotMatch(farm, /setInterval\(refreshCampLine, 400\);/);
  assert.doesNotMatch(farm, /setInterval\(refreshSkillRows, 500\);/);
});

test('night throttle opens only inside the game AUTO farm loop and closes on every exit', () => {
  // ตัวช่วยส่งธง AUTO แบบเปลี่ยนค่าเท่านั้น และต้องไม่ส่งซ้ำทุก 200 มิลลิวินาที
  assert.match(farm, /let helperGameAutoReported = false;/);
  assert.match(farm, /function reportGameAuto\(active, force = false\)/);
  assert.match(farm, /if \(next === helperGameAutoReported && !force\) return;/);
  assert.match(farm, /__NIGHTCAMP_HELPER_GAME_AUTO__/);
  assert.match(farm, /console\.log\('__NIGHTCAMP_HELPER_GAME_AUTO__' \+ JSON\.stringify\(\{ gameAuto: next \}\)\)/);
  assert.doesNotMatch(farm, /gameAuto: helperGameAutoReported/);
  // เปิดธงเฉพาะจุดที่ AUTO เปิดจริงในวงฟาร์ม และปิดทันทีเมื่อ AUTO ดับ
  assert.match(farm, /if \(autoOn\(\)\) \{[\s\S]{0,160}reportGameAuto\(true\);/);
  assert.match(farm, /reportGameAuto\(false\);\s*\n\s*const now = performance\.now\(\);/);
  // ออกจากวงฟาร์มทุกทาง (เลือดต่ำ ยาหมด ยาถึงเกณฑ์ ซ่อม กระเป๋าหนัก หยุด) ต้องปิดธงใน finally
  const loopStart = farm.indexOf('async function farmUntilHeavy');
  const finallyAt = farm.indexOf('} finally {\n    reportGameAuto(false);', loopStart);
  assert.ok(finallyAt > 0, 'farmUntilHeavy finally block missing');
  assert.match(farm.slice(finallyAt, finallyAt + 120), /reportGameAuto\(false\);/);
  // เลือดต่ำ/ยาหมด/เกณฑ์เติมยา/ซ่อมยังโยนออกจาก checkFarmNeeds ภายในวงเดิม ไม่ถูกกลืน
  assert.match(farm, /throw new LowHpWarp\(\);/);
  assert.match(farm, /throw new PotionsEmpty\(shortage\);/);
  assert.match(farm, /throw new RestockRequested\(potions, shortage\);/);
  assert.match(farm, /throw new RepairRequested\(\);/);
  assert.match(farm, /if \(\(weight\(\) \?\? 0\) >= activeSellAt\(\) \|\| weightPrompt\(\)\)/);
  // งานกลับค่าย: ปิด throttle ซ้ำก่อนขาย/ฝากทุกทาง กันธง main ค้างจากข้อความปิดที่หาย
  assert.match(farm, /reportGameAuto\(false, true\);/);
  // ตอนจบรอบจริง ต้องปิดธง AUTO ก่อนส่ง stopped ให้ main
  assert.match(farm, /reportGameAuto\(false\);[\s\S]{0,300}reportHelperState\('stopped', outcome/);
  assert.match(farm, /reportHelperState\('stopped', outcome \|\| 'จบงาน'/);
  // ตอน Night Mode เปิดอยู่ จอถูกซ่อน: ข้อความ MR.Camp ต้องลงไฟล์ slots.log ไว้ดูอาการ
  assert.match(main, /nightLogBatch\.log\('slots\.log', `slot\$\{slot\.index \+ 1\} MR\.Camp: \$\{text\}`\)/);
  // รายละเอียดทุกขั้นต้องลงไฟล์: เริ่มงานค่าย หยุด AUTO วาร์ป เปิดร้าน ขายวัสดุ ขั้นเสริม ฝาก สลับแท็บ ซ่อม
  assert.match(farm, /stage: 'camp-start'/);
  assert.match(farm, /stage: 'camp-step'/);
  assert.match(farm, /stage: 'stop-auto'/);
  assert.match(farm, /'farm-low-hp-warp'/);
  assert.match(farm, /'open-shop'/);
  assert.match(farm, /stage: 'sell-materials-confirm'/);
  assert.match(farm, /stage: 'sell-materials'/);
  assert.match(farm, /'sell-equipment'/);
  assert.match(farm, /'open-storage'/);
  assert.match(farm, /stage: 'deposit-tab'/);
  assert.match(farm, /stage: 'deposit-primary'/);
  assert.match(farm, /stage: 'deposit-confirm-timeout'/);
  assert.match(farm, /stage: 'deposit-confirmed'/);
  assert.match(farm, /stage: 'deposit-weight-not-drop'/);
  assert.match(farm, /debugStep\('deposit-'/);
  assert.match(farm, /'repair-shop'/);
  assert.match(farm, /function debugLog/);
  assert.match(farm, /function debugStep/);
  assert.match(farm, /stage: 'farm-start'/);
  assert.match(farm, /stage: next \? 'farm-auto-start' : 'farm-auto-stop'/);
  assert.match(farm, /stage: next \? 'farm-auto-start' : 'farm-auto-stop'/);
  assert.match(farm, /stage: 'farm-auto-recover'/);
  assert.match(farm, /stage: 'farm-heavy'/);
  assert.match(farm, /stage: 'farm-low-hp-warp'/);
  assert.match(farm, /stage: 'farm-boss-spare'/);
  assert.match(main, /slot\$\{slot\.index \+ 1\} MR\.Camp debug/);
  assert.match(main, /slot\$\{slot\.index \+ 1\} throttle \$\{value \? 'on' : 'off'\}/);
  // โปรแกรมหลัก:
  // หน้า Night Mode: CPU/RAM ต่อจอแสดงบนป้ายจอด้านบนเท่านั้น ไม่ซ้ำในการ์ด MR.Camp
  assert.match(main, /cpu: slot\.cpu \|\| 0/);
  assert.match(main, /cpu \+= \(entry && entry\.cpu && Number\(entry\.cpu\.percentCPUUsage\)\) \|\| 0;/);
  assert.match(main, /slot\.cpu = Math\.round\(cpu \* 10\) \/ 10;/);
  assert.match(main, /cpu: slots\.map/);
  assert.doesNotMatch(fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8'), /data-night-cpu/);
  assert.doesNotMatch(fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8'), /data-night-helper-ram/);
  assert.doesNotMatch(fs.readFileSync(path.join(__dirname, '..', 'renderer.js'), 'utf8'), /data-night-helper-ram/);
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'renderer.js'), 'utf8'), /slot\.cpu = Array\.isArray\(metrics\.cpu\)/);
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'renderer.js'), 'utf8'), /CPU \$\{slot\.cpu \? formatCpu\(slot\.cpu\)/);
  assert.match(main, /slot\.helperDebug = logLine\.slice\(0, 500\);/);
  assert.match(main, /helperDebug: slot\.helperDebug \|\| ''/);
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8'), /data-night-helper-debug/);
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'renderer.js'), 'utf8'), /debugText\.textContent = shortHelperDebug\(debugLine\)/);
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'renderer.js'), 'utf8'), /function shortHelperDebug/);
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'renderer.js'), 'utf8'), /throttleNow/);
  // ป้าย throttle ต่อจอและป้ายรวมด้านบน: ต้องอ่านสถานะจริงจาก slotSnapshot ไม่ใช่แค่ค่าตั้งค่า
  assert.match(main, /throttled: Boolean\(slot && slot\.throttled\)/);
  assert.match(main, /if \(changed && nightState\.active\) \{[\s\S]{0,420}broadcastSlots\(\);/);
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8'), /data-night-throttle-global/);
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8'), /data-night-throttle/);
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'renderer.js'), 'utf8'), /slot\.throttled \? 'throttle เปิด' : 'throttle ปิด'/);
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'renderer.js'), 'utf8'), /throttle รอเปิดตอน AUTO ฟาร์ม/);
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'renderer.js'), 'utf8'), /throttle เปิดอยู่ตอนนี้ \(AUTO ฟาร์ม\)/);
  assert.match(main, /const nightAutoThrottle = Boolean\(slot\.helperEnabled && slot\.helperGameAuto &&/);
  assert.match(main, /nightState\.active && nightState\.throttle\);/);
  assert.match(main, /startsWith\('__NIGHTCAMP_HELPER_GAME_AUTO__'\)/);
  assert.match(main, /if \(!slot\.helperRunning\) slot\.helperGameAuto = false;/);
  assert.match(main, /wc\.on\('did-start-loading'/);
  assert.doesNotMatch(main, /throttleOnly/);
  assert.doesNotMatch(main, /nightAutoThrottle = Boolean\(slot\.helperRunning/);
});

test('night mode flag is set with the isolated helper script and updated on toggle', () => {
  assert.match(bridge, /nightMode = \(\) => false/);
  assert.match(bridge, /function nightModeFlag\(active\) \{/);
  assert.match(bridge, /globalThis\.__NIGHTCAMP_HELPER_NIGHT_MODE__ = \$\{active \? 'true' : 'false'\};/);
  assert.match(bridge, /code: snapshotFlag \+ nightModeFlag\(nightMode\(\)\) \+ isolatedScript/);
  assert.match(bridge, /setNightMode: \(active\) => \{/);
  assert.match(bridge, /code: nightModeFlag\(active\)/);
  assert.match(main, /nightMode: \(\) => Boolean\(nightState\.active\)/);
  assert.match(main, /slot\.helperInject\?\.setNightMode\?\.\(next\)/);
});
