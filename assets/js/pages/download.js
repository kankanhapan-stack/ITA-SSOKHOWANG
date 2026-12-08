import { isConfigured, rpc } from '../../../core/Database.js';
import { FileUploader } from '../../../core/FileUploader.js';
import { e, params, sanitizeUrl } from '../../../core/Helpers.js';
import { refreshIcons, empty } from '../../../components/ui.js';
import { creditHtml } from '../../../core/LicenseGuard.js';

// ลิงก์ถาวรของเอกสาร : download.html?id=เลขที่  (ใส่ &mode=download เพื่อบันทึกไฟล์)
const app = document.getElementById('itaApp');
const fail = (title, sub) => {
  app.innerHTML = `<div class="container py-5" style="max-width:620px"><div class="ita-card"><div class="ita-card-body">${empty('file-x', title, sub)}<div class="text-center"><a class="btn btn-primary" href="index.html">กลับหน้าแรก</a></div></div></div></div><footer class="ita-footer"><div>${creditHtml()}</div></footer>`;
  refreshIcons();
};

if (!isConfigured) location.replace('setup.html');
else {
  try {
    const id = parseInt(params().id, 10);
    const [doc] = id > 0 ? await rpc('ita_open_document', { p_id: id }) : [];
    if (!doc) fail('ไม่พบเอกสาร', 'เอกสารอาจถูกลบ หรือยังไม่เปิดเผยแพร่ต่อสาธารณะ');
    else if (doc.fileita) {
      const save = params().mode === 'download';
      const href = await FileUploader.signedUrl(doc.fileita, save ? doc.filename : undefined);
      document.title = doc.filename || 'เอกสาร ITA';
      location.replace(href);
      if (save) {
        app.innerHTML = `<div class="container py-5" style="max-width:620px"><div class="ita-card"><div class="ita-card-body">${empty('download', 'กำลังดาวน์โหลดเอกสาร', doc.filename)}<div class="text-center"><a class="btn btn-primary" href="${e(href)}">ดาวน์โหลดอีกครั้ง</a></div></div></div></div>`;
        refreshIcons();
      }
    } else if (sanitizeUrl(doc.filelink)) location.replace(sanitizeUrl(doc.filelink));
    else fail('หัวข้อนี้ยังไม่มีเอกสาร', doc.topic);
  } catch (err) {
    fail('เปิดเอกสารไม่ได้', err.message);
  }
}
