import { mountLayout, pageHeader } from '../../../components/layout.js';
import { refreshIcons, toast, confirmBox, formModal, empty } from '../../../components/ui.js';
import { db, run } from '../../../core/Database.js';
import { Auth } from '../../../core/Auth.js';
import { ItaCrud } from '../../../api/ita_crud.js';
import { e, icon } from '../../../core/Helpers.js';

const { content } = await mountLayout({ active: 'master', title: 'ข้อมูลพื้นฐานหน่วยงาน', requireLogin: true, permissions: ['master.manage', 'user.manage'] });

const active = (r) => `<span class="badge ${r.is_active ? 'badge-soft-success' : 'badge-soft-muted'}">${r.is_active ? 'ใช้งาน' : 'ปิดใช้งาน'}</span>`;
const activeField = (r) => `<label class="form-label" for="fA">สถานะ</label><select class="form-select" id="fA" name="is_active"><option value="1">ใช้งาน</option><option value="0"${r && !r.is_active ? ' selected' : ''}>ปิดใช้งาน</option></select>`;
const text = (name, label, v, req = true, extra = '') => `<div class="mb-3"><label class="form-label" for="f_${name}">${label}</label><input class="form-control" id="f_${name}" name="${name}" value="${e(v)}" ${req ? 'required' : ''} ${extra} /></div>`;

const TABS = {
  departments: {
    label: 'กลุ่มงาน', ic: 'building-2', table: 'ita_departments', order: 'id', cols: ['ชื่อกลุ่มงาน', 'รหัสย่อ', 'สถานะ'],
    row: (r) => [`<span class="fw-semibold">${e(r.name)}</span>`, e(r.code || '-'), active(r)],
    form: (r) => text('name', 'ชื่อกลุ่มงาน', r?.name) + text('code', 'รหัสย่อ', r?.code, false) + activeField(r),
    data: (f) => ({ name: f.name.trim(), code: f.code.trim() || null, is_active: f.is_active === '1' }), can: () => true, name: (r) => r.name,
    async inUse(r) {
      const used = await Promise.all(['ita_kpi', 'ita_moit'].map((t) => run(db.from(t).select('id').eq('main_dep', r.name).limit(1))));
      return used.some((x) => x.length) ? 'มีตัวชี้วัดหรือหมวด MOIT ใช้กลุ่มงานนี้อยู่ ให้ปิดใช้งานแทนการลบ' : '';
    },
  },
  positions: {
    label: 'ตำแหน่ง', ic: 'id-card', table: 'ita_positions', order: 'sort_order', cols: ['ชื่อตำแหน่ง', 'ลำดับ', 'สถานะ'],
    row: (r) => [`<span class="fw-semibold">${e(r.name)}</span>`, r.sort_order, active(r)],
    form: (r) => text('name', 'ชื่อตำแหน่ง', r?.name) + text('sort_order', 'ลำดับ', r?.sort_order ?? 0, true, 'type="number" min="0"') + activeField(r),
    data: (f) => ({ name: f.name.trim(), sort_order: +f.sort_order || 0, is_active: f.is_active === '1' }), can: () => true, name: (r) => r.name,
  },
  roles: {
    label: 'กลุ่มผู้ใช้งาน', ic: 'shield', table: 'ita_roles', order: 'level', cols: ['ชื่อกลุ่ม', 'คำอธิบาย', 'ระดับ'],
    row: (r) => [`<span class="fw-semibold">${e(r.name_th)}</span>${r.is_system ? ' <span class="badge badge-soft-muted">มาตรฐาน</span>' : ''}`, e(r.description || '-'), r.level],
    form: (r) => text('name_th', 'ชื่อกลุ่ม', r?.name_th) + text('description', 'คำอธิบาย', r?.description, false)
      + text('level', 'ระดับ (1-99 ยิ่งมากยิ่งสูง)', r?.level ?? 40, true, 'type="number" min="1" max="99"') + '<div class="form-text">กำหนดสิทธิ์ของกลุ่มนี้ได้ที่เมนู จัดการผู้ใช้งาน</div>',
    data: (f, r) => ({ name_th: f.name_th.trim(), description: f.description.trim() || null, level: +f.level, ...(r ? {} : { code: 'custom_' + Date.now().toString(36) }) }),
    can: (r) => Auth.can('rbac.manage') && !r?.is_system, name: (r) => r.name_th,
  },
};
let tab = TABS[location.hash.slice(1)] ? location.hash.slice(1) : 'departments';
let rows = [];

