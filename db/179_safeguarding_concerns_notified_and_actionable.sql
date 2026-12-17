--  =====================================================================
--  179 - SAFEGUARDING CONCERNS: NOTIFIED, AND ACTIONABLE
--  =====================================================================
--
--  091 built madrasah_concerns and raise_concern(). 092 told the privacy
--  notice about them and gated reading them at madrasah_concerns_list() —
--  verified_admin() only, at two-step. Between the two of them, a concern
--  could be written and could be listed, and that is where it stopped: no
--  screen in this repository ever called madrasah_concerns_list(), and
--  nothing ever told a human a concern existed at all. This file closes
--  both gaps, on the imams'-inbox pattern (131/132):
--
--    - THE ROW NEVER TRAVELS THROUGH pg_net. The trigger posts the new
--      concern's id and nothing else; notify looks up who to tell and what
--      to say from the database, for itself. Same fence as staff_invite and
--      advice_requested rely on, in supabase/functions/notify/index.ts.
--
--    - WHAT_HAPPENED AND THE CHILD ARE NEVER READ BACK BY notify, not even
--      the way advice_requested's answer is. The alert says a reference
--      exists and where to read it; the lead signs in, at two-step, to see
--      what it actually says. Stricter than a grown adult's private
--      question to the imams, because this may be Article 9 data about a
--      child, and because 091 already made a point of never showing even
--      the person who raised it what happened next — an email is not the
--      exception to that.
--
--  AND NOTHING BEFORE THIS FILE COULD MOVE A CONCERN PAST 'new'. The status
--  column and its check constraint have existed since 091; nothing wrote to
--  them. update_concern_status() is the only way in, same gate as reading.

--  ---------------------------------------------------------------------
--  1. WHO TO TELL. service_role only — the recipient of an alert must come
--     out of the database, never out of the request. See the long note on
--     staff_invite's fence in supabase/functions/notify/index.ts.
--  ---------------------------------------------------------------------
create or replace function public.concern_alert_addresses(p_masjid uuid)
returns text[] language sql stable security definer
set search_path = public, pg_temp as $$
  select coalesce(array_agg(distinct lower(btrim(p.email))), '{}'::text[])
    from public.user_roles r
    join public.profiles  p on p.id = r.user_id
   where r.masjid_id = p_masjid
     and r.role = 'safeguarding_lead'::public.app_role
     and p.is_active
     and coalesce(btrim(p.email), '') <> '';
$$;

revoke all on function public.concern_alert_addresses(uuid) from public, anon, authenticated;
grant execute on function public.concern_alert_addresses(uuid) to service_role;

--  ---------------------------------------------------------------------
--  2. WHAT TO SAY. A reference and which masjid, and nothing else — see the
--     note at the head of this file on why this is narrower than
--     advice_for_notify.
--  ---------------------------------------------------------------------
create or replace function public.concern_for_notify(p_id uuid)
returns jsonb language sql stable security definer
set search_path = public, pg_temp as $$
  select jsonb_build_object('reference', c.reference, 'masjid_id', c.masjid_id)
    from public.madrasah_concerns c
   where c.id = p_id;
$$;

revoke all on function public.concern_for_notify(uuid) from public, anon, authenticated;
grant execute on function public.concern_for_notify(uuid) to service_role;

--  ---------------------------------------------------------------------
--  3. THE TRIGGER. Fires once, on the insert raise_concern() already makes.
--  ---------------------------------------------------------------------
create or replace function public.notify_a_concern()
returns trigger language plpgsql security definer
set search_path = public, pg_temp as $$
declare v_url text; v_key text; v_secret text;
begin
  select value into v_url    from public.app_settings
   where masjid_id = new.masjid_id and key = 'notify_url';
  select value into v_key    from public.app_settings
   where masjid_id = new.masjid_id and key = 'notify_key';
  select value into v_secret from public.app_settings
   where masjid_id = new.masjid_id and key = 'notify_secret';

  if v_url is null or v_key is null or v_secret is null then
    insert into public.admin_audit (masjid_id, action, detail)
    values (new.masjid_id, 'notify_not_configured',
            jsonb_build_object('table', TG_TABLE_NAME, 'missing',
              case when v_url is null then 'notify_url'
                   when v_key is null then 'notify_key'
                   else 'notify_secret' end));
    return new;
  end if;

  perform net.http_post(
    url     := v_url,
    body    := jsonb_build_object('kind', 'concern_raised',
                                  'request_id', new.id,
                                  'masjid_id', new.masjid_id),
    headers := jsonb_build_object(
                 'Content-type',    'application/json',
                 'Authorization',   'Bearer ' || v_key,
                 'x-notify-secret', v_secret));
  return new;
end $$;
comment on function public.notify_a_concern() is
  'Posts the id of a new safeguarding concern to the notify function. Deliberately NOT to_jsonb(new) like notify_the_office(): the row may describe a child and has no business sitting in pg_net''s queue.';

drop trigger if exists notify_a_concern_trg on public.madrasah_concerns;
create trigger notify_a_concern_trg
  after insert on public.madrasah_concerns
  for each row execute function public.notify_a_concern();

--  ---------------------------------------------------------------------
--  4. ACTIONING ONE. Two-step administrators only — the same gate
--     madrasah_concerns_list() (092) already reads by.
--
--     seen_by/seen_at are set the FIRST time a concern moves, and never
--     overwritten after — who first opened it is the fact worth keeping,
--     not who most recently touched it.
--  ---------------------------------------------------------------------
create or replace function public.update_concern_status(
  p_id uuid, p_status text, p_outcome_note text default null)
returns jsonb language plpgsql security definer
set search_path = public, pg_temp as $$
declare
  v_masjid uuid := public.current_masjid();
  v_row public.madrasah_concerns;
begin
  if not public.verified_admin() then
    raise exception 'Safeguarding concerns are for administrators who have '
                    'completed two-step.' using errcode = '42501';
  end if;
  if p_status not in ('new','acknowledged','actioned','closed') then
    raise exception 'That is not a status this can be set to.'
      using errcode = '22023';
  end if;

  select * into v_row from public.madrasah_concerns
   where id = p_id and masjid_id = v_masjid;
  if v_row.id is null then
    raise exception 'That concern does not exist.' using errcode = '22023';
  end if;

  update public.madrasah_concerns
     set status       = p_status,
         outcome_note = coalesce(nullif(btrim(p_outcome_note), ''), outcome_note),
         seen_by      = coalesce(seen_by, auth.uid()),
         seen_at      = coalesce(seen_at, now())
   where id = p_id;

  --  THE REFERENCE AND THE STATUS CHANGE, NOT WHAT_HAPPENED. admin_audit is
  --  read by administrators generally; this keeps the same discipline
  --  raise_concern() (091) already holds itself to.
  insert into public.admin_audit (masjid_id, actor, action, detail)
  values (v_masjid, auth.uid(), 'concern_status_changed',
          jsonb_build_object('reference', v_row.reference,
                             'from', v_row.status, 'to', p_status));

  return jsonb_build_object('reference', v_row.reference, 'status', p_status);
end $$;

revoke all on function public.update_concern_status(uuid, text, text) from public, anon;
grant execute on function public.update_concern_status(uuid, text, text) to authenticated;
