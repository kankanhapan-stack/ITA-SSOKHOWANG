import { mountLayout, defaultYear } from '../../../components/layout.js';
import { refreshIcons, toast, initSelects, copyText, empty, spinner } from '../../../components/ui.js';
import { rpc } from '../../../core/Database.js';
import { Auth } from '../../../core/Auth.js';
import { AppConfig } from '../../../core/AppConfig.js';
import { ThaiDate } from '../../../core/ThaiDate.js';
import { NaturalSorter as NS } from '../../../core/NaturalSorter.js';
import { e, num, icon, url, params, setParams, sanitizeUrl, formatBytes, hasFile, hasLink, hasEvidence } from '../../../core/Helpers.js';
import { loadYear, allItems, stats, typeCounts, TYPE_ORDER } from '../../../api/ita_data.js';
import { exportYear } from '../../../api/ita_export.js';

const $ = (id) => document.getElementById(id);
const startHash = location.hash;
const { content, years, summary: firstSummary } = await mountLayout({ active: 'home', title: 'หน้าแรก' });
let summary = firstSummary;
const latest = defaultYear(years, summary);
const p = params();
const st = {
  year: years.some((y) => y.year_th === p.year) ? p.year : latest,
  kpi: p.kpi_id || '', dep: p.dep || '', show: p.show || '', view: p.view === 'table' ? 'table' : 'accordion',
  page: Math.max(1, parseInt(p.page, 10) || 1), per: [10, 25, 50, 100].includes(+p.per_page) ? +p.per_page : 25,
};
let tree = [];
let recent = [];
const charts = {};

const yearRow = () => years.find((y) => y.year_th === st.year);
const docUrl = (d) => (hasFile(d) ? url('download.html?id=' + d.id) : sanitizeUrl(d.filelink));

// ---------- โครงหน้า ----------
function hero() {
  const y = yearRow();
  const manual = sanitizeUrl(y?.manual_url || AppConfig.get('default_manual_url'));
  return `
<section class="ita-hero-banner mb-4">
  <div class="ita-hero-main">
    <div class="ita-hero-logo-box"><img src="${e(AppConfig.itaLogo())}" alt="ตราสัญลักษณ์ ITA" /></div>
    <div class="ita-hero-text">
      <h1>${e(AppConfig.get('site_title'))}</h1>
      <p class="ita-hero-org">${e(AppConfig.orgFull())}</p>
      <p class="ita-hero-sub">${e(AppConfig.get('site_subtitle'))}</p>
    </div>
    <div class="ita-ring" id="itaRing" role="img"></div>
  </div>
  <div class="ita-hero-bar">
    <div class="ita-year-switch"><span>ปีงบประมาณ</span>
      ${years.map((v) => `<button type="button" class="ita-year-pill ${v.year_th === st.year ? 'active' : ''}" data-year="${e(v.year_th)}"${v.year_th === st.year ? ' aria-current="true"' : ''}>${e(v.year_th)}${v.status === 'N' ? ' ' + icon('eye-off') : ''}</button>`).join('')}
    </div>
    <div class="ita-hero-range">${icon('calendar-range')} ${y ? `${e(ThaiDate.short(y.date_start))} ถึง ${e(ThaiDate.short(y.date_end))}` : ''}</div>
    <div class="ita-action-group ms-auto">
      ${manual ? `<a href="${e(manual)}" target="_blank" rel="noopener noreferrer" class="btn btn-hero">${icon('book-open-check')}<span>คู่มือประเมิน</span></a>` : ''}
      <button type="button" class="btn btn-hero" id="btnExport">${icon('file-spreadsheet')}<span>สารบัญ Excel</span></button>
      <button type="button" class="btn btn-hero ita-btn-icon" id="btnManualRefreshStats" title="โหลดข้อมูลล่าสุด" aria-label="โหลดข้อมูลล่าสุด">${icon('refresh-cw')}</button>
    </div>
  </div>
</section>`;
}

