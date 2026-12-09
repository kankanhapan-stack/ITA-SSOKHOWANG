import { mountLayout, pageHeader, defaultYear } from '../../../components/layout.js';
import { refreshIcons, toast, confirmBox, busy, formModal, fillSelect, setSelect, initSelects, copyText, empty, spinner } from '../../../components/ui.js';
import { db, run } from '../../../core/Database.js';
import { Auth } from '../../../core/Auth.js';
import { NaturalSorter as NS } from '../../../core/NaturalSorter.js';
import { ThaiDate } from '../../../core/ThaiDate.js';
import { FileUploader, ACCEPT, MAX_MB } from '../../../core/FileUploader.js';
import { e, num, icon, url, params, setParams, sanitizeUrl, formatBytes, hasFile, hasLink, hasEvidence, debounce } from '../../../core/Helpers.js';
import { loadYear, allMoits, allItems, stats } from '../../../api/ita_data.js';
import { ItaCrud } from '../../../api/ita_crud.js';
import { exportYear } from '../../../api/ita_export.js';
import { LEVELS, daysText, loadDue } from '../../../core/Notify.js';
import { refreshBell } from '../../../components/notify_bell.js';

const $ = (id) => document.getElementById(id);
const { content, years, summary } = await mountLayout({ active: 'admin_ita', title: 'จัดการข้อมูล ITA', requireLogin: true });
const p = params();
const st = { year: years.some((y) => y.year_th === p.year) ? p.year : defaultYear(years, summary), show: p.show || '', q: '' };
const can = {
  kpi: Auth.can('kpi.manage'), kpiDel: Auth.can('kpi.delete'), moit: Auth.can('moit.manage'), moitDel: Auth.can('moit.delete'),
  add: Auth.can('ita.upload'), edit: Auth.can('ita.edit'), del: Auth.can('ita.delete'), year: Auth.can('year.manage'),
};
let tree = [];
let departments = [];
let due = [];                                    // กำหนดส่งรายหมวดของปีที่เลือก
const startAt = location.hash.slice(1);           // มาจากลิงก์แจ้งเตือน เช่น #moit-12

const btnIcon = (act, id, ic, label, cls = 'btn-light border') =>
  `<button type="button" class="btn btn-sm ita-btn-icon ${cls}" data-act="${act}" data-id="${id}" title="${label}" aria-label="${label}">${icon(ic)}</button>`;

// ---------- โครงหน้า ----------
content.innerHTML = `
${pageHeader('จัดการข้อมูลและไฟล์ ITA', 'เลือกปีงบประมาณ แล้วแนบไฟล์หรือลิงก์หลักฐานในแต่ละหัวข้อ', `
  ${can.year ? `<a href="years.html#new" class="btn btn-light border">${icon('calendar-plus')}<span>เพิ่มปีงบประมาณ</span></a>` : ''}
  ${can.kpi ? `<button type="button" class="btn btn-primary" data-act="kpi-add">${icon('plus')}<span>เพิ่มตัวชี้วัด</span></button>` : ''}`)}
<div class="ita-card mb-3"><div class="ita-admin-bar">
  <div><label for="selYear">ปีงบประมาณ</label><select id="selYear" class="form-select">${years.map((y) => `<option value="${e(y.year_th)}"${y.year_th === st.year ? ' selected' : ''}>ปีงบประมาณ ${e(y.year_th)}${y.status === 'N' ? ' (ยังไม่เผยแพร่)' : ''}</option>`).join('')}</select></div>
  <div><label for="selShow">แสดง</label><select id="selShow" class="form-select"><option value="">ทุกหัวข้อ</option><option value="wait">เฉพาะที่ยังไม่มีเอกสาร</option><option value="ready">เฉพาะที่มีเอกสารแล้ว</option></select></div>
  <div class="grow"><label for="txtQ">ค้นหาในปีนี้</label><input id="txtQ" type="search" class="form-control" placeholder="พิมพ์ชื่อหัวข้อ ชื่อไฟล์ หรือ MOIT 5" /></div>
  <div class="ita-action-group">
    <button type="button" class="btn btn-light border" data-act="expand">${icon('chevrons-down')}<span>ขยายทั้งหมด</span></button>
    <button type="button" class="btn btn-light border" data-act="collapse">${icon('chevrons-up')}<span>ย่อทั้งหมด</span></button>
    <div class="dropdown"><button type="button" class="btn btn-light border ita-btn-icon" data-bs-toggle="dropdown" aria-label="คำสั่งเพิ่มเติม">${icon('ellipsis')}</button>
      <ul class="dropdown-menu dropdown-menu-end"><li><button type="button" class="dropdown-item" data-act="csv">${icon('file-spreadsheet')} ส่งออกสารบัญ Excel</button></li>
      <li><a class="dropdown-item" id="lnkPublic" target="_blank">${icon('globe')} ดูหน้าเผยแพร่</a></li>
      ${can.kpi && can.moit && can.edit ? `<li><button type="button" class="dropdown-item" data-act="sort">${icon('arrow-down-1-0')} จัดลำดับข้ออัตโนมัติ</button></li>` : ''}</ul></div>
  </div></div>
  <div class="px-4 pb-3" id="progress"></div></div>
<div id="workspace">${spinner()}</div>`;
$('selShow').value = st.show;
refreshIcons();

