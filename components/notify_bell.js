import { Auth } from '../core/Auth.js';
import { ThaiDate } from '../core/ThaiDate.js';
import { e, icon, num, url } from '../core/Helpers.js';
import { LEVELS, daysText, loadDue, mine, seesAll } from '../core/Notify.js';
import { refreshIcons } from './ui.js';

const SHOW = 6;
const SEEN_KEY = 'ita_notify_seen';

export const bellHtml = () => `
<div class="dropdown" id="itaBell" hidden>
  <button class="btn btn-light border ita-btn-icon position-relative" type="button" data-bs-toggle="dropdown" data-bs-auto-close="outside" aria-expanded="false" aria-label="การแจ้งเตือน" title="การแจ้งเตือน">${icon('bell')}<span class="ita-bell-count" hidden></span></button>
  <div class="dropdown-menu dropdown-menu-end ita-bell-menu"></div>
</div>`;

export const levelIcon = (level) => `<span class="ita-level-ic ${level}">${icon(LEVELS[level].ic)}</span>`;
const moitHref = (r) => url(`admin/index.html?year=${encodeURIComponent(r.year)}#moit-${r.moit_id}`);
const title = (r) => e([r.badge, r.roundText].filter(Boolean).join(' '));
const detail = (r) => `ขาดอีก ${num(r.missing)} รายการ · ${r.days === null ? 'ยังไม่กำหนดวันส่ง' : r.level === 'wait' ? 'ส่งภายใน ' + ThaiDate.short(r.due_date) : daysText(r.days)}`;

// อ่านข้อมูลล่าสุดแล้ววาดกระดิ่งใหม่ คืนรายการที่ยังไม่ครบของผู้ใช้คนนี้
export async function refreshBell() {
  const box = document.getElementById('itaBell');
  if (!box) return [];
  const all = mine(await loadDue());
  const todo = all.filter((r) => r.level !== 'ok');
  const urgent = todo.filter((r) => r.level !== 'wait');
  const n = urgent.length || todo.length;
  const badge = box.querySelector('.ita-bell-count');
  badge.hidden = !n;
  badge.textContent = n > 99 ? '99+' : n;
  badge.className = `ita-bell-count ${urgent[0]?.level || ''}`;
  box.querySelector('button').setAttribute('aria-label', n ? `การแจ้งเตือน ${n} รายการ` : 'การแจ้งเตือน');
  const who = seesAll() ? 'ทุกกลุ่มงาน' : Auth.user().department;
  box.querySelector('.ita-bell-menu').innerHTML = `
    <div class="ita-bell-head"><strong>เอกสารที่ยังไม่ครบ</strong><span>${e(all[0] ? `ปีงบประมาณ ${all[0].year} · ` : '')}${e(who)}</span></div>
    <div class="ita-bell-list">${todo.slice(0, SHOW).map((r) => `<a class="ita-bell-item" href="${e(moitHref(r))}">${levelIcon(r.level)}<span class="flex-grow-1 overflow-hidden"><span class="fw-semibold">${title(r)}</span>
      <span class="d-block text-truncate">${e(r.name)}</span><span class="d-block small ita-level-text ${r.level}">${e(detail(r))}</span></span></a>`).join('')
      || `<div class="ita-empty">${icon(all.length ? 'circle-check' : 'bell-off')}<div class="fw-semibold">${all.length ? 'เอกสารครบทุกหมวดแล้ว' : 'ยังไม่มีหมวด MOIT ของกลุ่มงานท่าน'}</div></div>`}</div>
    <a class="ita-bell-foot" href="${url('admin/notify.html')}">${todo.length > SHOW ? `ดูทั้งหมด ${num(todo.length)} รายการ` : 'เปิดหน้าแจ้งเตือน'}</a>`;
  box.hidden = false;
  refreshIcons();
  return todo;
}

// หน้าต่างเตือนเมื่อเข้าใช้งาน : มีเรื่องด่วนเตือนวันละครั้ง ถ้าเพียงยังไม่ครบเตือนทุก 7 วัน
function remind(todo) {
  const urgent = todo.filter((r) => r.level !== 'wait');
  if (!todo.length || !window.Swal || window.Swal.isVisible() || document.querySelector('.modal.show')) return;
  const me = Auth.user().id;
  let seen = {};
  try { seen = JSON.parse(localStorage.getItem(SEEN_KEY)) || {}; } catch { /* ยังไม่เคยเตือน */ }
  const day = Math.floor((Date.now() - new Date().getTimezoneOffset() * 60000) / 86400000);
  if (day - (seen[me] ?? -99) < (urgent.length ? 1 : 7)) return;
  localStorage.setItem(SEEN_KEY, JSON.stringify({ ...seen, [me]: day }));
  const list = urgent.length ? urgent : todo;
  window.Swal.fire({
    icon: urgent.length ? 'warning' : 'info', title: urgent.length ? 'มีเอกสาร ITA ที่ต้องเร่งส่ง' : 'มีเอกสาร ITA ที่ยังไม่ครบ',
    html: `<ul class="ita-remind-list">${list.slice(0, 5).map((r) => `<li><strong>${title(r)}</strong> ${e(detail(r))}</li>`).join('')}</ul>${list.length > 5 ? `<div class="text-muted">และอีก ${num(list.length - 5)} รายการ</div>` : ''}`,
    showCancelButton: true, reverseButtons: true, confirmButtonText: 'ดูรายการ', cancelButtonText: 'ไว้ภายหลัง', confirmButtonColor: '#1a56c4', cancelButtonColor: '#64748b',
  }).then((r) => { if (r.isConfirmed) location.href = url('admin/notify.html'); });
}

export async function initBell(active) {
  if (!Auth.check()) return;
  const todo = await refreshBell();
  if (active !== 'notify') remind(todo);
}
