import { mountLayout, pageHeader } from '../../../components/layout.js';
import { refreshIcons, toast, confirmBox, formModal } from '../../../components/ui.js';
import { db, run, rpc } from '../../../core/Database.js';
import { Auth } from '../../../core/Auth.js';
import { ThaiDate } from '../../../core/ThaiDate.js';
import { e, num, icon, sanitizeUrl } from '../../../core/Helpers.js';

const $ = (id) => document.getElementById(id);
const { content, years: y0, summary: s0 } = await mountLayout({ active: 'years', title: 'จัดการปีงบประมาณ', requireLogin: true, permissions: ['year.manage'] });
let years = y0;
let summary = s0;
const sum = (y) => summary.find((s) => s.year_th === y) || {};
const withStructure = (except) => years.filter((y) => y.year_th !== except && sum(y.year_th).kpi_count > 0);

content.innerHTML = `${pageHeader('จัดการปีงบประมาณ', 'ปีงบประมาณเริ่ม 1 ตุลาคม ถึง 30 กันยายนของปีถัดไป',
  `<button type="button" class="btn btn-primary" data-act="add">${icon('calendar-plus')}<span>เพิ่มปีงบประมาณใหม่</span></button>`)}<div class="row g-3" id="yearList"></div>`;

function render() {
  const now = String(ThaiDate.fiscalYear());
  $('yearList').innerHTML = years.map((y) => {
    const s = sum(y.year_th);
    const docs = (s.file_count || 0) + (s.link_count || 0);
    return `<div class="col-12 col-lg-6 col-xxl-4"><div class="ita-card ita-year-card"><div class="ita-card-body d-flex flex-column flex-grow-1">
      <div class="d-flex align-items-start justify-content-between gap-2"><div><div class="text-muted">ปีงบประมาณ</div><div class="yr">${e(y.year_th)}</div></div>
        <div class="ita-badge-group">${y.year_th === now ? '<span class="badge badge-soft-warning">ปีปัจจุบัน</span>' : ''}<span class="badge ${y.status === 'Y' ? 'badge-soft-success' : 'badge-soft-muted'}">${y.status === 'Y' ? 'เผยแพร่แล้ว' : 'ยังไม่เผยแพร่'}</span></div></div>
      <div class="text-muted">${icon('calendar-range')} ${e(ThaiDate.short(y.date_start))} ถึง ${e(ThaiDate.short(y.date_end))}</div>
      ${y.description ? `<div class="mt-1">${e(y.description)}</div>` : ''}
      <dl><div><dt>ตัวชี้วัด</dt><dd>${num(s.kpi_count)}</dd></div><div><dt>MOIT</dt><dd>${num(s.moit_count)}</dd></div><div><dt>หัวข้อ</dt><dd>${num(s.item_count)}</dd></div><div><dt>เอกสาร</dt><dd>${num(docs)}</dd></div></dl>
      <div class="ita-action-group mt-auto">
        <a class="btn btn-soft-primary" href="index.html?year=${e(y.year_th)}">${icon('upload')}<span>${s.kpi_count ? 'เพิ่มข้อมูลปีนี้' : 'เปิดปีนี้'}</span></a>
        <button type="button" class="btn btn-light border" data-act="edit" data-y="${e(y.year_th)}">${icon('pencil')}<span>แก้ไข</span></button>
        ${!s.kpi_count && withStructure(y.year_th).length ? `<button type="button" class="btn btn-light border" data-act="clone" data-y="${e(y.year_th)}">${icon('copy')}<span>คัดลอกโครงสร้าง</span></button>` : ''}
        <div class="dropdown"><button type="button" class="btn btn-light border ita-btn-icon" data-bs-toggle="dropdown" aria-label="คำสั่งเพิ่มเติม">${icon('ellipsis')}</button><ul class="dropdown-menu dropdown-menu-end">
          ${s.kpi_count ? `<li><button type="button" class="dropdown-item" data-act="shift" data-y="${e(y.year_th)}">${icon('replace')} ปรับเลขปีในชื่อหัวข้อ</button></li>` : ''}
          ${s.kpi_count && Auth.can('kpi.delete') ? `<li><button type="button" class="dropdown-item text-danger" data-act="clear" data-y="${e(y.year_th)}">${icon('eraser')} ล้างโครงสร้างของปีนี้</button></li>` : ''}
          ${!s.kpi_count ? `<li><button type="button" class="dropdown-item text-danger" data-act="delete" data-y="${e(y.year_th)}">${icon('trash-2')} ลบปีงบประมาณนี้</button></li>` : ''}</ul></div>
      </div></div></div></div>`;
  }).join('');
  refreshIcons();
}

async function reload() {
  [years, summary] = await Promise.all([run(db.from('ita_years').select('*').order('year_th', { ascending: false })), rpc('ita_year_summary')]);
  render();
}

