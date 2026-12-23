'use client';
/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * หน้า "ทีม Ads · ฉบับเต็ม" — แสดงข้อมูลทั้งหมดจาก Artifact "Wuling Chonburi Ads Team"
 * (Alex · Beary · Susan ฝ่ายวัดผล) ข้อมูลมาจาก data/agent-sync/ads-team.json → agent_reports (id adsteam-*)
 * โครงข้อมูลใน Artifact เปลี่ยนได้ตลอด จึงเขียนให้ทนทาน: ช่องไหนไม่มีก็ข้าม และส่วนที่ไม่รู้จักแสดงแบบทั่วไป (AnyView)
 */
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { fetchAdsTeam } from '@/lib/data-client';
import { ReportCard } from '@/components/AgentReportPage';
import { ChartColumn, ChartLine, GraduationCap, LayoutDashboard, Lightbulb, ScrollText, Wallet, type LucideIcon } from 'lucide-react';
import type { AgentReport, Lead } from '@/lib/types';
import { LEAD_MONTH_GOAL, ORIGIN_LABEL, ORIGIN_NOTE, bkkMonth, costPerAdLead, isBuyLead, leadOrigin, monthLeadCounts } from '@/lib/lead-metrics';

type Bundle = Awaited<ReturnType<typeof fetchAdsTeam>>;

const TH_M = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const isNum = (v: any): v is number => typeof v === 'number' && isFinite(v);
const baht = (v: any) => (isNum(v) ? '฿' + Math.round(v).toLocaleString('th-TH') : v == null ? '–' : String(v));
const bahtc = (v: any) => (isNum(v) ? (v < 10 ? '฿' + v.toFixed(2) : baht(v)) : '–');
const n0 = (v: any) => (isNum(v) ? v.toLocaleString('th-TH') : v == null ? '–' : String(v));
function thDate(iso?: string | null) {
  if (!iso || !/^\d{4}-\d{2}-\d{2}/.test(iso)) return iso || '–';
  const d = new Date(iso.slice(0, 10) + 'T00:00:00');
  return d.getDate() + ' ' + TH_M[d.getMonth()];
}
function thDateTime(iso?: string | null) {
  if (!iso) return '–';
  const d = new Date(iso);
  if (isNaN(+d)) return iso;
  const b = new Date(d.getTime() + 7 * 3600e3); // แสดงเวลาไทยเสมอ
  return `${b.getUTCDate()} ${TH_M[b.getUTCMonth()]} ${String(b.getUTCHours()).padStart(2, '0')}:${String(b.getUTCMinutes()).padStart(2, '0')}`;
}
const pctChange = (cur: any, prev: any) => (isNum(cur) && isNum(prev) && prev ? ((cur - prev) / prev) * 100 : null);

const C = {
  spend: '#2a78d6',
  phone: '#12906a',
  chat: '#d9762b',
  eng: '#7b5cc4',
  bad: '#c23b3b',
  warn: '#b57a00',
  good: '#12906a',
  mute: '#9ca3af',
};
const GCOL: Record<string, string> = {
  MSG18: '#2a78d6',
  DARION: '#3e9e4f',
  EKSION: '#7b5cc4',
  EVENT: '#d9762b',
  RENT: '#1b9aa8',
  OTHER: '#8a8f98',
  AWN: '#b58b00',
  FOLLOW: '#c4508a',
  PORTA: '#2a78d6',
  MINI: '#e0699a',
};
const gcol = (k: string, i = 0) => GCOL[k] || (k === 'OLD' ? '#374151' : null) || ['#2a78d6', '#3e9e4f', '#7b5cc4', '#d9762b', '#1b9aa8', '#b58b00', '#c4508a', '#8a8f98', '#0f4c81', '#9bc53d', '#e4572e', '#5d4037'][i % 12];

/* ---------------- small UI ---------------- */
function Pill({ tone = 'mute', children }: { tone?: string; children: ReactNode }) {
  return <span className={`at-pill at-${tone}`}>{children}</span>;
}
function Grade({ g }: { g: any }) {
  if (g == null || g === '') return null;
  const s = String(g);
  const letter = /^[ABCDXN]/.test(s) ? s[0] : '';
  return (
    <span className={`at-grade at-g${letter || 'N'}`} title={s}>
      {letter || s.slice(0, 6)}
    </span>
  );
}
function Panel({ title, right, children, tone }: { title?: ReactNode; right?: ReactNode; children: ReactNode; tone?: 'lede' }) {
  return (
    <div className={tone === 'lede' ? 'at-lede' : 'card at-panel'}>
      {(title || right) && (
        <div className="at-panel-head">
          {title && <h2>{title}</h2>}
          {right}
        </div>
      )}
      {children}
    </div>
  );
}
function Kpi({ l, v, tone, d }: { l: string; v: ReactNode; tone?: string; d?: ReactNode }) {
  return (
    <div className="at-kpi">
      <p className="l">{l}</p>
      <p className={`v ${tone || ''}`}>{v}</p>
      {d}
    </div>
  );
}
function Delta({ cur, prev, lowerBetter }: { cur: any; prev: any; lowerBetter?: boolean }) {
  const d = pctChange(cur, prev);
  if (d == null) return <p className="at-d">ช่วงก่อน –</p>;
  const up = d >= 0;
  const good = lowerBetter ? !up : up;
  return (
    <p className={`at-d ${Math.abs(d) < 3 ? '' : good ? 'good' : 'bad'}`}>
      {up ? '▲' : '▼'} {Math.abs(d).toFixed(0)}% จากช่วงก่อน
    </p>
  );
}
function Bar({ pct, color, marker }: { pct: number; color: string; marker?: number }) {
  return (
    <div className="at-bar">
      <i style={{ width: Math.max(0, Math.min(100, pct)) + '%', background: color }} />
      {marker != null && <b style={{ left: Math.min(100, marker) + '%' }} title="ควรอยู่ตรงนี้ตามจำนวนวัน" />}
    </div>
  );
}
function Agent({ code, name }: { code: string; name: string }) {
  return (
    <div className="at-agent">
      <span>{code}</span>
      {name}
    </div>
  );
}

