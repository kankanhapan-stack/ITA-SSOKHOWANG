-- ระบบแจ้งเตือนกำหนดส่งเอกสาร : สำหรับฐานข้อมูลที่ติดตั้งไปแล้ว (รันซ้ำได้)
-- ฐานข้อมูลใหม่ไม่ต้องใช้ไฟล์นี้ เพราะรวมอยู่ใน supabase_install.sql แล้ว

-- [columns]
alter table public.ita_moit add column if not exists main_dep text;
alter table public.ita_moit add column if not exists due_date date;
alter table public.ita add column if not exists due_date date;
-- [/columns]

-- [before_item]
create or replace function public.ita_before_item() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- กำหนดส่งแก้ได้เฉพาะผู้จัดการหมวด MOIT ผู้แนบเอกสารเลื่อนกำหนดของตนเองไม่ได้
  if (select auth.uid()) is not null and not public.ita_can('moit.manage') then
    if tg_op = 'INSERT' then new.due_date := null; else new.due_date := old.due_date; end if;
  end if;
  if tg_op = 'UPDATE' and (to_jsonb(new) - array['download_count','due_date']) = (to_jsonb(old) - array['download_count','due_date']) then
    return new;                                   -- นับยอดดาวน์โหลดหรือตั้งกำหนดส่งอย่างเดียว
  end if;
  select m.year into new.year from public.ita_moit m where m.id = new.moit;
  if tg_op = 'INSERT' then
    new.uploaded_by := coalesce(public.ita_current_user_id(), new.uploaded_by);
  else
    new.updated_by := coalesce(public.ita_current_user_id(), new.updated_by);
  end if;
  new.updated_at := now();
  return new;
end $$;
-- [/before_item]

-- [department]
-- เปลี่ยนชื่อกลุ่มงานแล้ว ผู้รับผิดชอบและเจ้าหน้าที่ในกลุ่มงานเปลี่ยนตาม
create or replace function public.ita_after_department() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.ita_kpi set main_dep = new.name where main_dep = old.name;
  update public.ita_moit set main_dep = new.name where main_dep = old.name;
  update public.ita_user set department = new.name where department = old.name;
  return new;
end $$;
drop trigger if exists trg_department_rename on public.ita_departments;
create trigger trg_department_rename after update of name on public.ita_departments
  for each row when (old.name is distinct from new.name) execute function public.ita_after_department();
-- [/department]

-- [due_list]
-- ความครบถ้วนและกำหนดส่งรายหมวด MOIT แยกตามรอบ (ไม่ระบุปี = ปีงบประมาณปัจจุบัน)
-- กำหนดส่งของแต่ละข้อ : กำหนดของข้อนั้นหรือหัวข้อหลักที่ครอบอยู่ ถ้าไม่มีใช้กำหนดของหมวด MOIT
create or replace function public.ita_due_list(p_year text default null)
returns table (year text, moit_id integer, moit text, sort_order integer, dep text, round text, due_date date, need bigint, done bigint)
language sql stable set search_path = '' as $$
  select m.year, m.id, m.moit, m.sort_order,
    coalesce(nullif(trim(m.main_dep), ''), nullif(trim(k.main_dep), ''), 'คณะกรรมการ ITA'),
    h.topic, coalesce(h.due_date, m.due_date), count(*), count(*) filter (where x.ok)
  from public.ita_moit m
  join public.ita_kpi k on k.id = m.kpi
  join public.ita_years y on y.year_th = m.year
  join public.ita i on i.moit = m.id
  cross join lateral (select coalesce(i.fileita, '') <> '' or coalesce(i.filelink, '') <> '' as ok) x
  left join lateral (
    select p.id, p.topic, p.due_date from public.ita p
    where p.moit = m.id and p.due_date is not null and (p.id = i.id or i.sort_code like p.sort_code || '.%')
    order by length(p.sort_code) desc limit 1) h on true
  where (i.heading <> 'Y' or x.ok)
    and case when p_year is null then (now() at time zone 'Asia/Bangkok')::date between y.date_start and y.date_end else m.year = p_year end
  group by m.id, k.main_dep, h.id, h.topic, h.due_date
  order by 7 nulls last, m.sort_order, m.id
$$;
revoke all on function public.ita_due_list(text) from public, anon;
revoke all on function public.ita_after_department() from public, anon, authenticated;
grant execute on function public.ita_due_list(text) to authenticated;
-- [/due_list]

