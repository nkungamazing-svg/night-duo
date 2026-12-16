'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { readFarmSource } = require('./farm-source.js');

const source = readFarmSource();

test('dashboard: tabs under the header, scrolling content, status pinned last', () => {
  // tokens are defined once in the dashboard block; values live in DESIGN.md
  assert.match(source, /\.settings \{ --dash-bg:/);
  assert.match(source, /\.settings header \{ order:-2; flex:none; display:flex;/);
  assert.doesNotMatch(source, /grid-template-areas:"head actions"/);
  assert.doesNotMatch(source, /grid-area:status/);
  // the status row wraps instead of cutting long text
  assert.match(source, /white-space:normal; overflow-wrap:anywhere/);
  // แถบสถานะไม่ตัดด้วย ellipsis บรรทัดเดียว: จำกัด 2 บรรทัดด้วย line-clamp และจุดสีไม่โดนบีบ
  assert.doesNotMatch(source, /\[data-status-text\] \{[^}]*text-overflow:ellipsis/);
  assert.match(source, /display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden;/);
  // ชื่อมอนยาวเกินตัดท้ายด้วย … (เฉพาะป้ายสถานะ ไม่แตะ say/ล็อก)
  assert.doesNotMatch(source, /next\.length > 80/);
  assert.match(source, /text\.length > 24 \? text\.slice\(0, 24\)\.trimEnd\(\) \+ '…'/);
  assert.match(source, /\.settings \.tabs \{ position:static; order:-1;/);
  assert.match(source, /\.settings > \[data-status-text\] \{ order:40;/);
  assert.match(source, /\.settings \.tab-panel \{ flex:1 1 auto;[^}]*overflow-y:auto;/);
  assert.doesNotMatch(source, /header::after/);
  // ลำดับใน DOM: header -> tabs -> panels -> main-start -> status (order คุมอีกชั้น)
  const headerAt = source.indexOf('<header>');
  const tabsAt = source.indexOf('data-helper-tab="main"');
  const startAt = source.indexOf('class="main-start"');
  const statusAt = source.indexOf('data-status-text data-status-state="ready"');
  assert.ok(headerAt >= 0 && tabsAt > headerAt && startAt > tabsAt && statusAt > startAt,
    'menu tabs must sit under the header and status last');
  // ป้ายสถานะยังเป็น <p role=status> ตัวเดียว ไม่อยู่ใน header แล้ว
  assert.equal((source.match(/<p role="status" data-status-text/g) || []).length, 1);
});

test('dashboard: status is a readable box, header buttons read as buttons', () => {
  // status: ink on panel-2 with a border, not muted text on the header
  assert.match(source, /\[data-status-text\] \{[^}]*border:1px solid var\(--dash-line\);[^}]*background:var\(--dash-panel-2\);[^}]*color:var\(--dash-ink\);[^}]*font-size:13px; font-weight:600/);
  assert.doesNotMatch(source, /\[data-status-text\] \{[^}]*text-overflow:ellipsis/);
  assert.match(source, /data-status-state="running"[^}]*color:var\(--dash-gold\)/);
  // จุดสีสถานะ: ค่าเริ่มต้นเขียวคือ ready/done อยู่แล้ว เหลือกติกสีทองเฉพาะ running กฎเดียว
  assert.match(source, /data-status-state="running"\]::before \{ background:var\(--dash-gold\); \}/);
  assert.doesNotMatch(source, /data-status-state="error"\]::before \{ background:var\(--dash-red\); \}/);
  assert.doesNotMatch(source, /data-status-state="skipped"\]::before/);
  assert.match(source, /data-status-state="done"[^}]*color:var\(--dash-green\)/);
  assert.match(source, /data-status-state="error"[^}]*color:var\(--dash-red\)/);
  assert.match(source, /data-status-state="warn"[^}]*color:#ffab5e/);
  assert.match(source, /data-status-state="stopped"[^}]*color:var\(--dash-muted\)/);
  assert.match(source, /data-status-state="skipped"[^}]*color:var\(--dash-faint\)/);
  assert.match(source, /status\.dataset\.statusState =/);
  // ข้อความสถานะที่ผู้ใช้เห็นต้องเรียก MR.Camp ไม่ใช่ Helper (ชื่อโปรแกรมเก่า)
  assert.match(source, /say\('หยุด MR\.Camp แล้ว · ' \+ error\.message\)/);
  assert.match(source, /say\('หยุด MR\.Camp แล้ว · AUTO ของเกมยังทำงาน'\)/);
  assert.doesNotMatch(source, /หยุด Helper แล้ว/);
  // ชื่อฟังก์ชันภายในยังเป็น Helper/RunHelper เหมือนเดิม ห้ามเปลี่ยนตามข้อความ
  assert.match(source, /function runHelper\(controller, action, farmDestination\)/);
  // ข้อความกำลังฟาร์มต่อท้ายด้วยตัวที่เกมตีอยู่จาก [data-f="afs"] (เปลี่ยนเรื่อย ๆ)
  assert.match(source, /visible\('#sq \[data-f="afs"\]'\)\?\.innerText/);
  // farmTargetText() เดิมไม่มีผู้เรียกแล้ว (say/interval ใช้ farmTarget() ตรง ๆ) — ห้ามกลับมา
  assert.match(source, /withFarmTarget/);
  // รูปมอนสเตอร์ในแถบสถานะ: <img> ซ่อนอยู่หน้าข้อความ โหลดสำเร็จจึงโชว์ · รูปไม่มีข้อความยังอยู่ครบ (textContent ไม่แตะรูป)
  assert.match(source, /<img data-status-monster-img[^>]*hidden>\s*<span data-status-text-value>พร้อม<\/span>/);
  assert.match(source, /syncFarmTargetImage/);
  assert.match(source, /img\.hidden = true;/);
  assert.match(source, /img\.onload = \(\) => \{ img\.hidden = false; \};/);
  assert.match(source, /img\.onerror = \(\) => \{ img\.hidden = true; \};/);
  assert.match(source, /chrome\.runtime\.getURL\(next\)/);
  assert.ok(fs.existsSync(path.join(__dirname, '..', 'helper', 'status-shop.png')), 'status-shop.png must exist for the shop status image');
  assert.ok(fs.existsSync(path.join(__dirname, '..', 'helper', 'status-repair.png')), 'status-repair.png must exist for the repair status image');
  assert.ok(fs.existsSync(path.join(__dirname, '..', 'helper', 'status-ore.webp')), 'status-ore.webp must exist for the mine test button icon');
  assert.match(source, /<span data-status-text-value>พร้อม<\/span>/);
  assert.match(source, /valueEl\.textContent = nextText;/);
  // say() เรียก farmTarget() ครั้งเดียวต่อครั้งที่อัปเดต แล้วส่ง target ให้ withFarmTarget ใช้กับ syncFarmTargetImage
  assert.match(source, /const target = farmTarget\(\);\s*const nextText = withFarmTarget\(text, target\);/);
  assert.match(source, /syncFarmTargetImage\(farmStatusImageSrc\(nextText, target\)\);/);
  // รูปประจำข้อความ: ซ่อมมาก่อน ร้าน/ขาย/ฝาก/ซื้อต่อมา กำลังตีใช้รูปมอน
  assert.match(source, /if \(\/ซ่อม\/\.test\(t\)\) return 'status-repair\.png';/);
  assert.match(source, /เดินไปร้านลุงโกโก้/);
  assert.doesNotMatch(source, /\/ร้าน\|ขาย\|ฝาก\|ซื้อยา\|ซื้\//);
  assert.doesNotMatch(source, /ซ่อม\|กดซ่อม/);
  assert.match(source, /return \/ · ตี\\s\*\[·:\]\/\.test\(t\) && target && target\.type \? 'monsters\/' \+ target\.type \+ '\.webp' : '';/);
  const withAt = source.indexOf('const withFarmTarget');
  const sayAt = source.indexOf('function say(message)');
  assert.ok(withAt >= 0 && sayAt > withAt, 'withFarmTarget must stay before say()');
  assert.doesNotMatch(source.slice(withAt, sayAt), /farmTarget\(\)/);
  assert.match(source, /\/\^กำลังฟาร์มที่\\s\//);
  assert.match(source, /const base = \(status\.querySelector\('\[data-status-text-value\]'\)\?\.textContent \?\? status\.textContent/);
  assert.match(source, /if \(!\/\^กำลังฟาร์มที่\\s\/\.test\(status\.textContent/);
  assert.match(source, /setInterval\(\(\) => \{/);
  // ข้าม (skipped) และไม่สำเร็จ (error) ต้องมาก่อนสำเร็จ เพราะข้อความมีคำว่า สำเร็จ อยู่ข้างใน
  // แดงแคบ ๆ: ห้ามใช้คำกว้าง ๆ แบบ ไม่ได้/ไม่สำเร็จ/ผิดพลาด เพราะข้อความปกติที่เดินต่อเองจะแดงไปด้วย
  assert.match(source, /หยุดรอตรวจด้วยตัวเอง\|หยุดที่ค่าย\|ลองใหม่ครบ\|ทดสอบ\.\*ไม่สำเร็จ\|คัดลอกไม่สำเร็จ\|สั่งซ่อมไม่สำเร็จ\|ไปหาบอสไม่สำเร็จ\|เกมหยุด AUTO/);
  assert.doesNotMatch(source, /\/ไม่สำเร็จ\|ผิดพลาด\|ไม่ได้\|ไม่พบปุ่ม\|ลองใหม่\.\*\\\/|หยุดที่ค่าย\//);
  // ข้อความที่เดินต่อเองต้องไม่หลุดไป error: วาร์ปไม่ได้ · เดินต่อ และไม่สำเร็จที่ข้ามไปขั้นต่อไป
  assert.match(source, /วาร์ปไปจุดใกล้สุดตามป้ายทางไปไม่สำเร็จ · ลองจุดถัดไปตามป้ายทางไป/);
  const skipAt = source.indexOf("? 'skipped' :");
  const errorAt = source.indexOf("? 'error' :");
  const doneAt = source.indexOf("? 'done' :");
  assert.ok(skipAt >= 0 && errorAt > skipAt && doneAt > errorAt,
    'skipped and error must win over done');
  // header buttons: lighter face and a stronger edge than the header bar
  assert.match(source, /\.min-btn \{[^}]*min-width:30px; min-height:30px/);
  assert.match(source, /\.min-btn \{[^}]*background:#1b2230; border:1px solid #39445c/);
  assert.doesNotMatch(source, /hdr-start/);
  assert.doesNotMatch(source, /data-header-start/);
  // แถบบนสุด: รูปตัวละคร + ข้อมูลจากเกม (อ่านสด ไม่ hardcode ค่า) — ไม่มีรูป/ค่า หัวแถบยังอยู่
  assert.match(source, /<img data-head-face class="head-face"[^>]*hidden>/);
  assert.match(source, /\.settings header \.head-face \{ width:34px; height:34px; flex:none; border-radius:0;/);
  assert.match(source, /<img data-head-brand-icon class="head-brand-icon" src="\$\{logo\}"[^>]*onerror="this\.remove\(\)"><span class="head-title" data-head-title>MR\.Camp<\/span><small data-head-meta hidden>/);
  assert.match(source, /\.settings header \.head-face \{ width:34px; height:34px; flex:none; border-radius:0; object-fit:cover; \}/);
  assert.match(source, /\.settings header \.head-brand-icon \{ width:34px; height:34px; flex:none; border-radius:7px; object-fit:cover; \}/);
  // shared glass frame for both header images (single rule, no copy-paste)
  assert.match(source, /\.settings header \.head-face, \.settings header \.head-brand-icon \{[^}]*background:linear-gradient\(160deg, rgba\(26,38,60,\.55\), rgba\(8,12,22,\.65\)\);[^}]*backdrop-filter:blur\(12px\) saturate\(150%\);[^}]*box-shadow:inset 0 1px 0 rgba\(255,255,255,\.22\)/);
  assert.match(source, /\.settings header \.head-face, \.settings header \.head-brand-icon \{[^}]*background:var\(--dash-panel-2\); -webkit-backdrop-filter:none; backdrop-filter:none;/);
  assert.match(source, /\.settings header \.head-brand-icon\[hidden\] \{ display:none; \}/);
  assert.match(source, /const brandIconEl = root\.querySelector\('\[data-head-brand-icon\]'\)/);
  assert.match(source, /if \(brandIconEl\) brandIconEl\.hidden = hasHeadData;/);
  assert.match(source, /<small data-head-meta hidden>/);
  assert.doesNotMatch(source, /data-sq="profile"/, 'head strip must not wait for the profile window; HUD shows name/job/face always');
  assert.doesNotMatch(source, /data-f="cls"|data-f="class"|data-f="jobLv"|data-f="joblv"|data-f="jlv"/, 'unseen job selectors are guesses and must stay out');
  assert.match(source, /querySelector\('\[data-f="name"\]'\)/);
  assert.match(source, /querySelector\('\[data-f="lv"\]'\)/);
  // รูปตัวละครจริงเป็น <canvas data-f="face"> บน HUD (#sq) จึงต้องแปลง canvas เป็น data URL ครั้งเดียวแล้วแคช ไม่ใช่รอ <img>
  assert.match(source, /canvas\.toDataURL\('image\/png'\)/);
  assert.match(source, /const hud = visible\('#sq'\);\s*if \(hud\) \{\s*if \(!cachedFarmFaceSrc\) \{\s*const seenFace = farmHeadFace\(visible\('\[data-f="face"\]', hud\)\)/);
  assert.match(source, /const hudJobLv = \(visible\('#sq \[data-f="lvs"\]'\)/);
  assert.doesNotMatch(source, /visible\('\[data-f="lvs"\]', hud\)/, 'job level must read the visible [data-f="lvs"] directly, not through the whole #sq gate');
  assert.match(source, /Job\\s\*Lv/);
  assert.match(source, /'JLv\.' \+ jobLevel/, 'head shows job level from [data-f="lvs"] as JLv.<n>, not the job name from [data-f="job"]');
  assert.doesNotMatch(source, /visible\('\[data-f="job"\]', hud\)/, 'job name must not be shown in the head strip');
  assert.doesNotMatch(source, /\.querySelector\?\.\('img'\)/, 'head face must not look for an <img> inside the game face element');
  assert.match(source, /let cachedFarmFaceSrc = '';/);
  assert.match(source, /const level = farmCharacterLevel\(\);/);
  assert.match(source, /const coins = farmDailyCoins\(\);/);
  assert.match(source, /const load = weight\(\);/);
  assert.match(source, /const hasHeadData = Boolean\(name \|\| hasLevel \|\| hasJobLevel \|\| hasCoins \|\| hasLoad\);/);
  assert.match(source, /titleEl\.hidden = hasHeadData;/);
  // ไอคอนเงิน/น้ำหนักแทนข้อความยาว: span แยกค่า + img 15px (โหลดพลาดลบตัวเอง ข้อความ/ค่าอื่นยังอยู่)
  assert.match(source, /<span data-head-name><\/span><span data-head-level><\/span><span data-head-job><\/span>/);
  assert.match(source, /<img data-head-coin class="head-coin" src="\$\{testIconUrl\('head-coin\.webp'\)\}"[^>]*onload="this\.hidden=false" onerror="this\.remove\(\)">/);
  assert.match(source, /<span data-head-coins><\/span><img data-head-weight class="head-weight" src="\$\{testIconUrl\('head-weight\.png'\)\}"[^>]*onload="this\.hidden=false" onerror="this\.remove\(\)"><span data-head-load><\/span>/);
  assert.match(source, /\.settings header \.head-coin, \.settings header \.head-weight \{ width:15px; height:15px;/);
  assert.match(source, /\.settings header \[data-head-meta\] \{[^}]*display:flex; align-items:center; gap:6px; margin-left:2px;/);
  assert.match(source, /\.settings header \[data-head-meta\]\[hidden\] \{ display:none; \}/);
  assert.match(source, /\.settings header \.head-coin\[hidden\], \.settings header \.head-weight\[hidden\] \{ display:none; \}/);
  assert.doesNotMatch(source, /metaEl\.style\.display = hasHeadData/);
  assert.doesNotMatch(source, /coinImgEarly|weightImgEarly/, 'icon hiding during no-data must be the single coin/weight block above, not a second early block');
  assert.match(source, /\.settings header \[data-head-name\] \{ font-weight:600; color:var\(--dash-ink\); \}/);
  assert.match(source, /metaEl\.querySelector\('\[data-head-name\]'\)/);
  assert.match(source, /metaEl\.querySelector\('\[data-head-level\]'\)/);
  assert.match(source, /metaEl\.querySelector\('\[data-head-job\]'\)/);
  assert.match(source, /metaEl\.querySelector\('\[data-head-coins\]'\)/);
  assert.match(source, /metaEl\.querySelector\('\[data-head-load\]'\)/);
  assert.match(source, /delete metaEl\.dataset\.coinsNear; delete metaEl\.dataset\.coinsAt; delete metaEl\.dataset\.loadNear; delete metaEl\.dataset\.loadAt;/);
  assert.match(source, /coins >= sellCoinLimit\) metaEl\.dataset\.coinsAt/);
  assert.match(source, /coins >= sellCoinLimit \* 0\.8\) metaEl\.dataset\.coinsNear/);
  assert.match(source, /headSellAt = activeSellAt\(\)/);
  assert.match(source, /load >= headSellAt\) metaEl\.dataset\.loadAt/);
  assert.match(source, /load >= headSellAt \* 0\.8\) metaEl\.dataset\.loadNear/);
  assert.match(source, /\.settings header \[data-head-meta\]\[data-coins-near\] \[data-head-coins\]/);
  assert.match(source, /\.settings header \[data-head-meta\]\[data-coins-at\] \[data-head-coins\]/);
  assert.match(source, /\.settings header \[data-head-meta\]\[data-load-near\] \[data-head-load\]/);
  assert.match(source, /\.settings header \[data-head-meta\]\[data-load-at\] \[data-head-load\]/);
  assert.match(source, /metaEl\.querySelector\('\[data-head-coin\]'\)/);
  assert.match(source, /metaEl\.querySelector\('\[data-head-weight\]'\)/);
  assert.match(source, /const hasHeadData = Boolean\(name \|\| hasLevel \|\| hasJobLevel \|\| hasCoins \|\| hasLoad\);\s*metaEl\.hidden = !hasHeadData;/);
  assert.doesNotMatch(source, /metaEl\.textContent = parts\.join/);
  assert.doesNotMatch(source, /parts\.push\('💰/);
  assert.doesNotMatch(source, /parts\.push\('น้ำหนัก/);
  assert.doesNotMatch(source, /title\.textContent = (?:run \? 'MR\.Camp|')/, 'say()/run cleanup must not overwrite the head meta (icons + Job)');
  assert.ok(fs.existsSync(path.join(__dirname, '..', 'helper', 'head-coin.webp')));
  assert.ok(fs.existsSync(path.join(__dirname, '..', 'helper', 'head-weight.png')));
  // ช่องเงินสดถึงเกณฑ์ในหน้าตั้งค่าใช้ไอคอนเงินแทนคำว่าเหรียญ (alt/title ยังอ่านว่าเหรียญ)
  assert.match(source, /data-sell-coin-limit[^>]*>\s*<img class="head-coin" data-setting-coin src="\$\{testIconUrl\('head-coin\.webp'\)\}"[^>]*alt="เหรียญ"/);
  assert.match(source, /\.settings \[data-setting-coin\] \{ width:15px; height:15px;/);
  assert.doesNotMatch(source, /data-sell-coin-limit[^>]*>\s*<span>เหรียญ<\/span>/);
  assert.match(source, /faceEl\.hidden = !cachedFarmFaceSrc \|\| !hasHeadData;/);
  assert.match(source, /function farmCharacterLevel\(\) \{\s*const text = visible\('#sq \[data-f="lvs"\]'\)/);
  assert.doesNotMatch(source, /const title = root\.querySelector\('\[data-head-meta\]'\)/, 'unused title pointer to head meta must stay removed');
  assert.match(source, /try \{ syncFarmHeadMeta\(\); \} catch \{\}/);
});

test('dashboard: top tabs keep the four labels, no emoji tabs', () => {
  assert.match(source, /\.tabs button\.is-active \{ background:transparent; color:var\(--dash-gold\); box-shadow:inset 0 -2px 0 var\(--dash-gold\)/);
  for (const label of ['หลัก', 'ตั้งค่า', 'ทดสอบ', 'ประวัติ']) {
    assert.match(source, new RegExp(`data-helper-tab="[^"]+"[^>]*>${label}<\\/button>`));
  }
  assert.doesNotMatch(source, />🏠 หลัก</);
});

test('dashboard: start button is pinned above the status bar, warp toggle above boss escape', () => {
  const mainAt = source.indexOf('data-helper-panel="main"');
  const bossAt = source.indexOf('<div class="boss-escape-group">');
  const tipAt = source.indexOf('data-main-tip');
  const startAt = source.indexOf('class="main-start"');
  const tabsAt = source.indexOf('data-helper-panel="settings"');
  assert.ok(mainAt >= 0 && startAt > tipAt && tipAt > bossAt, 'start bar must sit after the main content');
  assert.ok(startAt < tabsAt, 'start bar must sit before the settings panel / bottom tabs');
  assert.doesNotMatch(source, /class="hero-start"/);
  assert.equal((source.match(/data-start>/g) || []).length, 1, 'one start button only');
  assert.match(source, /<button type="button" data-start>▶ เริ่มฟาร์ม<\/button>/);
  // ปุ่มเดียวกัน: เริ่ม = ทอง (กฎหลัก), หยุด = แดง via .is-stop ต้องใส่งานรันและถอดตอนจบ
  assert.match(source, /button\[data-start\] \{[^}]*background:var\(--dash-gold\);/);
  assert.match(source, /button\[data-start\]\.is-stop \{ background:var\(--dash-red\);/);
  assert.match(source, /startButton\.textContent = 'หยุด';\s*startButton\.classList\.add\('is-stop'\);/);
  assert.match(source, /startButton\.textContent = 'เริ่ม';\s*startButton\.classList\.remove\('is-stop'\);/);
  // ติ๊กวาร์ปอยู่ก่อนหนีบอสในหน้าหลัก (มีผลตอนเริ่มงาน ต้องเห็นก่อนกดเริ่ม)
  const warpAt = source.indexOf('<input type="checkbox" data-farm-warp>');
  assert.match(source, /<input type="checkbox" data-farm-warp> วาร์ปเมื่อทำได้<\/label>/);
  assert.doesNotMatch(source, /วาร์ปไปแมพฟาร์มเมื่อทำได้/);
  assert.ok(warpAt > mainAt && warpAt < bossAt, 'farm warp toggle must sit above boss escape on main');
});

test('dashboard: switching tabs scrolls the new tab back to the top', () => {
  assert.match(source, /if \(active\) tabPanel\.scrollTop = 0;/);
});

test('dashboard: main has a single heading and pinned-spot help', () => {
  const main = source.slice(source.indexOf('data-helper-panel="main"'), source.indexOf('data-helper-panel="settings"'));
  assert.doesNotMatch(main, /<span class="section-title">เริ่มฟาร์ม<\/span>/);
  assert.match(main, /<div class="mode-head">\s*<span class="section-title">โหมดการทำงาน<\/span>/);
  assert.match(main, /data-toggle-farm-spot[^>]*title="จำตำแหน่งตัวละครตอนนี้เป็นจุดฟาร์ม"/);
  assert.match(source, /toggleFarmSpotButton\.title = spot \? 'ลบจุดฟาร์มที่บันทึกไว้ของแมพนี้' : 'จำตำแหน่งตัวละครตอนนี้เป็นจุดฟาร์ม';/);
  assert.match(source, /\.settings \.farm-spot-label \{ display:block;[^}]*color:var\(--dash-gold\)/);
  assert.match(source, /class="farm-spot-label" data-farm-spot-label hidden/);
});

test('dashboard: test tab groups actions, uses Thai labels, and locks buttons while running', () => {
  const testTab = source.slice(source.indexOf('data-helper-panel="test"'), source.indexOf('data-helper-panel="history"'));
  for (const title of ['ทดสอบในเกม', 'จัดการหน้าจอ', 'ส่งข้อความและบันทึก']) {
    assert.match(testTab, new RegExp(`class="test-group-title">${title}<`));
  }
  assert.match(testTab, /data-test-warp[^>]*>วาร์ป<\/button>/);
  assert.match(testTab, /data-test-restock[^>]*>เติมยา<\/button>/);
  assert.match(testTab, /data-test-quest[^>]*>เควสอัตโนมัติ<\/button>/);
  assert.match(testTab, /data-test-close-news class="is-secondary"/);
  assert.match(testTab, /data-test-close-shop class="is-secondary"/);
  assert.match(testTab, /data-test-debug[^>]*>คัดลอกข้อมูลดีบัก<\/button>/);
  assert.match(source, /const testActionButtons = \[\.\.\.root\.querySelectorAll\('\[data-helper-panel="test"\] \.test-actions button'\)\];/);
  assert.match(source, /function setTestActionsDisabled\(disabled\) \{\s*for \(const button of testActionButtons\) button\.disabled = disabled;/);
  assert.match(source, /loadButton\.disabled = true;\s*setTestActionsDisabled\(true\);/);
  assert.match(source, /if \(toggleFarmSpotButton\) toggleFarmSpotButton\.disabled = false;\s*setTestActionsDisabled\(false\);/);
});

test('dashboard: settings has section jump nav and voice alert moved out of history', () => {
  const settings = source.slice(source.indexOf('data-helper-panel="settings"'), source.indexOf('data-helper-panel="test"'));
  const history = source.slice(source.indexOf('data-helper-panel="history"'), source.indexOf('</details>'));
  assert.match(settings, /class="settings-jump"/);
  for (const target of ['potions', 'camp', 'mine', 'quest', 'voice']) {
    assert.match(settings, new RegExp(`data-settings-jump="${target}"`));
  }
  assert.match(source, /\.settings \.settings-jump \{ position:sticky; top:0;[^}]*margin:0 -12px 12px;[^}]*background:var\(--dash-panel\);/);
  assert.match(source, /\.settings \.settings-jump button \{ flex:1 1 0; min-width:max-content; width:auto; margin:0;[^}]*white-space:nowrap;/);
  assert.match(source, /\.settings \.tab-panel:has\(> \.settings-jump\) \{ padding-top:0; \}/);
  assert.match(source, /\.settings \[data-settings-section\] \{ scroll-margin-top:52px; \}/);
  assert.match(source, /section\.scrollIntoView\(\{ block: 'start', behavior: 'smooth' \}\);/);
  assert.match(settings, /data-settings-section="voice"/);
  assert.match(settings, /data-stop-voice/);
  assert.match(settings, /data-voice-preview/);
  assert.doesNotMatch(history, /data-stop-voice|data-voice-preview/);
  assert.match(source, /const modeFor = target === 'potions' \|\| target === 'camp' \? 'farm' : target;/);
  assert.match(source, /button\.hidden = \['farm', 'mine', 'quest'\]\.includes\(modeFor\) && mode !== modeFor;/);
});

test('dashboard: test buttons carry their task icons', () => {
  assert.match(source, /data-test-sell[^>]*><img class="test-btn-icon" src="\$\{testIconUrl\('status-shop\.png'\)\}"/);
  assert.match(source, /data-test-sell-equip[^>]*><img class="test-btn-icon" src="\$\{testIconUrl\('status-shop\.png'\)\}"/);
  assert.match(source, /data-test-deposit-equip[^>]*><img class="test-btn-icon" src="\$\{testIconUrl\('status-shop\.png'\)\}"/);
  assert.match(source, /data-test-repair[^>]*><img class="test-btn-icon" src="\$\{testIconUrl\('status-repair\.png'\)\}"/);
  assert.match(source, /data-test-mine[^>]*><img class="test-btn-icon" src="\$\{testIconUrl\('status-ore\.webp'\)\}"/);
});

test('dashboard: panel uses readable frosted glass with opaque fallback', () => {
  // muted/faint text stays >= 4.7:1 over the lightest glass case (white behind)
  assert.match(source, /\.settings \{ --dash-bg:[^}]*--dash-muted:#ccd7e8; --dash-faint:#c0cce0;/);
  assert.match(source, /\.settings \{ --dash-bg:[^}]*background:linear-gradient\(160deg, rgba\(26,38,60,\.62\), rgba\(8,12,22,\.72\)\);/);
  assert.match(source, /-webkit-backdrop-filter:blur\(22px\) saturate\(160%\) brightness\(\.62\); backdrop-filter:blur\(22px\) saturate\(160%\) brightness\(\.62\);/);
  assert.match(source, /@supports not \(\(backdrop-filter: blur\(1px\)\) or \(-webkit-backdrop-filter: blur\(1px\)\)\) \{\s*\.settings \{ background:var\(--dash-bg\); \}/);
  assert.match(source, /@media \(prefers-reduced-transparency: reduce\) \{\s*\.settings \{ background:var\(--dash-bg\); -webkit-backdrop-filter:none; backdrop-filter:none; \}/);
  assert.match(source, /\.settings header \{[^}]*background:rgba\(16,20,28,\.48\)/);
  assert.match(source, /\.settings \.tabs \{[^}]*background:rgba\(16,20,28,\.48\)/);
});

test('dashboard: plain sections, test grid, no card nesting', () => {
  assert.match(source, /section\[data-farm-settings\][^}]*background:transparent/);
  assert.match(source, /\.test-actions \{ display: grid; grid-template-columns: repeat\(3, 1fr\);/);
});

test('dashboard: map fit states keep their own colors', () => {
  // distinct border colors only; exact shades live in farm.js, not here
  const colors = [...source.matchAll(/button\[data-map-fit="(fit|hard|easy)"\] \{ border-color:(#[0-9a-f]{6});/g)];
  assert.equal(colors.length, 3, 'each fit state needs its own rule');
  assert.equal(new Set(colors.map(([, , color]) => color)).size, 3, 'fit states must stay distinct');
});

test('dashboard: jitter explained once as a short tip at the bottom of main', () => {
  const mainAt = source.indexOf('data-helper-panel="main"');
  const tipAt = source.indexOf('data-main-tip');
  const settingsAt = source.indexOf('data-helper-panel="settings"');
  assert.ok(mainAt >= 0 && tipAt > mainAt && tipAt < settingsAt, 'tip must sit at the bottom of the main tab');
  assert.equal((source.match(/data-main-tip/g) || []).length, 1);
  assert.match(source, /class="main-tip"/);
  // tip styles live in the dashboard block on tokens, not as loose hex before it
  assert.match(source, /\.settings \.main-tip \{[^}]*border: 1px solid var\(--dash-line\);[^}]*background: var\(--dash-panel-2\);[^}]*color: var\(--dash-muted\);/);
  assert.match(source, /\.settings \.main-tip strong \{ color: var\(--dash-gold\);/);
  assert.doesNotMatch(source, /(?<!\.settings )\.main-tip strong \{ color: #ffd184/);
  assert.match(source, /โปรแกรมสุ่มเกณฑ์ทุกอย่างนิดหน่อยในแต่ละรอบ/);
  // the long ±5 paragraphs stay out of the restock dialog
  assert.doesNotMatch(source, /ตอนซื้อจริงสุ่มบวก/);
  assert.doesNotMatch(source, /เกณฑ์ % ทุกตัว/);
});
