'use strict';

/**
 * Night Mode test / benchmark
 *
 * วัด CPU, RAM และตรวจว่าเกมยังออนไลน์ ไม่มีการรีโหลด และ WebContents เดิมยังอยู่
 * ระหว่างเปรียบเทียบ "ก่อนเปิด Night Mode" กับ "หลังเปิด Night Mode"
 *
 * วิธีใช้ (ต้องเปิดแอปด้วย --remote-debugging-port ก่อน):
 *   npx electron . --user-data-dir=.night-test --remote-debugging-port=9333
 *   node tools/night-mode-test.js --baseline=10 --night=60
 *
 * ตัวเลือก:
 *   --port=9333        พอร์ต CDP
 *   --baseline=10      นาทีที่วัดตอนยังไม่เปิด Night Mode
 *   --night=60         นาทีที่วัดตอนเปิด Night Mode (แนะนำ 60 ตามโจทย์)
 *   --interval=15      วินาทีต่อการเก็บตัวอย่าง
 *   --csv=night-mode-report.csv
 *   --no-toggle        ไม่สั่งเปิด Night Mode เอง (ผู้ใช้กดเอง)
 */

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const http = require('node:http');

function arg(name, fallback) {
  const prefix = `--${name}=`;
  const found = process.argv.find((value) => value.startsWith(prefix));
  return found ? found.slice(prefix.length) : fallback;
}

const PORT = Number(arg('port', '9333'));
const BASELINE_MIN = Number(arg('baseline', '10'));
const NIGHT_MIN = Number(arg('night', '60'));
const INTERVAL_SEC = Math.max(5, Number(arg('interval', '15')));
const CSV_PATH = path.resolve(arg('csv', 'night-mode-report.csv'));
const TOGGLE = !process.argv.includes('--no-toggle');
const GAME_HOST = 'play.nightcamp.app';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function getJson(url) {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => {
      let body = '';
      res.on('data', (chunk) => { body += chunk; });
      res.on('end', () => {
        try { resolve(JSON.parse(body)); } catch (error) { reject(error); }
      });
    }).on('error', reject);
  });
}

function ps(script) {
  return execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {
    encoding: 'utf8',
    windowsHide: true,
    maxBuffer: 4 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'ignore']
  });
}

/** CPU time (ms) + working set ของทุก process ของแอปElectron ที่กำลังรันอยู่ */
function readProcessSample() {
  const raw = ps(
    "Get-CimInstance Win32_Process -Filter \"Name='electron.exe'\" | " +
    'Select-Object ProcessId,ParentProcessId,WorkingSetSize,KernelModeTime,UserModeTime | ' +
    'ConvertTo-Json -Compress'
  ).trim();
  if (!raw) return { cpuMs: 0, ramMb: 0, processes: 0 };
  const list = raw.startsWith('[') ? JSON.parse(raw) : [JSON.parse(raw)];
  let cpuMs = 0;
  let ramMb = 0;
  for (const item of list) {
    cpuMs += (Number(item.KernelModeTime) + Number(item.UserModeTime)) / 10000;
    ramMb += Number(item.WorkingSetSize) / (1024 * 1024);
  }
  return { cpuMs, ramMb, processes: list.length };
}

function readTemperatureC() {
  try {
    const raw = ps(
      'Get-CimInstance -Namespace root/wmi -ClassName MSAcpi_ThermalZoneTemperature -ErrorAction Stop | ' +
      'Select-Object -ExpandProperty CurrentTemperature'
    ).trim();
    if (!raw) return '';
    const values = raw.split(/\r?\n/).filter(Boolean)
      .map((value) => Math.round((Number(value) / 10 - 273.15) * 10) / 10)
      .filter((value) => Number.isFinite(value));
    return values.length ? Math.max(...values) : '';
  } catch {
    return '';
  }
}

function cdpEvaluate(wsUrl, expression) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    const timer = setTimeout(() => {
      try { ws.close(); } catch { /* ignore */ }
      reject(new Error('CDP timeout'));
    }, 8000);
    ws.addEventListener('open', () => {
      ws.send(JSON.stringify({
        id: 1,
        method: 'Runtime.evaluate',
        params: { expression, returnByValue: true, awaitPromise: true }
      }));
    });
    ws.addEventListener('message', (event) => {
      const message = JSON.parse(event.data);
      if (message.id !== 1) return;
      clearTimeout(timer);
      ws.close();
      resolve(message.result && message.result.result ? message.result.result.value : null);
    });
    ws.addEventListener('error', (error) => {
      clearTimeout(timer);
      reject(error);
    });
  });
}