-- [clone]
create or replace function ita_private.clone_structure(p_source text, p_target text, p_items boolean, p_shift boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare k record; m record; v_kpi integer; v_moit integer; v_n integer;
  n_kpi integer := 0; n_moit integer := 0; n_item integer := 0;
  v_diff integer := case when p_shift then p_target::integer - p_source::integer else 0 end;
  v_gap interval := make_interval(years => p_target::integer - p_source::integer);   -- เลื่อนกำหนดส่งตามปี
begin
  if not exists (select 1 from public.ita_years where year_th = p_source) then raise exception 'ไม่พบปีงบประมาณต้นทาง %', p_source; end if;
  if not exists (select 1 from public.ita_years where year_th = p_target) then raise exception 'ไม่พบปีงบประมาณปลายทาง %', p_target; end if;
  if exists (select 1 from public.ita_kpi where year = p_target) then raise exception 'ปีงบประมาณ % มีตัวชี้วัดอยู่แล้ว จึงไม่คัดลอกทับ', p_target; end if;
  perform set_config('ita.skip_audit', 'on', true);
  for k in select * from public.ita_kpi where year = p_source order by sort_order, id loop
    insert into public.ita_kpi (kpi, year, status, main_dep, moit_ref, sort_order)
    values (ita_private.shift_text(k.kpi, v_diff, p_source::integer), p_target, k.status, k.main_dep, k.moit_ref, k.sort_order) returning id into v_kpi;
    n_kpi := n_kpi + 1;
    for m in select * from public.ita_moit where kpi = k.id order by sort_order, id loop
      insert into public.ita_moit (moit, kpi, year, sort_order, main_dep, due_date)
      values (ita_private.shift_text(m.moit, v_diff, p_source::integer), v_kpi, p_target, m.sort_order, m.main_dep, (m.due_date + v_gap)::date) returning id into v_moit;
      n_moit := n_moit + 1;
      if p_items then
        insert into public.ita (sort_ita, sort_code, topic, heading, moit, year, due_date)
        select i.sort_ita, i.sort_code, ita_private.shift_text(i.topic, v_diff, p_source::integer), i.heading, v_moit, p_target, (i.due_date + v_gap)::date
        from public.ita i where i.moit = m.id order by i.id;
        get diagnostics v_n = row_count;
        n_item := n_item + v_n;
      end if;
    end loop;
  end loop;
  perform set_config('ita.skip_audit', 'off', true);
  perform ita_private.write_audit('CLONE', 'ita_years', p_target,
    format('คัดลอกโครงสร้างปี %s ไปปี %s : %s ตัวชี้วัด %s MOIT %s หัวข้อ', p_source, p_target, n_kpi, n_moit, n_item));
  return jsonb_build_object('kpi', n_kpi, 'moit', n_moit, 'items', n_item);
end $$;
-- [/clone]

-- [seed]
-- กำหนดส่งตั้งต้นของปี 2570 (ใส่ครั้งเดียว แก้ได้ที่เมนู แจ้งเตือนและกำหนดส่ง)
-- รอบ 6 เดือน 26 มี.ค. 2570 และรอบ 12 เดือน 30 ก.ค. 2570 ตามเกณฑ์ MOPH ITA 2027
do $$
begin
  if exists (select 1 from public.ita_settings where setting_key = 'notify_days') then return; end if;
  perform set_config('ita.skip_audit', 'on', true);
  update public.ita set due_date = case when topic ~ 'รอบ 12 เดือน' then date '2027-07-30' else date '2027-03-26' end
    where year = '2570' and heading = 'Y' and sort_code in ('1', '2') and topic ~ '^[12]\. รอบ (6|12) เดือน';
  -- MOIT 15 ข้อ 1 : แผนต้องลงนามภายใน 30 พ.ย. 2569
  update public.ita i set due_date = date '2026-11-30' from public.ita_moit m
    where m.id = i.moit and m.year = '2570' and m.moit ~ '^MOIT 15 ' and i.sort_code = '1';
  -- หมวดที่เกณฑ์ไม่ระบุวัน ใช้รอบแรก ยกเว้น MOIT 12 ที่นับกิจกรรมถึง 30 ก.ค. 2570
  update public.ita_moit set due_date = case when moit ~ '^MOIT 12 ' then date '2027-07-30' else date '2027-03-26' end
    where year = '2570' and due_date is null;
  insert into public.ita_settings (setting_key, setting_value) values ('notify_days', '30');
  perform set_config('ita.skip_audit', 'off', true);
end $$;
-- [/seed]

notify pgrst, 'reload schema';
select 'เพิ่มระบบแจ้งเตือนเรียบร้อย' as result, count(*) as rounds, sum(need) as documents from public.ita_due_list('2570');
