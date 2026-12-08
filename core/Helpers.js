export const basePath = document.querySelector('meta[name="ita-base-path"]')?.content || '';
export const url = (path) => basePath + path;

export const e = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const num = (n) => Number(n || 0).toLocaleString('th-TH');
export const icon = (name, cls = '') => `<i data-lucide="${name}" class="ic ${cls}" aria-hidden="true"></i>`;

export function sanitizeUrl(u) {
  const s = String(u || '').trim();
  return /^https?:\/\/[^\s<>"']+$/i.test(s) ? s : '';
}

export function formatBytes(bytes) {
  if (!bytes || bytes <= 0) return '-';
  const units = ['B', 'KB', 'MB', 'GB'];
  let i = 0;
  let v = bytes;
  while (v >= 1024 && i < units.length - 1) { v /= 1024; i++; }
  return `${v.toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

export const params = () => Object.fromEntries(new URLSearchParams(location.search));
export function setParams(next) {
  const p = new URLSearchParams(location.search);
  Object.entries(next).forEach(([k, v]) => (v === '' || v == null ? p.delete(k) : p.set(k, v)));
  const qs = p.toString();
  history.replaceState(null, '', location.pathname + (qs ? '?' + qs : ''));
}

export const hasFile = (d) => !!d.fileita;
export const hasLink = (d) => !d.fileita && !!sanitizeUrl(d.filelink);
export const hasEvidence = (d) => hasFile(d) || hasLink(d);

// กันสูตรใน Excel จากค่าที่ขึ้นต้นด้วย = + - @
export function csvCell(v) {
  let s = String(v ?? '').replace(/\r?\n/g, ' ');
  if (/^[=+\-@\t]/.test(s)) s = "'" + s;
  return '"' + s.replace(/"/g, '""') + '"';
}

export function downloadCsv(filename, rows) {
  const blob = new Blob(['﻿' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

export const debounce = (fn, ms = 250) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
