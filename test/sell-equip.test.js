'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { readFarmSource } = require('./farm-source.js');

const source = readFarmSource();

test('sell equipment waits for the shop face, then clicks the bag button, then multi-select', () => {
  assert.match(source, /async function sellEquipment\(signal/);
  // bag is opened by clicking the real bag button [data-a="I"] from the dump,
  // not by pressing key I on the canvas
  assert.match(source, /const equipBagButton = \(\) => visible\('#sq \[data-a="I"\]'\)/);
  assert.doesNotMatch(source, /holdKeys\(canvas, \['i'\]/);
  assert.match(source, /เลือกหลายชิ้น/);
  // must arrive at Coco via the shared helper first (log 23:11 shop-not-open:
  // walk button still present, so waiting alone timed out every round).
  // openUncleCocoShop opens the shop if closed, walks if the button is shown,
  // and waits up to 150s until it disappears; no duplicated walk logic here.
  assert.match(source, /await openUncleCocoShop\(signal, true, onPoll\);/);
  assert.doesNotMatch(source, /equipShopReady/);
  assert.match(source, /หน้าต่างขายขึ้นแล้ว · กำลังกดปุ่มกระเป๋าเปิดกระเป๋า/);
  assert.match(source, /equipDebugDump\('shop-not-open'\)/);
  // walking flag must clear on every path out of openUncleCocoShop, not only on success
  const cocoSrc = source.slice(source.indexOf('async function openUncleCocoShop'),
    source.indexOf('async function returnToShop'));
  assert.match(cocoSrc, /finally \{\s*(?:\/\/[^\n]*\n\s*)*walkingToDestination = false;/);
  // step 2 must really see equip + bag/shopbag on screen before multi-select
  assert.match(source, /const equipWearVisibleOnScreen = \(\) => equipWindowVisibleOnScreen\('equip'\)/);
  assert.match(source, /const equipBagPairVisible = \(\) => equipBagVisibleOnScreen\(\) && equipWearVisibleOnScreen\(\)/);
  assert.match(source, /ไม่เห็นสวมใส่ equip คู่กระเป๋าบนจอ/);
  assert.match(source, /เห็นหน้าสวมใส่คู่กระเป๋าบนจอแล้ว · กำลังหาปุ่มเลือกหลายชิ้น/);
  assert.match(source, /equipDebugDump\('bag-pair-not-open'\)/);
  assert.doesNotMatch(source, /equipBagPairOpen|equipWearWindows/);
  const sellSrc = source.slice(source.indexOf('async function sellEquipment'));
  const stepAt = sellSrc.indexOf('await runStep(async () => {');
  const shopAt = sellSrc.indexOf('await openUncleCocoShop(signal, true, onPoll)');
  const bagAt = sellSrc.indexOf('press(signal, bagButton');
  assert.ok(stepAt >= 0 && shopAt > stepAt && bagAt > shopAt,
    'shop -> bag button -> multi-select must be inside one retryable runStep');
  assert.match(sellSrc, /ไม่พบปุ่มเลือกหลายชิ้นในกระเป๋า/);
  assert.match(sellSrc, /lastBagPressAt/);
});

test('per-slot test buttons dismiss stuck windows without shop or travel work', () => {
  assert.match(source, /data-test-close-news/);
  assert.match(source, /data-test-close-shop/);
  assert.match(source, /ปิดจอที่ค้าง/);
  assert.match(source, /ปิดร้านและคลัง/);
  assert.match(source, /const testCloseNewsButton = root\.querySelector\('\[data-test-close-news\]'\)/);
  assert.match(source, /const testCloseShopButton = root\.querySelector\('\[data-test-close-shop\]'\)/);
  assert.match(source, /async function dismissStuckWindowsForTest\(signal\)/);
  // ปิดข่าวสาร/ขายหลายชิ้น/สรุปฟาร์ม/แผนที่/Crafting/Life/AUTO ด้วยฟังก์ชันเดิม
  assert.match(source, /gameWindow\('skill'\) \? 'skill' : null/);
  assert.match(source, /\['chan', 'questdone', 'status', 'skill', 'journal'\]/);
  assert.match(source, /gameWindow\('journal'\) \? 'journal' : null/);
  for (const call of [
    'await dismissNewsWindow(signal)',
    'await dismissEquipSaleWindows(signal)',
    'dismissFarmReport(signal)',
    'await dismissFarmMap(signal)',
    'await dismissCraftingWindow({ signal })',
    'await dismissLifeSkill(signal)',
    "closeWindow(signal, 'auto')",
  ]) assert.ok(source.includes(call), call);
  // ไม่รวมหน้าร้าน/คลังในปุ่มปิดจอที่ค้าง (มีปุ่มแยก) และปุ่มต้องไม่วาร์ป/ขาย/ฝาก
  const helperAt = source.indexOf('async function dismissStuckWindowsForTest(signal)');
  const helper = source.slice(helperAt, source.indexOf('if (testCloseNewsButton) {', helperAt));
  assert.doesNotMatch(helper, /dismissSaleWindows|closeShopWindows|warpToForestCamp|sellEquipment|depositEquipment|sellMaterials/);
  assert.match(source, /action: 'closeWindows'/);
  assert.match(source, /ไม่มีจอที่ค้างในจอนี้/);
  // ปุ่มปิดร้านและคลังแยกต่างหาก ใช้ dismissSaleWindows เดิมเท่านั้น
  assert.match(source, /action: 'closeShop'/);
  assert.match(source, /await dismissSaleWindows\(signal\);/);
  assert.match(source, /ไม่มีหน้าร้าน\/คลังในจอนี้/);
});

test('news window is dismissed after camp warp and before Coco shop opens', () => {
  assert.match(source, /async function dismissNewsWindow\(signal\)/);
  assert.match(source, /const panel = gameWindow\('news'\);/);
  // ปุ่มปิดจริงที่ให้มา: aria-label="ปิด" ชุดเดียวกับหน้าขายหลายชิ้น
  assert.match(source, /visible\('button\[data-sqb="close"\]\[aria-label="ปิด"\]', panel\)/);
  assert.match(source, /requestSnapshot\('news-close-failed'\)/);
  // ทางวาร์ป 5 เส้นทางเมื่อถึงค่ายแล้วต้องปิดหน้าข่าวก่อนคืนสำเร็จ
  assert.match(source, /if \(gameWindow\('news'\)\) await dismissNewsWindow\(signal\);\s*return true;/);
  // จุดเปิดร้านลุงโกโก้ทุกเส้นทางก็ต้องกันหน้าข่าวค้างก่อนเปิดร้าน
  assert.match(source, /async function openUncleCocoShopInner\(signal, selectSell = false, onTravelPoll\) \{\s*if \(gameWindow\('news'\)\) await dismissNewsWindow\(signal\);\s*const shop =/);
});

test('sell equipment presses multi-select directly (grade buttons alone do not mean panel open)', () => {
  // regression: old wait returned true when any grade button existed, so it skipped
  // pressing เลือกหลายชิ้น and froze on the bag screen
  assert.match(source, /const panelOpen = \(\) => equipBestButton\(\) && \(equipSellButton\(\) \|\| equipNoMatchButton\(\)\)/);
  assert.match(source, /press\(signal, button, 'กดเลือกหลายชิ้นไม่ได้'\)/);
  assert.doesNotMatch(source, /equipGradeButton\(grades\[0\]\)\) return equipMultiSelectButton/);
  // bag window name may differ from shopbag: fall back to searching #sq
  assert.match(source, /visible\('#sq'\) \|\| document/);
});

test('sell equipment dumps visible DOM when multi-select is not found', () => {
  assert.match(source, /function equipDebugDump\(stage\)/);
  assert.match(source, /__NIGHTCAMP_EQUIP_DEBUG__/);
  assert.match(source, /DEBUG button /);
  // dump inside the retryable step (before runStep retries), not only after all retries:
  // user copies Debug Info mid-retry (log 12:58 showed dump still empty at retry 2/3)
  assert.match(source, /equipDebugDump\('multi-select-not-found'\)/);
  assert.match(source, /equipDebugDump\('shop-not-open'\)/);
  assert.doesNotMatch(source, /equipDebugDump\('sell-equip-failed'\)/);
  // dump must surface in the copied Debug Info from its own store (test log keeps only 50)
  assert.match(source, /Equip Debug Dump \(ล่าสุด\)/);
  assert.match(source, /equipDebugEntries/);
  assert.match(source, /equipDebugEntries\.slice\(-110\)/);
});

test('sell equipment does not press I again while the bag is already open (dump 12:59)', () => {
  // dump proved shopbag was open with only 5 buttons; pressing I again closes the bag
  assert.match(source, /const equipBagOpen = \(\) => Boolean\(visible\('#sq \[data-sq="shopbag"\]'\)\)/);
  assert.match(source, /if \(!equipBagPairVisible\(\)\) \{/);
  assert.doesNotMatch(source, /if \(panelOpen\(\) \|\| equipMultiSelectButton\(\) \|\| equipBagOpen\(\)\) return;/);
  assert.match(source, /if \(!equipBagPairVisible\(\) &&/);
});

test('sell equipment searches clickable elements, not only button tags (dump 12:59)', () => {
  assert.match(source, /button, \[role="button"\], a, \[data-a\], \[data-sqb\], \[data-tab\]/);
  assert.match(source, /shopbag-text/);
  assert.match(source, /-clickable/);
  assert.match(source, /-hidden-button/);
});

test('sell equipment searches the real bag window from dump 13:31', () => {
  // dump 13:31: real bag window is data-sq=bag (wear window is equip),
  // not shopbag; the multi-select button is at the bottom after 60 dump lines
  assert.match(source, /visible\('#sq \[data-sq="bag"\]'\)/);
  assert.match(source, /visible\('#sq \[data-sq="equip"\]'\)/);
  assert.match(source, /lines\.length >= 110/);
  // real HTML: equipped window is .win[data-sq=equip], bag is .win[data-sq=bag] width 302px
  assert.match(source, /equipWindowVisibleOnScreen\('equip'\)/);
  assert.match(source, /rect\.width >= 50 && rect\.height >= 50/);
});

test('equip sale windows close after selling (bulk bag equip)', () => {
  assert.match(source, /const equipSaleWindowKeys = \['bulk', 'bag', 'equip'\];/);
  assert.match(source, /async function dismissEquipSaleWindows\(signal\)/);
  // close each with its own [data-sqb="close"]; bag I toggle is the fallback, once
  assert.match(source, /for \(const key of equipSaleWindowKeys\)/);
  assert.match(source, /visible\('#sq \[data-a="I"\]'\)/);
  const sellSrc = source.slice(source.indexOf('async function sellEquipment'));
  const soldAt = sellSrc.indexOf("say('ขายอุปกรณ์แล้ว");
  // ปิดหน้าหลังขายอยู่ท้ายฟังก์ชัน (แยกจากตัวปิดหน้าค้างตอนเริ่มฟังก์ชัน)
  const dismissAt = sellSrc.indexOf('await dismissEquipSaleWindows(signal);', soldAt);
  assert.ok(soldAt >= 0 && dismissAt > soldAt, 'equip sale windows must close after the sale completes');
  // no-match must fall through to the dismiss call below (photo 21:06: shopbag cross left bulk open)
  assert.match(sellSrc, /if \(equipNoMatchButton\(\)\) \{[\s\S]{0,220}ไม่มีอุปกรณ์เกรด /);
  assert.doesNotMatch(sellSrc, /shopbag.*\[data-sqb="close"\][\s\S]{0,80}return;/);
  const noMatchAt = sellSrc.indexOf('ไม่มีอุปกรณ์เกรด');
  assert.ok(noMatchAt >= 0 && dismissAt > noMatchAt, 'no-match branch must reach dismissEquipSaleWindows');
});

test('bag I fallback fires next round only while bag is still open (toggle risk)', () => {
  const fnAt = source.indexOf('async function dismissEquipSaleWindows(signal)');
  assert.ok(fnAt >= 0);
  const fn = source.slice(fnAt, source.indexOf('async function dismissSaleWindows', fnAt));
  // log 20:32: กากบาทกดไม่ปิดจริง I จึงเป็นวิธีหลักตั้งแต่รอบแรก ตอน bag ยังเปิดอยู่เท่านั้น
  // ธงเดียวพอ: crossFailedLastRound บอกว่ารอบก่อนกากบาทพัง ไม่ต้องแยก pressed/failed
  assert.match(fn, /let crossFailedLastRound = false;/);
  assert.match(fn, /let crossTriedThisRound = false;/);
  assert.match(fn, /crossTriedThisRound = true;/);
  assert.match(fn, /crossFailedLastRound = crossTriedThisRound && crossFailedThisRound;/);
  assert.doesNotMatch(fn, /crossPressed/);
  assert.doesNotMatch(fn, /crossTriedLastRound = crossTriedThisRound;/);
  // I เป็น toggle: กดได้เฉพาะตอน bag เปิดอยู่จริง และครั้งเดียวเท่านั้น
  // ถ้า bag ปิดแล้วแต่ bulk/equip ค้างอยู่ การกด I จะเปิดกระเป๋าใหม่ทันที
  assert.match(fn, /if \(!triedBagToggle && gameWindow\('bag'\)\)/);
  const gateAt = fn.indexOf("if (!triedBagToggle && gameWindow('bag'))");
  const crossLoopAt = fn.indexOf('for (const key of equipSaleWindowKeys)');
  assert.ok(gateAt >= 0 && crossLoopAt > gateAt, 'I gate must run before this round cross presses');
  // กด I สำเร็จจบรอบทันที ไม่กดกากบาทซ้ำในรอบเดียวกัน
  assert.match(fn, /triedBagToggle = true;[\s\S]{0,160}continue;/);
  assert.doesNotMatch(fn, /if \(open && !triedBagToggle\)/);
});

test('sell equipment uses real checkboxes and the yellow sell button from screenshots', () => {
  // screenshots: panel titled ขายหลายชิ้น อุปกรณ์
  assert.match(source, /ขายหลายชิ้น/);
  assert.match(source, /input\[type="checkbox"\]/);
  assert.match(source, /const equipGradeCheckbox = grade =>/);
  assert.match(source, /const equipBestCheckbox = \(\) => equipCheckboxFor\(\/เก็บชิ้นดีสุด\/\)/);
  // real HTML: grade buttons are <button data-a="gb:bulk:g1">, not <input>
  assert.match(source, /data-a="gb:bulk:g/);
  assert.match(source, /button\.querySelector\('img\[src\*="ui_check"\]'\)/);
  assert.match(source, /backgroundColor/);
  // real HTML both states: unselected has no check img; selected has ui_check + blue bg
  const gradeOnAt = source.indexOf('const equipGradeOn');
  const checkAt = source.indexOf('ui_check', gradeOnAt);
  assert.ok(gradeOnAt >= 0 && checkAt > gradeOnAt, 'grade on-state must check the ui_check icon first');
  // yellow button changes from ขาย N ชิ้น to กดอีกครั้ง: N เหรียญ after first press
  assert.match(source, /const equipSellConfirm = \(\) => \{/);
  assert.match(source, /equipSellActionButton\(\)/);
});

test('sell equipment finds multi-select by its real data-f attribute', () => {
  // real HTML: <button class="ghost bt" data-f="bulk">เลือกหลายชิ้น</button>
  assert.match(source, /\[data-f="bulk"\]/);
});

test('sell equipment sets the in-game filter pane before selling', () => {
  // real HTML: .ap-pane ตัวกรองการขาย, options are <span data-ap data-ap-v>
  assert.match(source, /querySelectorAll\('\.ap-pane'\)/);
  assert.match(source, /data-ap=/);
  assert.match(source, /dataset\.apV/);
  assert.match(source, /classList\.contains\('on'\)/);
  assert.match(source, /equipFilterOption\('ftab', 'gear'\)/);
  assert.match(source, /equipFilterOption\('gearall', level\)/);
  assert.match(source, /1: 'common', 2: 'rare', 3: 'epic', 4: 'legend'/);
  assert.match(source, /equipApplySellFilter\(signal, grades\)/);
  assert.match(source, /sell-filter-not-found/);
});

test('sell equipment dumps and continues when keep-best button is absent (log 13:04)', () => {
  assert.match(source, /equipDebugDump\('keep-best-not-found'\)/);
  assert.match(source, /ไม่พบปุ่มเก็บชิ้นดีสุด · ข้ามขั้นนี้/);
  assert.match(source, /equipDebugDump\('sell-result-not-found'\)/);
  assert.doesNotMatch(source, /waitFor\(signal, equipBestButton, 15000, 'ไม่พบปุ่มเก็บชิ้นดีสุดของแต่ละอย่าง', 300, false, onPoll\)\)\)/);
});

test('sell equipment announces each step so a false pass is visible in the log', () => {
  // log 13:04: message said selling while the bag never opened — early return on
  // panelOpen/multi-select/bag-open skipped pressing I and multi-select entirely
  assert.doesNotMatch(source, /if \(panelOpen\(\) \|\| equipMultiSelectButton\48\4\) \|\| equipBagOpen\(\)\) return;/);
  assert.match(source, /if \(!equipBagPairVisible\(\)\) \{/);
  assert.match(source, /เห็นหน้าสวมใส่คู่กระเป๋าบนจอแล้ว · กำลังหาปุ่มเลือกหลายชิ้น/);
  assert.match(source, /กดเลือกหลายชิ้นแล้ว/);
});

test('sell equipment does not abort when a grade toggle state cannot be read', () => {
  assert.doesNotMatch(source, /ตั้งเกรด [\s\S]{0,80}ไม่สำเร็จ · หยุดขายอุปกรณ์/);
  assert.match(source, /อ่านสถานะเกรด/);
});

test('sell equipment settings page has keep-best and enhanced toggles', () => {
  assert.match(source, /data-sell-equip-keepbest/);
  assert.match(source, /data-sell-equip-enhanced/);
  assert.match(source, /sellEquipKeepBestToggle\.checked = preferences\.sellEquipKeepBest !== false/);
  assert.match(source, /sellEquipEnhancedToggle\.checked = preferences\.sellEquipEnhanced === true/);
  assert.match(source, /sellEquipKeepBest: sellEquipKeepBestToggle\.checked/);
  assert.match(source, /sellEquipEnhanced: sellEquipEnhancedToggle\.checked/);
  assert.match(source, /\[data-a="gb:bulk:ref"\]/);
  assert.match(source, /const wantKeepBest = sellEquipKeepBestToggle\.checked/);
  assert.match(source, /const wantEnhanced = sellEquipEnhancedToggle\.checked/);
});

test('sell equipment handles the no-match state without selling', () => {
  assert.match(source, /ไม่มีชิ้นที่ตรงเงื่อนไข/);
  assert.match(source, /ไม่มีอุปกรณ์เกรด/);
});

test('sell equipment searches the real bulk sell window', () => {
  // real HTML: sell panel is .win[data-sq=bulk], keep-best is [data-a=gb:bulk:keep]
  assert.match(source, /visible\('#sq \[data-sq="bulk"\]'\)/);
  assert.match(source, /\[data-a="gb:bulk:keep"\]/);
});

test('sell equipment uses the real sell button in all three states', () => {
  // real HTML: one button data-a=gb:bulk:sell shows ขาย N ชิ้น,
  // then กดอีกครั้ง: N เหรียญ, or disabled ไม่มีชิ้นที่ตรงเงื่อนไข
  assert.match(source, /\[data-a="gb:bulk:sell"\]/);
  assert.match(source, /const equipSellActionButton =/);
  assert.match(source, /action\.disabled \|\| \/ไม่มีชิ้นที่ตรงเงื่อนไข/);
  assert.match(source, /\^ขาย\\s\*\\d/);
  assert.match(source, /\^กดอีกครั้ง\\s\*:/);
});

test('sell equipment confirms with press-again and verifies weight dropped', () => {
  assert.match(source, /equipSellConfirm/);
  assert.match(source, /กดอีกครั้ง\\s\*:/);
  assert.match(source, /น้ำหนักยังไม่ลดหลังขายอุปกรณ์/);
});

test('sell equipment grades default to grade 1 and persist', () => {
  assert.match(source, /data-sell-equip/);
  assert.match(source, /data-sell-equip-grades/);
  assert.match(source, /box\.checked = grade === 1/);
  assert.match(source, /sellEquip: sellEquipToggle\.checked/);
  assert.match(source, /sellEquipGrades:/);
});

test('sell equipment runs after selling materials on every camp trip when enabled, before depositing', () => {
  // clearHeavyBag: deposit materials (weight-gated) -> sell equipment (toggle only, every trip) -> deposit equipment (toggle only)
  const clearAt = source.indexOf('const clearHeavyBag = async ({ forceDepositMaterials = false } = {}) =>');
  assert.ok(clearAt >= 0, 'expected shared clearHeavyBag in sellMaterials');
  const clearSrc = source.slice(clearAt, clearAt + 1800);
  assert.match(clearSrc, /id === 'depositMaterials' && depositMaterialsToggle\.checked &&\s*\(forceDepositMaterials \|\| \(weight\(\) \?\? 0\) >= activeSellAt\(\)\)/);
  assert.match(clearSrc, /depositMaterials\(signal, runStep, onTravelPoll\)/);
  assert.match(clearSrc, /id === 'sellEquip' && sellEquipToggle\.checked/);
  assert.match(clearSrc, /sellEquipment\(signal, runStep, onTravelPoll\)/);
  assert.match(clearSrc, /id === 'depositEquip' && depositEquipToggle\.checked/);
  assert.match(clearSrc, /depositEquipment\(signal, runStep, onTravelPoll\)/);
  assert.doesNotMatch(clearSrc, /sellEquipToggle\.checked && \(weight/);
  assert.doesNotMatch(clearSrc, /depositEquipToggle\.checked && \(weight/);
  assert.ok(clearSrc.indexOf('sellEquipment') < clearSrc.indexOf('depositEquipment'), 'sell equipment must run before deposit equipment');
});

test('sell equipment has a standalone test button', () => {
  assert.match(source, /data-test-sell-equip/);
  assert.match(source, /action: 'sellEquip'/);
  assert.match(source, /ทดสอบขายอุปกรณ์เสร็จ/);
});

test('bulk close button (aria-label ปิด) is pressed first before bag I (user gave real button)', () => {
  const fnAt = source.indexOf('async function dismissEquipSaleWindows(signal)');
  assert.ok(fnAt > 0);
  const fn = source.slice(fnAt, fnAt + 3500);
  // ปุ่มปิดหน้าขายหลายชิ้นจริง: <button class="ghost wb" data-sqb="close" aria-label="ปิด">
  assert.match(fn, /const bulkCloseButton = \(\) => \{/);
  assert.match(fn, /gameWindow\('bulk'\)/);
  assert.match(fn, /visible\('button\[data-sqb="close"\]\[aria-label="ปิด"\]', bulk\)/);
  assert.match(fn, /pressWindowClose\(signal, bulkClose, 'กดปิดหน้าขายหลายชิ้นไม่ได้'\)/);
  const bulkAt = fn.indexOf('const bulkClose = bulkCloseButton();');
  const bagAt = fn.indexOf("if (!triedBagToggle && gameWindow('bag'))");
  assert.ok(bulkAt >= 0 && bagAt > bulkAt, 'bulk close must be tried before bag I fallback');
  // กด bulk สำเร็จจบรอบทันที ไม่กด I ซ้ำในรอบเดียวกัน
  assert.match(fn, /pressWindowClose\(signal, bulkClose[\s\S]{0,160}continue;/);
  // รอบกากบาททั่วไปก็หา aria-label="ปิด" ก่อน "Close"
  assert.match(fn, /visible\('button\[data-sqb="close"\]\[aria-label="ปิด"\]', panel\)/);
});

test('window close sends mousedown before click (news log 21:55, bulk log 22:02)', () => {
  assert.match(source, /function pressWindowClose\(signal, close, error\)/);
  assert.match(source, /new MouseEvent\('mousedown', \{\s*bubbles: true, cancelable: true, button: 0, buttons: 1\s*\}\)/);
  // ส่ง mousedown ก่อน: ถ้า handler กันค่าเดิมไว้ ถือว่ารับแล้ว ไม่กด click ซ้ำ
  assert.match(source, /if \(!handled && close\.isConnected\) close\.click\(\);/);
  for (const call of [
    "pressWindowClose(signal, close, 'กดปิดหน้าข่าวสารไม่ได้')",
    "pressWindowClose(signal, close, 'กดปิดหน้าต่างร้านค้าไม่ได้')",
    "pressWindowClose(signal, bulkClose, 'กดปิดหน้าขายหลายชิ้นไม่ได้')",
    "pressWindowClose(signal, close, 'กดปิดหน้าต่างขายอุปกรณ์ไม่ได้')",
    "pressWindowClose(signal, close, 'กดปิดหน้า Crafting ไม่ได้')",
    "pressWindowClose(signal, close, 'กดปิดหน้า Life Skill ไม่ได้')",
  ]) assert.ok(source.includes(call), call);
});

test('dismiss I is primary while bag is open, cross is fallback only once (log 20:32)', () => {
  const fnAt = source.indexOf('async function dismissEquipSaleWindows(signal)');
  assert.ok(fnAt > 0);
  const fn = source.slice(fnAt, fnAt + 3500);
  // กด I รอบแรกเลยตอน bag เปิดอยู่ ไม่รอให้กากบาทล้มก่อน 1 รอบ
  assert.match(fn, /if \(!triedBagToggle && gameWindow\('bag'\)\)/);
  assert.match(fn, /triedBagToggle = true;/);
  assert.doesNotMatch(fn, /crossPressed|crossTriedLastRound = crossTriedThisRound;[\s\S]{0,80}continue/);
  // กด I ได้ครั้งเดียวเท่านั้น (toggle ห้ามกดซ้ำ)
  const iCount = (fn.match(/press\(signal, bagButton/g) || []).length;
  assert.equal(iCount, 1);
  // กากบาทยังเป็นทางรองเมื่อ I กดไม่สำเร็จ
  assert.match(fn, /for \(const key of equipSaleWindowKeys\)/);
});

test('stale sale windows are cleared before deposit and before buying (log 20:32)', () => {
  assert.match(source, /async function openStorageWindowInner\(signal, onPoll, kind = 'วัสดุ'\) \{[\s\S]{0,260}?if \(equipSaleWindowKeys\.some\(gameWindow\)\) await dismissEquipSaleWindows\(signal\);/);
  assert.match(source, /หน้าขายอุปกรณ์ค้างอยู่จะบังหน้าร้าน\/ตะกร้า/);
  assert.match(source, /if \(equipSaleWindowKeys\.some\(gameWindow\)\) await dismissEquipSaleWindows\(signal\);\s*const bridgeReady = campState\(\);/);
});

test('filter pane search widens to document and data-ap host (log 20:32)', () => {
  const paneAt = source.indexOf('const equipFilterPane = () =>');
  assert.ok(paneAt > 0);
  const pane = source.slice(paneAt, paneAt + 1400);
  assert.match(pane, /querySelectorAll\('\.ap-pane'\)/);
  assert.match(pane, /querySelectorAll\('\[data-ap\]'\)/);
  assert.match(pane, /el\.closest\('\.ap-pane'\) \|\| el\.parentElement/);
});

// รอบจริง 20:28:38: หน้าขาย bulk เปิดอยู่จริง (ปุ่มเกรด gb:bulk:* อยู่ใน dump)
// แต่ขึ้น ไม่พบแผงตัวกรองการขาย · ข้ามการตั้งระดับขาย
// สาเหตุที่โค้ดตรวจได้: equipDebugDump เดิมdumpเฉพาะปุ่ม (button/[data-a]/...)
// แผง .ap-pane และตัวเลือก data-ap เป็น span ไม่ใช่ปุ่ม จึงมองไม่เห็นใน dump
// และไม่มี HTML จริงของแผงอยู่ในโปรเจกต์เลย selector .ap-pane/data-ap ที่ใช้อยู่
// จึงยังยืนยันว่าเป็น selector จริงไม่ได้
// แก้เฉพาะจุดหาไม่เจอ: dump โครง .ap-pane และ [data-ap] ทุกตัวตอน sell-filter-not-found
// ไม่แตะพฤติกรรมขายอื่น (ลำดับขาย/เกรด/เก็บดีสุด/ปุ่มขายเหมือนเดิม)
test('sell-filter-not-found dumps the real filter pane structure (log 20:28:38)', () => {
  const dumpAt = source.indexOf('sell-filter-not-found');
  assert.ok(dumpAt > 0);
  // จุด dump ต้องอ่าน .ap-pane และ [data-ap] จาก document จริง
  assert.match(source, /querySelectorAll\('\.ap-pane'\)/);
  assert.match(source, /querySelectorAll\('\[data-ap\]'\)/);
  assert.match(source, /\[filter-pane\]/);
  assert.match(source, /\[filter-option\]/);
  assert.match(source, /\[bulk-text\]/);
  // dump ต้องอยู่หลังเงื่อนไข stage นี้เท่านั้น ไม่ใช่ทุกครั้งที่ dump
  const stageAt = source.indexOf("stage === 'sell-filter-not-found'");
  assert.ok(stageAt > 0 && stageAt < source.indexOf("[filter-pane]"));
  // พฤติกรรมขายอื่นไม่เปลี่ยน: ลำดับตั้งตัวกรองก่อนเช็กปุ่มขายยังอยู่
  const sellAt = source.indexOf('4.5) ตั้งตัวกรองการขาย');
  const applyAt = source.indexOf('await equipApplySellFilter(signal, grades);');
  const resultAt = source.indexOf("equipNoMatchButton() || equipSellButton()");
  assert.ok(sellAt >= 0 && applyAt > sellAt && resultAt > applyAt);
});

test('stale sale windows from the last round are cleared at sellEquipment entry', () => {
  const fnAt = source.indexOf('async function sellEquipment(signal');
  assert.ok(fnAt > 0);
  const head = source.slice(fnAt, fnAt + 1200);
  assert.match(head, /equipSaleWindowKeys\.some\(gameWindow\)\) await dismissEquipSaleWindows\(signal\)/);
  const clearAt = head.indexOf('await dismissEquipSaleWindows(signal)');
  const panelAt = head.indexOf('const panelOpen');
  assert.ok(clearAt >= 0 && clearAt < panelAt, 'stale windows must close before panelOpen can skip the bag step');
  // ปิดไม่สำเร็จต้องถ่ายจอไว้ดู ไม่ปล่อยผ่านเงียบ ๆ
  assert.match(source, /ปิดหน้าจอขายอุปกรณ์ไม่ครบ[\s\S]{0,120}requestSnapshot\('close-failed'\)/);
});

test('no-match branch falls through to bulk dismiss instead of returning on shopbag close (photo 21:06)', () => {
  const sellSrc = source.slice(source.indexOf('async function sellEquipment'));
  const noMatchAt = sellSrc.indexOf('ไม่มีอุปกรณ์เกรด');
  // ตัวปิดหลังขาย/ไม่มีของตรงเงื่อนไข อยู่หลังสาขานี้ (ไม่ใช่ตัวปิดหน้าค้างตอนเริ่ม)
  const dismissAt = sellSrc.indexOf('await dismissEquipSaleWindows(signal);', noMatchAt);
  assert.ok(noMatchAt >= 0 && dismissAt > noMatchAt);
  const branch = sellSrc.slice(noMatchAt, dismissAt);
  assert.doesNotMatch(branch, /\breturn;\b/);
  assert.match(sellSrc, /else if \(none\) \{/);
});
