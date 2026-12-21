-- เช็กลิสต์งานรายสัปดาห์ทีม Marketing (ปันสั่ง 21 ธ.ค. 2569)
-- แสดงในหน้า "บอร์ดคิวงาน" แท็บ "เช็กลิสต์ทีมรายสัปดาห์" (ไม่มีเมนูใหม่)
-- รันครั้งเดียวใน Supabase SQL Editor (โปรเจกต์ mkt-content-manager) · รันซ้ำได้ ไม่พัง

-- 1) งานในเช็กลิสต์ — 1 แถวต่อ 1 งานต่อ 1 สัปดาห์ (สร้างจากเทมเพลตในแอป web/src/lib/team-tasks.ts)
create table if not exists team_tasks (
  id            text primary key,
  week_start    date not null,                 -- วันจันทร์ของสัปดาห์
  tpl_key       text,                          -- คีย์เทมเพลต (null = งานที่เพิ่มเอง)
  title         text not null,
  detail        text default '',
  day_label     text default '',               -- เช่น "จันทร์", "ศุกร์", "ทั้งสัปดาห์"
  owner         text default '',               -- ผู้รับผิดชอบ
  due_date      date,
  target        integer,                       -- เป้าจำนวน (เช่น คลิป 14 ชิ้น) · null = งานเช็กเฉยๆ
  done_count    integer not null default 0,    -- ทำได้กี่ชิ้น (งาน auto นับจากปฏิทินเอง แล้วบันทึกค่าตอนส่งงาน)
  auto          text,                          -- 'ai_clips' | 'personal_brand' | 'leads' | null
  status        text not null default 'TODO' check (status in ('TODO','DOING','SUBMITTED','DONE','REDO')),
  submit_note   text default '',
  submit_link   text default '',
  submitted_by  text default '',
  submitted_at  timestamptz,
  reviewed_by   text default '',
  reviewed_at   timestamptz,
  review_note   text default '',
  sort_order    integer not null default 0,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- งานจากเทมเพลตมีได้ชิ้นเดียวต่อสัปดาห์ (tpl_key null = งานเพิ่มเอง ไม่ชนกันเพราะ null ไม่เท่ากัน)
create unique index if not exists team_tasks_week_tpl_idx on team_tasks (week_start, tpl_key);
create index if not exists team_tasks_week_idx on team_tasks (week_start);

drop trigger if exists team_tasks_set_updated_at on team_tasks;
create trigger team_tasks_set_updated_at
  before update on team_tasks
  for each row
  execute function set_updated_at();

alter table team_tasks enable row level security;

-- สิทธิ์: ตอนนี้แอปยังเปิดโหมดทดสอบ (ไม่บังคับล็อกอิน) เหมือนตารางอื่นใน policies_testing_open.sql
drop policy if exists "team_tasks_all_authenticated" on team_tasks;
create policy "team_tasks_all_authenticated" on team_tasks for all to authenticated using (true) with check (true);
drop policy if exists "team_tasks_all_public" on team_tasks;
create policy "team_tasks_all_public" on team_tasks for all to public using (true) with check (true);

-- 2) ช่องติ๊ก personal brand ต่อคลิป (คลิปที่ปัน/คนโชว์รูมยืนพูดหน้ากล้อง)
alter table posts add column if not exists is_personal_brand boolean not null default false;
