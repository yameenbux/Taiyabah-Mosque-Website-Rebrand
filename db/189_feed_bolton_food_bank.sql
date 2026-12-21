-- 189_feed_bolton_food_bank.sql
--
-- Feed Bolton this Ramadan — a community meals goal funding the Taiyabah Masjid
-- Food Bank. Giving rides the existing Stripe -> stripe-webhook -> donations
-- pipeline under a new fund tag, client_reference_id = 'ramadan_foodbank'.
--
-- Two changes, and the first is load-bearing:
--
--   1. The donations.purpose CHECK learns 'ramadan_foodbank'. record_public_donation()
--      records an UNKNOWN purpose as NULL rather than refusing the money (db/032),
--      so a tag the constraint does not allow would be stored null and never
--      counted. The live total would sit at zero while real gifts arrived. The
--      tag MUST be in the constraint, the webhook's PURPOSES list, and the
--      Worker's FUNDS list, or a gift is silently dropped from the count.
--
--   2. A count-only read for the card. ramadan_foodbank_total() returns the
--      summed PAID pence and that divided by £3 (300p) as whole meals, and
--      nothing else — no donor rows, no names, no references. It is granted to
--      anon because the native app reads it with the publishable key; it is
--      safe to grant because it returns an aggregate the whole congregation is
--      meant to see. p_masjid is optional, resolved by masjid_or_sole() exactly
--      as itikaf_is_open() does (db/187): the native app posts no argument, the
--      web build may post the masjid.
--
-- Smoke-tested rolled back against the live DB before committing (as db/187):
-- the constraint accepts a 'ramadan_foodbank' row, a paid 900p gift reads back
-- as {pence:900, meals:3}, a pending row does not count, and the result carries
-- no donor keys. NOT applied to production here — it goes live with the Ramadan
-- launch, when the card that references the tag ships.

alter table public.donations
  drop constraint if exists donations_purpose_check;

alter table public.donations
  add constraint donations_purpose_check
  check (purpose is null
         or purpose in ('general', 'sadaqah', 'lillah', 'newbuild', 'ramadan_foodbank'));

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
