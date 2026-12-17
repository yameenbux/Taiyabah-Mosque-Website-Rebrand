-- ===========================================================================
--  181_a_fee_payment_gets_a_receipt.sql — telling a family money arrived
--
--  Taiyabah Masjid · Bolton Central Islamic Society · Charity 1041569
--  17 December 2026
--
--  THE GAP
--  -------
--  070's header explains why there is exactly one place madrasah fees are
--  ever recorded: record_madrasah_payment(), called from the Bank transfers
--  screen by a person who looked at the statement, the cash tin, or the card
--  terminal slip. That design is sound and nothing here changes it. What it
--  never did is tell the family. A father pays £40, the office types it in,
--  and the only confirmation he ever gets is that his balance is lower next
--  time he asks — which could be weeks.
--
--  WHY THIS IS NOT THE TRIGGER-AND-LOOKUP PATTERN db/179/180 USED
--  -----------------------------------------------------------------
--  concern_raised (179) and the refund-sent functions (180) exist because
--  the account taking the action is NOT necessarily the account that should
--  decide who gets told, or is not an administrator at all — a teacher can
--  raise a concern, and the notify function has to look up who the
--  safeguarding lead is itself, from the database, never from what the
--  caller claims. That is not this. record_madrasah_payment() already
--  requires verified_admin() before it writes a single row. There is nobody
--  else's authority to defer to, so this sends the receipt INLINE, from
--  inside the same function, the same way send_madrasah_fee_reminders() (071)
--  already does — read that function first if this one looks unfamiliar.
--
--  WHAT THE RECEIPT SAYS, AND WHY NOT MORE
--  ----------------------------------------
--  The amount, the date, and the family's own reference. Nothing about which
--  child or which term, for the same reason 071's fee reminder carries
--  neither: a madrasah roll is Article 9 data about a child's religion, email
--  is not a secure channel, and a receipt forwarded round a family's own
--  group chat should not be how that leaks. No sign-in link either — unlike
--  a safeguarding concern or an imam's answer, an amount and a reference are
--  not sensitive enough to be worth making a parent sign in to read them.
--
--  WHO IT GOES TO, AND WHAT IS DELIBERATELY NOT LOGGED
--  -----------------------------------------------------
--  The primary guardian's email, resolved fresh at the moment of sending —
--  the identical lookup send_madrasah_fee_reminders() already uses
--  (`is_primary and email is not null`). Never cached anywhere: not in
--  admin_audit, not in a new column. Copying an address into a log that
--  outlives the guardian record would quietly defeat the retention period,
--  which is the same reasoning 071's header already gives for the reminder
--  log. If nobody has an email on file, the payment is still recorded —
--  recording the money must never depend on whether a receipt can be sent —
--  and nothing is posted; no exception, no retry, no audit row for the
--  non-event of "nobody to email".
--
--  REFUNDS DO NOT GET A RECEIPT. A refund is entered because the office is
--  already talking to the family about it — it is not news the way a payment
--  landing is. Only kind = 'payment' triggers a send.
--
--  Restates record_madrasah_payment() whole, the same call 091 made for
--  may_take_register(): a partial migration of a function this central is
--  harder to read than a complete one.
--
--  Prerequisites: 070 (the function being replaced), notify_url/notify_key/
--  notify_secret already present in app_settings (168, 179, 180 all depend
--  on the same three rows). Idempotent.
-- ===========================================================================

begin;

