# NightCamp Dual v2.0.4 (MarshmallowCamp)

โปรแกรมเดสก์ท็อป Windows สำหรับเปิดเกม **NightCamp** พร้อมกันสูงสุด 3 จอ
แต่ละจอแยก Session จริง ล็อกอินคนละไอดีได้ พร้อม Night Mode, ตัววัด RAM, วิกิ,
ระบบอัปเดต และตัวช่วยเล่น **MR.Camp**

สร้างด้วย **Electron + Node.js + HTML/CSS/JavaScript**

> Discord Rich Presence ใช้ชื่อ **MarshmallowCamp** ส่วนชื่อติดตั้งยังเป็น NightCamp Dual
> เพื่อให้ผู้ใช้เดิมอัปเดตต่อเนื่องได้

---

## ความโปร่งใสและความเสี่ยง (อ่านก่อนใช้)

- โปรเจกต์นี้เป็นโปรเจกต์ส่วนตัว **ไม่เป็นทางการและไม่เกี่ยวข้องกับเจ้าของเกม**
- โหมดปกติของแอปเป็นเพียงตัวเปิดหน้าเว็บเกมหลายจอ (แยก Chromium Session)
  ไม่ดักแพ็กเก็ต ไม่แก้ memory และไม่แก้ไฟล์เกม
- **MR.Camp เป็นตัวช่วยอัตโนมัติ** ที่ฉีดสคริปต์เข้าไปในหน้าเกมเพื่ออ่าน UI และกดปุ่มแทนผู้เล่น
  (เดิน/วาร์ป/ฟาร์ม/ซ่อม/ซื้อยา/เควส/ขุดแร่) การใช้งานอาจผิดเงื่อนไขของเกมและ **ทำให้บัญชีถูกแบน**
- MR.Camp **ปิดเป็นค่าเริ่มต้นทุกครั้งที่เปิดโปรแกรม** ไม่จำสถานะเปิดจากรอบก่อน
  จะทำงานก็ต่อเมื่อผู้ใช้กดปุ่ม MC แล้วยอมรับคำเตือนใน dialog เท่านั้น
  ปุ่มค่าเริ่มต้นของ dialog คือ **“ยกเลิก”** และการปิด MC จะ reload เกมเพื่อถอดสคริปต์ออก
- ผู้พัฒนาแอปไม่รับผิดชอบต่อการถูกแบน ความเสียหาย หรือผลกระทบใด ๆ จาก MR.Camp
- ไม่มี token หรือ API key ฝังอยู่ในตัวติดตั้งที่แจกจ่าย ผู้ใช้ต้องใส่ credentials ของตัวเอง
- ถ้าเปิด OCR ออนไลน์ ภาพจอเกมจะถูกส่งไปยัง `api.opentyphoon.ai` ตามที่อธิบายในหน้า Night Mode
  ค่าเริ่มต้นใช้ OCR ในเครื่อง (ออฟไลน์)
- ข้อมูลล็อกอินเก็บใน Chromium profile บนเครื่องผู้ใช้ ไม่ได้ส่งไปที่อื่น

---

## ฟีเจอร์ใน v2.0.4

### ใหม่ใน v2.0.4
- **Telemetry snapshot (realtime)**: เก็บเฉพาะ Hero/HP/Map/Channel แบบ realtime ไม่คำนวณ KPI/DPS/EXP/เงิน และไม่ auto-stop 5 นาทีเมื่อ RP หรือ Night Mode เปิด
- **Night Mode card**: ใช้ snapshot แทน slotStats (เบาลง)

## ฟีเจอร์ใน v2.0.3

