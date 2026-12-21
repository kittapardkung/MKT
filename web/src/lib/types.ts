export type PostStatus = 'DRAFT' | 'EDITING' | 'REVIEW' | 'APPROVED' | 'PUBLISHED';
export type Format = 'ภาพ' | 'วิดีโอ';
export type Role = 'editor' | 'creative';
// PPS Content System: Push (Awareness) / Pull (Authority) / Sell (ปิดการขาย) / Event (Test Drive/กิจกรรม)
export type ContentType = 'Push' | 'Pull' | 'Sell' | 'Event';
// COMPASS + SPARK ถูกรวมเข้า SUSAN (นักกลยุทธ์การตลาดออนไลน์) แล้ว
export type AgentId = 'SCOUT' | 'SUSAN' | 'ADS' | 'ALMANAC' | 'TIKTOK';

export type Post = {
  id: string;
  date: string; // yyyy-mm-dd
  time: string; // HH:mm
  channel: string;
  title: string;
  format: Format;
  status: PostStatus;
  owner: string;
  caption: string;
  tags: string;
  src_link: string;
  final_link: string;
  approved_by: string;
  approved_at: string | null;
  post_url: string;
  content_type: ContentType | null;
  is_viral: boolean;
  is_personal_brand?: boolean; // คลิปที่ปัน/คนโชว์รูมยืนพูดหน้ากล้อง (นับในเช็กลิสต์ทีมรายสัปดาห์)
};

export type Tag = {
  tag: string;
  active: boolean;
};

export type IdeaInterest = 'pending' | 'interested' | 'not_interested' | 'archived'; // archived = เก็บถาวร (ไม่ลบ) ซูซานคัดออก 1 ธ.ค. 2569

export type Idea = {
  id: string;
  title: string;
  category: string;
  note: string;
  score: number;
  promoted_post_id: string | null;
  agent: AgentId;
  suggested_date: string | null;
  suggested_channel: string | null;
  suggested_format: Format | null;
  code?: string | null;
  product?: string | null;
  type?: string | null;
  formula?: string | null;
  interest?: IdeaInterest | null;
};

// บล็อกเนื้อหาในหน้าแดชบอร์ดของแต่ละ agent (SCOUT/SUSAN/ADS เป็นหลัก) — หนึ่งแถวต่อหนึ่งการ์ด
export type DrilldownRow = { cells: string[]; children?: DrilldownRow[] };

// แดชบอร์ดสัดส่วนคอนเทนต์ (TIKTOK) — count = จำนวนคลิปในแผน, done = ผลิตเสร็จแล้ว, target = % เป้า, goal = จำนวนเป้าต่อเดือน (ถ้ามี)
export type MixItem = { label: string; target: number; count: number; done?: number; note?: string; goal?: number };
export type MixGroup = { title: string; note?: string; items: MixItem[] };

export type AgentReportData = (
  | { kind: 'kpi'; items: { label: string; value: string; note?: string }[] }
  | { kind: 'scorecard'; rows: { label: string; value: string; highlight?: boolean }[] }
  | { kind: 'list'; items: string[] }
  | { kind: 'table'; columns: string[]; rows: string[][] }
  | { kind: 'table'; columns: string[]; groups: { label: string; rows: string[][] }[] }
  | { kind: 'bar'; items: { label: string; value: number; highlight?: boolean }[] }
  | { kind: 'drilldown'; columns: string[]; rows: DrilldownRow[] }
  | { kind: 'todo'; items: { label: string; goal: string; tasks: string[] }[] }
  | { kind: 'mix'; groups: MixGroup[] }
) & { by?: string };

export type AgentReport = {
  id: string;
  agent: AgentId;
  section: string;
  title: string;
  body: string;
  data: AgentReportData | null;
  sort_order: number;
  updated_at: string;
  updated_by: string | null;
};

export type EventRow = {
  date: string;
  name: string;
};

export type Target = {
  key: string;
  label: string;
  target: number;
  period: string;
};

export type Lead = {
  lead_id: string;
  created_date: string | null;
  customer_name: string | null;
  phone_number: string;
  interested_model: string | null;
  source: string | null;
  assigned_sales: string | null;
  lead_status: string | null;
  lead_temperature: string | null;
  sales_reply: string | null;
  follow_up_note: string | null;
};

export type Bootstrap = {
  posts: Post[];
  tags: Tag[];
  ideas: Idea[];
  events: EventRow[];
  targets: Target[];
  leads: Lead[];
  agentReports: AgentReport[];
  me: string;
  role: Role;
};
