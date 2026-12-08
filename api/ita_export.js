import { allItems } from './ita_data.js';
import { NaturalSorter as NS } from '../core/NaturalSorter.js';
import { ThaiDate } from '../core/ThaiDate.js';
import { downloadCsv, hasFile, hasLink, formatBytes, url } from '../core/Helpers.js';

// สารบัญเอกสารเป็นไฟล์ CSV เปิดด้วย Excel ได้
export function exportYear(year, tree) {
  const head = ['ปีงบประมาณ', 'ตัวชี้วัด', 'หมวด MOIT', 'ข้อที่', 'หัวข้อ', 'ประเภท', 'ชื่อไฟล์', 'ขนาดไฟล์', 'ลิงก์', 'เปิดดู (ครั้ง)', 'อัปเดตล่าสุด'];
  const rows = allItems(tree).map((i) => [
    year, i.kpiRow.kpi, i.moitRow.moit, NS.resolveCode(i), NS.displayTopic(i),
    hasFile(i) ? 'ไฟล์เอกสาร' : hasLink(i) ? 'ลิงก์' : i.heading === 'Y' ? 'หัวข้อหลัก' : 'ยังไม่มีเอกสาร',
    i.filename || '', hasFile(i) ? formatBytes(i.file_size) : '',
    hasFile(i) ? new URL(url('download.html?id=' + i.id), location.href).href : hasLink(i) ? i.filelink : '',
    i.download_count || 0, hasFile(i) || hasLink(i) ? ThaiDate.short(i.updated_at) : '',
  ]);
  downloadCsv(`ITA-${year}.csv`, [head, ...rows]);
}