create or replace function public.record_madrasah_payment(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $fn$
declare
  v_masjid uuid := public.current_masjid();
  v_house  uuid := nullif(p->>'household_id', '')::uuid;
  v_kind   text := coalesce(nullif(btrim(coalesce(p->>'kind', '')), ''), 'payment');
  v_amt    integer;
  v_big    bigint;
  v_row    public.madrasah_payments%rowtype;
  v_ref    text;
  v_name   text;
  v_email  text;
  v_url    text;
  v_secret text;
  v_key    text;
begin
  if not public.verified_admin() then
    raise exception 'Only an administrator who has completed two-step may record money.'
      using errcode = '42501';
  end if;

  select reference, name into v_ref, v_name from public.madrasah_households
   where id = v_house and masjid_id = v_masjid;
  if v_ref is null then
    raise exception 'That payment has to belong to a family. Match it to one first.'
      using errcode = 'no_data_found';
  end if;

  --  Parsed as BIGINT and range-checked here, not cast straight to integer.
  --  `abs(-2147483648)` overflows, so the friendly message below was
  --  unreachable for exactly one input and the office would have seen
  --  "integer out of range" instead.
  begin
    v_big := (p->>'amount_p')::bigint;
  exception when others then
    raise exception 'That amount is not a number of pence.' using errcode = 'check_violation';
  end;
  if v_big is null or v_big = 0 then
    raise exception 'A payment of nothing is not a payment.' using errcode = 'check_violation';
  end if;
  if abs(v_big) > 10000000 then
    raise exception 'That is more than £100,000. Check the amount.'
      using errcode = 'check_violation';
  end if;
  v_amt := v_big::integer;

  --  THE SCREEN SENDS A POSITIVE NUMBER AND SAYS WHICH IT IS. The sign is
  --  applied here, once, so that a refund form which forgets the minus cannot
  --  record money coming IN. The table's own constraint then re-checks it.
  v_amt := case when v_kind = 'refund' then -abs(v_amt) else abs(v_amt) end;

  insert into public.madrasah_payments
    (masjid_id, household_id, kind, method, amount_p, received_on,
     bank_reference, note, recorded_by)
  values (v_masjid, v_house, v_kind,
          coalesce(nullif(btrim(coalesce(p->>'method', '')), ''), 'bank'),
          v_amt,
          coalesce(nullif(p->>'received_on', '')::date, current_date),
          nullif(btrim(coalesce(p->>'bank_reference', '')), ''),
          nullif(btrim(coalesce(p->>'note', '')), ''),
          auth.uid())
  returning * into v_row;

  insert into public.admin_audit (masjid_id, actor, action, detail)
  values (v_masjid, auth.uid(),
          case when v_kind = 'refund' then 'madrasah_refund_recorded'
               else 'madrasah_payment_recorded' end,
          jsonb_build_object('id', v_row.id, 'household', v_ref,
                             'amount_p', v_row.amount_p, 'method', v_row.method));

  --  THE RECEIPT. Payments only, and best-effort: a family with no email on
  --  file, or a masjid that has not set up notify_url yet, still gets its
  --  payment recorded — that already happened, above, and does not unwind.
  if v_kind = 'payment' then
    select value into v_url    from public.app_settings where key = 'notify_url';
    select value into v_secret from public.app_settings where key = 'notify_secret';
    select value into v_key    from public.app_settings where key = 'notify_key';

    select g.email into v_email
      from public.madrasah_guardians g
     where g.household_id = v_house and g.is_primary and g.email is not null;

    if v_url is not null and v_secret is not null and v_email is not null then
      perform net.http_post(
        url     := v_url,
        body    := jsonb_build_object(
                     'kind',        'madrasah_fee_receipt',
                     'email',       v_email,
                     'family',      v_name,
                     'reference',   v_ref,
                     'amount_p',    v_row.amount_p,
                     'received_on', v_row.received_on),
        headers := jsonb_build_object(
                     'content-type',    'application/json',
                     'authorization',   'Bearer ' || coalesce(v_key, ''),
                     'x-notify-secret', v_secret));
    end if;
  end if;

  return jsonb_build_object('id', v_row.id, 'reference', v_ref);
end $fn$;

revoke all     on function public.record_madrasah_payment(jsonb) from public, anon;
grant  execute on function public.record_madrasah_payment(jsonb) to authenticated;

comment on function public.record_madrasah_payment(jsonb) is
  'Records a fee payment or refund against a household and, for a payment with a guardian email on file and notify configured, sends a receipt — family, amount, reference, nothing about a child. Restated whole from 070 to add the receipt; see this file''s header for why it is sent inline rather than by a trigger.';

commit;