async function listTargets() {
  try {
    return await getJson(`http://127.0.0.1:${PORT}/json/list`);
  } catch {
    return [];
  }
}

async function gameProbe() {
  // เฉพาะ page จริง (service worker ขึ้น ๆ ลง ๆ ไม่นับเป็น WebContents เกม)
  const targets = (await listTargets()).filter((target) => target.type === 'page' && String(target.url).includes(GAME_HOST));
  const games = [];
  for (const target of targets) {
    let info = null;
    try {
      info = await cdpEvaluate(target.webSocketDebuggerUrl, `JSON.stringify({
        url: location.href,
        origin: performance.timeOrigin,
        visibility: document.visibilityState,
        online: navigator.onLine
      })`);
    } catch {
      info = null;
    }
    let parsed = null;
    try { parsed = info ? JSON.parse(info) : null; } catch { parsed = null; }
    games.push({
      id: target.id,
      url: parsed ? parsed.url : target.url,
      timeOrigin: parsed ? parsed.origin : null,
      visibility: parsed ? parsed.visibility : 'unknown',
      online: parsed ? parsed.online : null,
      reachable: Boolean(parsed)
    });
  }
  return games;
}

async function toggleNightMode(active) {
  const targets = await listTargets();
  const page = targets.find((target) => target.type === 'page' && /NightCamp Dual/.test(target.title || ''));
  if (!page) return { ok: false, reason: 'ไม่พบหน้าต่างหลักของแอป (ต้องเปิดด้วย --remote-debugging-port)' };
  const result = await cdpEvaluate(page.webSocketDebuggerUrl, `(() => {
    if (!window.api || typeof window.api.setNightMode !== 'function') return 'no-api';
    window.api.setNightMode(${active ? 'true' : 'false'});
    return 'ok';
  })()`);
  await sleep(1500);
  const bodyClass = await cdpEvaluate(page.webSocketDebuggerUrl, 'document.body.classList.contains("night-mode")');
  const slotsDisplay = await cdpEvaluate(page.webSocketDebuggerUrl, 'getComputedStyle(document.getElementById("slots")).display');
  const panelHidden = await cdpEvaluate(page.webSocketDebuggerUrl, 'document.getElementById("night-panel").hidden');
  const uiOk = active ? (slotsDisplay === 'none' && panelHidden === false) : (slotsDisplay !== 'none' && panelHidden === true);
  return { ok: result === 'ok' && bodyClass === active && uiOk, reason: String(result), bodyClass, slotsDisplay, panelHidden };
}

function cpuPercent(cpuMsDelta, elapsedMs) {
  const cores = Math.max(1, os.cpus().length);
  return Math.round((cpuMsDelta / elapsedMs / cores) * 1000) / 10;
}

function summarize(rows, phase) {
  const slice = rows.filter((row) => row.phase === phase);
  if (!slice.length) return null;
  const cpu = slice.reduce((sum, row) => sum + (Number(row.cpuPct) || 0), 0) / slice.length;
  const ram = slice.reduce((sum, row) => sum + (Number(row.ramMb) || 0), 0) / slice.length;
  const tempValues = slice.map((row) => Number(row.tempC)).filter((value) => Number.isFinite(value) && value > 0);
  const temp = tempValues.length ? tempValues.reduce((a, b) => a + b, 0) / tempValues.length : null;
  const minRam = Math.min(...slice.map((row) => Number(row.ramMb) || 0));
  const maxRam = Math.max(...slice.map((row) => Number(row.ramMb) || 0));
  return { samples: slice.length, cpu, ram, minRam, maxRam, temp };
}

function fmt(value, digits = 1, suffix = '') {
  return value == null ? '–' : `${value.toFixed(digits)}${suffix}`;
}

async function collect(phase, minutes, rows, state) {
  const totalMs = minutes * 60 * 1000;
  const started = Date.now();
  while (Date.now() - started < totalMs) {
    const before = readProcessSample();
    const games = await gameProbe();
    await sleep(INTERVAL_SEC * 1000);
    const after = readProcessSample();
    const elapsed = INTERVAL_SEC * 1000;
    const row = {
      phase,
      at: new Date().toISOString(),
      cpuPct: cpuPercent(Math.max(0, after.cpuMs - before.cpuMs), elapsed),
      ramMb: Math.round(after.ramMb),
      processes: after.processes,
      tempC: readTemperatureC(),
      gameCount: games.filter((game) => game.reachable).length,
      online: games.filter((game) => game.online).length,
      visibility: games.map((game) => game.visibility).join('/') || '-',
      urls: games.map((game) => game.url).join(' | '),
      timeOrigins: games.map((game) => String(game.timeOrigin)).join(' | '),
      targetIds: games.map((game) => game.id).join(' | ')
    };
    rows.push(row);
    for (const game of games) {
      if (game.timeOrigin != null) state.timeOrigins.set(game.id, game.timeOrigin);
      state.seenTargets.add(game.id);
    }
    const elapsedMin = Math.round((Date.now() - started) / 6000) / 10;
    console.log(
      `[${phase}] ${elapsedMin}/${minutes} นาที · CPU ${row.cpuPct}% · RAM ${row.ramMb} MB · ` +
      `เกม ${row.online}/${row.gameCount} ออนไลน์ · visible=${row.visibility} · ${row.tempC || '–'}°C`
    );
  }
}

