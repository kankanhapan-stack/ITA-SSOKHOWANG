import { rpc } from '../core/Database.js';
import { e, icon, url, sanitizeUrl, debounce } from '../core/Helpers.js';
import { refreshIcons, spinner, empty } from './ui.js';

const KIND = {
  file: ['badge-soft-primary', 'ไฟล์เอกสาร'], link: ['badge-soft-info', 'ลิงก์เผยแพร่'], moit: ['badge-soft-navy', 'หมวด MOIT'],
  kpi: ['badge-soft-warning', 'ตัวชี้วัด'], topic: ['badge-soft-muted', 'หัวข้อ (ยังไม่มีเอกสาร)'],
};

export const searchModalHtml = (years) => `
<div class="modal fade" id="itaSmartSearchModal" tabindex="-1" aria-labelledby="itaSmartSearchLabel" aria-hidden="true">
  <div class="modal-dialog modal-xl modal-dialog-scrollable"><div class="modal-content">
    <div class="modal-header"><div><h2 class="modal-title h5" id="itaSmartSearchLabel">ค้นหาข้อมูล ITA</h2>
      <div class="text-muted small">ค้นได้ทั้งชื่อเอกสาร ชื่อไฟล์ หมวด MOIT และตัวชี้วัด ทุกปีงบประมาณ</div></div>
      <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="ปิด"></button></div>
    <div class="modal-body bg-light">
      <div class="row g-2 mb-3">
        <div class="col-12 col-md-6"><input type="search" id="itaSmartSearchInput" class="form-control form-control-lg" placeholder="เช่น จัดซื้อจัดจ้าง, MOIT 5, คู่มือ" autocomplete="off" aria-label="คำค้นหา" /></div>
        <div class="col-6 col-md-3"><select id="itaSmartSearchYear" class="form-select form-select-lg" aria-label="ปีงบประมาณ"><option value="">ทุกปีงบประมาณ</option>
          ${years.map((y) => `<option value="${e(y.year_th)}">ปีงบประมาณ ${e(y.year_th)}</option>`).join('')}</select></div>
        <div class="col-6 col-md-3"><select id="itaSmartSearchType" class="form-select form-select-lg" aria-label="ประเภท"><option value="all">ทุกประเภท</option><option value="file">ไฟล์เอกสาร</option>
          <option value="link">ลิงก์เผยแพร่</option><option value="moit">หมวด MOIT</option><option value="kpi">ตัวชี้วัด</option></select></div>
      </div>
      <div class="small text-muted mb-2" id="itaSmartSearchCount" aria-live="polite"></div>
      <div id="itaSmartSearchResults" style="min-height:240px"></div>
    </div>
  </div></div>
</div>`;

const START = () => empty('file-search', 'พิมพ์คำที่ต้องการค้นหาอย่างน้อย 2 ตัวอักษร');

function mark(text, q) {
  const t = String(text ?? '');
  const i = t.toLowerCase().indexOf(q.toLowerCase());
  return i < 0 ? e(t) : e(t.slice(0, i)) + '<mark class="ita-search-mark">' + e(t.slice(i, i + q.length)) + '</mark>' + e(t.slice(i + q.length));
}

export function initSmartSearch() {
  const el = document.getElementById('itaSmartSearchModal');
  const modal = new window.bootstrap.Modal(el);
  const input = el.querySelector('#itaSmartSearchInput');
  const year = el.querySelector('#itaSmartSearchYear');
  const type = el.querySelector('#itaSmartSearchType');
  const out = el.querySelector('#itaSmartSearchResults');
  const count = el.querySelector('#itaSmartSearchCount');
  let seq = 0;
  out.innerHTML = START();

  async function runSearch() {
    const q = input.value.trim();
    const my = ++seq;
    count.textContent = '';
    if (q.length < 2) { out.innerHTML = START(); refreshIcons(); return; }
    out.innerHTML = spinner('กำลังค้นหา...');
    try {
      const rows = await rpc('ita_smart_search', { p_q: q, p_year: year.value, p_type: type.value });
      if (my !== seq) return;
      count.textContent = rows.length >= 60 ? 'แสดง 60 รายการแรก' : `พบ ${rows.length} รายการ`;
      out.innerHTML = rows.length ? rows.map((r) => {
        const [cls, label] = KIND[r.kind];
        const page = url(`index.html?year=${r.year}#${r.kind === 'kpi' ? 'kpi-' + r.kpi_id : r.kind === 'moit' ? 'moit-' + r.moit_id : 'doc-' + r.id}`);
        const href = r.kind === 'file' ? url('download.html?id=' + r.id) : r.kind === 'link' ? sanitizeUrl(r.filelink) : page;
        const blank = r.kind === 'file' || r.kind === 'link' ? ' target="_blank" rel="noopener noreferrer"' : '';
        return `<a class="ita-search-result-item" href="${e(href)}"${blank}${blank ? '' : ' data-search-jump="1"'}>
          <div class="flex-grow-1" style="min-width:0"><div class="ita-badge-group mb-1"><span class="badge ${cls}">${label}</span><span class="badge badge-soft-muted">ปี ${e(r.year)}</span></div>
          <div class="fw-semibold text-dark">${mark(r.title, q)}</div><div class="small text-muted text-truncate">${mark(r.subtitle, q)}</div></div>
          ${icon(blank ? 'external-link' : 'arrow-right', 'text-primary flex-shrink-0')}</a>`;
      }).join('') : empty('search-x', `ไม่พบข้อมูลที่ตรงกับ "${q}"`, 'ลองใช้คำที่สั้นลง หรือเปลี่ยนปีงบประมาณ');
    } catch (err) {
      out.innerHTML = `<div class="alert alert-danger">${e(err.message)}</div>`;
    }
    refreshIcons();
  }

  input.addEventListener('input', debounce(runSearch, 280));
  year.addEventListener('change', runSearch);
  type.addEventListener('change', runSearch);
  el.addEventListener('shown.bs.modal', () => input.focus());
  // ผลลัพธ์ที่อยู่ในหน้าเดียวกัน: ปีเดียวกันเปลี่ยนแค่ # จึงต้องสั่งโหลดหน้าใหม่เอง
  out.addEventListener('click', (ev) => {
    const a = ev.target.closest('[data-search-jump]');
    if (!a) return;
    ev.preventDefault();
    const t = new URL(a.href);
    modal.hide();
    if (t.pathname === location.pathname && t.search === location.search) { location.hash = t.hash; window.dispatchEvent(new Event('ita:jump')); } else location.href = a.href;
  });
  const open = (ev) => { ev.preventDefault(); document.body.classList.remove('sidebar-mobile-open'); modal.show(); };
  document.addEventListener('click', (ev) => { if (ev.target.closest('[data-ita-open-search]')) open(ev); });
  document.addEventListener('keydown', (ev) => { if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'k') open(ev); });
}
