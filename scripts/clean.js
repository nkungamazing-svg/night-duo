'use strict';

/*
 * ล้างไฟล์บิลด์เก่าที่ทำให้โฟลเดอร์โปรเจกโตขึ้นเรื่อย ๆ
 *
 * ค่าเริ่มต้น = แสดงรายการที่จะลบ (dry run) ไม่ลบจริง
 *   npm run clean              → ดูว่าจะลบอะไร
 *   npm run clean -- --yes     → ลบจริง โดยเก็บตัวติดตั้งเวอร์ชันล่าสุดไว้ 1 ชุด
 *   npm run clean -- --yes --keep=2
 */

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const GENERATED_DIRS = ['dist', 'dist-final', 'dist-release', 'release-upload'];

const args = process.argv.slice(2);
const apply = args.includes('--yes') || args.includes('-y');
const keepArg = args.find((arg) => arg.startsWith('--keep='));
const keepVersions = Math.max(1, Math.min(20, Number(keepArg ? keepArg.split('=')[1] : 1) || 1));

function compareVersion(a, b) {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < 3; i += 1) {
    if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0);
  }
  return 0;
}

function versionOf(name) {
  const match = String(name).match(/(\d+\.\d+\.\d+)/);
  return match ? match[1] : '';
}

function sizeOf(target) {
  let stat;
  try {
    stat = fs.lstatSync(target);
  } catch {
    return 0;
  }
  if (!stat.isDirectory()) return stat.size;
  let total = 0;
  for (const entry of fs.readdirSync(target, { withFileTypes: true })) {
    total += sizeOf(path.join(target, entry.name));
  }
  return total;
}

function formatSize(bytes) {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${bytes} B`;
}

const targets = [];

if (fs.existsSync(DIST)) {
  const files = fs.readdirSync(DIST);
  const installers = files
    .filter((name) => /\.exe$/i.test(name) && /setup/i.test(name) && versionOf(name))
    .map((name) => ({ name, version: versionOf(name) }));

  const versions = [...new Set(installers.map((entry) => entry.version))].sort(compareVersion);
  const keep = new Set(versions.slice(-keepVersions));

  for (const entry of installers) {
    if (keep.has(entry.version)) continue;
    targets.push(path.join(DIST, entry.name));
    const blockmap = `${entry.name}.blockmap`;
    if (files.includes(blockmap)) targets.push(path.join(DIST, blockmap));
  }

  // โฟลเดอร์ชั่วคราวของ electron-builder (.icon-ico ฯลฯ) สร้างใหม่ได้ทุกครั้ง
  for (const name of files) {
    if (!/^win-(?:unpacked|ia32-unpacked|x64-unpacked|arm64-unpacked)$/i.test(name)) continue;
    targets.push(path.join(DIST, name));
  }
  if (files.includes('.icon-ico')) targets.push(path.join(DIST, '.icon-ico'));
  for (const name of files) {
    if (/^builder-(?:debug|effective-config)\.ya?ml$/i.test(name)) continue;
    if (/\.(?:nsis\.7z|7z)$/i.test(name)) targets.push(path.join(DIST, name));
  }
}

for (const dir of ['dist-final', 'dist-release', 'release-upload']) {
  const full = path.join(ROOT, dir);
  if (fs.existsSync(full)) targets.push(full);
}

const unique = [...new Set(targets)].filter((target) => fs.existsSync(target));
const rows = unique.map((target) => ({
  target,
  size: sizeOf(target),
  label: path.relative(ROOT, target)
}));
const total = rows.reduce((sum, row) => sum + row.size, 0);

console.log(`\nโฟลเดอร์โปรเจกต์: ${ROOT}`);
console.log(`เก็บตัวติดตั้งเวอร์ชันล่าสุดไว้ ${keepVersions} เวอร์ชัน\n`);

if (!rows.length) {
  console.log('ไม่มีไฟล์เก่าที่ต้องลบ');
  process.exit(0);
}

for (const row of rows) {
  console.log(`  ${apply ? 'ลบ' : 'จะลบ'}  ${row.label}  (${formatSize(row.size)})`);
}
console.log(`\nรวม ${rows.length} รายการ · ${formatSize(total)}`);

if (!apply) {
  console.log('\nยังไม่ลบไฟล์ใด ๆ — รันซ้ำด้วย  npm run clean -- --yes  เพื่อลบจริง');
  process.exit(0);
}

for (const row of rows) {
  try {
    fs.rmSync(row.target, { recursive: true, force: true, maxRetries: 3 });
  } catch (error) {
    console.error(`ลบไม่สำเร็จ: ${row.label} — ${error && error.message}`);
    process.exitCode = 1;
  }
}

console.log(`\nลบแล้ว ${formatSize(total)} จากโฟลเดอร์โปรเจกต์`);