(async () => {
  console.log(`Night Mode test · baseline ${BASELINE_MIN} นาที → night ${NIGHT_MIN} นาที · sample ทุก ${INTERVAL_SEC}s`);
  const rows = [];
  const state = { timeOrigins: new Map(), seenTargets: new Set() };

  const baselineGames = await gameProbe();
  if (!baselineGames.length) {
    console.error('ไม่พบหน้าเกมผ่าน CDP — เปิดแอปด้วย --remote-debugging-port ก่อน');
    process.exitCode = 1;
    return;
  }
  for (const game of baselineGames) if (game.timeOrigin != null) state.timeOrigins.set(game.id, game.timeOrigin);

  await collect('baseline', BASELINE_MIN, rows, state);

  if (TOGGLE) {
    const toggled = await toggleNightMode(true);
    console.log(`เปิด Night Mode: ${toggled.ok ? 'สำเร็จ' : `ไม่สำเร็จ (${toggled.reason})`}`);
    if (!toggled.ok) process.exitCode = 1;
  }

  await collect('night', NIGHT_MIN, rows, state);

  const after = await gameProbe();
  const navigated = after.filter((game) => state.timeOrigins.has(game.id) && Number(game.timeOrigin) !== Number(state.timeOrigins.get(game.id)));
  const missing = [...state.seenTargets].filter((id) => !after.some((game) => game.id === id));
  const offline = after.filter((game) => game.reachable && game.online === false);

  const csv = [
    'phase,at,cpu_pct,total_ram_mb,processes,temp_c,games,online,visibility,urls,time_origins,target_ids',
    ...rows.map((row) => [
      row.phase, row.at, row.cpuPct, row.ramMb, row.processes, row.tempC, row.gameCount, row.online,
      row.visibility,
      `"${row.urls.replace(/"/g, '""')}"`,
      `"${row.timeOrigins}"`,
      `"${row.targetIds}"`
    ].join(','))
  ].join('\n');
  fs.writeFileSync(CSV_PATH, `${csv}\n`, 'utf8');

  const baseline = summarize(rows, 'baseline');
  const night = summarize(rows, 'night');
  console.log('\n=== สรุป ===');
  if (baseline) {
    console.log(`ก่อน Night Mode : CPU ${fmt(baseline.cpu, 1, '%')} · RAM ${fmt(baseline.ram, 0, ' MB')} (${baseline.minRam}-${baseline.maxRam}) · ${fmt(baseline.temp, 1, '°C')}`);
  }
  if (night) {
    console.log(`ระหว่าง Night Mode: CPU ${fmt(night.cpu, 1, '%')} · RAM ${fmt(night.ram, 0, ' MB')} (${night.minRam}-${night.maxRam}) · ${fmt(night.temp, 1, '°C')}`);
  }
  if (baseline && night && baseline.cpu > 0) {
    console.log(`ต่างกัน: CPU ${fmt(((night.cpu - baseline.cpu) / baseline.cpu) * 100, 1, '%')} · RAM ${fmt(((night.ram - baseline.ram) / baseline.ram) * 100, 1, '%')}`);
  }
  console.log(`หน้าเกมที่นำทาง/รีโหลดเองระหว่างทดสอบ: ${navigated.length ? `${navigated.length} จอ (ดู timeOrigin ใน CSV)` : 'ไม่พบ'}`);
  console.log(`WebContents เกมที่หายไปตอนจบ: ${missing.length ? `${missing.length} รายการ` : 'ไม่พบ'} (ปัจจุบัน ${after.length} หน้า)`);
  console.log(`เกมออฟไลน์ตอนจบ: ${offline.length ? `${offline.length} จอ` : 'ไม่พบ'}`);
  console.log(`ไฟล์ผลลัพธ์: ${CSV_PATH}`);
})().catch((error) => {
  console.error('ทดสอบไม่สำเร็จ:', error && error.message ? error.message : error);
  process.exitCode = 1;
});
