-- ===========================================================================
--  180_mark_a_refund_as_sent.sql — clearing "refund due" once it is
--
--  Taiyabah Masjid · Bolton Central Islamic Society · Charity 1041569
--  17 December 2026
--
--  WHAT WAS MISSING
--  -----------------
--  Two paths already mark money as owed back:
--    - mark_deposit_paid() (017), on a clash — somebody paid for a hall date
--      somebody else already holds — sets deposit_status = 'refund_due'.
--    - cancel_paid_booking() (017) does the same when the masjid cancels a
--      paid hall booking.
--    - mark_nikah_fee_paid() (018) does the equivalent for a nikāḥ fee paid
--      against a request already declined or withdrawn.
--
--  All three say, in their own comments, that a human sends the money back —
--  in Stripe, where that audit trail belongs — and the portal shows "REFUND
--  DUE" until they do. Nothing was ever built to say "I've sent it". The
--  badge, and the Refund due tab, could only ever grow — there is no admin
--  gap bigger than a flag nobody can clear once it is true.
--
--  WHAT THIS ADDS
--  ---------------
--  mark_hall_refund_sent(reference)   — hall_bookings.deposit_status
--  mark_nikah_refund_sent(reference)  — nikah_requests.fee_status
--
--  Both: verified administrator only, both refuse unless the row is actually
--  'refund_due' (so a slip of the UI can't silently relabel a paid or
--  unpaid row as refunded), both move it to 'refunded', and both write to
--  admin_audit with who did it and which reference. Neither moves money —
--  that still happens in Stripe, by a person. This only lets the record
--  catch up with what that person already did.
--
--  Prerequisites: 011 (verified_admin), 017, 018. Idempotent.
-- ===========================================================================

begin;

create or replace function public.mark_hall_refund_sent(
  p_reference text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare b public.hall_bookings%rowtype;
begin
  if not public.verified_admin() then
    raise exception 'Only a verified administrator may mark a refund as sent';
  end if;

  select * into b from public.hall_bookings where reference = p_reference;
  if not found then
    raise exception 'No booking with reference %', p_reference;
  end if;
  if b.deposit_status <> 'refund_due' then
    raise exception 'That booking is not waiting on a refund (deposit_status = %)', b.deposit_status;
  end if;

  update public.hall_bookings
     set deposit_status = 'refunded'
   where id = b.id;

  insert into public.admin_audit (actor, action, detail)
  values (auth.uid(), 'hall_refund_marked_sent',
          jsonb_build_object('reference', b.reference, 'date', b.booking_date));

  return jsonb_build_object('reference', b.reference, 'deposit_status', 'refunded');
end;
$$;

revoke all     on function public.mark_hall_refund_sent(text) from public, anon;
grant  execute on function public.mark_hall_refund_sent(text) to authenticated;

comment on function public.mark_hall_refund_sent(text) is
  'Clears a hall deposit''s refund_due flag once the office has actually sent the money back in Stripe. Requires a verified administrator and that the row is currently refund_due. Does not move money.';


create or replace function public.mark_nikah_refund_sent(
  p_reference text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare r public.nikah_requests%rowtype;
begin
  if not public.verified_admin() then
    raise exception 'Only a verified administrator may mark a refund as sent';
  end if;

  select * into r from public.nikah_requests where reference = p_reference;
  if not found then
    raise exception 'No nikāḥ request with reference %', p_reference;
  end if;
  if r.fee_status <> 'refund_due' then
    raise exception 'That request is not waiting on a refund (fee_status = %)', r.fee_status;
  end if;

  update public.nikah_requests
     set fee_status = 'refunded'
   where id = r.id;

  insert into public.admin_audit (actor, action, detail)
  values (auth.uid(), 'nikah_fee_refund_marked_sent',
          jsonb_build_object('reference', r.reference, 'date', r.preferred_date));

  return jsonb_build_object('reference', r.reference, 'fee_status', 'refunded');
end;
$$;

revoke all     on function public.mark_nikah_refund_sent(text) from public, anon;
grant  execute on function public.mark_nikah_refund_sent(text) to authenticated;

comment on function public.mark_nikah_refund_sent(text) is
  'Clears a nikāḥ fee''s refund_due flag once the office has actually sent the money back in Stripe. Requires a verified administrator and that the row is currently refund_due. Does not move money.';

commit;