function notice() {
  const y = yearRow();
  if (y?.status === 'N') return `<div class="alert alert-warning d-flex align-items-center gap-2 mb-4">${icon('eye-off')}<span>ปีงบประมาณ ${e(st.year)} ยังไม่เผยแพร่ เห็นได้เฉพาะเจ้าหน้าที่ที่เข้าสู่ระบบ</span></div>`;
  if (st.year === latest) return '';
  const text = st.year < latest ? 'ท่านกำลังดูข้อมูลย้อนหลัง' : 'ท่านกำลังดูข้อมูลปีงบประมาณถัดไป';
  return `<div class="alert alert-info d-flex flex-wrap align-items-center gap-2 mb-4"><span>${icon('history')} ${text} <strong>ปีงบประมาณ ${e(st.year)}</strong></span>
    <button type="button" class="btn btn-sm btn-primary ms-auto" data-year="${e(latest)}">กลับไปปีปัจจุบัน (${e(latest)})</button></div>`;
}

const statCard = (id, label, ic, tone, subId) => `
<div class="col-6 col-xl-3"><div class="ita-stat-card"><span class="ita-stat-icon ${tone}">${icon(ic)}</span>
  <div><div class="ita-stat-label">${label}</div><div class="ita-stat-value" id="${id}">-</div><div class="ita-stat-sub" id="${subId}"></div></div></div></div>`;

const chartCard = (cols, ic, title, id) => `
<div class="${cols}"><div class="ita-card h-100"><div class="ita-card-header"><h2>${icon(ic)} ${title}</h2></div><div class="ita-card-body"><div class="ita-chart-box" data-chart="${id}"></div></div></div></div>`;

function skeleton() {
  content.innerHTML = `
${hero()}
<div id="itaNotice">${notice()}</div>
<section class="row g-3 mb-4" aria-label="สรุปภาพรวม">
  ${statCard('statKpiCount', 'ตัวชี้วัดหลัก', 'layers', 'primary', 'statTotalItems')}
  ${statCard('statMoitCount', 'หมวด MOIT', 'folder-check', 'navy', 'statMoitCoverage')}
  ${statCard('statFileCount', 'ไฟล์หลักฐาน', 'file-text', 'success', 'statDownloadCount')}
  ${statCard('statLinkCount', 'ลิงก์เผยแพร่', 'globe', 'info', 'statLastUpdated')}
</section>
<section class="ita-card mb-4" id="secReady">
  <div class="ita-card-header"><h2>${icon('list-checks')} ความครบถ้วนรายหมวด MOIT</h2>
    <div class="ita-legend"><span><i class="dot ok"></i>มีเอกสารแล้ว</span><span><i class="dot wait"></i>รอเอกสาร</span></div></div>
  <div class="ita-card-body"><div id="moitGrid"></div></div>
</section>
<section class="row g-3 mb-4" id="secCharts" aria-label="กราฟสรุป">
  ${chartCard('col-12 col-xl-5', 'chart-column', 'เอกสารแยกตามตัวชี้วัด', 'chartKpiBar')}
  ${chartCard('col-12 col-md-6 col-xl-4', 'trending-up', 'เอกสารรายปีงบประมาณ', 'chartYearTrend')}
  ${chartCard('col-12 col-md-6 col-xl-3', 'chart-pie', 'ประเภทเอกสาร', 'chartTypeDoughnut')}
</section>
<section id="secRecent"></section>
<section class="ita-card" id="secDocs">
  <div class="ita-card-header"><div><h2>${icon('folder-open')} เอกสารเปิดเผยข้อมูลสาธารณะ ปีงบประมาณ ${e(st.year)}</h2><div class="small text-muted" id="docCount"></div></div>
    <div class="btn-group" role="group" aria-label="สลับมุมมอง">
      <button type="button" class="btn btn-sm" data-view="accordion">${icon('list-tree')}<span>ตามหมวด</span></button>
      <button type="button" class="btn btn-sm" data-view="table">${icon('table-2')}<span>ตาราง</span></button></div></div>
  <div class="ita-filter-bar">
    <div><label for="filterKpi">ตัวชี้วัด</label><select id="filterKpi" class="form-select" data-search></select></div>
    <div><label for="filterDep">ผู้รับผิดชอบ</label><select id="filterDep" class="form-select"></select></div>
    <div><label for="filterShow">สถานะเอกสาร</label><select id="filterShow" class="form-select"><option value="">ทั้งหมด</option><option value="ready">มีเอกสารแล้ว</option><option value="wait">รอเอกสาร</option></select></div>
    <div class="ita-filter-actions"><button type="button" class="btn btn-light border" id="btnClear">${icon('rotate-ccw')}<span>ล้างตัวกรอง</span></button>
      <button type="button" class="btn btn-light border" id="btnExpandAllKpi">${icon('chevrons-down')}<span>ขยายทั้งหมด</span></button>
      <button type="button" class="btn btn-light border" id="btnCollapseAllKpi">${icon('chevrons-up')}<span>ย่อทั้งหมด</span></button></div>
  </div>
  <div class="ita-card-body" id="docList">${spinner()}</div>
</section>`;
  refreshIcons();
}

