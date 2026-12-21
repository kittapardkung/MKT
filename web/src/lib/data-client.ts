import { createClient } from '@/lib/supabase/client';
import { createCrmClient } from '@/lib/supabase/crm-client';
import type { AgentId, Bootstrap, Idea, IdeaInterest, Lead, Post, PostStatus, Role, Tag } from '@/lib/types';

function newId(prefix: string) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

async function getRole(email: string): Promise<Role> {
  const supabase = createClient();
  const { data } = await supabase
    .from('team_members')
    .select('role')
    .ilike('email', email)
    .maybeSingle();
  return data?.role === 'editor' ? 'editor' : 'creative';
}

const LEAD_COLUMNS =
  'lead_id, created_date, created_time, customer_name, phone_number, interested_model, source, assigned_sales, lead_status, lead_temperature, sales_reply, follow_up_note';
const LEAD_PAGE = 1000;

/**
 * โหลดลีดทั้งหมดสดจาก CRM (โปรเจกต์ wuling-service-management) ผ่าน view สาธารณะ public.leads_compat
 * — แหล่งเดียวของตัวเลขลีดทุกหน้า · อ่านเป็นหน้าๆ ละ 1000 แถว เพราะ Supabase ตัดผลที่ 1000 แถวต่อคำขอ
 */
export async function fetchLeads(): Promise<Lead[]> {
  const crm = createCrmClient();
  const all: Lead[] = [];
  for (let from = 0; ; from += LEAD_PAGE) {
    const { data, error } = await crm
      .from('leads_compat')
      .select(LEAD_COLUMNS)
      .order('lead_id', { ascending: true })
      .range(from, from + LEAD_PAGE - 1);
    if (error) throw error;
    all.push(...((data || []) as Lead[]));
    if (!data || data.length < LEAD_PAGE) break;
  }
  return all;
}

export async function fetchBootstrap(): Promise<Bootstrap> {
  const supabase = createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  // TODO(auth-testing-bypass): ยังไม่ได้ล็อกอิน (ปิดบังคับล็อกอินไว้ชั่วคราว) — สมมติเป็น editor เพื่อทดสอบปุ่มอนุมัติได้
  const me = user?.email || 'ทดสอบระบบ (ยังไม่ได้ล็อกอิน)';

  const [role, postsRes, tagsRes, ideasRes, eventsRes, targetsRes, leadsRes, reportsRes] = await Promise.all([
    user ? getRole(me) : Promise.resolve<Role>('editor'),
    supabase.from('posts').select('*').order('date', { ascending: true }),
    supabase.from('tags').select('tag, active').order('tag'),
    supabase.from('ideas').select('*').order('created_at', { ascending: false }),
    supabase.from('events').select('date, name'),
    supabase.from('targets').select('key, label, target, period'),
    // ลีดย้ายไปบันทึกใน CRM (โปรเจกต์ wuling-service-management) แล้ว — อ่านผ่าน view
    // สาธารณะ public.leads_compat ที่ map มาจาก crm.leads ของโปรเจกต์นั้นแทนตาราง leads เดิม
    fetchLeads(),
    // ตาราง agent_reports อาจยังไม่ถูกสร้าง (ต้องรัน migrate_agent_workflow.sql ก่อน) — ไม่ให้ล้มทั้งหน้าถ้ายังไม่มี
    // ไม่โหลดแถว adsteam-* (ข้อมูลดิบก้อนใหญ่ของหน้า "ทีม Ads · ฉบับเต็ม") ตอนเปิดแอป — หน้านั้นโหลดเอง
    supabase.from('agent_reports').select('*').not('id', 'like', 'adsteam-%').order('agent').order('sort_order'),
  ]);

  if (postsRes.error) throw postsRes.error;
  if (tagsRes.error) throw tagsRes.error;
  if (ideasRes.error) throw ideasRes.error;
  if (eventsRes.error) throw eventsRes.error;
  if (targetsRes.error) throw targetsRes.error;

  return {
    me,
    role,
    posts: (postsRes.data || []) as Post[],
    tags: (tagsRes.data || []) as Tag[],
    ideas: (ideasRes.data || []) as Idea[],
    events: eventsRes.data || [],
    targets: targetsRes.data || [],
    leads: leadsRes,
    agentReports: (reportsRes.data || []) as Bootstrap['agentReports'],
  };
}

async function log(
  postId: string | null,
  action: string,
  fromStatus: string,
  toStatus: string,
  comment: string,
  who: string
) {
  const supabase = createClient();
  await supabase.from('log').insert({
    post_id: postId,
    action,
    from_status: fromStatus || null,
    to_status: toStatus || null,
    comment: comment || null,
    who: who || null,
  });
}

export type PostInput = {
  title: string;
  owner: string;
  date: string;
  time: string;
  channel: string;
  format: string;
  status: PostStatus;
  post_url: string;
  src_link: string;
  final_link: string;
  caption: string;
  tags: string;
  content_type: string | null;
  is_viral: boolean;
  is_personal_brand?: boolean; // ส่งเฉพาะเมื่อฐานข้อมูลมีคอลัมน์แล้ว (migrate_team_tasks.sql)
  comment?: string;
};

export async function createPost(input: PostInput, who: string): Promise<void> {
  const supabase = createClient();
  const id = newId('P');
  const { comment, ...fields } = input;

  const { error } = await supabase.from('posts').insert({ id, ...fields });
  if (error) throw error;

  await log(id, 'CREATE', '', input.status, comment || '', who);
}

