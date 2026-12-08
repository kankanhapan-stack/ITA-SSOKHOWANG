// เรียงลำดับตามหมายเลขข้อ เช่น 1 < 1.1 < 1.10 < 2 (กติกาเดียวกับระบบเดิม)
const normalize = (raw) => {
  const s = String(raw ?? '').trim().replace(/\.+$/, '');
  return /^\d+(\.\d+)*$/.test(s) ? s.split('.').map((p) => String(parseInt(p, 10))).join('.') : '';
};

const fromTopic = (topic) => {
  const m = String(topic ?? '').trimStart().match(/^(\d+(?:\.\d+)*)(?:[.)\s]|$|(?=[^\d.]))/);
  return m ? normalize(m[1]) : '';
};

const tuple = (code) => (code ? code.split('.').map(Number) : []);

function compareTuples(a, b) {
  for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) return a[i] - b[i];
  return a.length - b.length;
}

const moitTuple = (title) => {
  const m = String(title ?? '').match(/MOIT\s*(\d+(?:\.\d+)?)/i);
  return tuple(m ? m[1] : fromTopic(title));
};

const kpiTuple = (k) => {
  const m = String(k.kpi ?? '').match(/(?:ตัวชี้วัด(?:ที่)?\s*|KPI\s*)(\d+(?:\.\d+)?)/i);
  return tuple(m ? m[1] : fromTopic(k.kpi));
};

const byOrderThen = (getTuple) => (a, b) => {
  const oa = a.sort_order || 0;
  const ob = b.sort_order || 0;
  if (oa > 0 && ob > 0 && oa !== ob) return oa - ob;
  if (oa > 0 !== ob > 0) return oa > 0 ? -1 : 1;
  const ta = getTuple(a);
  const tb = getTuple(b);
  if (ta.length && tb.length) return compareTuples(ta, tb) || a.id - b.id;
  return a.id - b.id;
};

export const NaturalSorter = {
  normalize,
  resolveCode(row) {
    return normalize(row.sort_code) || fromTopic(row.topic) || (Number(row.sort_ita) > 0 ? normalize(String(Number(row.sort_ita))) : '');
  },
  // ตัดเลขข้อที่ซ้ำอยู่หน้าชื่อหัวข้อออกเวลาแสดงผล เช่น "01.1 มีบันทึก..." -> "มีบันทึก..."
  displayTopic(row) {
    const t = String(row.topic ?? '').trim();
    const code = this.resolveCode(row);
    const m = t.match(/^(\d+(?:\.\d+)*)[.)]?\s*(.*)$/s);
    return code && m && normalize(m[1]) === code && m[2] ? m[2] : t;
  },
  depth(row) { const c = this.resolveCode(row); return c ? c.split('.').length : 1; },
  moitBadge(title, fallback = '') {
    const m = String(title ?? '').match(/MOIT\s*(\d+(?:\.\d+)?)/i);
    return m ? `MOIT ${m[1]}` : fallback ? `MOIT ${fallback}` : 'MOIT';
  },
  // ชื่อหมวดโดยไม่มีคำว่า MOIT xx นำหน้า
  moitName(title) { return String(title ?? '').trim().replace(/^MOIT\s*\d+(?:\.\d+)?\s*/i, '') || String(title ?? ''); },
  kpiNumber(k) { return kpiTuple(k).join('.'); },
  sortKpis: (list) => [...list].sort(byOrderThen(kpiTuple)),
  sortMoits: (list) => [...list].sort(byOrderThen((m) => moitTuple(m.moit))),
  sortItems(list) {
    return [...list].sort((a, b) => {
      const ta = tuple(this.resolveCode(a));
      const tb = tuple(this.resolveCode(b));
      if (ta.length && tb.length) return compareTuples(ta, tb) || a.id - b.id;
      if (ta.length || tb.length) return ta.length ? -1 : 1;
      return Number(a.sort_ita) - Number(b.sort_ita) || a.id - b.id;
    });
  },
};
