import { db, run, rpc } from '../core/Database.js';
import { FileUploader } from '../core/FileUploader.js';
import { NaturalSorter as NS } from '../core/NaturalSorter.js';
import { sanitizeUrl } from '../core/Helpers.js';

// RLS ไม่แจ้ง error เมื่อแก้/ลบแถวที่ไม่มีสิทธิ์ แต่คืน 0 แถว จึงต้องตรวจเอง
const one = async (q) => {
  const rows = await run(q.select('id'));
  if (!rows.length) throw new Error('บัญชีของท่านไม่มีสิทธิ์ทำรายการนี้ หรือรายการถูกลบไปแล้ว');
  return rows[0].id;
};
const save = (table, id, row) => one(id ? db.from(table).update(row).eq('id', id) : db.from(table).insert(row));
const remove = (table, id) => one(db.from(table).delete().eq('id', id));

export const ItaCrud = {
  save,
  remove,

  // บันทึกรายการเอกสาร : อัปโหลดไฟล์ใหม่ก่อน บันทึกสำเร็จแล้วจึงลบไฟล์เก่า
  async saveItem(old, f, file) {
    const link = String(f.filelink || '').trim();
    if (link && !sanitizeUrl(link)) throw new Error('ลิงก์ต้องขึ้นต้นด้วย http:// หรือ https://');
    const code = NS.normalize(f.sort_code);
    if (String(f.sort_code || '').trim() && !code) throw new Error('ลำดับข้อต้องเป็นตัวเลข เช่น 1 หรือ 1.2 หรือ 6.2.3');
    const row = {
      topic: f.topic.trim(), heading: f.heading === 'Y' ? 'Y' : 'N', moit: Number(f.moit), filelink: link || null,
      sort_code: code || null, sort_ita: code ? Number(code.split('.').slice(0, 2).join('.')) : 0,
    };
    let uploaded = null;
    if (file) {
      uploaded = await FileUploader.upload(file, f.year, row.moit);
      Object.assign(row, uploaded);
    } else if (old?.fileita && f.remove_file === '1') {
      Object.assign(row, { fileita: null, filename: null, filetype: null, file_size: null });
    }
    try {
      const id = await save('ita', old?.id, old ? row : { ...row, year: f.year });
      if (old?.fileita && 'fileita' in row) await FileUploader.remove(old.fileita);
      return id;
    } catch (err) {
      if (uploaded) await FileUploader.remove(uploaded.fileita);
      throw err;
    }
  },
  async deleteItem(item) {
    await remove('ita', item.id);
    await FileUploader.remove(item.fileita);
  },
  async deleteKpi(k) {
    if (k.moits.length) throw new Error('ต้องลบหมวด MOIT ในตัวชี้วัดนี้ให้หมดก่อน');
    await remove('ita_kpi', k.id);
  },
  async deleteMoit(m) {
    if (m.items.length) throw new Error('ต้องลบรายการเอกสารในหมวดนี้ให้หมดก่อน');
    await remove('ita_moit', m.id);
  },
  autoSort: (year) => rpc('ita_auto_sort_year', { p_year: year }),
};
