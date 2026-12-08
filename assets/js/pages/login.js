import { isConfigured, rpc } from '../../../core/Database.js';
import { Auth } from '../../../core/Auth.js';
import { AppConfig } from '../../../core/AppConfig.js';
import { creditHtml, initCreditGuard } from '../../../core/LicenseGuard.js';
import { e, icon, params, url } from '../../../core/Helpers.js';
import { refreshIcons } from '../../../components/ui.js';

if (!isConfigured) location.replace('setup.html');
const LOCK_KEY = 'ita_login_lock';
const next = params().next || '';
const target = 'admin/' + (/^[a-z_]+\.html(\?[\w=&.%-]*)?$/.test(next) ? next : 'index.html');

await AppConfig.load().catch(() => {});
if (await Auth.load().catch(() => null)) location.replace(target);

document.title = `เข้าสู่ระบบเจ้าหน้าที่ | ITA ${AppConfig.orgShort()}`;
document.getElementById('itaApp').innerHTML = `
<div class="ita-auth">
  <div class="ita-auth-side"><img src="${e(AppConfig.itaLogo())}" alt="ตราสัญลักษณ์ ITA" /><h1>${e(AppConfig.get('site_title'))}</h1><p>${e(AppConfig.orgFull())}</p></div>
  <div class="ita-auth-main"><form class="ita-auth-form" id="frm" novalidate>
    <h2>เข้าสู่ระบบเจ้าหน้าที่</h2><p class="text-muted">สำหรับผู้รับผิดชอบข้อมูล ITA ของหน่วยงาน</p>
    <div class="alert alert-danger py-2" id="msg" role="alert" hidden></div>
    <label class="form-label" for="u">ชื่อผู้ใช้</label><input class="form-control form-control-lg mb-3" id="u" name="u" autocomplete="username" autocapitalize="none" spellcheck="false" required autofocus />
    <label class="form-label" for="p">รหัสผ่าน</label>
    <div class="input-group mb-4"><input class="form-control form-control-lg" id="p" name="p" type="password" autocomplete="current-password" required /><button type="button" class="btn btn-light border" id="eye" aria-label="แสดงหรือซ่อนรหัสผ่าน">${icon('eye')}</button></div>
    <button type="submit" class="btn btn-primary btn-lg w-100">${icon('log-in')}<span>เข้าสู่ระบบ</span></button>
    <a class="btn btn-link w-100 mt-2" href="${url('index.html')}">กลับหน้าแรก</a>
    <p class="form-text text-center mt-3 mb-0">ลืมรหัสผ่าน กรุณาติดต่อผู้ดูแลระบบของหน่วยงาน</p></form></div>
</div>
<footer class="ita-footer"><div>${creditHtml()}</div></footer>`;
refreshIcons();
initCreditGuard();

const $ = (id) => document.getElementById(id);
const show = (t) => { $('msg').textContent = t; $('msg').hidden = !t; };
$('eye').addEventListener('click', () => { $('p').type = $('p').type === 'password' ? 'text' : 'password'; });

$('frm').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const lock = JSON.parse(localStorage.getItem(LOCK_KEY) || '{"n":0,"until":0}');
  if (lock.until > Date.now()) { show(`ใส่รหัสผิดหลายครั้ง กรุณารออีก ${Math.ceil((lock.until - Date.now()) / 60000)} นาที`); return; }
  if (!$('u').value.trim() || !$('p').value) { show('กรุณากรอกชื่อผู้ใช้และรหัสผ่าน'); return; }
  const btn = ev.submitter || $('frm').querySelector('[type="submit"]');
  btn.disabled = true;
  show('');
  try {
    await Auth.login($('u').value, $('p').value);
    localStorage.removeItem(LOCK_KEY);
    location.replace(target);
  } catch (err) {
    show(err.message);
    if (/ไม่ถูกต้อง/.test(err.message)) {
      const n = lock.n + 1;
      localStorage.setItem(LOCK_KEY, JSON.stringify(n >= 5 ? { n: 0, until: Date.now() + 15 * 60000 } : { n, until: 0 }));
      if (n >= 5) { show('ใส่รหัสผิด 5 ครั้ง กรุณารอ 15 นาทีแล้วลองใหม่'); rpc('ita_log_security', { p_rule: 'LOGIN_LOCKED', p_payload: 'ชื่อผู้ใช้: ' + $('u').value.slice(0, 60), p_uri: location.pathname }).catch(() => {}); }
    }
    $('p').select();
    btn.disabled = false;
  }
});
