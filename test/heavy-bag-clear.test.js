'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '..', 'helper', 'farm.js'), 'utf8');

test('sell before buying still clears equipment when material sale is zero', () => {
  // log 17:20: bag heavy with equipment only, material sale was 0 -> old code
  // returned before sell/deposit equipment, then bought potions and stopped full
  // every camp trip: clear pass runs on toggle only, no weight gate on equipment
  assert.match(source, /if \(amount === 0\) \{\s*say\('ไม่มีวัสดุขาย · ข้ามไปขั้นต่อไป'\);\s*await clearHeavyBag\(\);\s*return clearHeavyBag;/);
  assert.match(source, /กระเป๋าอาจหนักด้วยอุปกรณ์ล้วน/);
  assert.match(source, /ทุกครั้งที่กลับค่าย \(ซื้อยา\/ขายของ\): ฝากวัสดุถ้าน้ำหนักถึงเกณฑ์/);
  assert.match(source, /const shopTrip = sellToggle.checked \|\| sellEquipToggle\.checked \|\| depositEquipToggle\.checked;/);
});

test('sell materials exposes a shared clear pass and tolerates optional step failures for purchase', () => {
  const clearAt = source.indexOf('const clearHeavyBag = async () =>');
  assert.ok(clearAt >= 0, 'expected shared clearHeavyBag');
  const clearSrc = source.slice(clearAt, clearAt + 1800);
  assert.match(clearSrc, /ฝากวัสดุไม่สำเร็จ · ข้ามไปขั้นต่อไป/);
  assert.match(clearSrc, /ขายอุปกรณ์ไม่สำเร็จ · ข้ามไปขั้นต่อไป/);
  assert.match(clearSrc, /ฝากอุปกรณ์ไม่สำเร็จ · ข้ามไปขั้นต่อไป/);
  assert.match(source, /return clearHeavyBag;/);
  // deposit materials stays gated by weight AND the sell-materials toggle;
  // equipment steps run on their own toggles every trip
  assert.match(clearSrc, /if \(sellMaterialsToo && \(weight\(\) \?\? 0\) >= activeSellAt\(\)\) \{[\s\S]{0,120}depositMaterials\(signal, runStep, onTravelPoll\)/);
  assert.match(clearSrc, /if \(sellEquipToggle\.checked\) \{[\s\S]{0,160}sellEquipment\(signal, runStep, onTravelPoll\)/);
  assert.match(clearSrc, /if \(depositEquipToggle\.checked\) \{[\s\S]{0,160}depositEquipment\(signal, runStep, onTravelPoll\)/);
  assert.doesNotMatch(clearSrc, /sellEquipToggle\.checked && \(weight/);
  assert.doesNotMatch(clearSrc, /depositEquipToggle\.checked && \(weight/);
  // the plain (non-purchase) sale path must still fail loudly when still heavy
  assert.match(source, /if \(!forPurchase && \(weight\(\) \?\? 0\) >= activeSellAt\(\)\)/);
});

test('equipment-only buy trip never sells or deposits materials', () => {
  assert.match(source, /async function sellMaterials\(signal, runStep = runOnce, \{ forPurchase = false, warpBeforeSale = false, onTravelPoll, sellMaterialsToo = true \} = \{\}\)/);
  assert.match(source, /if \(!sellMaterialsToo\) \{[\s\S]{0,120}await clearHeavyBag\(\);/);
  // ไม่ติ๊กขายวัสดุ: ไม่รอและไม่กดปุ่มขายวัสดุเลย
  assert.match(source, /const sale = sellMaterialsToo[\s\S]{0,340}const amount = sale \? saleAmount\(sale\) : 0;/);
  assert.match(source, /sellMaterials\(signal, runStep, \{ forPurchase: true, sellMaterialsToo: sellToggle.checked \}\)/);
  // both buy paths pass the materials toggle, never a bare forPurchase call
  const bare = source.match(/sellMaterials\(signal, runStep, \{ forPurchase: true \}\)/g) || [];
  assert.equal(bare.length, 0);
});

test('one test button runs the whole shop trip exactly as ticked', () => {
  assert.match(source, /data-test-sell title="ทดสอบทำตามที่ติ๊กไว้ที่ร้าน/);
  assert.match(source, /const sellMaterialsToo = sellToggle\.checked;/);
  assert.match(source, /const sellEquip = sellEquipToggle\.checked;/);
  assert.match(source, /const depositEquip = depositEquipToggle\.checked;/);
  assert.match(source, /ยังไม่ได้ติ๊กขายวัสดุ ขายอุปกรณ์ หรือฝากอุปกรณ์/);
  assert.match(source, /await sellMaterials\(signal, farmStepRunner\(signal\), \{ warpBeforeSale: true, sellMaterialsToo \}\);/);
  assert.match(source, /ทดสอบกลับร้านตามที่ติ๊กเสร็จ/);
});

test('empty deposit tab skips silently instead of stopping the run', () => {
  // no items to deposit on this tab: return 'empty' before the deposit say/press flow
  assert.match(source, /if \(storageEmptyOnTab\(\)\) return 'empty';/);
  assert.match(source, /const storageEmptyOnTab = \(\) => \{/);
  assert.match(source, /ไม่มีวัสดุ|ไม่มีอุปกรณ์/);
  assert.equal((source.match(/if \(storageEmptyOnTab\(\)\) return 'empty';/g) || []).length, 1);
  const depositAt = source.indexOf("if (storageEmptyOnTab()) return 'empty';");
  const sayDepositAt = source.indexOf("say('กำลังฝาก' + kind + 'ทั้งหมดเข้าคลัง')", depositAt);
  assert.ok(sayDepositAt > depositAt, 'empty check must run before the deposit say');
  // อ่านน้ำหนักก่อนเทียบหลังฝาก: ต้องเป็นค่าหลังสลับแท็บ ไม่ใช่ค่าก่อนสลับแท็บ
  const beforeAt = source.indexOf('const before = weight();', source.indexOf('async function depositOnTab'));
  assert.ok(beforeAt > 0 && beforeAt < depositAt, 'before weight must be read before the empty check');
  // เช็กแท็บว่างเฉพาะหน้าต่างคลัง/ร้าน ห้ามอ่านทั้ง #sq
  assert.match(source, /const root = visible\('#sq \[data-sq="store"\]'\) \|\| shopWindow\(\);/);
  assert.match(source, /if \(!root\) return false;/);
});

test('buying potions retries the clear pass when still heavy after purchase', () => {
  // both bridge and DOM buy paths: retry once when toggles on, then stop message
  const hits = source.match(/ซื้อยาแล้วยังหนักเกิน · กำลังลองล้างกระเป๋าอีกครั้ง/g) || [];
  assert.equal(hits.length, 2);
  assert.match(source, /clearHeavyBag = await sellMaterials\(signal, runStep, \{ forPurchase: true, sellMaterialsToo: sellToggle.checked \}\)/);
  // bridge path: buyPotionsViaCampBridge itself returns a stop string when heavy,
  // so the retry must accept that string as "heavy" — a falsy check would never fire
  assert.match(source, /const stoppedHeavy = typeof result === 'string' && \/กระเป๋าถึง\/\.test\(result\)/);
  assert.match(source, /\(stoppedHeavy \|\| !result\)/);
  assert.match(source, /if \(stoppedHeavy && \(weight\(\) \?\? 0\) < activeSellAt\(\)\) result = undefined/);
  assert.match(source, /if \(stoppedHeavy && \(weight\(\) \?\? 0\) >= activeSellAt\(\)\) return result/);
});

test('safe settings stay editable while running, dangerous ones stay locked', () => {
  const runAt = source.indexOf('async function runHelper(controller, action, farmDestination)');
  assert.ok(runAt > 0, 'expected runHelper');
  const runSrc = source.slice(runAt, runAt + 1800);
  // ปลดสด: ติ๊กขาย/ฝาก, % ทุกตัว, ยา, พัก, วาร์ปเลือดน้อย, ซ่อม, เติมเลือดเดินทาง, วาร์ปหลังตาย, เริ่มใหม่, เติมยา
  for (const name of ['farmWarpToggle','sellToggle','depositEquipToggle','sellEquipToggle','autoRepairToggle','travelHealToggle','sellAtSelect','repairAtSelect','travelHealAtSelect','hpPotionSelect','spPotionSelect','autoRestToggle','lowWarpToggle','restockToggle','restockEdit','autoRestartToggle']) {
    assert.doesNotMatch(runSrc, new RegExp(name + '\.disabled = true'), name + ' must not be locked while running');
  }
  // ล็อกต่อ: แมพ โหมด จุดปักหมุด สายแร่
  assert.match(runSrc, /modeSelect\.disabled = miningMaterials\.disabled = oreSelect\.disabled = mineMapSelect\.disabled =/);
  assert.match(runSrc, /mapPicker\.disabled = mapSelect\.disabled = mapSearch\.disabled = mapSort\.disabled = true;/);
  assert.match(runSrc, /toggleFarmSpotButton\.disabled = true/);
  assert.match(runSrc, /warpToggle\.disabled = hopToggle\.disabled = recordButton\.disabled = true;/);
  // เกรดขายอุปกรณ์: ไม่เคยถูกปิดใน runHelper เลย (เปลี่ยนสดอยู่แล้ว)
  assert.doesNotMatch(runSrc, /sellEquipGradeInputs/);
  // ติ๊กขายวัสดุต้องอ่านสด ไม่ใช่ค่าจับไว้ตอนเริ่มรอบ
  assert.doesNotMatch(source, /salePending \|\|= shouldSell/);
  assert.match(source, /salePending \|\|= sellToggle\.checked/);
  assert.match(source, /if \(sellToggle\.checked && \(salePending/);
  // ขุดแร่: เลิกตรึง 70% ใช้ค่า % ที่ตั้งไว้
  assert.match(source, /if \(initialWeight >= activeSellAt\(\) \|\| weightPrompt\(\)\)/);
});

test('live percent handlers update the variable the loop reads', () => {
  assert.match(source, /sellAtSelect\.addEventListener\('change', \(\) => \{\s*sellAt = ratioPref\(sellAtSelect\.value/);
  assert.match(source, /repairAtSelect\.addEventListener\('change', \(\) => \{\s*repairAt = Number\(repairAtSelect\.value\)/);
  assert.match(source, /travelHealAtSelect\.addEventListener\('change', \(\) => \{\s*travelHealAt = ratioPref\(travelHealAtSelect\.value/);
  assert.match(source, /lowWarpAtSelect\.addEventListener\('change', \(\) => \{\s*lowWarpAt = ratioPref\(lowWarpAtSelect\.value/);
  assert.match(source, /hpPotionSelect\.addEventListener\('change', \(\) => \{\s*hpPotion = ratioPref\(hpPotionSelect\.value/);
  assert.match(source, /lowWarpToggle\.addEventListener\('change', \(\) => \{\s*lowWarpEnabled = lowWarpToggle\.checked;/);
});
