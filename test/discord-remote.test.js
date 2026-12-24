'use strict';
/* Copyright (c) 2026 Androidmodthai. All rights reserved. */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { readFarmSource } = require('./farm-source.js');

const root = path.join(__dirname, '..');
const main = fs.readFileSync(path.join(root, 'main.js'), 'utf8');
const farm = readFarmSource();

test('repeated auto restarts are grouped into one Discord summary per burst', () => {
  assert.match(main, /const HELPER_RESTART_WINDOW_MS = 15 \* 60 \* 1000;/);
  assert.match(main, /const HELPER_RESTART_IDLE_MS = 60000;/);
  assert.match(main, /function noteHelperRestart\(slot, data\)/);
  assert.match(main, /function flushHelperRestartNotice\(slot\)/);
  assert.match(main, /MR\.Camp เริ่มใหม่ \$\{batch\.count\} ครั้งใน 15 นาที/);
  assert.match(main, /สาเหตุ: \$\{reasonText\}/);
  assert.match(main, /batch\.timer = setTimeout\(\(\) => flushHelperRestartNotice\(slot\), HELPER_RESTART_IDLE_MS\)/);
  // helper ส่งเฉพาะเหตุการณ์เริ่มใหม่ ไม่ส่ง Discord แยกต่อครั้ง (กันข้อความซ้ำ)
  assert.match(main, /message\.startsWith\('__NIGHTCAMP_HELPER_RESTART__'\)/);
  assert.match(main, /noteHelperRestart\(slot, data\)/);
  assert.match(farm, /__NIGHTCAMP_HELPER_RESTART__/);
  assert.match(farm, /noDiscordNotify: noDiscordNotify \|\| willAutoRestart/);
});

