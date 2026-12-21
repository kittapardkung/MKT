import type { Lead } from '@/lib/types';

/**
 * นิยามกลางของ "ลีด" ที่ทุกหน้าในแอปต้องใช้ร่วมกัน (ปันสั่ง 21 ธ.ค. 2569: ตัวเลขลีดทุกหน้าต้องเท่ากันเสมอ แบบ real time)
 *
 * - แหล่งเดียว: Supabase crm (view public.leads_compat) ที่โหลดสดในเบราว์เซอร์ — ห้ามใช้ตัวเลขลีดที่ cache ไว้ใน json
 * - ลีด (เบอร์ลูกค้า) ของเดือน = ลีดที่ created_date อยู่ในเดือนนั้น (เวลาไทย) และไม่ใช่ลีดเช่า (ไม่มีคำว่า "เช่า")
 * - เป้ารายเดือนอยู่ที่ LEAD_MONTH_GOAL ที่เดียว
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

/** นับลีดซื้อ + ลีดเช่าของเดือน (นิยามเดียวกับหน้า ADS และหน้าภาพรวม) */
export function monthLeadCounts(leads: Lead[], month: string): { buy: number; rent: number; all: number } {
  const mine = leadsInMonth(leads, month);
  const buy = mine.filter(isBuyLead).length;
  return { buy, rent: mine.length - buy, all: mine.length };
}

/** เป้า/เพดานรายเดือนที่ปันกำหนด — ที่เดียวทั้งแอป (ไม่มี = "รอปันกำหนด") */
export const LEAD_MONTH_GOAL: Record<string, { leads: number; cap: number; daily: number; note: string }> = {
  '2026-12': { leads: 150, cap: 23250, daily: 750, note: 'ปันกำหนด 2 ธ.ค.: เป้า 150 เบอร์ · งบ ฿750/วัน × 31 วัน' },
  '2027-01': { leads: 185, cap: 23250, daily: 750, note: 'ปันกำหนด 14 ธ.ค.: เป้า 185 เบอร์/เดือน · งบโฆษณาคง ฿23,250' },
};