### ใหม่ใน v2.0.3
- **แก้ Ctrl+D**: Wiki Lookup เปิดได้จากในเกม และเกมไม่รับ D ไปเดินขวาอีก (ดักที่ DOM capture + `before-input-event`)
- **Security**: เพิ่ม CSP ให้ help/slot header/telemetry panel, ตรวจ index จาก renderer ทุก IPC, เขียน config แบบ atomic
- **ทดสอบ/CI**: GitHub Actions รัน syntax + 45 เทสต์บน Windows ทุก push/PR; เพิ่มเทสต์ presence/theme/atomic/telemetry host และ engine
- **ผู้ใช้ใหม่**: กล่องต้อนรับ 3 ขั้น, “มีอะไรใหม่” เมื่อเวอร์ชันเปลี่ยน, ปุ่มบันทึกข้อมูลวินิจฉัยในคู่มือ
- **เอกสาร**: `PRODUCT.md`, `DESIGN.md`, `CHANGELOG.md`, `LICENSE` และ `AGENTS.md` (กฎอัปเวอร์ชันทุกครั้ง)

## ฟีเจอร์ใน v2.0.2

### ใหม่ใน v2.0.2
- **เทเลเมทรีเปิดอัตโนมัติ** เมื่อหน้าเกมพร้อม (ถ้าไม่ได้ปิด Rich Presence) — Discord แสดง Hero/HP/Map ได้ทันทีโดยไม่ต้องกดเปิดเอง
- ธีมสีเปลี่ยนสีทั้งหน้าจอ: แท็บ, หัวข้อ, ป้ายชื่อ, hover, ขอบ ใช้สีตามธีม (เดิมเปลี่ยนแค่สี accent)
- เทเลเมทรีที่เปิดอัตโนมัติจะไม่ถูกหยุดเมื่อไม่มีแผงเทเลเมทรีเปิดอยู่

## ฟีเจอร์ใน v2.0.0

### ใหม่ใน v2.0.0
- **Discord Rich Presence**: แสดง Hero (ชื่อ, Lv, job), HP, Map และจำนวนจอ ใน Discord status
- HP emoji ตามระดับ (❤️/🧡/🩸/💀) และแสดง JobLv แทน JobName
- ไอคอนสถานะสลับทันทีเมื่อเข้า/ออก Night Mode และโหมดหลับ
- เปิด/ปิด Rich Presence ได้จากหน้า Help (ตั้งค่าการเชื่อมต่อ)
- ชุดรูป `nc_test_logo` / `status_playing` / `status_sleep` / `status_nightmode` (อัปโหลดใน Discord Developer Portal)
- เลขเวอร์ชันใน presence ดึงจาก `app.getVersion()` — ไม่ต้องแก้โค้ดเมื่อขึ้นเวอร์ชัน
- **ธีมสี**: เลือกได้ 5 สี (ม่วง/ฟ้า/เขียว/ชมพู/ส้ม) จากเมนู "ธีมสี" — จำค่าไว้ใน `theme.json` และมีผลกับแถบหัวจอ + UI หลัก
- MR.Camp ปิดเป็นค่าเริ่มต้น ต้องยอมรับความเสี่ยงใน dialog ก่อนเปิด

## ฟีเจอร์ใน v1.9.5

### ใหม่ใน v1.9.5
- เพิ่มระบบ **แท็บ Workspace** (จอเกม + เครื่องมือ) พร้อมลากเรียงลำดับ (drag reorder)
- แยก **หลับ (sleep)** vs **ปิด (close)** ชัดเจน: หลับ = ปลุกได้จากแท็บ, ปิด = เปิดใหม่
- ปุ่ม ☾ บนแท็บจอเกม + สถานะจุด (เขียว=ตื่น, น้ำเงิน=หลับ, ม่วง=เครื่องมือ)
- คลิกแท็บ = นำจอนั้น/เครื่องมือมาบนสุด (ไม่ซ่อน, ไม่ทับจออื่น)
- แท็บเครื่องมือปิดได้จากทุกหน้า (telemetry/help ด้วย)
- Empty state ปรับเป็น 3 ปุ่มต่อจอ สะท้อนสถานะ (เปิด/ปลุก/เปิดแล้ว)
- Help page อัปเดตข้อมูล + UI modern (glassmorphism)
- Night Mode panel ปรับ UI ใหม่ (gradient, hover, spacing)
- Toast เร็วขึ้น, แก้หน้าว่างโผล่เมื่อหลับ