test('MR.Camp Discord notices share one per-slot queue and restart summary timers are cleared', () => {
  assert.match(main, /function sendHelperDiscord\(slot, lines, tag\)/);
  assert.match(main, /slot\.helperDiscordQueue = next;/);
  const flushAt = main.indexOf('function flushHelperRestartNotice');
  const flushBody = main.slice(flushAt, main.indexOf('function noteHelperRestart', flushAt));
  assert.match(flushBody, /sendHelperDiscord\(slot, lines, 'restart notify'\)/);
  assert.doesNotMatch(flushBody, /sendDiscordDM\(/);
  const stopAt = main.indexOf('function maybeNotifyHelperStop');
  const stopBody = main.slice(stopAt, main.indexOf('function maybeNotifyPowerSave', stopAt));
  assert.match(stopBody, /sendHelperDiscord\(slot, lines, 'stop notify'\)/);
  assert.match(stopBody, /cancelHelperRestartNotice\(slot\)/);
  assert.doesNotMatch(stopBody, /sendDiscordDM\(/);
  // ล้าง timer ตอนปิดโปรแกรมและตอนผู้ใช้กดหยุดเอง
  assert.match(main, /function cancelHelperRestartNotice\(slot\)/);
  assert.match(main, /clearTimeout\(batch\.timer\)/);
  const quitAt = main.indexOf("app.on('before-quit'");
  assert.ok(quitAt >= 0, 'expected before-quit handler');
  const quitBody = main.slice(quitAt, quitAt + 1800);
  assert.match(quitBody, /for \(const slot of slots\) cancelHelperRestartNotice\(slot\);/);
});

test('gateway asks for direct message content so DM text commands can arrive', () => {
  assert.match(main, /intents:\s*4608,/);
  assert.match(main, /DIRECT_MESSAGES/);
  assert.match(main, /MESSAGE_CREATE/);
  assert.match(main, /handleDiscordDmMessage/);
});

test('interactions are acknowledged first so slow MR.Camp replies cannot time out', () => {
  assert.match(main, /body: JSON\.stringify\(\{ type: 6 \}\)/);
  assert.match(main, /body: JSON\.stringify\(\{ type: 5, data: \{ flags: 64 \} \}\)/);
  assert.match(main, /messages\/@original/);
});

test('gateway starts on app launch when a bot token exists', () => {
  assert.match(main, /if \(notifyTokenValue\(\)\) startDiscordGateway\(\);/);
});

test('DM commands are accepted only in private DMs from the saved owner id', () => {
  assert.match(main, /channel_type\) !== 1/);
  assert.match(main, /isDiscordOwner\(author\.id\)/);
  assert.match(main, /author\.bot/);
  assert.match(main, /loadNotifyConfig\(\)\.userId/);
});

test('start stop status parse with optional single slot', () => {
  assert.match(main, /DISCORD_REMOTE_ACTIONS = new Set\(\['start', 'stop', 'status'\]\)/);
  assert.match(main, /if \(!Number\.isInteger\(n\) \|\| n < 1 \|\| n > 3\)/);
  assert.match(main, /slot = n - 1/);
});

test('slash remote commands go through the same owneronly path', () => {
  assert.match(main, /\{ name: 'start',[\s\S]{0,120}กดใน DM ของตัวเอง/);
  assert.match(main, /\{ name: 'stop',[\s\S]{0,120}กดใน DM ของตัวเอง/);
  assert.match(main, /\{ name: 'status',[\s\S]{0,120}กดใน DM ของตัวเอง/);
  assert.match(main, /DISCORD_REMOTE_ACTIONS\.has\(name\)/);
  assert.match(main, /isDiscordOwner\(user\.id\)/);
});

test('main dispatches remote commands only to awake MR.Camp slots and waits for replies', () => {
  assert.match(main, /slot\.helperEnabled/);
  assert.match(main, /slot\.sleeping/);
  assert.match(main, /nightcamp-helper:remote-command/);
  assert.match(main, /source: 'discord',\s*requestId, action/);
  assert.match(main, /__NIGHTCAMP_HELPER_REMOTE_RESULT__/);
  assert.match(main, /discordRemotePending/);
});

test('MR.Camp answers start stop status only with discord source and requestId', () => {
  assert.match(farm, /nightcamp-helper:remote-command/);
  assert.match(farm, /payload\.source !== 'discord'/);
  assert.match(farm, /payload\.action === 'status'/);
  assert.match(farm, /payload\.action === 'stop'/);
  assert.match(farm, /payload\.action === 'start'/);
  assert.match(farm, /startButton\.click\(\)/);
  assert.match(farm, /__NIGHTCAMP_HELPER_REMOTE_RESULT__/);
});

test('status fill uses the real telemetry shape and never guesses auto from helperRunning', () => {
  // tabsSnapshot ให้ mapName + tabId ตรงเลขจอ ไม่ใช่ map.name หรือลำดับ fallback
  assert.match(main, /const tab = tabs\.find\(\(t\) => t\.tabId === slot\.index\);/);
  assert.match(main, /if \(!filled\.zone && tab\?\.mapName\) filled\.zone = tab\.mapName;/);
  assert.match(main, /if \(tab\?\.connected && Number\.isFinite\(Number\(tab\.lv\)\)/);
  assert.match(main, /filled\.jobName = String\(tab\.jobName\)/);
  assert.doesNotMatch(main, /tab\?\.map\?\.name/);
  assert.doesNotMatch(main, /filled\.auto = Boolean\(slot\.helperRunning\)/);
});

test('every dm notification goes through the latest-message cleanup', () => {
  assert.match(main, /const sent = await messageResponse\.json\(\);/);
  assert.match(main, /discordRemoteCleanupPrevious\(String\(channel\.id\), String\(sent\.id\)\)/);
});

test('test ticks are written to slots.log when the shop test button is pressed', () => {
  assert.match(farm, /sellMaterials: sellMaterialsToo,/);
  assert.match(farm, /sellEquipGrades,/);
  assert.match(farm, /sellAt: Math\.round\(activeSellAt\(\) \* 100\) \+ '%'/);
  assert.match(main, /__NIGHTCAMP_HELPER_TEST_/);
  assert.match(main, /appendLog\('slots\.log', parts\.join\(' '\)\)/);
  assert.match(main, /ticks=\[/);
});

test('status reply carries running auto zone weight and map selection', () => {
  assert.match(farm, /running: Boolean\(run\)/);
  assert.match(farm, /auto: liveAuto/);
  assert.match(farm, /weightPct:/);
  assert.match(farm, /mapSelected: mapSelect\.value/);
  assert.match(main, /discordRemoteResultLine/);
  assert.match(main, /น้ำหนัก/);
});

test('discord status sends detailed live readings and main shows them without guessing', () => {
  // ตัวช่วยอ่านสดครั้งเดียวต่อค่า ค่าไหนอ่านไม่ได้เป็น null แล้ว main บอกว่าอ่านไม่ได้
  for (const key of ['runSeconds', 'hpPct', 'channel', 'pot1', 'pot2', 'expPct', 'coins', 'openWindows']) {
    assert.match(farm, new RegExp(`${key}:`), `status field ${key}`);
  }
  assert.match(farm, /healthRatio\(\{ hudOnly: true \}\)/);
  assert.match(farm, /currentChannel\(\)/);
  // main แสดงบรรทัดแยก ไม่เติม AUTO จากธงทำงาน และไม่บังคับเลขที่อ่านไม่ได้
  assert.match(main, /AUTO อ่านไม่ได้/);
  assert.match(main, /รันมาแล้ว/);
  assert.match(main, /แชนแนล/);
  assert.match(main, /ยา/);
  assert.match(main, /EXP/);
  assert.match(main, /เหรียญ/);
  assert.match(main, /หน้าต่างเปิด/);
  assert.match(main, /slot\?\.helperMessage/);
  // ไม่โชว์แมพที่เลือกซ้ำกับโซน และไม่โชว์ข้อความล่าสุดที่ซ้ำกับข้อความสถานะในจอ
  assert.match(main, /result\.mapSelected !== result\.zone/);
  assert.match(main, /helperCore !== statusText/);
  assert.match(main, /!statusText\.includes\(helperCore\)/);
  assert.doesNotMatch(main, /filled\.auto = Boolean\(slot\.helperRunning\)/);
});

test('stop notifications tell the owner how to command from dm', () => {
  assert.match(main, /discordRemoteHint/);
  assert.match(main, /กดปุ่มด้านล่างสั่งจอนี้ได้เลย/);
});

test('remote dm replies are tidy and only the latest one stays', () => {
  assert.match(main, /🟢 กำลังทำงาน/);
  assert.match(main, /discordBotSendDmMessage/);
  assert.match(main, /discordRemoteLastMessage/);
  assert.match(main, /discord-remote-state\.json/);
  assert.match(main, /method: 'DELETE'/);
  assert.doesNotMatch(main, /กำลังอ่าน\.\.\./);
});

test('old dm message is captured before the new id overwrites it', () => {
  // บั๊กเดิม: บันทึก ID ใหม่ทับก่อน ตัวลบเห็น previous.messageId === keepMessageId เลยไม่ลบ
  const rememberAt = main.indexOf('function discordRemoteRemember(channelId, messageId)');
  const cleanupAt = main.indexOf('function discordRemoteCleanupPrevious(channelId, keepMessageId)');
  assert.ok(rememberAt > 0 && cleanupAt > 0 && cleanupAt < rememberAt, 'cleanup helper must be defined before remember');
  assert.match(main, /discordRemoteCleanupPrevious\(String\(channelId\), String\(message\.id\)\);\s*discordRemoteRemember\(String\(channelId\), String\(message\.id\)\);/);
  assert.match(main, /discordRemoteCleanupPrevious\(String\(channel\.id\), String\(sent\.id\)\);\s*discordRemoteRemember\(String\(channel\.id\), String\(sent\.id\)\);/);
  assert.match(main, /discord delete old command message failed:/);
});

test('legacy dm command sweep deletes old bot commands once and spares other messages', () => {
  assert.match(main, /discordSweepLegacyCommandMessages/);
  assert.match(main, /void discordSweepLegacyCommandMessages\(\);/);
  assert.match(main, /channels\/\$\{channel\.id\}\/messages\$\{query\}/);
  assert.match(main, /\?limit=100/);
  assert.match(main, /&before=/);
  assert.match(main, /for \(; pages < 4;/);
  assert.match(main, /legacySwept === true/);
  assert.match(main, /discordRemoteLastMessage\.messageId === String\(message\.id\)/);
  assert.match(main, /discord legacy command sweep: deleted=/);
  // ลบเฉพาะข้อความของบอทเองที่มีปุ่ม ncremote หรือหัวข้อ NightCamp เท่านั้น
  assert.match(main, /function isDiscordRemoteCommandMessage\(message\)/);
  assert.match(main, /message\.author\.bot !== true/);
  assert.match(main, /NightCamp Dual/);
  assert.match(main, /ncremote:/);
  // รุ่นแรกไม่มีปุ่มกับหัวข้อ NightCamp: จับเส้นคั่น หัวข้อเริ่ม/หยุด/สถานะ ประโยคปุ่มด้านล่าง MR.Camp หยุด และแถวจอ
  assert.match(main, /──────────────────/);
  assert.match(main, /▶ เริ่ม MR\.Camp/);
  assert.match(main, /กดปุ่มด้านล่างสั่ง/);
  assert.match(main, /MR\.Camp หยุด:/);
  assert.match(main, /🖥️ \*\*จอ/);
});

test('legacy sweep retries deletes on discord rate limit instead of dropping them', () => {
  assert.match(main, /response\.status === 429 && attempt < 3/);
  assert.match(main, /retry_after/);
  assert.match(main, /state\.legacySwept === true && discordLegacySwept/);
  assert.match(main, /discordLegacySwept = true;/);
});

test('dm messages carry pressable start stop status buttons', () => {
  assert.match(main, /DISCORD_REMOTE_BUTTON_PREFIX = 'ncremote:'/);
  assert.match(main, /parseDiscordRemoteButton/);
  assert.match(main, /custom_id: discordRemoteButtonId\('start'/);
  assert.match(main, /components: discordRemoteComponents/);
  assert.match(main, /messageBody\.components = discordRemoteComponents/);
});

test('button presses are owner only and run through the same remote path', () => {
  assert.match(main, /data && data\.type === 3/);
  assert.match(main, /answerDiscordButton/);
  assert.match(main, /isDiscordOwner\(user\.id\)/);
  assert.match(main, /handleDiscordRemoteCommand\(parsed\.action/);
});

test('sleeping slots still answer discord status, start and stop require awake slot', () => {
  const runBody = main.slice(main.indexOf('async function runDiscordRemoteOnSlot'));
  const handleBody = main.slice(main.indexOf('async function handleDiscordRemoteCommand'));
  // status ผ่านจอหลับได้โดยไม่ปลุกจอ: ไม่กรอง sleeping ทิ้งสำหรับ status เท่านั้น
  assert.match(runBody, /if \(slot\.sleeping && action !== 'status'\) return null;/);
  assert.match(handleBody, /\(!slot\.sleeping \|\| action === 'status'\)/);
  // start/stop ยังต้องจอตื่น: ข้อความจอเดียวที่หลับอยู่ยังบอกสาเหตุหลับเฉพาะ start/stop
  assert.match(handleBody, /if \(only\?\.sleeping && only\?\.helperEnabled\) line = `จอ #\$\{onlySlot \+ 1\} หลับอยู่ — ปลุกจอก่อน แล้วสั่งอีกครั้ง`;/);
  assert.match(handleBody, /else if \(only\?\.sleeping\) line = `จอ #\$\{onlySlot \+ 1\} หลับอยู่และไม่ได้เปิด MR\.Camp ไว้`;/);
  // ผล status ของจอหลับต้องบอกว่าหลับ ไม่เดา AUTO จากธงทำงาน
  assert.match(main, /const sleepTag = slot\?\.sleeping \? ' · 💤 จอหลับอยู่' : '';/);
  assert.match(main, /อ่านสถานะจากจอนี้ไม่ได้ในตอนนี้/);
  assert.doesNotMatch(main, /filled\.auto = Boolean\(slot\.helperRunning\)/);
});

test('background throttling is off for MR.Camp except night-mode game AUTO farming', () => {
  const throttleStart = main.indexOf('function setSlotThrottling');
  const throttleBody = main.slice(throttleStart, main.indexOf('function applyThrottling', throttleStart));
  // ยึด helperEnabled ที่เปิดไว้ ไม่พึ่ง helperRunning ชั่วคราวที่มาจากข้อความ running/stopped
  // ข้อยกเว้นเดียว: Night Mode + helperGameAuto (เกม AUTO ฟาร์มอยู่) เท่านั้นที่ throttle ได้
  assert.match(throttleBody, /const nightAutoThrottle = Boolean\(slot\.helperEnabled && slot\.helperGameAuto &&\s*nightState\.active && nightState\.throttle\);/);
  assert.match(throttleBody, /const value = nightAutoThrottle \? true\s*:\s*slot\.helperEnabled \? false\s*:\s*Boolean\(slot\.sleeping \|\| \(nightState\.active && nightState\.throttle\)\);/);
  assert.doesNotMatch(throttleBody, /slot\.helperRunning/);
  // เปิด MR.Camp สำเร็จต้องปลด throttle ทันที ไม่รอข้อความ running
  assert.match(main, /slot\.helperEnabled = true;\s*setSlotThrottling\(slot\);/);
});

test('discord status for three slots fits 1900 without cutting slot name or main status mid-line', () => {
  assert.match(main, /const DISCORD_CONTENT_LIMIT = 1900;/);
  assert.match(main, /function fitDiscordContent\(text\)/);
  // ลำดับตัดบรรทัดไม่สำคัญก่อน: ข้อความล่าสุดซ้ำและข้อความสถานะยาวไปก่อนบรรทัดหลักของจอ
  assert.match(main, /DISCORD_DROP_PREFIXES = \['> 📝', '> 🕒', '> 💬', '> 🪟'/);
  // ทุกจุดส่งข้อความสั่งงานต้องผ่าน fit ไม่ slice กลางบรรทัดอีก
  const sendPoints = main.match(/fitDiscordContent\(/g) || [];
  assert.ok(sendPoints.length >= 5, `fitDiscordContent uses: ${sendPoints.length}`);
  assert.doesNotMatch(main, /String\(text\)\.slice\(0, 1900\)/);
  assert.doesNotMatch(main, /String\(content\)\.slice\(0, 1900\)/);
  // พฤติกรรมจริง: จำลอง 3 จอด้วยฟังก์ชันจริง แล้วตัดแล้วต้องไม่เกินและยังเห็นชื่อจอครบ
  const start = main.indexOf('function shortDiscordDebug');
  const end = main.indexOf('/* ข้อความสั่งงานล่าสุดใน DM:', start);
  const chunk = main.slice(start, end);
  assert.ok(start > 0 && end > start, 'result line chunk found');
  const fn = new Function(`${chunk}; return { discordRemoteResultLine, formatDiscordRemoteReply, fitDiscordContent, shortDiscordDebug };`)();
  const base = {
    ok: true, action: 'status', running: true, runSeconds: 3725, auto: true,
    hpPct: 87, zone: 'Tharnica - North Grasslands Lv45-55', channel: 12,
    pot1: 42, pot2: 39, weightPct: 94, expPct: 63.5, coins: 1234567,
    openWindows: ['shop', 'shopbag', 'store', 'bulk', 'bag', 'equip', 'craft', 'life', 'map', 'chan', 'news', 'auto', 'status', 'premstop', 'extra1', 'extra2', 'extra3', 'extra4', 'extra5', 'extra6', 'extra7', 'extra8'],
    mode: 'farm', mapSelected: 'Tharnica - North Grasslands Lv45-55 (แมพที่เลือกต่างจากโซนปัจจุบัน)', bossTravel: true,
    statusText: 'กำลังฟาร์มที่ Tharnica · ' + 'ข้อความสถานะยาวต่อเนื่องเพื่อจำลองกรณีข้อความล่าสุดยาวที่สุด '.repeat(6),
  };
  const slots = [0, 1, 2].map((index) => ({
    index, sleeping: index === 0, helperMessage: 'กำลังทำงาน · Tharnica',
    throttled: index === 1, cpu: 12.3, ram: 1234,
    helperDebug: `slot${index + 1} MR.Camp debug 12:00:00 stage=warp-camp phase=end ms=1200 result=ok weight=90% throttleNow=${index === 1 ? 'on' : 'off'}`,
  }));
  const full = fn.formatDiscordRemoteReply('status', slots.map((slot) => fn.discordRemoteResultLine(slot, 'status', { ...base })));
  const fitted = fn.fitDiscordContent(full);
  assert.ok(full.length > 1900, `full status should exceed limit, got ${full.length}`);
  assert.ok(fitted.length <= 1900, `fitted status must fit, got ${fitted.length}`);
  for (const n of [1, 2, 3]) assert.ok(fitted.includes(`จอ ${n}`), `slot ${n} name kept`);
  assert.ok(fitted.includes('กำลังทำงาน'), 'main running state kept');
  assert.ok(!fitted.endsWith('> 💬'), 'must not end mid-line on an empty detail marker');
  // แถวเครื่องใต้หัวจอ + log ล่าสุดท้ายจอ ตรงหน้า Night Mode
  const line1 = fn.discordRemoteResultLine(slots[0], 'status', { ...base });
  const line2 = fn.discordRemoteResultLine(slots[1], 'status', { ...base });
  assert.ok(line1.includes('> ⏱️ throttle ปิด · CPU 12.3% · RAM 1,234 MB'), `slot1 machine line: ${line1}`);
  assert.ok(line2.includes('throttle เปิด'), 'slot2 throttled on');
  assert.ok(line1.includes('> 📝 log ล่าสุด: warp camp · จบ · 1.2 วิ · หนัก 90% · throttle ปิด'), `slot1 short log: ${line1}`);
  assert.ok(line2.includes('> 📝 log ล่าสุด: warp camp · จบ · 1.2 วิ · หนัก 90% · throttle เปิด'), `slot2 short log: ${line2}`);
  assert.ok(line1.indexOf('> ⏱️ throttle') < line1.indexOf('🏃'), 'machine line right under slot head');
  assert.ok(line1.indexOf('> 📝 log ล่าสุด') > line1.indexOf('ข้อความล่าสุด'), 'latest log at slot tail');
  assert.ok(!fn.discordRemoteResultLine(slots[0], 'start', { ok: true, message: 'รับคำสั่งแล้ว' }).includes('throttle'), 'start reply unchanged');
});
