#!/usr/bin/env node
/**
 * สร้าง data/agent-sync/ads-campaigns.json = ผลรายแคมเปญจริงจาก Meta (รายวัน → รายสัปดาห์/รายเดือน)
 * ใช้แทนกลุ่มแคมเปญเก่าในแท็บ "ผลรายแคมเปญ" ของหน้า ทีม Ads (adsteam-campaigns)
 *
 * ขั้นตอน (Claude session ที่มีเครื่องมือ Meta Ads):
 *   1. ads_get_ad_entities level=campaign, time_increment="1", time_range ตั้งแต่ 2026-08-01 ถึงวันนี้,
 *      fields: id,name,effective_status,amount_spent,actions:onsite_conversion.messaging_conversation_started_7d,post_engagement,like
 *      → เก็บค่า ad_entities (array) เป็นไฟล์ JSON
 *   2. node web/scripts/pack-ads-campaigns.mjs <ไฟล์นั้น> [YYYY-MM-DD ข้อมูลถึง] [crm-leads.json]
 *      crm-leads.json (ไม่บังคับ) = ลีดรายวันจาก Supabase crm หลังวันที่ Artifact มีลีด: {"2026-12-01":{"buy":13,"rent":0}}
 *      (ซื้อ = interested_model/source ไม่มีคำว่า "เช่า" · นิยามเดียวกับทีม Ads)
 *   3. commit + push → Action sync เข้า agent_reports id adsteam-campaigns
 *
 * ลีด (เบอร์) ไม่ได้มาจาก Meta: ใช้ของ Artifact ทีม Ads (ads-team.json perf) เฉพาะช่วงที่ Artifact มีข้อมูลครบ
 */
