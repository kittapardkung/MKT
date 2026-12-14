#!/usr/bin/env node
/**
 * อ่านไฟล์ JSON ที่ data/agent-sync/*.json (คอมมิตไว้ในโค้ด repo — ดู README ในโฟลเดอร์นั้น)
 * แล้ว upsert เข้า Supabase:
 *   - scout / ads / almanac / tiktok.json → ตาราง agent_reports
 *   - susan.json → agent_reports (signals, positioning, pps, roadmap, video_orders)
 *                  + ตาราง ideas (คลัง Hook: แต่ละ hook = 1 แถว, id = susan-<code>)
 *   (COMPASS + SPARK ถูกรวมเข้า SUSAN แล้ว — ไม่ sync compass.json / spark.json อีก)
 *
 * ต้องมี environment variables ต่อไปนี้ตอนรัน:
 *   NEXT_PUBLIC_SUPABASE_URL — Project URL ของ Supabase
 *   SUPABASE_SECRET_KEY      — secret key (สิทธิ์เต็ม bypass RLS)
 */

import { readFileSync, existsSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { createClient } from '@supabase/supabase-js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = join(__dirname, '..', '..', 'data', 'agent-sync');

function requireEnv(name) {
  const v = process.env[name];
  if (!v) {
    console.error(`ขาด environment variable: ${name}`);
    process.exit(1);
  }
  return v;
}

function readJsonIfExists(path) {
  if (!existsSync(path)) return null;
  return JSON.parse(readFileSync(path, 'utf8'));
}

function blockData(block) {
  // block.mix = แดชบอร์ดสัดส่วนคอนเทนต์ (PPS / รุ่น / หมวด) ของ TIKTOK
  const data = block.mix
    ? { kind: 'mix', groups: block.mix }
    : block.columns
        ? block.groups
          ? { kind: 'table', columns: block.columns, groups: block.groups }
          : block.rows?.[0] && !Array.isArray(block.rows[0])
            ? { kind: 'drilldown', columns: block.columns, rows: block.rows }
            : { kind: 'table', columns: block.columns, rows: block.rows }
        : block.items
          ? {
              kind:
                typeof block.items[0] === 'string'
                  ? 'list'
                  : 'goal' in block.items[0]
                    ? 'todo'
                    : typeof block.items[0]?.value === 'number'
                      ? 'bar'
                      : 'kpi',
              items: block.items,
            }
          : block.rows
            ? { kind: 'scorecard', rows: block.rows }
            : null;
  // block.by = คนในทีมที่เขียนการ์ดนี้ (เช่น alex / beary) — หน้าเว็บแสดงเป็นป้ายชื่อบนการ์ด
  return data && block.by ? { ...data, by: block.by } : data;
}

// pruneStale: ลบการ์ดของ agent นี้ที่ไม่มีในไฟล์ JSON แล้ว (ใช้กับไฟล์ที่เป็นต้นฉบับทั้งหน้า)
async function syncReport(supabase, agent, idPrefix, doc, { pruneStale = false } = {}) {
  const rows = [];
  let sortOrder = 1;
  for (const [section, block] of Object.entries(doc)) {
    if (section === 'agent' || section === 'generated_at') continue;
    if (!block || typeof block !== 'object' || Array.isArray(block)) continue;
    rows.push({
      id: `${idPrefix}-${section}`,
      agent,
      section,
      title: block.title || section,
      body: block.body || '',
      data: blockData(block),
      sort_order: sortOrder++,
      updated_at: new Date().toISOString(),
    });
  }
  if (!rows.length) return 0;
  const { error } = await supabase.from('agent_reports').upsert(rows, { onConflict: 'id' });
  if (error) throw error;
  if (pruneStale) {
    const keep = rows.map((r) => `"${r.id}"`).join(',');
    const { error: delErr } = await supabase
      .from('agent_reports')
      .delete()
      .eq('agent', agent)
      .not('id', 'in', `(${keep})`)
      .not('id', 'like', 'adsteam-%'); // แถวของหน้า "ทีม Ads · ฉบับเต็ม" ไม่ใช่การ์ดของ ads.json — ห้ามลบ
    if (delErr) throw delErr;
  }
  return rows.length;
}

// คลัง Hook ของ Susan → ตาราง ideas · ไม่ส่ง interest/promoted_post_id เพื่อไม่ทับสิ่งที่ทีมกดไว้ในแอป
async function syncSusanHooks(supabase, doc) {
  const hooks = doc.hooks || [];
  if (!hooks.length) return 0;
  const rows = hooks.map((h) => ({
    id: `susan-${h.code}`,
    title: h.title,
    category: `${h.type} · ${h.product}`,
    note: [
      `Body: ${h.body}`,
      `CTA: ${h.cta}`,
      `กลุ่มเป้าหมาย: ${h.audience}`,
      h.evidence ? `อิงผล Meta Ads: ${h.evidence}` : '',
    ]
      .filter(Boolean)
      .join('\n'),
    code: h.code,
    product: h.product || '',
    type: h.type || '',
    formula: h.formula || null,
    score: Number(h.score || 7),
    agent: 'SUSAN',
    suggested_date: h.suggested_date || null,
    suggested_channel: 'TikTok',
    suggested_format: 'วิดีโอ',
  }));
  const { error } = await supabase.from('ideas').upsert(rows, { onConflict: 'id' });
  if (error) throw error;
  return rows.length;
}

// ads-team.json = ข้อมูลทั้งหมดจาก Artifact ทีม Ads (รายงาน · ผลรายแคมเปญ · ข้อเสนอ · ไอเดีย · บันทึก)
// เก็บใน agent_reports (agent ADS, id adsteam-*) เป็นข้อมูลดิบ — หน้า AdsTeamPage โหลดเองเฉพาะตอนเปิดหน้า
async function syncAdsTeam(supabase, doc) {
  const parts = [
    ['report', 'รายงานล่าสุดทีม Ads', doc.report],
    ['perf', 'ผลรายแคมเปญ รายสัปดาห์/รายเดือน', doc.perf],
    ['proposals', 'ข้อเสนอของ Beary', { items: doc.proposals || [] }],
    ['ideas', 'คลังไอเดีย Susan (ทีม Ads)', { items: doc.ideas || [] }],
    ['log', 'บันทึกการทำงานทีม Ads', { items: doc.log || [] }],
  ].filter(([, , v]) => v);
  const rows = parts.map(([section, title, payload], i) => ({
    id: `adsteam-${section}`,
    agent: 'ADS',
    section: `adsteam_${section}`,
    title,
    body: doc.exported_at || '',
    data: { kind: 'adsteam', source: doc.source_artifact, exported_at: doc.exported_at, payload },
    sort_order: 900 + i,
    updated_at: new Date().toISOString(),
  }));
  const { error } = await supabase.from('agent_reports').upsert(rows, { onConflict: 'id' });
  if (error) throw error;
  return rows.length;
}

async function main() {
  const supabaseUrl = requireEnv('NEXT_PUBLIC_SUPABASE_URL');
  const supabaseSecretKey = requireEnv('SUPABASE_SECRET_KEY');
  const supabase = createClient(supabaseUrl, supabaseSecretKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const scout = readJsonIfExists(join(DATA_DIR, 'scout.json'));
  const susan = readJsonIfExists(join(DATA_DIR, 'susan.json'));
  const ads = readJsonIfExists(join(DATA_DIR, 'ads.json'));
  const almanac = readJsonIfExists(join(DATA_DIR, 'almanac.json'));
  const tiktok = readJsonIfExists(join(DATA_DIR, 'tiktok.json'));

  if (scout) console.log(`SCOUT: sync ${await syncReport(supabase, 'SCOUT', 'scout', scout)} rows`);
  if (susan) {
    console.log(`SUSAN: sync ${await syncReport(supabase, 'SUSAN', 'susan', susan)} rows`);
    console.log(`SUSAN: sync ${await syncSusanHooks(supabase, susan)} hooks`);
  }
  if (ads) console.log(`ADS: sync ${await syncReport(supabase, 'ADS', 'ads', ads, { pruneStale: true })} rows`);
  const adsTeam = readJsonIfExists(join(DATA_DIR, 'ads-team.json'));
  if (adsTeam) console.log(`ADS TEAM (artifact): sync ${await syncAdsTeam(supabase, adsTeam)} rows`);
  // ผลรายแคมเปญจริงจาก Meta (web/scripts/pack-ads-campaigns.mjs) → หน้า ทีม Ads แท็บ "ผลรายแคมเปญ"
  const adsCampaigns = readJsonIfExists(join(DATA_DIR, 'ads-campaigns.json'));
  if (adsCampaigns) {
    const { error } = await supabase.from('agent_reports').upsert(
      [
        {
          id: 'adsteam-campaigns',
          agent: 'ADS',
          section: 'adsteam_campaigns',
          title: 'ผลรายแคมเปญจริงจาก Meta',
          body: adsCampaigns.updated_at || '',
          data: { kind: 'adsteam', source: adsCampaigns.source, exported_at: adsCampaigns.updated_at, payload: adsCampaigns },
          sort_order: 905,
          updated_at: new Date().toISOString(),
        },
      ],
      { onConflict: 'id' }
    );
    if (error) throw error;
    console.log(`ADS TEAM (Meta campaigns): sync 1 row · ข้อมูลถึง ${adsCampaigns.data_until}`);
  }
  // ยอดจองจริง (แอป Wuling Cash Flow) เทียบเบอร์ลีด CRM → หน้า ทีม Ads แท็บภาพรวม ส่วน "ยอดจองจริง" (ตัวเลขรวมเท่านั้น · repo PUBLIC)
  const bookings = readJsonIfExists(join(DATA_DIR, 'bookings.json'));
  if (bookings) {
    const { error } = await supabase.from('agent_reports').upsert(
      [
        {
          id: 'adsteam-bookings',
          agent: 'ADS',
          section: 'adsteam_bookings',
          title: bookings.title || 'ยอดจองจริง vs เบอร์ลีด',
          body: bookings.updated_at || '',
          data: { kind: 'adsteam', source: 'Wuling Cash Flow + CRM', exported_at: bookings.updated_at, payload: bookings },
          sort_order: 906,
          updated_at: new Date().toISOString(),
        },
      ],
      { onConflict: 'id' }
    );
    if (error) throw error;
    console.log(`ADS TEAM (ยอดจอง): sync 1 row · ข้อมูลถึง ${bookings.data_until}`);
  }
  // ALMANAC เขียนการ์ดของตัวเอง (almanac-*) ลง Supabase ทุกรอบ 19:37 ตั้งแต่ 1 ธ.ค. 2569 → ห้ามซิงก์ almanac.json ทับ
  if (almanac) console.log('ALMANAC: ข้าม (ALMANAC อัปเดตการ์ดเองใน Supabase · almanac.json เป็นสำเนาเก่า)');
  // TIKTOK: ตั้งแต่ 1 ธ.ค. 2569 แต่ละทีมแก้การ์ดของตัวเองตรงในแอป (X11 · E130 · S41) — edit = pipeline/บรีฟ/แดชบอร์ด · Susan = ลำดับคลิป/รายงาน/สิ่งที่รอปัน
  // → ห้ามซิงก์ tiktok.json ทับ (เดิม push ไฟล์ใดก็ได้ใน data/agent-sync ทำให้การ์ด TIKTOK ทั้งหน้าถูกเขียนกลับเป็นของเก่า)
  if (tiktok) console.log('TIKTOK: ข้าม (ทีมอัปเดตการ์ดเองใน Supabase · tiktok.json เป็นสำเนาเก่า)');

  // การ์ดที่ปันสั่งลบ (data/agent-sync/removed-cards.json)
  const removed = readJsonIfExists(join(DATA_DIR, 'removed-cards.json'));
  const removeIds = (removed?.ids || []).map((x) => (typeof x === 'string' ? x : x.id)).filter(Boolean);
  if (removeIds.length) {
    const { error } = await supabase.from('agent_reports').delete().in('id', removeIds);
    if (error) throw error;
    console.log(`ลบการ์ดที่สั่งลบ: ${removeIds.join(', ')}`);
  }

  if (!scout && !susan && !ads && !almanac && !tiktok) {
    console.log('ไม่พบไฟล์ agent-sync ใดๆ ใน data/agent-sync/ — ไม่มีอะไรให้ sync');
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