## ฟีเจอร์ใน v1.9.4

### ใหม่ใน v1.9.4
- เพิ่มแผง **เทเลเมทรี** (DPS, EXP, สกิล/รูน, ธาตุ, เศรษฐกิจ) แบบอ่านอย่างเดียว
- รวมปุ่มเครื่องมือบนแถบบนเป็นเมนูเดียว: วิกิเกม · จำลองบิ้ว · เทเลเมทรี · คู่มือ
- MR.Camp: แท็บเครื่องมือ/ทดสอบ, ยุบเข้าขอบจออัตโนมัติ และแสดงสถานะล่าสุด
- Night Mode แสดงเฉพาะการ์ดที่ใช้งานจริง (OCR หรือ MR.Camp) ไม่มีการ์ดข้อมูลว่าง
- จัดหน้า “คู่มือการใช้งาน” ใหม่ โดยยกการตั้งค่าการเชื่อมต่อขึ้นบนสุด

### จอเกมหลายจอ
- สูงสุด 3 จอในหน้าต่างเดียว แยก `persist:slot1` / `persist:slot2` / `persist:slot3`
- สร้างเฉพาะจอที่ผู้ใช้เปิดจริง (เริ่มที่จอแรก) เพื่อลด RAM/GPU บนเครื่องสเปกต่ำ
- โหมดแบ่งครึ่ง, เต็มจอ, อิสระ, ลาก/ย่อ/ขยาย และ Snap ชิดขอบ
- เปลี่ยนชื่อจอได้ด้วยการคลิกที่ชื่อ
- ปุ่มบนแถบหัวจอ: ซ่อน (หลับ) / ขยายเต็ม / ปิด

### Night Mode แบบมินิมอล
- ซ่อนแถบเครื่องมือทั้งแถบ (วิกิ/บิ้ว/คู่มือ/ชิปจอ) เหลือ **การ์ดสรุปกลางจอ**
- การ์ดปรับความกว้างตามจำนวนจอที่เปิด (1 จอ 560px, 2 จอ 820px, 3 จอ 1040px)
- ยังเข้าถึงการตั้งค่า Discord/OCR ได้ผ่านแถบ **“ตั้งค่า”** ที่พับไว้
- ไม่ reload เกมและไม่ตัด WebSocket/Session เดิม

### MR.Camp (ปิดค่าเริ่มต้น)
- รองรับเกมภาษาไทย: ค่ายกลางป่า, ชื่อยา, ปุ่มซ่อม, สถานะแผนที่, ข้อความเควส, ปุ่มเดินทาง
- เปิด/ปิดแยกต่อจอ พร้อมประวัติสถานะและคำเตือนความเสี่ยงแบน
- แพตเทิร์นข้อความไทย/อังกฤษที่ใช้ร่วมกันอยู่ใน `helper/thai-patterns.js` และมีเทสต์กำกับ

### ระบบอื่น ๆ
- RAM แบบเรียลไทม์ต่อจอ + เตือนหลายระดับ
- OCR อ่านหน้าจอโหมดประหยัดพลังงาน (ในเครื่อง หรือออนไลน์ถ้าผู้ใช้เปิด)
- แจ้งเตือน Discord DM เมื่อสถานะ AUTO ไม่ใช่ “กำลังฟาร์ม”
- Wiki Lookup (`Ctrl+D`), วิกิ, จำลองบิ้ว, คู่มือการใช้งาน
- ระบบอัปเดตผ่าน GitHub Releases
- Watchdog กู้จออัตโนมัติ, กันหน้าจอดับ, กู้จอหลังเครื่องตื่นจาก sleep
- Tray, ไทม์ไลน์เหตุการณ์, log 5 ไฟล์ใน `%APPDATA%\NightCamp Dual\logs`

