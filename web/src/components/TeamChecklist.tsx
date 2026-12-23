'use client';

import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { addDays, parseDate, sortPostDate, ymd } from '@/lib/date-utils';
import { errMsg } from '@/lib/err';
import { bkkToday } from '@/lib/lead-metrics';
import { isAiPost } from '@/lib/post-kind';
import {
  DEFAULT_OWNER,
  REVIEWER,
  TASK_STATUS_LABEL,
  TEAM_MEMBERS,
  addCustomTask,
  createWeekFromTemplate,
  deleteTask,
  fetchTeamTasks,
  isMultiTask,
  isPiece,
  piecePostId,
  piecesOf,
  submitPiece,
  updateTask,
  weekOfMonth,
  weekStartOf,
  type TeamTask,
} from '@/lib/team-tasks';
import type { Post, Role } from '@/lib/types';

/* เช็กลิสต์ทีม Marketing รายสัปดาห์ (ปันสั่ง 21 ธ.ค. 2569) — แท็บในหน้า "บอร์ดคิวงาน" (ไม่มีเมนูใหม่)
   หน้าเดียวตอบ 3 คำถาม: (1) Marketing ต้องทำอะไร (2) AI จะปล่อยงานอะไร (3) อะไรตกหล่น
   ผู้รับผิดชอบเริ่มต้น = ฟร้อง (ทั้งแผนกมีคนเดียว) · ปันเป็นคนตรวจ/อนุมัติงานที่ส่ง · ส่งงานภายในศุกร์ */

const MONTHS_SHORT = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const DAY_SHORT = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];
const AI_CLIPS_PER_DAY = 2;
const DONE_POST = new Set(['APPROVED', 'PUBLISHED']);
const POST_STATUS_TH: Record<string, string> = {
  DRAFT: 'ร่าง',
  EDITING: 'ตัดต่อ',
  REVIEW: 'รออนุมัติ',
  APPROVED: 'อนุมัติแล้ว',
  PUBLISHED: 'โพสต์แล้ว',
};

function shortDate(v: string | Date | null | undefined) {
  const d = v instanceof Date ? v : parseDate(v);
  if (!d) return '-';
  return `${DAY_SHORT[d.getDay()]} ${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}`;
}

