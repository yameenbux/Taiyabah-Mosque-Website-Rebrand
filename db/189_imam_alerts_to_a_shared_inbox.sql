/* =============================================================================
   Imam question alerts — an address the masjid owns, not a person's own
   Bolton Central Islamic Society · 25 December 2026

   WHY. advice_alert_addresses() read the imam's own sign-in email, which
   meant "a question has arrived" went only to a person's personal inbox —
   and when that landed in that inbox's spam folder, nobody else had any way
   to know a question was sitting unanswered. The masjid asked for these to
   go to noreply@taiyabahmosque.co.uk instead: a mailbox the masjid itself
   holds, that more than one person can check.

   DELIBERATELY NOT A CHANGE TO THE IMAM'S ACCOUNT. The obvious shortcut was
   updating profiles.email for the imam's row — it is not taken, because that
   field is also auth.users.email, the sign-in identity. Changing it would
   have changed what that person types in to sign in and where Supabase sends
   MFA/recovery mail, for a request that was only ever about where ONE
   notification type goes. app_settings.advice_alert_email is a masjid-level
   override instead: it only ever changes the recipient of this one alert,
   and a masjid that sets nothing still gets the old behaviour, every active
   imam's own email.
   ============================================================================= */
create or replace function public.advice_alert_addresses(p_masjid uuid)
returns text[] language plpgsql stable security definer
set search_path = public, pg_temp as $$
declare v_override text;
begin
  select value into v_override from public.app_settings
   where masjid_id = p_masjid and key = 'advice_alert_email';

  if v_override is not null and btrim(v_override) <> '' then
    return coalesce((
      select array_agg(distinct lower(btrim(x)))
        from unnest(string_to_array(v_override, ',')) x
       where btrim(x) <> ''), '{}'::text[]);
  end if;

  return coalesce((
    select array_agg(distinct lower(btrim(p.email)))
      from public.user_roles r
      join public.profiles  p on p.id = r.user_id
     where r.masjid_id = p_masjid
       and r.role = 'imam'::public.app_role
       and p.is_active
       and coalesce(btrim(p.email), '') <> ''), '{}'::text[]);
end $$;
revoke all on function public.advice_alert_addresses(uuid) from public, anon, authenticated;
grant execute on function public.advice_alert_addresses(uuid) to service_role;
comment on function public.advice_alert_addresses(uuid) is
  'Who is told a new question has arrived. app_settings.advice_alert_email overrides the imam-profile lookup when set, comma-separated for more than one address — for a masjid that wants these at a shared inbox rather than a person''s own account. Unset, every active imam''s own sign-in email, as before.';

insert into public.app_settings (masjid_id, key, value)
values ('f1a55e9e-2215-4831-b9b9-c257e9b1fe0e', 'advice_alert_email', 'noreply@taiyabahmosque.co.uk')
on conflict (masjid_id, key) do update set value = excluded.value;

/*  db/132's own proof (lines 1069-1074) runs against sole_masjid() — the real,
    live Taiyabah record — and two of its lines no longer hold now that a
    masjid can have an override: '10c the imam's own address is found' and
    '10d a suspended imam is not alerted' both assumed advice_alert_addresses()
    always reads the imam's profile. Re-reading them there as evidence that
    the override is broken would be the mistake, not the override, so the
    proof is replaced here with one that is honest about there being two
    paths now. Run by hand; it is not wired into any CI job. */
do $$
declare
  IMAM uuid := 'aaaaaaaa-0000-4000-8000-000000000002';
  v_m uuid; out text := E'\n';
begin
  v_m := public.sole_masjid();

  insert into auth.users (id,email) values (IMAM,'imam.throwaway2@example.test')
    on conflict (id) do nothing;
  insert into public.profiles (id,full_name,email,is_active)
    values (IMAM,'Throwaway Imam Two','imam.throwaway2@example.test',true)
    on conflict (id) do update set is_active=true;
  insert into public.user_roles (user_id,masjid_id,role) values (IMAM,v_m,'imam')
    on conflict do nothing;

  out := out || '1a with the override set, it wins over every imam = ' ||
    (public.advice_alert_addresses(v_m) = array['noreply@taiyabahmosque.co.uk']) || '  want t' || E'\n';

  update public.profiles set is_active=false where id=IMAM;
  out := out || '1b the override still answers even with no imam active = ' ||
    (public.advice_alert_addresses(v_m) = array['noreply@taiyabahmosque.co.uk']) || '  want t' || E'\n';
  update public.profiles set is_active=true where id=IMAM;

  delete from public.app_settings where masjid_id=v_m and key='advice_alert_email';
  out := out || '1c override removed, the imam-profile fallback still works = ' ||
    ('imam.throwaway2@example.test' = any(public.advice_alert_addresses(v_m))) || '  want t' || E'\n';
  update public.profiles set is_active=false where id=IMAM;
  out := out || '1d and a suspended imam still drops out of that fallback = ' ||
    (not ('imam.throwaway2@example.test' = any(public.advice_alert_addresses(v_m)))) || '  want t' || E'\n';

  insert into public.app_settings (masjid_id, key, value)
  values (v_m, 'advice_alert_email', 'noreply@taiyabahmosque.co.uk')
  on conflict (masjid_id, key) do update set value = excluded.value;

  delete from public.user_roles where user_id=IMAM;
  delete from public.profiles where id=IMAM;
  delete from auth.users where id=IMAM;

  raise exception 'PROOF 189 %', out;
end $$;
