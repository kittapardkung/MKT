import { createClient } from '@/lib/supabase/client';
import { addDays, ymd } from '@/lib/date-utils';

/**
 * เช็กลิสต์งานรายสัปดาห์ทีม Marketing (ปันสั่ง 21 ธ.ค. 2569)
 * - สัปดาห์เริ่มวันจันทร์ · งานประจำสัปดาห์ส่งภายในวันศุกร์ (ปันเลือก 21 ธ.ค.) · งานวันจันทร์ส่งวันจันทร์
 * - เทมเพลตอยู่ที่ WEEKLY_TEMPLATE ที่เดียว — แก้เป้า/งานที่นี่ แล้วสัปดาห์ใหม่ที่สร้างจะใช้ค่าใหม่
 * - ตัดงานวันจันทร์ (ดูตัวเลขโฆษณา+ลีด, เช็กระบบรับแชท) ออก: ไม่อยู่ในกรอบงาน Marketing (ปันสั่ง 23 ธ.ค. 2569)
 */

export type TeamTaskStatus = 'TODO' | 'DOING' | 'SUBMITTED' | 'DONE' | 'REDO';
export type TeamTaskAuto = 'ai_clips' | 'personal_brand' | 'leads';

export type TeamTask = {
  id: string;
  week_start: string;
  tpl_key: string | null;
  title: string;
  detail: string;
  day_label: string;
  owner: string;
  due_date: string | null;
  target: number | null;
  done_count: number;
  auto: TeamTaskAuto | null;
  status: TeamTaskStatus;
  submit_note: string;
  submit_link: string;
  submitted_by: string;
  submitted_at: string | null;
  reviewed_by: string;
  reviewed_at: string | null;
  review_note: string;
  sort_order: number;
};

export const TASK_STATUS_LABEL: Record<TeamTaskStatus, string> = {
  TODO: 'ยังไม่เริ่ม',
  DOING: 'กำลังทำ',
  SUBMITTED: 'ส่งงานแล้ว · รอตรวจ',
  DONE: 'ผ่านแล้ว',
  REDO: 'ให้แก้',
};

/** ทีม Marketing มีคนเดียว = ฟร้อง (ปันแจ้ง 21 ธ.ค. 2569) · ปันเป็นคนตรวจ/อนุมัติงานที่ส่ง
 *  ช่องผู้รับผิดชอบพิมพ์ชื่ออื่นเองได้ ถ้ามีคนเพิ่มให้เติมที่นี่ */
export const TEAM_MEMBERS: string[] = ['ฟร้อง', 'ปัน'];
export const DEFAULT_OWNER = 'ฟร้อง';
export const REVIEWER = 'ปัน';

/** วันจันทร์ของสัปดาห์ที่มีวันที่ d */
export function weekStartOf(d: Date): Date {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const dow = (x.getDay() + 6) % 7; // จันทร์ = 0
  return addDays(x, -dow);
}

/** สัปดาห์ที่เท่าไรของเดือน นับจากวันจันทร์ (1–7 = สัปดาห์ 1, 8–14 = 2, ...) */
export function weekOfMonth(monday: Date): number {
  return Math.ceil(monday.getDate() / 7);
}

type TemplateItem = {
  key: string;
  title: string;
  detail: string;
  day: 'mon' | 'fri' | 'week';
  target?: number;
  auto?: TeamTaskAuto;
};

const INTERVIEW_NO: Record<number, number> = { 1: 1, 2: 1, 3: 2, 4: 2 };