// ---------- แสดงรายการ ----------
function itemRow(d) {
  const ev = hasEvidence(d);
  const href = hasFile(d) ? url('download.html?id=' + d.id) : sanitizeUrl(d.filelink);
  const meta = hasFile(d) ? `${icon('paperclip')} ${e(d.filename)} (${e(formatBytes(d.file_size))})` : hasLink(d) ? `${icon('link')} ${e(d.filelink)}` : '';
  return `<li class="ita-doc-item ${d.heading === 'Y' ? 'is-heading' : ''}" id="doc-${d.id}" style="--lv:${Math.min(NS.depth(d) - 1, 3)}">
    <span class="ita-doc-code">${e(NS.resolveCode(d))}</span>
    <div class="ita-doc-body">${e(NS.displayTopic(d))}${ev ? `<div class="ita-doc-meta"><a href="${e(href)}" target="_blank" rel="noopener noreferrer">${meta}</a><span>${e(ThaiDate.short(d.updated_at))}</span></div>` : ''}</div>
    <div class="ita-doc-act">
      ${can.edit ? (ev ? btnIcon('item-edit', d.id, 'pencil', 'แก้ไข') : `<button type="button" class="btn btn-sm ${d.heading === 'Y' ? 'btn-light border' : 'btn-soft-primary'}" data-act="item-edit" data-id="${d.id}">${icon(d.heading === 'Y' ? 'pencil' : 'upload')}<span>${d.heading === 'Y' ? 'แก้ไข' : 'แนบเอกสาร'}</span></button>`) : ev ? '' : '<span class="ita-wait">รอเอกสาร</span>'}
      ${hasFile(d) ? btnIcon('copy', d.id, 'link-2', 'คัดลอกลิงก์เอกสาร') : ''}
      ${can.del ? btnIcon('item-del', d.id, 'trash-2', 'ลบรายการ', 'btn-light border text-danger') : ''}
    </div></li>`;
}

function dueNote(m) {
  const r = due.find((x) => x.moit_id === m.id && x.level !== 'ok');
  if (!r?.due_date) return '';
  return r.level === 'wait' ? `<span class="d-block">ส่งภายใน ${e(ThaiDate.short(r.due_date))}</span>` : `<span class="badge ${LEVELS[r.level].badge} d-block mt-1">${e(daysText(r.days))}</span>`;
}

function moitCard(m, open) {
  return `<div class="ita-moit-card" id="moit-${m.id}">
  <div class="ita-moit-header"><button type="button" class="ita-moit-toggle ${open ? '' : 'collapsed'}" data-bs-toggle="collapse" data-bs-target="#adminMoit${m.id}" aria-expanded="${open}">
    ${icon('chevron-right', 'chev')}<span class="badge ${m.evidence ? 'badge-soft-success' : 'badge-soft-warning'}">${e(NS.moitBadge(m.moit))}</span><span>${e(NS.moitName(m.moit))}</span></button>
    <span class="ita-moit-side"><span class="small text-muted text-nowrap text-lg-end">มีเอกสาร ${m.evidence}/${m.total}${dueNote(m)}</span><span class="ita-action-group">
    ${can.add ? `<button type="button" class="btn btn-sm btn-soft-primary" data-act="item-add" data-id="${m.id}">${icon('plus')}<span>เพิ่มหัวข้อ</span></button>` : ''}
    ${can.moit ? btnIcon('moit-edit', m.id, 'pencil', 'แก้ไขหมวด MOIT') : ''}${can.moitDel ? btnIcon('moit-del', m.id, 'trash-2', 'ลบหมวด MOIT', 'btn-light border text-danger') : ''}</span></span></div>
  <div id="adminMoit${m.id}" class="collapse ${open ? 'show' : ''}">${m.items.length ? `<ul class="ita-doc-list">${m.items.map(itemRow).join('')}</ul>` : '<div class="p-3 text-muted">ยังไม่มีหัวข้อในหมวดนี้</div>'}</div></div>`;
}

