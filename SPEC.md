# NightCamp Dual — SPEC.md (โปรเจกต์นี้สำหรับส่งมอบ/ต่อทีม)

เอกสารนี้สรุปโครงสร้างและกฎของ NightCamp Dual ปัจจุบัน ใช้ให้คนอื่นหรือ AI อื่นเข้าใจโปรเจกต์ได้โดยไม่ต้องอ่านทุกไฟล์ จากโค้ดที่มีอยู่ ณ เวลาที่เขียน

- เวอร์ชันล่าสุดใน repo: **3.0.2**
- หน้าเข้าสู่ระบบใหญ่: `https://play.nightcamp.app/`
- แพลตฟอร์มเป้าหมาย: **Windows 10/11 x64**, Electron **45** (ดู `package.json`)
- ชื่อแอปในตัวติดตั้ง: **NightCamp Dual**
- ชื่อ Rich Presence ใน Discord: **MarshmallowCamp**

---

## 1) จุดประสงค์โครงการ

NightCamp Dual คือแอปเดสก์ท็อปสำหรับเปิดเกม NightCamp พร้อมกันได้สูงสุด 3 จอ โดยแต่ละจอเป็น Chromium Session แยกกัน (ล็อกอิน/cookie/localStorage ต่างคนต่างได้)

รอบการตั้งใจหลัก:
- เปิด/สลับจอเกมหลายจอโดยไม่รีโหลดจออื่น
- ลดภาระเมื่อไม่ต้องดูจอผ่าน Sleep / Night Mode (เกมยังรันไล่ต่อ)
- แสดงสถานะต่อจอ: RAM, การเชื่อมต่อ, สถานะตัวช่วย, สถิติจากเทเลเมทรี
- แสดงสถานะใน Discord (Rich Presence) แบบมีหลายจอ
- มีเทเลเมทรีอ่านอย่างเดียว, วิกิ/แล็บในแอป, สมุดราคาตลาดอ่านอย่างเดียว, คู่มือในแอป
- มีตัวช่วยอัตโนมัติ **MR.Camp** ที่ปิดเป็นค่าเริ่มต้นทุกครั้ง และใช้งานได้ต่อเมื่อผู้ใช้กดเปิด则แล้วยอมรับ dialog

ขอบเขตที่ไม่ทำ:
- ไม่ดักแพ็กเก็ต, ไม่แก้ memory, ไม่แก้ไฟล์เกม
- ไม่มีระบบคลาวด์, ไม่มี sync ข้ามเครื่อง, ไม่มี backend ของตัวเอง
- เทเลเมทรีเป็นอ่านอย่างเดียวและเปิดเก็บอัตโนมัติเพื่อ Rich Presence เท่านั้น

---

## 2) สถาปัตยกรรมโดยรวม

แอปประกอบด้วย 3 ชั้นหลัก:

1. **Main process (`main.js`)**
   - สร้างและจัดการจอเกมได้สูงสุด 3 จอ, แต่ละจอใช้ session แยก
   - จัดการธีม, Night Mode, power save, snapshot/capture, logging
   - จัดการ IPC ไป-มาแผงเทเลเมทรีและเครื่องมืออื่น
   - ประสาน Discord Rich Presence
   - ควบคุม protocol `nightcamp://` สำหรับ assets ของตัวช่วย

2. **ตัวช่วยในจอเกม (ธรรมชาติของส่วนขยาย Chrome ที่ถูกยัดเข้ามา)**
   - `helper-bridge.js` ทำหน้าที่แทน Chrome extension ของตัวช่วย
   - ฉีดสคริปต์ 2 ระดับลงจอเกม:
     - **main world**: ไฟล์ที่ต้องแตะ `window.NC` ของเกม (เช่น `farm-spot-page.js`, `farm-loot-page.js`, `farm-exp-page.js`, `camp-page.js`, `farm-build-page.js`)
     - **isolated world**: ตัวช่วยฟาร์ม/ขุดแร่ส่วนใหญ่ (รายการใน `ISOLATED_FILES` ของ `helper-bridge.js`)
   - ฉีดผ่านจุด `dom-ready` และ `did-navigate-in-page` ของจอเกม
   - ให้ฟังก์ชันสลับ Night Mode flag, ปิด snapshot (ใน build ที่ปล่อยจริง), และถอดตัวช่วย

