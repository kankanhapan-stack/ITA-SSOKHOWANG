import { mountLayout, pageHeader } from '../../../components/layout.js';
import { refreshIcons, toast, confirmBox, busy, formModal, empty } from '../../../components/ui.js';
import { db, run, rpc } from '../../../core/Database.js';
import { Auth } from '../../../core/Auth.js';
import { ThaiDate } from '../../../core/ThaiDate.js';
import { e, icon } from '../../../core/Helpers.js';

const { content } = await mountLayout({ active: 'users', title: 'จัดการผู้ใช้งาน', requireLogin: true, permissions: ['user.manage', 'rbac.manage'] });
const canUser = Auth.can('user.manage');
const canRbac = Auth.can('rbac.manage');
let users = []; let roles = []; let perms = []; let rolePerms = []; let deps = []; let positions = [];

async function load() {
  [users, roles, perms, rolePerms, deps, positions] = await Promise.all([
    run(db.from('ita_user').select('*').order('id')),
    run(db.from('ita_roles').select('*').order('level', { ascending: false })),
    run(db.from('ita_permissions').select('*').order('id')),
    run(db.from('ita_role_permissions').select('*')),
    run(db.from('ita_departments').select('name').eq('is_active', true).order('id')),
    run(db.from('ita_positions').select('name').eq('is_active', true).order('sort_order')),
  ]);
  render();
}

const roleName = (id) => roles.find((r) => r.id === id)?.name_th || '-';

function render() {
  const editable = roles.filter((r) => r.code !== 'super_admin');
  content.innerHTML = `${pageHeader('จัดการผู้ใช้งาน', 'บัญชีเจ้าหน้าที่และสิทธิ์การเข้าถึงของแต่ละกลุ่ม',
    canUser ? `<button type="button" class="btn btn-primary" data-act="add">${icon('user-plus')}<span>เพิ่มเจ้าหน้าที่</span></button>` : '')}
  <div class="ita-card mb-4"><div class="ita-card-header"><h2>${icon('users')} รายชื่อเจ้าหน้าที่ (${users.length})</h2></div><div class="ita-card-body">
    ${users.length ? `<div class="ita-table-container"><table class="table ita-table align-middle"><thead><tr><th>ชื่อผู้ใช้</th><th>ชื่อ-สกุล</th><th>กลุ่มงาน / ตำแหน่ง</th><th>สิทธิ์</th><th>สถานะ</th><th>เข้าใช้ล่าสุด</th><th></th></tr></thead><tbody>
    ${users.map((u) => `<tr><td class="fw-semibold">${e(u.username)}</td><td>${e(u.fullname)}</td><td>${e(u.department || '-')}<div class="small text-muted">${e(u.position)}</div></td>
      <td><span class="badge badge-soft-primary">${e(roleName(u.role_id))}</span></td><td><span class="badge ${u.status === 'Y' ? 'badge-soft-success' : 'badge-soft-danger'}">${u.status === 'Y' ? 'ใช้งาน' : 'ระงับ'}</span></td>
      <td class="text-nowrap">${u.last_login_at ? e(ThaiDate.dateTime(u.last_login_at)) : '-'}</td>
      <td class="text-nowrap">${canUser ? `<button type="button" class="btn btn-sm btn-light border" data-act="edit" data-id="${u.id}">${icon('pencil')}<span>แก้ไข</span></button>
        ${u.id === Auth.user().id ? '' : `<button type="button" class="btn btn-sm ita-btn-icon btn-light border text-danger" data-act="del" data-id="${u.id}" title="ลบบัญชี" aria-label="ลบบัญชี">${icon('trash-2')}</button>`}` : ''}</td></tr>`).join('')}
    </tbody></table></div>` : empty('users', 'ยังไม่มีเจ้าหน้าที่')}</div></div>
  ${canRbac ? `<div class="ita-card"><div class="ita-card-header"><h2>${icon('shield-check')} ตารางสิทธิ์ของแต่ละกลุ่ม</h2><button type="button" class="btn btn-primary" data-act="perm" id="btnPerm">${icon('save')}<span>บันทึกสิทธิ์</span></button></div><div class="ita-card-body">
    <div class="ita-table-container"><table class="table ita-table ita-perm-table align-middle"><thead><tr><th>สิทธิ์</th><th>ผู้ดูแลระบบสูงสุด</th>${editable.map((r) => `<th>${e(r.name_th)}</th>`).join('')}</tr></thead><tbody>
    ${perms.map((p) => `<tr><td>${e(p.label_th)}</td><td>${icon('check', 'text-success')}</td>${editable.map((r) => `<td><input type="checkbox" class="form-check-input" data-role="${r.id}" value="${p.id}" aria-label="${e(r.name_th)}: ${e(p.label_th)}"${rolePerms.some((x) => x.role_id === r.id && x.permission_id === p.id) ? ' checked' : ''} /></td>`).join('')}</tr>`).join('')}
    </tbody></table></div></div></div>` : ''}`;
  refreshIcons();
}