// ---------- ส่วนสรุป ----------
function renderSummary() {
  const s = stats(tree);
  const set = (id, v) => { $(id).textContent = v; };
  set('statKpiCount', num(s.kpi));
  set('statTotalItems', `${num(s.items)} หัวข้อย่อย`);
  set('statMoitCount', num(s.moit));
  set('statMoitCoverage', `มีเอกสารแล้ว ${num(s.ready)} หมวด`);
  set('statFileCount', num(s.files));
  set('statDownloadCount', `เปิดดูแล้ว ${num(s.downloads)} ครั้ง`);
  set('statLinkCount', num(s.links));
  const last = summary.find((x) => x.year_th === st.year)?.last_update;
  set('statLastUpdated', last ? `อัปเดต ${ThaiDate.short(last)}` : 'ยังไม่มีการอัปเดต');

  const C = 2 * Math.PI * 46;
  $('itaRing').setAttribute('aria-label', `มีเอกสารแล้ว ${s.ready} จาก ${s.moit} หมวด`);
  $('itaRing').innerHTML = `<svg viewBox="0 0 110 110"><circle class="bg" cx="55" cy="55" r="46"/>${s.pct ? `<circle class="fg" cx="55" cy="55" r="46" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - s.pct / 100)}"/>` : ''}</svg>
    <div class="ita-ring-text"><strong>${s.pct}%</strong><span>${s.ready}/${s.moit} หมวด</span></div>`;

  $('secReady').hidden = !s.moit;
  $('moitGrid').innerHTML = tree.map((k) => `
    <div class="ita-moit-row"><div class="ita-moit-row-label">${e(k.kpi)}</div><div class="ita-moit-strip">
    ${k.moits.map((m, i) => `<button type="button" class="ita-moit-chip ${m.evidence ? 'is-ready' : 'is-pending'}" data-jump-moit="${m.id}" title="${e(m.moit)}">
      ${icon(m.evidence ? 'circle-check' : 'circle-dashed')}<span>${e(NS.moitBadge(m.moit, i + 1))}</span><span class="ita-moit-chip-count">${m.evidence}/${m.need}</span></button>`).join('') || '<span class="small text-muted">ยังไม่มีหมวด MOIT</span>'}
    </div></div>`).join('');

  $('secRecent').innerHTML = recent.length ? `
