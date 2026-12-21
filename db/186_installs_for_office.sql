-- 186: installs_for_office() — the live install figures for the admin panel,
-- read the same way usage is.
--
-- 185 added app_install_stats(), gated to a verified AAL2 admin and granted to
-- anon — the shape a screen that signs in with Supabase auth would call. But the
-- trustee admin panel does not sign in to Supabase: it holds its own token and
-- reads everything through the sender Worker, which carries the service key and
-- has already gated the request by the time it asks. Usage works exactly this
-- way — usage_for_office() is granted to service_role and to nothing else, with
-- no second gate inside the function — so the install figures follow it rather
-- than inventing a second pattern. The admin-gated function from 185 had no
-- caller and is dropped here; nothing shipped against it.
--
-- Count-only, no row ever leaves: a total, the platform split, how many are
-- active in the last 7 and 30 days, how many are new this week, and a country
-- breakdown. The table holds nothing that identifies anybody (see db/185), so
-- there is nothing to leak even if this were ungated — but it is service_role
-- only all the same, the same as usage.

drop function if exists public.app_install_stats(text);

create or replace function public.installs_for_office()
returns jsonb
language sql
stable security definer
set search_path to 'public', 'pg_temp'
as $fn$
  with scope as (select public.sole_masjid() as masjid)
  select jsonb_build_object(
    'ok',         true,
    'total',      count(*),
    'ios',        count(*) filter (where platform = 'ios'),
    'android',    count(*) filter (where platform = 'android'),
    'active_7d',  count(*) filter (where last_seen  > now() - interval '7 days'),
    'active_30d', count(*) filter (where last_seen  > now() - interval '30 days'),
    'new_7d',     count(*) filter (where first_seen > now() - interval '7 days'),
    'latest',     max(last_seen),
    'by_country', coalesce((
      select jsonb_agg(jsonb_build_object('country', country, 'n', c) order by c desc)
      from (
        select coalesce(a2.country, '??') as country, count(*) as c
        from public.app_installs a2, scope s2
        where a2.masjid = s2.masjid
        group by 1 order by 2 desc limit 15
      ) q), '[]'::jsonb)
  )
  from public.app_installs a, scope s
  where a.masjid = s.masjid;
$fn$;

revoke all on function public.installs_for_office() from public;
grant execute on function public.installs_for_office() to service_role;
