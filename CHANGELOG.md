# Changelog

## 2.0.10
- แก้ Task Manager ในตัวติดตั้ง: เพิ่ม `process-window-preload.js` ที่ขาด ทำให้ปุ่มรีเฟรช/ล้างแคชและการอัปเดตอัตโนมัติทำงาน
- Task Manager ระบุหน้าต่าง Task Manager เอง และคำนวณแถบ RAM จากยอดล่าสุด
- แก้ข้อความที่ทำให้เข้าใจผิด: หลับ/Night Mode ลด CPU/GPU แต่ไม่คืน RAM ต้องปิดจอเพื่อคืนแรม

## 2.0.9
- แก้การ์ด Night Mode แสดง `undefined` ใต้ช่อง `% EXP Lv` / `% EXP Job`

## 2.0.8
- การ์ด Night Mode เพิ่ม `% EXP เลเวลฐาน` และ `% EXP อาชีพ`
- Discord ใน Night Mode ยังแสดงชื่อ + EXP ของจอแรก แม้จอหลับหรือเปิด 2 จอ

## 2.0.7
- Discord Rich Presence เปลี่ยนจาก HP เป็น `% EXP เลเวลฐาน` และ `% EXP อาชีพ`
- รองรับค่า MAX 100% และซ่อนเปอร์เซ็นต์ที่ไม่ได้รับข้อมูลแทนการแสดง 0%

## 2.0.6
- ส่งบิลด์ → ภายนอก เปิด `/lab/#m=` ของ wikimer โดยตรง (เดิมเปิดหน้าแรกวิกิ)
- ติดชื่อบิลด์ตามจอ (`· จอ 1`, `· จอ 2`) เพื่อให้แล็บแยก A/B และไม่ทับกัน

## 2.0.5
- เทเลเมทรีแสดงชื่อสกิล/รูนภาษาไทยพร้อมไอคอนจากวิกิทางการ (bundle ไว้ในแอป)
- เพิ่มป้ายประเภทสกิล (ใช้งาน/พาสซีฟ, กายภาพ/เวท, ธาตุ) และค้นหาชื่อไทยได้
- แปลแท็บ/KPI/การ์ดเศรษฐกิจ/ปาร์ตี้/บันทึกการต่อสู้เป็นภาษาไทย ลดศัพท์แบบแดชบอร์ดหุ้น

## 2.0.4
- เปลี่ยนเทเลเมทรีเป็น snapshot แบบ realtime เบา (Hero/HP/Map/Channel) ไม่คำนวณ KPI/DPS/EXP/เงิน
- ไม่ auto-stop 5 นาทีเมื่อ RP หรือ Night Mode เปิด
- Night Mode card ใช้ snapshot แทน slotStats

## 2.0.3
- แก้ Ctrl+D: Wiki Lookup ทำงานในเกม (DOM capture ใน preload) และไม่หลุดไปเป็นการเดินขวา
- เพิ่ม CSP ให้ help/slot header/telemetry panel; ตรวจ index จาก renderer; เขียน config แบบ atomic; log process-level errors
- เพิ่ม CI Windows, กล่องต้อนรับ/มีอะไรใหม่, ปุ่มบันทึกข้อมูลวินิจฉัย
- เพิ่ม PRODUCT.md, DESIGN.md, CHANGELOG.md, LICENSE, AGENTS.md (กฎอัปเวอร์ชันทุกครั้ง)
- เทสต์ 47 ตัว รวม presence/theme/atomic/telemetry host และ engine

## 2.0.2
- ธีมสีเปลี่ยนทั้งหน้าจอ: แท็บ หัวข้อ ป้าย และขอบ ใช้ `--gold` ตามธีม (เดิมเปลี่ยนแค่ accent)
- เทเลเมทรีเปิดอัตโนมัติแบบอ่านอย่างเดียวเมื่อเข้าเกม (ถ้าไม่ได้ปิด Rich Presence) และไม่ถูก idle-stop
- หน้าคู่มือดึงเลขเวอร์ชันจาก `app.getVersion()`; เพิ่มปุ่มบันทึกข้อมูลวินิจฉัย
- เพิ่มการ์ดต้อนรับครั้งแรกและ "มีอะไรใหม่" เมื่อเวอร์ชันเปลี่ยน
- ปรับปรุงความทนทาน: เขียน config แบบ atomic, ตรวจ index ที่รับจาก renderer, log process-level errors
- เพิ่ม CSP ให้ help/slot header/telemetry panel และ CI รันเทสต์บน Windows
- เพิ่มเทสต์ธีม, presence, atomic writes, telemetry host และ engine (47 เทสต์)

## 2.0.1
- เพิ่มปุ่มเปิดเทเลเมทรีต่อจอในการ์ด Night Mode โดยไม่ต้องเปิดแผงเทเลเมทรี

## 2.0.0
- Discord Rich Presence: Hero/HP/Map/จำนวนจอ, ไอคอนสถานะกลางคืน/หลับ
- สถิติเทเลเมทรีต่อจอใน Night Mode และธีมสี 5 แบบ
- คู่มือการใช้งานใหม่, MR.Camp ปิดเป็นค่าเริ่มต้น