<div class="ita-card mb-4"><div class="ita-card-header"><h2>${icon('clock')} เอกสารอัปเดตล่าสุด</h2></div><div class="ita-card-body"><div class="row g-3">
  ${recent.map((r) => `<div class="col-12 col-md-6 col-xl-4"><a class="ita-recent-card" href="${e(docUrl(r))}" target="_blank" rel="noopener noreferrer">
    <span class="ita-doc-ic ${r.fileita ? 'file' : 'link'}">${icon(r.fileita ? 'file-text' : 'link')}</span>
    <span class="overflow-hidden"><span class="ita-recent-title">${e(NS.displayTopic(r))}</span>
    <span class="ita-recent-meta">${e(NS.moitBadge(r.moit_name))} · ${e(ThaiDate.short(r.updated_at))}${Date.now() - new Date(r.updated_at) < 7 * 864e5 ? ' <span class="badge badge-soft-success">ใหม่</span>' : ''}</span>
    <span class="ita-recent-meta text-truncate d-block">โดย ${e(r.updater_name)}</span></span></a></div>`).join('')}
</div></div></div>` : '';
  renderCharts();
  refreshIcons();
}

// ---------- กราฟ ----------
const SERIES = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac'];
function draw(id, isEmpty, config) {
  const box = document.querySelector(`[data-chart="${id}"]`);
  charts[id]?.destroy();
  delete charts[id];
  if (isEmpty || !window.Chart) { box.innerHTML = empty('file-clock', 'ยังไม่มีเอกสารเผยแพร่', 'กราฟจะแสดงเมื่อมีการแนบไฟล์หรือลิงก์'); return; }
  box.innerHTML = `<canvas id="${id}"></canvas>`;
  charts[id] = new window.Chart($(id), config);
}

function renderCharts() {
  if (window.Chart) {
    Object.assign(window.Chart.defaults.font, { family: "'Sarabun', sans-serif", size: 13 });
    window.Chart.defaults.color = '#475569';
    window.Chart.defaults.maintainAspectRatio = false;
  }
  const items = allItems(tree);
  $('secCharts').hidden = !summary.some((y) => y.file_count + y.link_count);
  const grid = { color: '#e6ebf2', drawTicks: false };
  const bar = { maxBarThickness: 24, borderRadius: 4, borderSkipped: 'start' };
  const legend = { boxWidth: 12, boxHeight: 12 };
  const scales = { x: { grid: { display: false } }, y: { beginAtZero: true, ticks: { precision: 0 }, grid, border: { display: false } } };
  const count = (kid, fn) => items.filter((i) => i.kpiRow.id === kid && fn(i)).length;
  draw('chartKpiBar', !items.some(hasEvidence), {
    type: 'bar',
    data: {
      labels: tree.map((k, i) => 'ข้อ ' + (NS.kpiNumber(k) || i + 1)),
      datasets: [
        { label: 'ไฟล์เอกสาร', data: tree.map((k) => count(k.id, hasFile)), backgroundColor: SERIES[0], ...bar },
        { label: 'ลิงก์เผยแพร่', data: tree.map((k) => count(k.id, hasLink)), backgroundColor: SERIES[1], ...bar },
      ],
    },
    options: {
      interaction: { mode: 'index', intersect: false }, scales,
      plugins: { legend: { position: 'top', align: 'end', labels: legend }, tooltip: { callbacks: { title: (t) => tree[t[0].dataIndex].kpi } } },
    },
  });
  const ys = [...summary].sort((a, b) => a.year_th.localeCompare(b.year_th)).slice(-6);
  const docs = ys.map((y) => y.file_count + y.link_count);
  draw('chartYearTrend', !docs.some(Boolean), {
    type: 'bar',
    data: { labels: ys.map((y) => y.year_th), datasets: [{ label: 'เอกสารที่เผยแพร่', data: docs, backgroundColor: SERIES[0], ...bar }] },
    options: { plugins: { legend: { display: false } }, scales },
  });
  const t = typeCounts(tree);
  const kinds = TYPE_ORDER.filter((x) => t[x]);
  draw('chartTypeDoughnut', !kinds.length, {
    type: 'doughnut',
    data: { labels: kinds.map((x) => `${x} (${t[x]})`), datasets: [{ data: kinds.map((x) => t[x]), backgroundColor: kinds.map((x) => SERIES[TYPE_ORDER.indexOf(x)]), borderWidth: 2, borderColor: '#fff' }] },
    options: { cutout: '62%', plugins: { legend: { position: 'bottom', labels: legend } } },
  });
}

// ---------- รายการเอกสาร ----------
function docItem(d) {
  const ev = hasEvidence(d);
  const title = e(NS.displayTopic(d));
  const href = e(docUrl(d));
  const ext = 'target="_blank" rel="noopener noreferrer"';
  const meta = [];
  if (ev) meta.push(`${icon('clock')} ${e(ThaiDate.short(d.updated_at))}`);
  if (hasFile(d)) meta.push(`${icon('paperclip')} ${e((d.filetype || '').toUpperCase())} ${e(formatBytes(d.file_size))}`);
  if (hasFile(d) && d.download_count) meta.push(`${icon('eye')} ${num(d.download_count)} ครั้ง`);
  let act = '';
  if (hasFile(d)) {
    act = `<a href="${href}" ${ext} class="btn btn-sm btn-soft-primary">${icon('eye')}<span>เปิดดู</span></a>
      <a href="${href}&mode=download" ${ext} class="btn btn-sm ita-btn-icon btn-light border" title="ดาวน์โหลด" aria-label="ดาวน์โหลด">${icon('download')}</a>`;
  } else if (hasLink(d)) act = `<a href="${href}" ${ext} class="btn btn-sm btn-soft-primary">${icon('external-link')}<span>เปิดลิงก์</span></a>`;
  else if (d.heading !== 'Y') act = '<span class="ita-wait">รอเอกสาร</span>';
  return `<li class="ita-doc-item ${d.heading === 'Y' ? 'is-heading' : ''}" id="doc-${d.id}" style="--lv:${Math.min(NS.depth(d) - 1, 3)}">
    <span class="ita-doc-code">${e(NS.resolveCode(d))}</span>
    <div class="ita-doc-body">${ev ? `<a class="ita-doc-link" href="${href}" ${ext}>${title}</a>` : `<span>${title}</span>`}
      ${meta.length ? `<div class="ita-doc-meta">${meta.map((x) => `<span>${x}</span>`).join('')}</div>` : ''}</div>
    <div class="ita-doc-act">${act}</div></li>`;
}

function filtered() {
  const keep = (i) => (st.show === 'ready' ? hasEvidence(i) : !hasEvidence(i) && i.heading !== 'Y');
  return tree.filter((k) => (!st.kpi || String(k.id) === st.kpi) && (!st.dep || k.main_dep === st.dep))
    .map((k) => ({ ...k, moits: k.moits.map((m) => ({ ...m, items: st.show ? m.items.filter(keep) : m.items })).filter((m) => !st.show || m.items.length) }))
    .filter((k) => !st.show || k.moits.length);
}

function moitCard(m) {
  const open = !!st.show;
  return `<div class="ita-moit-card" id="moit-${m.id}">
  <div class="ita-moit-header"><button type="button" class="ita-moit-toggle ${open ? '' : 'collapsed'}" data-bs-toggle="collapse" data-bs-target="#collapseMoit${m.id}" aria-expanded="${open}" aria-controls="collapseMoit${m.id}">
    ${icon('chevron-right', 'chev')}<span class="badge ${m.evidence ? 'badge-soft-success' : 'badge-soft-muted'}">${e(NS.moitBadge(m.moit))}</span><span>${e(NS.moitName(m.moit))}</span></button>
    <span class="ita-moit-side"><span class="small text-muted text-nowrap">${m.evidence ? `${m.evidence} เอกสาร` : 'รอเอกสาร'}</span>
    <button type="button" class="btn btn-sm ita-btn-icon btn-light border" data-copy-link="#moit-${m.id}" title="คัดลอกลิงก์ของหมวดนี้" aria-label="คัดลอกลิงก์ของหมวดนี้">${icon('link-2')}</button></span></div>
  <div id="collapseMoit${m.id}" class="collapse ${open ? 'show' : ''}">${m.items.length ? `<ul class="ita-doc-list">${m.items.map(docItem).join('')}</ul>` : '<div class="p-3 text-muted">อยู่ระหว่างรวบรวมเอกสาร</div>'}</div></div>`;
}

function accordion(list) {
  return `<div class="ita-accordion" id="itaPublicAccordion">${list.map((k, idx) => {
    const open = !!(st.kpi || st.show) || idx === 0;
    const total = k.moits.length;
    const ready = k.moits.filter((m) => m.evidence).length;
    return `<div class="accordion-item" id="kpi-${k.id}">
      <h3 class="accordion-header"><button class="accordion-button ${open ? '' : 'collapsed'}" type="button" data-bs-toggle="collapse" data-bs-target="#collapseKpi${k.id}" aria-expanded="${open}" aria-controls="collapseKpi${k.id}">
        <span class="ita-kpi-no">${e(NS.kpiNumber(k) || k.sort_order || idx + 1)}</span>
        <span class="ita-kpi-name">${e(k.kpi.replace(/^ตัวชี้วัดที่\s*\d+\s*/, '') || k.kpi)}<small>${e(k.moit_ref || '')} · ${e(k.main_dep || 'คณะกรรมการ ITA')}</small></span>
        <span class="ita-kpi-prog"><span class="ita-progress"><i style="width:${total ? (ready / total) * 100 : 0}%"></i></span><small>${ready}/${total} หมวดมีเอกสาร</small></span></button></h3>
      <div id="collapseKpi${k.id}" class="accordion-collapse collapse ${open ? 'show' : ''}"><div class="accordion-body">
        ${k.moits.map(moitCard).join('') || '<div class="text-muted">ยังไม่มีหมวด MOIT ในตัวชี้วัดนี้</div>'}</div></div></div>`;
  }).join('')}</div>`;
}

function table(list) {
  const rows = allItems(list);
  const pages = Math.max(1, Math.ceil(rows.length / st.per));
  st.page = Math.min(st.page, pages);
  const from = (st.page - 1) * st.per;
  const nums = Array.from({ length: pages }, (_, i) => i + 1).filter((n) => Math.abs(n - st.page) <= 2);
  const pageBtn = (n, label, off, on) => `<li class="page-item ${off ? 'disabled' : ''} ${on ? 'active' : ''}"><button type="button" class="page-link" data-page="${n}"${off ? ' disabled' : ''}>${label}</button></li>`;
  const kind = (d) => (hasFile(d) ? `${e((d.filetype || '').toUpperCase())} ${e(formatBytes(d.file_size))}` : hasLink(d) ? 'ลิงก์' : d.heading === 'Y' ? 'หัวข้อหลัก' : '<span class="ita-wait">รอเอกสาร</span>');
  return `<div class="ita-table-container"><table class="table ita-table align-middle"><thead><tr><th>หมวด</th><th>ข้อที่</th><th>หัวข้อเอกสาร</th><th>ประเภท</th><th>อัปเดต</th><th class="text-center">เปิดดู</th></tr></thead><tbody>
  ${rows.slice(from, from + st.per).map((d) => `<tr><td><span class="badge badge-soft-navy" title="${e(d.moitRow.moit)}">${e(NS.moitBadge(d.moitRow.moit))}</span></td><td class="fw-semibold">${e(NS.resolveCode(d) || '-')}</td>
    <td class="ita-table-col-topic">${e(NS.displayTopic(d))}</td><td class="text-nowrap">${kind(d)}</td><td class="text-nowrap">${hasEvidence(d) ? e(ThaiDate.short(d.updated_at)) : '-'}</td>
    <td class="text-center">${hasEvidence(d) ? `<a href="${e(docUrl(d))}" target="_blank" rel="noopener noreferrer" class="btn btn-sm btn-soft-primary">${icon(hasFile(d) ? 'eye' : 'external-link')}<span>เปิด</span></a>` : '-'}</td></tr>`).join('')}
  </tbody></table></div>
  <div class="ita-pagination-bar"><div class="small text-muted">แสดง ${rows.length ? from + 1 : 0}–${Math.min(from + st.per, rows.length)} จาก ${num(rows.length)} รายการ
    <select class="form-select form-select-sm d-inline-block w-auto ms-2" id="perPage" aria-label="จำนวนรายการต่อหน้า">${[10, 25, 50, 100].map((n) => `<option value="${n}"${n === st.per ? ' selected' : ''}>${n} รายการ/หน้า</option>`).join('')}</select></div>
    <ul class="pagination pagination-sm">${pageBtn(st.page - 1, 'ก่อนหน้า', st.page <= 1)}${nums.map((n) => pageBtn(n, n, false, n === st.page)).join('')}${pageBtn(st.page + 1, 'ถัดไป', st.page >= pages)}</ul></div>`;
}

function renderDocs() {
  const list = filtered();
  const items = allItems(list);
  const acc = st.view === 'accordion';
  $('docCount').textContent = `${num(list.length)} ตัวชี้วัด · ${num(items.length)} หัวข้อ · มีเอกสารแล้ว ${num(items.filter(hasEvidence).length)} รายการ`;
  document.querySelectorAll('[data-view]').forEach((b) => {
    const on = b.dataset.view === st.view;
    b.classList.toggle('btn-primary', on);
    b.classList.toggle('btn-outline-secondary', !on);
    b.setAttribute('aria-pressed', on);
  });
  $('btnExpandAllKpi').hidden = !acc;
  $('btnCollapseAllKpi').hidden = !acc;
  if (!list.length) $('docList').innerHTML = tree.length ? empty('folder-x', 'ไม่พบเอกสารตามตัวกรองที่เลือก', 'กดปุ่มล้างตัวกรองเพื่อดูทั้งหมด') : empty('folder-x', `ยังไม่มีข้อมูลในปีงบประมาณ ${st.year}`);
  else $('docList').innerHTML = acc ? accordion(list) : table(list);
  setParams({ year: st.year, kpi_id: st.kpi, dep: st.dep, show: st.show, view: acc ? '' : 'table', page: !acc && st.page > 1 ? st.page : '', per_page: !acc && st.per !== 25 ? st.per : '' });
  refreshIcons();
}

function renderFilters() {
  const opt = (v, t, cur) => `<option value="${e(v)}"${String(v) === cur ? ' selected' : ''}>${e(t)}</option>`;
  const k = $('filterKpi');
  const deps = [...new Set(tree.map((x) => x.main_dep).filter(Boolean))];
  if (!tree.some((x) => String(x.id) === st.kpi)) st.kpi = '';
  if (!deps.includes(st.dep)) st.dep = '';
  k.tomselect?.destroy();
  k.innerHTML = opt('', `ทุกตัวชี้วัด (${tree.length})`, st.kpi) + tree.map((x) => opt(x.id, x.kpi, st.kpi)).join('');
  $('filterDep').innerHTML = opt('', 'ทุกกลุ่มงาน', st.dep) + deps.map((d) => opt(d, d, st.dep)).join('');
  $('filterShow').value = st.show;
  initSelects($('secDocs'));
}

function clearFilters() {
  Object.assign(st, { kpi: '', dep: '', show: '', page: 1 });
  renderFilters();
  renderDocs();
}

// ---------- เลื่อนไปยังหมวด/รายการ ----------
function jump(kind, id) {
  if (st.view !== 'accordion') { st.view = 'accordion'; renderDocs(); }
  if (!$(`${kind}-${id}`)) clearFilters();
  const el = $(`${kind}-${id}`);
  if (!el) return;
  const open = (c) => c && window.bootstrap.Collapse.getOrCreateInstance(c, { toggle: false }).show();
  for (let c = el.parentElement.closest('.collapse'); c; c = c.parentElement.closest('.collapse')) open(c);
  open(el.querySelector(':scope > .collapse'));
  setTimeout(() => {
    el.scrollIntoView({ behavior: 'smooth', block: kind === 'kpi' ? 'start' : 'center' });
    el.classList.add('ita-active-highlight');
    setTimeout(() => el.classList.remove('ita-active-highlight'), 2800);
  }, 450);
}
function jumpHash(hash = location.hash) {
  const m = hash.match(/^#(kpi|moit|doc)-(\d+)$/);
  if (m) jump(m[1], m[2]);
}

// ---------- โหลดข้อมูล ----------
const fetchYear = async () => { [tree, recent] = await Promise.all([loadYear(st.year), rpc('ita_recent_docs', { p_year: st.year, p_limit: 6 })]); };

async function load(year) {
  st.year = year;
  skeleton();
  try {
    await fetchYear();
  } catch (err) {
    $('docList').innerHTML = `<div class="alert alert-danger mb-0">${e(err.message)}</div>`;
    return;
  }
  renderFilters();
  renderSummary();
  renderDocs();
}

async function refresh(silent) {
  try {
    const now = await rpc('ita_year_summary');
    const changed = JSON.stringify(now) !== JSON.stringify(summary);
    summary = now;
    if (silent && !changed) return;
    await fetchYear();
    renderSummary();
    if (silent) return;          // อัปเดตเบื้องหลัง : ไม่วาดรายการใหม่ขณะผู้ใช้กำลังอ่าน
    renderDocs();
    toast('success', 'โหลดข้อมูลล่าสุดแล้ว');
  } catch (err) {
    if (!silent) toast('error', err.message);
  }
}

content.addEventListener('click', (ev) => {
  const t = (s) => ev.target.closest(s);
  if (t('[data-year]')) {
    Object.assign(st, { kpi: '', dep: '', show: '', page: 1 });
    history.replaceState(null, '', location.pathname);
    load(t('[data-year]').dataset.year);
  } else if (t('[data-view]')) { st.view = t('[data-view]').dataset.view; st.page = 1; renderDocs(); }
  else if (t('[data-page]')) { st.page = +t('[data-page]').dataset.page; renderDocs(); $('secDocs').scrollIntoView({ behavior: 'smooth' }); }
  else if (t('[data-jump-moit]')) jump('moit', t('[data-jump-moit]').dataset.jumpMoit);
  else if (t('[data-copy-link]')) copyText(location.origin + location.pathname + '?year=' + st.year + t('[data-copy-link]').dataset.copyLink);
  else if (t('#btnExport')) { exportYear(st.year, tree); if (Auth.check()) rpc('ita_log_event', { p_action: 'EXPORT' }).catch(() => {}); }
  else if (t('#btnManualRefreshStats')) refresh(false);
  else if (t('#btnClear')) clearFilters();
  else if (t('#btnExpandAllKpi') || t('#btnCollapseAllKpi')) {
    const m = t('#btnExpandAllKpi') ? 'show' : 'hide';
    document.querySelectorAll('#itaPublicAccordion .collapse').forEach((c) => window.bootstrap.Collapse.getOrCreateInstance(c, { toggle: false })[m]());
  }
});
content.addEventListener('change', (ev) => {
  const map = { filterKpi: 'kpi', filterDep: 'dep', filterShow: 'show' };
  if (map[ev.target.id]) { st[map[ev.target.id]] = ev.target.value; st.page = 1; renderDocs(); }
  if (ev.target.id === 'perPage') { st.per = +ev.target.value; st.page = 1; renderDocs(); }
});
window.addEventListener('hashchange', () => jumpHash());
window.addEventListener('ita:jump', () => jumpHash());

await load(st.year);
jumpHash(startHash);
setInterval(() => { if (!document.hidden) refresh(true); }, 60000);