function filtered() {
  const q = st.q.toLowerCase().replace(/\s+/g, '');
  const hit = (s) => String(s || '').toLowerCase().replace(/\s+/g, '').includes(q);
  return tree.map((k) => ({
    ...k,
    moits: k.moits.map((m) => {
      const all = q && hit(m.moit);
      const items = m.items.filter((i) => (!st.show || (st.show === 'ready' ? hasEvidence(i) : !hasEvidence(i) && i.heading !== 'Y')) && (!q || all || hit(i.topic) || hit(i.filename)));
      return { ...m, items, total: m.need, keep: !(q || st.show) || items.length > 0 || (all && !st.show) };
    }).filter((m) => m.keep),
  })).filter((k) => !(q || st.show) || k.moits.length);
}

const openIds = () => new Set([...document.querySelectorAll('#workspace .collapse.show')].map((x) => x.id));

function render(focusId = '') {
  const opened = openIds();
  const force = !!(st.q || st.show);
  const list = filtered();
  const s = stats(tree);
  const missing = allMoits(tree).filter((m) => !m.evidence);
  $('lnkPublic').href = url('index.html?year=' + st.year);
  $('progress').innerHTML = s.moit ? `<div class="d-flex flex-wrap align-items-center gap-3"><span class="ita-progress flex-grow-1" style="min-width:160px"><i style="width:${s.pct}%"></i></span>
    <span class="small">มีเอกสารแล้ว <strong>${s.ready}/${s.moit}</strong> หมวด · ไฟล์ ${num(s.files)} · ลิงก์ ${num(s.links)}</span></div>
    ${missing.length && missing.length < s.moit ? `<div class="small text-muted mt-2">ยังไม่มีเอกสาร: ${missing.map((m) => `<a href="#moit-${m.id}" data-act="jump" data-id="${m.id}">${e(NS.moitBadge(m.moit))}</a>`).join(', ')}</div>` : ''}` : '';
  const first = opened.size === 0 && !force && document.querySelector('#workspace .ita-accordion') === null;
  $('workspace').innerHTML = !tree.length ? `<div class="ita-card"><div class="ita-card-body">${empty('folder-plus', `ปีงบประมาณ ${st.year} ยังไม่มีตัวชี้วัด`, can.year ? 'คัดลอกโครงสร้างจากปีอื่นได้ที่เมนู จัดการปีงบประมาณ หรือกดเพิ่มตัวชี้วัด' : '')}</div></div>`
    : !list.length ? `<div class="ita-card"><div class="ita-card-body">${empty('search-x', 'ไม่พบหัวข้อตามที่ค้นหา')}</div></div>`
      : `<div class="ita-accordion">${list.map((k, idx) => {
        const open = force || opened.has('adminKpi' + k.id) || (first && idx === 0);
        return `<div class="accordion-item" id="kpi-${k.id}"><h3 class="accordion-header">
          <button class="accordion-button ${open ? '' : 'collapsed'}" type="button" data-bs-toggle="collapse" data-bs-target="#adminKpi${k.id}" aria-expanded="${open}">
            <span class="ita-kpi-no">${e(NS.kpiNumber(k) || k.sort_order || idx + 1)}</span><span class="ita-kpi-name">${e(k.kpi.replace(/^ตัวชี้วัดที่\s*\d+\s*/, '') || k.kpi)}<small>${e(k.moit_ref || '')} · ${e(k.main_dep || '-')}</small></span></button>
          ${can.moit || can.kpi || can.kpiDel ? `<span class="ita-kpi-tools">${can.moit ? `<button type="button" class="btn btn-sm btn-light border" data-act="moit-add" data-id="${k.id}">${icon('plus')}<span>เพิ่ม MOIT</span></button>` : ''}
            ${can.kpi ? btnIcon('kpi-edit', k.id, 'pencil', 'แก้ไขตัวชี้วัด') : ''}${can.kpiDel ? btnIcon('kpi-del', k.id, 'trash-2', 'ลบตัวชี้วัด', 'btn-light border text-danger') : ''}</span>` : ''}</h3>
          <div id="adminKpi${k.id}" class="accordion-collapse collapse ${open ? 'show' : ''}"><div class="accordion-body">${k.moits.map((m) => moitCard(m, force || opened.has('adminMoit' + m.id))).join('') || '<div class="text-muted">ยังไม่มีหมวด MOIT</div>'}</div></div></div>`;
      }).join('')}</div>`;
  setParams({ year: st.year, show: st.show });
  refreshIcons();
  if (focusId) jump(focusId, false);
}

