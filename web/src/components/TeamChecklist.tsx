'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { addDays, parseDate, sortPostDate, ymd } from '@/lib/date-utils';
import { errMsg } from '@/lib/err';
import { LEAD_MONTH_GOAL, ORIGIN_LABEL, ORIGIN_NOTE, bkkToday, monthLeadCounts } from '@/lib/lead-metrics';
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
  updateTask,
  weekOfMonth,
  weekStartOf,
  type TeamTask,
} from '@/lib/team-tasks';
import type { Lead, Post, Role } from '@/lib/types';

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

type Miss = { text: string; who: string };

export default function TeamChecklist({
  posts,
  leads,
  me,
  role,
  onOpenPost,
}: {
  posts: Post[];
  leads: Lead[];
  me: string;
  role: Role;
  onOpenPost: (p: Post) => void;
}) {
  const todayKey = bkkToday();
  const [monday, setMonday] = useState(() => weekStartOf(parseDate(todayKey) || new Date()));
  const weekKey = ymd(monday);
  const sunday = addDays(monday, 6);
  const sundayKey = ymd(sunday);
  const isThisWeek = weekKey === ymd(weekStartOf(parseDate(todayKey) || new Date()));

  // งานของสัปดาห์ที่โหลดล่าสุด · loading = ยังไม่ได้ข้อมูลของสัปดาห์ที่เลือก
  const [loaded, setLoaded] = useState<{ week: string; tasks: TeamTask[] } | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState<{ id: string; note: string; link: string } | null>(null);
  const loading = loaded?.week !== weekKey;
  const tasks = loading ? [] : loaded.tasks;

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
  const aiClipsDone = aiPosts.filter((p) => p.format === 'วิดีโอ' && DONE_POST.has(p.status));
  const pbPosts = weekPosts.filter((p) => p.is_personal_brand);
  const pbDone = pbPosts.filter((p) => DONE_POST.has(p.status));

  const leadMonth = weekKey.slice(0, 7);
  const leadCounts = monthLeadCounts(leads, leadMonth);
  const leadGoal = LEAD_MONTH_GOAL[leadMonth];

  function autoCount(t: TeamTask): number | null {
    if (t.auto === 'ai_clips') return aiClipsDone.length;
    if (t.auto === 'personal_brand') return pbDone.length;
    return null;
  }
  function countOf(t: TeamTask) {
    return autoCount(t) ?? t.done_count ?? 0;
  }

  // ---------- ตกหล่น ----------
  const misses: Miss[] = [];
  if (!loading && !tasks.length && !error) misses.push({ text: 'ยังไม่ได้สร้างเช็กลิสต์ของสัปดาห์นี้', who: REVIEWER });
  for (const t of tasks) {
    const late = t.due_date && t.due_date < todayKey;
    if (t.status === 'REDO') misses.push({ text: `${t.title} · ถูกให้แก้ ยังไม่ส่งใหม่${t.review_note ? ` (${t.review_note})` : ''}`, who: t.owner || DEFAULT_OWNER });
    else if (late && (t.status === 'TODO' || t.status === 'DOING')) misses.push({ text: `${t.title} · เลยกำหนดส่ง ${shortDate(t.due_date)} ยังไม่กดส่งงาน`, who: t.owner || DEFAULT_OWNER });
    else if (t.status === 'SUBMITTED') misses.push({ text: `${t.title} · ส่งแล้ว รอตรวจ`, who: REVIEWER });
    if (t.target && t.due_date && t.due_date <= todayKey && t.status !== 'DONE' && countOf(t) < t.target) {
      misses.push({ text: `${t.title} · ได้ ${countOf(t)}/${t.target} ยังไม่ถึงเป้า`, who: t.owner || DEFAULT_OWNER });
    }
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

  const doneTasks = tasks.filter((t) => t.status === 'DONE').length;
  const sentTasks = tasks.filter((t) => t.status === 'SUBMITTED' || t.status === 'DONE').length;
  const isEditor = role === 'editor';
  const wom = weekOfMonth(monday);

  // ---------- actions ----------
  function startTask(t: TeamTask) {
    void act(() => updateTask(t, { status: 'DOING' }, me, 'TASK_START'));
  }
  function confirmSubmit(t: TeamTask) {
    if (!submitting) return;
    const count = countOf(t);
    void act(async () => {
      await updateTask(
        t,
        {
          status: 'SUBMITTED',
          done_count: count,
          submit_note: submitting.note.trim(),
          submit_link: submitting.link.trim(),
          submitted_by: t.owner || me,
          submitted_at: new Date().toISOString(),
        },
        me,
        'TASK_SUBMIT',
        `${t.target ? `${count}/${t.target} · ` : ''}${submitting.note.trim()}`,
      );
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
  function bump(t: TeamTask, delta: number) {
    const next = Math.max(0, (t.done_count || 0) + delta);
    void act(() => updateTask(t, { done_count: next, status: t.status === 'TODO' ? 'DOING' : t.status }, me));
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
    void act(() => deleteTask(t, me));
  }

  const ownerOptions = Array.from(new Set([...TEAM_MEMBERS, ...tasks.map((t) => t.owner).filter(Boolean)]));

  return (
    <div className="tc">
      <div className="calendar-head">
        <div>
          <h2 style={{ marginBottom: 2 }}>เช็กลิสต์ทีม Marketing</h2>
          <div className="meta">
            สัปดาห์ที่ {wom} ของ {MONTHS_SHORT[monday.getMonth()]} · {shortDate(monday)} – {shortDate(sunday)} · ส่งงานภายในศุกร์ · ปันตรวจ
          </div>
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
          <div className="kpi-title">คลิป AI อนุมัติ/โพสต์</div>
          <div className="kpi-value">{aiClipsDone.length}<span className="tc-of">/{AI_CLIPS_PER_DAY * 7}</span></div>
          <div className="meta">ในปฏิทินสัปดาห์นี้ {aiPosts.length} ชิ้น</div>
        </div>
        <div className="card kpi-cell">
          <div className="kpi-title">Personal brand</div>
          <div className="kpi-value">{pbDone.length}<span className="tc-of">/4–5</span></div>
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
        1 · งานทีม Marketing สัปดาห์นี้ <span className="num">({tasks.length})</span>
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
      <div className="tc-list">
        {!loading && tasks.map((t) => {
          const auto = autoCount(t);
          const count = countOf(t);
          const pct = t.target ? Math.min(100, Math.round((count / t.target) * 100)) : 0;
          const late = t.due_date && t.due_date < todayKey && (t.status === 'TODO' || t.status === 'DOING' || t.status === 'REDO');
          const counted = t.auto === 'ai_clips' ? aiClipsDone : t.auto === 'personal_brand' ? pbDone : [];
          const canSubmit = t.status === 'TODO' || t.status === 'DOING' || t.status === 'REDO';
          return (
            <div className={`card tc-task tc-${t.status.toLowerCase()} ${late ? 'tc-late' : ''}`} key={t.id}>
              <div className="tc-top">
                <div className="tc-title">
                  <span className={`tc-check ${t.status === 'DONE' ? 'on' : ''}`} aria-hidden>{t.status === 'DONE' ? '✓' : ''}</span>
                  {t.title}
                </div>
                <span className={`badge ${taskBadgeClass(t.status)}`}>{TASK_STATUS_LABEL[t.status]}</span>
              </div>
              <div className="meta">
                {t.day_label} · กำหนดส่ง {shortDate(t.due_date)}{late ? <b className="tc-late-txt"> · เลยกำหนด</b> : null}
              </div>
              {t.detail && <div className="meta">{t.detail}</div>}

              <div className="tc-row">
                <label className="meta" htmlFor={`own-${t.id}`}>ผู้รับผิดชอบ</label>
                <input
                  id={`own-${t.id}`}
                  className="control tc-owner"
                  list="tc-owners"
                  defaultValue={t.owner}
                  placeholder={DEFAULT_OWNER}
                  disabled={busy}
                  onBlur={(e) => setOwner(t, e.target.value)}
                />
              </div>

              {t.auto === 'leads' && (
                <div className="tc-leads">
                  <div>
                    ลีดเดือน {MONTHS_SHORT[Number(leadMonth.slice(5)) - 1]}: <b>{leadCounts.buy}</b>
                    {leadGoal ? ` / ${leadGoal.leads} เบอร์` : ' (ยังไม่ตั้งเป้า)'}
                  </div>
                  <div className="meta">
                    {ORIGIN_LABEL.ad} {leadCounts.ad}{leadGoal?.ad ? `/${leadGoal.ad}` : ''} · {ORIGIN_LABEL.organic} {leadCounts.organic}{leadGoal?.organic ? `/${leadGoal.organic}` : ''} · {ORIGIN_NOTE}
                  </div>
                  {leadGoal && (
                    <div className="progress" style={{ marginTop: 6 }}>
                      <span style={{ width: `${Math.min(100, Math.round((leadCounts.buy / leadGoal.leads) * 100))}%` }} />
                    </div>
                  )}
                </div>
              )}

              {t.target ? (
                <div className="tc-progress">
                  <div className="progress" style={{ flex: 1 }}>
                    <span style={{ width: `${pct}%`, background: count >= t.target ? 'var(--success-dark)' : undefined }} />
                  </div>
                  <span className="num tc-count">{count}/{t.target}</span>
                  {auto === null && canSubmit && (
                    <>
                      <button className="btn sm" disabled={busy || !t.done_count} onClick={() => bump(t, -1)} aria-label="ลดจำนวน">−</button>
                      <button className="btn sm" disabled={busy} onClick={() => bump(t, 1)} aria-label="เพิ่มจำนวน">+</button>
                    </>
                  )}
                </div>
              ) : null}
              {auto !== null && (
                <details className="tc-counted">
                  <summary className="meta">นับอัตโนมัติจากปฏิทิน ({counted.length} ชิ้น) · กดดูรายการ</summary>
                  {counted.length ? counted.map((p) => (
                    <button key={p.id} className="tc-post" onClick={() => onOpenPost(p)}>
                      {shortDate(p.date)} · {p.title} <span className="meta">({POST_STATUS_TH[p.status] || p.status})</span>
                    </button>
                  )) : <div className="meta">ยังไม่มี{t.auto === 'personal_brand' ? ' · ติ๊ก "Personal brand" ในหน้าแก้คอนเทนต์ของคลิปนั้น' : ''}</div>}
                </details>
              )}

              {(t.submitted_at || t.submit_note || t.submit_link) && (
                <div className="tc-sub">
                  ส่งโดย {t.submitted_by || '-'} · {stamp(t.submitted_at)}
                  {t.submit_note && <> · {t.submit_note}</>}
                  {t.submit_link && /^https?:\/\//i.test(t.submit_link) && <> · <a href={t.submit_link} target="_blank" rel="noreferrer">ลิงก์งาน</a></>}
                </div>
              )}
              {t.status === 'REDO' && t.review_note && <div className="tc-redo-note">ปันให้แก้: {t.review_note}</div>}
              {t.status === 'DONE' && t.reviewed_by && <div className="meta">ตรวจผ่านโดย {t.reviewed_by} · {stamp(t.reviewed_at)}</div>}

              {submitting?.id === t.id ? (
                <div className="tc-form">
                  <textarea
                    className="control"
                    rows={2}
                    placeholder="สรุปสั้นๆ ว่าทำอะไรไปบ้าง"
                    value={submitting.note}
                    onChange={(e) => setSubmitting({ ...submitting, note: e.target.value })}
                  />
                  <input
                    className="control"
                    placeholder="ลิงก์งาน (ถ้ามี) https://..."
                    value={submitting.link}
                    onChange={(e) => setSubmitting({ ...submitting, link: e.target.value })}
                  />
                  <div className="tc-actions">
                    <button className="btn success" disabled={busy} onClick={() => confirmSubmit(t)}>ยืนยันส่งงาน</button>
                    <button className="btn" disabled={busy} onClick={() => setSubmitting(null)}>ยกเลิก</button>
                  </div>
                </div>
              ) : (
                <div className="tc-actions">
                  {t.status === 'TODO' && <button className="btn sm" disabled={busy} onClick={() => startTask(t)}>เริ่มทำ</button>}
                  {canSubmit && (
                    <button className="btn sm success" disabled={busy} onClick={() => setSubmitting({ id: t.id, note: t.submit_note || '', link: t.submit_link || '' })}>
                      {t.status === 'REDO' ? 'ส่งงานอีกครั้ง' : 'ส่งงาน'}
                    </button>
                  )}
                  {t.status === 'SUBMITTED' && isEditor && (
                    <>
                      <button className="btn sm success" disabled={busy} onClick={() => approve(t)}>ผ่าน</button>
                      <button className="btn sm danger" disabled={busy} onClick={() => sendBack(t)}>ให้แก้</button>
                    </>
                  )}
                  {!t.tpl_key && <button className="btn sm danger" disabled={busy} onClick={() => removeTask(t)}>ลบ</button>}
                </div>
              )}
            </div>
          );
        })}
      </div>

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
