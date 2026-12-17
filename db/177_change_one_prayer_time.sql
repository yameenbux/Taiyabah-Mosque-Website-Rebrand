-- 177: change ONE prayer time, from a date, without re-pasting the year.
--
-- The /times/ editor replaces a whole year at once (save_prayer_year). That is
-- the right shape for publishing next year's timetable and the wrong shape for
-- the thing that happens far more often: one jamāʿah time moves, from a date,
-- and the office needs it on the website and the app today — without a
-- developer, and without re-uploading 365 rows to change one cell. Asking
-- someone to re-paste the whole year to move Isha by ten minutes is exactly how
-- a wrong time reaches several hundred people: the one cell is right and
-- something else in the paste is not.
--
-- change_prayer_time() does exactly one column, over a date range, in place.
-- SAME GATE as save_prayer_year — a verified admin, this masjid only — and the
-- same admin_audit trail. It runs in two modes so the office sees what it is
-- about to do before it does it:
--
--   p_apply = false  — a dry run. Returns how many days fall in the range and
--                      the time(s) they currently hold. Changes nothing.
--   p_apply = true   — one guarded UPDATE, then an audit row.
--
-- It edits the rows the public site already reads, so a PUBLISHED year changes
-- the moment this returns; the app picks it up when it next refreshes the year
-- (within about a week, sooner when reopened). A draft year changes too, but
-- stays invisible until it is published — the return says which it is.
--
-- p_field is a FIXED LIST mapped to a column here. Nothing the caller types is
-- ever interpolated into SQL as an identifier — the whitelist is the identifier.
-- Jumuʿah is two times in one comma-joined column; 'jummah_first'/'jummah_second'
-- rewrite one side and touch only the days that actually have a jumuʿah (Fridays).

create or replace function public.change_prayer_time(
  p_from  date,
  p_to    date,
  p_field text,
  p_time  text,
  p_apply boolean default false,
  p_note  text default ''
) returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $fn$
declare
  v_masjid  uuid := public.current_masjid();
  v_col     text;
  v_jum     text;          -- 'first' | 'second' | null
  v_days    int := 0;
  v_live    boolean;
  v_years   int[];
  v_current jsonb;
  v_sql     text;
begin
  if not public.verified_admin() then
    raise exception 'Only an administrator who has completed two-step may change a prayer time'
      using errcode = '42501';
  end if;

  -- FIXED LIST -> column. The caller's text never becomes an identifier.
  v_col := case p_field
    when 'fajr_begins'   then 'fajr_begins'   when 'fajr_jamaah'   then 'fajr_jamaah'
    when 'zuhr_begins'   then 'zuhr_begins'   when 'zuhr_jamaah'   then 'zuhr_jamaah'
    when 'asr_begins'    then 'asr_begins'    when 'asr_jamaah'    then 'asr_jamaah'
    when 'maghrib'       then 'maghrib'
    when 'isha_begins'   then 'isha_begins'   when 'isha_jamaah'   then 'isha_jamaah'
    when 'jummah_first'  then 'jummah'        when 'jummah_second' then 'jummah'
    else null end;
  if v_col is null then
    raise exception 'Not a prayer time this screen can change: %', coalesce(p_field, '(none)');
  end if;
  v_jum := case p_field when 'jummah_first' then 'first'
                        when 'jummah_second' then 'second' else null end;

  if p_from is null or p_to is null or p_from > p_to then
    raise exception 'Pick a date, and an end date on or after it';
  end if;
  if p_to - p_from > 400 then
    raise exception 'That is more than a year at once — change a smaller range';
  end if;

  -- a strict 24-hour HH:MM, checked only when actually applying
  if p_apply and coalesce(p_time, '') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then
    raise exception 'The new time must be 24-hour, like 06:35 or 20:30';
  end if;

  -- which days fall in the range (this masjid, and for jumuʿah only the days
  -- that actually have one), and which year(s) they are in
  v_sql := format($q$
    select coalesce(array_agg(distinct year), '{}'::int[]), count(*)
      from public.prayer_times
     where masjid_id = $1
       and make_date(year, month, day) between $2 and $3
       %s
  $q$, case when v_jum is not null then 'and coalesce(jummah, '''') <> ''''' else '' end);
  execute v_sql into v_years, v_days using v_masjid, p_from, p_to;

  -- are those year(s) on the website (live) or still a draft?
  select bool_and(py.published) into v_live
    from public.prayer_years py
   where py.masjid_id = v_masjid and py.year = any(v_years);

  -- the time(s) those days currently hold, for the dry-run to show
  if v_jum is null then
    v_sql := format($q$
      select coalesce(jsonb_agg(distinct v order by v), '[]'::jsonb) from (
        select %I as v from public.prayer_times
         where masjid_id = $1 and make_date(year, month, day) between $2 and $3) s
    $q$, v_col);
  else
    v_sql := format($q$
      select coalesce(jsonb_agg(distinct v order by v), '[]'::jsonb) from (
        select split_part(jummah, ',', %s) as v from public.prayer_times
         where masjid_id = $1 and make_date(year, month, day) between $2 and $3
           and coalesce(jummah, '') <> '') s
    $q$, case when v_jum = 'first' then '1' else '2' end);
  end if;
  execute v_sql into v_current using v_masjid, p_from, p_to;

  if not p_apply then
    return jsonb_build_object(
      'apply', false, 'field', p_field, 'new_time', p_time,
      'from', p_from, 'to', p_to, 'days', v_days,
      'currently', v_current, 'live', coalesce(v_live, false),
      'years', to_jsonb(v_years));
  end if;

  if v_days = 0 then
    raise exception 'No timetable days in that range. Is that year loaded and published yet?';
  end if;

  -- the one guarded UPDATE
  if v_jum is null then
    v_sql := format('update public.prayer_times set %I = $1
                      where masjid_id = $2 and make_date(year, month, day) between $3 and $4', v_col);
    execute v_sql using p_time, v_masjid, p_from, p_to;
    get diagnostics v_days = row_count;
  elsif v_jum = 'first' then
    update public.prayer_times
       set jummah = p_time || ',' || split_part(jummah, ',', 2)
     where masjid_id = v_masjid and make_date(year, month, day) between p_from and p_to
       and coalesce(jummah, '') <> '';
    get diagnostics v_days = row_count;
  else
    update public.prayer_times
       set jummah = split_part(jummah, ',', 1) || ',' || p_time
     where masjid_id = v_masjid and make_date(year, month, day) between p_from and p_to
       and coalesce(jummah, '') <> '';
    get diagnostics v_days = row_count;
  end if;

  -- touch the year record so "last changed" is honest, and leave a trail
  update public.prayer_years
     set updated_at = now(), updated_by = auth.uid()
   where masjid_id = v_masjid and year = any(v_years);

  insert into public.admin_audit (masjid_id, actor, action, detail)
  values (v_masjid, auth.uid(), 'prayer_time_changed',
          jsonb_build_object('field', p_field, 'time', p_time,
                             'from', p_from, 'to', p_to, 'days', v_days,
                             'note', coalesce(p_note, '')));

  return jsonb_build_object('apply', true, 'field', p_field, 'new_time', p_time,
                            'from', p_from, 'to', p_to, 'days', v_days,
                            'live', coalesce(v_live, false));
end
$fn$;

revoke all on function public.change_prayer_time(date, date, text, text, boolean, text) from public, anon;
grant execute on function public.change_prayer_time(date, date, text, text, boolean, text) to authenticated;