const cloneFields = (target, preset) => `
  <div class="form-check mb-2"><input class="form-check-input" type="checkbox" id="cItems" name="items" value="1" checked /><label class="form-check-label" for="cItems">คัดลอกหัวข้อย่อยด้วย (ไม่รวมไฟล์และลิงก์)</label></div>
  <div class="form-check"><input class="form-check-input" type="checkbox" id="cShift" name="shift" value="1" ${preset ? 'checked' : ''} /><label class="form-check-label" for="cShift">เลื่อนเลขปีในชื่อหัวข้อให้ตรงกับปีใหม่ <span class="text-muted">เช่น "ปีงบประมาณ พ.ศ. 2569" เลื่อนตามจำนวนปีที่ห่างกัน</span></label></div>`;

const statusField = (v) => `<label class="form-label" for="yStatus">การเผยแพร่</label><select class="form-select" id="yStatus" name="status"><option value="Y">เผยแพร่ให้ประชาชนเห็น</option><option value="N"${v === 'N' ? ' selected' : ''}>ยังไม่เผยแพร่ (เห็นเฉพาะเจ้าหน้าที่)</option></select>`;

function addYear() {
  const next = Math.max(ThaiDate.fiscalYear() - 1, ...years.map((y) => +y.year_th)) + 1;
  const src = withStructure('');
  const range = ThaiDate.fiscalRange(next);
  const m = formModal({
    id: 'yearModal', title: 'เพิ่มปีงบประมาณใหม่', submitText: 'เพิ่มปีงบประมาณ', submitIcon: 'calendar-plus',
    body: `<div class="row g-3">
      <div class="col-sm-4"><label class="form-label" for="yTh">ปีงบประมาณ (พ.ศ.)</label><input class="form-control" id="yTh" name="year" inputmode="numeric" pattern="2[5-9][0-9]{2}" maxlength="4" required value="${next}" /></div>
      <div class="col-sm-4"><label class="form-label" for="yS">วันเริ่มต้น</label><input class="form-control" id="yS" name="start" type="date" required value="${range.start}" /></div>
      <div class="col-sm-4"><label class="form-label" for="yE">วันสิ้นสุด</label><input class="form-control" id="yE" name="end" type="date" required value="${range.end}" /></div>
      <div class="col-12"><div class="form-text mt-0" id="yInfo"></div></div>
      <div class="col-sm-6"><label class="form-label" for="yFrom">เริ่มจากโครงสร้างของ</label><select class="form-select" id="yFrom" name="from">${src.map((y) => `<option value="${e(y.year_th)}">ปีงบประมาณ ${e(y.year_th)} (${num(sum(y.year_th).kpi_count)} ตัวชี้วัด ${num(sum(y.year_th).moit_count)} MOIT)</option>`).join('')}<option value="">ไม่คัดลอก สร้างปีว่าง</option></select></div>
      <div class="col-sm-6">${statusField('N')}</div>
      <div class="col-12" id="cloneBox">${cloneFields(next, true)}</div>
      <div class="col-12"><label class="form-label" for="yMan">ลิงก์คู่มือประเมินของปีนี้ (ถ้ามี)</label><input class="form-control" id="yMan" name="manual" type="url" placeholder="https://..." /></div></div>`,
  });
  const info = () => {
    const s = m.q('#yS').value;
    const en = m.q('#yE').value;
    m.q('#yInfo').textContent = s && en ? `ปีงบประมาณ ${m.q('#yTh').value} : ${ThaiDate.full(s)} ถึง ${ThaiDate.full(en)}` : '';
  };
  m.q('#yTh').addEventListener('input', (ev) => {
    if (/^2[5-9]\d{2}$/.test(ev.target.value)) { const r = ThaiDate.fiscalRange(+ev.target.value); m.q('#yS').value = r.start; m.q('#yE').value = r.end; }
    info();
  });
  ['#yS', '#yE'].forEach((x) => m.q(x).addEventListener('change', info));
  const toggle = () => { m.q('#cloneBox').hidden = !m.q('#yFrom').value; };
  m.q('#yFrom').addEventListener('change', toggle);
  info();
  toggle();
  m.onSubmit(async (f) => {
    const r = await rpc('ita_create_year', {
      p_year: f.year, p_start: f.start, p_end: f.end, p_status: f.status, p_manual_url: sanitizeUrl(f.manual) || null, p_description: null,
      p_clone_from: f.from || null, p_items: f.items === '1', p_shift: f.shift === '1',
    });
    m.hide();
    await reload();
    toast('success', r.kpi ? `เพิ่มปีงบประมาณ ${f.year} แล้ว พร้อม ${r.kpi} ตัวชี้วัด ${r.moit} MOIT ${r.items} หัวข้อ` : `เพิ่มปีงบประมาณ ${f.year} แล้ว`, 5000);
  });
  m.show();
}

