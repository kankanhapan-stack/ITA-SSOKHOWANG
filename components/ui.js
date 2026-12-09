import { e, icon } from '../core/Helpers.js';

export function refreshIcons() {
  if (window.lucide) window.lucide.createIcons();
}

export function toast(type, message, duration = 3200) {
  if (!window.Swal) return;
  window.Swal.fire({
    toast: true, position: 'bottom-end', icon: type, title: message, showConfirmButton: false,
    timer: type === 'error' ? Math.max(duration, 5500) : duration, timerProgressBar: true, customClass: { popup: 'ita-toast-popup' },
  });
}

export async function confirmBox({ title, text = '', html, confirmText = 'ยืนยัน', danger = true, input, inputLabel, inputPlaceholder, mustEqual }) {
  const res = await window.Swal.fire({
    title, text: html ? undefined : text, html, icon: danger ? 'warning' : 'question', showCancelButton: true, reverseButtons: true,
    confirmButtonText: confirmText, cancelButtonText: 'ยกเลิก', confirmButtonColor: danger ? '#c62f2f' : '#1a56c4', cancelButtonColor: '#64748b',
    ...(mustEqual || input ? {
      input: 'text', inputLabel, inputPlaceholder,
      preConfirm: (v) => {
        if (mustEqual && String(v).trim() !== mustEqual) { window.Swal.showValidationMessage('ข้อความยืนยันไม่ตรงกัน'); return false; }
        return v;
      },
    } : {}),
  });
  return res.isConfirmed;
}

// ปุ่มหมุนระหว่างบันทึก
export async function busy(btn, fn) {
  const html = btn?.innerHTML;
  if (btn) { btn.disabled = true; btn.innerHTML = '<span class="spinner-border spinner-border-sm"></span><span>กำลังดำเนินการ...</span>'; }
  try {
    return await fn();
  } catch (err) {
    toast('error', err.message || 'เกิดข้อผิดพลาด');
    return undefined;
  } finally {
    if (btn) { btn.disabled = false; btn.innerHTML = html; refreshIcons(); }
  }
}

export function initSelects(root = document) {
  if (typeof window.TomSelect !== 'function') return;
  root.querySelectorAll('select[data-search]').forEach((el) => {
    if (el.tomselect) return;
    const ts = new window.TomSelect(el, {
      plugins: ['dropdown_input'], allowEmptyOption: true, create: false, maxOptions: null, searchField: ['text'], sortField: [{ field: '$order' }],
      render: { no_results: () => '<div class="no-results p-2 text-muted small">ไม่พบข้อมูล</div>' },
    });
    ts.dropdown.querySelector('.dropdown-input')?.setAttribute('placeholder', 'พิมพ์เพื่อค้นหา...');
    el.closest('.modal')?.addEventListener('hide.bs.modal', () => ts.close());
  });
}

// เติมตัวเลือกให้ select (รองรับ Tom Select)
export function fillSelect(el, options, value = '') {
  const html = options.map((o) => `<option value="${e(o.value)}">${e(o.text)}</option>`).join('');
  if (el.tomselect) { el.tomselect.destroy(); }
  el.innerHTML = html;
  el.value = String(value ?? '');
  if (el.hasAttribute('data-search')) initSelects(el.parentElement);
}

export function setSelect(el, value) {
  const v = String(value ?? '');
  if (v && ![...el.options].some((o) => o.value === v)) el.add(new Option(v, v));
  if (el.tomselect) { el.tomselect.sync(); el.tomselect.setValue(v, true); } else el.value = v;
}

export async function copyText(text, msg = 'คัดลอกลิงก์แล้ว') {
  try {
    await navigator.clipboard.writeText(text);
    toast('success', msg);
  } catch {
    window.Swal.fire({ title: 'คัดลอกข้อความนี้', input: text.includes('\n') ? 'textarea' : 'text', inputValue: text, confirmButtonText: 'ปิด' });
  }
}

export const empty = (ic, title, sub = '') => `
  <div class="ita-empty">${icon(ic)}<div class="fw-semibold">${e(title)}</div>${sub ? `<div class="small">${e(sub)}</div>` : ''}</div>`;

export const spinner = (text = 'กำลังโหลดข้อมูล...') => `
  <div class="ita-empty"><div class="spinner-border text-primary mb-2" role="status"></div><div>${e(text)}</div></div>`;

// หน้าต่าง modal แบบฟอร์ม : คืน element พร้อม show/hide
export function formModal({ id, title, size = 'modal-lg', body, submitText = 'บันทึก', submitIcon = 'save' }) {
  document.getElementById(id)?.remove();
  document.body.insertAdjacentHTML('beforeend', `
  <div class="modal fade" id="${id}" tabindex="-1" aria-labelledby="${id}Title" aria-hidden="true">
    <div class="modal-dialog ${size} modal-dialog-scrollable"><form class="modal-content" novalidate>
      <div class="modal-header"><h2 class="modal-title h5" id="${id}Title">${e(title)}</h2>
        <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="ปิด"></button></div>
      <div class="modal-body">${body}</div>
      <div class="modal-footer"><button type="button" class="btn btn-light border" data-bs-dismiss="modal">ยกเลิก</button>
        <button type="submit" class="btn btn-primary">${icon(submitIcon)}<span>${e(submitText)}</span></button></div>
    </form></div>
  </div>`);
  const el = document.getElementById(id);
  const bs = new window.bootstrap.Modal(el);
  el.addEventListener('hide.bs.modal', () => { if (el.contains(document.activeElement)) document.activeElement.blur(); });
  refreshIcons();
  return {
    el, form: el.querySelector('form'), submitBtn: el.querySelector('[type="submit"]'),
    q: (sel) => el.querySelector(sel),
    setTitle: (t) => { el.querySelector('.modal-title').textContent = t; },
    show: () => bs.show(), hide: () => bs.hide(),
    onSubmit(fn) {
      const form = el.querySelector('form');
      form.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        if (!form.checkValidity()) { form.classList.add('was-validated'); form.querySelector(':invalid')?.focus(); return; }
        form.classList.remove('was-validated');
        await busy(el.querySelector('[type="submit"]'), () => fn(Object.fromEntries(new FormData(form)), form));
      });
    },
  };
}
