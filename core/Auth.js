import { db, rpc } from './Database.js';

const LOGIN_DOMAIN = '@staff.ita.local';   // ต้องตรงกับ ita_private.login_email ในฐานข้อมูล
let me = null;

export const Auth = {
  // โหลดผู้ใช้ที่ล็อกอินอยู่ (ถ้ามี) พร้อมรายการสิทธิ์
  async load() {
    const { data } = await db.auth.getSession();
    me = null;
    if (data.session) {
      try { me = await rpc('ita_me'); } catch { me = null; }
    }
    return me;
  },
  user: () => me,
  check: () => !!me,
  can: (...keys) => !!me && keys.some((k) => me.permissions.includes(k)),
  isSuper: () => me?.role_code === 'super_admin',

  async login(username, password) {
    const email = username.includes('@') ? username.trim() : username.trim().toLowerCase() + LOGIN_DOMAIN;
    const { error } = await db.auth.signInWithPassword({ email, password });
    if (error) {
      if (error.status === 429) throw new Error('ลองเข้าสู่ระบบบ่อยเกินไป กรุณารอสักครู่');
      if (error.status === 400 || /invalid/i.test(error.message)) {
        rpc('ita_log_security', { p_rule: 'LOGIN_FAILED', p_payload: 'ชื่อผู้ใช้: ' + username.slice(0, 60), p_uri: location.pathname }).catch(() => {});
        throw new Error('ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง');
      }
      throw new Error('เข้าสู่ระบบไม่ได้: ' + error.message);
    }
    if (!(await this.load())) {
      await db.auth.signOut();
      throw new Error('บัญชีนี้ถูกระงับหรือยังไม่ได้รับสิทธิ์ใช้งาน');
    }
    await rpc('ita_log_event', { p_action: 'LOGIN' }).catch(() => {});
    return me;
  },
  async logout() {
    await rpc('ita_log_event', { p_action: 'LOGOUT' }).catch(() => {});
    await db.auth.signOut({ scope: 'local' });
    me = null;
  },
  async changePassword(current, next) {
    const { data } = await db.auth.getUser();
    const { error: bad } = await db.auth.signInWithPassword({ email: data.user.email, password: current });
    if (bad) throw new Error('รหัสผ่านปัจจุบันไม่ถูกต้อง');
    const { error } = await db.auth.updateUser({ password: next });
    if (error) throw new Error('เปลี่ยนรหัสผ่านไม่สำเร็จ: ' + error.message);
  },
};