/* ---------- generic renderer: แสดงทุกช่องที่ไม่มีหน้าจอเฉพาะ ---------- */
const KEY_TH: Record<string, string> = {
  title: 'หัวข้อ',
  body: 'รายละเอียด',
  note: 'หมายเหตุ',
  status: 'สถานะ',
  date: 'วันที่',
  updated_at: 'อัปเดต',
  made_at: 'ทำเมื่อ',
  period: 'ช่วง',
  spend: 'งบ',
  budget: 'งบ',
  daily: 'งบ/วัน',
  chats: 'แชท',
  leads_buy: 'ลีดซื้อ',
  leads_rent: 'ลีดเช่า',
  hot_buy: 'ร้อนซื้อ',
  verdict: 'ผลสรุป',
  recommendation: 'คำแนะนำ',
  decisions: 'การตัดสินใจ',
  actions: 'สิ่งที่ทำ',
  impact: 'ผลกระทบ',
  sources: 'แหล่งข้อมูล',
  what: 'อะไร',
  when: 'เมื่อไร',
  why: 'เหตุผล',
  alex: 'Alex',
  beary: 'Beary',
  susan: 'Susan',
  pan_todo: 'ปันต้องทำ',
  measure: 'ฝ่ายวัดผล',
  handoffs: 'ส่งต่อ',
  goal: 'เป้า',
  kpis: 'KPI',
  phases: 'ช่วงเวลา',
  proposals: 'ข้อเสนอ',
  open_questions: 'คำถามค้าง',
  approach: 'แนวทาง',
  status_note: 'สถานะล่าสุด',
  rules: 'กติกา',
  headline: 'สรุป',
  summary: 'รายละเอียด',
};
const keyTh = (k: string) => KEY_TH[k] || k.replace(/_/g, ' ');
function fmtScalar(k: string, v: any) {
  if (typeof v === 'boolean') return v ? 'ใช่' : 'ไม่';
  if (typeof v === 'number' && /spend|budget|cpl|cost|daily|baht|cap/.test(k)) return baht(v);
  if (typeof v === 'number') return n0(v);
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v)) return thDateTime(v);
  return String(v);
}
function AnyView({ v, k = '', depth = 0 }: { v: any; k?: string; depth?: number }): ReactNode {
  if (v == null || v === '') return <span className="at-mute">–</span>;
  if (typeof v !== 'object') return <span>{fmtScalar(k, v)}</span>;
  if (Array.isArray(v)) {
    if (!v.length) return <span className="at-mute">–</span>;
    if (v.every((x) => x == null || typeof x !== 'object'))
      return (
        <ul className="at-rules">
          {v.map((x, i) => (
            <li key={i}>{fmtScalar(k, x)}</li>
          ))}
        </ul>
      );
    const objs = v.filter((x) => x && typeof x === 'object' && !Array.isArray(x));
    const keys = Array.from(new Set(objs.flatMap((o) => Object.keys(o))));
    const simple = keys.length <= 8 && objs.every((o) => Object.values(o).every((x) => x == null || typeof x !== 'object' || (Array.isArray(x) && x.every((y) => typeof y !== 'object'))));
    if (simple)
      return (
        <div className="at-tbl">
          <table>
            <thead>
              <tr>
                {keys.map((kk) => (
                  <th key={kk}>{keyTh(kk)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {objs.map((o, i) => (
                <tr key={i}>
                  {keys.map((kk) => (
                    <td key={kk} className={typeof o[kk] === 'number' ? 'r' : 'w'}>
                      {Array.isArray(o[kk]) ? o[kk].join(' · ') : o[kk] == null ? '–' : fmtScalar(kk, o[kk])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    return (
      <div className="at-stack">
        {v.map((x, i) => (
          <div key={i} className="at-subcard">
            <AnyView v={x} k={k} depth={depth + 1} />
          </div>
        ))}
      </div>
    );
  }
  const entries = Object.entries(v).filter(([, x]) => x != null && x !== '');
  return (
    <div className="at-dl">
      {entries.map(([kk, x]) =>
        x && typeof x === 'object' && depth < 4 && (Array.isArray(x) ? x.some((y) => typeof y === 'object') : Object.keys(x).length > 3) ? (
          <details key={kk} className="at-dl-sub">
            <summary>{keyTh(kk)}</summary>
            <AnyView v={x} k={kk} depth={depth + 1} />
          </details>
        ) : (
          <div key={kk} className="at-dl-row">
            <span className="at-dl-k">{keyTh(kk)}</span>
            <div className="at-dl-v">
              <AnyView v={x} k={kk} depth={depth + 1} />
            </div>
          </div>
        )
      )}
    </div>
  );
}
function MoreBox({ title, v }: { title: string; v: any }) {
  if (v == null) return null;
  return (
    <details className="card at-panel at-more">
      <summary>{title}</summary>
      <div style={{ marginTop: 10 }}>
        <AnyView v={v} />
      </div>
    </details>
  );
}

/* ---------------- SVG charts ---------------- */
type Series = { label: string; color: string; values: (number | null)[] };
function ComboChart({
  labels,
  bars = [],
  lines = [],
  stacked,
  height = 220,
  fmtLeft = (v: number) => (v >= 1000 ? '฿' + (v / 1000).toFixed(v >= 10000 ? 0 : 1) + 'k' : '฿' + Math.round(v)),
  fmtRight = (v: number) => String(Math.round(v * 10) / 10),
  rightAxis = true,
}: {
  labels: string[];
  bars?: Series[];
  lines?: Series[];
  stacked?: boolean;
  height?: number;
  fmtLeft?: (v: number) => string;
  fmtRight?: (v: number) => string;
  rightAxis?: boolean;
}) {
  const [hover, setHover] = useState<number | null>(null);
  // วัดความกว้างจริงของกล่อง แล้ววาดกราฟตามนั้น (ตัวหนังสือในกราฟไม่ยืด/บีบตามจอ)
  const box = useRef<HTMLDivElement>(null);
  const [bw0, setBw0] = useState(720);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setBw0(Math.max(280, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const W = bw0,
    H = height,
    pl = 46,
    pr = rightAxis && lines.length ? 40 : 10,
    pt = 10,
    pb = 26;
  const n = labels.length || 1;
  const cw = (W - pl - pr) / n;
  const bmax = Math.max(
    1,
    ...labels.map((_, i) =>
      stacked ? bars.reduce((s, b) => s + (b.values[i] || 0), 0) : Math.max(0, ...bars.map((b) => b.values[i] || 0))
    )
  );
  const lmax = Math.max(1, ...lines.flatMap((l) => l.values.filter(isNum)));
  const y = (v: number, m: number) => pt + (H - pt - pb) * (1 - v / m);
  const ticks = [0, 0.5, 1];
  const step = Math.ceil(n / Math.max(4, Math.floor(W / 70)));
  const bw = Math.min(34, (cw * 0.7) / (stacked ? 1 : Math.max(1, bars.length)));
  return (
    <div className="at-chart" ref={box} onMouseLeave={() => setHover(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: H, display: 'block' }} role="img">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pl} x2={W - pr} y1={y(bmax * t, bmax)} y2={y(bmax * t, bmax)} stroke="#e5e7eb" />
            {bars.length > 0 && (
              <text x={pl - 6} y={y(bmax * t, bmax) + 4} textAnchor="end" fontSize="11" fill="#9ca3af">
                {fmtLeft(bmax * t)}
              </text>
            )}
            {rightAxis && lines.length > 0 && (
              <text x={W - pr + 6} y={y(lmax * t, lmax) + 4} fontSize="11" fill="#9ca3af">
                {fmtRight(lmax * t)}
              </text>
            )}
          </g>
        ))}
        {labels.map((lb, i) => {
          const x0 = pl + i * cw;
          let acc = 0;
          return (
            <g key={i} onMouseEnter={() => setHover(i)}>
              <rect x={x0} y={pt} width={cw} height={H - pt - pb} fill={hover === i ? 'rgba(42,120,214,.06)' : 'transparent'} />
              {bars.map((b, j) => {
                const v = b.values[i] || 0;
                if (!v) return null;
                const top = stacked ? y(acc + v, bmax) : y(v, bmax);
                const bot = stacked ? y(acc, bmax) : y(0, bmax);
                const x = stacked ? x0 + (cw - bw) / 2 : x0 + (cw - bw * bars.length) / 2 + j * bw;
                acc += v;
                return <rect key={j} x={x} y={top} width={bw - 1} height={Math.max(1, bot - top)} rx={2} fill={b.color} />;
              })}
              {i % step === 0 && (
                <text x={x0 + cw / 2} y={H - 8} textAnchor="middle" fontSize="11" fill="#9ca3af">
                  {lb}
                </text>
              )}
            </g>
          );
        })}
        {lines.map((l, j) => {
          const pts = l.values
            .map((v, i) => (isNum(v) ? `${pl + i * cw + cw / 2},${rightAxis ? y(v, lmax) : y(v, bmax)}` : null))
            .filter(Boolean);
          return (
            <g key={j} pointerEvents="none">
              <polyline points={pts.join(' ')} fill="none" stroke={l.color} strokeWidth={2} strokeDasharray={l.label.startsWith('เป้า') ? '5 4' : undefined} />
              {!l.label.startsWith('เป้า') &&
                l.values.map((v, i) => (isNum(v) ? <circle key={i} cx={pl + i * cw + cw / 2} cy={rightAxis ? y(v, lmax) : y(v, bmax)} r={2.6} fill={l.color} /> : null))}
            </g>
          );
        })}
      </svg>
      {hover != null && (
        <div className="at-tip">
          <b>{labels[hover]}</b>
          {[...bars, ...lines].map((s) =>
            s.values[hover] == null ? null : (
              <div key={s.label}>
                <i style={{ background: s.color }} /> {s.label}: {bars.includes(s) ? fmtLeft(s.values[hover] as number) : fmtRight(s.values[hover] as number)}
              </div>
            )
          )}
        </div>
      )}
    </div>
  );
}
function Legend({ items }: { items: [string, string][] }) {
  return (
    <div className="at-legend">
      {items.map(([l, c]) => (
        <span key={l}>
          <i style={{ background: c }} />
          {l}
        </span>
      ))}
    </div>
  );
}
function Spark({ vals, color }: { vals: number[]; color: string }) {
  const W = 112,
    H = 26,
    max = Math.max(1, ...vals),
    bw = W / vals.length;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} aria-hidden="true">
      {vals.map((v, i) => {
        const hh = v ? Math.max(2, (v / max) * (H - 2)) : 1;
        return <rect key={i} x={i * bw + 1.5} y={H - hh} width={bw - 3} height={hh} rx={1.5} fill={v ? color : '#e5e7eb'} />;
      })}
    </svg>
  );
}

/* ================= TABS ================= */
const TABS: [string, string, LucideIcon, string][] = [
  ['overview', 'ภาพรวม', LayoutDashboard, 'ภาพรวม'],
  ['perf', 'ผลรายแคมเปญ', ChartColumn, 'แคมเปญ'],
  ['alex', 'Alex · วิเคราะห์', ChartLine, 'Alex'],
  ['beary', 'Beary · งบ & การแก้ไขโฆษณา', Wallet, 'Beary'],
  ['susan', 'Susan · ไอเดีย & กลุ่มเป้าหมาย', Lightbulb, 'Susan'],
  ['learn', 'เรียนรู้', GraduationCap, 'เรียนรู้'],
  ['log', 'บันทึก', ScrollText, 'บันทึก'],
];

// การ์ดบทวิเคราะห์ 45 วันของ Alex/Beary (data/agent-sync/ads.json) — รวมเข้ามาในหน้านี้แทนหน้า "การ์ดสรุปโฆษณา" เดิม
// ส่วนที่ซ้ำกับข้อมูลจาก Artifact เลือกแสดงแบบเดียว: daily_spend ไม่แสดง (ใช้กราฟรายวันของ Artifact ที่แยกซื้อ/เช่า)
type Cards = Record<string, AgentReport | undefined>;
function Card45({ c, leads }: { c?: AgentReport; leads: Lead[] }) {
  return c ? <ReportCard report={c} leads={leads} /> : null;
}

export default function AdsTeamPage({ initial, reports = [], leads = [] }: { initial?: Bundle; reports?: AgentReport[]; leads?: Lead[] } = {}) {
  const cards: Cards = useMemo(
    () => Object.fromEntries(reports.filter((r) => r.agent === 'ADS' && !r.id.startsWith('adsteam-')).map((r) => [r.section, r])),
    [reports]
  );
  const [bundle, setBundle] = useState<Bundle | null>(initial || null);
  const [err, setErr] = useState<string | null>(null);
  const [tab, setTab] = useState(() => {
    try {
      return (typeof window !== 'undefined' && localStorage.getItem('adsteam.tab')) || 'overview';
    } catch {
      return 'overview';
    }
  });
  useEffect(() => {
    if (initial) return;
    fetchAdsTeam()
      .then(setBundle)
      .catch((e) => setErr(e?.message || String(e)));
  }, [initial]);
  const pick = (k: string) => {
    setTab(k);
    try {
      localStorage.setItem('adsteam.tab', k);
    } catch {}
  };

  const R: any = bundle?.report?.payload;
  const P: any = bundle?.perf?.payload;
  // ผลรายแคมเปญจริงจาก Meta (ads-campaigns.json) — ใช้แทนกลุ่มแคมเปญเก่าของ Artifact ถ้ามี
  const CP: any = (bundle as any)?.campaigns?.payload;
  // ยอดจองจริง (Wuling Cash Flow) เทียบเบอร์ลีด — data/agent-sync/bookings.json
  const BK: any = (bundle as any)?.bookings?.payload;
  const PROPS: any[] = (bundle?.proposals?.payload as any)?.items || [];
  const IDEAS: any[] = (bundle?.ideas?.payload as any)?.items || [];
  const LOG: any[] = (bundle?.log?.payload as any)?.items || [];
  const source = bundle?.report?.source || 'https://claude.ai/artifact/EiRWpB6rQ2FnXtfAqRcbSC';

  if (err) return <div className="card"><div className="empty">โหลดข้อมูลทีม Ads ไม่สำเร็จ: {err}</div></div>;
  if (!bundle) return <div className="card"><div className="empty">กำลังโหลดข้อมูลทีม Ads…</div></div>;
  if (!R)
    return (
      <div className="card">
        <div className="empty">ยังไม่มีข้อมูลจาก Artifact ทีม Ads — รอ sync รอบถัดไป (data/agent-sync/ads-team.json)</div>
      </div>
    );

  const pending = 0; // ปันสั่ง 7 ธ.ค. 2569: Beary ทำงานเอง 100% ไม่มีคิวรออนุมัติแล้ว
  const nowMonth = bkkMonth();
  // ตัวเลข mtd ของรายงานเป็นของเดือนก่อน (เช่น ทีม Ads ตั้งเป้า ธ.ค. แล้วแต่ mtd ยังเป็น พ.ย.)
  // → แสดงเดือนปัจจุบันแบบนับสด (CRM + Meta) และย้ายตัวเลขเดือนก่อนไปไว้ในกล่องปิดเดือนที่ติดป้ายชัด
  const mtdMonth: string = R.mtd?.month || R.month || '';
  const staleMtd = !!mtdMonth && mtdMonth < nowMonth;
  const newMonth = staleMtd || (!!R.month && nowMonth > R.month && R.goal?.month !== nowMonth);
  const prevMonth = staleMtd ? mtdMonth : R.month;
  const cpk = R.mtd?.checkpoint || {};
  const prevGoal = staleMtd
    ? { phones: cpk.leads_buy, budget_cap: R.mtd?.cap ?? cpk.spend_max, phones_label: `ลีดซื้อ ${thMonth(mtdMonth)}` }
    : R.goal;
  const G = MONTH_GOAL[nowMonth];
  const cpUntil: string | undefined = CP?.daily_total?.length ? CP.daily_total[CP.daily_total.length - 1].date : undefined;
  return (
    <div className="at-wrap">
      <div className="agent-header agent-ads">
        <span className="agent-badge">ADS</span>
        <div>
          <h1 style={{ margin: 0 }}>{newMonth || G
              ? G
                ? `เป้า ${TH_MON[+nowMonth.slice(5) - 1]} ${n0(G.leads)} ลีดซื้อ · งบไม่เกิน ${baht(G.cap)} (${baht(G.daily)}/วัน)`
                : `ทีม Ads · ${thMonth(nowMonth)} · เป้ารอปันกำหนด`
              : R.goal?.title || 'ทีม Ads · ฉบับเต็ม'}</h1>
          <div className="meta">
            อัปเดต {thDateTime(R.generated_at)} · ข้อมูลโฆษณาถึง {thDate(newMonth && cpUntil ? cpUntil : R.data_until)} · ลีดจาก{' '}
            {`Supabase crm (นับสดตั้งแต่ 1 ${TH_MON[+nowMonth.slice(5) - 1]})`} ·{' '}
            {R.run_type === 'scheduled' ? 'รอบอัตโนมัติ' : 'รอบสั่งงานเอง'} ·{' '}
            <a href={source} target="_blank" rel="noopener noreferrer">
              เปิด Artifact ↗
            </a>
          </div>
        </div>
      </div>

      {/* เดือนปัจจุบันใช้แถบนับสดเสมอ (ไม่ใช้ตัวเลขลีดที่ทีม Ads เขียนค้างไว้ใน ads-team.json) */}
      <NewMonthStrip month={nowMonth} CP={CP} leads={leads} mtd={R.mtd} />
      {newMonth && (
          <details className="card at-prevmonth">
            <summary>
              <b>สรุปปิดเดือน {thMonth(prevMonth)} (เดือนที่แล้ว)</b>
              <span>
                {prevGoal?.phones_label || 'ลีดซื้อ'} {n0(R.mtd?.phones ?? R.mtd?.leads_buy)}/{n0(prevGoal?.phones)} · งบ {baht(R.mtd?.spend)}/{baht(prevGoal?.budget_cap)} · {baht(R.mtd?.cpl)}/ลีด
              </span>
            </summary>
            <GoalStrip R={R} bare goal={prevGoal} month={prevMonth} />
          </details>
      )}

      <nav className="at-tabs" role="tablist">
        {TABS.map(([k, l, Icon, short]) => (
          <button key={k} role="tab" aria-label={l} aria-selected={tab === k} onClick={() => pick(k)}>
            <Icon size={17} strokeWidth={2.2} aria-hidden="true" />
            <span className="lg">{l}</span>
            <span className="sm">{short}</span>
            {k === 'beary' && pending > 0 && <span className="at-count">{pending}</span>}
          </button>
        ))}
      </nav>

      <section className="at-sec">
        {tab === 'overview' && <Overview R={R} CP={CP} PROPS={PROPS} go={pick} cards={cards} leads={leads} oldMonth={staleMtd ? mtdMonth : undefined} BK={BK} />}
        {tab === 'perf' && <Perf P={CP || P} />}
        {tab === 'alex' && <AlexTab R={R} cards={cards} leads={leads} />}
        {tab === 'beary' && <BearyTab R={R} PROPS={PROPS} cards={cards} leads={leads} />}
        {tab === 'susan' && <SusanTab R={R} IDEAS={IDEAS} />}
        {tab === 'learn' && <LearnTab R={R} />}
        {tab === 'log' && <LogTab LOG={LOG} />}
      </section>
      <p className="at-note" style={{ marginTop: 12 }}>
        หน้านี้แสดงข้อมูลชุดเดียวกับ Artifact ทีม Ads (อ่านอย่างเดียว) · อนุมัติข้อเสนอ/ส่งไอเดียให้ทำใน{' '}
        <a href={source} target="_blank" rel="noopener noreferrer">
          Artifact
        </a>{' '}
        · ดึงข้อมูลล่าสุดเมื่อ {thDateTime(bundle.report?.exported_at)}
      </p>
    </div>
  );
}

const TH_MON = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const thMonth = (ym?: string) => (ym && /^\d{4}-\d{2}/.test(ym) ? `${TH_MON[+ym.slice(5, 7) - 1]} ${+ym.slice(0, 4) + 543}` : ym || '');
// เป้า/เพดานรายเดือน + นิยามลีด อยู่ที่ '@/lib/lead-metrics' ที่เดียว (ใช้ร่วมกับหน้า Dashboard)
const MONTH_GOAL = LEAD_MONTH_GOAL;

function NewMonthStrip({ month, CP, leads, mtd }: { month: string; CP: any; leads: Lead[]; mtd?: any }) {
  // ลีดซื้อ = นับสดจาก CRM ด้วยนิยามกลาง (lib/lead-metrics) — ตัวเลขเดียวกับหน้า Dashboard เสมอ
  const { buy, rent, ad, organic } = monthLeadCounts(leads, month);
  const days: any[] = (CP?.daily_total || []).filter((d: any) => String(d.date).slice(0, 7) === month);
  let spend: number | null = days.length ? days.reduce((t, d) => t + (d.spend || 0), 0) : null;
  let spendUntil: string | null = days.length ? days[days.length - 1].date : null;
  // งบ: ใช้แหล่งที่ใหม่กว่าระหว่าง ads-campaigns.json กับ mtd ของรายงานทีม Ads (Meta ยังไม่มีทางดึงสดในเบราว์เซอร์)
  if (mtd?.month === month && isNum(mtd.spend) && mtd.day) {
    const mtdUntil = `${month}-${String(mtd.day).padStart(2, '0')}`;
    if (!spendUntil || mtdUntil > spendUntil) {
      spend = mtd.spend;
      spendUntil = mtdUntil;
    }
  }
  // ต้นทุน/เบอร์ = งบ Meta ÷ ลีดโฆษณา (Facebook Messenger) เท่านั้น — ไม่เอาลีดออร์แกนิกมาหาร
  const cpl = costPerAdLead(spend, ad);
  const G = MONTH_GOAL[month];
  const dim = new Date(+month.slice(0, 4), +month.slice(5), 0).getDate();
  const today = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
  const day = today.slice(0, 7) === month ? +today.slice(8, 10) : dim;
  const paceLeads = G ? (G.leads * day) / dim : 0;
  const needPerDay = G && day < dim ? Math.max(0, G.leads - buy) / (dim - day + 1) : null;
  const cplTarget = G ? G.cap / (G.ad || G.leads) : null;
  const verdict = !G
    ? null
    : `${buy >= paceLeads ? 'ลีดตามแผน' : 'ลีดต่ำกว่าแผน'} (${n0(buy)} vs ควรได้ ≈${n0(Math.round(paceLeads))} ถึงวันที่ ${day})`;
  return (
    <div className="card at-goal">
      <div className="at-meter">
        <div className="row">
          <p className="at-eyebrow">ลีดซื้อ {thMonth(month)}</p>
          <span className="at-mute">นับตั้งแต่ 1 {TH_MON[+month.slice(5) - 1]}</span>
        </div>
        <div className="row">
          <span className="big">{n0(buy)}</span>
          <span className="at-mute">/ เป้า {G ? `${n0(G.leads)} เบอร์` : 'รอปันกำหนด'}</span>
        </div>
        {G && <Bar pct={(buy / G.leads) * 100} color={C.phone} marker={(day / dim) * 100} />}
        <p className="foot">
          {ORIGIN_LABEL.ad} <b>{n0(ad)}</b>
          {G?.ad ? ` / ${n0(G.ad)}` : ''} · {ORIGIN_LABEL.organic} (ออร์แกนิก) <b>{n0(organic)}</b>
          {G?.organic ? ` / ~${n0(G.organic)}` : ''} <span title={ORIGIN_NOTE}>(ค่าประมาณ · อนุมาน)</span>
        </p>
        <p className="foot">
          นับสดจาก CRM · ไม่นับลีดเช่า{rent ? ` (เช่า ${n0(rent)})` : ''}
          {needPerDay != null ? ` · ต้องได้อีก ≈${needPerDay.toFixed(1)} เบอร์/วัน` : ''}
        </p>
      </div>
      <div className="at-meter">
        <div className="row">
          <p className="at-eyebrow">งบที่ใช้ {thMonth(month)}</p>
          <span className="at-mute">{spendUntil ? `Meta ถึง ${thDate(spendUntil)}` : 'ยังไม่มีข้อมูลงบเดือนนี้'}</span>
        </div>
        <div className="row">
          <span className="big">{baht(spend)}</span>
          <span className="at-mute">/ เพดาน {G ? baht(G.cap) : 'รอปันกำหนด'}</span>
        </div>
        {G && isNum(spend) && (
          <Bar pct={(spend / G.cap) * 100} color={spend > (G.cap * day) / dim ? C.bad : C.spend} marker={(day / dim) * 100} />
        )}
        <p className="foot">
          ต้นทุน/เบอร์โฆษณา {cpl == null ? '–' : baht(cpl)}
          {cplTarget != null ? ` (เป้า ≤${baht(cplTarget)})` : ''}
          {G ? ` · งบตั้ง ${baht(G.daily)}/วัน` : ''}
          {spendUntil ? ' · วันล่าสุดยังไม่จบวัน' : ''}
        </p>
      </div>
      <p className="at-verdict">
        {G ? (
          <>
            <b>{verdict}</b> — {G.note}
          </>
        ) : (
          <>
            <b>เดือนใหม่เริ่มนับแล้ว</b> — เป้าลีดและเพดานงบ {thMonth(month)} รอปันกำหนด
          </>
        )}
      </p>
    </div>
  );
}

function GoalStrip({ R, bare, goal, month }: { R: any; bare?: boolean; goal?: any; month?: string }) {
  const m = R.mtd || {},
    g = goal || R.goal || {};
  const phones = m.phones ?? m.leads_buy;
  const expected = m.day && m.days_in_month ? (m.day / m.days_in_month) * 100 : undefined;
  const spendOver = isNum(m.spend) && isNum(g.budget_cap) && m.day && m.days_in_month && m.spend > (g.budget_cap * m.day) / m.days_in_month;
  const verdict = (() => {
    if (!isNum(phones) || !isNum(g.phones)) return null;
    if (phones >= g.phones && m.spend <= g.budget_cap) return 'ถึงเป้าแล้วภายใต้งบ';
    if (m.pace_phones < g.phones) return `ยังตามหลังเป้า — ต้องได้ ≈${((m.phones_needed || 0) / Math.max(1, m.days_left || 1)).toFixed(1)} ลีด/วัน ในงบที่เหลือ`;
    return 'อยู่ในแผน';
  })();
  return (
    <div className={(bare ? '' : 'card ') + 'at-goal'}>
      <div className="at-meter">
        <div className="row">
          <p className="at-eyebrow">{g.phones_label || 'ลีดที่ได้'}</p>
          <span className="at-mute">{m.days_left === 0 ? 'ขาดเป้า' : 'ต้องการอีก'} {n0(m.phones_needed)}</span>
        </div>
        <div className="row">
          <span className="big">{n0(phones)}</span>
          <span className="at-mute">/ {n0(g.phones)}</span>
        </div>
        <Bar pct={isNum(phones) && g.phones ? (phones / g.phones) * 100 : 0} color={C.phone} marker={expected} />
        <p className="foot">{m.pace_note || `เฉลี่ยตอนนี้ → สิ้นเดือน ≈ ${n0(m.pace_phones)} · เหลือ ${n0(m.days_left)} วัน`}</p>
      </div>
      <div className="at-meter">
        <div className="row">
          <p className="at-eyebrow">งบที่ใช้ {month ? thMonth(month) : `เดือนนี้ (${R.month || m.month || ''})`}</p>
          <span className="at-mute">{isNum(m.budget_left) ? (m.budget_left >= 0 ? `เหลือใต้เพดาน ${baht(m.budget_left)}` : `เกินเพดาน ${baht(-m.budget_left)}`) : ''}</span>
        </div>
        <div className="row">
          <span className="big">{baht(m.spend)}</span>
          <span className="at-mute">/ {baht(g.budget_cap)}</span>
        </div>
        <Bar pct={isNum(m.spend) && g.budget_cap ? (m.spend / g.budget_cap) * 100 : 0} color={spendOver ? C.bad : C.spend} marker={expected} />
        <p className="foot">
          ต้นทุน/ลีด {baht(m.cpl)}
          {isNum(g.target_cpl) ? ` (เป้า ≤ ${baht(g.target_cpl)})` : ''}
          {m.days_left ? ` · ถ้าใช้เท่านี้ต่อ → ${baht(m.pace_spend)}` : ''}
        </p>
      </div>
      {(m.checkpoint?.projection || verdict) && (
        <p className="at-verdict">
          {m.checkpoint?.projection ? <b>{m.checkpoint.projection}</b> : verdict}
          {m.checkpoint?.status ? ` — ${m.checkpoint.status}` : ''}
        </p>
      )}
    </div>
  );
}

/* ---------------- ข้อมูลรายวันสด (Meta + CRM) ---------------- */
// ลีดซื้อ = ไม่มีคำว่า "เช่า" ใน interested_model/source (นิยามเดียวกับทีม Ads)
const isRent = (l: Lead) => !isBuyLead(l);
function leadsByDay(leads: Lead[]) {
  const m = new Map<string, { buy: number; rent: number; hot_buy: number; ad: number; organic: number }>();
  for (const l of leads) {
    const d = (l.created_date || '').slice(0, 10);
    if (!d) continue;
    const x = m.get(d) || { buy: 0, rent: 0, hot_buy: 0, ad: 0, organic: 0 };
    if (isRent(l)) x.rent++;
    else {
      x.buy++;
      if (leadOrigin(l) === 'ad') x.ad++;
      else x.organic++;
      if ((l.lead_temperature || '').toUpperCase() === 'HOT') x.hot_buy++;
    }
    m.set(d, x);
  }
  return m;
}
// กราฟรายวัน: ประวัติจากรายงานทีม Ads (R.daily) + วันที่ใหม่กว่าจาก Meta (ads-campaigns.json daily / daily_total)
// ลีดของวันที่หลังรายงาน = นับสดจาก CRM → กราฟเดินถึงเมื่อวานเสมอแม้รายงานทีม Ads ไม่ได้เขียน daily ใหม่
function mergeDaily(R: any, CP: any, leads: Lead[]) {
  const map = new Map<string, any>();
  for (const d of R?.daily || []) map.set(d.date, { ...d });
  const artLast = (R?.daily || []).length ? R.daily[R.daily.length - 1].date : '';
  const live = leadsByDay(leads);
  const liveFrom = live.size ? [...live.keys()].sort()[0] : '9999';
  const cpDays: any[] = CP?.daily?.length ? CP.daily : (CP?.daily_total || []).map((x: any) => ({ date: x.date, spend: x.spend, spend_buy: x.spend }));
  for (const c of cpDays) {
    if (c.date <= artLast) continue;
    const l = c.date >= liveFrom ? live.get(c.date) || { buy: 0, rent: 0, ad: 0, organic: 0 } : null;
    map.set(c.date, {
      ...c,
      leads_buy: l ? l.buy : c.leads_buy ?? null,
      leads_rent: l ? l.rent : c.leads_rent ?? null,
      leads_ad: l ? l.ad : c.leads_ad ?? null,
      leads_organic: l ? l.organic : c.leads_organic ?? null,
      source: 'Meta + CRM สด',
    });
  }
  // แยกเบอร์ Meta / Call Center ทุกวันจาก CRM สด (รายงานทีม Ads เก่าไม่มีช่องนี้)
  for (const [date, d] of map) {
    if (date < liveFrom) continue;
    const l = live.get(date) || { ad: 0, organic: 0 };
    d.leads_ad = l.ad;
    d.leads_organic = l.organic;
  }
  return [...map.values()].sort((a, b) => String(a.date).localeCompare(String(b.date)));
}
function prevMonthOf(ym: string) {
  const y = +ym.slice(0, 4),
    mo = +ym.slice(5, 7);
  return mo === 1 ? `${y - 1}-12` : `${y}-${String(mo - 1).padStart(2, '0')}`;
}
function liveMonth(month: string, CP: any, leads: Lead[]) {
  const days: any[] = (CP?.daily || []).filter((d: any) => String(d.date).slice(0, 7) === month);
  if (!days.length) return null;
  const sum = (k: string) => days.reduce((t, d) => t + (d[k] || 0), 0);
  const mine = leads.filter((l) => (l.created_date || '').slice(0, 7) === month);
  const buy = mine.filter((l) => !isRent(l)).length;
  const ad = mine.filter((l) => !isRent(l) && leadOrigin(l) === 'ad').length;
  const spend = sum('spend'),
    spendBuy = sum('spend_buy'),
    chatsBuy = sum('chats_buy');
  return {
    month,
    until: days[days.length - 1].date,
    spend,
    msg_spend: spendBuy,
    chats_sales: chatsBuy,
    chats_rental: sum('chats_rent'),
    leads_buy: buy,
    leads_rent: mine.length - buy,
    leads_ad: ad,
    leads_organic: buy - ad,
    hot_buy: mine.filter((l) => !isRent(l) && (l.lead_temperature || '').toUpperCase() === 'HOT').length,
    // งบ Meta ÷ เบอร์จาก Meta เท่านั้น (Call Center ไม่ได้มาจากงบโฆษณา)
    cpl: ad ? spend / ad : null,
    cost_per_chat_buy: chatsBuy ? spendBuy / chatsBuy : null,
    rate: chatsBuy ? ad / chatsBuy : null,
  };
}
function chartNotes(R: any, CP: any, leads: Lead[], daily: any[]) {
  const last = daily.length ? daily[daily.length - 1].date : null;
  const artLast = (R?.daily || []).length ? R.daily[R.daily.length - 1].date : null;
  // รายงานทีม Ads ยังเป็นปัจจุบัน → ใช้ข้อความเดิมของรายงาน
  if (!last || !artLast || last <= artLast) {
    const out: string[] = [];
    if (R.prev_month)
      out.push(`เดือนก่อน (${R.prev_month.month}): ${n0(R.prev_month.phones)} ลีด · ${baht(R.prev_month.spend)} · ≈${baht(R.prev_month.cpl)}/ลีด — ${R.prev_month.result}`);
    if (R.data_source_note) out.push(R.data_source_note);
    return out;
  }
  const pm = prevMonthOf(bkkMonth());
  const pmLeads = leads.filter((l) => (l.created_date || '').slice(0, 7) === pm);
  const pmBuy = pmLeads.filter((l) => !isRent(l)).length;
  const pmAd = pmLeads.filter((l) => !isRent(l) && leadOrigin(l) === 'ad').length;
  const pmHot = pmLeads.filter((l) => !isRent(l) && (l.lead_temperature || '').toUpperCase() === 'HOT').length;
  const pmSpend = (CP?.months || []).find((x: any) => x.key === pm)?.spend;
  const out = [
    `เดือนก่อน (${thMonth(pm)}): ลีดซื้อ ${n0(pmBuy)} (${ORIGIN_LABEL.ad} ${n0(pmAd)} · ${ORIGIN_LABEL.organic} ${n0(pmBuy - pmAd)}) · เช่า ${n0(pmLeads.length - pmBuy)} · ร้อนซื้อ ${n0(pmHot)} · งบ Meta ${baht(pmSpend)}` +
      (isNum(pmSpend) && pmAd ? ` · ≈${baht(pmSpend / pmAd)}/เบอร์ ${ORIGIN_LABEL.ad}` : ''),
    `งบ/แชทจาก Meta ถึง ${thDate(last)} (วันล่าสุดอาจยังไม่จบวัน) · ลีดนับสดจาก CRM ทุกครั้งที่เปิดหน้า · ข้อมูลถึง ${thDate(artLast)} มาจากรายงานทีม Ads`,
  ];
  return out;
}

/* ---------------- ยอดจองจริง vs เบอร์ลีด (data/agent-sync/bookings.json → adsteam-bookings) ---------------- */
const pctTxt = (v: number | null, d = 1) => (v == null ? '–' : (v * 100).toFixed(d) + '%');
function BookingsPanel({ BK, leads }: { BK: any; leads: Lead[] }) {
  if (!BK?.months?.length) return null;
  const min: number = BK.kpi?.booking_rate_min ?? 0.17;
  const rows = (BK.months as any[]).map((m) => {
    const rate = m.phones ? m.bookings / m.phones : null;
    const chatRate = m.chats && m.phones ? m.phones / m.chats : null;
    return { ...m, rate, chatRate, pass: rate != null && rate >= min };
  });
  const tot = rows.reduce((t, r) => ({ b: t.b + (r.bookings || 0), p: t.p + (r.phones || 0), c: t.c + (r.chats || 0), s: t.s + (r.spend || 0) }), { b: 0, p: 0, c: 0, s: 0 });
  const totRate = tot.p ? tot.b / tot.p : null;
  const last = rows[rows.length - 1];
  // เป้าเดือนถัดไป: เดือนปัจจุบันถ้ามีเป้า ไม่งั้นเป้าเดือนที่ใกล้ที่สุดข้างหน้า
  const now = bkkMonth();
  const tKeys = Object.keys(BK.targets || {}).sort();
  const tKey = tKeys.find((k) => k === now) || tKeys.find((k) => k > now);
  const T = tKey ? BK.targets[tKey] : null;
  const started = !!tKey && tKey <= now;
  const liveC = started && tKey ? monthLeadCounts(leads, tKey) : null;
  const livePhones = liveC ? liveC.buy : null;
  const tRow = rows.find((r) => r.key === tKey);
  const needRate = T ? T.bookings / T.phones : null;
  const phonesAtKpi = T ? Math.ceil(T.bookings / min) : null;
  const bookingsAtKpi = T ? Math.floor(T.phones * min) : null;
  const phonesAtAvg = T && totRate ? Math.ceil(T.bookings / totRate) : null;
  return (
    <Panel
      title="ยอดจองจริง vs เบอร์ลีด"
      right={<span className="at-mute">ข้อมูลถึง {thDate(BK.data_until)}</span>}
    >
      <div className="at-kpis">
        <Kpi
          l={`เบอร์ → จอง ${thMonth(last.key)}${last.partial ? ' (ถึงตอนนี้)' : ''}`}
          v={pctTxt(last.rate)}
          tone={last.pass ? 'good' : 'bad'}
          d={<p className="at-d">{n0(last.bookings)} จอง / {n0(last.phones)} เบอร์ · KPI ≥{pctTxt(min, 0)}</p>}
        />
        <Kpi
          l="สถานะ KPI ปิดจอง"
          v={last.pass ? 'ผ่าน' : 'ยังไม่ผ่าน'}
          tone={last.pass ? 'good' : 'bad'}
          d={<p className="at-d">{last.pass ? 'ปิดจองได้ตามเกณฑ์' : `ขาดอีก ${n0(Math.max(0, Math.ceil(last.phones * min) - last.bookings))} จอง ที่เบอร์เท่าเดิม`}</p>}
        />
        <Kpi l="แชท → เบอร์" v={pctTxt(last.chatRate, 0)} d={<p className="at-d">{n0(last.phones)} เบอร์ / {n0(last.chats)} แชท</p>} />
        <Kpi l={`รวม ${rows.length} เดือน เบอร์ → จอง`} v={pctTxt(totRate)} tone={totRate != null && totRate >= min ? 'good' : 'bad'} d={<p className="at-d">{n0(tot.b)} จอง / {n0(tot.p)} เบอร์</p>} />
      </div>

      <div className="at-tbl">
        <table>
          <thead>
            <tr>
              {['เดือน', 'แชท', 'เบอร์', 'จอง', 'แชท→เบอร์', 'เบอร์→จอง', 'KPI ≥' + pctTxt(min, 0), 'งบ/จอง', 'รุ่นที่จอง'].map((x, i) => (
                <th key={x} className={i && i < 8 ? 'r' : ''}>{x}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key}>
                <td>{thMonth(r.key)}{r.partial ? ` (ถึง ${thDate(r.until || BK.data_until)})` : ''}</td>
                <td className="r">{n0(r.chats)}</td>
                <td className="r">{n0(r.phones)}</td>
                <td className="r"><b>{n0(r.bookings)}</b></td>
                <td className="r">{pctTxt(r.chatRate, 0)}</td>
                <td className="r"><b>{pctTxt(r.rate)}</b></td>
                <td className="r"><Pill tone={r.pass ? 'good' : 'bad'}>{r.pass ? 'ผ่าน' : 'ไม่ผ่าน'}</Pill></td>
                <td className="r">{isNum(r.spend) && r.bookings ? baht(r.spend / r.bookings) : '–'}</td>
                <td className="w">{Object.entries(r.by_model || {}).map(([k, v]) => `${k} ${v}`).join(' · ')}</td>
              </tr>
            ))}
            <tr>
              <td><b>รวม</b></td>
              <td className="r">{n0(tot.c)}</td>
              <td className="r">{n0(tot.p)}</td>
              <td className="r"><b>{n0(tot.b)}</b></td>
              <td className="r">{pctTxt(tot.c ? tot.p / tot.c : null, 0)}</td>
              <td className="r"><b>{pctTxt(totRate)}</b></td>
              <td className="r"><Pill tone={totRate != null && totRate >= min ? 'good' : 'bad'}>{totRate != null && totRate >= min ? 'ผ่าน' : 'ไม่ผ่าน'}</Pill></td>
              <td className="r">{tot.b ? baht(tot.s / tot.b) : '–'}</td>
              <td />
            </tr>
          </tbody>
        </table>
      </div>

      {T && (
        <div className="at-goal" style={{ marginTop: 12 }}>
          <div className="at-meter">
            <div className="row">
              <p className="at-eyebrow">เป้าเบอร์ {thMonth(tKey)}</p>
              <span className="at-mute">{started ? 'นับสดจาก CRM' : 'ยังไม่เริ่มเดือน'}</span>
            </div>
            <div className="row">
              <span className="big">{started ? n0(livePhones) : '–'}</span>
              <span className="at-mute">/ {n0(T.phones)} เบอร์</span>
            </div>
            {started && <Bar pct={((livePhones || 0) / T.phones) * 100} color={C.phone} />}
            {liveC && (
              <p className="foot" title={ORIGIN_NOTE}>
                {ORIGIN_LABEL.ad} {n0(liveC.ad)} · {ORIGIN_LABEL.organic} {n0(liveC.organic)} (อนุมาน)
              </p>
            )}
            <p className="foot">ถ้าปิดได้ {pctTxt(min, 0)} ตาม KPI → {n0(T.phones)} เบอร์ ≈ {n0(bookingsAtKpi)} จอง</p>
          </div>
          <div className="at-meter">
            <div className="row">
              <p className="at-eyebrow">เป้าจอง {thMonth(tKey)}</p>
              <span className="at-mute">{tRow ? `ข้อมูลถึง ${thDate(tRow.until || BK.data_until)}` : 'รออัปเดตยอดจอง'}</span>
            </div>
            <div className="row">
              <span className="big">{tRow ? n0(tRow.bookings) : '–'}</span>
              <span className="at-mute">/ {n0(T.bookings)} จอง</span>
            </div>
            {tRow && <Bar pct={(tRow.bookings / T.bookings) * 100} color={C.good} />}
            <p className="foot">
              {n0(T.bookings)} จอง ÷ {n0(T.phones)} เบอร์ = ต้องปิดได้ ≥{pctTxt(needRate)} · ที่ {pctTxt(min, 0)} ใช้แค่ ≈{n0(phonesAtKpi)} เบอร์
              {phonesAtAvg ? ` · ที่อัตราเฉลี่ยจริง ${pctTxt(totRate)} ต้อง ≈${n0(phonesAtAvg)} เบอร์` : ''}
            </p>
          </div>
          {T.note && <p className="at-verdict">{T.note}</p>}
        </div>
      )}
      <p className="at-note">{BK.note} · ที่มา: {BK.source?.bookings} · {BK.source?.phones} · {BK.source?.chats}</p>
    </Panel>
  );
}

/* ---------------- ภาพรวม ---------------- */
function Overview({ R, CP, PROPS, go, cards, leads, oldMonth, BK }: { R: any; CP?: any; PROPS: any[]; go: (k: string) => void; cards: Cards; leads: Lead[]; oldMonth?: string; BK?: any }) {
  const g = R.goal || {};
  // ตัวเลขเดือนนี้: ใช้ชุดนับสด (Meta ใน ads-campaigns.json + CRM) ถ้าใหม่กว่าหรือเท่ากับ mtd ที่ทีม Ads เขียนไว้
  const live = useMemo(() => {
    const L = liveMonth(bkkMonth(), CP, leads);
    if (!L) return null;
    const md = R.mtd?.month === L.month && R.mtd?.day ? `${L.month}-${String(R.mtd.day).padStart(2, '0')}` : '';
    return oldMonth || !md || L.until >= md ? L : null;
  }, [oldMonth, CP, leads, R.mtd]);
  const m = live || R.mtd || {},
    a1 = live ? { chats: live.chats_sales, rate: live.rate } : R.agent1 || {};
  const [range, setRange] = useState<'45' | 'all'>('45');
  const allDaily = useMemo(() => mergeDaily(R, CP, leads), [R, CP, leads]);
  const daily: any[] = allDaily.slice(range === '45' ? -45 : 0);
  const notes = useMemo(() => chartNotes(R, CP, leads, allDaily), [R, CP, leads, allDaily]);
  const pend = bearyDone(PROPS).slice(0, 4);
  return (
    <>
      {R.dec_notice && (
        <div className="at-alert">
          <b>เดือนถัดไป · {R.dec_notice.status}</b>
          <p>{R.dec_notice.text}</p>
        </div>
      )}
      {!oldMonth && m.delivery_alert && (
        <div className="at-alert bad">
          <p>{m.delivery_alert}</p>
        </div>
      )}
      <BookingsPanel BK={BK} leads={leads} />
      {(oldMonth || live) && (live ? (
        <p className="at-snote">ตัวเลขด้านล่าง = {thMonth(live.month)} นับสด: งบ/แชทจาก Meta ถึง {thDate(live.until)} · ลีดจาก CRM</p>
      ) : (
        <p className="at-snote">ตัวเลขชุดด้านล่างเป็นของ {thMonth(oldMonth)} (ทีม Ads ยังไม่อัปเดตเป็นเดือนนี้) · ตัวเลขเดือนนี้ดูที่แถบเป้าด้านบน</p>
      ))}
      <div className="at-kpis">
        <Kpi l="ต้นทุน/ลีดซื้อ" v={baht(m.cpl)} tone={isNum(m.cpl) && isNum(g.target_cpl) ? (m.cpl > g.target_cpl ? 'bad' : 'good') : ''} />
        <Kpi l="ต้นทุน/แชทซื้อ" v={baht(m.cost_per_chat_buy)} />
        <Kpi l="แชท (ซื้อ / เช่า)" v={`${n0(m.chats_sales ?? a1.chats)} / ${n0(m.chats_rental)}`} />
        <Kpi l="แชท → ลีด" v={isNum(a1.rate) ? (a1.rate * 100).toFixed(0) + '%' : '–'} />
        <Kpi
          l={oldMonth && !live ? 'ลีดซื้อ / เช่า' : 'ลีดซื้อ / เช่า (สด)'}
          v={(() => {
            if (oldMonth && !live) return `${n0(m.leads_buy)} / ${n0(m.leads_rent)}`;
            const c = monthLeadCounts(leads, bkkMonth());
            return `${n0(c.buy)} / ${n0(c.rent)}`;
          })()}
        />
        {!(oldMonth && !live) && (
          <Kpi
            l={`เบอร์ ${ORIGIN_LABEL.ad} / ${ORIGIN_LABEL.organic} (อนุมาน)`}
            v={(() => {
              const c = monthLeadCounts(leads, bkkMonth());
              return `${n0(c.ad)} / ${n0(c.organic)}`;
            })()}
          />
        )}
        <Kpi l="ร้อนซื้อ" v={`${n0(m.hot_buy)}${g.nov?.hot_buy ? ' / ' + g.nov.hot_buy : ''}`} />
        <Kpi l="งบหาเบอร์ (MSG)" v={baht(m.msg_spend)} />
        <Kpi l="Beary แก้ไข 7 วัน" v={String(bearyDone(PROPS).filter((p) => Date.now() - actTime(p) < 7 * 864e5).length)} />
      </div>
      {m.note_today && <p className="at-snote">{m.note_today}</p>}
      <Card45 c={cards.alex} leads={leads} />
      <Card45 c={cards.findings} leads={leads} />
      <Card45 c={cards.pan_todo} leads={leads} />

      <Panel
        title="งบรายวัน vs ลีดที่ได้"
        right={
          <div className="at-filters">
            {(
              [
                ['45', '45 วันล่าสุด'],
                ['all', 'ทั้งหมด'],
              ] as const
            ).map(([k, l]) => (
              <button key={k} aria-pressed={range === k} onClick={() => setRange(k)}>
                {l}
              </button>
            ))}
          </div>
        }
      >
        <Legend
          items={[
            ['งบฝั่งซื้อ', C.spend],
            ['งบเช่า', '#1b9aa8'],
            ['งบภาพลักษณ์', '#b58b00'],
            [`เบอร์ ${ORIGIN_LABEL.ad}`, C.phone],
            [`เบอร์ ${ORIGIN_LABEL.organic}`, '#8e5bd6'],
            ['ลีดเช่า', C.chat],
          ]}
        />
        <ComboChart
          labels={daily.map((d) => thDate(d.date))}
          stacked
          bars={[
            { label: 'งบฝั่งซื้อ', color: C.spend, values: daily.map((d) => d.spend_buy ?? d.spend) },
            { label: 'งบเช่า', color: '#1b9aa8', values: daily.map((d) => d.spend_rent ?? 0) },
            { label: 'งบภาพลักษณ์', color: '#b58b00', values: daily.map((d) => d.spend_brand ?? 0) },
          ]}
          lines={[
            { label: `เบอร์ ${ORIGIN_LABEL.ad}`, color: C.phone, values: daily.map((d) => d.leads_ad ?? d.leads_buy ?? d.phones_sales ?? null) },
            { label: `เบอร์ ${ORIGIN_LABEL.organic}`, color: '#8e5bd6', values: daily.map((d) => d.leads_organic ?? null) },
            { label: 'ลีดเช่า', color: C.chat, values: daily.map((d) => d.leads_rent ?? null) },
          ]}
        />
        {notes.map((t, i) => (
          <p key={i} className="at-note">
            {t}
          </p>
        ))}
        <details className="at-more-inline">
          <summary>ตารางรายวัน</summary>
          <AnyView v={daily.slice().reverse()} />
        </details>
      </Panel>

      <Panel>
        <Agent code="BE" name="Beary · การแก้ไขโฆษณาล่าสุด" />
        {pend.length ? (
          <ul className="at-list">
            {pend.map((p) => (
              <li key={p.id}>
                <Pill tone={p.status === 'failed' ? 'bad' : 'solid'}>{kindLabel(p.kind)}</Pill>
                <div>
                  {p.target_name}
                  <div className="at-meta">
                    {thDateTime(p.applied_at || p.created)}
                    {p.from_value || p.to_value ? ` · ${p.from_value || ''}${p.from_value && p.to_value ? ' → ' : ''}${p.to_value || ''}` : ''}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="at-note">ยังไม่มีการแก้ไขที่บันทึกไว้</p>
        )}
        <button className="btn" style={{ marginTop: 10 }} onClick={() => go('beary')}>
          ดูสรุปการแก้ไขทั้งหมด
        </button>
      </Panel>

      {R.team_run && (
        <Panel title={`รอบทำงานล่าสุดของทีม (${R.team_run.date || ''})`}>
          {/* pan_todo แสดงแล้วในการ์ด "สิ่งที่ปันต้องทำ" (ใหม่กว่า) จึงไม่แสดงซ้ำ */}
          <AnyView v={Object.fromEntries(Object.entries(R.team_run).filter(([k]) => k !== 'pan_todo'))} />
        </Panel>
      )}
      {R.external && (
        <Panel title={R.external.title || 'ปัจจัยภายนอก'}>
          {R.external.body && <p className="at-p">{R.external.body}</p>}
          {R.external.impact && <p className="at-impact">{R.external.impact}</p>}
          {Array.isArray(R.external.actions) && (
            <ul className="at-rules">
              {R.external.actions.map((x: string, i: number) => (
                <li key={i}>{x}</li>
              ))}
            </ul>
          )}
          {R.external.sources && (
            <details className="at-more-inline">
              <summary>แหล่งข้อมูล</summary>
              <AnyView v={R.external.sources} />
            </details>
          )}
          <p className="at-note">อัปเดต {thDateTime(R.external.updated_at)}</p>
        </Panel>
      )}
      <MoreBox title="ตัวเลขทั้งเดือนแบบละเอียด (mtd)" v={R.mtd} />
      <MoreBox title="ขอบเขตงานอัตโนมัติ (mode)" v={R.mode} />
    </>
  );
}

/* ---------------- ผลรายแคมเปญ ---------------- */
function perfRow(P: any, per: any, key: string) {
  const div0 = (a: any, b: any) => (isNum(a) && isNum(b) && b ? a / b : null);
  if (key === 'ALL') {
    const v: any[] = Object.values(per.by || {});
    const sum = (f: string) => (v.some((x) => typeof x[f] !== 'number') ? null : v.reduce((s, x) => s + x[f], 0));
    const spend = sum('spend'),
      chats = sum('chats');
    const buy = per.phones_sales != null ? per.phones_sales : per.phones;
    return { spend, chats, eng: sum('eng'), likes: sum('likes'), phones: buy, est: false, cpc: div0(spend, chats), cpp: div0(spend, buy), kind: 'all' };
  }
  const g = P.groups.find((x: any) => x.key === key),
    x = per.by?.[key];
  if (!x) return { spend: 0, chats: 0, eng: 0, likes: 0, phones: null, cpc: null, cpp: null, kind: g?.kind, est: false, empty: true };
  let phones: number | null = null,
    est = false;
  // ช่วงที่ยังไม่มีอัตราแชท→ลีด (เช่น ลีดนับจาก crm แต่ยังไม่แยกรายแคมเปญ) → ไม่ประมาณ
  const rate = isNum(per.rate) ? per.rate : per.leads_only_total || per.no_leads ? null : P.rate;
  if (g.kind === 'msg' && isNum(rate)) {
    phones = (x.chats || 0) * rate;
    est = true;
  } else if (g.kind === 'rent') phones = per.phones_rent;
  const r: any = { ...x, phones, est, kind: g.kind, cpc: div0(x.spend, x.chats), cpp: phones ? x.spend / phones : null };
  if (g.kind === 'awn') r.cpc = div0(x.spend, x.eng);
  if (g.kind === 'follow') r.cpc = div0(x.spend, x.likes);
  return r;
}
const resultLabel = (k: string) => (k === 'awn' ? 'Engagement' : k === 'follow' ? 'ถูกใจเพจ' : 'ข้อความ (แชท)');
const costLabel = (k: string) => (k === 'awn' ? 'ต้นทุน/engagement' : k === 'follow' ? 'ต้นทุน/ถูกใจ' : 'ต้นทุน/ข้อความ');
const primary = (r: any) => (r.kind === 'awn' ? r.eng : r.kind === 'follow' ? r.likes : r.chats);

function Perf({ P }: { P: any }) {
  const [view, setView] = useState<'weeks' | 'months'>('weeks');
  const [group, setGroup] = useState('ALL');
  const [sel, setSel] = useState<number | null>(null);
  if (!P) return <Panel><div className="empty">ยังไม่มีข้อมูลรายสัปดาห์/รายเดือน</div></Panel>;
  const periods: any[] = (view === 'months' ? P.months : P.weeks) || [];
  const gk = P.groups.some((g: any) => g.key === group) ? group : 'ALL';
  const lastFull = periods.length > 1 && periods[periods.length - 1].partial ? periods.length - 2 : periods.length - 1;
  // แคมเปญที่เพิ่งเริ่ม/หยุดไปแล้ว: ถ้าช่วงที่เลือกอัตโนมัติไม่มีข้อมูล ใช้ช่วงล่าสุดที่มีข้อมูลของแคมเปญนั้น
  const lastWith = (() => {
    if (group === 'ALL' || periods[lastFull]?.by?.[group]) return lastFull;
    for (let i = periods.length - 1; i >= 0; i--) if (periods[i].by?.[group]?.spend > 0) return i;
    return lastFull;
  })();
  const idx = sel != null && periods[sel] ? sel : lastWith;
  const cur = periods[idx],
    prev = periods[idx - 1];
  const kind = gk === 'ALL' ? 'all' : P.groups.find((g: any) => g.key === gk).kind;
  const gname = gk === 'ALL' ? 'ทั้งบัญชี' : P.groups.find((g: any) => g.key === gk).name;
  const isImg = kind === 'awn' || kind === 'follow';
  const a = perfRow(P, cur, gk),
    b = prev ? perfRow(P, prev, gk) : null;
  const rows = periods.map((p) => perfRow(P, p, gk));
  const labels = periods.map((p) => String(p.label).replace(' 2569', '') + (p.partial ? '*' : ''));
  const target = kind === 'all' ? P.targets?.cpl_all : P.targets?.cpl_msg;
  const issues = (() => {
    const v = Object.entries(cur?.by || {}) as [string, any][];
    const out: string[] = [];
    const s = v.reduce((t, [, x]) => t + (x.spend || 0), 0);
    if (cur?.spend != null && Math.abs(s - cur.spend) > 1) out.push(`งบรายแคมเปญรวม ${baht(s)} ≠ ยอดรวม ${baht(cur.spend)}`);
    const miss = v.filter(([, x]) => ['spend', 'chats', 'eng', 'likes'].some((f) => typeof x[f] !== 'number')).map(([k]) => k);
    if (miss.length) out.push('ข้อมูลไม่ครบ: ' + miss.join(', '));
    return out;
  })();
  return (
    <>
      <Panel
        title={'ผลรายแคมเปญ · ' + (view === 'months' ? 'รายเดือน' : 'รายสัปดาห์')}
        right={
          <div className="at-filters">
            {(
              [
                ['weeks', 'รายสัปดาห์'],
                ['months', 'รายเดือน'],
              ] as const
            ).map(([k, l]) => (
              <button
                key={k}
                aria-pressed={view === k}
                onClick={() => {
                  setView(k);
                  setSel(null);
                }}
              >
                {l}
              </button>
            ))}
          </div>
        }
      >
        {P.groups.some((g: any) => g.status) ? (
          <>
            {(
              [
                ['', [{ key: 'ALL', name: 'ทั้งบัญชี' }]],
                ['กำลังวิ่ง', P.groups.filter((g: any) => g.status === 'active')],
                ['หยุดแล้ว · มีผลใน 45 วันล่าสุด', P.groups.filter((g: any) => g.status === 'recent')],
                ['เก่ากว่า 45 วัน', P.groups.filter((g: any) => g.status === 'old')],
              ] as [string, any[]][]
            )
              .filter(([, l]) => l.length)
              .map(([title, l]) => (
                <div key={title || 'all'} className="at-chipgrp">
                  {title && <p className="at-eyebrow">{title}</p>}
                  <div className="at-chips">
                    {l.map((g: any) => {
                      const i = P.groups.findIndex((x: any) => x.key === g.key);
                      return (
                        <button key={g.key} aria-pressed={gk === g.key} onClick={() => { setGroup(g.key); setSel(null); }} title={g.full_name || g.name}>
                          <i style={{ background: g.key === 'ALL' ? '#111827' : gcol(g.key, i) }} />
                          {g.name}
                          {g.tag && <span className={'at-ctag' + (g.status === 'active' ? ' on' : '')}>{g.tag}</span>}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            {gk === 'OLD' && (
              <p className="at-note">
                รวม: {(P.groups.find((g: any) => g.key === 'OLD')?.members || []).map((m: any) => `${m.name} (ถึง ${thDate(m.last)})`).join(' · ')}
              </p>
            )}
            <p className="at-note">
              รายชื่อแคมเปญและตัวเลขจาก Meta ข้อมูลถึง {thDate(P.data_until)} (วันล่าสุดยังไม่จบวัน) · อัปเดต {thDateTime(P.updated_at)}
            </p>
          </>
        ) : (
          <div className="at-chips">
            {[{ key: 'ALL', name: 'ทั้งบัญชี' }, ...P.groups].map((g: any, i: number) => (
              <button key={g.key} aria-pressed={gk === g.key} onClick={() => setGroup(g.key)}>
                <i style={{ background: g.key === 'ALL' ? '#111827' : gcol(g.key, i) }} />
                {g.name}
              </button>
            ))}
          </div>
        )}
      </Panel>
      {cur && (
        <Panel
          title={
            <>
              {gname} {cur.partial && <span className="at-ptag">ช่วงนี้ยังไม่ครบ</span>}
            </>
          }
          right={
            <select className="at-select" value={idx} onChange={(e) => setSel(+e.target.value)}>
              {periods.map((p, i) => (
                <option key={i} value={i}>
                  {p.label}
                  {p.partial ? ' (ยังไม่ครบ)' : ''}
                </option>
              ))}
            </select>
          }
        >
          <div className="at-kpis three">
            <Kpi l="งบที่ใช้" v={baht(a.spend)} d={<Delta cur={a.spend} prev={b?.spend} />} />
            <Kpi l={resultLabel(kind)} v={n0(primary(a))} d={<Delta cur={primary(a)} prev={b && primary(b)} />} />
            <Kpi l="Engagement" v={n0(a.eng)} d={<Delta cur={a.eng} prev={b?.eng} />} />
            <Kpi
              l={'ลีด' + (a.est ? ' (ประมาณ)' : '')}
              v={a.phones == null ? '–' : (a.est ? '≈' : '') + Math.round(a.phones)}
              d={a.phones == null ? <p className="at-d">งบภาพลักษณ์ ไม่นับลีด</p> : <Delta cur={a.phones} prev={b?.phones} />}
            />
            <Kpi l={costLabel(kind)} v={bahtc(a.cpc)} d={<Delta cur={a.cpc} prev={b?.cpc} lowerBetter />} />
            <Kpi
              l="ต้นทุน/ลีด"
              v={a.cpp == null ? '–' : baht(a.cpp)}
              tone={a.cpp == null || !isNum(target) ? '' : a.cpp <= target ? 'good' : 'bad'}
              d={a.cpp == null ? <p className="at-d">–</p> : <Delta cur={a.cpp} prev={b?.cpp} lowerBetter />}
            />
          </div>
          {kind === 'all' ? (
            <p className="at-note">
              ลีด = ลีดซื้อ {n0(cur.phones_sales)} (ไม่นับลีดเช่า {n0(cur.phones_rent)}) · ต้นทุน/ลีด = งบทั้งหมด ÷ ลีดซื้อ · เป้า ≤ {baht(P.targets?.cpl_all)}
            </p>
          ) : cur.leads_only_total && kind !== 'awn' && kind !== 'follow' ? (
            <p className="at-note">ช่วงนี้ลีดนับจาก crm ได้เฉพาะยอดรวมทั้งบัญชี ยังไม่แยกรายแคมเปญ</p>
          ) : a.est ? (
            <p className="at-note">
              ลีดของแคมเปญนี้ ≈ แชท × {Math.round((isNum(cur.rate) ? cur.rate : P.rate) * 100)}% (อัตราแชท→ลีดซื้อของช่วงนี้{cur.rate_src ? ' · ' + cur.rate_src : ''})
            </p>
          ) : null}
          {issues.length > 0 && <p className="at-caution">⚠ ตรวจพบ: {issues.join(' · ')}</p>}
        </Panel>
      )}
      <div className="at-two">
        <Panel title="งบที่ใช้ และลีด">
          <Legend items={isImg ? [['งบ', C.spend]] : [['งบ', C.spend], [rows.some((r) => r.est) ? 'ลีด (ประมาณ)' : 'ลีด', C.phone]]} />
          <ComboChart
            labels={labels}
            bars={[{ label: 'งบ', color: C.spend, values: rows.map((r) => r.spend) }]}
            lines={isImg ? [] : [{ label: 'ลีด', color: C.phone, values: rows.map((r) => (r.phones == null ? null : Math.round(r.phones * 10) / 10)) }]}
          />
        </Panel>
        <Panel title={isImg ? 'ผลลัพธ์' : 'ข้อความ และ engagement'}>
          <Legend items={kind === 'awn' ? [[resultLabel(kind), C.chat]] : [[resultLabel(kind), C.chat], ['Engagement', C.eng]]} />
          <ComboChart
            labels={labels}
            fmtLeft={(v) => n0(Math.round(v))}
            fmtRight={(v) => n0(Math.round(v))}
            bars={[{ label: resultLabel(kind), color: C.chat, values: rows.map(primary) }]}
            lines={kind === 'awn' ? [] : [{ label: 'Engagement', color: C.eng, values: rows.map((r) => r.eng) }]}
          />
        </Panel>
      </div>
      <Panel title={'ต้นทุนต่อ' + (isImg ? 'ผลลัพธ์' : 'ข้อความ และต่อลีด')}>
        <Legend items={isImg ? [[costLabel(kind), C.chat]] : [['ต้นทุน/ลีด (แท่ง · แกนซ้าย)', C.phone], [costLabel(kind) + ' (เส้น · แกนขวา)', C.chat]]} />
        {isImg ? (
          <ComboChart labels={labels} fmtRight={(v) => '฿' + v.toFixed(2)} lines={[{ label: costLabel(kind), color: C.chat, values: rows.map((r) => r.cpc) }]} />
        ) : (
          <CostChart labels={labels} rows={rows} />
        )}
      </Panel>
      <Panel title={'งบแต่ละแคมเปญ ต่อ' + (view === 'months' ? 'เดือน' : 'สัปดาห์')}>
        <Legend items={P.groups.map((g: any, i: number) => [g.name, gcol(g.key, i)])} />
        <ComboChart
          labels={labels}
          stacked
          height={260}
          bars={P.groups.map((g: any, i: number) => ({ label: g.name, color: gcol(g.key, i), values: periods.map((p) => (p.by?.[g.key] ? Math.round(p.by[g.key].spend) : 0)) }))}
        />
      </Panel>
      {cur && (
        <Panel title={'เทียบทุกแคมเปญ · ' + cur.label}>
          <div className="at-tbl">
            <table>
              <thead>
                <tr>
                  {['แคมเปญ', 'งบ', 'ข้อความ', 'Engagement', 'ลีด', 'ต้นทุน/ผล', 'ต้นทุน/ลีด', 'ลีดแพงขึ้น/ถูกลง'].map((x, i) => (
                    <th key={x} className={i ? 'r' : ''}>
                      {x}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {P.groups.map((g: any, i: number) => {
                  const r = perfRow(P, cur, g.key);
                  if (r.empty) return null;
                  const pr = prev ? perfRow(P, prev, g.key) : null;
                  const d = pr?.cpp && r.cpp ? pctChange(r.cpp, pr.cpp) : null;
                  return (
                    <tr key={g.key}>
                      <td className="w">
                        <i className="at-sw" style={{ background: gcol(g.key, i) }} />
                        {g.name}
                      </td>
                      <td className="r">{baht(r.spend)}</td>
                      <td className="r">{g.kind === 'msg' || g.kind === 'rent' ? n0(r.chats) : '–'}</td>
                      <td className="r">{n0(g.kind === 'follow' ? r.likes : r.eng)}</td>
                      <td className="r">{r.phones == null ? '–' : (r.est ? '≈' : '') + Math.round(r.phones)}</td>
                      <td className="r">{bahtc(r.cpc)}</td>
                      <td className="r">{r.cpp == null ? '–' : baht(r.cpp)}</td>
                      <td className={`r ${d == null ? '' : d < 0 ? 'good' : 'bad'}`}>{d == null ? '–' : `${d >= 0 ? '▲' : '▼'}${Math.abs(d).toFixed(0)}%`}</td>
                    </tr>
                  );
                })}
                {(() => {
                  const t = perfRow(P, cur, 'ALL');
                  return (
                    <tr className="tot">
                      <td>รวมทั้งบัญชี</td>
                      <td className="r">{baht(t.spend)}</td>
                      <td className="r">{n0(t.chats)}</td>
                      <td className="r">{n0(t.eng)}</td>
                      <td className="r">{n0(t.phones)}</td>
                      <td className="r">{bahtc(t.cpc)}</td>
                      <td className="r">{baht(t.cpp)}</td>
                      <td className="r">–</td>
                    </tr>
                  );
                })()}
              </tbody>
            </table>
          </div>
          <p className="at-note">
            {P.note} · อัปเดต {thDateTime(P.updated_at)} (ข้อมูลถึง {thDate(P.data_until)}) · * = ช่วงที่ยังไม่ครบ
          </p>
        </Panel>
      )}
    </>
  );
}
function CostChart({ labels, rows }: { labels: string[]; rows: any[] }) {
  // ต้นทุน/ลีด (แกนซ้าย, มีเส้นเป้า) + ต้นทุน/ข้อความ (แกนขวา)
  return (
    <ComboChart
      labels={labels}
      fmtRight={(v) => '฿' + Math.round(v)}
      bars={[{ label: 'ต้นทุน/ลีด', color: 'rgba(18,144,106,.35)', values: rows.map((r) => (r.cpp == null ? null : Math.round(r.cpp))) }]}
      lines={[{ label: 'ต้นทุน/ข้อความ', color: C.chat, values: rows.map((r) => (r.cpc == null ? null : Math.round(r.cpc * 100) / 100)) }]}
    />
  );
}

/* ---------------- Alex ---------------- */
const STATE: Record<string, [string, string]> = {
  ok: ['วิ่งปกติ', 'good'],
  fatigue: ['เริ่มล้า', 'warn'],
  dying: ['ลดลงจนดับ', 'bad'],
  dead: ['ไม่ถูกส่ง 7 วัน', 'mute'],
  watch: ['เฝ้าดู', 'warn'],
};
function AlexTab({ R, cards, leads }: { R: any; cards: Cards; leads: Lead[] }) {
  const a = R.agent1 || {};
  const pickList = (title: string, arr: any[]) => (
    <Panel title={title}>
      <ul className="at-list">
        {(arr || []).map((x, i) => (
          <li key={i}>
            <Grade g={x.grade} />
            <div>
              {x.name}
              <div className="at-meta">{x.why || [x.campaign, x.adset].filter(Boolean).join(' › ')}</div>
            </div>
            <span className="at-num">{x.est_cpl != null ? baht(x.est_cpl) : ''}</span>
          </li>
        ))}
      </ul>
    </Panel>
  );
  return (
    <>
      <Panel tone="lede">
        <Agent code="AL" name="Alex · นักวิเคราะห์ผลโฆษณา" />
        <h2>{a.headline}</h2>
        <p>{a.summary}</p>
        {a.rate_note && <p className="at-note">อัตราแชท→ลีด {isNum(a.rate) ? (a.rate * 100).toFixed(0) + '%' : ''}: {a.rate_note}</p>}
      </Panel>
      {/* ชิ้นดี/แย่ · วิเคราะห์คอนเทนต์ · แคมเปญ›ชิ้นงาน ใช้ชุด 45 วันของ ads.json (ใหม่กว่าและละเอียดกว่า) แทนของ Artifact */}
      <Card45 c={cards.alex_notes} leads={leads} />
      <Card45 c={cards.summary} leads={leads} />
      <Card45 c={cards.creatives} leads={leads} />
      <Card45 c={cards.drilldown} leads={leads} />
      {!cards.alex_notes && (
        <div className="at-two">
          {pickList('ชิ้นงานที่ดีที่สุด', a.best)}
          {pickList('ชิ้นงานที่แย่ที่สุด', a.worst)}
        </div>
      )}
      {a.content_insights?.length > 0 && <MoreBox title="บันทึกวิเคราะห์คอนเทนต์ของ Alex (ใน Artifact · ชุดเก่า)" v={a.content_insights} />}
      {!cards.drilldown && R.campaigns?.length > 0 && <MoreBox title="แคมเปญ › ชิ้นงาน (จาก Artifact)" v={R.campaigns} />}
      {a.awareness?.items?.length > 0 && (
        <Panel title={`AWN & Follow · ข้อมูลเก่าจาก Artifact · ยอดเห็น 7 วัน (${a.awareness.days?.[0]} – ${a.awareness.days?.[a.awareness.days.length - 1]})`}>
          <p className="at-note">{a.awareness.rule}</p>
          <div className="at-tbl">
            <table>
              <thead>
                <tr>
                  <th />
                  <th>ชิ้นงาน</th>
                  <th>ยอดเห็น/วัน</th>
                  <th className="r">รวม 7 วัน</th>
                  <th className="r">3 วันหลัง vs แรก</th>
                  <th className="r">สถานะ</th>
                </tr>
              </thead>
              <tbody>
                {a.awareness.items.map((it: any, i: number) => {
                  const [lbl, t] = STATE[it.state] || [it.state, 'mute'];
                  return (
                    <tr key={i}>
                      <td>
                        <Pill tone={it.campaign === 'AWN' ? 'info' : 'warn'}>{it.campaign}</Pill>
                      </td>
                      <td className="w">
                        {it.name}
                        <div className="at-meta">{it.verdict}</div>
                      </td>
                      <td>
                        <Spark vals={it.imp || []} color={t === 'good' ? C.good : t === 'bad' ? C.bad : C.warn} />
                      </td>
                      <td className="r">{n0((it.imp || []).reduce((x: number, y: number) => x + y, 0))}</td>
                      <td className="r">{it.trend_pct == null ? '–' : (it.trend_pct > 0 ? '+' : '') + it.trend_pct + '%'}</td>
                      <td className="r">
                        <Pill tone={t}>{lbl}</Pill>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Panel>
      )}
    </>
  );
}
function Row({ l, v }: { l: string; v: ReactNode }) {
  return (
    <div className="at-crow">
      <span className="at-mute">{l}</span>
      <span>{v}</span>
    </div>
  );
}

/* ---------------- Beary ---------------- */
const STATUS_TXT: Record<string, [string, string]> = {
  pending: ['รออนุมัติ', 'warn'],
  approved: ['อนุมัติแล้ว · รอทำ', 'good'],
  rejected: ['ไม่อนุมัติ', 'mute'],
  applied: ['ทำแล้ว', 'solid'],
  failed: ['ทำไม่สำเร็จ', 'bad'],
  expired: ['หมดอายุ', 'mute'],
};
const VERDICT: Record<string, [string, string]> = {
  win: ['ได้ผล', 'good'],
  neutral: ['เสมอ', 'mute'],
  loss: ['เสีย', 'bad'],
  inconclusive: ['สรุปไม่ได้', 'warn'],
  pending: ['รอผล', 'info'],
  not_applied: ['ไม่ได้ทำ', 'mute'],
};
const KNOWN_PROP = new Set([
  'id', 'agent', 'kind', 'level', 'target_id', 'target_name', 'campaign_name', 'adset_name', 'from_value', 'to_value', 'reason', 'impact', 'apply_note', 'status',
  'created', 'decided_at', 'applied_at', 'for_date', 'priority', 'baseline', 'expected', 'verdict', 'verdict_note', 'early_check', 'review_3d_at', 'review_7d_at', 'lesson_ids', 'caution',
]);
// ปันสั่ง 7 ธ.ค. 2569: Beary ลงมือแก้โฆษณาเองภายใต้ KPI/เพดาน → หน้านี้เป็น "สรุปการแก้ไข" ไม่ใช่คิวอนุมัติ
const KIND_TXT: Record<string, string> = {
  budget: 'ปรับงบรายวัน',
  budget_up: 'เพิ่มงบ',
  budget_down: 'ลดงบ',
  pause: 'หยุดชั่วคราว',
  resume: 'เปิดกลับ',
  add_ad: 'เพิ่มชิ้นโฆษณา',
  new_ad: 'เพิ่มชิ้นโฆษณา',
  create_ad: 'เพิ่มชิ้นโฆษณา',
  remove_ad: 'ลดชิ้นโฆษณา',
  pause_ad: 'ลดชิ้นโฆษณา',
  targeting: 'ปรับกลุ่มเป้าหมาย/พื้นที่',
  extend: 'ยืดเวลา',
};
const kindLabel = (k: string) => KIND_TXT[k] || k || 'แก้ไข';
const actTime = (p: any) => new Date(p.applied_at || p.decided_at || p.created || 0).getTime() || 0;
// รายการที่ Beary ลงมือแล้ว (สำเร็จ/ไม่สำเร็จ) เรียงใหม่สุดก่อน
const bearyDone = (P: any[]) => P.filter((p) => p.status === 'applied' || p.status === 'failed').sort((a, b) => actTime(b) - actTime(a));
function BearyTab({ R, PROPS, cards, leads }: { R: any; PROPS: any[]; cards: Cards; leads: Lead[] }) {
  const a = R.agent2 || {};
  const [f, setF] = useState('applied');
  const [q, setQ] = useState('');
  const [limit, setLimit] = useState(30);
  const cnt = (s: string) => PROPS.filter((p) => s === 'all' || p.status === s).length;
  const shown = PROPS.filter((p) => (f === 'all' || p.status === f) && (!q || JSON.stringify(p).includes(q))).sort((a, b) => actTime(b) - actTime(a));
  const planKeys = Object.keys(a).filter((k) => /^plan_/.test(k)).sort().reverse();
  return (
    <>
      <Panel tone="lede">
        <Agent code="BE" name="Beary · ผู้วางแผนงบรายวัน" />
        <h2>{a.headline}</h2>
        <p>{a.summary}</p>
      </Panel>
      <Card45 c={cards.beary} leads={leads} />
      {a.scenarios?.length > 0 && (
        <Panel title="ถ้าเลือกแนวทางนี้ สิ้นเดือนจะเป็นอย่างไร">
          <div className="at-scen">
            {a.scenarios.map((s: any, i: number) => (
              <div key={i} className={'s' + (['rec', 'recommended', 'plan'].includes(s.key) ? ' rec' : '')}>
                <div>
                  {s.label}
                  <small>{s.note}</small>
                </div>
                <div className="n">
                  {isNum(s.phones_end) ? '≈' + s.phones_end + ' ลีด' : s.phones_end}
                  <small>งบ/วัน {baht(s.daily)}</small>
                </div>
                <div className="n">{isNum(s.spend_end) ? baht(s.spend_end) : s.spend_end}</div>
              </div>
            ))}
          </div>
        </Panel>
      )}
      <Panel
        title={`สรุปการแก้ไขโฆษณาที่ Beary ดำเนินการ (${bearyDone(PROPS).length})`}
        right={
          <div className="at-filters">
            {(
              [
                ['applied', 'ทำแล้ว'],
                ['failed', 'ไม่สำเร็จ'],
                ['all', 'ทั้งหมด (รวมข้อเสนอเก่า)'],
              ] as const
            ).map(([k, l]) => (
              <button key={k} aria-pressed={f === k} onClick={() => setF(k)}>
                {l} {cnt(k)}
              </button>
            ))}
          </div>
        }
      >
        <p className="at-note">Beary ลงมือแก้โฆษณาเองตาม KPI (ปันสั่ง 7 ธ.ค. 2569) · เพดาน ฿750/วัน · ทุกรายการมี วัน/เวลา · สิ่งที่ทำ · เหตุผล · ก่อน → หลัง · ผล</p>
        <input className="at-search" placeholder="ค้นหา เช่น PORTA, Darion, 20261207" value={q} onChange={(e) => setQ(e.target.value)} />
        {!shown.length && <p className="at-note">ไม่มีรายการในหมวดนี้</p>}
        <div className="at-stack">
          {shown.slice(0, limit).map((p) => {
            const [lbl, t] = STATUS_TXT[p.status] || [p.status, 'mute'];
            const kindTxt: string = kindLabel(p.kind);
            const extra = Object.fromEntries(Object.entries(p).filter(([k]) => !KNOWN_PROP.has(k)));
            const v = VERDICT[p.verdict];
            return (
              <div key={p.id} className={`at-prop st-${p.status}`}>
                <div className="hd">
                  <div>
                    <div className="at-kind">
                      {thDateTime(p.applied_at || p.created)} · {kindTxt} · {p.level === 'ad' ? 'ชิ้นงาน' : p.level === 'adset' ? 'ชุดโฆษณา' : p.level === 'account' ? 'ทั้งบัญชี' : 'แคมเปญ'} · สำหรับ {thDate(p.for_date)}
                    </div>
                    <div className="tg">{p.target_name}</div>
                    {p.campaign_name && (
                      <div className="at-crumb">
                        <Row l="แคมเปญ" v={String(p.campaign_name).replace('SKB : ', '')} />
                        {p.adset_name && <Row l="ชุดโฆษณา" v={p.adset_name} />}
                      </div>
                    )}
                  </div>
                  <Pill tone={t}>{lbl}</Pill>
                </div>
                {(p.from_value || p.to_value) && (
                  <div className="at-change">
                    {p.from_value && <span className="from">{p.from_value}</span>}
                    {p.from_value && p.to_value && <span>→</span>}
                    {p.to_value && <span className="to">{p.to_value}</span>}
                  </div>
                )}
                {p.reason && <p className="at-why">เหตุผล: {p.reason}</p>}
                {p.impact && <p className="at-impact">{typeof p.impact === 'string' ? p.impact : JSON.stringify(p.impact)}</p>}
                {p.apply_note && <p className="at-note">{p.apply_note}</p>}
                {(p.baseline || p.expected || p.verdict) && (
                  <div className="at-lb">
                    <div className="hd2">
                      <span className="at-mute">ผล</span>
                      {v && <Pill tone={v[1]}>{v[0]}</Pill>}
                    </div>
                    {p.baseline && <Row l="ก่อนปรับ" v={typeof p.baseline === 'object' ? <AnyView v={p.baseline} /> : p.baseline} />}
                    {p.expected && <Row l="คาดว่า" v={typeof p.expected === 'object' ? <AnyView v={p.expected} /> : p.expected} />}
                    {p.early_check && <Row l="ผลจริง" v={typeof p.early_check === 'object' ? `${thDate(p.early_check.at)}: ${p.early_check.text}` : p.early_check} />}
                    {p.verdict_note && <Row l="สรุป" v={p.verdict_note} />}
                    {(p.review_3d_at || p.review_7d_at) && <Row l="ตรวจอีก" v={[p.review_3d_at && '3 วัน ' + thDate(p.review_3d_at), p.review_7d_at && '7 วัน ' + thDate(p.review_7d_at)].filter(Boolean).join(' · ')} />}
                    {p.lesson_ids?.length > 0 && <Row l="บทเรียน" v={p.lesson_ids.join(', ')} />}
                    {p.caution && <p className="at-caution">⚠ {p.caution}</p>}
                  </div>
                )}
                {Object.keys(extra).length > 0 && (
                  <details className="at-more-inline">
                    <summary>ข้อมูลเพิ่มเติม</summary>
                    <AnyView v={extra} />
                  </details>
                )}
                <p className="at-note">
                  {p.id} · บันทึก {thDateTime(p.created)}
                  {p.decided_at ? ` · ตัดสินใจ ${thDateTime(p.decided_at)}` : ''}
                  {p.applied_at ? ` · ทำจริง ${thDateTime(p.applied_at)}` : ''}
                </p>
              </div>
            );
          })}
        </div>
        {shown.length > limit && (
          <button className="btn" style={{ marginTop: 10 }} onClick={() => setLimit(limit + 30)}>
            แสดงเพิ่ม ({shown.length - limit} รายการ)
          </button>
        )}
      </Panel>
      {a.october && <PlanView o={a.october} />}
      {R.pilot && <MoreBox title={`ผลทดลองทีม AI (pilot)${R.pilot.title ? ' · ' + R.pilot.title : ''}`} v={R.pilot} />}
      {a.eksion_promo && <MoreBox title="แผนโปร EKSION" v={a.eksion_promo} />}
      {planKeys.map((k) => (
        <MoreBox key={k} title={`แผนงบรายวัน ${k.replace('plan_', '')}`} v={a[k]} />
      ))}
    </>
  );
}
function PlanView({ o }: { o: any }) {
  const rest = Object.fromEntries(Object.entries(o).filter(([k]) => !['split', 'headline', 'rules', 'checkpoints', 'phases', 'needs_from_pan', 'learning_basis'].includes(k)));
  return (
    <>
      <Panel title={`แผนงบเดือน (${o.by || 'Beary'}) · ใช้ ≈${baht(o.planned_spend || o.budget)} จากเพดาน ${baht(o.budget)}`}>
        {o.headline && <p className="at-p">{o.headline}</p>}
        <div className="at-kpis">
          <Kpi l="คาดได้ลีด" v={'≈' + n0(o.expected_phones)} />
          <Kpi l="ต้นทุน/ลีด (รวม)" v={baht(o.expected_cpl)} />
          <Kpi l="ต้นทุน/ลีด (MSG)" v={baht(o.expected_cpl_msg)} />
          <Kpi l="เหลือเผื่อใต้เพดาน" v={baht(o.reserve)} />
        </div>
        {o.split?.length > 0 && (
          <div className="at-tbl">
            <table>
              <thead>
                <tr>
                  <th>รายการ</th>
                  <th>เริ่ม/สถานะ</th>
                  <th className="r">งบ/วัน</th>
                  <th className="r">งบทั้งเดือน</th>
                  <th className="r">ลีดคาด</th>
                </tr>
              </thead>
              <tbody>
                {o.split.map((s: any, i: number) => (
                  <tr key={i}>
                    <td className="w">
                      <b>{s.name}</b>
                      <div className="at-meta">{s.why}</div>
                    </td>
                    <td className="w">
                      {s.start || '–'}
                      {s.status && <div className="at-meta">{s.status}</div>}
                    </td>
                    <td className="r">{baht(s.daily)}</td>
                    <td className="r">{baht(s.budget)}</td>
                    <td className="r">{s.est_phones != null ? '≈' + s.est_phones : '–'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
      <div className="at-two">
        {o.phases && (
          <Panel title="ลำดับเวลาในเดือน">
            <AnyView v={o.phases} />
          </Panel>
        )}
        {o.checkpoints && (
          <Panel title="จุดเช็กยอด">
            <AnyView v={o.checkpoints} />
          </Panel>
        )}
      </div>
      {o.needs_from_pan && (
        <Panel title="สิ่งที่ต้องได้จากปัน">
          <AnyView v={o.needs_from_pan} />
        </Panel>
      )}
      {o.learning_basis && (
        <Panel title="Beary ใช้บทเรียนอะไรวางแผนนี้">
          {o.learning_basis.map((x: any) => (
            <div key={x.id} className="at-lesson">
              <span className="lid">{x.id}</span>
              <p>{x.text}</p>
            </div>
          ))}
        </Panel>
      )}
      {o.rules && (
        <Panel title="กติกาที่ Beary ใช้ทุกวัน">
          <AnyView v={o.rules} />
        </Panel>
      )}
      <MoreBox title="รายละเอียดแผนเพิ่มเติม (สเปกชุดโฆษณา ฯลฯ)" v={rest} />
    </>
  );
}

/* ---------------- Susan ---------------- */
const IDEA_ST: Record<string, [string, string]> = {
  new: ['ใหม่ · รอ Susan', 'warn'],
  reviewed: ['Susan พิจารณาแล้ว', 'info'],
  shortlisted: ['คัดไว้ทำโฆษณา', 'good'],
  in_ads: ['ใช้ในโฆษณาแล้ว', 'solid'],
  parked: ['เก็บไว้ก่อน', 'mute'],
  dropped: ['ไม่ใช้', 'mute'],
};
const MTYPE: Record<string, string> = { image: 'ภาพ', video: 'วิดีโอ', copy: 'ข้อความ/แคปชัน', promo: 'โปรโมชัน', reuse: 'นำชิ้นเก่ากลับมาใช้', other: 'อื่น ๆ' };
const IDEA_GROUPS: Record<string, (i: any) => boolean> = {
  open: (i) => ['new', 'reviewed', 'shortlisted'].includes(i.status),
  susan: (i) => i.source === 'susan' || String(i.agent || '').includes('Susan'),
  mine: (i) => i.source === 'user',
  done: (i) => ['in_ads', 'parked', 'dropped'].includes(i.status),
  all: () => true,
};
function SusanTab({ R, IDEAS }: { R: any; IDEAS: any[] }) {
  const S = R.susan || {};
  const [view, setView] = useState<'ideas' | 'audience'>('ideas');
  const [f, setF] = useState('open');
  const [limit, setLimit] = useState(30);
  const list = useMemo(
    () => IDEAS.filter(IDEA_GROUPS[f]).sort((a, b) => (b.susan_score || 0) - (a.susan_score || 0) || String(b.created_at || b.created || '').localeCompare(String(a.created_at || a.created || ''))),
    [IDEAS, f]
  );
  return (
    <>
      <div className="at-filters">
        {(
          [
            ['ideas', 'คลังไอเดีย'],
            ['audience', 'กลุ่มเป้าหมาย vs ICP'],
          ] as const
        ).map(([k, l]) => (
          <button key={k} aria-pressed={view === k} onClick={() => setView(k)}>
            {l}
          </button>
        ))}
      </div>
      {view === 'audience' ? (
        <Audience A={S.audience} />
      ) : (
        <>
          <Panel tone="lede">
            <Agent code="SU" name="Susan · ฝ่ายวัดผล · คลังไอเดีย & สื่อ" />
            <h2>{S.headline}</h2>
            <p>{S.summary}</p>
            {S.scanned && <p className="at-note">สแกน: {S.scanned}</p>}
          </Panel>
          <Panel
            title={`คลังไอเดีย (${IDEAS.length})`}
            right={
              <div className="at-filters">
                {(
                  [
                    ['open', 'กำลังพิจารณา'],
                    ['susan', 'Susan เสนอ'],
                    ['mine', 'ไอเดียของปัน'],
                    ['done', 'ปิดแล้ว'],
                    ['all', 'ทั้งหมด'],
                  ] as const
                ).map(([k, l]) => (
                  <button key={k} aria-pressed={f === k} onClick={() => setF(k)}>
                    {l} {IDEAS.filter(IDEA_GROUPS[k]).length}
                  </button>
                ))}
              </div>
            }
          >
            {!list.length && <p className="at-note">ยังไม่มีไอเดียในหมวดนี้</p>}
            <div className="at-stack">
              {list.slice(0, limit).map((i) => {
                const [lbl, t] = IDEA_ST[i.status] || [i.status, 'mute'];
                return (
                  <div key={i.id} className="at-prop">
                    <div className="hd">
                      <div>
                        <div className="at-kind">
                          {i.source === 'user' ? 'จากปัน' : i.agent || 'Susan เสนอ'} · {MTYPE[i.media_type] || i.media_type || ''} · {i.model || ''} · {thDateTime(i.created_at || i.created)}
                        </div>
                        <div className="tg">{i.title}</div>
                      </div>
                      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                        {isNum(i.susan_score) && <span className="at-score">{'★'.repeat(i.susan_score) + '☆'.repeat(Math.max(0, 5 - i.susan_score))}</span>}
                        <Pill tone={t}>{lbl}</Pill>
                      </div>
                    </div>
                    {i.body && <p className="at-why">{i.body}</p>}
                    {i.evidence && (
                      <div className="at-note">
                        หลักฐาน: {Array.isArray(i.evidence) ? <AnyView v={i.evidence} /> : String(i.evidence)}
                      </div>
                    )}
                    {i.susan_note && (
                      <p className="at-snote">
                        <b>Susan: </b>
                        {i.susan_note}
                      </p>
                    )}
                    {i.suggested_use && <p className="at-impact">ใช้กับ: {i.suggested_use}</p>}
                    {i.link && /^https?:/.test(i.link) && (
                      <a href={i.link} target="_blank" rel="noopener noreferrer" className="at-note">
                        เปิดลิงก์ ↗
                      </a>
                    )}
                  </div>
                );
              })}
            </div>
            {list.length > limit && (
              <button className="btn" style={{ marginTop: 10 }} onClick={() => setLimit(limit + 30)}>
                แสดงเพิ่ม ({list.length - limit} รายการ)
              </button>
            )}
          </Panel>
          {S.library_notes?.length > 0 && (
            <Panel title="Susan สำรวจคลังสื่อ">
              <AnyView v={S.library_notes} />
              {S.limits && <p className="at-note">{S.limits}</p>}
            </Panel>
          )}
        </>
      )}
    </>
  );
}
function Audience({ A }: { A: any }) {
  if (!A) return <Panel><div className="empty">Susan ยังไม่ได้วิเคราะห์กลุ่มเป้าหมาย</div></Panel>;
  const byP: Record<string, any[]> = {};
  (A.icp || []).forEach((x: any) => (byP[x.product] = byP[x.product] || []).push(x));
  const ICP: Record<string, [string, string]> = { covered: ['ยิงครบ', 'solid'], partial: ['บางส่วน', 'warn'], missing: ['ยังไม่ได้ยิง', 'bad'] };
  return (
    <>
      <Panel tone="lede">
        <Agent code="SU" name="Susan · กลุ่มเป้าหมาย vs ICP" />
        <h2>{A.headline}</h2>
        <p>{A.summary}</p>
        <p className="at-note">
          {A.period} · อัปเดต {thDateTime(A.updated_at)}
        </p>
      </Panel>
      {A.kpis && (
        <div className="at-kpis">
          {A.kpis.map((k: any, i: number) => (
            <Kpi key={i} l={k.label} v={k.value} tone={k.tone === 'good' ? 'good' : k.tone === 'bad' ? 'bad' : ''} />
          ))}
        </div>
      )}
      <Panel title="ICP แต่ละกลุ่ม เรายิงถึงหรือยัง">
        {Object.entries(byP).map(([prod, list]) => (
          <Fragment key={prod}>
            <p className="at-eyebrow" style={{ margin: '12px 0 6px' }}>
              {prod}
            </p>
            <div className="at-icpgrid">
              {list.map((x, i) => {
                const [lbl, t] = ICP[x.status] || [x.status, 'mute'];
                return (
                  <div key={i} className={`at-icp ${x.status === 'missing' ? 'dash' : ''}`}>
                    <div className="hd">
                      <div>
                        <div className="tg">{x.seg}</div>
                        <div className="at-kind">ผู้ตัดสินใจอายุ {x.age}</div>
                      </div>
                      <Pill tone={t}>{lbl}</Pill>
                    </div>
                    <div className="at-crumb">
                      <Row l="ที่ยิงอยู่" v={x.targeting} />
                      <Row l="ลูกค้าตอบ" v={x.response} />
                    </div>
                    <p className="at-impact">ควรทำ: {x.action}</p>
                  </div>
                );
              })}
            </div>
          </Fragment>
        ))}
      </Panel>
      {A.findings && (
        <Panel title="สิ่งที่ Susan พบ">
          {typeof A.findings[0] === 'string' ? (
            <AnyView v={A.findings} />
          ) : (
            <div className="at-insights">
              {A.findings.map((i: any, k: number) => (
                <div key={k} className="at-insight" style={{ borderColor: i.tone === 'good' ? C.good : i.tone === 'bad' ? C.bad : C.warn }}>
                  <h3>{i.title}</h3>
                  <p>{i.body}</p>
                </div>
              ))}
            </div>
          )}
        </Panel>
      )}
      {A.geo && (
        <Panel title="พื้นที่: งบที่ใช้ เทียบ ลูกค้าที่ได้">
          <Legend
            items={[
              ['% งบหาเบอร์', C.spend],
              ['% ลูกค้าที่ระบุจังหวัด', C.phone],
            ]}
          />
          {A.geo.map((r: any, i: number) => (
            <div key={i} className="at-brow">
              <div>
                {r.name}
                {!r.in_icp && <span className="at-note"> · นอก ICP</span>}
              </div>
              <div className="bb">
                <Bar pct={r.spend_share} color={C.spend} />
                <Bar pct={r.lead_share} color={C.phone} />
              </div>
              <div className="bn">
                {baht(r.spend)} · {r.leads} ราย
                <br />
                <span className={r.hot ? 'at-hot' : 'at-note'}>ร้อน {r.hot}</span>
              </div>
            </div>
          ))}
          <p className="at-note">{A.geo_note || A.note}</p>
        </Panel>
      )}
      {A.audiences && (
        <Panel title="กลุ่มเป้าหมายที่ตั้งไว้">
          <AnyView v={A.audiences} />
        </Panel>
      )}
      {A.recs && (
        <Panel title="Susan แนะนำ">
          <AnyView v={A.recs} />
        </Panel>
      )}
      <MoreBox title="อายุ / เพศ" v={A.age} />
      <MoreBox title="ผลการตอบของลูกค้า (สรุปจากชีท)" v={A.leads} />
    </>
  );
}

/* ---------------- เรียนรู้ ---------------- */
const LSTATUS: Record<string, [string, string]> = { rule: ['กติกา', 'solid'], confirmed: ['ยืนยันแล้ว', 'good'], hypothesis: ['สมมติฐาน', 'warn'] };
function LearnTab({ R }: { R: any }) {
  const L = R.learning;
  if (!L) return <Panel><div className="empty">ยังไม่มีข้อมูลการเรียนรู้</div></Panel>;
  const col: Record<string, string> = { win: C.good, neutral: C.mute, loss: C.bad, inconclusive: C.warn, pending: C.spend };
  return (
    <>
      <Panel tone="lede">
        <Agent code="AL" name="Alex · ตรวจผลการกระทำของทีม" />
        <h2>{L.headline}</h2>
        <p>{L.summary}</p>
        <p className="at-note">
          อัปเดต {thDateTime(L.updated_at)} · เอกสารตั้งค่า {L.config_doc}
        </p>
      </Panel>
      {L.scorecard && (
        <Panel title="สกอร์การ์ด: ข้อเสนอที่ทำแล้วได้ผลแค่ไหน">
          <Legend items={Object.keys(col).map((k) => [VERDICT[k][0], col[k]] as [string, string])} />
          {L.scorecard.map((s: any, i: number) => (
            <div key={i} className="at-sc">
              <span>{s.label}</span>
              <div className="at-stackbar">
                {Object.keys(col).map((k) => (s[k] ? <i key={k} title={`${VERDICT[k][0]} ${s[k]}`} style={{ width: (s[k] / s.n) * 100 + '%', background: col[k] }} /> : null))}
              </div>
              <span className="at-note">
                {s.n} ข้อ · ได้ผล {s.win}
              </span>
            </div>
          ))}
        </Panel>
      )}
      {L.lessons && (
        <Panel title="สมุดบทเรียน">
          {L.lessons.map((x: any) => {
            const [lbl, t] = LSTATUS[x.status] || [x.status, 'mute'];
            return (
              <div key={x.id} className="at-lesson">
                <span className="lid">{x.id}</span>
                <div>
                  <div className="hd2">
                    <h3>{x.title}</h3>
                    <Pill tone={t}>
                      {lbl} · {x.count} ครั้ง
                    </Pill>
                  </div>
                  <p>{x.evidence}</p>
                </div>
              </div>
            );
          })}
        </Panel>
      )}
      {L.forecasts && (
        <Panel title="Beary ทำนายสิ้นเดือน vs ผลจริง">
          <div className="at-tbl">
            <table>
              <thead>
                <tr>
                  <th>วันที่ทำนาย</th>
                  <th>แนวทาง</th>
                  <th className="r">คาดลีด</th>
                  <th className="r">คาดงบ</th>
                  <th className="r">ผลจริง</th>
                </tr>
              </thead>
              <tbody>
                {L.forecasts
                  .slice()
                  .reverse()
                  .map((f: any, i: number) => (
                    <tr key={i}>
                      <td>{thDate(f.made_at)}</td>
                      <td className="w">{f.label}</td>
                      <td className="r">{n0(f.phones_end)}</td>
                      <td className="r">{baht(f.spend_end)}</td>
                      <td className="r">
                        {f.actual_phones == null ? 'รอสิ้นเดือน' : `${f.actual_phones} (${f.actual_phones - f.phones_end >= 0 ? '+' : ''}${f.actual_phones - f.phones_end})`}
                        {f.actual_spend != null ? ` · ${baht(f.actual_spend)}` : ''}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
          <p className="at-note">{L.forecast_note}</p>
        </Panel>
      )}
      <div className="at-two">
        {L.reviews_due && (
          <Panel title="คิวตรวจผล">
            <AnyView v={L.reviews_due} />
          </Panel>
        )}
        {L.experiment_rules && (
          <Panel title="กติกาการทดลอง">
            <AnyView v={L.experiment_rules} />
          </Panel>
        )}
      </div>
      {L.external_factors && (
        <Panel title="ปัจจัยภายนอกที่กระทบผล">
          <AnyView v={L.external_factors} />
        </Panel>
      )}
    </>
  );
}

/* ---------------- บันทึก ---------------- */
function LogTab({ LOG }: { LOG: any[] }) {
  const [limit, setLimit] = useState(40);
  return (
    <Panel title={`บันทึกการทำงานของทีม (${LOG.length})`}>
      {!LOG.length && <p className="at-note">ยังไม่มีบันทึก</p>}
      <div className="at-log">
        {LOG.slice(0, limit).map((e, i) => (
          <div key={i} className="e">
            <div className="t">
              {thDateTime(e.at)}
              <br />
              {e.agent}
            </div>
            <div>{e.text}</div>
          </div>
        ))}
      </div>
      {LOG.length > limit && (
        <button className="btn" style={{ marginTop: 10 }} onClick={() => setLimit(limit + 40)}>
          แสดงเพิ่ม
        </button>
      )}
    </Panel>
  );
}