// เปิดกลุ่มที่พับอยู่และไฮไลต์รายการ
function jump(id, scroll = true) {
  const el = $(id);
  if (!el) return;
  const open = (c) => c && window.bootstrap.Collapse.getOrCreateInstance(c, { toggle: false }).show();
  for (let c = el.parentElement.closest('.collapse'); c; c = c.parentElement.closest('.collapse')) open(c);
  open(el.querySelector(':scope > .collapse'));
  if (scroll) setTimeout(() => el.scrollIntoView({ behavior: 'smooth', block: id.startsWith('doc-') ? 'center' : 'start' }), 450);
  el.classList.add('ita-active-highlight');
  setTimeout(() => el.classList.remove('ita-active-highlight'), 3500);
}

async function load() {
  [tree, due] = await Promise.all([loadYear(st.year), loadDue(st.year).catch(() => [])]);
}

async function reload(focusId) {
  await load();
  render(focusId);
  refreshBell().catch(() => {});
}

async function switchYear(year) {
  st.year = year;
  $('workspace').innerHTML = spinner();
  try { await load(); render(); } catch (err) { $('workspace').innerHTML = `<div class="alert alert-danger">${e(err.message)}</div>`; }
}

// ---------- ฟอร์ม ----------
const kpiById = (id) => tree.find((k) => k.id === +id);
const moitById = (id) => allMoits(tree).find((m) => m.id === +id);
const itemById = (id) => allItems(tree).find((i) => i.id === +id);

function kpiForm(k) {
  const m = formModal({
    id: 'itaKpiModal', title: k ? 'แก้ไขตัวชี้วัด' : `เพิ่มตัวชี้วัด ปีงบประมาณ ${st.year}`,
    body: `<label class="form-label" for="fKpi">ชื่อตัวชี้วัด</label><textarea class="form-control mb-3" id="fKpi" name="kpi" rows="2" required placeholder="เช่น ตัวชี้วัดที่ 1 การเปิดเผยข้อมูล">${e(k?.kpi)}</textarea>
      <div class="row g-3"><div class="col-sm-5"><label class="form-label" for="fDep">ผู้รับผิดชอบหลัก</label><select class="form-select" id="fDep" name="main_dep"></select></div>
      <div class="col-sm-4"><label class="form-label" for="fRef">หมวด MOIT ที่เกี่ยวข้อง</label><input class="form-control" id="fRef" name="moit_ref" value="${e(k?.moit_ref)}" placeholder="เช่น MOIT 1 - 2" /></div>
      <div class="col-sm-3"><label class="form-label" for="fSort">ลำดับ</label><input class="form-control" id="fSort" name="sort_order" type="number" min="0" value="${k?.sort_order ?? tree.length + 1}" /></div></div>`,
  });
  const names = [...new Set([...departments, k?.main_dep].filter(Boolean))];
  fillSelect(m.q('#fDep'), names.map((n) => ({ value: n, text: n })), k?.main_dep || names[0]);
  m.onSubmit(async (f) => {
    const id = await ItaCrud.save('ita_kpi', k?.id, { kpi: f.kpi.trim(), main_dep: f.main_dep, moit_ref: f.moit_ref.trim(), sort_order: +f.sort_order || 0, year: st.year });
    m.hide();
    await reload('kpi-' + id);
    toast('success', 'บันทึกตัวชี้วัดแล้ว');
  });
  m.show();
}

