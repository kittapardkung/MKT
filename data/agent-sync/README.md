# Agent sync data (SCOUT / SUSAN / ADS / ALMANAC / TIKTOK)

> **พ.ย. 2569:** ยกเลิก agent COMPASS + SPARK แล้ว — งานกลยุทธ์และคลัง Hook ย้ายไปรวมที่ **SUSAN**
> (นักกลยุทธ์การตลาดออนไลน์) ไฟล์เดียว `susan.json` · ไม่ต้องอ่าน Artifact ของ COMPASS/SPARK อีก

ไฟล์ในโฟลเดอร์นี้คือ snapshot ข้อมูลที่ดึงมาจาก Artifact ของทีม 4-agent workflow
(เรดาร์คู่แข่ง, กลยุทธ์การตลาด, คลัง Hook วิดีโอ, แผนคอนเทนต์) เพื่อ sync เข้า Supabase ให้แอป
MKT Content Manager แสดงผล

## ลิงก์ Artifact ถาวร (ไม่ต้องขอใหม่ทุกรอบ)

ลิงก์ต่อไปนี้เป็นลิงก์ถาวร — แต่ละ Routine อัปเดตเนื้อหาในลิงก์เดิมทุกครั้งที่รัน
ไม่ได้สร้างลิงก์ใหม่ ดังนั้นเมื่อผู้ใช้บอกว่า "agent ทำงานแล้ว" Claude อ่านลิงก์เหล่านี้ได้เลย
โดยไม่ต้องขอให้ส่งซ้ำ:

- SCOUT (เรดาร์คู่แข่ง): https://claude.ai/artifact/UnAcD64FcaG8HB9R45n1MF
- ALMANAC (แผนคอนเทนต์): https://claude.ai/artifact/YWbFDvHwUiQUA1s6rBSaAW

ถ้าอ่านแล้วเนื้อหาดู "เก่า" ไม่ตรงกับที่ผู้ใช้บอกว่าเพิ่งรัน ให้ถามผู้ใช้ว่าลิงก์เปลี่ยนไปหรือไม่
(เผื่อมีการสร้าง Routine/Artifact ใหม่แทนของเดิม)

## ทำไมต้องมีขั้นตอนนี้ (แทนที่จะ sync อัตโนมัติ)

ลองมาแล้วสองทาง ทั้งคู่ติดกำแพงที่แก้ไม่ได้จากฝั่งเรา:

1. **ให้ Routine (SCOUT/COMPASS/SPARK/ALMANAC) push เข้า Supabase ตรงๆ ผ่าน curl** — ถูกบล็อกด้วย
   นโยบายเครือข่ายขององค์กร (`hard organization policy denial, 403 connect_rejected`)
2. **ให้ script ภายนอก (GitHub Action) ดึงหน้า Artifact มา parse เอง** — โดนกำแพง
   Cloudflare bot-protection ของ claude.ai บล็อก (ได้ challenge page แทนเนื้อหาจริง)

ทางที่เหลือที่ใช้ได้จริง: ให้ Claude session แบบมี Artifact tool (เช่น session ที่คุยกับคุณ
ตอนนี้) อ่าน Artifact ทั้ง 4 หน้าเอง (ใช้ได้ปกติ เป็นเครื่องมือ first-party) แล้วเขียนข้อมูล
ที่สกัดได้ลงไฟล์ JSON ในโฟลเดอร์นี้ commit + push เข้า repo — GitHub Action
(`.github/workflows/sync-agent-data.yml`) จะรันสคริปต์ `web/scripts/sync-agent-data.mjs`
อ่านไฟล์เหล่านี้แล้ว upsert เข้า Supabase อีกที (GitHub Actions runner ไม่โดนบล็อกเครือข่ายแบบ
Claude session)

## วิธีอัปเดตข้อมูลรอบใหม่

1. เมื่อผู้ใช้บอกว่า agent ทำงานเสร็จแล้ว อ่านลิงก์ถาวรทั้ง 4 ด้านบนด้วย Artifact tool
   (ไม่ต้องขอให้ผู้ใช้ส่งลิงก์ใหม่)
2. สกัดเนื้อหาล่าสุดใส่ไฟล์ `scout.json` / `compass.json` / `spark.json` / `almanac.json`
   ตามโครงสร้างเดิม (ดูตัวอย่างในไฟล์ที่มีอยู่) — SCOUT/COMPASS/SPARK มัก embed JSON สำเร็จรูป
   ไว้ในตัว Artifact เอง (script tag id="agent-sync-data") ใช้ก๊อปตรงได้เลย
