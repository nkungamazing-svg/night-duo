'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '..', 'helper', 'farm.js'), 'utf8');

test('sell equipment waits for the shop face, then clicks the bag button, then multi-select', () => {
  assert.match(source, /async function sellEquipment\(signal/);
  // bag is opened by clicking the real bag button [data-a="I"] from the dump,
  // not by pressing key I on the canvas
  assert.match(source, /const equipBagButton = \(\) => visible\('#sq \[data-a="I"\]'\)/);
  assert.doesNotMatch(source, /holdKeys\(canvas, \['i'\]/);
  assert.match(source, /เลือกหลายชิ้น/);
  // shop face must be complete before opening the bag
  assert.match(source, /waitFor\(signal, equipShopReady, 15000/);
  assert.match(source, /หน้าต่างขายของยังไม่ขึ้น · รอให้หน้าต่างขายขึ้นก่อนกด I/);
  assert.match(source, /หน้าต่างขายขึ้นแล้ว · กำลังกดปุ่มกระเป๋าเปิดกระเป๋า/);
  // equipShopReady = shop visible AND walk-to-Coco button gone (arrived, panel settled)
  assert.match(source, /const equipShopReady = \(\) => Boolean\(shopWindow\(\) && walkToCocoButton\(shopWindow\(\)\) == null\)/);
  // step 2 must really see equip + bag/shopbag on screen before multi-select
  assert.match(source, /const equipWearVisibleOnScreen = \(\) => equipWindowVisibleOnScreen\('equip'\)/);
  assert.match(source, /const equipBagPairVisible = \(\) => equipBagVisibleOnScreen\(\) && equipWearVisibleOnScreen\(\)/);
  assert.match(source, /ไม่เห็นสวมใส่ equip คู่กระเป๋าบนจอ/);
  assert.match(source, /เห็นหน้าสวมใส่คู่กระเป๋าบนจอแล้ว · กำลังหาปุ่มเลือกหลายชิ้น/);
  assert.match(source, /equipDebugDump\('bag-pair-not-open'\)/);
  assert.doesNotMatch(source, /equipBagPairOpen|equipWearWindows/);
  const sellSrc = source.slice(source.indexOf('async function sellEquipment'));
  const stepAt = sellSrc.indexOf('await runStep(async () => {');
  const shopAt = sellSrc.indexOf('waitFor(signal, equipShopReady');
  const bagAt = sellSrc.indexOf('press(signal, bagButton');
  assert.ok(stepAt >= 0 && shopAt > stepAt && bagAt > shopAt,
    'shop -> bag button -> multi-select must be inside one retryable runStep');
  assert.match(sellSrc, /ไม่พบปุ่มเลือกหลายชิ้นในกระเป๋า/);
  assert.match(sellSrc, /lastBagPressAt/);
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

test('sell equipment runs after selling materials only when still heavy and enabled, before depositing', () => {
  // clearHeavyBag: deposit materials -> sell equipment (toggle+heavy) -> deposit equipment (toggle+heavy)
  const clearAt = source.indexOf('const clearHeavyBag = async () =>');
  assert.ok(clearAt >= 0, 'expected shared clearHeavyBag in sellMaterials');
  const clearSrc = source.slice(clearAt, clearAt + 1800);
  assert.match(clearSrc, /depositMaterials\(signal, runStep, onTravelPoll\)/);
  assert.match(clearSrc, /sellEquipToggle\.checked && \(weight\(\) \?\? 0\) >= sellAt[\s\S]{0,120}sellEquipment\(signal, runStep, onTravelPoll\)/);
  assert.match(clearSrc, /depositEquipToggle\.checked && \(weight\(\) \?\? 0\) >= sellAt[\s\S]{0,120}depositEquipment\(signal, runStep, onTravelPoll\)/);
  assert.ok(clearSrc.indexOf('sellEquipment') < clearSrc.indexOf('depositEquipment'), 'sell equipment must run before deposit equipment');
});

test('sell equipment has a standalone test button', () => {
  assert.match(source, /data-test-sell-equip/);
  assert.match(source, /action: 'sellEquip'/);
  assert.match(source, /ทดสอบขายอุปกรณ์เสร็จ/);
});
