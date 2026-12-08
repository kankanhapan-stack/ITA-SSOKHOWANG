import { mountLayout, pageHeader } from '../../../components/layout.js';
import { refreshIcons, toast, busy } from '../../../components/ui.js';
import { db, run, rpc, BUCKET_ASSETS, friendlyError } from '../../../core/Database.js';
import { AppConfig } from '../../../core/AppConfig.js';
import { e, num, icon, formatBytes, sanitizeUrl } from '../../../core/Helpers.js';

const { content } = await mountLayout({ active: 'settings', title: 'ตั้งค่าหน่วยงาน', requireLogin: true, permissions: ['user.manage', 'rbac.manage'] });

const FIELDS = [
  ['org_name', 'ชื่อหน่วยงาน', 'col-md-6', 'required'], ['org_short_name', 'ชื่อย่อ (แสดงในเมนู)', 'col-md-6', ''],
  ['org_province', 'จังหวัด', 'col-md-6', ''], ['org_department', 'สังกัด', 'col-md-6', ''],
  ['site_title', 'หัวข้อเว็บไซต์', 'col-12', 'required'], ['site_subtitle', 'คำอธิบายใต้หัวข้อ', 'col-12', ''],
  ['org_website', 'เว็บไซต์หลักของหน่วยงาน', 'col-md-6', 'type="url" placeholder="https://..."'],
  ['default_manual_url', 'ลิงก์คู่มือประเมิน ITA (ใช้เมื่อปีนั้นไม่ได้ระบุไว้)', 'col-md-6', 'type="url" placeholder="https://..."'],
];
const LOGOS = [['org_logo_path', 'โลโก้หน่วยงาน', 'orgLogo'], ['ita_logo_path', 'ตราสัญลักษณ์ ITA', 'itaLogo']];

function render(usage) {
  content.innerHTML = `${pageHeader('ตั้งค่าหน่วยงาน', 'ข้อมูลที่แสดงบนหน้าเว็บทั้งหมด')}
  <div class="row g-3"><div class="col-xl-8"><form class="ita-card" id="frm"><div class="ita-card-header"><h2>${icon('building-2')} ข้อมูลหน่วยงาน</h2></div>
    <div class="ita-card-body"><div class="row g-3">${FIELDS.map(([k, l, c, x]) => `<div class="${c}"><label class="form-label" for="s_${k}">${l}</label><input class="form-control" id="s_${k}" name="${k}" value="${e(AppConfig.get(k))}" ${x} /></div>`).join('')}</div>
    <button type="submit" class="btn btn-primary mt-4">${icon('save')}<span>บันทึก</span></button></div></form></div>
  <div class="col-xl-4"><div class="ita-card mb-3"><div class="ita-card-header"><h2>${icon('image')} โลโก้</h2></div><div class="ita-card-body">
    ${LOGOS.map(([k, l, fn]) => `<div class="d-flex align-items-center gap-3 mb-3"><img src="${e(AppConfig[fn]())}" alt="" style="width:72px;height:72px;object-fit:contain" class="border rounded p-1" />
      <div><div class="fw-semibold">${l}</div><div class="ita-action-group mt-1"><label class="btn btn-sm btn-light border mb-0">${icon('upload')}<span>เปลี่ยนรูป</span><input type="file" class="visually-hidden" data-logo="${k}" accept="image/png,image/jpeg,image/webp" /></label>
      ${AppConfig.get(k) ? `<button type="button" class="btn btn-sm btn-light border" data-reset="${k}">ใช้รูปเดิม</button>` : ''}</div></div></div>`).join('')}
    <div class="form-text">ไฟล์ PNG, JPG หรือ WEBP ไม่เกิน 5 MB</div></div></div>
  <div class="ita-card"><div class="ita-card-header"><h2>${icon('hard-drive')} พื้นที่ไฟล์เอกสาร</h2></div><div class="ita-card-body"><div class="ita-stat-value">${formatBytes(usage.bytes) === '-' ? '0 MB' : formatBytes(usage.bytes)}</div><div class="text-muted">${num(usage.files)} ไฟล์ทุกปีงบประมาณ</div>
    <div class="form-text">Supabase แพ็กเกจฟรีเก็บไฟล์ได้ 1 GB</div></div></div></div></div>`;
  refreshIcons();
}

async function reload() {
  const [, s] = await Promise.all([AppConfig.load(), rpc('ita_year_summary')]);
  render({ bytes: s.reduce((n, y) => n + y.file_bytes, 0), files: s.reduce((n, y) => n + y.file_count, 0) });
}

const save = (obj) => run(db.from('ita_settings').upsert(Object.entries(obj).map(([setting_key, setting_value]) => ({ setting_key, setting_value }))));

content.addEventListener('submit', (ev) => {
  ev.preventDefault();
  if (!ev.target.reportValidity()) return;
  busy(ev.target.querySelector('[type="submit"]'), async () => {
    const f = Object.fromEntries([...new FormData(ev.target)].map(([k, v]) => [k, v.trim()]));
    ['org_website', 'default_manual_url'].forEach((k) => { f[k] = sanitizeUrl(f[k]); });
    await save(f);
    toast('success', 'บันทึกแล้ว');
    setTimeout(() => location.reload(), 900);
  });
});
content.addEventListener('change', async (ev) => {
  const key = ev.target.dataset.logo;
  const file = ev.target.files?.[0];
  if (!key || !file) return;
  try {
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) throw new Error('ใช้ได้เฉพาะไฟล์ PNG, JPG หรือ WEBP');
    if (file.size > 5 * 1024 * 1024) throw new Error('ไฟล์ใหญ่เกิน 5 MB');
    const path = `logos/${key}-${Date.now()}.${file.type.split('/')[1]}`;
    const { error } = await db.storage.from(BUCKET_ASSETS).upload(path, file, { contentType: file.type });
    if (error) throw new Error('อัปโหลดไม่สำเร็จ: ' + friendlyError(error));
    await save({ [key]: path });
    await reload();
    toast('success', 'เปลี่ยนรูปแล้ว');
  } catch (err) {
    toast('error', err.message);
  }
});
content.addEventListener('click', async (ev) => {
  const key = ev.target.closest('[data-reset]')?.dataset.reset;
  if (!key) return;
  try { await save({ [key]: '' }); await reload(); } catch (err) { toast('error', err.message); }
});

await reload();