3. **ส่วนขยายช่วยเล่น (MR.Camp) ในชั้นจอเกม**
   - จัดเป็น content script ชุดเดียวกับที่ manifest ของส่วนขยายกำหนด
   - รันบน `https://play.nightcamp.app/*` ยกเว้น path `/wiki/`
   - มีทั้ง main world content script (`camp-shield.js` รัน document_start) และ isolated content script ส่วนใหญ่รัน document_idle
   - web_accessible_resources สำหรับโลโก้, license page, เสียง

ส่วนที่ไม่ใช่จอเกม:
- แผงเทเลเมทรี (`telemetry/`) ทำงานเป็นแผง/หน้าต่างในแอป, เชื่อมต่อผ่าน IPC กับ host ฝั่ง main
- เครื่องมืออื่น (wiki, planner, manual, pricebook, lab) เป็นหน้าต่าง/วิวในแอป
- help.html อยู่ในแอป, อ่านได้ครบจากภายใน

---

## 3) ฟีเจอร์หลักและหน้าที่

### 3.1) จอเกมหลายจอ
- สร้างได้สูงสุด 3 จอ
- เริ่มที่ 1 จอ, เพิ่มจอได้ทีหลัง
- แต่ละจอใช้ partition session ของตัวเอง (`persist:slot1`, `persist:slot2`, ...)
- แต่ละจอมี header ของตัวเอง (`slot-header.html`) และเมนูแต่ละจอ
- จัดการสถานะต่อจอ: โหลด, หลับ, 밤/หลับ, RAM, ล่ม, ตัวช่วยเปิด/ปิด, กำลังทำงาน

### 3.2) Night Mode / Sleep
- Sleep: ถอด View ของจอนั้นออก, ปิดเสียงจอนั้น, เกมยังรันต่อ
- Night Mode: ถอด View ทุกจอ, ปิดเสียงทุกจอ, เกมยังรันต่อ, Discord icon เปลี่ยน
- Night Mode มี OCR สแกนหน้าจอโหมดประหยัดพลังงานของเกม้ได้ (ไม่บังคับ, สามารถปิดได้)
- มีการจัดการ throttling ของ WebContents เพื่อไม่ให้ตัวช่วยพังตอน Night Mode + MR.Camp เปิด

### 3.3) เทเลเมทรี
- อ่านจากเกมผ่าน hook ที่ฉีดในจอเกม
- host (`telemetry/host.js`) ทำงานเป็น middle/management ฝั่ง main
- รวบรวม batch, ส่งสรุปไปที่แผง, เก็บ saved runs, จัดการ boss-only mode
- แผง (`telemetry/panel.html/.js`) เป็นแผงหนาแน่นมาก: DPS, EXP, เศรษฐกิจ, บอส, ปาร์ตี้, เตือน, แล็บ, แมพ Lv, ฟาร์ม/Summary 7 วัน
- แล็บในเทเลเมทรีดึงบิลด์จากเกมได้, จำลอง, เปรียบเทียบ, ส่งเข้า lab ภายนอกได้

### 3.4) MR.Camp (ตัวช่วยอัตโนมัติ)
- ปิดเป็นค่าเริ่มต้นทุกครั้ง
- ใช้งานได้ก็ต่อเมื่อกดเปิดชัดเจนแล้วยอมรับ dialog
- ทำงานโดยฉีด script เข้าจอเกมแล้วกด/อ่าน UI ในเกม
- ครอบคลุมงานหลายอย่าง เช่น:
  - ฟาร์มมอน, วาร์ปไปแมพ, เดินกลับค่าย
  - ขาย/ฝาก/ซ่อม/ซื้อยา/กินยา, จัดการกระเป๋า and ร้าน
  - ขุดแร่ (mining) มี catalog, vision, spots, การจดจำจุด
  - หนีบอสตอนฟาร์ม, แมพสำรองหนีบอส, ค้นหาแมพสำหรับหนีบอส
  - เควส, อาชีพเสริม, loot/ประวัติ
- มีการตั้งค่าจำนวนมากภายในแผง MR.Camp
- มี farm state บันทึก/กู้คืนผ่านไฟล์ `farm-state.json` ใน userData

### 3.5) Map เลเวล / แมพแนะนำ
- มีหน้า Map Lv ใน telemetry: แท็บแนะนำแมพตามเลเวล/ธาตุ, คะแนน, วงฟาร์ม, รูปมอน, ข้อมูลตัวละคร
- มีการคำนวณ/รีเฟรช EXP แมพตามเลเวลและ catalog จากเกม
- แยก EXP จริงจากค่าประมาณชัดเจน

