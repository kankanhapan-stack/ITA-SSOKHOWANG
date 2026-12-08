import { mountLayout, pageHeader } from '../../../components/layout.js';
import { refreshIcons, empty } from '../../../components/ui.js';
import { Auth } from '../../../core/Auth.js';
import { e, icon } from '../../../core/Helpers.js';

const { content } = await mountLayout({ active: 'manual', title: 'คู่มือการใช้งานระบบ' });

// [รหัส, ไอคอน, หัวข้อ, สิทธิ์ที่ต้องมี (null = ทุกคน), เนื้อหา]
const SECTIONS = [
  ['public', 'globe', 'สำหรับประชาชน', null, `
    <ol><li>เลือก<strong>ปีงบประมาณ</strong>ที่ต้องการบนแถบสีน้ำเงินด้านบนของหน้าแรก</li>
    <li>ดูช่อง <strong>ความครบถ้วนรายหมวด MOIT</strong> แล้วคลิกหมวดที่สนใจ ระบบจะเลื่อนไปยังเอกสารของหมวดนั้น</li>
    <li>กด <strong>เปิดดู</strong> เพื่ออ่านเอกสาร หรือกดรูปลูกศรลงเพื่อดาวน์โหลด</li>
    <li>ค้นหาเอกสารทุกปีได้จากช่องค้นหาด้านบน (กด <kbd>Ctrl</kbd> + <kbd>K</kbd>)</li></ol>
    <p class="mb-0">หัวข้อที่ขึ้นว่า "รอเอกสาร" คืออยู่ระหว่างรวบรวม ยังไม่มีไฟล์เผยแพร่</p>`],
  ['login', 'log-in', 'การเข้าสู่ระบบ', null, `
    <ul><li>กด <strong>เข้าสู่ระบบเจ้าหน้าที่</strong> มุมขวาบน ใส่ชื่อผู้ใช้และรหัสผ่านที่ได้รับจากผู้ดูแลระบบ</li>
    <li>เปลี่ยนรหัสผ่านได้จากเมนูชื่อผู้ใช้ มุมขวาบน</li>
    <li>ใส่รหัสผิด 5 ครั้ง ต้องรอ 15 นาที ถ้าลืมรหัสผ่านให้ติดต่อผู้ดูแลระบบ</li></ul>`],
  ['ita', 'upload', 'เพิ่มข้อมูลและแนบเอกสาร', ['ita.upload', 'ita.edit'], `
    <ol><li>ไปที่เมนู <strong>จัดการข้อมูลและไฟล์ ITA</strong></li>
    <li>เลือก <strong>ปีงบประมาณ</strong> เช่น 2569 หรือ 2570 (เพิ่มข้อมูลย้อนหลังได้ทุกปี)</li>
    <li>เปิดตัวชี้วัดและหมวด MOIT ที่ต้องการ แล้วกด <strong>แนบเอกสาร</strong> ในหัวข้อนั้น</li>
    <li>ลากไฟล์มาวาง หรือใส่ลิงก์ แล้วกด <strong>บันทึก</strong> เอกสารจะขึ้นหน้าเว็บทันที</li></ol>
    <h3>เคล็ดลับ</h3><ul><li>เลือก <strong>แสดง: เฉพาะที่ยังไม่มีเอกสาร</strong> เพื่อดูว่าเหลือหัวข้อใดบ้าง</li>
    <li>ถ้าต้องการหัวข้อใหม่ กด <strong>เพิ่มหัวข้อ</strong> ที่หมวด MOIT</li>
    <li>ไฟล์ต้องไม่เกิน 50 MB ควรใช้ PDF เพื่อให้เปิดอ่านได้ทุกเครื่อง</li>
    <li>ปุ่มรูปโซ่ใช้คัดลอกลิงก์ถาวรของเอกสาร นำไปใส่ในแบบประเมินได้</li></ul>`],
  ['years', 'calendar-range', 'เพิ่มปีงบประมาณใหม่', ['year.manage'], `
    <ol><li>ไปที่เมนู <strong>จัดการปีงบประมาณ</strong> กด <strong>เพิ่มปีงบประมาณใหม่</strong></li>
    <li>ระบบใส่ปีถัดไปและวันที่ 1 ตุลาคม ถึง 30 กันยายนให้อัตโนมัติ</li>
    <li>เลือกคัดลอกโครงสร้างจากปีก่อน ตัวชี้วัด หมวด MOIT และหัวข้อย่อยจะมาครบ โดยไม่มีไฟล์เก่าติดมา</li>
    <li>เลือก <strong>ยังไม่เผยแพร่</strong> ระหว่างเตรียมข้อมูล เมื่อพร้อมกด <strong>แก้ไข</strong> แล้วเปลี่ยนเป็นเผยแพร่</li></ol>
    <p class="mb-0">หน้าแรกจะแสดงปีงบประมาณปัจจุบันตามวันที่โดยอัตโนมัติ คือเปลี่ยนเป็นปีใหม่เองทุกวันที่ 1 ตุลาคม ถ้าปีนั้นเผยแพร่แล้ว</p>`],
  ['users', 'users', 'จัดการผู้ใช้งาน', ['user.manage', 'rbac.manage'], `
    <ul><li>กด <strong>เพิ่มเจ้าหน้าที่</strong> กำหนดชื่อผู้ใช้ รหัสผ่าน และสิทธิ์</li>
    <li><strong>ผู้ดูแลระบบสูงสุด</strong> ทำได้ทุกอย่าง · <strong>คณะกรรมการ ITA</strong> จัดการเอกสารและปีงบประมาณ · <strong>ผู้รับผิดชอบกลุ่มงาน</strong> แนบและแก้ไขเอกสาร · <strong>ผู้ตรวจสอบ</strong> ดูอย่างเดียว</li>
    <li>เจ้าหน้าที่ย้ายหรือลาออก ให้กดแก้ไขแล้วเลือกระงับการใช้งาน มีผลทันที</li></ul>`],
  ['settings', 'sliders-horizontal', 'ตั้งค่าหน่วยงานและข้อมูลพื้นฐาน', ['user.manage', 'rbac.manage', 'master.manage'], `
    <ul><li><strong>ตั้งค่าหน่วยงาน</strong> เปลี่ยนชื่อหน่วยงาน โลโก้ หัวข้อเว็บไซต์ และลิงก์คู่มือ</li>
    <li><strong>ข้อมูลพื้นฐานหน่วยงาน</strong> เพิ่มรายชื่อกลุ่มงานและตำแหน่งที่ใช้เป็นตัวเลือกในฟอร์ม</li></ul>`],
  ['audit', 'history', 'ประวัติการใช้งานและความปลอดภัย', ['audit.view', 'waf.view'], `
    <ul><li><strong>ประวัติการใช้งาน</strong> บันทึกว่าใครเพิ่ม แก้ไข หรือลบอะไร เมื่อใด</li>
    <li><strong>ความปลอดภัย</strong> แสดงการเข้าสู่ระบบไม่สำเร็จและการเปิดหน้าที่ไม่มีสิทธิ์</li></ul>`],
  ['faq', 'circle-help', 'คำถามที่พบบ่อย', null, `
    <h3 class="mt-0">แนบไฟล์แล้วทำไมคนทั่วไปไม่เห็น</h3><p>ปีงบประมาณนั้นอาจยังไม่เผยแพร่ ตรวจได้ที่เมนูจัดการปีงบประมาณ</p>
    <h3>ลบตัวชี้วัดหรือหมวด MOIT ไม่ได้</h3><p>ต้องลบรายการที่อยู่ข้างในให้หมดก่อน เพื่อป้องกันการลบเอกสารโดยไม่ตั้งใจ</p>
    <h3>อัปโหลดไฟล์ไม่ได้</h3><p class="mb-0">ตรวจชนิดไฟล์ (PDF, Word, Excel, PowerPoint, รูปภาพ, ZIP) และขนาดไม่เกิน 50 MB</p>`],
];

