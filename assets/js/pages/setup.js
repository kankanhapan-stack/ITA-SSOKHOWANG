import { isConfigured } from '../../../core/Database.js';
import { creditHtml, initCreditGuard } from '../../../core/LicenseGuard.js';
import { e, icon } from '../../../core/Helpers.js';
import { refreshIcons, toast, copyText, busy } from '../../../components/ui.js';

// หน้านี้แสดงเมื่อยังไม่ได้ตั้งค่า config/config.js เท่านั้น
if (isConfigured) location.replace('index.html');

document.getElementById('itaApp').innerHTML = `
<div class="container py-4 py-lg-5" style="max-width:860px">
  <div class="d-flex align-items-center gap-3 mb-4"><img src="assets/images/ita-logo.svg" alt="" width="84" /><div><h1 class="h3 mb-1">ติดตั้งระบบ ITA</h1><p class="text-muted mb-0">เชื่อมเว็บไซต์กับฐานข้อมูล Supabase ใช้เวลาประมาณ 10 นาที</p></div></div>
  <div class="ita-card"><div class="ita-card-body p-4"><ol class="ita-steps">
    <li><h3>สร้างโปรเจกต์ Supabase</h3><p class="mb-0">สมัครฟรีที่ <a href="https://supabase.com/dashboard" target="_blank" rel="noopener">supabase.com</a> กด New project เลือก Region: Southeast Asia (Singapore)</p></li>
    <li><h3>ติดตั้งฐานข้อมูล</h3><p>กดปุ่มคัดลอก แล้วไปที่ Supabase เมนู SQL Editor วางคำสั่ง กด Run</p><button type="button" class="btn btn-primary" id="copySql">${icon('copy')}<span>คัดลอกคำสั่งติดตั้งทั้งหมด</span></button></li>
    <li><h3>สร้างผู้ดูแลระบบคนแรก</h3><p class="mb-0">ใน SQL Editor เปิดหน้าใหม่ วางคำสั่งนี้ <strong>แก้เป็นชื่อผู้ใช้และรหัสผ่านของท่านเอง</strong> แล้วกด Run</p>
      <code class="ita-code">select public.ita_install_admin('ชื่อผู้ใช้อังกฤษ', 'รหัสผ่านของท่าน', 'ชื่อ-สกุล');</code></li>
    <li><h3>เชื่อมเว็บไซต์กับฐานข้อมูล</h3><p>จาก Supabase เมนู Project Settings คัดลอก Project URL และ Publishable key (หรือ anon key) มาใส่ <strong>ห้ามใช้ secret key หรือ service_role key</strong></p>
      <form id="frm" novalidate><label class="form-label" for="u">Project URL</label><input class="form-control mb-2" id="u" type="url" placeholder="https://xxxxxxxx.supabase.co" autocomplete="off" />
      <label class="form-label" for="k">Publishable key / anon key</label><input class="form-control mb-3" id="k" placeholder="sb_publishable_..." autocomplete="off" />
      <button type="submit" class="btn btn-primary">${icon('plug-zap')}<span>ทดสอบการเชื่อมต่อ</span></button></form><div id="out" class="mt-3"></div></li>
  </ol></div></div>
</div><footer class="ita-footer"><div>${creditHtml()}</div></footer>`;
refreshIcons();
initCreditGuard();

const $ = (id) => document.getElementById(id);
$('copySql').addEventListener('click', (ev) => busy(ev.currentTarget, async () => {
  const res = await fetch('database/supabase_install.sql');
  if (!res.ok) throw new Error('ไม่พบไฟล์ database/supabase_install.sql');
  await copyText(await res.text(), 'คัดลอกแล้ว นำไปวางใน SQL Editor');
}));

// กันการใส่ secret key : ถ้าอยู่ในไฟล์หน้าเว็บ ใครก็อ่านได้และแก้ฐานข้อมูลได้ทั้งหมด
function isSecretKey(key) {
  if (/^sb_secret_/.test(key)) return true;
  try { return JSON.parse(atob(key.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).role === 'service_role'; } catch { return false; }
}

$('frm').addEventListener('submit', (ev) => {
  ev.preventDefault();
  busy(ev.submitter, async () => {
    const u = $('u').value.trim().replace(/\/+$/, '');
    const k = $('k').value.trim();
    $('out').innerHTML = '';
    if (!/^https:\/\/[a-z0-9.-]+$/i.test(u) || k.length < 20) throw new Error('กรุณาใส่ Project URL และ key ให้ครบ');
    if (isSecretKey(k)) { $('k').value = ''; throw new Error('นี่คือ secret key ห้ามใช้บนเว็บไซต์ กรุณาใช้ publishable key หรือ anon key'); }
    const { data, error } = await window.supabase.createClient(u, k, { auth: { persistSession: false } }).rpc('ita_year_summary');
    if (error) throw new Error(/schema cache|not find/i.test(error.message) ? 'เชื่อมต่อได้ แต่ยังไม่ได้ติดตั้งฐานข้อมูล (ทำขั้นที่ 2 ก่อน)' : 'เชื่อมต่อไม่ได้: ' + error.message);
    const code = `export const SUPABASE_URL = '${u}';\nexport const SUPABASE_KEY = '${k}';\n`;
    $('out').innerHTML = `<div class="alert alert-success">เชื่อมต่อสำเร็จ พบข้อมูล ${data.length} ปีงบประมาณ ขั้นสุดท้าย: นำข้อความนี้ไปแทนที่เนื้อหาทั้งหมดในไฟล์ <strong>config/config.js</strong> บน GitHub แล้วกด Commit</div>
      <code class="ita-code">${e(code)}</code><button type="button" class="btn btn-primary" id="copyCfg">${icon('copy')}<span>คัดลอก</span></button>`;
    $('copyCfg').addEventListener('click', () => copyText(code, 'คัดลอกแล้ว'));
    toast('success', 'เชื่อมต่อสำเร็จ');
  });
});
