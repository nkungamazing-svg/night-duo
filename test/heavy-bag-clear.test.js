'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { readFarmSource } = require('./farm-source.js');

const source = readFarmSource();

test('sell before buying still clears equipment when material sale is zero', () => {
  // log 17:20: bag heavy with equipment only, material sale was 0 -> old code
  // returned before sell/deposit equipment, then bought potions and stopped full
  // every camp trip: clear pass runs on toggle only, no weight gate on equipment
  assert.match(source, /if \(amount === 0\) \{[\s\S]{0,200}?await clearHeavyBag\(\);[\s\S]{0,120}?return clearHeavyBag;/);
  assert.match(source, /กระเป๋าอาจหนักด้วยอุปกรณ์ล้วน/);
  assert.match(source, /ขั้นที่เหลือเดินตามลำดับจิ๊กซอ/);
  assert.match(source, /const shopTrip = sellToggle.checked \|\| sellEquipToggle\.checked \|\| depositEquipToggle\.checked \|\| depositMaterialsToggle\.checked;/);
});

test('sell materials exposes a shared clear pass and tolerates optional step failures for purchase', () => {
  const clearAt = source.indexOf('const clearHeavyBag = async ({ forceDepositMaterials = false } = {}) =>');
  assert.ok(clearAt >= 0, 'expected shared clearHeavyBag');
  const clearSrc = source.slice(clearAt, clearAt + 1800);
  assert.match(clearSrc, /await clearStep\('ฝากวัสดุ'/);
  assert.match(clearSrc, /await clearStep\('ขายอุปกรณ์'/);
  assert.match(clearSrc, /await clearStep\('ฝากอุปกรณ์'/);
  assert.match(source, /return clearHeavyBag;/);
  // ฝากวัสดุผูกกับติ๊กฝากวัสดุตัวเอง (ไม่ใช่ติ๊กขายวัสดุ) + ยังหนักถึงเกณฑ์หรือบังคับตอนเงินสดถึงเกณฑ์
  assert.match(clearSrc, /id === 'depositMaterials' && depositMaterialsToggle\.checked &&\s*\(forceDepositMaterials \|\| \(weight\(\) \?\? 0\) >= activeSellAt\(\)\)/);
  assert.match(clearSrc, /id === 'sellEquip' && sellEquipToggle\.checked/);
  assert.match(clearSrc, /sellEquipment\(signal, runStep, onTravelPoll\)/);
  assert.match(clearSrc, /id === 'depositEquip' && depositEquipToggle\.checked/);
  assert.match(clearSrc, /depositEquipment\(signal, runStep, onTravelPoll\)/);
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
  // เช็กเฉพาะชนิดที่ฝากตอนนั้น: ข้อความว่างของอีกแท็บหรือปุ่มของอีกแท็บห้ามตัดสินว่าแท็บนี้ว่าง
  assert.match(source, /if \(storageEmptyOnTab\(kind\) \|\| depositEmptyOnTab\(kind\)\) return 'empty';/);
  assert.match(source, /const storageEmptyOnTab = kind => \{/);
  assert.match(source, /ไม่มีวัสดุ|ไม่มีอุปกรณ์/);
  assert.match(source, /kind === 'อุปกรณ์' && \/ไม่มีอุปกรณ์/);
  assert.doesNotMatch(source, /return !primary;\s*\};\s*async function openStorageWindow/);
  assert.equal((source.match(/if \(storageEmptyOnTab\(kind\) \|\| depositEmptyOnTab\(kind\)\) return 'empty';/g) || []).length, 1);
  const depositAt = source.indexOf("if (storageEmptyOnTab(kind) || depositEmptyOnTab(kind)) return 'empty';");
  const sayDepositAt = source.indexOf("say('กำลังฝาก' + kind + 'ทั้งหมดเข้าคลัง')", depositAt);
  assert.ok(sayDepositAt > depositAt, 'empty check must run before the deposit say');
  // อ่านน้ำหนักก่อนเทียบหลังฝาก: ต้องเป็นค่าหลังสลับแท็บ ไม่ใช่ค่าก่อนสลับแท็บ
  const beforeAt = source.indexOf('const before = weight();', source.indexOf('async function depositOnTab'));
  assert.ok(beforeAt > 0 && beforeAt < depositAt, 'before weight must be read before the empty check');
  // เช็กแท็บว่างเฉพาะหน้าต่างคลัง/ร้าน ห้ามอ่านทั้ง #sq
  assert.match(source, /const root = visible\('#sq \[data-sq="store"\]'\) \|\| shopWindow\(\);/);
  assert.match(source, /if \(!root\) return false;/);
});

test('disabled deposit button means the tab is empty and skips silently', () => {
  // log 12:48: ปุ่มฝากทั้งหมด disabled เพราะไม่มีอะไรให้ฝาก แต่โค้ดรอปุ่มที่กดได้
  // จนหมดเวลาแล้วหยุดรอบ "ไม่พบปุ่มฝากทั้งหมดในคลัง" ทั้งที่ไม่มีอะไรต้องฝาก
  assert.match(source, /const depositEmptyOnTab = kind => \{/);
  assert.match(source, /button\.disabled && button\.getAttribute\('aria-disabled'\) !== 'true'/);
  assert.match(source, /depositLabel\.test\(button\.innerText\.trim\(\)\)/);
  // เปิดคลังสำเร็จแม้ไม่มีอะไรให้ฝาก และข้ามเงียบทั้งก่อนลูปและในลูปฝาก
  assert.match(source, /if \(depositEmptyOnTab\(kind\)\) return true;/);
  assert.match(source, /if \(storageEmptyOnTab\(kind\) \|\| depositEmptyOnTab\(kind\)\) return 'empty';/);
  assert.match(source, /for \(let attempt = 0; attempt < 3; attempt\+\+\) \{\s*if \(depositEmptyOnTab\(kind\)\) return 'empty';/);
  // เช็กเฉพาะแท็บที่กำลังฝาก: จำกัดในหน้าต่างคลังและต้องเห็นแท็บเป้าหมายขึ้น on จริงก่อน
  // ห้ามใช้ storageButtons()/ปุ่มร้านตัดสิน ไม่งั้นตีผิดว่าว่างแล้วข้ามการฝากจริงเงียบ ๆ
  // รีวิวรอบนี้: ใช้ activeStoreTab ตัวเดียวกับ openStorageWindow ไม่สแกนแท็บซ้ำใน depositEmptyOnTab
  assert.match(source, /const storeTabForStorage = kind => \{/);
  assert.match(source, /const activeStoreTab = kind => \{/);
  assert.match(source, /if \(!activeStoreTab\(kind\)\) return null;/);
  assert.match(source, /return \[\.\.\.store\.querySelectorAll\('button'\)\]\.find\(button =>/);
  assert.doesNotMatch(source, /const depositEmptyOnTab = kind => storageButtons\(\)\.find/);
});
test('open storage reopens the shop and waits for the target tab after equip sale closed it', () => {
  // log 12:32: store เปิดอยู่ตอนขายอุปกรณ์ (แท็บอุปกรณ์ on, ปุ่มฝากทั้งหมด disabled)
  // ขั้นฝากวัสดุต่อมาหาปุ่มฝากไม่เจอแล้วหยุด เพราะ openStorageWindow คืน true จากปุ่มฝากใด ๆ
  // หรือคืน false ทันทีที่รอปุ่มไม่เจอ โดยไม่เปิดร้าน/คลังใหม่และไม่รอแท็บวัสดุ
  assert.match(source, /async function openStorageWindow\(signal, onPoll, kind = 'วัสดุ'\) \{/);
  assert.match(source, /const activeStoreTab = kind => \{/);
  assert.match(source, /if \(activeStoreTab\(kind\)\) return true;/);
  assert.match(source, /if \(shop && !store\) \{\s*await openUncleCocoShop\(signal, true, onPoll\);/);
  assert.match(source, /press\(signal, targetTab, 'เปิดแท็บ' \+ kind \+ 'ในคลังไม่ได้'\);/);
  assert.match(source, /await waitFor\(signal, \(\) => activeStoreTab\(kind\), 4000,/);
  // depositOnTab ส่ง kind ไปเปิดคลังให้ตรงแท็บที่จะฝาก
  assert.match(source, /openStorageWindow\(signal, onPoll, kind\)/);
  assert.equal((source.match(/if \(depositPrimary\(\) && activeStoreTab\(kind\)\) return true;/g) || []).length, 2);
  // ห้ามคืน true จากปุ่มฝากของอีกแท็บก่อนเช็กแท็บเป้าหมาย
  const openAt = source.indexOf('async function openStorageWindow');
  const activeAt = source.indexOf('if (activeStoreTab(kind)) return true;', openAt);
  const anyPrimaryAt = source.indexOf('if (depositPrimary() && activeStoreTab(kind)) return true;', openAt);
  assert.ok(activeAt > openAt && anyPrimaryAt > activeAt, 'target tab must be checked before any deposit button');
});

test('deposit waits until the target tab is active before depositing', () => {
  // ฝากได้ก็ต่อเมื่อแท็บเป้าหมายขึ้น on จริงเท่านั้น ห้ามฝากบนแท็บเดิมถ้าสลับแท็บไม่ทัน
  assert.match(source, /const targetTab = findTab\(\);/);
  assert.match(source, /if \(!targetTab\?\.classList\.contains\('on'\)\) \{[\s\S]{0,120}?press\(signal, targetTab, errorPrefix/);
  assert.match(source, /waitFor\(signal, \(\) => findTab\(\)\?\.classList\.contains\('on'\) && findTab\(\), 4000,/);
  // ห้ามกลืน timeout ของการรอแท็บแล้วฝากต่อบนแท็บเดิม: ต้องไม่มี catch กลืน GameWaitTimeout แบบเดิม
  assert.doesNotMatch(source, /แท็บคลังยังไม่เปลี่ยน/);
  // เช็กแท็บว่างและอ่านน้ำหนักต้องอยู่หลังรอแท็บ active
  const activeAt = source.indexOf('waitFor(signal, () => findTab()?.classList.contains(\'on\') && findTab(), 4000,');
  const emptyAt = source.indexOf("if (storageEmptyOnTab(kind) || depositEmptyOnTab(kind)) return 'empty';");
  const beforeAt = source.indexOf('const before = weight();', source.indexOf('async function depositOnTab'));
  assert.ok(activeAt > 0 && emptyAt > activeAt, 'empty check must run after the tab is active');
  assert.ok(beforeAt > activeAt, 'weight must be read after the tab is active');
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
  for (const name of ['farmWarpToggle','sellToggle','depositEquipToggle','depositMaterialsToggle','sellEquipToggle','autoRepairToggle','repairEveryToggle','travelHealToggle','sellAtSelect','repairAtSelect','travelHealAtSelect','hpPotionSelect','spPotionSelect','autoRestToggle','lowWarpToggle','restockToggle','restockEdit','autoRestartToggle']) {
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

test('cash at or over the limit deposits materials instead of selling (death costs 1% of cash)', () => {
  assert.match(source, /let sellCoinLimit = coinPref\(preferences\.sellCoinLimit\);/);
  assert.match(source, /data-sell-coin-limit/);
  assert.match(source, /sellCoinLimit,/);
  // ถึงเกณฑ์ -> ฝากแทนขาย ก่อนกดขายวัสดุ และบอกเหตุผล 1% ไว้ในข้อความ
  assert.match(source, /if \(sellCoinLimit > 0 && cashNow !== null && cashNow >= sellCoinLimit\)/);
  assert.match(source, /ฝากวัสดุแทนขาย กันตายเสีย 1%/);
  assert.match(source, /await clearHeavyBag\(\{ forceDepositMaterials: true \}\);/);
  const gateAt = source.indexOf('cashNow >= sellCoinLimit');
  const sellSayAt = source.indexOf("say('กำลังขายวัสดุทั้งหมด '");
  assert.ok(gateAt > 0 && gateAt < sellSayAt, 'cash gate must run before material sale');
  // เกณฑ์ปิด (0) หรืออ่านเงินไม่ได้ = ขายตามเดิม
  assert.match(source, /const cashNow = shopCoins\(\);/);
});

test('material sale confirm accepts both the new confirm window and the old repeat button', () => {
  // เกมเวอร์ชันใหม่: หน้าต่าง [data-sq="confirm"] หัวข้อ "ขายวัสดุทั้งหมด" ปุ่ม "ยืนยันขาย" (data-a="yes")
  assert.match(source, /const dialog = visible\('#sq \[data-sq="confirm"\]'\);/);
  assert.match(source, /const title = dialog\.querySelector\('\[data-f="title"\]'\)\?\.textContent \|\| '';/);
  assert.match(source, /\/ขายวัสดุทั้งหมด\|ยืนยันขาย\/\.test\(title\)/);
  assert.match(source, /const button = visible\('button\[data-a="yes"\]', dialog\);/);
  // แบบเดิมยังอยู่: ปุ่มขายเปลี่ยนข้อความเป็น "กดอีกครั้ง" พร้อมยอดเดิม
  assert.match(source, /\/Press again\|กดอีกครั้ง\|กดซ้ำ\|กดยืนยัน\|ยืนยันอีกครั้ง\/i\.test\(button\.innerText\)/);
  // หน้าต่างยืนยันไม่ใช่ข้อความหัวข้อ "ยืนยันการขาย" (ของจริงหัวข้อคือ "ขายวัสดุทั้งหมด")
  assert.doesNotMatch(source, /ยืนยันการขาย\/\.test\(box\.innerText/);
});