function editYear(y) {
  const m = formModal({
    id: 'yearModal', title: `แก้ไขปีงบประมาณ ${y.year_th}`,
    body: `<div class="row g-3"><div class="col-sm-6"><label class="form-label" for="yS">วันเริ่มต้น</label><input class="form-control" id="yS" name="date_start" type="date" required value="${e(y.date_start)}" /></div>
      <div class="col-sm-6"><label class="form-label" for="yE">วันสิ้นสุด</label><input class="form-control" id="yE" name="date_end" type="date" required value="${e(y.date_end)}" /></div>
      <div class="col-sm-6">${statusField(y.status)}</div>
      <div class="col-sm-6"><label class="form-label" for="yD">หมายเหตุ</label><input class="form-control" id="yD" name="description" value="${e(y.description)}" /></div>
      <div class="col-12"><label class="form-label" for="yMan">ลิงก์คู่มือประเมิน</label><input class="form-control" id="yMan" name="manual_url" type="url" placeholder="https://..." value="${e(y.manual_url)}" /><div class="form-text">เว้นว่าง = ใช้ลิงก์กลางในหน้าตั้งค่าหน่วยงาน</div></div></div>`,
  });
  m.onSubmit(async (f) => {
    if (f.date_end <= f.date_start) throw new Error('วันสิ้นสุดต้องอยู่หลังวันเริ่มต้น');
    await run(db.from('ita_years').update({ ...f, manual_url: sanitizeUrl(f.manual_url) || null, description: f.description.trim() || null }).eq('id', y.id));
    m.hide();
    await reload();
    toast('success', 'บันทึกแล้ว');
  });
  m.show();
}

function cloneYear(target) {
  const src = withStructure(target);
  const m = formModal({
    id: 'yearModal', title: `คัดลอกโครงสร้างมาปีงบประมาณ ${target}`, size: '', submitText: 'คัดลอก', submitIcon: 'copy',
    body: `<label class="form-label" for="yFrom">คัดลอกจาก</label><select class="form-select mb-3" id="yFrom" name="from">${src.map((y) => `<option value="${e(y.year_th)}">ปีงบประมาณ ${e(y.year_th)}</option>`).join('')}</select>${cloneFields(target, true)}`,
  });
  m.onSubmit(async (f) => {
    const r = await rpc('ita_clone_year', { p_source: f.from, p_target: target, p_items: f.items === '1', p_shift: f.shift === '1' });
    m.hide();
    await reload();
    toast('success', `คัดลอกแล้ว ${r.kpi} ตัวชี้วัด ${r.moit} MOIT ${r.items} หัวข้อ`);
  });
  m.show();
}

async function shiftText(y) {
  const n = await rpc('ita_shift_year_text', { p_year: y, p_diff: 1, p_apply: false });
  const m = formModal({
    id: 'yearModal', title: `ปรับเลขปีในชื่อหัวข้อ ปีงบประมาณ ${y}`, size: '', submitText: 'ปรับเลขปี', submitIcon: 'replace',
    body: `<p>พบข้อความที่ระบุ "ปีงบประมาณ (พ.ศ.)" ตามด้วยเลขปี <strong>${num(n)}</strong> รายการ ระบบจะเลื่อนเลขปีทุกรายการพร้อมกัน</p>
      <label class="form-label" for="sDiff">เลื่อนเลขปี</label><select class="form-select" id="sDiff" name="diff"><option value="1">เพิ่มขึ้น 1 ปี (เช่น 2568 เป็น 2569 และ 2569 เป็น 2570)</option><option value="-1">ลดลง 1 ปี (ใช้ย้อนกลับหากกดผิด)</option></select>
      <div class="form-text">ช่วงปีของแผน เช่น 2566 - 2570 จะไม่ถูกเปลี่ยน ควรตรวจทานกับคู่มือ MOIT ฉบับทางการอีกครั้ง</div>`,
  });
  m.onSubmit(async (f) => {
    const done = await rpc('ita_shift_year_text', { p_year: y, p_diff: +f.diff, p_apply: true });
    m.hide();
    toast('success', `ปรับเลขปีแล้ว ${num(done)} รายการ`);
  });
  m.show();
}

content.addEventListener('click', async (ev) => {
  const b = ev.target.closest('[data-act]');
  if (!b) return;
  const { act, y } = b.dataset;
  try {
    if (act === 'add') addYear();
    if (act === 'edit') editYear(years.find((x) => x.year_th === y));
    if (act === 'clone') cloneYear(y);
    if (act === 'shift') await shiftText(y);
    if (act === 'clear' && (await confirmBox({ title: `ล้างโครงสร้างปี ${y}?`, html: `ตัวชี้วัด MOIT และหัวข้อทั้งหมดของปีนี้จะถูกลบ กู้คืนไม่ได้<br>พิมพ์ <strong>${e(y)}</strong> เพื่อยืนยัน`, confirmText: 'ล้างโครงสร้าง', mustEqual: y }))) {
      await rpc('ita_clear_year', { p_year: y });
      await reload();
      toast('success', 'ล้างโครงสร้างแล้ว');
    }
    if (act === 'delete' && (await confirmBox({ title: `ลบปีงบประมาณ ${y}?`, confirmText: 'ลบ' }))) {
      await rpc('ita_delete_year', { p_year: y });
      await reload();
      toast('success', 'ลบปีงบประมาณแล้ว');
    }
  } catch (err) {
    toast('error', err.message);
  }
});

render();
if (location.hash === '#new') { history.replaceState(null, '', location.pathname); addYear(); }
