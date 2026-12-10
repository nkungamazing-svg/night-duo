'use strict';
/* Copyright (c) 2026 Androidmodthai. All rights reserved. */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const main = fs.readFileSync(path.join(root, 'main.js'), 'utf8');
const farm = fs.readFileSync(path.join(root, 'helper', 'farm.js'), 'utf8');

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
  assert.match(main, /if \(tab\?\.mapName\) filled\.zone = tab\.mapName;/);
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
  assert.match(farm, /sellAt: Math\.round\(sellAt \* 100\) \+ '%'/);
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