### 3.6) แมพสำรองหนีบอส + แมพฟาร์ม
- มีระบบแมพสำรองสำหรับหนีบอส, รองรับหลายชั้น/ดันเจี้ยนลึก, ค้นหาได้
- มีการจดจำแมพฟาร์มปัจจุบันต่อจอ
- ไปแมพจาก telemetry:
  - ถ้า MR.Camp เปิด: วาร์ป/เดินทางไปแมพ, บันทึกเป็นแมพฟาร์ม, เริ่มฟาร์มต่อ
  - ถ้า MR.Camp ปิด: เปิดหน้าต่างแผนที่ในเกมอย่างเดียว
- เกณฑ์ "วาร์ปเมื่อทำได้" ส่งผลต่อการเดินทาง; ถ้าไม่ติ๊กจะมีข้อความแจ้งและเดินไปแทน

### 3.7) Discord
- Rich Presence แสดงสถานะเกมหลายจอ, ชื่อ/เลเวล, EXP, จำนวนจอ, สถานะ night/sleep
- DM แจ้งเตือนได้เมื่อตั้งค่า Discord User ID + Bot Token
- เตือนบอสที่เลือกติดตามรายตัว, boss-only mode เมื่อปิดเทเลเมทรีเต็ม

### 3.8) สมุดราคาตลาด
- อ่านอย่างเดียว, ดึงจากเกมเอง, ค้นหาไอเทมได้ทั้งเกม, เฝ้าราคาได้
- แสดงรูปไอเทม, วิกิในตัว, กราฟ, ของฉัน, ดีล

### 3.9) Wiki / แล็บ / เครื่องมืออื่น
- วิกิในแอป, planner, manual, แล็บบิลด์, pricebook, help
- จัดการเปิด/ปิดเป็น tool views ในแอปได้

---

## 4) การต่อเข้ากับเกม

เกมเป้าหมายรันคือ `https://play.nightcamp.app/`

เกมอยู่ในรูปแบบ web app บน Chromium, นั่นคือ:
- ตัวช่วยต่อเข้าเกมด้วยการฉีด script ลงหน้าเกมใน Chromium session นั้น, ไม่ใช่ connection ภายนอก
- การอ่านค่าส่วนใหญ่ทำผ่าน DOM + `window.NC` ของเกม
- ตัวช่วยถูกแยกโลกการทำงาน (isolated world) เพื่อไม่ให้ปะปนกับ main world ของเกม

จุดสำคัญสำหรับคนที่จะต่อ expansión/แก้:
- main world content script เข้าถึง `window.NC` ได้โดยตรง
- isolated world content script ทำงานแยกต่างหาก, ติดต่อกับ main world ผ่าน event/ interface ที่ออกแบบไว้
- ตัวช่วยรันอิเวนต์ `nightcamp-helper:*` เพื่อส่ง/รับข้อความระหว่าง worlds
- มีการอ่านค่าเกมแบบ realtime ผ่าน hook ที่ฉีดโดย telemetry host + main world helpers

ส่วนที่ควรระวังมาก:
- อย่า inject theme CSS เข้าหน้าเกม
- execution เข้าเกมจำกัดไว้เฉพาะ telemetry hook, focus-hook listener, และการเปิดแผนที่บอสจากผู้ใช้คลิกชัดเจนในแผง
- config writes ต้องใช้ `lib/atomic.js` (`writeJsonAtomic`) ไม่เขียน raw `writeFileSync`

---

## 5) โครงสร้างโค้ดสำคัญ

### 5.1) ไฟล์ระดับบน (root)
- `main.js` — main process หลัก, สร้างจอ, ธีม, Night Mode, IPC, Discord RP, protocol, logging
- `index.html` — UI หลักแอป
- `renderer.js` — renderer ของหน้าหลัก
- `preload.js` — preload ของหน้าหลัก
- `styles.css` — CSS แอปหลัก
- `bot.js` — BotManager / GameBridge สำหรับ Bot UI/ตรรกะหนึ่งชั้น (OCR, แมพวิกิ, น้ำหนัก, การตั้งค่า)
- `bot-config.json` — config ของ bot (dryRun, slots, strategy, image weightBar, ...)
- `helper-bridge.js` — สะพานยัด content script ลงจอเกม, protocol `nightcamp://`, shim chrome runtime
- `discord-rich-presence.js` — Discord Rich Presence side
- `wiki-data.js` / `wiki.js` / `wiki.html` / `wiki.css` / `wiki-preload.js` — วิกิในแอป
- `pricebook.*` — สมุดราคาตลาด
- `tool-*.html/js/preload` — header/content ของ tool
- `slot-header.*` — header แต่ละจอ
- `process-window-preload.js` — preload หน้าต่างกระบวนการ
- `help.html` / `help-preload.js` — คู่มือในแอป
- `LICENSE` — MIT

