import { db, run, isConfigured } from '../core/Database.js';
import { Auth } from '../core/Auth.js';
import { AppConfig } from '../core/AppConfig.js';
import { ThaiDate } from '../core/ThaiDate.js';
import { creditHtml, initCreditGuard } from '../core/LicenseGuard.js';
import { e, icon, url, sanitizeUrl } from '../core/Helpers.js';
import { refreshIcons, toast, empty, formModal } from './ui.js';
import { searchModalHtml, initSmartSearch } from './smart_search_modal.js';
import { bellHtml, initBell } from './notify_bell.js';
import { rpc } from '../core/Database.js';

const ADMIN_MENU = [
  ['admin_ita', 'admin/index.html', 'folder-kanban', 'จัดการข้อมูลและไฟล์ ITA', null],
  ['notify', 'admin/notify.html', 'bell-ring', 'แจ้งเตือนและกำหนดส่ง', null],
  ['years', 'admin/years.html', 'calendar-range', 'จัดการปีงบประมาณ', ['year.manage']],
  ['users', 'admin/users.html', 'users', 'จัดการผู้ใช้งาน', ['user.manage', 'rbac.manage']],
  ['master', 'admin/master_data.html', 'database', 'ข้อมูลพื้นฐานหน่วยงาน', ['master.manage', 'user.manage']],
  ['settings', 'admin/settings.html', 'sliders-horizontal', 'ตั้งค่าหน่วยงาน', ['user.manage', 'rbac.manage']],
  ['audit', 'admin/audit_logs.html', 'history', 'ประวัติการใช้งาน', ['audit.view']],
  ['detect', 'admin/detect_monitor.html', 'shield-check', 'ความปลอดภัย', ['waf.view']],
];

const navLink = (key, active, href, ic, label, extra = '') =>
  `<a href="${e(href)}" class="ita-nav-link ${key === active ? 'active' : ''}"${key === active ? ' aria-current="page"' : ''} ${extra}>${icon(ic)}<span>${e(label)}</span></a>`;

function sidebar(active, manualUrl) {
  const site = sanitizeUrl(AppConfig.get('org_website'));
  return `
<aside class="ita-sidebar" id="itaSidebar" aria-label="เมนูหลัก">
  <div class="ita-sidebar-brand">
    <a href="${url('index.html')}" class="d-flex align-items-center gap-2 text-decoration-none overflow-hidden">
      <img src="${e(AppConfig.orgLogo())}" alt="" class="ita-brand-logo" />
      <span class="overflow-hidden"><span class="ita-brand-title text-truncate d-block">ITA ${e(AppConfig.orgShort())}</span><span class="ita-brand-sub text-truncate d-block">คุณธรรมและความโปร่งใส</span></span>
    </a>
    <button type="button" class="btn btn-sm ita-btn-icon ita-btn-ghost d-lg-none ms-auto" id="sidebarCloseMobile" aria-label="ปิดเมนู">${icon('x')}</button>
  </div>
  <nav class="ita-sidebar-body">
    <div class="ita-nav-section-label">ข้อมูลเปิดเผยสาธารณะ</div>
    ${navLink('home', active, url('index.html'), 'layout-dashboard', 'หน้าแรก ITA')}
    ${navLink('', active, '#', 'search', 'ค้นหาเอกสาร ITA', 'data-ita-open-search="1"')}
    ${manualUrl ? navLink('', active, manualUrl, 'book-open-check', 'คู่มือประเมิน ITA', 'target="_blank" rel="noopener noreferrer"') : ''}
    ${navLink('manual', active, url('manual.html'), 'book-open', 'คู่มือการใช้งานระบบ')}
    ${Auth.check()
    ? `<div class="ita-nav-section-label mt-3">เมนูจัดการข้อมูล</div>` + ADMIN_MENU.filter((m) => !m[4] || Auth.can(...m[4])).map((m) => navLink(m[0], active, url(m[1]), m[2], m[3])).join('')
    : `<div class="ita-nav-section-label mt-3">สำหรับเจ้าหน้าที่</div>` + navLink('login', active, url('ita_login.html'), 'log-in', 'เข้าสู่ระบบเจ้าหน้าที่')}
    ${site ? `<div class="ita-nav-section-label mt-3">ลิงก์หน่วยงาน</div>${navLink('', active, site, 'building-2', 'เว็บไซต์ ' + AppConfig.orgShort(), 'target="_blank" rel="noopener noreferrer"')}` : ''}
  </nav>
  <div class="ita-sidebar-footer">${icon('calendar')}<span>วันนี้ ${e(ThaiDate.short(new Date()))} · ปีงบประมาณ ${ThaiDate.fiscalYear()}</span></div>
</aside>
<div class="ita-sidebar-backdrop" id="itaSidebarBackdrop"></div>`;
}

