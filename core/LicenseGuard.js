// เครดิตท้ายเว็บทุกหน้า : จะเพิ่มหรือแก้ชื่อ ให้แก้ในรายการนี้ 1 คนต่อ 1 วงเล็บปีกกา { ... } (ห้ามประกาศ const CREDITS ซ้ำ เว็บจะเปิดไม่ได้)
// รายการผู้พัฒนาระบบต้นฉบับต้องคงไว้ครบถ้วน ตามเงื่อนไขใน LICENSE ข้อ 3
const CREDITS = [
  {
    prefix: 'EDIT&DEVELOPMENT BY', author: 'KANNAPHOB KANHAPAN', name: 'กัณภพ กันหาพันธ์', role: 'นักวิชาการสาธารณสุขชำนาญการ',
    org: 'สำนักงานสาธารณสุขอำเภอค้อวัง จังหวัดยโสธร',
  },
  {
    prefix: 'DEVELOPMENT BY', author: 'wITsaNU _<', name: 'วิษณุ ศรีโยธา', role: 'นักวิชาการคอมพิวเตอร์',
    org: 'กลุ่มงานสุขภาพดิจิทัล โรงพยาบาลกมลาไสย จังหวัดกาฬสินธุ์',
  },
];

const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');

const person = (c) => `
<div class="d-flex flex-column gap-1">
  <div class="ita-dev-badge"><span class="ita-terminal-icon-fill" aria-hidden="true"><i data-lucide="terminal"></i></span>
    <span><span class="ita-dev-prefix">${esc(c.prefix)}</span> <span class="ita-dev-author">${esc(c.author)}</span></span></div>
  <div style="font-size:.86rem"><span class="ita-dev-author">${esc(c.name)}</span> <span class="text-muted fw-normal">| ${esc(c.role)}</span></div>
  <div class="text-muted" style="font-size:.82rem">${esc(c.org)}</div>
</div>`;

export const creditHtml = () => `
<div class="d-flex flex-wrap column-gap-5 row-gap-3" data-ita-license="MIT" data-ita-sig="0e952a955cb8a6b0">${CREDITS.map(person).join('')}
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