---

## โครงสร้างไฟล์

```text
nightcamp-dual/
├─ main.js                    กระบวนการหลัก: จอ/เกม, Night Mode, tray, updater
├─ lib/
│  ├─ logger.js               เขียน/หมุน log
│  ├─ night-power.js          parser OCR โหมดประหยัดพลังงาน (ทดสอบได้)
│  ├─ shared-credentials.js   อ่าน token/key จาก environment เฉพาะเครื่องผู้พัฒนา
│  └─ urls.js                 ตรวจ URL/โดเมนที่อนุญาต (ทดสอบได้)
├─ helper/
│  ├─ thai-patterns.js        แพตเทิร์นข้อความไทย/อังกฤษของ MR.Camp
│  ├─ farm.js                 ตรรกะ MR.Camp
│  └─ ...                     mining, license, farm page hooks
├─ test/                      เทสต์ด้วย node:test
├─ tools/night-mode-test.js   สคริปต์วัด CPU/RAM ของ Night Mode
├─ renderer.js / index.html / styles.css
├─ preload.js / slot-header.html / tool-*.html
├─ wiki.html / wiki.css / wiki.js / wiki-data.js
├─ bot.js / discord-presence.js
└─ package.json
```

---

## ติดตั้งสำหรับผู้ใช้ทั่วไป

