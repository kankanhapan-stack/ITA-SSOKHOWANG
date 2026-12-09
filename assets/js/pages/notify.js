import { mountLayout, pageHeader, defaultYear } from '../../../components/layout.js';
import { refreshIcons, toast, formModal, copyText, empty, spinner } from '../../../components/ui.js';
import { refreshBell } from '../../../components/notify_bell.js';
import { db, run, fetchAll } from '../../../core/Database.js';
import { Auth } from '../../../core/Auth.js';
import { AppConfig } from '../../../core/AppConfig.js';
import { ThaiDate } from '../../../core/ThaiDate.js';
import { NaturalSorter as NS } from '../../../core/NaturalSorter.js';
import { LEVELS, noticeDays, daysText, loadDue, seesAll, isRound, roundName } from '../../../core/Notify.js';
import { e, num, icon, params, setParams } from '../../../core/Helpers.js';

const $ = (id) => document.getElementById(id);
const { content, years, summary } = await mountLayout({ active: 'notify', title: 'แจ้งเตือนและกำหนดส่ง', requireLogin: true });
const p = params();
const st = {
  year: years.some((y) => y.year_th === p.year) ? p.year : defaultYear(years, summary),
  dep: p.dep ?? (seesAll() ? '' : Auth.user().department),
  level: LEVELS[p.level] ? p.level : '',          // ว่าง = ทุกหมวดที่ยังไม่ครบ
};
const canSet = Auth.can('moit.manage');
const canDays = Auth.can('user.manage', 'rbac.manage');
let rows = [];

content.innerHTML = `
${pageHeader('แจ้งเตือนและกำหนดส่ง', 'ติดตามหมวด MOIT ที่ใกล้ครบกำหนดส่งหรือเอกสารยังไม่ครบ', canSet ? `<button type="button" class="btn btn-primary" data-act="set">${icon('calendar-cog')}<span>ตั้งกำหนดส่งและผู้รับผิดชอบ</span></button>` : '')}
<div class="ita-card mb-3"><div class="ita-admin-bar">
  <div><label for="nYear">ปีงบประมาณ</label><select id="nYear" class="form-select">${years.map((y) => `<option value="${e(y.year_th)}"${y.year_th === st.year ? ' selected' : ''}>ปีงบประมาณ ${e(y.year_th)}</option>`).join('')}</select></div>
  <div class="grow"><label for="nDep">กลุ่มงานรับผิดชอบ</label><select id="nDep" class="form-select"></select></div>
  <div class="ita-action-group">
    <button type="button" class="btn btn-light border" data-act="copy">${icon('copy')}<span>คัดลอกข้อความแจ้งเตือน</span></button>
    <a class="btn btn-line" id="nLine" target="_blank" rel="noopener noreferrer">${icon('message-circle')}<span>ส่งเข้า LINE</span></a>
  </div></div></div>
<div class="row g-3 mb-3" id="nStats"></div>
<div class="ita-card" id="nList">${spinner()}</div>`;
refreshIcons();

const inDep = () => rows.filter((r) => !st.dep || r.dep === st.dep);
const SUB = { late: () => 'เลยวันส่งแล้ว', soon: () => `ภายใน ${noticeDays()} วัน`, wait: () => 'ยังไม่ถึงช่วงเตือน', ok: () => 'ครบทุกหัวข้อ' };
const TONE = { late: 'danger', soon: 'warning', wait: 'primary', ok: 'success' };

