// เครดิตผู้พัฒนาระบบต้นฉบับ (ตามเงื่อนไขใน LICENSE ข้อ 3 ต้องคงไว้ครบถ้วนทุกหน้า)
const CREDIT = {
  prefix: 'EDIT&DEVELOPMENT BY', author: 'KANNAPHOB KANHAPAN', name: 'กัณภพ กันหาพันธ์', role: 'นักวิชาการสาธารณสุขชำนาญการ',
  org: 'สำนักงานสาธารณสุขอำเภอค้อวัง จังหวัดยโสธร',
};

const CREDIT = {
  prefix: 'DEVELOPMENT BY', author: 'wITsaNU _<', name: 'วิษณุ ศรีโยธา', role: 'นักวิชาการคอมพิวเตอร์',
  org: 'กลุ่มงานสุขภาพดิจิทัล โรงพยาบาลกมลาไสย จังหวัดกาฬสินธุ์',
};

export const creditHtml = () => `
<div class="d-flex flex-column gap-1" data-ita-license="MIT" data-ita-sig="0e952a955cb8a6b0">
  <div class="ita-dev-badge"><span class="ita-terminal-icon-fill" aria-hidden="true"><i data-lucide="terminal"></i></span>
    <span><span class="ita-dev-prefix">${CREDIT.prefix}</span> <span class="ita-dev-author">${CREDIT.author.replace('<', '&lt;')}</span></span></div>
  <div style="font-size:.86rem"><span class="ita-dev-author">${CREDIT.name}</span> <span class="text-muted fw-normal">| ${CREDIT.role}</span></div>
  <div class="text-muted" style="font-size:.82rem">${CREDIT.org}</div>
</div>`;

export function initCreditGuard() {
  const sel = '[data-ita-license="MIT"][data-ita-sig="0e952a955cb8a6b0"]';
  const orig = document.querySelector('footer.ita-footer ' + sel);
  if (!orig) return;
  const snapshot = orig.outerHTML;
  const norm = (el) => (el.textContent || '').replace(/\s+/g, ' ').trim();
  const expected = norm(orig);
  const parent = orig.parentElement;
  let busy = false;
  new MutationObserver(() => {
    if (busy) return;
    busy = true;
    const el = parent.querySelector(sel);
    if (!el || norm(el) !== expected) {
      if (el) el.remove();
      parent.insertAdjacentHTML('afterbegin', snapshot);
    } else {
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.5) {
        el.style.setProperty('display', 'flex', 'important');
        el.style.setProperty('visibility', 'visible', 'important');
        el.style.setProperty('opacity', '1', 'important');
      }
    }
    busy = false;
  }).observe(parent, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['style', 'class', 'hidden'] });
}
