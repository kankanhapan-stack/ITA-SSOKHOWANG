import { db, run, BUCKET_ASSETS } from './Database.js';
import { url } from './Helpers.js';

const DEFAULTS = {
  org_name: 'หน่วยงานภาครัฐ', org_short_name: '', org_province: '', org_department: '', org_website: '',
  org_logo_path: '', ita_logo_path: '', default_manual_url: '',
  site_title: 'การประเมินคุณธรรมและความโปร่งใสในการดำเนินงาน (ITA)', site_subtitle: '',
};
let cfg = { ...DEFAULTS };

const publicUrl = (path) => db.storage.from(BUCKET_ASSETS).getPublicUrl(path).data.publicUrl;

export const AppConfig = {
  async load() {
    const rows = await run(db.from('ita_settings').select('setting_key,setting_value'));
    cfg = { ...DEFAULTS, ...Object.fromEntries(rows.map((r) => [r.setting_key, r.setting_value ?? ''])) };
    return cfg;
  },
  get: (k) => cfg[k] ?? '',
  all: () => ({ ...cfg }),
  orgShort: () => cfg.org_short_name || cfg.org_name,
  orgFull: () => [cfg.org_name, cfg.org_province].filter(Boolean).join(' '),
  orgLogo: () => (cfg.org_logo_path ? publicUrl(cfg.org_logo_path) : url('assets/images/org-logo.svg')),
  itaLogo: () => (cfg.ita_logo_path ? publicUrl(cfg.ita_logo_path) : url('assets/images/ita-logo.svg')),
};
