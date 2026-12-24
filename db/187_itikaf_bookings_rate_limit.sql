-- ===========================================================================
--  187_itikaf_bookings_rate_limit.sql — the one public form left unguarded
--
--  Found during a post-go-live sanity check: of the eleven public write RPCs
--  that create a row from an anonymous submission, ten carry a rate-limit
--  trigger (db/036, db/037) or a bespoke equivalent (hall_bookings,
--  charity_collections). request_itikaf_place() was the eleventh — none.
--
--  Its only existing guard is a same-email, same-season, status='booked'
--  duplicate check inside the function itself. That stops one person
--  double-booking; it says nothing about a hundred different email
--  addresses in a row. iʿtikāf has a hard place cap (itikaf_settings.places)
--  — a flood of fake bookings, varied by email, could exhaust real places or
--  pile up a fake waiting list, exactly the failure db/037's header describes
--  for the forms it fixed.
--
--  Same fix, same function, same shape as every other form:
--  rate_limit_by_contact() (db/037), BEFORE INSERT, keyed on phone + email,
--  so a refusal happens before the row — and before admin_audit and any
--  future notification webhook — ever sees it.
--
--  A NOTE ON WHY THIS IS A STANDALONE MIGRATION AND NOT A FIX TO db/037:
--  itikaf_bookings and request_itikaf_place() have no CREATE migration
--  anywhere in this repository's db/ folder or supabase/ folder — they exist
--  in production with no committed origin. This migration does not attempt
--  to reconstruct or restate that history; it only adds the one trigger this
--  table was missing, matching the live schema as found. The missing origin
--  migration is a separate, pre-existing gap worth someone's attention, not
--  something to paper over here by inventing one.
-- ===========================================================================

begin;

drop trigger if exists itikaf_bookings_rate_limit_trg on public.itikaf_bookings;
create trigger itikaf_bookings_rate_limit_trg
  before insert on public.itikaf_bookings for each row
  execute function public.rate_limit_by_contact(
    'phone', 'email', 'submitted_at', '3');

commit;
