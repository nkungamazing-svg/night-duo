'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const SLOT_COUNT = 2;
const DEFAULT_SLOT = Object.freeze({
  enabled: false,
  mode: 'monster-farm',
  currentMapId: '',
  targetMapId: '',
  sellMaterials: true,
  weightPercent: 70,
  autoRepair: false,
  durabilityPercent: 20,
  usePotion: false,
  healthPercent: 50
});

function clampPercent(value, fallback) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.min(100, Math.max(1, Math.round(number))) : fallback;
}

function normalizeConfig(raw) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const image = source.image && typeof source.image === 'object' ? source.image : {};
  return {
    strategy: source.strategy === 'image' ? 'image' : 'dom',
    dryRun: source.dryRun !== false,
    maxSellRunsPerHour: Math.min(60, Math.max(1, Math.round(Number(source.maxSellRunsPerHour) || 6))),
    pollIntervalMs: 1500,
    stepTimeoutMs: 30000,
    repairHook: '',
    image: {
      weightBar: image.weightBar && typeof image.weightBar === 'object'
        ? { rect: image.weightBar.rect, color: image.weightBar.color, tolerance: image.weightBar.tolerance }
        : null
    },
    slots: Array.from({ length: SLOT_COUNT }, (_, index) => {
      const value = source.slots && source.slots[index] ? source.slots[index] : {};
      return {
        ...DEFAULT_SLOT,
        enabled: false,
        mode: 'monster-farm',
        currentMapId: String(value.currentMapId || '').slice(0, 120),
        targetMapId: String(value.targetMapId || value.mapId || '').slice(0, 120),
        sellMaterials: value.sellMaterials === undefined ? DEFAULT_SLOT.sellMaterials : Boolean(value.sellMaterials),
        weightPercent: clampPercent(value.weightPercent, 70),
        autoRepair: Boolean(value.autoRepair),
        durabilityPercent: clampPercent(value.durabilityPercent, 20),
        usePotion: Boolean(value.usePotion),
        healthPercent: clampPercent(value.healthPercent, 50)
      };
    })
  };
}

class GameBridge {
  constructor(manager) {
    this.manager = manager;
  }

  async read(index, strategy = this.manager.config.strategy) {
    const slot = this.manager.slots[index];
    if (!slot || !slot.wc || slot.wc.isDestroyed()) throw new Error('จอเกมไม่พร้อม');
    if (strategy === 'image') {
      const image = await slot.wc.capturePage();
      return { strategy: 'image', image, size: image.getSize() };
    }
    return { strategy: 'dom', page: await this.manager.readDomSnapshot(slot.wc) };
  }

  sendKey(index, keyCode) {
    const slot = this.manager.slots[index];
    if (!slot || !slot.wc || slot.wc.isDestroyed()) throw new Error('จอเกมไม่พร้อม');
    slot.wc.focus();
    slot.wc.sendInputEvent({ type: 'keyDown', keyCode });
    slot.wc.sendInputEvent({ type: 'keyUp', keyCode });
  }
}

class BotManager {
  constructor({ userDataPath, ocrDirectory, loadWikiMaps = async () => [], slots = [], onState = () => {} }) {
    this.userDataPath = userDataPath;
    this.ocrDirectory = ocrDirectory || path.join(__dirname, 'build', 'ocr');
    this.loadWikiMaps = loadWikiMaps;
    this.ocrQueue = Promise.resolve();
    this.configPath = path.join(userDataPath, 'bot-config.json');
    this.mapsPath = path.join(userDataPath, 'maps.json');
    this.logPath = path.join(userDataPath, 'bot-log.txt');
    this.slots = slots;
    this.onState = onState;
    this.config = this.loadConfig();
    this.gameBridge = new GameBridge(this);
    this.maps = this.loadMapsFile();
    this.states = Array.from({ length: SLOT_COUNT }, (_, index) => ({
      index,
      status: 'หยุด',
      message: 'ตัวช่วยปิดอยู่',
      enabled: false,
      dryRun: this.config.dryRun,
      gameKind: 'ยังไม่ได้ตรวจสอบ'
    }));
  }