/** เทมเพลตงานของสัปดาห์ — งานรายเดือนแตกตามสัปดาห์ที่ของเดือน (สัปดาห์ 5 ไม่มีงานรายเดือน) */
export function weeklyTemplate(monday: Date): TemplateItem[] {
  const w = weekOfMonth(monday);
  const items: TemplateItem[] = [
    {
      key: 'ai-clips',
      title: 'คลิปสั้น AI 30 วิ 14 ชิ้น (วันละ 2)',
      detail: 'ผ่านเกณฑ์ PPS ก่อนโพสต์ และมีคนอนุมัติ 1 คน · นับอัตโนมัติจากคลิป AI ในปฏิทินที่อนุมัติ/โพสต์แล้ว',
      day: 'week',
      target: 14,
      auto: 'ai_clips',
    },
    {
      key: 'customer-video',
      title: 'วิดีโอลูกค้าพูด 1 ชิ้น',
      detail: 'ลูกค้าจริงเล่าประสบการณ์ใช้รถ',
      day: 'week',
      target: 1,
    },
    {
      key: 'personal-brand',
      title: 'คลิปยืนพูดหน้ากล้อง (personal brand) 4–5 ชิ้น',
      detail: 'ปันหรือคนโชว์รูม · ถ่ายเป็นล็อต · นับอัตโนมัติจากคลิปที่ติ๊ก "Personal brand" ในปฏิทิน',
      day: 'week',
      target: 4,
      auto: 'personal_brand',
    },
  ];

  if (w === 1 || w === 3) {
    items.push({
      key: 'interview-shoot',
      title: `ถ่ายสัมภาษณ์ผู้ประกอบการ ธุรกิจที่ ${INTERVIEW_NO[w]}`,
      detail: 'เป้าเดือนละ 2 ธุรกิจ · ถ่ายสัปดาห์ 1 และ 3 แล้วตัดต่อปล่อยสัปดาห์ถัดไป',
      day: 'week',
      target: 1,
    });
  } else if (w === 2 || w === 4) {
    items.push({
      key: 'interview-release',
      title: `ตัดต่อ + ปล่อยคลิปสัมภาษณ์ผู้ประกอบการ ธุรกิจที่ ${INTERVIEW_NO[w]}`,
      detail: 'คลิปที่ถ่ายเมื่อสัปดาห์ก่อน',
      day: 'week',
      target: 1,
    });
  }

  if (w >= 1 && w <= 3) {
    items.push({
      key: 'event-prep',
      title: `เตรียมอีเวนต์ลูกค้า (เตรียมงานสัปดาห์ที่ ${w}/3)`,
      detail: 'เดือนละ 1 งาน จัดสัปดาห์ที่ 4 · สัปดาห์ 1–3 เตรียมงาน (สถานที่ ของ เชิญลูกค้า ยืนยันคนมา)',
      day: 'week',
    });
  } else if (w === 4) {
    items.push({
      key: 'event-run',
      title: 'จัดอีเวนต์ลูกค้า',
      detail: 'อีเวนต์ประจำเดือน · สรุปจำนวนคนมา ลีด และนัดทดลองขับ',
      day: 'week',
      target: 1,
    });
  }

  items.push({
    key: 'fri-review',
    title: 'รีวิวสัปดาห์ + วางแผนสัปดาห์หน้า',
    detail: 'สรุปผลเช็กลิสต์ทั้งสัปดาห์ รวมจำนวนคลิป personal brand แล้ววางงานสัปดาห์ถัดไป',
    day: 'fri',
  });
  return items;
}

const DAY_LABEL = { mon: 'จันทร์', fri: 'ศุกร์', week: 'ทั้งสัปดาห์ · ส่งภายในศุกร์' } as const;

