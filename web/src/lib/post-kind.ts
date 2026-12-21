import type { Post } from '@/lib/types';

/* คอนเทนต์ที่ AI ทำ (ALMANAC ลงปฏิทินให้ · id P-ALM-<brief_id> · tags ALMANAC / เสียงAI) → สีม่วงแยกจากงานทีม
   งานAI = ร่าง/งานตัดต่อของทีม AI (Susan → edit) ก่อนถึงมือ ALMANAC */
export function isAiPost(p: Pick<Post, 'id' | 'owner' | 'tags'>) {
  const tags = (p.tags || '').toUpperCase();
  return p.owner === 'ALMANAC' || (p.id || '').startsWith('P-ALM-') || (p.id || '').startsWith('P-SUS-') || tags.includes('ALMANAC') || tags.includes('เสียงAI'.toUpperCase()) || tags.includes('งานAI'.toUpperCase());
}