function navbar() {
  const u = Auth.user();
  return `
<header class="ita-navbar">
  <button type="button" class="btn btn-light border ita-btn-icon" id="itaMenuToggle" aria-label="เปิดหรือปิดแถบเมนู">${icon('panel-left')}</button>
  <button type="button" class="ita-smart-search-trigger" data-ita-open-search="1">${icon('search')}<span class="text-truncate">ค้นหาเอกสาร หัวข้อ หรือหมวด MOIT</span><span class="ita-kbd d-none d-md-inline">Ctrl+K</span></button>
  <div class="ms-auto flex-shrink-0 d-flex gap-2">${u ? `${bellHtml()}
    <div class="dropdown">
      <button class="btn btn-light border dropdown-toggle" type="button" data-bs-toggle="dropdown" aria-expanded="false">${icon('circle-user-round')}<span class="d-none d-sm-inline">${e(u.display || u.username)}</span></button>
      <ul class="dropdown-menu dropdown-menu-end shadow-sm">
        <li class="px-3 py-2 border-bottom mb-1"><div class="fw-semibold">${e(u.fullname || u.display)}</div><div class="text-muted small">${e(u.role_name)}</div></li>
        <li><a class="dropdown-item" href="${url('admin/index.html')}">${icon('folder-kanban')} จัดการข้อมูล ITA</a></li>
        <li><a class="dropdown-item" href="${url('index.html')}">${icon('globe')} ดูหน้าเผยแพร่สาธารณะ</a></li>
        <li><button type="button" class="dropdown-item" data-change-password>${icon('key-round')} เปลี่ยนรหัสผ่าน</button></li>
        <li><hr class="dropdown-divider" /></li>
        <li><button type="button" class="dropdown-item text-danger" data-logout>${icon('log-out')} ออกจากระบบ</button></li>
      </ul>
    </div>` : `<a class="btn btn-primary" href="${url('ita_login.html')}">${icon('log-in')}<span class="d-none d-sm-inline">เข้าสู่ระบบเจ้าหน้าที่</span></a>`}
  </div>
</header>`;
}

function footer(active) {
  const item = (key, href, ic, label) => `<a href="${url(href)}" class="ita-mobile-nav-item ${key === active ? 'active' : ''}">${icon(ic)}<span>${label}</span></a>`;
  return `
<footer class="ita-footer"><div class="row align-items-center gy-3">
  <div class="col-12 col-lg-7">${creditHtml()}</div>
  <div class="col-12 col-lg-5 text-lg-end small text-muted">ระบบประเมินคุณธรรมและความโปร่งใสในการดำเนินงาน (ITA)<br />&copy; ${new Date().getFullYear() + 543} ${e(AppConfig.orgFull())}</div>
</div></footer>
<nav class="ita-mobile-bottom-nav d-lg-none" aria-label="เมนูหลักมือถือ">
  ${item('home', 'index.html', 'layout-dashboard', 'หน้าแรก')}
  ${Auth.check() ? item('admin_ita', 'admin/index.html', 'folder-kanban', 'จัดการ ITA') : ''}
  <button type="button" class="ita-mobile-nav-item" data-ita-open-search="1">${icon('search')}<span>ค้นหา</span></button>
  ${item('manual', 'manual.html', 'book-open', 'คู่มือ')}
  ${Auth.check() ? '' : item('login', 'ita_login.html', 'log-in', 'เข้าสู่ระบบ')}
  <button type="button" class="ita-mobile-nav-item" data-ita-open-drawer="1">${icon('menu')}<span>เมนู</span></button>
</nav>`;
}

function initSidebar() {
  const mobile = () => window.innerWidth < 992;
  const body = document.body.classList;
  document.getElementById('itaMenuToggle').addEventListener('click', () => {
    if (mobile()) body.toggle('sidebar-mobile-open');
    else localStorage.setItem('ita_sidebar_collapsed', body.toggle('sidebar-collapsed') ? '1' : '0');
  });
  const close = () => body.remove('sidebar-mobile-open');
  document.getElementById('sidebarCloseMobile').addEventListener('click', close);
  document.getElementById('itaSidebarBackdrop').addEventListener('click', close);
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') close(); });
  document.querySelector('[data-ita-open-drawer]').addEventListener('click', () => body.toggle('sidebar-mobile-open'));
  if (!mobile() && localStorage.getItem('ita_sidebar_collapsed') === '1') body.add('sidebar-collapsed');
}

