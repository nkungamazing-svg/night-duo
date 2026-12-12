'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { readFarmSource } = require('./farm-source.js');

const source = readFarmSource();

// กฎเดียวกันกับเคสจริง 12/12/2569: ซ่อมผ่านคำสั่งตรงยืนยันผลไม่ได้แล้วหมดเวลา
// ลำดับเหตุ: verifyGameAction ใช้ confirmationOnly
// -> farmStepRunner แปลงหมดเวลาเป็น Error ธรรมดา ('ลองใหม่ครบ 3 ครั้งแล้ว')
// -> catch ใน repairAtCamp / repairAtCampFromShop เดิมเช็ก instanceof GameWaitTimeout
//    จึง throw ต่อ ไม่ตกไปหน้า Repair เลย ปุ่มซ่อมไม่ถูกกด และบอทเริ่มใหม่แล้ววาร์ปไปฟาร์ม
// การแก้: ใน catch ทั้งสองจุด รับทุก Error ที่ไม่ถูกหยุด (เช็กแค่ signal.aborted)
test('repair fallback: bridge timeout falls through to the Repair page and presses repair-all', () => {
  // ตรวจเฉพาะในสองฟังก์ชันซ่อม (จุดอื่นใช้รูปแบบเดียวกันอยู่แล้ว เช่น farm-loop)
  const fromShopAt = source.indexOf('async function repairAtCampFromShop');
  const atCampAt = source.indexOf('async function repairAtCamp(signal, runStep)');
  assert.ok(fromShopAt >= 0 && atCampAt > fromShopAt, 'both repair functions must exist in order');
  const repairRegion = source.slice(fromShopAt, atCampAt + 4000);
  const guards = repairRegion.match(/if \(signal\.aborted\) throw error;/g) || [];
  assert.equal(guards.length, 2, 'both repair catches must accept the converted plain Error');

  // กฎเดิมที่ทำให้ตกหล่นต้องไม่กลับมาในสองจุดนี้
  // เฉพาะ catch รอบ repairViaCampBridge เท่านั้น: จุดรอเดินในหน้า Repair
  // ใช้ guard เดียวกันเพื่อดัก GameWaitTimeout แล้วกดปุ่มพาเดินซ้ำได้
  const bridgeCatch = /bridgeRepaired = await repairViaCampBridge\(signal, runStep\);\s*\} catch \(error\) \{\s*if \(signal\.aborted \|\| !\(error instanceof GameWaitTimeout\)\) throw error;/;
  assert.doesNotMatch(repairRegion, bridgeCatch);
  assert.match(source, /ลองซ่อมผ่านหน้า Repair/);

  // ตกไปหน้า Repair แล้วต้องไปถึงการกดปุ่มซ่อมจริงในทั้งสองฟังก์ชัน
  const shopBody = source.slice(fromShopAt, atCampAt);
  const campBody = source.slice(atCampAt, atCampAt + 4000);
  for (const [name, body] of [['repairAtCampFromShop', shopBody], ['repairAtCamp', campBody]]) {
    assert.match(body, /repairViaCampBridge\(signal, runStep\)/, name + ' tries the bridge first');
    assert.match(body, /if \(signal\.aborted\) throw error;/, name + ' must not rethrow the converted timeout');
    assert.match(body, /ลองซ่อมผ่านหน้า Repair/, name + ' must fall through to the Repair page');
    // ปุ่มซ่อมในหน้า Repair ถูกกดหลังข้อความตกทาง
    const sayAt = body.indexOf('ลองซ่อมผ่านหน้า Repair');
    const pressAt = body.indexOf("press(signal, button, 'กด Repair all ไม่ได้')");
    assert.ok(pressAt > sayAt, name + ' must press Repair all after falling through');
  }

  // ต้นเหตุฝั่งตัวรัน: confirmationOnly แปลงเป็น Error ธรรมดา ไม่ใช่ GameWaitTimeout
  assert.match(source, /if \(recovering && confirmationOnly\) \{\s*throw new Error\(error\.message/);
});

test('repair confirm: button state wins and durability reads only the open craft panel', () => {
  // จาก HTML จริง 12/12/2569: ก่อนซ่อมปุ่มคือ "ซ่อมทั้งหมด · 1 ชิ้น · 618 เหรียญ" ไม่ disabled
  // หลังซ่อมสำเร็จปุ่มเป็น "ไม่มีของที่ต้องซ่อม" และ disabled, ความทนอาวุธ 87% -> 100%
  // เดิม repaired() เช็กยอดค้างและความทนก่อนปุ่ม และ domDurabilityPercent() สแกนทั้งเอกสาร
  // ทำให้ปุ่มเก่า 87% ค้างอยู่ชนะ และยืนยันว่าซ่อมครบไม่ได้ทั้งที่ซ่อมแล้ว
  const bridgeAt = source.indexOf('async function repairViaCampBridge');
  assert.ok(bridgeAt >= 0, 'repairViaCampBridge must exist');
  const bridgeBody = source.slice(bridgeAt, bridgeAt + 3000);
  const buttonAt = bridgeBody.indexOf('nothingToRepair(repairAll())');
  const quoteAt = bridgeBody.indexOf('state.repair.quote');
  // beforeDur อ่านก่อนปุ่มเพื่อเทียบ "เพิ่มขึ้น" จึงหาเฉพาะจุดเทียบหลังยอดค้าง
  const durCmpAt = bridgeBody.indexOf('if (beforeDur !== null && after !== null && after > beforeDur) return true;');
  // ปุ่มหน้าซ่อมต้องถูกเช็กก่อนยอดค้างจาก bridge และก่อนค่าความทน
  assert.ok(buttonAt >= 0 && quoteAt > buttonAt, 'repair button state must be checked before the bridge quote');
  assert.ok(durCmpAt > quoteAt, 'durability-rise check must come after the quote check');
  // nothingToRepair ต้องเห็นสองสถานะจาก HTML จริง
  assert.match(source, /ไม่มีของที่ต้องซ่อม\|nothing to repair/);
  assert.match(source, /button\.disabled \|\| button\.getAttribute\('aria-disabled'\) === 'true'/);
  // อ่านความทนเฉพาะปุ่มในหน้าต่าง craft ที่เปิดอยู่ ห้ามสแกนทั้งเอกสารตรง ๆ
  assert.match(source, /const panel = craftWindow\(\);[\s\S]{0,200}?panel\.querySelectorAll\('\[data-durone\]'\)/);
  assert.doesNotMatch(source, /const percents = \[\.\.\.document\.querySelectorAll\('\[data-durone\]'\s*\]\s*\.map/);
  // เคส document fallback ที่เหลืออยู่จริง: ปุ่มนอกหน้าต่าง craft กรอง visible ทิ้งอยู่แล้ว ไม่มีค่าจริงหลุด
  assert.doesNotMatch(source, /document\.querySelectorAll\('\[data-durone\]'\)/);
  assert.doesNotMatch(source, /document\.querySelectorAll\('button'\)/);
});