### 5.2) โฟลเดอร์ `helper/`
- `manifest.json` — manifest ของส่วนขยาย MR.Camp (ใช้เป็นฐานในการยัด script)
- `farm.js` — ตรรกะฟาร์มหลัก
- `farm-travel.js` — วาร์ป, โหลดแคตตาล็อกแมพ, ขอวาร์ปไปแมพบอส, แมพสำรองหนีบอส, แมพฟาร์ม
- `farm-exp-page.js` — หน้า main world สำหรับอ่านสูตร %EXP จากเกม
- `farm-spot-page.js` — หน้า main world สำหรับอ่านค่า spot
- `farm-build-page.js` — อ่านบิลด์จากเกม
- `camp-shield.js` — main world shield สำหรับกดคีย์
- `camp-page.js` — หน้า camp/main world
- `farm-run.js`, `farm-loop.js`, `farm-maps.js`, `farm-shop.js`, `farm-potions.js`, `farm-quest.js`, `farm-history.js`, `farm-mining-mode.js`, `farm-data.js`, `farm-loot-page.js`, `farm-mining-mode.js`
- `mining.*` — ขุดแร่
- `thai-patterns.js` — รูปแบบข้อความไทย
- `license-gate.js`, `license.html`, `license.css` — หน้าลิเซนส์/gate ของตัวช่วย
- `status-*.webp`, `head-*.png/webp` — รูปที่ใช้ในแผง
- `farm-stopped-th.wav` — เสียง
- `nightcamp-logo.png`

### 5.3) โฟลเดอร์ `telemetry/`
- `host.js` — host ฝั่ง main จัดการ engine, capture, boss-only, saved runs, farm state, auto start
- `main-hook.js` — hook source ที่ฉีดลงจอเกม (main world) สำหรับเทเลเมทรี
- `lab-hook.js` — hook สำหรับ lab measurement
- `game-preload.js` — preload ของจอเกมสำหรับเทเลเมทรี
- `panel.html`, `panel.js`, `panel-preload.js`, `panel-shim.js`, `panel.css` — แผงเทเลเมทรี
- `assets/` — รูปที่ใช้ในแผง (m/, ฯลฯ)
- `lib/` — engine และไลบรารีแผง: catalog, map-farm-calc, boss-art, boss-details, boss-relics, boss-watch, lab-*, wiki-items, monster-art, monster-images, wiki-map-*, ฯลฯ
- `test-engine.mjs` — test engine side
- `NOTICE.md` — notice ของส่วนเทเลเมทรี

### 5.4) โฟลเดอร์ `lib/`
- `atomic.js` — writeJsonAtomic / writeFileAtomic
- `theme.js` — ธีม
- `presence.js` — Discord presence helpers
- `logger.js` — logging
- `night-power.js` — night power config parse
- `shared-credentials.js` — โหลด token/ocr key จาก safeStorage
- `urls.js` — ตรวจ URL
- `build-export.js` — label build code
- `urls.js`

### 5.5) โฟลเดอร์ `test/`
- เทสต์จำนวนมากครอบคลุม farm travel, boss travel, boss escape, catalog, map exp, telemetry host/farm, timeline/scenario ต่าง ๆ, UI, alert channels, lab, ฯลฯ
- รัน検査ทั้งหมดด้วย `npm test`

### 5.6) โฟลเดอร์ `build/`
- `icon.png`, `installerSidebar.bmp/.png`, รูป helper (helper-log.png, helper-map.png, helper-slime.png)
- `ocr/` — OCR resources (ใน extraResources)

---

## 6) การรันและติดตั้ง

