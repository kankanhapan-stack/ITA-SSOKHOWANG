import { db, run, BUCKET_DOCS, friendlyError } from './Database.js';

export const MAX_MB = 50;
const TYPES = {
  pdf: 'application/pdf', doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', zip: 'application/zip',
};
export const ACCEPT = Object.keys(TYPES).map((x) => '.' + x).join(',');

const extOf = (name) => (String(name).split('.').pop() || '').toLowerCase();

export const FileUploader = {
  validate(file) {
    if (!TYPES[extOf(file.name)]) throw new Error('รองรับเฉพาะไฟล์ PDF, Word, Excel, PowerPoint, รูปภาพ และ ZIP');
    if (file.size > MAX_MB * 1024 * 1024) throw new Error(`ไฟล์ใหญ่เกิน ${MAX_MB} MB`);
    if (file.size === 0) throw new Error('ไฟล์ว่างเปล่า');
  },
  // อัปโหลดแล้วคืนค่าคอลัมน์ไฟล์ของตาราง ita (ชื่อใน Storage เป็นอังกฤษล้วน ชื่อไทยเก็บใน filename)
  async upload(file, year, moitId) {
    this.validate(file);
    const ext = extOf(file.name);
    const path = `${year}/moit-${moitId}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${ext}`;
    // Windows รายงานชนิดไฟล์ไม่ตรงกันทุกเครื่อง (เช่น .zip) จึงกำหนดชนิดเองตามนามสกุล
    const body = new File([file], 'file.' + ext, { type: TYPES[ext] });
    const { error } = await db.storage.from(BUCKET_DOCS).upload(path, body, { contentType: TYPES[ext], cacheControl: '3600' });
    if (error) throw new Error('อัปโหลดไฟล์ไม่สำเร็จ: ' + friendlyError(error));
    return { fileita: path, filename: file.name, filetype: ext, file_size: file.size };
  },
  // ลบไฟล์เก่า : ถ้าลบไม่ได้ไม่ให้กระทบงานหลัก
  async remove(path) {
    if (path) await db.storage.from(BUCKET_DOCS).remove([path]).catch(() => {});
  },
  async signedUrl(path, downloadName) {
    const data = await run(db.storage.from(BUCKET_DOCS).createSignedUrl(path, 3600, downloadName ? { download: downloadName } : undefined));
    return data.signedUrl;
  },
};
