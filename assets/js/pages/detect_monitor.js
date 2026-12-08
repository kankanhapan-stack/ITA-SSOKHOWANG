import { mountLayout, pageHeader } from '../../../components/layout.js';
import { refreshIcons, empty } from '../../../components/ui.js';
import { db, run } from '../../../core/Database.js';
import { ThaiDate } from '../../../core/ThaiDate.js';
import { e, num, icon } from '../../../core/Helpers.js';

const { content } = await mountLayout({ active: 'detect', title: 'ความปลอดภัย', requireLogin: true, permissions: ['waf.view'] });
const RULE = { LOGIN_FAILED: 'เข้าสู่ระบบไม่สำเร็จ', LOGIN_LOCKED: 'ลองรหัสผ่านผิดหลายครั้ง', ACCESS_DENIED: 'เปิดหน้าที่ไม่มีสิทธิ์', SUSPICIOUS_INPUT: 'ข้อมูลน่าสงสัย' };
const SEV = { HIGH: 'danger', MEDIUM: 'warning', LOW: 'muted' };

try {
  const rows = await run(db.from('ita_waf_logs').select('*').order('id', { ascending: false }).limit(200));
  const recent = rows.filter((r) => Date.now() - new Date(r.created_at) < 864e5);
  const card = (label, val, ic, tone) => `<div class="col-12 col-sm-4"><div class="ita-stat-card"><span class="ita-stat-icon ${tone}">${icon(ic)}</span><div><div class="ita-stat-label">${label}</div><div class="ita-stat-value">${num(val)}</div></div></div></div>`;
  content.innerHTML = `${pageHeader('ความปลอดภัย', 'เหตุการณ์ที่ควรเฝ้าระวัง เช่น การเข้าสู่ระบบไม่สำเร็จ')}
  <div class="row g-3 mb-4">${card('เหตุการณ์ใน 24 ชั่วโมง', recent.length, 'activity', 'primary')}${card('เข้าสู่ระบบไม่สำเร็จใน 24 ชั่วโมง', recent.filter((r) => /^LOGIN/.test(r.rule_triggered)).length, 'key-round', 'navy')}${card('จำนวน IP ที่เกี่ยวข้อง', new Set(recent.map((r) => r.ip_address)).size, 'globe', 'info')}</div>
  <div class="ita-card"><div class="ita-card-header"><h2>${icon('shield-check')} เหตุการณ์ล่าสุด (ไม่เกิน 200 รายการ)</h2></div><div class="ita-card-body">
  ${rows.length ? `<div class="ita-table-container"><table class="table ita-table align-middle"><thead><tr><th>วันเวลา</th><th>เหตุการณ์</th><th>รายละเอียด</th><th>หน้า</th><th>IP</th></tr></thead><tbody>${rows.map((r) => `<tr><td class="text-nowrap">${e(ThaiDate.dateTime(r.created_at))}</td><td><span class="badge badge-soft-${SEV[r.severity] || 'muted'}">${e(RULE[r.rule_triggered] || r.rule_triggered)}</span></td><td>${e(r.payload_snippet || '-')}</td><td class="small text-muted">${e(r.request_uri || '-')}</td><td class="text-nowrap">${e(r.ip_address)}</td></tr>`).join('')}</tbody></table></div>` : empty('shield-check', 'ยังไม่พบเหตุการณ์ผิดปกติ')}</div></div>`;
} catch (err) {
  content.innerHTML = `<div class="alert alert-danger">${e(err.message)}</div>`;
}
refreshIcons();