function render() {
  const t = TABS[tab];
  content.innerHTML = `${pageHeader('ข้อมูลพื้นฐานหน่วยงาน', 'รายการที่ใช้เป็นตัวเลือกในแบบฟอร์มต่าง ๆ', t.can() ? `<button type="button" class="btn btn-primary" data-act="add">${icon('plus')}<span>เพิ่ม${t.label}</span></button>` : '')}
  <div class="ita-card"><div class="ita-card-header"><div class="ita-action-group" role="tablist">${Object.entries(TABS).map(([k, v]) => `<button type="button" role="tab" aria-selected="${k === tab}" class="btn ${k === tab ? 'btn-primary' : 'btn-light border'}" data-tab="${k}">${icon(v.ic)}<span>${v.label}</span></button>`).join('')}</div></div>
  <div class="ita-card-body">${rows.length ? `<div class="ita-table-container"><table class="table ita-table align-middle"><thead><tr>${t.cols.map((c) => `<th>${c}</th>`).join('')}<th></th></tr></thead><tbody>
    ${rows.map((r) => `<tr>${t.row(r).map((c) => `<td>${c}</td>`).join('')}<td class="text-end text-nowrap">${t.can(r) ? `<button type="button" class="btn btn-sm btn-light border" data-act="edit" data-id="${r.id}">${icon('pencil')}<span>แก้ไข</span></button>
      <button type="button" class="btn btn-sm ita-btn-icon btn-light border text-danger" data-act="del" data-id="${r.id}" title="ลบ" aria-label="ลบ">${icon('trash-2')}</button>` : ''}</td></tr>`).join('')}</tbody></table></div>` : empty('inbox', `ยังไม่มี${t.label}`)}</div></div>`;
  refreshIcons();
}

async function load() {
  const t = TABS[tab];
  rows = await run(db.from(t.table).select('*').order(t.order, { ascending: tab !== 'roles' }).order('id'));
  render();
}

function openForm(r) {
  const t = TABS[tab];
  const m = formModal({ id: 'masterModal', title: (r ? 'แก้ไข' : 'เพิ่ม') + t.label, size: '', body: t.form(r) });
  m.onSubmit(async (f) => {
    await ItaCrud.save(t.table, r?.id, t.data(f, r));
    m.hide();
    await load();
    toast('success', 'บันทึกแล้ว');
  });
  m.show();
}

content.addEventListener('click', async (ev) => {
  const tb = ev.target.closest('[data-tab]');
  const b = ev.target.closest('[data-act]');
  try {
    if (tb) { tab = tb.dataset.tab; history.replaceState(null, '', '#' + tab); await load(); }
    if (!b) return;
    const t = TABS[tab];
    const r = rows.find((x) => x.id === +b.dataset.id);
    if (b.dataset.act === 'add') openForm(null);
    if (b.dataset.act === 'edit') openForm(r);
    if (b.dataset.act === 'del') {
      const why = t.inUse ? await t.inUse(r) : '';
      if (why) { toast('warning', why, 5000); return; }
      if (await confirmBox({ title: `ลบ "${t.name(r)}"?`, confirmText: 'ลบ' })) { await ItaCrud.remove(t.table, r.id); await load(); toast('success', 'ลบแล้ว'); }
    }
  } catch (err) {
    toast('error', err.message);
  }
});

try { await load(); } catch (err) { content.innerHTML = `<div class="alert alert-danger">${e(err.message)}</div>`; }