- เริ่มพัฒนา: `npm install` แล้ว `npm start` (เปิด Electron จากโปรเจกต์)
- รันเทสต์: `npm test` หรือ `npm run check`
- สร้าง installer: `npm run build` / `npm run build:installer` (nsis) หรือ `npm run build:portable`
- ล้างไฟล์เก่าใน dist (เก็บตัวติดตั้งล่าสุด): `npm run clean` (dry) หรือ `npm run clean -- --yes`
- build+publish GitHub release: `GH_TOKEN=... npm run publish:release`
- แจ้ง Discord: `npm run announce`

สภาพแวดล้อมที่คาด:
- Node + npm, Electron 45, electron-builder 26, electron-updater 6
- Windows 10/11 x64
- Python + OCR module เตรียมไว้ถ้าใช้ OCR ในเครื่อง (OCR runner อยู่ที่ `build/ocr/ocr_runner.py`)

คาดการณ์จาก `package.json`:
- dependencies: `electron-updater ^6.8.11`
- devDependencies: `electron ^45.5.0`, `electron-builder ^26.18.0`

---

## 7) การตั้งค่าและ config

- ธีมเก็บที่ `userData/theme.json` บันทึกด้วย `writeJsonAtomic`
- Night power config อยู่ที่ `userData/night-power.json`
- bot config อยู่ที่ `userData/bot-config.json` (ดู `bot.js` และ `bot-config.json` ใน repo)
- maps cache อยู่ที่ `userData/maps.json`
- farm state อยู่ที่ `userData/farm-state.json` (host เก็บ/โหลด)
- saved runs อยู่ที่ `userData/telemetry-runs.json`
- credential (Discord token, OCR key) เก็บใน safeStorage ของ Electron, ไม่อยู่ในไฟล์ธรรมดา
- Discord webhook URL ไม่ควรฝังในโค้ดที่แจกจ่ายจริง; ใน repo มี `.discord-webhook` สำหรับใช้ภายในสภาพแวดล้อมนี้เท่านั้น (ไม่ commit เข้า repo)

กฎการเขียน config:
- ใช้ `lib/atomic.js` (`writeJsonAtomic`) เสมอสำหรับไฟล์ config
- ไม่เขียน config ด้วย `writeFileSync` ตรง ๆ

---

## 8) ข้อบังคับ/กฎสำคัญ (project instructions สรุป)

