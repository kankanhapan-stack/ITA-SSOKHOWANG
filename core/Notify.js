import { rpc } from './Database.js';
import { Auth } from './Auth.js';
import { AppConfig } from './AppConfig.js';
import { NaturalSorter as NS } from './NaturalSorter.js';

// ระดับการแจ้งเตือน เรียงจากด่วนที่สุด
export const LEVELS = {
  late: { label: 'เกินกำหนด', badge: 'badge-soft-danger', ic: 'circle-alert' },
  soon: { label: 'ใกล้ครบกำหนด', badge: 'badge-soft-warning', ic: 'alarm-clock' },
  wait: { label: 'ยังไม่ครบ', badge: 'badge-soft-primary', ic: 'file-clock' },
  ok: { label: 'ครบแล้ว', badge: 'badge-soft-success', ic: 'circle-check' },
};
const ORDER = Object.keys(LEVELS);
const ROUND = /รอบ\s*\d+\s*เดือน/;

// เตือนล่วงหน้ากี่วันก่อนถึงกำหนดส่ง
export const noticeDays = () => Math.max(1, parseInt(AppConfig.get('notify_days'), 10) || 30);

export function daysLeft(due) {
  if (!due) return null;
  const n = new Date();
  return Math.round((Date.parse(due + 'T00:00:00Z') - Date.UTC(n.getFullYear(), n.getMonth(), n.getDate())) / 86400000);
}

export function daysText(days) {
  if (days === null) return 'ยังไม่กำหนดวันส่ง';
  if (days < 0) return `เกินกำหนด ${-days} วัน`;
  return days === 0 ? 'ครบกำหนดวันนี้' : `เหลืออีก ${days} วัน`;
}

export const isRound = (item) => item.heading === 'Y' && NS.depth(item) === 1 && ROUND.test(item.topic);
export function roundName(topic) {
  if (!topic) return '';
  const t = (topic.match(ROUND) || [NS.displayTopic({ topic })])[0];
  return t.length > 48 ? t.slice(0, 47).trim() + '…' : t;
}

function levelOf(row, days) {
  if (row.done >= row.need) return 'ok';
  if (days === null) return 'wait';
  return days < 0 ? 'late' : days <= noticeDays() ? 'soon' : 'wait';
}

// รายการหมวด MOIT (แยกตามรอบ) พร้อมสถานะ ไม่ระบุปี = ปีงบประมาณปัจจุบัน
export async function loadDue(year = null) {
  const rows = await rpc('ita_due_list', { p_year: year });
  return rows.map((r) => {
    const days = daysLeft(r.due_date);
    return { ...r, days, level: levelOf(r, days), missing: r.need - r.done, badge: NS.moitBadge(r.moit), name: NS.moitName(r.moit), roundText: roundName(r.round) };
  }).sort((a, b) => ORDER.indexOf(a.level) - ORDER.indexOf(b.level) || (a.days ?? 9999) - (b.days ?? 9999) || a.sort_order - b.sort_order);
}

// ผู้จัดการ MOIT และผู้ตรวจสอบเห็นทุกหมวด ผู้รับผิดชอบกลุ่มงานได้รับแจ้งเฉพาะหมวดของกลุ่มงานตนเอง
export const seesAll = () => Auth.can('moit.manage') || !Auth.can('ita.upload', 'ita.edit') || !Auth.user()?.department;
export const mine = (rows) => (seesAll() ? rows : rows.filter((r) => r.dep === Auth.user().department));