export async function savePost(id: string, input: PostInput, who: string): Promise<void> {
  const supabase = createClient();

  const { data: before, error: beforeErr } = await supabase
    .from('posts')
    .select('status')
    .eq('id', id)
    .single();
  if (beforeErr) throw beforeErr;

  const { comment, ...fields } = input;
  const { error } = await supabase.from('posts').update(fields).eq('id', id);
  if (error) throw error;

  if (before.status !== input.status) {
    await log(id, 'STATUS_CHANGE', before.status, input.status, comment || '', who);
  } else if (comment) {
    await log(id, 'COMMENT', '', '', comment, who);
  } else {
    await log(id, 'UPDATE', '', '', '', who);
  }
}

export async function approvePost(id: string, role: Role, who: string): Promise<void> {
  if (role !== 'editor') throw new Error('บัญชีนี้ไม่มีสิทธิ์อนุมัติคอนเทนต์');

  const supabase = createClient();
  const { data: before, error: beforeErr } = await supabase
    .from('posts')
    .select('status')
    .eq('id', id)
    .single();
  if (beforeErr) throw beforeErr;

  const { error } = await supabase
    .from('posts')
    .update({ status: 'APPROVED', approved_by: who, approved_at: new Date().toISOString() })
    .eq('id', id);
  if (error) throw error;

  await log(id, 'APPROVE', before.status, 'APPROVED', '', who);
}

export async function deletePost(id: string, who: string): Promise<void> {
  const supabase = createClient();
  const { data: before, error: beforeErr } = await supabase
    .from('posts')
    .select('status')
    .eq('id', id)
    .single();
  if (beforeErr) throw beforeErr;

  await log(id, 'DELETE', before.status, '', '', who);

  const { error } = await supabase.from('posts').delete().eq('id', id);
  if (error) throw error;
}

export async function addTag(tag: string): Promise<void> {
  const supabase = createClient();
  const { data: existing } = await supabase
    .from('tags')
    .select('tag')
    .ilike('tag', tag)
    .maybeSingle();

  if (existing) {
    const { error } = await supabase.from('tags').update({ active: true }).eq('tag', existing.tag);
    if (error) throw error;
  } else {
    const { error } = await supabase.from('tags').insert({ tag, active: true });
    if (error) throw error;
  }
}

export async function removeTag(tag: string): Promise<void> {
  const supabase = createClient();

  const { error: tagErr } = await supabase.from('tags').update({ active: false }).eq('tag', tag);
  if (tagErr) throw tagErr;

  const { data: posts, error: postsErr } = await supabase
    .from('posts')
    .select('id, tags')
    .ilike('tags', `%${tag}%`);
  if (postsErr) throw postsErr;

  for (const p of posts || []) {
    const list = String(p.tags || '')
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean);
    const next = list.filter((t) => t !== tag);
    if (next.length !== list.length) {
      const { error } = await supabase.from('posts').update({ tags: next.join(', ') }).eq('id', p.id);
      if (error) throw error;
    }
  }
}

export async function addIdea(input: {
  title: string;
  category: string;
  note: string;
  score: number;
  agent?: AgentId;
  suggested_date?: string | null;
  suggested_channel?: string | null;
  suggested_format?: string | null;
}): Promise<void> {
  const supabase = createClient();
  const id = newId('I');
  const { error } = await supabase.from('ideas').insert({
    id,
    ...input,
    agent: input.agent || 'SUSAN',
    suggested_date: input.suggested_date || null,
    suggested_channel: input.suggested_channel || null,
    suggested_format: input.suggested_format || null,
    promoted_post_id: null,
  });
  if (error) throw error;
}

export async function setIdeaInterest(id: string, interest: IdeaInterest): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase.from('ideas').update({ interest }).eq('id', id);
  if (error) throw error;
}

export async function promoteIdea(
  idea: Idea,
  input: { date: string; time: string; channel: string; format: string; caption?: string; tags?: string },
  who: string
): Promise<void> {
  const supabase = createClient();
  const postId = newId('P');

  const { error: postErr } = await supabase.from('posts').insert({
    id: postId,
    date: input.date,
    time: input.time || '09:00',
    channel: input.channel || 'Facebook',
    title: idea.title,
    format: input.format || 'ภาพ',
    status: 'DRAFT',
    owner: who,
    caption: input.caption || '',
    tags: input.tags || idea.category || '',
    src_link: '',
    final_link: '',
    approved_by: '',
    approved_at: null,
    post_url: '',
  });
  if (postErr) throw postErr;

  const { error: ideaErr } = await supabase
    .from('ideas')
    .update({ promoted_post_id: postId })
    .eq('id', idea.id);
  if (ideaErr) throw ideaErr;

  await log(postId, 'PROMOTE_IDEA', '', 'DRAFT', idea.title, who);
}

// หน้า "ทีม Ads · ฉบับเต็ม" — ข้อมูลทั้งหมดจาก Artifact ทีม Ads (sync ผ่าน data/agent-sync/ads-team.json)
export async function fetchAdsTeam() {
  const supabase = createClient();
  const { data, error } = await supabase
    .from('agent_reports')
    .select('id, data, updated_at')
    .like('id', 'adsteam-%');
  if (error) throw error;
  const out: Record<string, { payload: unknown; exported_at?: string; source?: string; updated_at: string }> = {};
  for (const r of data || []) {
    const d = (r.data || {}) as { payload?: unknown; exported_at?: string; source?: string };
    out[String(r.id).replace('adsteam-', '')] = { payload: d.payload, exported_at: d.exported_at, source: d.source, updated_at: r.updated_at };
  }
  return out;
}
