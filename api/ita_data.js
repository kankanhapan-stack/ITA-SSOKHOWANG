import { db, run, fetchAll } from '../core/Database.js';
import { NaturalSorter as NS } from '../core/NaturalSorter.js';
import { hasEvidence, hasFile, hasLink } from '../core/Helpers.js';

const ITEM_COLS = 'id,sort_ita,sort_code,topic,heading,moit,fileita,filename,filetype,file_size,download_count,year,filelink,updated_at';

// โหลดข้อมูลทั้งปี แล้วจัดเป็นโครงสร้าง ตัวชี้วัด > MOIT > รายการ
export async function loadYear(year) {
  const [kpis, moits, items] = await Promise.all([
    run(db.from('ita_kpi').select('id,kpi,year,main_dep,moit_ref,sort_order').eq('year', year)),
    run(db.from('ita_moit').select('id,moit,kpi,year,sort_order').eq('year', year)),
    fetchAll(() => db.from('ita').select(ITEM_COLS).eq('year', year).order('id')),
  ]);
  const group = (list, key) => list.reduce((m, r) => ((m[r[key]] ||= []).push(r), m), {});
  const itemsBy = group(items, 'moit');
  const moitsBy = group(moits, 'kpi');
  return NS.sortKpis(kpis).map((k) => ({
    ...k,
    moits: NS.sortMoits(moitsBy[k.id] || []).map((m) => {
      const its = NS.sortItems(itemsBy[m.id] || []);
      return { ...m, items: its, evidence: its.filter(hasEvidence).length, need: its.filter((i) => i.heading !== 'Y' || hasEvidence(i)).length };
    }),
  }));
}

export const allMoits = (tree) => tree.flatMap((k) => k.moits.map((m) => ({ ...m, kpiRow: k })));
export const allItems = (tree) => allMoits(tree).flatMap((m) => m.items.map((i) => ({ ...i, moitRow: m, kpiRow: m.kpiRow })));

export function stats(tree) {
  const moits = allMoits(tree);
  const items = allItems(tree);
  const ready = moits.filter((m) => m.evidence > 0).length;
  return {
    kpi: tree.length, moit: moits.length, ready, pct: moits.length ? Math.round((ready / moits.length) * 100) : 0,
    items: items.length, files: items.filter(hasFile).length, links: items.filter(hasLink).length,
    downloads: items.reduce((n, i) => n + (i.download_count || 0), 0),
  };
}

const typeLabel = (i) => {
  if (hasLink(i)) return 'ลิงก์เผยแพร่';
  if (i.filetype === 'pdf') return 'PDF';
  if (/^(docx?|xlsx?|pptx?)$/.test(i.filetype)) return 'ไฟล์ Office';
  if (/^(jpe?g|png|webp)$/.test(i.filetype)) return 'รูปภาพ';
  return 'อื่น ๆ';
};
export const TYPE_ORDER = ['PDF', 'ลิงก์เผยแพร่', 'ไฟล์ Office', 'รูปภาพ', 'อื่น ๆ'];
export function typeCounts(tree) {
  const c = {};
  allItems(tree).filter(hasEvidence).forEach((i) => { const t = typeLabel(i); c[t] = (c[t] || 0) + 1; });
  return c;
}
