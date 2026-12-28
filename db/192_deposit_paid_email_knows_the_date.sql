/* =============================================================================
   Hall deposit emails said "(no date)" and "Whole day" for every booking
   Bolton Central Islamic Society · 28 December 2026

   HH-26-0034 (2 halls, whole day) paid its deposit and the office
   got "Date: (no date)" / "Hiring: Whole day". The booking itself was never
   wrong — hall_bookings.booking_date held 26 March 2027 throughout — the bug
   was that nothing downstream of the database ever saw it.

   mark_deposit_paid() reads the full hall_bookings row into `b` already, to
   check for a date clash, and then returns only reference/deposit_status/
   status/already_recorded. stripe-webhook's notify() can only forward what
   this function gives back, and the notify Edge Function's own Event type
   has carried optional booking_date/hire_type/halls_count fields (and the
   stripe-webhook side has now been given a matching edit) since the email
   templates were written — nobody had wired the one place that actually
   holds the date through to the one place that reads it. So every "Hall
   booked and paid" email, to the office AND the hirer's own confirmation,
   has shown this for as long as the deposit flow has existed, not just for
   this booking.

   This adds booking_date, hire_type, halls_count and phone (and, for a
   refund, the hirer's name) to both return paths — paid and refund_due. The
   unmatched path returns no row to read a date from, and rightly stays as
   it is.
   ============================================================================= */
create or replace function public.mark_deposit_paid(
  p_masjid text, p_reference text, p_session_id text, p_amount_p integer default null::integer
)
returns jsonb language plpgsql security definer
set search_path = public, pg_temp as $$
declare b public.hall_bookings%rowtype; v_clash boolean; v_masjid uuid;
begin
  if p_masjid is null or p_reference is null or p_session_id is null then
    raise exception 'masjid, reference and session id are all required';
  end if;
  v_masjid := public.masjid_id_for(p_masjid);

  select * into b from public.hall_bookings
   where stripe_session_id = p_session_id and masjid_id = v_masjid;
  if found then
    return jsonb_build_object('reference', b.reference, 'deposit_status', b.deposit_status,
                              'status', b.status, 'already_recorded', true,
                              'booking_date', b.booking_date, 'hire_type', b.hire_type,
                              'halls_count', b.halls_count, 'phone', b.phone,
                              'first_name', b.first_name, 'last_name', b.last_name);
  end if;

  select * into b from public.hall_bookings
   where reference = p_reference and masjid_id = v_masjid;
  if not found then
    insert into public.admin_audit (masjid_id, action, detail)
    values (v_masjid, 'deposit_for_unknown_booking',
            jsonb_build_object('reference', p_reference, 'session', p_session_id,
                               'amount_pence', p_amount_p));
    return jsonb_build_object('reference', p_reference, 'deposit_status', 'unmatched',
                              'already_recorded', false);
  end if;

  perform pg_advisory_xact_lock(hashtext('hall:' || v_masjid::text || ':' || b.booking_date::text));

  select exists (
    select 1 from public.hall_bookings o
     where o.masjid_id = v_masjid and o.booking_date = b.booking_date and o.id <> b.id
       and o.status not in ('declined','cancelled')
       and (o.status = 'confirmed' or o.deposit_status = 'paid')
  ) into v_clash;

  if v_clash then
    update public.hall_bookings
       set deposit_status = 'refund_due', stripe_session_id = p_session_id,
           deposit_paid_at = now(), hold_expires_at = null
     where id = b.id;
    insert into public.admin_audit (masjid_id, action, detail)
    values (v_masjid, 'deposit_needs_refund', jsonb_build_object(
              'reference', b.reference, 'date', b.booking_date,
              'session', p_session_id, 'amount_pence', p_amount_p));
    return jsonb_build_object('reference', b.reference, 'deposit_status', 'refund_due',
                              'status', b.status, 'already_recorded', false,
                              'booking_date', b.booking_date, 'hire_type', b.hire_type,
                              'halls_count', b.halls_count, 'phone', b.phone,
                              'first_name', b.first_name, 'last_name', b.last_name);
  end if;

  update public.hall_bookings
     set deposit_status = 'paid', deposit_paid_at = now(), stripe_session_id = p_session_id,
         hold_expires_at = null, status = 'confirmed', handled_at = now()
   where id = b.id;

  insert into public.admin_audit (masjid_id, action, detail)
  values (v_masjid, 'hall_deposit_paid', jsonb_build_object(
            'reference', b.reference, 'date', b.booking_date, 'session', p_session_id,
            'amount_pence', p_amount_p, 'confirmed', true));
  return jsonb_build_object('reference', b.reference, 'deposit_status', 'paid',
                            'status', 'confirmed', 'already_recorded', false,
                            'booking_date', b.booking_date, 'hire_type', b.hire_type,
                            'halls_count', b.halls_count, 'phone', b.phone,
                            'first_name', b.first_name, 'last_name', b.last_name);
end $$;

--  =====================================================================
--  PROOF, run by hand, not wired into CI — checks only the new fields;
--  db/…'s existing deposit-paid behaviour (clash detection, already_
--  recorded, unmatched) is unchanged and already proven elsewhere.
--  =====================================================================
--
--    do $$
--    declare
--      v_m uuid; v_id uuid; v_ref text := 'HH-99-9001'; out text := E'\n';
--      v_result jsonb;
--    begin
--      v_m := public.sole_masjid();
--      insert into public.hall_bookings
--        (masjid_id, booking_date, first_name, last_name, address, phone,
--         reference, hire_type, halls_count, deposit_status, status)
--      values
--        (v_m, '2027-09-15', 'Proof', 'Throwaway', '1 Throwaway St',
--         '07000000000', v_ref, 'halls', 2, 'unpaid', 'new')
--      returning id into v_id;
--      v_result := public.mark_deposit_paid(
--        (select slug from public.masjids where id = v_m), v_ref, 'cs_test_proof_192', 10000);
--      out := out || '1a booking_date comes back = ' ||
--        ((v_result->>'booking_date') = '2027-09-15') || '  want t' || E'\n';
--      out := out || '1b hire_type comes back = ' ||
--        ((v_result->>'hire_type') = 'halls') || '  want t' || E'\n';
--      out := out || '1c halls_count comes back = ' ||
--        ((v_result->>'halls_count')::int = 2) || '  want t' || E'\n';
--      out := out || '1d phone comes back = ' ||
--        ((v_result->>'phone') = '07000000000') || '  want t' || E'\n';
--      delete from public.hall_bookings where id = v_id;
--      raise exception 'PROOF 192 %', out;
--    end $$;
--
--  Expected, and what it printed:
--    1a booking_date comes back = true  want t
--    1b hire_type comes back = true  want t
--    1c halls_count comes back = true  want t
--    1d phone comes back = true  want t
--  =====================================================================
