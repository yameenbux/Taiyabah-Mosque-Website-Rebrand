-- 185: count installs and opens LIVE, in the masjid's own database.
--
-- The stores are the authoritative count of downloads, but they are never live:
-- Play lags hours to a day, Apple one to two. OneSignal's subscriber figure is
-- near-live but only covers devices that registered for push. Neither answers
-- the question the trustees actually asked — "how many people have installed the
-- app AND opened it" — in real time.
--
-- So the app itself says so, once a day, to this database. On first launch a
-- device makes a RANDOM anonymous id (a UUID, stored only on that phone) and
-- calls app_seen(); after that it calls again the first time it is opened on a
-- new day. One row per device, updated in place. Querying app_installs then
-- gives a live count of devices that have installed and opened the app, how many
-- are active this week, and a rough country split — within seconds of a launch.
--
-- WHAT IS AND IS NOT STORED. The id is random and generated on the device; it is
-- not an advertising id, not a device serial, not linkable to a person. No name,
-- no IP, no account — the only location is a two-letter country code the edge
-- already knows from the request, which is not personal data. This table holds
-- nothing that identifies anybody, which is why an anonymous count of it is safe
-- where the rest of this database is not.
--
-- The table is DENY-ALL like the rest: the publishable key cannot read or write
-- it. The only doors are the two SECURITY DEFINER functions below — app_seen(),
-- which any app may call to record itself, and app_install_stats(), which only a
-- verified administrator may call to read the figures back. Everyday reporting
-- reads the table directly with the service key, server-side, never the names of
-- anything because there are no names to read.

create table if not exists public.app_installs (
  anon_id     uuid        primary key,
  masjid      uuid        not null references public.masjids(id) on delete cascade,
  platform    text        not null,
  country     text,
  app_version text,
  first_seen  timestamptz not null default now(),
  last_seen   timestamptz not null default now(),
  opens       integer     not null default 1
);

create index if not exists app_installs_masjid_seen_idx
  on public.app_installs (masjid, last_seen);

alter table public.app_installs enable row level security;
-- Deny-all: no policies at all. Only the definer functions below reach it.
revoke all on public.app_installs from anon, authenticated;

-- A device records itself. Called with the publishable key, so it can do exactly
-- one thing and nothing else: upsert its own row. The anonymous id is the whole
-- key, so a second call from the same phone updates rather than duplicates.
create or replace function public.app_seen(
  p_masjid   text,
  p_anon     uuid,
  p_platform text,
  p_version  text default null
) returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $fn$
declare
  v_masjid  uuid := public.masjid_or_sole(p_masjid);
  v_plat    text := lower(coalesce(p_platform, ''));
  v_country text := nullif(upper(coalesce(
                      current_setting('request.headers', true)::json ->> 'cf-ipcountry', '')), '');
begin
  -- Quietly do nothing on anything malformed: this is best-effort telemetry and
  -- must never raise into a caller that is only trying to open the app.
  if v_masjid is null or p_anon is null then return jsonb_build_object('ok', false); end if;
  -- An install is a phone. The web build is the website in an app shell and is
  -- counted there, so only the two native platforms land here.
  if v_plat not in ('ios', 'android') then return jsonb_build_object('ok', false); end if;
  if v_country in ('XX', 'T1', 'ZZ') then v_country := null; end if;

  insert into public.app_installs as a
    (anon_id, masjid, platform, country, app_version, first_seen, last_seen, opens)
  values
    (p_anon, v_masjid, v_plat, v_country, nullif(p_version, ''), now(), now(), 1)
  on conflict (anon_id) do update
    set last_seen    = now(),
        opens        = a.opens + 1,
        platform     = excluded.platform,
        country      = coalesce(excluded.country, a.country),
        app_version  = coalesce(excluded.app_version, a.app_version);

  return jsonb_build_object('ok', true);
end;
$fn$;

revoke execute on function public.app_seen(text, uuid, text, text) from public;
grant  execute on function public.app_seen(text, uuid, text, text) to anon, authenticated;

-- Read the figures back. Count-only and gated to a verified admin, so the office
-- can see installs without a developer and without ever seeing a row. There are
-- no names in this table, but the gate matches every other reporting function.
create or replace function public.app_install_stats(p_masjid text)
returns jsonb
language plpgsql
stable security definer
set search_path to 'public', 'pg_temp'
as $fn$
declare
  v_masjid uuid := public.masjid_or_sole(p_masjid);
  v_out    jsonb;
begin
  if not public.verified_admin() then
    raise exception 'Only an administrator may read install figures'
      using errcode = '42501';
  end if;
  if v_masjid is null then return jsonb_build_object('total', 0); end if;

  select jsonb_build_object(
    'total',      count(*),
    'ios',        count(*) filter (where platform = 'ios'),
    'android',    count(*) filter (where platform = 'android'),
    'active_7d',  count(*) filter (where last_seen  > now() - interval '7 days'),
    'active_30d', count(*) filter (where last_seen  > now() - interval '30 days'),
    'new_7d',     count(*) filter (where first_seen > now() - interval '7 days'),
    'by_country', (
      select coalesce(jsonb_object_agg(country, c), '{}'::jsonb)
      from (
        select coalesce(country, '??') as country, count(*) as c
        from public.app_installs
        where masjid = v_masjid
        group by 1 order by 2 desc limit 25
      ) t)
  )
  into v_out
  from public.app_installs
  where masjid = v_masjid;

  return v_out;
end;
$fn$;

revoke execute on function public.app_install_stats(text) from public;
grant  execute on function public.app_install_stats(text) to anon, authenticated;