function newId() {
  return `TT-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

async function logTask(action: string, task: Pick<TeamTask, 'title' | 'week_start'>, toStatus: string, comment: string, who: string) {
  const supabase = createClient();
  await supabase.from('log').insert({
    post_id: null,
    action,
    from_status: null,
    to_status: toStatus || null,
    comment: `[เช็กลิสต์ ${task.week_start}] ${task.title}${comment ? ` · ${comment}` : ''}`,
    who: who || null,
  });
}

export async function fetchTeamTasks(weekStart: string): Promise<TeamTask[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from('team_tasks')
    .select('*')
    .eq('week_start', weekStart)
    .order('sort_order')
    .order('created_at');
  if (error) throw error;
  return (data || []) as TeamTask[];
}

/** สร้างเช็กลิสต์ของสัปดาห์จากเทมเพลต · ข้ามงานที่มีอยู่แล้ว · ผู้รับผิดชอบคัดลอกจากสัปดาห์ก่อน (ถ้ามี) */
export async function createWeekFromTemplate(monday: Date, who: string): Promise<void> {
  const supabase = createClient();
  const weekStart = ymd(monday);
  const prevStart = ymd(addDays(monday, -7));
  const [{ data: existing, error: e1 }, { data: prev, error: e2 }] = await Promise.all([
    supabase.from('team_tasks').select('tpl_key').eq('week_start', weekStart),
    supabase.from('team_tasks').select('tpl_key, owner').eq('week_start', prevStart),
  ]);
  if (e1) throw e1;
  if (e2) throw e2;
  const have = new Set((existing || []).map((r) => r.tpl_key));
  const prevOwner = new Map<string, string>();
  for (const r of prev || []) if (r.tpl_key && r.owner) prevOwner.set(String(r.tpl_key).replace(/^(interview|event)-.*/, '$1'), r.owner);

  const friday = ymd(addDays(monday, 4));
  const rows = weeklyTemplate(monday)
    .filter((t) => !have.has(t.key))
    .map((t, i) => ({
      id: newId(),
      week_start: weekStart,
      tpl_key: t.key,
      title: t.title,
      detail: t.detail,
      day_label: DAY_LABEL[t.day],
      owner: prevOwner.get(t.key) || prevOwner.get(t.key.replace(/^(interview|event)-.*/, '$1')) || DEFAULT_OWNER,
      due_date: t.day === 'mon' ? weekStart : friday,
      target: t.target ?? null,
      done_count: 0,
      auto: t.auto ?? null,
      status: 'TODO',
      sort_order: (t.day === 'mon' ? 0 : t.day === 'week' ? 100 : 200) + i,
    }));
  if (!rows.length) return;
  // กันสร้างซ้ำถ้าเปิดพร้อมกันหลายเครื่อง: งานเทมเพลตเดิมของสัปดาห์เดียวกันจะถูกข้าม
  const { error } = await supabase.from('team_tasks').upsert(rows, { onConflict: 'week_start,tpl_key', ignoreDuplicates: true });
  if (error) throw error;
  await logTask('TASK_WEEK_CREATE', { title: `สร้างเช็กลิสต์ ${rows.length} งาน`, week_start: weekStart }, 'TODO', '', who);
}

export async function addCustomTask(monday: Date, input: { title: string; owner: string; target: number | null }, who: string) {
  const supabase = createClient();
  const weekStart = ymd(monday);
  const row = {
    id: newId(),
    week_start: weekStart,
    tpl_key: null,
    title: input.title,
    detail: 'งานที่เพิ่มเอง',
    day_label: DAY_LABEL.week,
    owner: input.owner,
    due_date: ymd(addDays(monday, 4)),
    target: input.target,
    done_count: 0,
    auto: null,
    status: 'TODO',
    sort_order: 150,
  };
  const { error } = await supabase.from('team_tasks').insert(row);
  if (error) throw error;
  await logTask('TASK_CREATE', row, 'TODO', '', who);
}

/* ---------- งานย่อยทีละชิ้น (ปันสั่ง 23 ธ.ค. 2569) ----------
   งานที่มีเป้ามากกว่า 1 ชิ้น ต้องส่ง/ตรวจทีละชิ้น ไม่ใช่กดส่งทีเดียวทั้งก้อน
   เก็บในตาราง team_tasks เดิม 1 แถวต่อ 1 ชิ้น: tpl_key = "<งานหลัก>#<ชิ้น>"
   - ชิ้นที่ผูกกับคลิปในปฏิทิน: <ชิ้น> = id ของโพสต์ (คลิปเดียวส่งซ้ำไม่ได้ เพราะ week_start+tpl_key ห้ามซ้ำ)
   - ชิ้นที่พิมพ์ชื่อเอง: <ชิ้น> = "m-..." */
export function pieceParentKey(t: Pick<TeamTask, 'id' | 'tpl_key'>): string {
  return t.tpl_key || t.id;
}
export function isPiece(t: Pick<TeamTask, 'tpl_key'>): boolean {
  return (t.tpl_key || '').includes('#');
}
export function isMultiTask(t: Pick<TeamTask, 'target'>): boolean {
  return (t.target || 0) > 1;
}
export function piecesOf(task: TeamTask, all: TeamTask[]): TeamTask[] {
  const prefix = `${pieceParentKey(task)}#`;
  return all
    .filter((t) => (t.tpl_key || '').startsWith(prefix))
    .sort((a, b) => (a.submitted_at || '').localeCompare(b.submitted_at || ''));
}
/** id โพสต์ในปฏิทินที่ชิ้นนี้ผูกอยู่ · null = พิมพ์ชื่อเอง */
export function piecePostId(piece: Pick<TeamTask, 'tpl_key'>): string | null {
  const ref = (piece.tpl_key || '').split('#').slice(1).join('#');
  return ref && !ref.startsWith('m-') ? ref : null;
}

export async function submitPiece(
  task: TeamTask,
  input: { postId: string | null; title: string; note: string; link: string },
  who: string,
): Promise<void> {
  const supabase = createClient();
  const row = {
    id: newId(),
    week_start: task.week_start,
    tpl_key: `${pieceParentKey(task)}#${input.postId || `m-${newId()}`}`,
    title: input.title,
    detail: '',
    day_label: '',
    owner: task.owner,
    due_date: task.due_date,
    target: null,
    done_count: 0,
    auto: null,
    status: 'SUBMITTED',
    submit_note: input.note,
    submit_link: input.link,
    submitted_by: task.owner || who,
    submitted_at: new Date().toISOString(),
    sort_order: 900,
  };
  const { error } = await supabase.from('team_tasks').insert(row);
  if (error) {
    if (error.code === '23505') throw new Error('คลิปนี้ส่งไปแล้ว');
    throw error;
  }
  await logTask('TASK_SUBMIT', { title: `${task.title} · ${input.title}`, week_start: task.week_start }, 'SUBMITTED', input.note, who);
}

export async function updateTask(task: TeamTask, fields: Partial<TeamTask>, who: string, action?: string, comment = '') {
  const supabase = createClient();
  const { error } = await supabase.from('team_tasks').update(fields).eq('id', task.id);
  if (error) throw error;
  if (action) await logTask(action, task, fields.status || task.status, comment, who);
}

export async function deleteTask(task: TeamTask, who: string) {
  const supabase = createClient();
  const { error } = await supabase.from('team_tasks').delete().eq('id', task.id);
  if (error) throw error;
  await logTask('TASK_DELETE', task, '', '', who);
}