  loadConfig() {
    try {
      return normalizeConfig(JSON.parse(fs.readFileSync(this.configPath, 'utf8')));
    } catch {
      const config = normalizeConfig({});
      this.saveConfig(config);
      return config;
    }
  }

  saveConfig(config = this.config) {
    fs.mkdirSync(this.userDataPath, { recursive: true });
    fs.writeFileSync(this.configPath, `${JSON.stringify(config, null, 2)}\n`, 'utf8');
  }

  log(index, message) {
    const line = `[${new Date().toISOString()}] [จอ ${index + 1}] ${String(message).replace(/[\r\n\t]/g, ' ').slice(0, 400)}\n`;
    fs.mkdirSync(this.userDataPath, { recursive: true });
    fs.appendFileSync(this.logPath, line, 'utf8');
  }

  snapshot() {
    return {
      dryRun: this.config.dryRun,
      strategy: this.config.strategy,
      maps: this.maps,
      slots: this.states.map((state) => ({ ...state, config: { ...this.config.slots[state.index] } }))
    };
  }

  publish() {
    this.onState(this.snapshot());
  }

  update(index, patch) {
    const slotIndex = Number(index);
    if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex >= SLOT_COUNT) return this.snapshot();
    const current = this.config.slots[slotIndex];
    const next = { ...current };
    for (const key of ['sellMaterials', 'autoRepair', 'usePotion']) {
      if (typeof patch[key] === 'boolean') next[key] = patch[key];
    }
    for (const key of ['weightPercent', 'durabilityPercent', 'healthPercent']) {
      if (patch[key] !== undefined) next[key] = clampPercent(patch[key], current[key]);
    }
    for (const key of ['currentMapId', 'targetMapId']) {
      if (patch[key] !== undefined) next[key] = String(patch[key] || '').slice(0, 120);
    }
    this.config.slots[slotIndex] = next;
    this.saveConfig();
    this.log(slotIndex, 'บันทึกการตั้งค่าตัวช่วยฟาร์ม');
    this.publish();
    return this.snapshot();
  }

  setDryRun(value) {
    this.config.dryRun = Boolean(value);
    this.saveConfig();
    this.states.forEach((state) => { state.dryRun = this.config.dryRun; });
    this.log(0, `ตั้งค่าโหมด ${this.config.dryRun ? 'dry-run' : 'พร้อมทำงานจริงในขั้นถัดไป'}`);
    this.log(1, `ตั้งค่าโหมด ${this.config.dryRun ? 'dry-run' : 'พร้อมทำงานจริงในขั้นถัดไป'}`);
    this.publish();
    return this.snapshot();
  }

  async inspectGame(index) {
    const slot = this.slots[index];
    if (!slot || !slot.wc || slot.wc.isDestroyed() || slot.loading || slot.error) {
      return { ok: false, message: 'จอนี้ยังโหลดเกมไม่เสร็จหรือเกิดข้อผิดพลาด' };
    }
    try {
      const result = await slot.wc.executeJavaScript(`(() => ({ canvasCount: document.querySelectorAll('canvas').length, weightTextFound: (document.body?.innerText || '').includes('น้ำหนัก'), bodyTextLength: (document.body?.innerText || '').length }))()`, false);
      const canvasCount = Math.max(0, Number(result && result.canvasCount) || 0);
      const weightTextFound = Boolean(result && result.weightTextFound);
      const gameKind = canvasCount > 0 && !weightTextFound ? 'พบ Canvas — แนะนำ image' : weightTextFound ? 'อ่านข้อความได้ — แนะนำ dom' : 'ยังระบุไม่ได้ — ต้องตรวจด้วยภาพ';
      if (canvasCount > 0 && !weightTextFound) {
        this.config.strategy = 'image';
        this.saveConfig();
      } else if (weightTextFound) {
        this.config.strategy = 'dom';
        this.saveConfig();
      }
      this.states[index].gameKind = gameKind;
      this.states[index].message = `พบ canvas ${canvasCount} รายการ${weightTextFound ? ' และพบข้อความน้ำหนัก' : ' แต่ไม่พบข้อความน้ำหนัก'}`;
      this.log(index, `ตรวจรูปแบบเกม: ${this.states[index].message}; ${gameKind}`);
      this.publish();
      return { ok: true, canvasCount, weightTextFound, gameKind, message: this.states[index].message };
    } catch {
      this.states[index].gameKind = 'ตรวจไม่ได้';
      this.states[index].message = 'อ่านโครงสร้างหน้าเกมไม่ได้';
      this.log(index, 'ตรวจโครงสร้างเกมไม่สำเร็จ');
      this.publish();
      return { ok: false, message: this.states[index].message };
    }
  }

  loadMapsFile() {
    try {
      const data = JSON.parse(fs.readFileSync(this.mapsPath, 'utf8'));
      return Array.isArray(data.maps) ? data.maps : [];
    } catch {
      return [];
    }
  }

  async readDomSnapshot(wc) {
    const script = `(() => {
      const docs = [];
      const walk = (doc, depth) => {
        if (!doc || depth > 3) return;
        docs.push(doc);
        for (const frame of doc.querySelectorAll('iframe')) {
          try { if (frame.contentDocument) walk(frame.contentDocument, depth + 1); } catch {}
        }
      };
      walk(document, 0);
      const visible = (el) => {
        try { const s = el.ownerDocument.defaultView.getComputedStyle(el); return !!el.getClientRects().length && s.display !== 'none' && s.visibility !== 'hidden' && Number(s.opacity) !== 0; } catch { return false; }
      };
      const clean = (s) => String(s || '').replace(/\\s+/g, ' ').trim();
      const text = docs.map((doc) => clean(doc.body && doc.body.innerText)).filter(Boolean).join(' ');
      const items = [];
      const seen = new Set();
      for (const doc of docs) for (const el of doc.querySelectorAll('[data-map-id], [data-map-name], [role="tab"], [role="option"], option, [class*="map" i] button, [class*="map" i] a, [class*="map" i] [role="button"], [class*="map" i] [role="option"]')) {
        if (!visible(el)) continue;
        const name = clean(el.getAttribute('data-map-name') || el.getAttribute('aria-label') || el.innerText || el.textContent);
        const id = clean(el.getAttribute('data-map-id') || el.value || name);
        if (!name || name.length > 100 || seen.has(id + '|' + name)) continue;
        seen.add(id + '|' + name);
        const classes = String(el.className && el.className.baseVal || el.className || '');
        items.push({ id: id.slice(0, 120), name: name.slice(0, 100), tab: el.getAttribute('role') === 'tab' || /tab/i.test(classes), selected: el.getAttribute('aria-selected') || el.getAttribute('aria-current') || '' });
      }
      const activeTab = items.find((item) => item.tab && /^(true|1)$/i.test(item.selected || ''));
      return { text: text.slice(0, 18000), canvasCount: docs.reduce((n, doc) => n + doc.querySelectorAll('canvas').length, 0), items: items.slice(0, 300), tabs: items.filter((item) => item.tab).map((item) => item.name), activeTab: activeTab ? activeTab.name : '' };
    })()`;
    return wc.executeJavaScript(script, false);
  }

  runLocalOcr(index, imageOverride = null) {
    const job = () => this.runLocalOcrWorker(index, imageOverride);
    const result = this.ocrQueue.then(job, job);
    this.ocrQueue = result.then(() => undefined, () => undefined);
    return result;
  }

  async runLocalOcrWorker(index, imageOverride = null) {
    const slot = this.slots[index];
    const runner = path.join(this.ocrDirectory, 'ocr_runner.py');
    if (!slot || !slot.wc || slot.wc.isDestroyed() || !fs.existsSync(runner)) {
      return { ok: false, message: 'ไม่พบไฟล์ OCR ในเครื่อง' };
    }
    try {
      const image = imageOverride || await slot.wc.capturePage();
      const png = image.toPNG();
      const size = image.getSize();
      if (!png.length || png.length > 32 * 1024 * 1024) {
        return { ok: false, message: 'ภาพเกมมีขนาดเกินกำหนด' };
      }
      return await new Promise((resolve) => {
        const executable = process.env.NIGHTCAMP_PYTHON || 'python';
        let child;
        try {
          child = spawn(executable, ['-X', 'utf8', runner, this.ocrDirectory], {
            windowsHide: true,
            shell: false,
            env: { ...process.env, PYTHONUTF8: '1', PYTHONIOENCODING: 'utf-8' },
            stdio: ['pipe', 'pipe', 'pipe']
          });
        } catch {
          resolve({ ok: false, message: 'เปิดตัวประมวลผล OCR ในเครื่องไม่ได้' });
          return;
        }
        let stdout = '';
        let stderr = '';
        let settled = false;
        const finish = (result) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          resolve(result);
        };
        const timer = setTimeout(() => {
          child.kill();
          finish({ ok: false, message: 'OCR ใช้เวลานานเกินกำหนด' });
        }, 30000);
        child.stdout.setEncoding('utf8');
        child.stderr.setEncoding('utf8');
        child.stdout.on('data', (chunk) => {
          stdout += chunk;
          if (stdout.length > 8 * 1024 * 1024) {
            child.kill();
            finish({ ok: false, message: 'ผล OCR มีขนาดเกินกำหนด' });
          }
        });
        child.stderr.on('data', (chunk) => {
          stderr = (stderr + chunk).slice(-3000);
        });
        child.once('error', (error) => {
          finish({ ok: false, message: error && error.code === 'ENOENT' ? 'ไม่พบ Python ในเครื่อง' : 'เริ่ม OCR ในเครื่องไม่สำเร็จ' });
        });
        child.once('close', (code) => {
          if (settled) return;
          let response = null;
          try { response = JSON.parse(stdout.trim()); } catch {}
          if (code !== 0 || !response || response.error) {
            const missingModule = /ModuleNotFoundError|ImportError/.test(String(response && response.error || stderr));
            finish({ ok: false, message: missingModule ? 'Python ไม่มีไลบรารีที่ OCR ต้องใช้' : 'อ่านภาพด้วย OCR ในเครื่องไม่สำเร็จ' });
            return;
          }
          finish({ ok: true, ...response, size });
        });
        child.stdin.once('error', () => {});
        child.stdin.end(png);
      });
    } catch {
      return { ok: false, message: 'จับภาพเกมเพื่อทำ OCR ไม่สำเร็จ' };
    }
  }

  async loadMaps(index) {
    const state = this.states[index];
    if (!state) return { ok: false, message: 'ไม่พบจอที่เลือก' };
    state.status = 'กำลังโหลดแมพ';
    state.message = 'กำลังอ่านรายชื่อจากข้อมูลวิกิในเครื่อง';
    this.log(index, 'เริ่มโหลดรายชื่อแมพจากข้อมูลวิกิ');
    this.publish();
    try {
      let wikiMaps = await this.loadWikiMaps();
      if (!Array.isArray(wikiMaps)) wikiMaps = [];
      this.maps = wikiMaps
        .filter((map) => map && map.id && map.name)
        .map((map) => ({
          id: String(map.id),
          name: String(map.name).slice(0, 100),
          tab: map.kind === 'dungeon' ? 'ดันเจี้ยน' : 'แผนที่',
          kind: map.kind || 'map',
          level: String(map.level || ''),
          source: 'wiki-cache'
        }));
      if (!this.maps.length) {
        state.status = 'รอ';
        state.message = 'ยังไม่มีรายชื่อแมพในแคชวิกิ ลองเปิดวิกิเกมให้โหลดข้อมูลแล้วกดอีกครั้ง';
        this.log(index, state.message);
        this.publish();
        return { ok: false, message: state.message };
      }
      fs.mkdirSync(this.userDataPath, { recursive: true });
      const tabs = Array.from(new Set(this.maps.map((map) => map.tab)));
      fs.writeFileSync(this.mapsPath, `${JSON.stringify({ savedAt: new Date().toISOString(), source: 'wiki-cache', tabs, maps: this.maps }, null, 2)}\n`, 'utf8');
      state.status = 'รอ';
      state.message = `โหลดรายชื่อแมพ ${this.maps.length} รายการจากวิกิแล้ว`;
      this.log(index, state.message);
      this.publish();
      return { ok: true, count: this.maps.length, message: state.message };
    } catch {
      state.status = 'รอ';
      state.message = 'โหลดรายชื่อแมพจากวิกิไม่ได้ ตรวจว่าข้อมูลวิกิพร้อมแล้วลองอีกครั้ง';
      this.log(index, `อ่านรายชื่อแมพไม่สำเร็จ: ${state.message}`);
      this.publish();
      return { ok: false, message: state.message };
    }
  }

  async readWeight(index) {
    const slot = this.slots[index];
    if (!slot || !slot.wc || slot.wc.isDestroyed() || slot.loading || slot.error) {
      return { ok: false, message: 'จอนี้ยังโหลดเกมไม่เสร็จหรือเกิดข้อผิดพลาด' };
    }
    try {
      const result = (await this.gameBridge.read(index, 'dom')).page;
      const match = result.text.match(/น้ำหนัก\s*[:：]?\s*([\d,.]+)\s*(?:\/|จาก)\s*([\d,.]+)/i) || result.text.match(/น้ำหนัก\s*[:：]?\s*(\d{1,3})\s*%/i);
      if (match) {
        const percent = match[2] ? Math.round((Number(match[1].replace(/,/g, '')) / Number(match[2].replace(/,/g, ''))) * 100) : Number(match[1]);
        if (Number.isFinite(percent) && percent >= 0 && percent <= 100) {
          this.states[index].weightPercent = percent;
          this.states[index].message = `น้ำหนัก ${percent}% (อ่านจากข้อความในเกม)`;
          this.log(index, `อ่านน้ำหนักจาก DOM ได้ ${percent}%`);
          this.publish();
          return { ok: true, percent, message: this.states[index].message };
        }
      }
      const image = this.config.image && this.config.image.weightBar;
      if (image && Array.isArray(image.rect) && Array.isArray(image.color)) {
        const captured = await this.gameBridge.read(index, 'image');
        const percent = this.readWeightFromImage(captured.image, image);
        if (Number.isFinite(percent)) {
          this.states[index].weightPercent = percent;
          this.states[index].message = `น้ำหนักประมาณ ${percent}% (อ่านจากภาพ)`;
          this.log(index, `อ่านน้ำหนักจากภาพได้ประมาณ ${percent}%`);
          this.publish();
          return { ok: true, percent, message: this.states[index].message };
        }
      }
      const ocr = await this.runLocalOcr(index);
      if (ocr.ok) {
        const weightLines = (ocr.lines || []).filter((line) => Number(line.confidence) >= 0.5 && /น้ำหนัก|weight/i.test(String(line.text || '')));
        for (const line of weightLines) {
          const text = String(line.text || '');
          const ratio = text.match(/(?:น้ำหนัก|weight).*?(\d[\d,.]*)\s*(?:\/|จาก)\s*(\d[\d,.]*)/i);
          const percentMatch = text.match(/(?:น้ำหนัก|weight).*?(\d{1,3})\s*%/i);
          const percent = ratio
            ? Math.round((Number(ratio[1].replace(/,/g, '')) / Number(ratio[2].replace(/,/g, ''))) * 100)
            : percentMatch ? Number(percentMatch[1]) : NaN;
          if (Number.isFinite(percent) && percent >= 0 && percent <= 100) {
            this.states[index].weightPercent = percent;
            this.states[index].message = `น้ำหนัก ${percent}% (OpenThai OCR ในเครื่อง)`;
            this.log(index, `อ่านน้ำหนักด้วย OCR ในเครื่องได้ ${percent}%`);
            this.publish();
            return { ok: true, percent, message: this.states[index].message };
          }
        }
      }
      const message = result.canvasCount
        ? `OpenThai OCR ในเครื่องยังไม่พบค่าน้ำหนัก; พบ Canvas ${result.canvasCount} รายการ${this.config.image?.weightBar ? '' : ' หากมีแถบน้ำหนักให้ตั้งค่าพิกัดใน bot-config.json'}`
        : 'ไม่พบข้อความน้ำหนักบนหน้าจอเกม';
      this.states[index].message = message;
      this.log(index, message);
      this.publish();
      return { ok: false, message };
    } catch {
      const message = 'อ่านค่าน้ำหนักจากเกมไม่สำเร็จ';
      this.states[index].message = message;
      this.log(index, message);
      this.publish();
      return { ok: false, message };
    }
  }

  readWeightFromImage(image, imageConfig) {
    const size = image.getSize();
    const [x, y, width, height] = imageConfig.rect.map(Number);
    const [red, green, blue] = imageConfig.color.map(Number);
    if (![x, y, width, height, red, green, blue].every(Number.isFinite) || width <= 0 || height <= 0) return null;
    const left = Math.round(Math.max(0, Math.min(size.width - 1, x * size.width)));
    const top = Math.round(Math.max(0, Math.min(size.height - 1, y * size.height)));
    const barWidth = Math.max(1, Math.min(size.width - left, Math.round(width * size.width)));
    const barHeight = Math.max(1, Math.min(size.height - top, Math.round(height * size.height)));
    const pixels = image.toBitmap();
    const tolerance = Math.max(0, Math.min(80, Number(imageConfig.tolerance) || 24));
    let filledColumns = 0;
    for (let column = 0; column < barWidth; column += 1) {
      let hits = 0;
      for (let row = 0; row < barHeight; row += 1) {
        const offset = ((top + row) * size.width + left + column) * 4;
        const close = Math.abs(pixels[offset] - red) <= tolerance && Math.abs(pixels[offset + 1] - green) <= tolerance && Math.abs(pixels[offset + 2] - blue) <= tolerance;
        if (close) hits += 1;
      }
      if (hits >= Math.max(1, Math.ceil(barHeight * 0.35))) filledColumns += 1;
    }
    return Math.round((filledColumns / barWidth) * 100);
  }

  toggle(index) {
    const slotIndex = Number(index);
    if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex >= SLOT_COUNT) return this.snapshot();
    const state = this.states[slotIndex];
    if (state.enabled) {
      state.enabled = false;
      state.status = 'หยุด';
      state.message = 'หยุดตัวช่วยแล้ว';
      this.config.slots[slotIndex].enabled = false;
      this.log(slotIndex, 'หยุดตัวช่วยฟาร์ม');
    } else {
      state.enabled = true;
      state.status = 'รอ';
      state.message = this.config.dryRun ? 'โหมด dry-run: บันทึกแผนเท่านั้น ยังไม่สั่งเกม' : 'ขั้นที่ 1 ยังไม่สั่งงานเกม';
      this.config.slots[slotIndex].enabled = true;
      this.log(slotIndex, `เริ่มตัวช่วยฟาร์ม (${this.config.dryRun ? 'dry-run' : 'โครงเตรียมพร้อม'}) — ขั้นนี้ยังไม่สั่งงานเกม`);
    }
    this.saveConfig();
    this.publish();
    return this.snapshot();
  }

  emergencyStop() {
    this.states.forEach((state) => {
      state.enabled = false;
      state.status = 'หยุด';
      state.message = 'หยุดฉุกเฉินด้วย F9';
      this.config.slots[state.index].enabled = false;
      this.log(state.index, 'หยุดฉุกเฉินด้วย F9');
    });
    this.saveConfig();
    this.publish();
    return this.snapshot();
  }

  readLog() {
    try {
      return fs.readFileSync(this.logPath, 'utf8').slice(-12000);
    } catch {
      return 'ยังไม่มีรายการบันทึก';
    }
  }
}

module.exports = { BotManager, normalizeConfig };
