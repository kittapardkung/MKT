import type { Lead } from '@/lib/types';

/**
 * นิยามกลางของ "ลีด" ที่ทุกหน้าในแอปต้องใช้ร่วมกัน (ปันสั่ง 21 ธ.ค. 2569: ตัวเลขลีดทุกหน้าต้องเท่ากันเสมอ แบบ real time)
 *
 * - แหล่งเดียว: Supabase crm (view public.leads_compat) ที่โหลดสดในเบราว์เซอร์ — ห้ามใช้ตัวเลขลีดที่ cache ไว้ใน json
 * - ลีด (เบอร์ลูกค้า) ของเดือน = ลีดที่ created_date อยู่ในเดือนนั้น (เวลาไทย) และไม่ใช่ลีดเช่า (ไม่มีคำว่า "เช่า")
 * - เป้ารายเดือนอยู่ที่ LEAD_MONTH_GOAL ที่เดียว
 * - แหล่งที่มา (ปันอนุมัติ 21 ธ.ค. 2569 · อนุมานจากช่อง source เท่านั้น):
 *     "Facebook Messenger" = ลีดจากโฆษณา (Meta Ad) · "Call Center / เจ้าของส่งเข้า" = ออร์แกนิก
 *   CRM ไม่เก็บว่ามาจากโฆษณาตัวไหน ตัวเลขแยกนี้จึงเป็นค่าประมาณ ต้องมีป้าย "อนุมาน" ทุกที่ที่แสดง
 */

export function isBuyLead(l: Pick<Lead, 'interested_model' | 'source'>): boolean {
  return !/เช่า/.test(`${l.interested_model || ''} ${l.source || ''}`);
}

/** เดือนปัจจุบันตามเวลาไทย รูปแบบ YYYY-MM */
export function bkkMonth(): string {
  return new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 7);
}

/** วันนี้ตามเวลาไทย รูปแบบ YYYY-MM-DD */
export function bkkToday(): string {
  return new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
}

export function leadsInMonth(leads: Lead[], month: string): Lead[] {
  return leads.filter((l) => (l.created_date || '').slice(0, 7) === month);
}

export type LeadOrigin = 'ad' | 'organic';

/** แหล่งที่มาแบบอนุมาน: Call Center = ออร์แกนิก, ที่เหลือ (Facebook Messenger) = โฆษณา Meta */
export function leadOrigin(l: Pick<Lead, 'source'>): LeadOrigin {
  return /call\s*center|เจ้าของส่งเข้า/i.test(l.source || '') ? 'organic' : 'ad';
}

export const ORIGIN_LABEL: Record<LeadOrigin, string> = { ad: 'Meta', organic: 'Call Center' };
export const ORIGIN_NOTE = 'แยกแบบอนุมาน: Facebook Messenger = เบอร์จาก Meta Ad · Call Center = ออร์แกนิก';

/** แยกจำนวนเบอร์ตามแหล่ง (ใช้กับรายการลีดชุดใดก็ได้ เช่น ช่วงวันที่ที่เลือก) */
export function originSplit(leads: Pick<Lead, 'source'>[]): { ad: number; organic: number } {
  const ad = leads.filter((l) => leadOrigin(l) === 'ad').length;
  return { ad, organic: leads.length - ad };
}

/** ข้อความสั้นแบบเดียวกันทุกหน้า เช่น "Meta 67 · Call Center 27" */
export function originSplitText(s: { ad: number; organic: number }): string {
  return `${ORIGIN_LABEL.ad} ${s.ad} · ${ORIGIN_LABEL.organic} ${s.organic}`;
}

/** นับลีดของเดือน (นิยามเดียวกับหน้า ADS และหน้าภาพรวม) · ad/organic นับเฉพาะลีดซื้อ */
export function monthLeadCounts(
  leads: Lead[],
  month: string,
): { buy: number; rent: number; all: number; ad: number; organic: number } {
  const mine = leadsInMonth(leads, month);
  const buyLeads = mine.filter(isBuyLead);
  const ad = buyLeads.filter((l) => leadOrigin(l) === 'ad').length;
  return { buy: buyLeads.length, rent: mine.length - buyLeads.length, all: mine.length, ad, organic: buyLeads.length - ad };
}

/** ต้นทุนต่อเบอร์โฆษณา = งบ Meta ÷ ลีดโฆษณา (ไม่หารด้วยลีดออร์แกนิก) */
export function costPerAdLead(spend: number | null | undefined, adLeads: number): number | null {
  return typeof spend === 'number' && adLeads > 0 ? spend / adLeads : null;
}

/** เป้า/เพดานรายเดือนที่ปันกำหนด — ที่เดียวทั้งแอป (ไม่มี = "รอปันกำหนด") */
// ad / organic = เป้าแยกตามแหล่ง (ไม่มี = ยังไม่ได้ตั้ง) · เป้า ฿/เบอร์โฆษณา = cap ÷ ad
export const LEAD_MONTH_GOAL: Record<
  string,
  { leads: number; cap: number; daily: number; note: string; ad?: number; organic?: number }
> = {
  '2026-12': { leads: 150, cap: 23250, daily: 750, note: 'ปันกำหนด 2 ธ.ค.: เป้า 150 เบอร์ · งบ ฿750/วัน × 31 วัน' },
  '2027-01': {
    leads: 215,
    cap: 23250,
    daily: 750,
    ad: 180,
    organic: 35,
    note: 'ปันกำหนด 21 ธ.ค.: เป้ารวม 215 เบอร์ = โฆษณา 180 (≤฿130/เบอร์) + ออร์แกนิก ~35 · งบโฆษณาคง ฿23,250',
  },
};