- ไม่ bump version ทุกครั้ง, ทำทีละ batch / เมื่อผู้ใช้ขอ release
- เวลาบump ต้องอัป `package.json`, `package-lock.json`, `README.md`, `help.html`, `CHANGELOG.md` พร้อมกัน และรัน `npm test` (มี `test/versions.test.js` ตรวจสอบความสอดคล้อง)
- Release notes, CHANGELOG, README ต้องสอดคล้องกันจริง, เขียนเป็นไทย, เน้นสิ่งที่ผู้ใช้เห็น
- ไม่ build/publish/announce เว้นผู้ใช้ขอชัดเจน; เมื่อขอ "อัพลง git" ให้ทำครบ: bump, commit, push, build, publish GitHub release, announce Discord
- ไม่ inject theme CSS เข้าหน้าเกม; เทเลเมทรีฉีดเข้าเกมเป็น read-only
- เทเลเมทรีเปิดอัตโนมัติได้เฉพาะเพื่อ Rich Presence และต้องเป็น read-only
- Config writes ใช้ `lib/atomic.js` เท่านั้น
- `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, CSP ทุกหน้าแอป, `openExternal` ใช้กับ http(s) เท่านั้น
- คง bridge names/IDs ใน `helper/farm.js` และตำแหน่ง panel (`positionPanel()`/`panelLeft`/`panelTop`) ไม่เปลี่ยน
- รักษา tests ให้เขียว; เพิ่มเทสต์เมื่อแก้ logic ที่อาจ regress
- ล้างไฟล์เก่าใน dist ด้วย `npm run clean -- --yes` เมื่อフォルダ์ใหญ่; ไม่ลบ `node_modules` ด้วยวิธีนั้น

สิ่งที่ไม่ commit เข้า repo (ตาม `.gitignore` และกฎโครงการ):
- `node_modules/`, `dist/`, ไฟล์ log, `.discord-webhook`, `.discord-announce-channel`, `notify-shared.json`, `ocr-shared.json`, `__pycache__/`, `*.pyc`, `.t/`, `.cloud-attachments/`, `.tmp-*`

---

## 9) MR.Camp ในโครงการนี้คืออะไร

MR.Camp คือตัวช่วยอัตโนมัติฝั่งผู้ใช้ (bot ช่วยเล่น) ที่ทำงานโดยฉีด script เข้าหน้าเกมแล้วอ่าน UI + กดปุ่มแทนผู้เล่น

พฤติกรรมระดับสูง:
- ปิดไว้ตอนเริ่มโปรแกรมเสมอ
- ผู้ใช้กดเปิดแล้วยอมรับ dialog ก่อนจึงทำงาน
- ทำงานด้วยสคริปต์ที่ฉีดผ่าน helper bridge
- ทำงานในขอบเขตเกมนั้น: เดิน, วาร์ป, ฟาร์ม, ซ่อม, ซื้อยา/กินยา, ขาย/ฝาก, เควส, ขุดแร่, หนีบอส ฯลฯ
- แจ้งเตือน/สถานะผ่าน UI แผง, toast, Discord (ถ้าตั้งค่า), และข้อความในเกมบางจุด

สิ่งที่ไม่ใช่ MR.Camp:
- เทเลเมทรีไม่ใช่ MR.Camp; เทเลเมทรีอ่านอย่างเดียว
- Rich Presence ไม่ใช่ MR.Camp
- สมุดราคาตลาดไม่ใช่ MR.Camp

ความเสี่ยง:
- การใช้ MR.Camp อาจผิดเงื่อนไขเกมและเสี่ยงบัญชีถูกแบน
- ผู้พัฒนาไม่รับผิดชอบผลจาก MR.Camp

---

## 10) สิ่งที่ควรระวังก่อนส่งให้ AI อื่น

- ไม่ส่ง `node_modules/`, `dist/`, `.git/` (ถ้าไม่ต้องการ history)
- ลบหรือระมัดระวัง `.discord-webhook` เพราะมี webhook URL จริง; ควรลบก่อนส่งหรือแทนที่ด้วย placeholder
- ถ้าจะรันบนเครื่องอื่น ต้อง `npm install` ใหม่; ตรวจสอบว่า OCR ถ้าใช้จริงมี Python + module ที่จำเป็นหรือไม่
- path เกมเป้าหมายคือ web app `https://play.nightcamp.app/`; ถ้ามีการเปลี่ยนโดเมน/โครงสร้างเกม ตัวช่วยอาจต้องปรับ
- credential จริง (Discord token/OCR key) อยู่ใน safeStorage ของเครื่อง ไม่ได้อยู่ในไฟล์ repo
- บางไฟล์ใหญ่ใน repo (เช่น test, panel) อาจต้องเปิดดู section-specific มากกว่าอ่านทั้งไฟล์ถ้าเครื่องอ่านจำกัด

---

## 11) สรุปโครงงานสำหรับคนใหม่

- NightCamp Dual = Electron app เปิดเกม NightCamp หลายจอ + เครื่องมือรอบนอก + ตัวช่วย MR.Camp
- เกมเป้าหมายคือ web app `https://play.nightcamp.app/`
- ตัวช่วยฉีด script ลงจอเกม โดยแยก main world / isolated world
- เทเลเมทรีอ่านอย่างเดียว, ตัวช่วยเปิดได้แต่ผู้ใช้ยอมรับก่อน
- config/opération เก็บใน userData, ใช้ atomic write
- โปรเจกต์นี้เน้น low RAM / low background cost / ใช้งานค้างคืน / อ่านอย่างเดียวเทเลเมทรี / opt-in automation
- เวอร์ชันล่าสุด 3.0.2; release flow ทำเมื่อผู้ใช้ขอเท่านั้น

ส่วนที่ควรเติมก่อนส่งมอบจริง (ถ้ามี):
- ชื่อ/กระบวนการเป้าหมายที่แน่นอน (ในที่นี้คือ web app, ไม่ใช่ exe บนเครื่อง)
- นิยาม MR.Camp ที่ชัดเจนสำหรับทีม/ผู้รับ (ว่าเปิด/ปิดอย่างไร, ทำงานในช่วงไหน, ความเสี่ยง)
- ค่า config เริ่มต้นที่ควรใช้บนเครื่องใหม่/เครื่องทดสอบ
- ข้อมูล OCR: ใช้ออนไลน์หรือในเครื่อง, ต้องการ Python/Module อะไรบ้าง
- ข้อคิดเห็นจากผู้ใช้ปัจจุบันเกี่ยวกับจุดที่ยัง limits/ควรถียรต่อ