function moitForm(mo, kpiId) {
  const m = formModal({
    id: 'itaMoitModal', title: mo ? 'แก้ไขหมวด MOIT' : 'เพิ่มหมวด MOIT',
    body: `<label class="form-label" for="fMk">อยู่ในตัวชี้วัด</label><select class="form-select mb-3" id="fMk" name="kpi" required></select>
      <label class="form-label" for="fMoit">ชื่อหมวด MOIT</label><textarea class="form-control mb-3" id="fMoit" name="moit" rows="3" required placeholder="เช่น MOIT 1 หน่วยงานมีการวางระบบ...">${e(mo?.moit)}</textarea>
      <label class="form-label" for="fMs">ลำดับ</label><input class="form-control" id="fMs" name="sort_order" type="number" min="0" style="max-width:140px" value="${mo?.sort_order ?? allMoits(tree).length + 1}" />`,
  });
  fillSelect(m.q('#fMk'), tree.map((k) => ({ value: k.id, text: k.kpi })), mo?.kpi ?? kpiId);
  m.onSubmit(async (f) => {
    const id = await ItaCrud.save('ita_moit', mo?.id, { moit: f.moit.trim(), kpi: +f.kpi, sort_order: +f.sort_order || 0, year: st.year });
    m.hide();
    await reload('moit-' + id);
    toast('success', 'บันทึกหมวด MOIT แล้ว');
  });
  m.show();
}

function nextCode(mo) {
  const tops = mo.items.map((i) => parseInt(NS.resolveCode(i), 10)).filter(Boolean);
  return String((tops.length ? Math.max(...tops) : 0) + 1);
}

function itemForm(d, mo) {
  const m = formModal({
    id: 'itaDocModal', title: d ? 'แนบเอกสาร / แก้ไขหัวข้อ' : 'เพิ่มหัวข้อเอกสาร',
    body: `<div class="alert alert-info py-2 mb-3">${e(mo.moit)}</div>
      <label class="form-label">แนบไฟล์</label>
      ${d?.fileita ? `<div class="d-flex flex-wrap align-items-center gap-3 mb-2"><a href="${url('download.html?id=' + d.id)}" target="_blank">${icon('file-text')} ${e(d.filename)} (${e(formatBytes(d.file_size))})</a>
        <label class="form-check m-0"><input class="form-check-input" type="checkbox" name="remove_file" value="1" /> <span class="form-check-label">ลบไฟล์นี้ออก</span></label></div>` : ''}
      <label class="ita-dropzone mb-3" id="dz">${icon('cloud-upload')}<strong data-fn>${d?.fileita ? 'คลิกหรือลากไฟล์ใหม่มาวาง เพื่อแทนที่ไฟล์เดิม' : 'คลิกเพื่อเลือกไฟล์ หรือลากไฟล์มาวางที่นี่'}</strong>
        <span class="small text-muted">PDF, Word, Excel, PowerPoint, รูปภาพ, ZIP ไม่เกิน ${MAX_MB} MB</span><input type="file" accept="${ACCEPT}" aria-label="เลือกไฟล์" /></label>
      <label class="form-label" for="fLink">หรือใส่ลิงก์ (ถ้ามี)</label><input class="form-control" id="fLink" name="filelink" type="url" placeholder="https://..." value="${e(d?.filelink)}" />
      <div class="form-text mb-3">หากมีทั้งไฟล์และลิงก์ หน้าเว็บจะเปิดไฟล์ก่อน</div>
      <label class="form-label" for="fTopic">ชื่อหัวข้อ</label><textarea class="form-control mb-3" id="fTopic" name="topic" rows="2" required>${e(d?.topic)}</textarea>
      <div class="row g-3"><div class="col-sm-3"><label class="form-label" for="fCode">ข้อที่</label><input class="form-control" id="fCode" name="sort_code" placeholder="เช่น 1.2" value="${e(d ? NS.resolveCode(d) : nextCode(mo))}" /></div>
      <div class="col-sm-4"><label class="form-label" for="fHead">ชนิด</label><select class="form-select" id="fHead" name="heading"><option value="N">หัวข้อที่ต้องมีเอกสาร</option><option value="Y"${d?.heading === 'Y' ? ' selected' : ''}>หัวข้อหลัก (ตัวหนา)</option></select></div>
      <div class="col-sm-5"><label class="form-label" for="fMoitSel">อยู่ในหมวด</label><select class="form-select" id="fMoitSel" name="moit"></select></div></div>`,
  });
  fillSelect(m.q('#fMoitSel'), allMoits(tree).map((x) => ({ value: x.id, text: x.moit })), mo.id);
  const dz = m.q('#dz');
  const input = dz.querySelector('input');
  let file = null;
  const pick = (f) => {
    if (!f) return;
    try { FileUploader.validate(f); } catch (err) { toast('error', err.message); input.value = ''; return; }
    file = f;
    dz.querySelector('[data-fn]').textContent = `${f.name} (${formatBytes(f.size)})`;
  };
  input.addEventListener('change', () => pick(input.files[0]));
  ['dragenter', 'dragover'].forEach((x) => dz.addEventListener(x, (ev) => { ev.preventDefault(); dz.classList.add('dragover'); }));
  ['dragleave', 'drop'].forEach((x) => dz.addEventListener(x, (ev) => { ev.preventDefault(); dz.classList.remove('dragover'); }));
  dz.addEventListener('drop', (ev) => pick(ev.dataTransfer.files[0]));
  m.onSubmit(async (f) => {
    const id = await ItaCrud.saveItem(d, { ...f, year: st.year }, file);
    m.hide();
    await reload('doc-' + id);
    toast('success', file ? 'อัปโหลดและบันทึกแล้ว' : 'บันทึกแล้ว');
  });
  m.show();
}

