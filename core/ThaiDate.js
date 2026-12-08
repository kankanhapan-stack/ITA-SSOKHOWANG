const FULL = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
const SHORT = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];

function parse(v) {
  if (!v) return null;
  if (v instanceof Date) return v;
  const s = String(v);
  const d = /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(s + 'T00:00:00') : new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
}

export const ThaiDate = {
  full: (v) => { const d = parse(v); return d ? `${d.getDate()} ${FULL[d.getMonth()]} ${d.getFullYear() + 543}` : '-'; },
  short: (v) => { const d = parse(v); return d ? `${d.getDate()} ${SHORT[d.getMonth()]} ${d.getFullYear() + 543}` : '-'; },
  dateTime: (v) => {
    const d = parse(v);
    return d ? `${ThaiDate.short(d)} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')} น.` : '-';
  },
  // ปีงบประมาณเริ่ม 1 ตุลาคม : เดือน 10-12 นับเป็นปีงบประมาณถัดไป
  fiscalYear: (v = new Date()) => { const d = parse(v); return d.getFullYear() + 543 + (d.getMonth() >= 9 ? 1 : 0); },
  fiscalRange: (yearTh) => ({ start: `${yearTh - 544}-10-01`, end: `${yearTh - 543}-09-30` }),
};
