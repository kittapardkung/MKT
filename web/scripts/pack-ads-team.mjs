#!/usr/bin/env node
/**
 * รวมข้อมูลจากฐานข้อมูลของ Artifact "Wuling Chonburi Ads Team"
 * (https://claude.ai/artifact/EiRWpB6rQ2FnXtfAqRcbSC) เป็นไฟล์เดียว data/agent-sync/ads-team.json
 *
 * ขั้นตอน (ทำโดย Claude session ที่มีเครื่องมือ ArtifactData — GitHub Action อ่าน Artifact เองไม่ได้):
 *   1. ArtifactData get/list ของ Artifact ด้านบน พร้อม out_dir=<DIR>
 *        reports/latest · reports/perf · proposals (list, limit 1000) · ideas (list, limit 1000) · runs/log
 *   2. node web/scripts/pack-ads-team.mjs <DIR>
 *   3. commit + push → GitHub Action sync เข้า agent_reports (id adsteam-*) → หน้า "ทีม Ads · ฉบับเต็ม"
 */
import { readFileSync, readdirSync, existsSync, writeFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const dir = process.argv[2];
if (!dir || !existsSync(dir)) {
  console.error('ใช้: node web/scripts/pack-ads-team.mjs <โฟลเดอร์ที่ ArtifactData บันทึกไว้>');
  process.exit(1);
}
const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT = join(__dirname, '..', '..', 'data', 'agent-sync', 'ads-team.json');

const read = (p) => (existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : null);
const readAll = (sub) => {
  const d = join(dir, sub);
  if (!existsSync(d)) return [];
  return readdirSync(d)
    .filter((f) => f.endsWith('.json'))
    .map((f) => ({ id: f.replace(/\.json$/, ''), ...read(join(d, f)) }));
};

const report = read(join(dir, 'reports', 'latest.json'));
if (!report) {
  console.error('ไม่พบ reports/latest.json');
  process.exit(1);
}
const perf = read(join(dir, 'reports', 'perf.json'));
const proposals = readAll('proposals').sort((a, b) => (b.created || b.id).localeCompare(a.created || a.id));
const ideas = readAll('ideas').sort((a, b) => (b.created_at || b.created || b.id).localeCompare(a.created_at || a.created || a.id));
const log = (read(join(dir, 'runs', 'log.json'))?.entries || []).slice().sort((a, b) => (b.at || '').localeCompare(a.at || ''));

const out = {
  agent: 'ADSTEAM',
  source_artifact: 'https://claude.ai/artifact/EiRWpB6rQ2FnXtfAqRcbSC',
  exported_at: new Date().toISOString(),
  report,
  perf,
  proposals,
  ideas,
  log,
};
writeFileSync(OUT, JSON.stringify(out) + '\n');
console.log(
  `เขียน ${OUT}: report ${report.generated_at} · perf ${perf?.updated_at} · ข้อเสนอ ${proposals.length} · ไอเดีย ${ideas.length} · บันทึก ${log.length}`
);