async function del(title, fn) {
  if (!(await confirmBox({ title, text: 'ข้อมูลที่ลบแล้วกู้คืนไม่ได้', confirmText: 'ลบ' }))) return;
  try { await fn(); await reload(); toast('success', 'ลบแล้ว'); } catch (err) { toast('error', err.message); }
}

// ---------- คำสั่ง ----------
content.addEventListener('click', async (ev) => {
  const b = ev.target.closest('[data-act]');
  if (!b) return;
  const { act, id } = b.dataset;
  if (act === 'kpi-add') kpiForm(null);
  if (act === 'kpi-edit') kpiForm(kpiById(id));
  if (act === 'kpi-del') del('ลบตัวชี้วัดนี้?', () => ItaCrud.deleteKpi(kpiById(id)));
  if (act === 'moit-add') moitForm(null, id);
  if (act === 'moit-edit') moitForm(moitById(id));
  if (act === 'moit-del') del('ลบหมวด MOIT นี้?', () => ItaCrud.deleteMoit(moitById(id)));
  if (act === 'item-add') itemForm(null, moitById(id));
  if (act === 'item-edit') { const d = itemById(id); itemForm(d, d.moitRow); }
  if (act === 'item-del') del('ลบหัวข้อนี้พร้อมไฟล์แนบ?', () => ItaCrud.deleteItem(itemById(id)));
  if (act === 'copy') copyText(new URL(url('download.html?id=' + id), location.href).href);
  if (act === 'jump') { ev.preventDefault(); jump('moit-' + id); }
  if (act === 'csv') exportYear(st.year, tree);
  if (act === 'sort') busy(null, async () => { await ItaCrud.autoSort(st.year); await reload(); toast('success', 'จัดลำดับตามเลขข้อแล้ว'); });
  if (act === 'expand' || act === 'collapse') {
    document.querySelectorAll('#workspace .collapse').forEach((c) => window.bootstrap.Collapse.getOrCreateInstance(c, { toggle: false })[act === 'expand' ? 'show' : 'hide']());
  }
});
$('selYear').addEventListener('change', (ev) => switchYear(ev.target.value));
$('selShow').addEventListener('change', (ev) => { st.show = ev.target.value; render(); });
$('txtQ').addEventListener('input', debounce((ev) => { st.q = ev.target.value.trim(); render(); }, 250));

departments = (await run(db.from('ita_departments').select('name').eq('is_active', true).order('id'))).map((d) => d.name);
await switchYear(st.year);
const jumpTo = (hash) => { if (/^(kpi|moit|doc)-\d+$/.test(hash)) jump(hash); };
window.addEventListener('hashchange', () => jumpTo(location.hash.slice(1)));
jumpTo(startAt);