3. commit + push ไป `main` และ branch หลักของ repo — GitHub Action จะรัน sync ให้อัตโนมัติ

## โครงสร้างไฟล์

- `scout.json` → sync เข้า `agent_reports` (id: `scout-summary`, `scout-scorecard`, `scout-findings`, ...)
- `susan.json` → SUSAN นักกลยุทธ์การตลาดออนไลน์ (รวม COMPASS + SPARK เดิม) — Claude อัปเดตเอง
  - `signals` / `positioning` / `pps` / `roadmap` / `video_orders` → `agent_reports` (id: `susan-<section>`)
  - `hooks` → ตาราง `ideas` (id: `susan-<code>` เช่น `susan-SUS-PU01`) ทุก hook ต้องมี `evidence`
    อ้างรหัสสัญญาณ Meta Ads (M1, M2, …) ใน `signals` · upsert ซ้ำไม่ทับสถานะ สนใจ/ไม่สนใจ ที่กดในแอป
  - ลำดับงาน: อ่าน `ads.json` (ผล Meta จาก Alex/Beary) → เขียน `signals` → ปรับกลยุทธ์ → เติม/ตัด hook
    → จับคู่ hook กับบรีฟ TikTok ใน `video_orders`
  - ต้องรัน `supabase/migrate_susan_agent.sql` ก่อน sync ครั้งแรก
- `almanac.json` → **ไม่ซิงก์แล้ว (1 ธ.ค. 2569)** — ALMANAC เขียนการ์ด `almanac-*` ใน `agent_reports` เองทุกรอบ 19:37 · ไฟล์นี้เป็นสำเนาเก่า ห้ามใช้ทับ
- `ads.json` → sync เข้า `agent_reports` (id: `ads-summary`, `ads-creatives`, ...) — ข้อมูลนี้
  Claude ดึงเองจาก Meta Ads API โดยตรง ไม่ได้มาจาก Artifact/Routine

