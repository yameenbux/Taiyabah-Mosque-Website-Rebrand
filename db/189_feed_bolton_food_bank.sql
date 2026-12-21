-- 189_feed_bolton_food_bank.sql
--
-- Feed Bolton this Ramadan — a community meals goal funding the Taiyabah Masjid
-- Food Bank. Giving rides the existing Stripe -> stripe-webhook -> donations
-- pipeline under a new fund tag, client_reference_id = 'ramadan_foodbank'.
--
-- The tag must pass FOUR gates or a real gift is dropped from the count. Three
-- live outside this file (the webhook's PURPOSES list, the Worker's route, the
-- native/web cards); the two the database owns are both widened here, and BOTH
-- are load-bearing:
--
--   1. record_public_donation() — the function the webhook actually calls — has
--      its OWN hard-coded purpose allow-list and NULLs anything outside it
--      (logging a 'donation_unknown_purpose' audit row). This runs BEFORE the
--      insert, so without widening it a Feed Bolton gift is stored with
--      purpose = NULL and the live total sits at zero forever while real money
--      arrives. Widening only the CHECK does nothing about this: the money is
--      already null by the time the CHECK is evaluated. The function is
--      re-created below with 'ramadan_foodbank' added to its list; every other
--      line is the live 9-arg definition verbatim (db/152 + db/167), so an
--      unknown purpose is still nulled and nothing else changes.
--
--   2. donations.purpose CHECK — now that the function KEEPS the purpose, the
--      column constraint has to allow it, or the insert fails. Widened to
--      include 'ramadan_foodbank'.
--
--   (The card-machine and cash paths — db/153, db/154 — carry the same
--    hard-coded list, but Feed Bolton is app-donations-only, so they are not on
--    its live path and are left untouched. If the Food Bank ever takes a gift
--    by terminal or cash, those lists would need the same widening.)
--
-- Then the card's read: ramadan_foodbank_total() returns the summed PAID pence
-- and that divided by £3 (300p) as whole meals, and nothing else — no donor
-- rows, no names. Granted to anon (the app reads it with the publishable key);
-- safe because it returns an aggregate the congregation is meant to see.
-- p_masjid is optional, resolved by masjid_or_sole() as itikaf_is_open() does.
--
-- Smoke-tested rolled back against the live DB THROUGH record_public_donation
-- (not a raw INSERT, which was the first draft's blind spot): a
-- 'ramadan_foodbank' gift keeps its purpose and reads back {pence:900,meals:3};
-- an unknown purpose is still nulled; a pending row does not count; the result
-- carries no donor keys. NOT applied to production here — it goes live with the
-- Ramadan launch, when the card that references the tag ships.

alter table public.donations
  drop constraint if exists donations_purpose_check;

alter table public.donations
  add constraint donations_purpose_check
  check (purpose is null
         or purpose in ('general', 'sadaqah', 'lillah', 'newbuild', 'ramadan_foodbank'));

-- The live 9-arg record_public_donation (db/152, overload fixed in db/167),
-- re-created verbatim save for 'ramadan_foodbank' added to the purpose list.
create or replace function public.record_public_donation(
  p_masjid text, p_session_id text, p_amount_p integer, p_purpose text,
  p_gift_aid boolean, p_name text, p_address text, p_postcode text,
  p_subscription_id text default null)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_masjid  uuid;
  v_ga      boolean := coalesce(p_gift_aid, false);
  v_purpose text := lower(nullif(btrim(coalesce(p_purpose, '')), ''));
  v_sub     text := nullif(btrim(coalesce(p_subscription_id, '')), '');
  v_ref     text;
  v_id      uuid;
begin
  if p_session_id is null or btrim(p_session_id) = '' then
    raise exception 'A donation must carry the Stripe session it came from';
  end if;
  v_masjid := public.masjid_id_for(p_masjid);

  select id, reference into v_id, v_ref
    from public.donations
   where stripe_session_id = p_session_id and masjid_id = v_masjid;
  if found then
    return jsonb_build_object('reference', v_ref, 'status', 'paid',
                              'gift_aid', v_ga, 'already_recorded', true);
  end if;

  if v_purpose is not null and v_purpose not in
       ('general', 'sadaqah', 'lillah', 'newbuild', 'ramadan_foodbank') then
    insert into public.admin_audit (masjid_id, action, detail)
    values (v_masjid, 'donation_unknown_purpose',
            jsonb_build_object('session', p_session_id, 'purpose', p_purpose));
    v_purpose := null;
  end if;

  v_ref := 'DN-' || to_char(now(),'YY') || '-' ||
           lpad(nextval('public.donation_reference_seq')::text, 4, '0');

  insert into public.donations
    (masjid_id, reference, amount_p, status, stripe_session_id, paid_at, purpose,
     gift_aid, declaration_version, declared_at,
     donor_name, donor_address, donor_postcode, stripe_subscription_id, source)
  values
    (v_masjid, v_ref, p_amount_p, 'paid', p_session_id, now(), v_purpose, v_ga,
     case when v_ga then public.gift_aid_declaration_version() end,
     case when v_ga then now() end,
     case when v_ga then nullif(btrim(p_name), '') end,
     case when v_ga then nullif(btrim(p_address), '') end,
     case when v_ga then upper(nullif(btrim(p_postcode), '')) end,
     v_sub, 'online');

  insert into public.admin_audit (masjid_id, action, detail)
  values (v_masjid, 'donation_paid', jsonb_build_object(
            'reference', v_ref, 'amount_pence', p_amount_p,
            'purpose', v_purpose, 'gift_aid', v_ga, 'subscription', v_sub,
            'declaration_version',
              case when v_ga then public.gift_aid_declaration_version() end));

  if v_ga and (nullif(btrim(coalesce(p_postcode,'')), '') is null
            or nullif(btrim(coalesce(p_name,'')), '') is null) then
    insert into public.admin_audit (masjid_id, action, detail)
    values (v_masjid, 'gift_aid_incomplete', jsonb_build_object(
              'reference', v_ref,
              'has_name', nullif(btrim(coalesce(p_name,'')), '') is not null,
              'has_postcode', nullif(btrim(coalesce(p_postcode,'')), '') is not null));
  end if;

  return jsonb_build_object('reference', v_ref, 'status', 'paid',
                            'gift_aid', v_ga, 'purpose', v_purpose,
                            'subscription', v_sub, 'already_recorded', false);
end;
$function$;

create or replace function public.ramadan_foodbank_total(p_masjid text default null)
returns jsonb
language sql
security definer
set search_path = public, pg_temp
as $fn$
  with scope as (select public.masjid_or_sole(p_masjid) as masjid),
  s as (
    select coalesce(sum(d.amount_p), 0)::bigint as pence
    from public.donations d, scope
    where d.masjid_id = scope.masjid
      and d.purpose   = 'ramadan_foodbank'
      and d.status    = 'paid'
  )
  select jsonb_build_object('pence', s.pence, 'meals', (s.pence / 300)::int)
  from s;
$fn$;

revoke all on function public.ramadan_foodbank_total(text) from public;
grant execute on function public.ramadan_foodbank_total(text)
  to anon, authenticated, service_role;

comment on function public.ramadan_foodbank_total(text) is
  'Count-only live total for the Feed Bolton card: summed PAID ramadan_foodbank '
  'pence and whole meals at £3 each. Aggregate only — no donor data. db/189.';