function stamp(v: string | null) {
  if (!v) return '';
  const d = new Date(v);
  return `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function taskBadgeClass(s: TeamTask['status']) {
  if (s === 'DONE') return 'published';
  if (s === 'SUBMITTED') return 'pending';
  if (s === 'REDO') return 'redo';
  if (s === 'DOING') return 'editing';
  return 'draft';
}

/** ฟอร์มส่งงาน · postId มีผลเฉพาะงานหลายชิ้น ('' = พิมพ์ชื่อเอง) · pieceId = ส่งชิ้นเดิมใหม่หลังถูกให้แก้ */
type SubmitForm = { id: string; pieceId?: string; postId: string; title: string; note: string; link: string };
type Progress = { passed: number; waiting: number; redo: number; sent: number };
type Miss = { text: string; who: string };

export default function TeamChecklist({
  posts,
  me,
  role,
  onOpenPost,
}: {
  posts: Post[];
  me: string;
  role: Role;
  onOpenPost: (p: Post) => void;
}) {
  const todayKey = bkkToday();
  const [monday, setMonday] = useState(() => weekStartOf(parseDate(todayKey) || new Date()));
  const weekKey = ymd(monday);
  const sunday = addDays(monday, 6);
  const sundayKey = ymd(sunday);
  const friday = addDays(monday, 4); // กำหนดส่งงานประจำสัปดาห์
  const fridayKey = ymd(friday);
  const isThisWeek = weekKey === ymd(weekStartOf(parseDate(todayKey) || new Date()));

  // งานของสัปดาห์ที่โหลดล่าสุด · loading = ยังไม่ได้ข้อมูลของสัปดาห์ที่เลือก
  const [loaded, setLoaded] = useState<{ week: string; tasks: TeamTask[] } | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState<SubmitForm | null>(null);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const loading = loaded?.week !== weekKey;
  const rows = loading ? [] : loaded.tasks;
  const tasks = rows.filter((t) => !isPiece(t)); // แถวงานย่อย (ทีละชิ้น) แสดงใต้งานหลัก

  const autoCreated = useRef(new Set<string>());
  const fetchWeek = useCallback(async (): Promise<TeamTask[]> => {
    let rows = await fetchTeamTasks(weekKey);
    // สัปดาห์ปัจจุบันยังไม่มีเช็กลิสต์ → สร้างจากเทมเพลตให้อัตโนมัติ (สัปดาห์อื่นกดปุ่มเอง)
    if (!rows.length && isThisWeek && !autoCreated.current.has(weekKey)) {
      autoCreated.current.add(weekKey);
      await createWeekFromTemplate(monday, me);
      rows = await fetchTeamTasks(weekKey);
    }
    return rows;
  }, [weekKey, isThisWeek, monday, me]);

  useEffect(() => {
    let cancelled = false;
    fetchWeek()
      .then((rows) => {
        if (cancelled) return;
        setError('');
        setLoaded({ week: weekKey, tasks: rows });
      })
      .catch((e) => {
        if (cancelled) return;
        setError(errMsg(e));
        setLoaded({ week: weekKey, tasks: [] });
      });
    return () => {
      cancelled = true;
    };
  }, [fetchWeek, weekKey, reloadKey]);

  async function act(fn: () => Promise<void>) {
    setBusy(true);
    setError('');
    try {
      await fn();
      setReloadKey((k) => k + 1);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  // ---------- คลิปในสัปดาห์ (จากปฏิทินคอนเทนต์) ----------
  const weekPosts = posts.filter((p) => p.date >= weekKey && p.date <= sundayKey).sort(sortPostDate);
  const aiPosts = weekPosts.filter((p) => isAiPost(p));
  const pbPosts = weekPosts.filter((p) => p.is_personal_brand);

  /** คลิปในปฏิทินที่นับเข้างานนี้ได้ */
  function calendarPosts(t: TeamTask): Post[] {
    if (t.auto === 'ai_clips') return aiPosts.filter((p) => p.format === 'วิดีโอ');
    if (t.auto === 'personal_brand') return pbPosts;
    return [];
  }
  /** คลิปที่อนุมัติ/โพสต์แล้วในปฏิทินและยังไม่เคยกดส่งเป็นชิ้น → นับว่าผ่าน ไม่ต้องส่งซ้ำ */
  function calendarPassed(t: TeamTask): Post[] {
    const sentIds = new Set(piecesOf(t, rows).map(piecePostId));
    return calendarPosts(t).filter((p) => DONE_POST.has(p.status) && !sentIds.has(p.id));
  }
  function progressOf(t: TeamTask): Progress {
    if (!isMultiTask(t)) {
      const passed = t.status === 'DONE' ? 1 : 0;
      const waiting = t.status === 'SUBMITTED' ? 1 : 0;
      return { passed, waiting, redo: t.status === 'REDO' ? 1 : 0, sent: passed + waiting };
    }
    const pieces = piecesOf(t, rows);
    const passed = pieces.filter((x) => x.status === 'DONE').length + calendarPassed(t).length;
    const waiting = pieces.filter((x) => x.status === 'SUBMITTED').length;
    return { passed, waiting, redo: pieces.filter((x) => x.status === 'REDO').length, sent: passed + waiting };
  }
  /** สถานะของงานหลายชิ้นคำนวณจากชิ้นย่อย · งานชิ้นเดียวใช้สถานะที่บันทึกไว้ */
  function statusOf(t: TeamTask): TeamTask['status'] {
    if (!isMultiTask(t)) return t.status;
    const g = progressOf(t);
    const target = t.target || 0;
    if (g.passed >= target) return 'DONE';
    if (g.redo) return 'REDO';
    if (g.sent >= target) return 'SUBMITTED';
    return g.sent || t.status !== 'TODO' ? 'DOING' : 'TODO';
  }
  function passedOfAuto(auto: TeamTask['auto']) {
    const t = tasks.find((x) => x.auto === auto);
    return t ? progressOf(t).passed : 0;
  }

  // ---------- ตกหล่น ----------
  const misses: Miss[] = [];
  if (!loading && !tasks.length && !error) misses.push({ text: 'ยังไม่ได้สร้างเช็กลิสต์ของสัปดาห์นี้', who: REVIEWER });
  for (const t of tasks) {
    const status = statusOf(t);
    const g = progressOf(t);
    const who = t.owner || DEFAULT_OWNER;
    const late = t.due_date && t.due_date < todayKey;
    if (isMultiTask(t)) {
      for (const x of piecesOf(t, rows)) {
        if (x.status === 'REDO') misses.push({ text: `${x.title} · ถูกให้แก้ ยังไม่ส่งใหม่${x.review_note ? ` (${x.review_note})` : ''}`, who });
      }
      if (g.waiting) misses.push({ text: `${t.title} · ส่งแล้ว รอตรวจ ${g.waiting} ชิ้น`, who: REVIEWER });
      if (t.due_date && t.due_date <= todayKey && g.sent < (t.target || 0)) {
        misses.push({ text: `${t.title} · ส่งแล้ว ${g.sent}/${t.target} ยังไม่ครบ`, who });
      }
    } else if (status === 'REDO') misses.push({ text: `${t.title} · ถูกให้แก้ ยังไม่ส่งใหม่${t.review_note ? ` (${t.review_note})` : ''}`, who });
    else if (late && (status === 'TODO' || status === 'DOING')) misses.push({ text: `${t.title} · เลยกำหนดส่ง ${shortDate(t.due_date)} ยังไม่กดส่งงาน`, who });
    else if (status === 'SUBMITTED') misses.push({ text: `${t.title} · ส่งแล้ว รอตรวจ`, who: REVIEWER });
  }
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  for (const d of days) {
    const k = ymd(d);
    if (k > todayKey) continue;
    const n = aiPosts.filter((p) => p.date === k && p.format === 'วิดีโอ').length;
    if (n < AI_CLIPS_PER_DAY) misses.push({ text: `${shortDate(d)} มีคลิป AI ในปฏิทินแค่ ${n}/${AI_CLIPS_PER_DAY}`, who: 'AI (Susan → edit)' });
  }
  for (const p of aiPosts) {
    if (p.date < todayKey && p.status !== 'PUBLISHED') misses.push({ text: `คลิป AI "${p.title}" ถึงวันโพสต์ ${shortDate(p.date)} แล้ว แต่ยัง${POST_STATUS_TH[p.status] || p.status}`, who: p.status === 'REVIEW' ? REVIEWER : 'AI / ' + DEFAULT_OWNER });
  }

  function dueText(due: string) {
    const from = parseDate(todayKey);
    const to = parseDate(due);
    if (!from || !to) return '';
    const n = Math.round((to.getTime() - from.getTime()) / 86400000);
    return n > 0 ? `เหลืออีก ${n} วัน` : n === 0 ? 'ครบกำหนดวันนี้' : `เลยมาแล้ว ${-n} วัน`;
  }

  const doneTasks = tasks.filter((t) => statusOf(t) === 'DONE').length;
  const sentTasks = tasks.filter((t) => ['SUBMITTED', 'DONE'].includes(statusOf(t))).length;
  const isEditor = role === 'editor';
  const wom = weekOfMonth(monday);

  // ---------- actions ----------
  function startTask(t: TeamTask) {
    void act(() => updateTask(t, { status: 'DOING' }, me, 'TASK_START'));
  }
  function openForm(t: TeamTask, piece?: TeamTask) {
    setOpen((o) => ({ ...o, [t.id]: true }));
    const from = piece || (isMultiTask(t) ? null : t);
    setSubmitting({ id: t.id, pieceId: piece?.id, postId: '', title: piece?.title || '', note: from?.submit_note || '', link: from?.submit_link || '' });
  }
  function confirmSubmit(t: TeamTask) {
    if (!submitting) return;
    const f = submitting;
    const note = f.note.trim();
    const link = f.link.trim();
    void act(async () => {
      if (isMultiTask(t) && !f.pieceId) {
        const post = calendarPosts(t).find((p) => p.id === f.postId);
        const title = post?.title || f.title.trim();
        if (!title) throw new Error('เลือกคลิปจากปฏิทิน หรือพิมพ์ชื่อชิ้นงานก่อนส่ง');
        await submitPiece(t, { postId: post?.id || null, title, note, link: link || post?.post_url || post?.final_link || '' }, me);
      } else {
        const row = f.pieceId ? rows.find((x) => x.id === f.pieceId) : t;
        if (!row) return;
        await updateTask(
          row,
          {
            status: 'SUBMITTED',
            done_count: 1,
            submit_note: note,
            submit_link: link,
            submitted_by: t.owner || me,
            submitted_at: new Date().toISOString(),
          },
          me,
          'TASK_SUBMIT',
          note,
        );
      }
      setSubmitting(null);
    });
  }
  function approve(t: TeamTask) {
    void act(() => updateTask(t, { status: 'DONE', reviewed_by: me, reviewed_at: new Date().toISOString(), review_note: '' }, me, 'TASK_APPROVE'));
  }
  function sendBack(t: TeamTask) {
    const note = prompt('ให้แก้อะไร (ข้อความนี้จะแสดงในเช็กลิสต์)');
    if (note === null) return;
    void act(() => updateTask(t, { status: 'REDO', reviewed_by: me, reviewed_at: new Date().toISOString(), review_note: note.trim() }, me, 'TASK_REDO', note.trim()));
  }
  function setOwner(t: TeamTask, owner: string) {
    if (owner.trim() === (t.owner || '')) return;
    void act(() => updateTask(t, { owner: owner.trim() }, me, 'TASK_OWNER', owner.trim()));
  }
  function addTask() {
    const title = prompt('ชื่องานที่จะเพิ่มในสัปดาห์นี้');
    if (!title || !title.trim()) return;
    const tg = prompt('เป้าจำนวนชิ้น (เว้นว่างถ้าไม่มี)') || '';
    const target = parseInt(tg, 10);
    void act(() => addCustomTask(monday, { title: title.trim(), owner: DEFAULT_OWNER, target: Number.isFinite(target) && target > 0 ? target : null }, me));
  }
  function removeTask(t: TeamTask) {
    if (!confirm(`ลบงาน "${t.title}" ออกจากสัปดาห์นี้?`)) return;
    void act(async () => {
      for (const x of piecesOf(t, rows)) await deleteTask(x, me);
      await deleteTask(t, me);
    });
  }

  const ownerOptions = Array.from(new Set([...TEAM_MEMBERS, ...tasks.map((t) => t.owner).filter(Boolean)]));

  function hasSubmission(t: TeamTask) {
    return !!(t.submitted_at || t.submit_note || t.submit_link);
  }
  function reviewButtons(t: TeamTask) {
    return (
      <>
        <button className="btn sm success" disabled={busy} onClick={() => approve(t)}>ผ่าน</button>
        <button className="btn sm danger" disabled={busy} onClick={() => sendBack(t)}>ให้แก้</button>
      </>
    );
  }
  function submissionInfo(t: TeamTask) {
    return (
      <>
        <div className="meta">
          ส่งโดย {t.submitted_by || '-'} · {stamp(t.submitted_at)}
          {t.submit_note && <> · {t.submit_note}</>}
          {t.submit_link && /^https?:\/\//i.test(t.submit_link) && <> · <a href={t.submit_link} target="_blank" rel="noreferrer">ลิงก์งาน</a></>}
          {t.status === 'DONE' && t.reviewed_by && <> · ตรวจผ่านโดย {t.reviewed_by} {stamp(t.reviewed_at)}</>}
        </div>
        {t.status === 'REDO' && t.review_note && <div className="tc-redo-note">ปันให้แก้: {t.review_note}</div>}
      </>
    );
  }

  return (
    <div className="tc">
      <div className="tc-hero">
        <div className="tc-hero-main">
          <div className="tc-hero-tag">KPI ที่ทีม Marketing ต้องทำให้ครบทุกสัปดาห์</div>
          <h2>เช็กลิสต์ KPI ทีม Marketing</h2>
          <div className="tc-hero-sub">
            สัปดาห์ที่ {wom} ของ {MONTHS_SHORT[monday.getMonth()]} · {shortDate(monday)} – {shortDate(sunday)} · ปันเป็นคนตรวจ
          </div>
        </div>
        <div className="tc-hero-due">
          <span>ส่งงานทุกวันศุกร์ · รอบนี้</span>
          <b>{shortDate(friday)}</b>
          <span>{dueText(fridayKey)}</span>
        </div>
        <div className="calendar-nav">
          <button className="btn" disabled={busy} onClick={() => setMonday(addDays(monday, -7))}>สัปดาห์ก่อน</button>
          <button className="btn" disabled={busy || isThisWeek} onClick={() => setMonday(weekStartOf(parseDate(todayKey) || new Date()))}>สัปดาห์นี้</button>
          <button className="btn" disabled={busy} onClick={() => setMonday(addDays(monday, 7))}>สัปดาห์ถัดไป</button>
        </div>
      </div>

      {error && <div className="error show">{error.includes('team_tasks') ? `ยังไม่มีตาราง team_tasks ในฐานข้อมูล ต้องรัน supabase/migrate_team_tasks.sql ก่อน · ${error}` : error}</div>}

      <div className="kpi-row tc-kpis">
        <div className="card kpi-cell">
          <div className="kpi-title">งาน Marketing ผ่านแล้ว</div>
          <div className="kpi-value">{doneTasks}<span className="tc-of">/{tasks.length}</span></div>
          <div className="meta">ส่งงานแล้ว {sentTasks} งาน</div>
        </div>
        <div className="card kpi-cell">
          <div className="kpi-title">คลิป AI ผ่านแล้ว</div>
          <div className="kpi-value">{passedOfAuto('ai_clips')}<span className="tc-of">/{AI_CLIPS_PER_DAY * 7}</span></div>
          <div className="meta">ในปฏิทินสัปดาห์นี้ {aiPosts.length} ชิ้น</div>
        </div>
        <div className="card kpi-cell">
          <div className="kpi-title">Personal brand</div>
          <div className="kpi-value">{passedOfAuto('personal_brand')}<span className="tc-of">/4–5</span></div>
          <div className="meta">ติ๊กไว้ในปฏิทิน {pbPosts.length} ชิ้น</div>
        </div>
        <div className={`card kpi-cell ${misses.length ? 'tc-kpi-miss' : ''}`}>
          <div className="kpi-title">ตกหล่น / รอตรวจ</div>
          <div className="kpi-value">{misses.length}</div>
          <div className="meta">ดูรายการด้านล่างสุด</div>
        </div>
      </div>

      {/* (1) Marketing ต้องทำอะไร */}
      <h2 className="board-section-title">
        1 · KPI ที่ต้องส่งสัปดาห์นี้ <span className="num">({tasks.length})</span>
        <button className="btn sm" style={{ marginLeft: 'auto' }} disabled={busy || loading} onClick={addTask}>+ เพิ่มงาน</button>
      </h2>
      {loading ? (
        <div className="card"><div className="empty">กำลังโหลด…</div></div>
      ) : !tasks.length ? (
        <div className="card">
          <div className="empty">ยังไม่มีเช็กลิสต์ของสัปดาห์นี้</div>
          <div style={{ textAlign: 'center' }}>
            <button className="btn primary" disabled={busy} onClick={() => act(() => createWeekFromTemplate(monday, me))}>สร้างเช็กลิสต์จากเทมเพลต</button>
          </div>
        </div>
      ) : (
        <datalist id="tc-owners">{ownerOptions.map((o) => <option key={o} value={o} />)}</datalist>
      )}
      {!loading && tasks.length > 0 && (
        <div className="card tc-table-card">
          <table className="tc-table">
            <thead>
              <tr>
                <th>งาน</th>
                <th>ผู้รับผิดชอบ</th>
                <th>กำหนดส่ง</th>
                <th>ส่งแล้ว / เป้า</th>
                <th>สถานะ</th>
                <th>จัดการ</th>
              </tr>
            </thead>
            <tbody>
              {tasks.map((t) => {
                const multi = isMultiTask(t);
                const status = statusOf(t);
                const g = progressOf(t);
                const target = t.target || 1;
                const pieces = multi ? piecesOf(t, rows) : [];
                const fromCalendar = multi ? calendarPassed(t) : [];
                const late = t.due_date && t.due_date < todayKey && (status === 'TODO' || status === 'DOING' || status === 'REDO');
                const canSubmit = multi || status === 'TODO' || status === 'DOING' || status === 'REDO';
                const isOpen = !!open[t.id];
                const formOpen = submitting?.id === t.id;
                const sentIds = new Set(pieces.map(piecePostId));
                const choices = calendarPosts(t).filter((p) => !DONE_POST.has(p.status) && !sentIds.has(p.id));
                return (
                  <Fragment key={t.id}>
                    <tr className={`tc-tr tc-${status.toLowerCase()} ${late ? 'tc-late' : ''}`}>
                      <td data-label="งาน">
                        <div className="tc-title">{t.title}</div>
                        {t.detail && <div className="meta">{t.detail}</div>}
                      </td>
                      <td data-label="ผู้รับผิดชอบ">
                        <input
                          className="control tc-owner"
                          aria-label={`ผู้รับผิดชอบ ${t.title}`}
                          list="tc-owners"
                          defaultValue={t.owner}
                          placeholder={DEFAULT_OWNER}
                          disabled={busy}
                          onBlur={(e) => setOwner(t, e.target.value)}
                        />
                      </td>
                      <td data-label="กำหนดส่ง" className="tc-nowrap">
                        <span className={`tc-due ${late ? 'late' : ''}`}>{shortDate(t.due_date)}</span>
                        {t.due_date && status !== 'DONE' && status !== 'SUBMITTED' && (
                          <div className={`meta ${late ? 'tc-late-txt' : ''}`}>{dueText(t.due_date)}</div>
                        )}
                      </td>
                      <td data-label="ส่งแล้ว / เป้า">
                        <div className="tc-progress">
                          <div className="progress" style={{ flex: 1 }}>
                            <span style={{ width: `${Math.min(100, Math.round((g.sent / target) * 100))}%`, background: g.passed >= target ? 'var(--success-dark)' : undefined }} />
                          </div>
                          <span className="num tc-count">{g.sent}/{target}</span>
                        </div>
                        {multi && <div className="meta">ผ่าน {g.passed} · รอตรวจ {g.waiting}{g.redo ? ` · ให้แก้ ${g.redo}` : ''}</div>}
                      </td>
                      <td data-label="สถานะ"><span className={`badge ${taskBadgeClass(status)}`}>{TASK_STATUS_LABEL[status]}</span></td>
                      <td data-label="จัดการ">
                        <div className="tc-actions">
                          {canSubmit && !formOpen && (
                            <button className="btn sm success" disabled={busy} onClick={() => openForm(t)}>
                              {multi ? '+ ส่ง 1 ชิ้น' : status === 'REDO' ? 'ส่งงานอีกครั้ง' : 'ส่งงาน'}
                            </button>
                          )}
                          {!multi && status === 'TODO' && <button className="btn sm" disabled={busy} onClick={() => startTask(t)}>เริ่มทำ</button>}
                          {!multi && status === 'SUBMITTED' && isEditor && reviewButtons(t)}
                          {multi && (
                            <button className="btn sm" aria-expanded={isOpen} onClick={() => setOpen({ ...open, [t.id]: !isOpen })}>
                              {isOpen ? 'ซ่อนรายชิ้น' : `ดูรายชิ้น (${pieces.length + fromCalendar.length})`}
                            </button>
                          )}
                          {!t.tpl_key && <button className="btn sm danger" disabled={busy} onClick={() => removeTask(t)}>ลบ</button>}
                        </div>
                      </td>
                    </tr>
                    {(formOpen || (multi && isOpen) || (!multi && hasSubmission(t))) && (
                      <tr className="tc-detail-row">
                        <td colSpan={6}>
                          {!multi && hasSubmission(t) && submissionInfo(t)}
                          {multi && isOpen && (
                            pieces.length + fromCalendar.length ? (
                              <ol className="tc-pieces">
                                {pieces.map((x) => {
                                  const post = posts.find((p) => p.id === piecePostId(x));
                                  return (
                                    <li key={x.id}>
                                      <div className="tc-piece-main">
                                        {post ? <button className="tc-post" onClick={() => onOpenPost(post)}>{x.title}</button> : <b>{x.title}</b>}
                                        {submissionInfo(x)}
                                      </div>
                                      <span className={`badge ${taskBadgeClass(x.status)}`}>{TASK_STATUS_LABEL[x.status]}</span>
                                      <div className="tc-actions">
                                        {x.status === 'SUBMITTED' && isEditor && reviewButtons(x)}
                                        {x.status === 'REDO' && <button className="btn sm success" disabled={busy} onClick={() => openForm(t, x)}>ส่งชิ้นนี้อีกครั้ง</button>}
                                        {x.status !== 'DONE' && <button className="btn sm" disabled={busy} onClick={() => removeTask(x)}>ถอนชิ้นนี้</button>}
                                      </div>
                                    </li>
                                  );
                                })}
                                {fromCalendar.map((p) => (
                                  <li key={p.id}>
                                    <div className="tc-piece-main">
                                      <button className="tc-post" onClick={() => onOpenPost(p)}>{p.title}</button>
                                      <div className="meta">{shortDate(p.date)} · นับจากปฏิทิน ไม่ต้องส่งซ้ำ</div>
                                    </div>
                                    <span className="badge published">{POST_STATUS_TH[p.status]}</span>
                                  </li>
                                ))}
                              </ol>
                            ) : (
                              <div className="meta">ยังไม่มีชิ้นที่ส่ง · กด &quot;+ ส่ง 1 ชิ้น&quot; เมื่อทำเสร็จแต่ละชิ้น</div>
                            )
                          )}
                          {formOpen && submitting && (
                            <div className="tc-form">
                              <b>{submitting.pieceId ? `ส่งอีกครั้ง: ${submitting.title}` : multi ? `ส่งชิ้นที่ ${g.sent + g.redo + 1}` : 'ส่งงาน'}</b>
                              {multi && !submitting.pieceId && (
                                <>
                                  {choices.length > 0 && (
                                    <select
                                      className="control"
                                      aria-label="เลือกคลิปจากปฏิทิน"
                                      value={submitting.postId}
                                      onChange={(e) => setSubmitting({ ...submitting, postId: e.target.value })}
                                    >
                                      <option value="">เลือกคลิปจากปฏิทิน หรือพิมพ์ชื่อเองด้านล่าง</option>
                                      {choices.map((p) => <option key={p.id} value={p.id}>{shortDate(p.date)} · {p.title} ({POST_STATUS_TH[p.status]})</option>)}
                                    </select>
                                  )}
                                  {!submitting.postId && (
                                    <input
                                      className="control"
                                      placeholder="ชื่อชิ้นงาน"
                                      value={submitting.title}
                                      onChange={(e) => setSubmitting({ ...submitting, title: e.target.value })}
                                    />
                                  )}
                                </>
                              )}
                              <input
                                className="control"
                                placeholder="ลิงก์งาน (ถ้ามี) https://..."
                                value={submitting.link}
                                onChange={(e) => setSubmitting({ ...submitting, link: e.target.value })}
                              />
                              <textarea
                                className="control"
                                rows={2}
                                placeholder="หมายเหตุสั้นๆ (ถ้ามี)"
                                value={submitting.note}
                                onChange={(e) => setSubmitting({ ...submitting, note: e.target.value })}
                              />
                              <div className="tc-actions">
                                <button
                                  className="btn success"
                                  disabled={busy || (multi && !submitting.pieceId && !submitting.postId && !submitting.title.trim())}
                                  onClick={() => confirmSubmit(t)}
                                >
                                  {multi ? 'ยืนยันส่งชิ้นนี้' : 'ยืนยันส่งงาน'}
                                </button>
                                <button className="btn" disabled={busy} onClick={() => setSubmitting(null)}>ยกเลิก</button>
                              </div>
                            </div>
                          )}
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* (2) AI จะปล่อยงานอะไร */}
      <h2 className="board-section-title board-section-ai" style={{ marginTop: 22 }}>
        <span className="ai-badge">AI</span>2 · งานที่ AI จะปล่อยสัปดาห์นี้ <span className="num">({aiPosts.length})</span>
      </h2>
      <div className="card tc-ai">
        {days.map((d) => {
          const k = ymd(d);
          const items = aiPosts.filter((p) => p.date === k);
          const clips = items.filter((p) => p.format === 'วิดีโอ').length;
          return (
            <div className={`tc-day ${k === todayKey ? 'today' : ''}`} key={k}>
              <div className="tc-day-head">
                <b>{shortDate(d)}</b>
                <span className={`meta ${clips < AI_CLIPS_PER_DAY ? 'tc-late-txt' : ''}`}>คลิป {clips}/{AI_CLIPS_PER_DAY}</span>
              </div>
              {items.length ? items.map((p) => (
                <button key={p.id} className="chip chip-ai tc-chip" onClick={() => onOpenPost(p)}>
                  <span className="ai-badge">AI</span>{p.title}
                  <span className="tc-chip-st">{POST_STATUS_TH[p.status] || p.status}</span>
                </button>
              )) : <div className="meta">— ไม่มีคลิป AI ลงวันนี้ —</div>}
            </div>
          );
        })}
      </div>

      {/* (3) อะไรตกหล่น */}
      <h2 className="board-section-title" style={{ marginTop: 22 }}>
        3 · ตกหล่น / ต้องตามต่อ <span className="num">({misses.length})</span>
      </h2>
      <div className="card">
        {misses.length ? (
          <ul className="tc-miss">
            {misses.map((m, i) => (
              <li key={i}><span>{m.text}</span><span className="tc-who">{m.who}</span></li>
            ))}
          </ul>
        ) : (
          <div className="empty">ไม่มีงานตกหล่น 👍</div>
        )}
        <div className="meta">นับถึงวันนี้ ({shortDate(todayKey)}) · คลิป AI นับจากปฏิทินคอนเทนต์ · งานที่ไม่ได้กดส่งในแอปจะถือว่ายังไม่ส่ง</div>
      </div>
    </div>
  );
}