- `ads-team.json` → ข้อมูล**ทั้งหมด**ของ Artifact ทีม Ads (https://claude.ai/artifact/EiRWpB6rQ2FnXtfAqRcbSC):
  รายงานล่าสุด · ผลรายแคมเปญ รายสัปดาห์/เดือน · ข้อเสนอของ Beary · คลังไอเดีย · บันทึก → `agent_reports`
  (agent ADS, id `adsteam-report/perf/proposals/ideas/log`) แสดงที่หน้า **ทีม Ads · ฉบับเต็ม** ใน web app
  วิธีอัปเดต: ArtifactData get/list (`reports/latest`, `reports/perf`, `proposals`, `ideas`, `runs/log`) ด้วย `out_dir=<DIR>`
  → `node web/scripts/pack-ads-team.mjs <DIR>` → commit + push · หน้าเว็บอ่านอย่างเดียว (อนุมัติ/ส่งไอเดียยังทำใน Artifact)

- `tiktok.json` → **ไม่ซิงก์แล้ว (1 ธ.ค. 2569 · X11 · E130 · S41)** — แต่ละทีมแก้การ์ด `tiktok-*` ของตัวเองตรงใน `agent_reports` (ใส่ `updated_by`):
  edit = `tiktok-summary` / `tiktok-briefs` / `tiktok-content_dashboard` + item `edit` ใน `tiktok-studio` · Susan = `tiktok-calendar` / `tiktok-daily_report` / `tiktok-todo` + item `susan`/`pan` ใน `tiktok-studio`
  · ไฟล์นี้เป็นสำเนาเก่า ห้ามใช้ทับ (เดิม push ไฟล์ใดก็ได้ใน data/agent-sync จะเขียนการ์ด TIKTOK ทั้งหน้ากลับเป็นของเก่า)
- (เดิม) `tiktok.json` → sync เข้า `agent_reports` (id: `tiktok-summary`, `tiktok-briefs`, ...) — บันทึกการทำงาน
  TikTok Content Pipeline (สถานะบรีฟ · ลำดับงาน · ICP PORTA · ข้อตกลง) Claude อัปเดตเองจากเอกสารโปรเจกต์
  ต้องรัน `supabase/migrate_tiktok_agent.sql` ก่อน sync ครั้งแรก · ห้ามใส่ชื่อลูกค้าในไฟล์นี้

## ห้องทำงาน AI — กติกาอัปเดตสถานะ (ตกลงกับปัน 24 พ.ย. 2569)

หน้า "ห้องทำงาน AI" อ่านสถานะของแต่ละตัวจากรายงานล่าสุดของทีมนั้นเอง: Alex / Beary / สิ่งที่ปันต้องทำ
มาจาก `ads.json` ส่วน Susan มาจาก `susan.json` และ SCOUT มาจาก `scout.json` ไม่ต้องเขียนสถานะของตัวเหล่านี้ซ้ำ

**(ยกเลิก 1 ธ.ค. 2569 · edit อัปเดตเองตาม E130)** ~~edit ไม่มีรายงานของตัวเอง → Susan เป็นคนอัปเดตการ์ด edit~~ ใน `tiktok.json` → `studio.items`
ทุกครั้งที่ **ออกใบงาน EDIT-xxx ใหม่** หรือ **รับงานคืนจาก edit** (แล้ว commit + push ตามปกติ):

- item `actor: "edit"`: `value` สั้นๆ (เช่น "กำลังตัด EDIT-20261124-01" / "ส่งงานครบแล้ว") · `note` = รหัสใบงาน + สิ่งที่ทำ
  · `state` = `working` (กำลังทำ) / `waiting` (รอของจากปันหรือ Susan) / `done` (ส่งแล้ว คิวว่าง) / `blocked` (ติดปัญหา)
- items `queue_todo` / `queue_doing` / `queue_done`: จำนวนใบงานในแต่ละช่อง
- `studio.body`: "สถานะ ณ <วันที่ เวลา>"
- ถ้างานฝั่งคอนเทนต์ของปันมีค้าง (เช่น อัด VO) ใส่ใน item `actor: "pan"` ได้ — แต่การ์ดปันบนหน้าเว็บจะแสดง
  สิ่งที่ปันต้องทำจาก ADS ก่อน ถ้ามี

ถ้าการ์ดไม่ได้อัปเดตเกิน 2 วันเทียบกับรายงานใหม่สุด หน้าเว็บจะขึ้น "⚠ ข้อมูลเก่า"

## ยอดจองจริง vs เบอร์ลีด — `bookings.json` (เพิ่ม 14 ธ.ค. 2569)

แสดงในหน้า "ทีม Ads · Alex · Beary" แท็บภาพรวม ส่วน "ยอดจองจริง vs เบอร์ลีด" (component `BookingsPanel` ใน `web/src/components/AdsTeamPage.tsx`)
sync เป็น `agent_reports` id **`adsteam-bookings`** (`data.payload` = ทั้งไฟล์) · ไม่มีสคริปต์ pack — แก้ไฟล์ JSON ตรง

**repo เป็น PUBLIC: ใส่ตัวเลขรวมเท่านั้น ห้ามชื่อ/เบอร์ลูกค้า/เลขใบจอง**

วิธีอัปเดต (เช่น ทุกจันทร์):
1. ใบจอง: Supabase `vmatywjiaumgzmjcotei` → `select to_char(booking_date,'YYYY-MM') m, model_text, count(*) from cashflow.sl_regs where booking_date >= '2026-10-01' group by 1,2` (ไม่นับ เม.ย. 2569)
2. เบอร์: `public.leads_compat` นับตาม `created_date` รายเดือน (ทุกเบอร์ รวมเช่า) ถึงวันเดียวกับ `data_until`
3. แชท + งบ: Meta บัญชี 517807322547979 level account `actions:onsite_conversion.messaging_conversation_started_7d` + `amount_spent` time_increment monthly ถึง `data_until`
4. แก้ `bookings.json`: `updated_at`, `data_until` (วันสุดท้ายที่นับครบ), `months[]` เพิ่ม/แก้เดือน — เดือนที่ยังไม่จบใส่ `"partial": true, "until": "YYYY-MM-DD"`
5. commit + push `main` (Action sync) — ถ้าเพิ่มเดือนใหม่ที่มีเป้า ใส่ใน `targets`

ฟิลด์:
- `kpi.booking_rate_min` = 0.17 (เบอร์ → จอง ขั้นต่ำ)
- `months[]`: `key` (YYYY-MM), `bookings`, `by_model` {รุ่น: จำนวน}, `phones`, `chats`, `spend`, `partial?`, `until?` — % คำนวณในหน้าเว็บเอง
- `targets["YYYY-MM"]`: `bookings`, `phones`, `note` — ม.ค. 2570 = 20 จอง / 185 เบอร์ (ปันกำหนด 14 ธ.ค.) · เบอร์ของเดือนเป้าหน้าเว็บนับสดจาก CRM