function render() {
  const deps = [...new Set([...rows.map((r) => r.dep), st.dep].filter(Boolean))].sort((a, b) => a.localeCompare(b, 'th'));
  $('nDep').innerHTML = `<option value="">ทุกกลุ่มงาน</option>${deps.map((d) => `<option value="${e(d)}"${d === st.dep ? ' selected' : ''}>${e(d)}</option>`).join('')}`;
  const list = inDep();
  const shown = list.filter((r) => (st.level ? r.level === st.level : r.level !== 'ok'));
  $('nStats').innerHTML = Object.entries(LEVELS).map(([k, l]) => `<div class="col-6 col-xl-3"><button type="button" class="ita-stat-card" data-level="${k}" aria-pressed="${st.level === k}">
    <span class="ita-stat-icon ${TONE[k]}">${icon(l.ic)}</span><span><span class="ita-stat-label d-block">${l.label}</span><span class="ita-stat-value d-block">${num(list.filter((r) => r.level === k).length)}</span><span class="ita-stat-sub d-block">${SUB[k]()}</span></span></button></div>`).join('');
  $('nList').innerHTML = `<div class="ita-card-header"><h2>${icon('list-checks')} ${st.level ? LEVELS[st.level].label : 'หมวดที่เอกสารยังไม่ครบ'} (${num(shown.length)})</h2>${st.level ? '<button type="button" class="btn btn-sm btn-light border" data-level="">แสดงทุกหมวดที่ยังไม่ครบ</button>' : ''}</div>
  <div class="ita-card-body">${shown.length ? `<div class="ita-table-container"><table class="table ita-table align-middle"><thead><tr><th>หมวด MOIT</th><th>กลุ่มงานรับผิดชอบ</th><th>กำหนดส่ง</th><th>เอกสาร</th><th>สถานะ</th><th></th></tr></thead><tbody>
    ${shown.map((r) => `<tr><td class="ita-table-col-topic"><div class="fw-semibold">${e([r.badge, r.roundText].filter(Boolean).join(' '))}</div><div class="small text-muted ita-clamp-2">${e(r.name)}</div></td>
      <td>${e(r.dep)}</td><td class="text-nowrap">${r.due_date ? `${e(ThaiDate.short(r.due_date))}${r.level === 'ok' ? '' : `<div class="small ita-level-text ${r.level}">${e(daysText(r.days))}</div>`}` : '<span class="text-muted">ยังไม่กำหนด</span>'}</td>
      <td style="min-width:120px"><div class="small">มีแล้ว ${num(r.done)}/${num(r.need)}</div><span class="ita-progress"><i style="width:${Math.round((r.done / r.need) * 100)}%"></i></span></td>
      <td><span class="badge ${LEVELS[r.level].badge}">${LEVELS[r.level].label}</span></td>
      <td class="text-end"><a class="btn btn-sm ${r.level === 'ok' ? 'btn-light border' : 'btn-soft-primary'}" href="index.html?year=${e(r.year)}#moit-${r.moit_id}">${icon(r.level === 'ok' ? 'folder-open' : 'upload')}<span>${r.level === 'ok' ? 'เปิดดู' : 'แนบเอกสาร'}</span></a></td></tr>`).join('')}</tbody></table></div>`
    : !rows.length ? empty('folder-open', `ปีงบประมาณ ${st.year} ยังไม่มีหัวข้อเอกสาร`)
      : !list.length ? empty('bell-off', `ยังไม่มีหมวด MOIT ที่มอบหมายให้ ${st.dep}`, canSet ? 'กดตั้งกำหนดส่งและผู้รับผิดชอบ เพื่อมอบหมาย' : 'เลือกทุกกลุ่มงานเพื่อดูหมวดทั้งหมด')
        : st.level ? empty('inbox', `ไม่มีหมวดที่${LEVELS[st.level].label}`) : empty('circle-check', 'เอกสารครบทุกหมวดแล้ว')}</div>`;
  $('nLine').href = 'https://line.me/R/share?text=' + encodeURIComponent(message());
  setParams({ year: st.year, dep: st.dep, level: st.level });
  refreshIcons();
}