const list = SECTIONS.filter((s) => !s[3] || Auth.can(...s[3]));
content.innerHTML = `${pageHeader('คู่มือการใช้งานระบบ', Auth.check() ? `แสดงหัวข้อตามสิทธิ์ของท่าน (${Auth.user().role_name})` : 'วิธีค้นหาและเปิดดูเอกสาร ITA',
  '<input type="search" class="form-control" id="mq" placeholder="ค้นหาในคู่มือ" aria-label="ค้นหาในคู่มือ" />')}
<div class="ita-manual"><nav class="ita-card ita-manual-toc" aria-label="สารบัญ">${list.map((s) => `<a href="#sec-${s[0]}">${icon(s[1])} ${e(s[2])}</a>`).join('')}</nav>
<div id="secs">${list.map((s) => `<section class="ita-card" id="sec-${s[0]}"><div class="ita-card-header"><h2>${icon(s[1])} ${e(s[2])}</h2></div><div class="ita-card-body">${s[4]}</div></section>`).join('')}<div id="none" hidden>${empty('search-x', 'ไม่พบหัวข้อที่ค้นหา')}</div></div></div>`;
refreshIcons();

document.getElementById('mq').addEventListener('input', (ev) => {
  const q = ev.target.value.trim().toLowerCase();
  let n = 0;
  document.querySelectorAll('#secs section').forEach((s) => { const ok = !q || s.textContent.toLowerCase().includes(q); s.hidden = !ok; n += ok; });
  document.getElementById('none').hidden = n > 0;
});