1. เปิด [GitHub Releases](https://github.com/nkungamazing-svg/night-duo/releases)
2. ดาวน์โหลดตัวติดตั้งเวอร์ชันล่าสุด (ชื่อไฟล์ `NightCamp-Dual-Setup-x.y.z.exe`)
3. ดับเบิลคลิกและเลือกโฟลเดอร์ติดตั้ง
4. เปิดแอปจาก Desktop หรือ Start Menu

แอปยังไม่ได้เซ็นโค้ด Windows จึงอาจขึ้น SmartScreen ครั้งแรก:
กด **More info → Run anyway**

เมื่อมีเวอร์ชันใหม่ แอปที่ติดตั้งจะตรวจและแจ้งเตือนให้อัปเดตเอง

---

## พัฒนาและทดสอบ

```bash
npm install
npm start
npm test
```

- `npm test` รันเทสต์ `node:test` 45 ตัว: parser/แพตเทิร์นไทย, เวอร์ชัน, ธีม, atomic config, presence และ telemetry engine
- CI: `.github/workflows/test.yml` รัน syntax check + `npm test` บน Windows ทุก push/PR
- เอกสารออกแบบ: `PRODUCT.md` (บริบท/ผู้ใช้/ขอบเขต) และ `DESIGN.md` (โทเคน/คอมโพเนนต์/a11y)
- ประวัติเวอร์ชันแบบละเอียดอยู่ใน `CHANGELOG.md`
- หน้า Help มีปุ่ม **บันทึกข้อมูลวินิจฉัย (JSON)** รวมเวอร์ชัน/การตั้งค่า/ท้าย log โดยไม่มี token
- ครั้งแรกที่เปิดจะมีกล่องต้อนรับ 3 ขั้น และเมื่อเวอร์ชันเปลี่ยนจะแสดง "มีอะไรใหม่" (native dialog อยู่เหนือจอเกม)
- โหมด `npm start` จะไม่ตรวจอัปเดตจริง ( updater ทำงานเฉพาะตัวที่ติดตั้งแล้ว )
- วัดผล Night Mode:

```bash
npx electron . --user-data-dir=.night-test --remote-debugging-port=9333
node tools/night-mode-test.js --baseline=10 --night=60 --interval=15
```

---

## Build และปล่อย Release

```bash
npm run build:installer
```

ได้ไฟล์ใน `dist/` เช่น `NightCamp Dual Setup 2.0.3.exe` และ `latest.yml`

ถ้าต้องการ build + อัปโหลด GitHub Release ในคำสั่งเดียว:

```bash
set GH_TOKEN=โทเค็นของคุณ
npm run publish:release
```

หมายเหตุ:
- `latest.yml` ต้องชี้ชื่อไฟล์เดียวกับ asset ที่อัปโหลด (electron-builder เปลี่ยนช่องว่างเป็น `-`)
- ก่อน bump เวอร์ชัน ให้แก้ `package.json` และ `package-lock.json` ให้ตรงกัน แล้วรัน `npm test`
  (มีเทสต์ตรวจเวอร์ชันและตรวจว่า installer ไม่มีไฟล์ secret)
- ตัวติดตั้งที่ build แล้วควรตรวจว่าไม่มี `notify-shared.json` / `ocr-shared.json` อยู่ข้างใน

---

## ความลับและ Credentials

- **ห้ามใส่ token หรือ API key ลงในไฟล์ที่ถูกบรรจุใน installer**
- ระหว่างพัฒนาเครื่องตัวเองเท่านั้น ใช้ environment variable:
  - `NIGHTCAMP_BOT_TOKEN` — Discord bot token สำหรับทดสอบ DM
  - `NIGHTCAMP_OCR_KEY` — API key ของ Typhoon OCR
- ผู้ใช้ปลายทางใส่ Discord User ID / token / API key ของตัวเองผ่านหน้า Night Mode
  (เก็บใน `%APPDATA%\NightCamp Dual` และเข้ารหัสด้วย `safeStorage` เมื่อเป็น key)
- ถ้าเคยแจกตัวติดตั้งรุ่นเก่าที่มี token ฝังอยู่ ให้ **rotate token นั้นทันที**
- `notify-shared.json` และ `ocr-shared.json` อยู่ใน `.gitignore` และไม่ถูก build เข้า installer แล้ว

---

## Night Mode ทำงานอะไรบ้าง

| | โหมดหลับ (Sleep) | Night Mode |
| --- | --- | --- |
| ขอบเขต | ทีละจอ | ทั้งแอป |
| ภาพเกม | ถอด View ของจอนั้น | ถอด View ของทุกจอ |
| เสียง | ปิดเสียงจอนั้น | ปิดเสียงทุกจอ |
| UI แอป | ยังเห็นแถบหัวจอ | ซ่อน topbar เหลือการ์ดสรุปกลางจอ |
| เกม/Session | ทำงานต่อ ไม่ reload | ทำงานต่อ ไม่ reload |

ทั้งสองโหมดไม่แตะ WebContents ของเกม จึงไม่ตัด WebSocket และ Session แยกกันเหมือนเดิม

---

## แก้ปัญหาเบื้องต้น

- **เกมโหลดไม่ขึ้น** — ใช้ปุ่ม “ลองใหม่” หรือ “เปิดในเบราว์เซอร์” ในการ์ด error
- **จอดำหลังออก Night Mode** — แอปจะติด View กลับและสั่งวาดเฟรมใหม่ให้อัตโนมัติ
- **อัปเดตไม่ขึ้น** — ตรวจว่า Release มี `latest.yml`, `.exe` และ `.blockmap` ครบ
- **MR.Camp ไม่อ่านข้อความไทย** — ตรวจว่าเกมเป็นภาษาไทยและปุ่มอยู่ในหน้าจอจริง
  แล้วดูประวัติในแผง MR.Camp

---

## ลิขสิทธิ์

โค้ดหลักของ NightCamp Dual เป็นโปรเจกต์ส่วนตัว ชื่อเกม โลโก้ และทรัพย์สินอื่น ๆ
เป็นลิขสิทธิ์ของเจ้าของเกม โฟลเดอร์ `helper/` มีเงื่อนไขลิขสิทธิ์ของตัวเอง
(ดูหัวไฟล์และ `LICENSE.txt`)
