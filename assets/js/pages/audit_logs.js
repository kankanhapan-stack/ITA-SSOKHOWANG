import { mountLayout, pageHeader } from '../../../components/layout.js';
import { refreshIcons, empty, spinner } from '../../../components/ui.js';
import { db, run } from '../../../core/Database.js';
import { ThaiDate } from '../../../core/ThaiDate.js';
import { e, icon, debounce } from '../../../core/Helpers.js';

const { content } = await mountLayout({ active: 'audit', title: 'ประวัติการใช้งาน', requireLogin: true, permissions: ['audit.view'] });
const PER = 50;
const ACTION = {
  CREATE: ['เพิ่ม', 'success'], UPDATE: ['แก้ไข', 'primary'], DELETE: ['ลบ', 'danger'], LOGIN: ['เข้าระบบ', 'info'], LOGOUT: ['ออกจากระบบ', 'muted'],
  CLONE: ['คัดลอกปี', 'warning'], SORT: ['จัดลำดับ', 'muted'], EXPORT: ['ส่งออก', 'muted'],
};
const MODULE = {
  ita: 'เอกสาร', ita_kpi: 'ตัวชี้วัด', ita_moit: 'MOIT', ita_years: 'ปีงบประมาณ', ita_user: 'ผู้ใช้งาน', ita_settings: 'ตั้งค่า', ita_departments: 'กลุ่มงาน',
  ita_positions: 'ตำแหน่ง', ita_roles: 'กลุ่มผู้ใช้', ita_role_permissions: 'สิทธิ์', auth: 'เข้าใช้งาน',
};
const st = { page: 0, action: '', module: '', q: '' };
const opts = (o, all, pick) => `<option value="">${all}</option>` + Object.entries(o).map(([k, v]) => `<option value="${k}">${pick(v)}</option>`).join('');

content.innerHTML = `${pageHeader('ประวัติการใช้งาน', 'บันทึกทุกการเพิ่ม แก้ไข ลบ และการเข้าระบบโดยอัตโนมัติ')}
<div class="ita-card"><div class="ita-admin-bar border-bottom">
  <div><label for="fAct">การกระทำ</label><select id="fAct" class="form-select">${opts(ACTION, 'ทั้งหมด', (v) => v[0])}</select></div>
  <div><label for="fMod">ประเภทข้อมูล</label><select id="fMod" class="form-select">${opts(MODULE, 'ทั้งหมด', (v) => v)}</select></div>
  <div class="grow"><label for="fQ">ค้นหา</label><input id="fQ" type="search" class="form-control" placeholder="รายละเอียดหรือชื่อผู้ใช้" /></div></div>
<div class="ita-card-body" id="list"></div></div>`;
refreshIcons();
const list = document.getElementById('list');

async function load() {
  list.innerHTML = spinner();
  try {
    let q = db.from('ita_audit_logs').select('id,username,action,module,summary,ip_address,created_at').order('id', { ascending: false }).range(st.page * PER, st.page * PER + PER);
    if (st.action) q = q.eq('action', st.action);
    if (st.module) q = q.eq('module', st.module);
    if (st.q) q = q.or(`summary.ilike."*${st.q}*",username.ilike."*${st.q}*"`);
    const rows = await run(q);
    const more = rows.length > PER;
    list.innerHTML = rows.length ? `<div class="ita-table-container"><table class="table ita-table align-middle"><thead><tr><th>วันเวลา</th><th>ผู้ใช้</th><th>การกระทำ</th><th>ประเภท</th><th>รายละเอียด</th><th>IP</th></tr></thead><tbody>
      ${rows.slice(0, PER).map((r) => { const [t, c] = ACTION[r.action] || [r.action, 'muted']; return `<tr><td class="text-nowrap">${e(ThaiDate.dateTime(r.created_at))}</td><td class="fw-semibold">${e(r.username)}</td><td><span class="badge badge-soft-${c}">${e(t)}</span></td><td class="text-nowrap">${e(MODULE[r.module] || r.module)}</td><td class="ita-table-col-topic">${e(r.summary)}</td><td class="text-nowrap small text-muted">${e(r.ip_address)}</td></tr>`; }).join('')}
      </tbody></table></div><div class="ita-pagination-bar"><span class="small text-muted">หน้า ${st.page + 1}</span><div class="ita-action-group"><button type="button" class="btn btn-sm btn-light border" data-go="-1"${st.page ? '' : ' disabled'}>${icon('chevron-left')}<span>ใหม่กว่า</span></button><button type="button" class="btn btn-sm btn-light border" data-go="1"${more ? '' : ' disabled'}><span>เก่ากว่า</span>${icon('chevron-right')}</button></div></div>` : empty('history', 'ไม่พบประวัติการใช้งาน');
  } catch (err) { list.innerHTML = `<div class="alert alert-danger mb-0">${e(err.message)}</div>`; }
  refreshIcons();
}
list.addEventListener('click', (ev) => { const b = ev.target.closest('[data-go]'); if (b) { st.page += +b.dataset.go; load(); } });
document.getElementById('fAct').addEventListener('change', (ev) => { st.action = ev.target.value; st.page = 0; load(); });
document.getElementById('fMod').addEventListener('change', (ev) => { st.module = ev.target.value; st.page = 0; load(); });
document.getElementById('fQ').addEventListener('input', debounce((ev) => { st.q = ev.target.value.trim().replace(/["\\*%,()]/g, ''); st.page = 0; load(); }, 350));
await load();