function initAccountMenu() {
  document.querySelector('[data-logout]')?.addEventListener('click', async () => { await Auth.logout(); location.href = url('index.html'); });
  document.querySelector('[data-change-password]')?.addEventListener('click', () => {
    const m = formModal({
      id: 'pwModal', title: 'เปลี่ยนรหัสผ่าน', size: '', submitText: 'เปลี่ยนรหัสผ่าน', submitIcon: 'key-round',
      body: `<label class="form-label" for="pwCur">รหัสผ่านปัจจุบัน</label><input class="form-control mb-3" id="pwCur" name="cur" type="password" autocomplete="current-password" required />
        <label class="form-label" for="pwNew">รหัสผ่านใหม่ (อย่างน้อย 8 ตัวอักษร)</label><input class="form-control mb-3" id="pwNew" name="next" type="password" minlength="8" autocomplete="new-password" required />
        <label class="form-label" for="pwNew2">พิมพ์รหัสผ่านใหม่อีกครั้ง</label><input class="form-control" id="pwNew2" name="next2" type="password" minlength="8" autocomplete="new-password" required />`,
    });
    m.onSubmit(async (f) => {
      if (f.next !== f.next2) throw new Error('รหัสผ่านใหม่สองช่องไม่ตรงกัน');
      await Auth.changePassword(f.cur, f.next);
      m.hide();
      toast('success', 'เปลี่ยนรหัสผ่านแล้ว');
    });
    m.show();
  });
}

// ปีที่แสดงเป็นค่าเริ่มต้น : ปีงบประมาณปัจจุบันตามวันที่ ถ้ายังไม่เผยแพร่หรือยังไม่มีตัวชี้วัด ใช้ปีล่าสุดที่มีข้อมูล
export function defaultYear(years, summary) {
  const ready = years.filter((y) => y.status === 'Y' && summary.some((s) => s.year_th === y.year_th && s.kpi_count > 0));
  const now = String(ThaiDate.fiscalYear());
  const past = ready.filter((y) => y.year_th <= now);
  return (ready.find((y) => y.year_th === now) || past[0] || ready[ready.length - 1] || years[0] || { year_th: now }).year_th;
}

// สร้างโครงหน้า (sidebar + navbar + footer) แล้วคืนพื้นที่เนื้อหา
export async function mountLayout({ active, title, requireLogin = false, permissions = null }) {
  if (!isConfigured) { location.replace(url('setup.html')); return new Promise(() => {}); }
  const app = document.getElementById('itaApp');
  try {
    const [, , years, summary] = await Promise.all([
      AppConfig.load(), Auth.load(),
      run(db.from('ita_years').select('*').order('year_th', { ascending: false })),
      rpc('ita_year_summary'),
    ]);
    if (requireLogin && !Auth.check()) {
      location.replace(url('ita_login.html?next=' + encodeURIComponent(location.pathname.split('/').pop() + location.search)));
      return new Promise(() => {});
    }
    const manual = sanitizeUrl(years.find((y) => y.year_th === defaultYear(years, summary))?.manual_url || AppConfig.get('default_manual_url'));
    document.title = `${title} | ITA ${AppConfig.orgShort()}`;
    document.querySelector('link[rel="icon"]').href = AppConfig.orgLogo();
    app.innerHTML = `${sidebar(active, manual)}<div class="ita-main-area">${navbar()}<main class="ita-content-wrapper" id="itaContent"></main>${footer(active)}</div>`;
    document.body.insertAdjacentHTML('beforeend', searchModalHtml(years));
    initSidebar();
    initAccountMenu();
    initSmartSearch();
    initBell(active).catch(() => {});             // ระบบแจ้งเตือนขัดข้องต้องไม่กระทบหน้าเว็บ
    refreshIcons();
    initCreditGuard();
    const content = document.getElementById('itaContent');
    if (permissions && !Auth.can(...permissions)) {
      rpc('ita_log_security', { p_rule: 'ACCESS_DENIED', p_payload: Auth.user().username, p_uri: location.pathname }).catch(() => {});
      content.innerHTML = `<div class="ita-card"><div class="ita-card-body">${empty('lock', 'บัญชีของท่านไม่มีสิทธิ์เข้าหน้านี้', 'หากต้องการใช้งาน กรุณาติดต่อผู้ดูแลระบบ')}</div></div>`;
      refreshIcons();
      return new Promise(() => {});
    }
    return { content, years, summary };
  } catch (err) {
    app.innerHTML = `<div class="container py-5" style="max-width:640px"><div class="ita-card"><div class="ita-card-body">
      ${empty('cloud-off', 'เปิดหน้านี้ไม่ได้ในขณะนี้', err.message)}
      <div class="text-center"><button type="button" class="btn btn-primary" onclick="location.reload()">ลองใหม่</button></div></div></div></div>`;
    refreshIcons();
    throw err;
  }
}

export const pageHeader = (title, sub, actions = '') => `
<div class="ita-page-header"><div><h1>${e(title)}</h1><p>${e(sub)}</p></div><div class="ita-action-group">${actions}</div></div>`;