import { readFileSync, writeFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const src = process.argv[2];
if (!src) {
  console.error('ใช้: node web/scripts/pack-ads-campaigns.mjs <meta-daily.json> [YYYY-MM-DD]');
  process.exit(1);
}
const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA = join(__dirname, '..', '..', 'data', 'agent-sync');
const rows = JSON.parse(readFileSync(src, 'utf8'));
const team = JSON.parse(readFileSync(join(DATA, 'ads-team.json'), 'utf8'));
const AP = team.perf || {};
const leadsUntil0 = AP.data_until || '';
const crm = process.argv[4] ? JSON.parse(readFileSync(process.argv[4], 'utf8')) : {};
const crmDays = Object.keys(crm).sort();
const leadsUntil = crmDays.length ? crmDays[crmDays.length - 1] : leadsUntil0;

const num = (v) => (v == null || v === '' ? 0 : typeof v === 'object' ? Number(v.value) || 0 : Number(v) || 0);
const dataUntil = process.argv[3] || rows.reduce((m, r) => (r.date_start > m ? r.date_start : m), '');
const addDays = (d, n) => {
  const t = new Date(d + 'T00:00:00Z');
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
};
const cutoff = addDays(dataUntil, -44); // 45 วันล่าสุด (นับวันข้อมูลล่าสุดด้วย)
const TH = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const thd = (d) => `${+d.slice(8, 10)} ${TH[+d.slice(5, 7) - 1]}`;
const EN = { JAN: 0, FEB: 1, MAR: 2, APR: 3, MAY: 4, JUN: 5, JUL: 6, JULY: 6, AUG: 7, SEP: 8, OCT: 9, NOV: 10, DEC: 11 };

// ---- แคมเปญ ----
const camps = new Map();
for (const r of rows) {
  const s = num(r.amount_spent);
  let c = camps.get(r.id);
  if (!c) camps.set(r.id, (c = { id: r.id, name: r.name, status: r.effective_status, spend: 0, first: null, last: null }));
  c.spend += s;
  if (s > 0) {
    if (!c.first || r.date_start < c.first) c.first = r.date_start;
    if (!c.last || r.date_start > c.last) c.last = r.date_start;
  }
}
const kindOf = (n) => (/follow/i.test(n) ? 'follow' : /\bAWN\b/.test(n) ? 'awn' : /เช่า/.test(n) ? 'rent' : 'msg');
const shortName = (n) => {
  let s = n.replace(/^[A-Z]+\s*:\s*/, '').replace(/^MSG\s+/i, '').replace(/Wuling Chonburi\s*/gi, '').replace(/Wuling\s+/gi, '');
  const m = s.match(/<([^>]+)>/);
  let when = '';
  if (m) {
    const t = m[1].trim().split(/\s+/); // "30 NOV 69" | "9-22 NOV 69" | "17 OCT 69"
    const mon = EN[(t[1] || '').toUpperCase()];
    if (mon != null) when = `${t[0]} ${TH[mon]}`;
    s = s.slice(0, m.index);
  }
  s = s.replace(/\s+/g, ' ').trim();
  return when ? `${s} · ${when}` : s;
};
const list = [...camps.values()]
  .filter((c) => c.spend > 0)
  .map((c) => {
    const active = c.status === 'ACTIVE';
    const bucket = active ? 'active' : c.last && c.last >= cutoff ? 'recent' : 'old';
    return { ...c, spend: Math.round(c.spend * 100) / 100, kind: kindOf(c.name), short: shortName(c.name), bucket };
  })
  .sort((a, b) => ({ active: 0, recent: 1, old: 2 })[a.bucket] - ({ active: 0, recent: 1, old: 2 })[b.bucket] || (b.last || '').localeCompare(a.last || ''));
const keyOf = new Map(list.map((c) => [c.id, c.bucket === 'old' ? 'OLD' : c.id]));
const old = list.filter((c) => c.bucket === 'old');
const groups = [
  ...list
    .filter((c) => c.bucket !== 'old')
    .map((c) => ({
      key: c.id,
      kind: c.kind,
      name: c.short,
      status: c.bucket,
      tag: c.bucket === 'active' ? 'กำลังวิ่ง' : `หยุด ${thd(c.last)}`,
      full_name: c.name,
      first: c.first,
      last: c.last,
    })),
  ...(old.length
    ? [
        {
          key: 'OLD',
          kind: 'msg',
          name: `แคมเปญที่หยุดแล้ว (${old.length})`,
          status: 'old',
          tag: `หยุดก่อน ${thd(cutoff)}`,
          members: old.map((c) => ({ name: c.short, full_name: c.name, first: c.first, last: c.last, kind: c.kind })),
        },
      ]
    : []),
];

// ---- รวมรายวัน → สัปดาห์ / เดือน ----
const blank = () => ({ spend: 0, chats: 0, eng: 0, likes: 0 });
const addTo = (by, k, r) => {
  const x = (by[k] ||= blank());
  x.spend += num(r.amount_spent);
  x.chats += num(r['actions:onsite_conversion.messaging_conversation_started_7d']);
  x.eng += num(r.post_engagement);
  x.likes += num(r.like);
};
const monday = (d) => {
  const t = new Date(d + 'T00:00:00Z');
  return addDays(d, -((t.getUTCDay() + 6) % 7));
};
const weeks = new Map(),
  months = new Map(),
  daily = new Map(),
  dailyKind = new Map(); // รายวันแยกประเภท (กราฟ "งบรายวัน vs ลีดที่ได้" หน้า ทีม Ads)
const FIRST_WEEK = '2026-08-31';
for (const r of rows) {
  const k = keyOf.get(r.id);
  if (!k || num(r.amount_spent) === 0) continue;
  const d = r.date_start;
  daily.set(d, (daily.get(d) || 0) + num(r.amount_spent));
  const dk = dailyKind.get(d) || { spend_buy: 0, spend_rent: 0, spend_brand: 0, chats_buy: 0, chats_rent: 0 };
  const kind = kindOf(r.name || '');
  const ch = num(r['actions:onsite_conversion.messaging_conversation_started_7d']);
  if (kind === 'msg') (dk.spend_buy += num(r.amount_spent)), (dk.chats_buy += ch);
  else if (kind === 'rent') (dk.spend_rent += num(r.amount_spent)), (dk.chats_rent += ch);
  else dk.spend_brand += num(r.amount_spent);
  dailyKind.set(d, dk);
  const mk = d.slice(0, 7);
  if (!months.has(mk)) months.set(mk, { key: mk, by: {} });
  addTo(months.get(mk).by, k, r);
  if (d >= FIRST_WEEK) {
    const wk = monday(d);
    if (!weeks.has(wk)) weeks.set(wk, { key: wk, by: {} });
    addTo(weeks.get(wk).by, k, r);
  }
}
const round = (by) => {
  for (const x of Object.values(by)) for (const f of Object.keys(x)) x[f] = f === 'spend' ? Math.round(x[f] * 100) / 100 : Math.round(x[f]);
  return by;
};
const leadsOf = (list, key, end) => {
  const a = (list || []).find((p) => p.key === key);
  const start = key.length === 7 ? key + '-01' : key;
  // ช่วงที่เลยวันลีดของ Artifact → นับจาก crm ได้เฉพาะยอดรวม (ไม่มีอัตราแชท→ลีด รายแคมเปญ)
  if (end > leadsUntil0 && end <= leadsUntil) {
    // ส่วนต้นช่วงที่ Artifact มีแล้ว (ถึง leadsUntil0) ใช้ของ Artifact · ส่วนหลังนับจาก crm
    const fromArt = a && start <= leadsUntil0;
    let buy = fromArt ? (a.phones_sales ?? a.phones ?? 0) : 0,
      rent = fromArt ? (a.phones_rent ?? 0) : 0;
    for (let d = fromArt ? addDays(leadsUntil0, 1) : start; d <= end; d = addDays(d, 1)) {
      buy += crm[d]?.buy || 0;
      rent += crm[d]?.rent || 0;
    }
    return { phones: buy + rent, phones_sales: buy, phones_rent: rent, rate: null, rate_src: 'ลีดจาก crm (ยังไม่มีอัตราแชท→ลีด รายแคมเปญ)', leads_only_total: true };
  }
  if (!a || !leadsUntil || end > leadsUntil) return { phones: null, phones_sales: null, phones_rent: null, rate: null, rate_src: null, no_leads: true };
  return { phones: a.phones ?? null, phones_sales: a.phones_sales ?? null, phones_rent: a.phones_rent ?? null, rate: a.rate ?? AP.rate ?? null, rate_src: a.rate_src || null };
};
const weekList = [...weeks.values()]
  .sort((a, b) => a.key.localeCompare(b.key))
  .map((w) => {
    const end = addDays(w.key, 6);
    const partial = end > dataUntil;
    const lastDay = partial ? dataUntil : end;
    const sameMonth = w.key.slice(5, 7) === end.slice(5, 7);
    const label = sameMonth ? `${+w.key.slice(8)}–${thd(end)}` : `${thd(w.key)}–${thd(end)}`;
    const spend = Math.round(Object.values(w.by).reduce((s, x) => s + x.spend, 0) * 100) / 100;
    return { key: w.key, label: partial ? `${label} (ถึง ${thd(lastDay)})` : label, partial, spend, by: round(w.by), ...leadsOf(AP.weeks, w.key, lastDay) };
  });
const lastOfMonth = (mk) => addDays(addDays(mk + '-01', 32).slice(0, 7) + '-01', -1);
const monthList = [...months.values()]
  .sort((a, b) => a.key.localeCompare(b.key))
  .map((m) => {
    const end = lastOfMonth(m.key);
    const partial = end > dataUntil;
    const spend = Math.round(Object.values(m.by).reduce((s, x) => s + x.spend, 0) * 100) / 100;
    const label = `${TH[+m.key.slice(5) - 1]} ${+m.key.slice(0, 4) + 543}` + (partial ? ` (ถึง ${thd(dataUntil)})` : '');
    return { key: m.key, label, partial, spend, by: round(m.by), ...leadsOf(AP.months, m.key, partial ? dataUntil : end) };
  });

const out = {
  agent: 'ADSTEAM',
  source: 'Meta Ads (ระดับแคมเปญ รายวัน)',
  updated_at: new Date().toISOString(),
  data_until: dataUntil,
  leads_until: leadsUntil,
  cutoff,
  rate: AP.rate ?? null,
  targets: AP.targets || null,
  note:
    `งบ/แชท/engagement/ถูกใจ ดึงตรงจาก Meta ระดับแคมเปญ ถึง ${thd(dataUntil)}` +
    (dataUntil ? ' (วันล่าสุดอาจยังไม่จบวัน)' : '') +
    ` · ลีดซื้อ: ถึง ${leadsUntil0 ? thd(leadsUntil0) : '–'} จากทีม Ads` +
    (leadsUntil > leadsUntil0 ? `, ${addDays(leadsUntil0, 1) === leadsUntil ? thd(leadsUntil) : thd(addDays(leadsUntil0, 1)) + '–' + thd(leadsUntil)} นับจาก crm (ยังไม่แยกลีดรายแคมเปญ)` : '') +
    ` · แคมเปญที่หยุดก่อน ${thd(cutoff)} (เกิน 45 วัน) รวมเป็น "แคมเปญที่หยุดแล้ว" · สัปดาห์เริ่มวันจันทร์`,
  groups,
  campaigns: list.map(({ id, name, short, kind, status, bucket, spend, first, last }) => ({ id, name, short, kind, status, bucket, spend, first, last })),
  weeks: weekList,
  months: monthList,
  daily_total: [...daily.entries()].sort().map(([date, spend]) => ({ date, spend: Math.round(spend * 100) / 100 })),
  // รายวันแยก ซื้อ/เช่า/ภาพลักษณ์ + ลีดจาก crm (ถ้าส่ง crm-leads.json) — วันที่ไม่ได้ดึงรอบนี้ คงค่าจากไฟล์เดิม
  daily: (() => {
    let prev = [];
    try {
      prev = JSON.parse(readFileSync(join(DATA, 'ads-campaigns.json'), 'utf8')).daily || [];
    } catch {}
    const m = new Map(prev.map((x) => [x.date, x]));
    const r2 = (v) => Math.round(v * 100) / 100;
    for (const [date, k] of dailyKind) {
      const spend = r2(k.spend_buy + k.spend_rent + k.spend_brand);
      m.set(date, {
        date,
        spend,
        spend_buy: r2(k.spend_buy),
        spend_rent: r2(k.spend_rent),
        spend_brand: r2(k.spend_brand),
        chats_buy: k.chats_buy,
        chats_rent: k.chats_rent,
        leads_buy: crm[date] ? crm[date].buy || 0 : m.get(date)?.leads_buy ?? null,
        leads_rent: crm[date] ? crm[date].rent || 0 : m.get(date)?.leads_rent ?? null,
      });
    }
    return [...m.values()].sort((a, b) => a.date.localeCompare(b.date));
  })(),
};
writeFileSync(join(DATA, 'ads-campaigns.json'), JSON.stringify(out, null, 1) + '\n');
console.log(`เขียน ads-campaigns.json: ข้อมูลถึง ${dataUntil} · ตัด ${cutoff}`);
for (const g of groups) console.log(`  ${g.status.padEnd(6)} ${g.name} [${g.tag}]`);
console.log(`  สัปดาห์ ${weekList.length} · เดือน ${monthList.length}`);