// ข้อความสำหรับส่งต่อ : เรื่องด่วนก่อน ถ้าไม่มีให้แจ้งทุกหมวดที่ยังไม่ครบ
function message() {
  const todo = inDep().filter((r) => r.level !== 'ok');
  const urgent = todo.filter((r) => r.level !== 'wait');
  const out = [`แจ้งเตือนเอกสาร ITA ปีงบประมาณ ${st.year}`, `${AppConfig.orgShort()} ณ วันที่ ${ThaiDate.short(new Date())}`];
  if (!todo.length) return [...out, '', 'เอกสารครบทุกหมวดแล้ว'].join('\n');
  const group = (list, key) => Object.entries(list.reduce((m, r) => ((m[key(r)] ||= []).push(r), m), {}));
  group(urgent.length ? urgent : todo, (r) => r.dep).forEach(([dep, list]) => {
    out.push('', dep);
    group(list, (r) => (r.due_date ? `กำหนดส่ง ${ThaiDate.short(r.due_date)} (${daysText(r.days)})` : 'ยังไม่กำหนดวันส่ง')).forEach(([due, items]) => {
      out.push(due, ...items.map((r) => `- ${[r.badge, r.roundText].filter(Boolean).join(' ')} ขาดอีก ${r.missing} รายการ`));
    });
  });
  return [...out, '', 'แนบเอกสารที่ ' + new URL('notify.html', location.href.split(/[?#]/)[0]).href].join('\n');
}

async function reload() {
  try {
    rows = await loadDue(st.year);
    render();
  } catch (err) {
    $('nList').innerHTML = `<div class="ita-card-body">${empty('cloud-off', 'โหลดข้อมูลไม่ได้', err.message)}</div>`;
    refreshIcons();
  }
}

// ---------- ตั้งกำหนดส่งและผู้รับผิดชอบ ----------
const dateField = (name, v, label) => `<div class="ita-due-date"><label class="form-label small" for="${name}">${e(label)}</label><input class="form-control" type="date" id="${name}" name="${name}" value="${e(v)}" /><div class="form-text" data-thai="${name}">${v ? e(ThaiDate.short(v)) : 'ยังไม่กำหนด'}</div></div>`;

async function settings() {
  const [kpis, moitRows, items, deps] = await Promise.all([
    run(db.from('ita_kpi').select('id,main_dep').eq('year', st.year)),
    run(db.from('ita_moit').select('id,moit,kpi,sort_order,main_dep,due_date').eq('year', st.year)),
    fetchAll(() => db.from('ita').select('id,moit,sort_ita,sort_code,topic,heading,due_date').eq('year', st.year).order('id')),
    run(db.from('ita_departments').select('name').eq('is_active', true).order('id')),
  ]);
  const moits = NS.sortMoits(moitRows);
  if (!moits.length) { toast('info', `ปีงบประมาณ ${st.year} ยังไม่มีหมวด MOIT`); return; }
  const old = {};
  const remember = (name, v) => { old[name] = v || ''; return old[name]; };
  const body = moits.map((m) => {
    const its = NS.sortItems(items.filter((i) => i.moit === m.id));
    const rounds = its.filter((i) => i.due_date || isRound(i));
    const under = (i) => rounds.some((r) => r.id === i.id || NS.resolveCode(i).startsWith(NS.resolveCode(r) + '.'));
    const rest = !rounds.length || its.some((i) => i.heading !== 'Y' && !under(i));
    const own = kpis.find((k) => k.id === m.kpi)?.main_dep || 'คณะกรรมการ ITA';
    const names = [...new Set([...deps.map((d) => d.name), m.main_dep].filter(Boolean))];
    remember('dep_' + m.id, m.main_dep);
    return `<div class="ita-due-row"><div class="ita-due-name"><span class="badge badge-soft-navy">${e(NS.moitBadge(m.moit))}</span> <span class="ita-clamp-2">${e(NS.moitName(m.moit))}</span></div>
      <div><label class="form-label small" for="dep_${m.id}">กลุ่มงานรับผิดชอบ</label><select class="form-select" id="dep_${m.id}" name="dep_${m.id}"><option value="">ตามตัวชี้วัด (${e(own)})</option>${names.map((n) => `<option${n === m.main_dep ? ' selected' : ''}>${e(n)}</option>`).join('')}</select></div>
      <div class="ita-due-dates">${rounds.map((r) => dateField('item_' + r.id, remember('item_' + r.id, r.due_date), roundName(r.topic))).join('')}${rest ? dateField('moit_' + m.id, remember('moit_' + m.id, m.due_date), rounds.length ? 'หัวข้ออื่นในหมวด' : 'กำหนดส่ง') : ''}</div></div>`;
  }).join('');
  const m = formModal({
    id: 'dueModal', title: `กำหนดส่งและผู้รับผิดชอบ ปีงบประมาณ ${st.year}`, size: 'modal-xl',
    body: `<div class="ita-due-tools">
        <div><label class="form-label" for="dueAll">ใช้กำหนดเดียวกันทุกหมวด</label><div class="d-flex gap-2"><input class="form-control" type="date" id="dueAll" /><button type="button" class="btn btn-light border" id="dueFill">ใส่ทุกช่อง</button></div></div>
        ${canDays ? `<div><label class="form-label" for="dueDays">เตือนล่วงหน้า (วัน)</label><input class="form-control" type="number" id="dueDays" name="days" min="1" max="180" required value="${noticeDays()}" /></div>` : ''}
      </div>
      <p class="form-text">เจ้าหน้าที่จะได้รับแจ้งเตือนเฉพาะหมวดของกลุ่มงานที่ระบุในบัญชีผู้ใช้ ${Auth.can('master.manage', 'user.manage') ? '· เพิ่มชื่อกลุ่มงานที่เมนู <a href="master_data.html">ข้อมูลพื้นฐานหน่วยงาน</a>' : ''}</p>${body}`,
  });
  const showThai = (input) => { m.q(`[data-thai="${input.name}"]`).textContent = input.value ? ThaiDate.short(input.value) : 'ยังไม่กำหนด'; };
  const dates = [...m.form.querySelectorAll('.ita-due-date input')];
  dates.forEach((x) => x.addEventListener('input', () => showThai(x)));
  m.q('#dueFill').addEventListener('click', () => {
    const v = m.q('#dueAll').value;
    if (!v) { m.q('#dueAll').focus(); return; }
    dates.forEach((x) => { x.value = v; showThai(x); });
  });
  m.onSubmit(async (f) => {
    const patch = {};
    const put = (table, id, col, v) => { (patch[table + ':' + id] ||= {})[col] = v || null; };
    Object.entries(old).forEach(([name, was]) => {
      if (f[name] === was) return;
      const [kind, id] = name.split('_');
      if (kind === 'dep') put('ita_moit', id, 'main_dep', f[name]);
      if (kind === 'moit') put('ita_moit', id, 'due_date', f[name]);
      if (kind === 'item') put('ita', id, 'due_date', f[name]);
    });
    await Promise.all(Object.entries(patch).map(([key, v]) => { const [table, id] = key.split(':'); return run(db.from(table).update(v).eq('id', +id)); }));
    if (canDays && +f.days !== noticeDays()) {
      await run(db.from('ita_settings').upsert([{ setting_key: 'notify_days', setting_value: String(+f.days) }]));
      await AppConfig.load();
    }
    m.hide();
    await reload();
    refreshBell().catch(() => {});
    toast('success', 'บันทึกแล้ว');
  });
  m.show();
}

// ---------- คำสั่ง ----------
content.addEventListener('click', async (ev) => {
  const lv = ev.target.closest('[data-level]');
  if (lv) { st.level = st.level === lv.dataset.level ? '' : lv.dataset.level; render(); return; }
  const act = ev.target.closest('[data-act]')?.dataset.act;
  if (act === 'copy') copyText(message(), 'คัดลอกข้อความแล้ว');
  if (act === 'set') { try { await settings(); } catch (err) { toast('error', err.message); } }
});
$('nYear').addEventListener('change', (ev) => { st.year = ev.target.value; reload(); });
$('nDep').addEventListener('change', (ev) => { st.dep = ev.target.value; render(); });

await reload();