function userForm(u) {
  const opt = (list, cur) => [...new Set(['', ...list.map((x) => x.name), cur || ''])].map((n) => `<option value="${e(n)}"${n === (cur || '') ? ' selected' : ''}>${e(n || 'ไม่ระบุ')}</option>`).join('');
  const roleList = roles.filter((r) => Auth.isSuper() || r.level <= Auth.user().role_level);
  const m = formModal({
    id: 'userModal', title: u ? `แก้ไขบัญชี ${u.username}` : 'เพิ่มเจ้าหน้าที่',
    body: `<div class="row g-3">
      ${u ? '' : `<div class="col-sm-6"><label class="form-label" for="uU">ชื่อผู้ใช้ (ภาษาอังกฤษ)</label><input class="form-control" id="uU" name="username" required pattern="[A-Za-z0-9._\\-]{3,32}" autocomplete="off" /></div>`}
      <div class="col-sm-6"><label class="form-label" for="uP">${u ? 'ตั้งรหัสผ่านใหม่ (เว้นว่างหากไม่เปลี่ยน)' : 'รหัสผ่าน (อย่างน้อย 8 ตัวอักษร)'}</label><input class="form-control" id="uP" name="password" type="password" minlength="8" maxlength="72" ${u ? '' : 'required'} autocomplete="new-password" /></div>
      ${u ? '<div class="col-sm-6"></div>' : ''}
      <div class="col-sm-6"><label class="form-label" for="uN">ชื่อ</label><input class="form-control" id="uN" name="name" required value="${e(u?.name)}" /></div>
      <div class="col-sm-6"><label class="form-label" for="uS">สกุล</label><input class="form-control" id="uS" name="surname" value="${e(u?.surname)}" /></div>
      <div class="col-sm-6"><label class="form-label" for="uG">กลุ่มงาน</label><select class="form-select" id="uG" name="department">${opt(deps, u?.department)}</select><div class="form-text">ใช้ส่งแจ้งเตือนหมวด MOIT ที่กลุ่มงานนี้รับผิดชอบ</div></div>
      <div class="col-sm-6"><label class="form-label" for="uO">ตำแหน่ง</label><select class="form-select" id="uO" name="position">${opt(positions, u?.position)}</select></div>
      <div class="col-sm-6"><label class="form-label" for="uR">สิทธิ์การใช้งาน</label><select class="form-select" id="uR" name="role_id">${roleList.map((r) => `<option value="${r.id}"${r.id === (u?.role_id ?? 3) ? ' selected' : ''}>${e(r.name_th)}</option>`).join('')}</select><div class="form-text" id="uRd"></div></div>
      <div class="col-sm-6"><label class="form-label" for="uT">สถานะ</label><select class="form-select" id="uT" name="status"><option value="Y">ใช้งาน</option><option value="N"${u?.status === 'N' ? ' selected' : ''}>ระงับการใช้งาน</option></select></div></div>`,
  });
  const desc = () => { m.q('#uRd').textContent = roles.find((r) => r.id === +m.q('#uR').value)?.description || ''; };
  m.q('#uR').addEventListener('change', desc);
  desc();
  m.onSubmit(async (f) => {
    const common = { p_name: f.name, p_surname: f.surname, p_display: '', p_department: f.department, p_position: f.position, p_role_id: +f.role_id, p_status: f.status };
    if (u) await rpc('ita_admin_update_user', { p_id: u.id, ...common, p_new_password: f.password });
    else await rpc('ita_admin_create_user', { p_username: f.username, p_password: f.password, ...common });
    m.hide();
    await load();
    toast('success', u ? 'บันทึกแล้ว' : `เพิ่มบัญชี ${f.username.toLowerCase()} แล้ว`);
  });
  m.show();
}

content.addEventListener('click', async (ev) => {
  const b = ev.target.closest('[data-act]');
  if (!b) return;
  const u = users.find((x) => x.id === +b.dataset.id);
  if (b.dataset.act === 'add') userForm(null);
  if (b.dataset.act === 'edit') userForm(u);
  if (b.dataset.act === 'del' && (await confirmBox({ title: `ลบบัญชี ${u.username}?`, text: 'เจ้าหน้าที่คนนี้จะเข้าสู่ระบบไม่ได้อีก เอกสารที่เคยอัปโหลดยังอยู่ครบ', confirmText: 'ลบบัญชี' }))) {
    try { await rpc('ita_admin_delete_user', { p_id: u.id }); await load(); toast('success', 'ลบบัญชีแล้ว'); } catch (err) { toast('error', err.message); }
  }
  if (b.dataset.act === 'perm') {
    busy(b, async () => {
      for (const r of roles.filter((x) => x.code !== 'super_admin')) {
        const ids = [...content.querySelectorAll(`[data-role="${r.id}"]:checked`)].map((x) => +x.value).sort((x, y) => x - y);
        const old = rolePerms.filter((x) => x.role_id === r.id).map((x) => x.permission_id).sort((x, y) => x - y);
        if (ids.join() !== old.join()) await rpc('ita_set_role_permissions', { p_role_id: r.id, p_permission_ids: ids });
      }
      rolePerms = await run(db.from('ita_role_permissions').select('*'));
      toast('success', 'บันทึกสิทธิ์แล้ว');
    });
  }
});

try { await load(); } catch (err) { content.innerHTML = `<div class="alert alert-danger">${e(err.message)}</div>`; }
