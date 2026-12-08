import { SUPABASE_URL, SUPABASE_KEY } from '../config/config.js';

export const isConfigured = /^https?:\/\//.test(SUPABASE_URL) && SUPABASE_KEY.length > 20;

export const db = isConfigured
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { storageKey: 'ita-auth', detectSessionInUrl: false } })
  : null;

export const BUCKET_DOCS = 'ita-documents';
export const BUCKET_ASSETS = 'ita-assets';

const FRIENDLY = [
  [/row-level security|permission denied/i, 'บัญชีของท่านไม่มีสิทธิ์ทำรายการนี้'],
  [/violates foreign key/i, 'ลบไม่ได้ เพราะยังมีข้อมูลอื่นอยู่ภายใต้รายการนี้'],
  [/duplicate key/i, 'มีข้อมูลนี้อยู่แล้ว'],
  [/Failed to fetch|NetworkError|Load failed/i, 'เชื่อมต่อฐานข้อมูลไม่ได้ กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองใหม่'],
  [/JWT expired|refresh token/i, 'หมดเวลาเข้าใช้งาน กรุณาเข้าสู่ระบบใหม่'],
  [/does not exist|schema cache/i, 'ฐานข้อมูลยังติดตั้งไม่ครบ กรุณารันไฟล์ database/supabase_install.sql ใน Supabase'],
];

export function friendlyError(err) {
  const raw = (err && (err.message || err.error_description)) || String(err || '');
  const hit = FRIENDLY.find(([re]) => re.test(raw));
  return hit ? hit[1] : raw || 'เกิดข้อผิดพลาด กรุณาลองใหม่';
}

// รอผลจาก supabase-js แล้วคืน data หรือโยน error ที่อ่านเข้าใจได้
export async function run(query) {
  const { data, error } = await query;
  if (error) {
    const e = new Error(friendlyError(error));
    e.cause = error;
    throw e;
  }
  return data;
}

export const rpc = (name, args) => run(db.rpc(name, args));

// Supabase คืนข้อมูลครั้งละไม่เกิน 1,000 แถว จึงต้องวนอ่านจนครบ
export async function fetchAll(makeQuery) {
  const size = 1000;
  const out = [];
  for (let from = 0; ; from += size) {
    const rows = await run(makeQuery().range(from, from + size - 1));
    out.push(...rows);
    if (rows.length < size) return out;
  }
}
