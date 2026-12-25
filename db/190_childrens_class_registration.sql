-- ===========================================================================
--  190_childrens_class_registration.sql — a parent registering a child for a
--  children's class (the Deeni Children's Programme: boys' and girls' groups)
--
--  The app shows the class as an event and a parent registers in-app; this is
--  where what they typed goes. It follows the CURRENT shape of the site's other
--  "public submits, office reads" tables — vacancy_applications (db/176) is the
--  closest, and this is written against its live shape, not an older one.
--
--  *** THIS HOLDS A CHILD'S SPECIAL-CATEGORY (HEALTH) DATA. ***
--  Allergies and disabilities are Article 9 data, about a minor. Three things
--  follow, and they are constraints here, not intentions:
--
--   1. CONSENT IS THE LAWFUL BASIS. A row cannot exist without the parental
--      consent tick (see cc_consent_required). No careless upstream code can
--      create one.
--   2. THE DATA NEVER LEAVES THE PORTAL. There is deliberately NO
--      notify_the_office() trigger on this table — unlike vacancy/charity/
--      courses — because notify_the_office() POSTs the whole NEW row at the
--      notify webhook, which renders it into an email/push. A child's allergies
--      and address must not travel that way. The office learns of a new
--      registration by opening the Children's classes screen (and a count-only
--      nudge can be added later if wanted — count only, never the record).
--   3. ERRORS NAME NO FIELD VALUES. Every raise below is a fixed sentence, so a
--      validation failure cannot echo a child's name, address or health note
--      into the HTTP response, the Postgres log, or a transcript.
--
--  WHAT EACH FIELD IS FOR (Article 5(1)(c) — every field needs a reason):
--    programme                 which class+group: deeni-boys or deeni-girls.
--                              Fixed by CHECK to the groups the app offers, so
--                              this can never hold a registration for a class
--                              that was never advertised. (If more children's
--                              classes appear, promote this to a small
--                              child_classes registry table — a new migration,
--                              on purpose — rather than widening the CHECK by
--                              habit. See courses/course_registrations for the
--                              registry shape.)
--    child_name, child_age     who is being registered. age bounded to a sane
--                              child range so a typo cannot store 211.
--    home_address              kept because the masjid asked for it on the
--                              current form; the one field here that is a
--                              choice, not a need — flagged for the DPO.
--    allergies / disabilities  the safety information the class needs. Each a
--    (+ _detail)               yes/no plus free text only when yes.
--    emergency_name,           the single responsible adult to reach on the
--    emergency_relationship,   day, exactly as the current form collects. The
--    emergency_phone,          consenting adult.
--    emergency_email
--    comments                  anything else the parent wants to say.
--    consent, consented_at     the lawful basis (see above).
--
--  ADMIN ONLY, never hall_office. This is children's data; the committee's
--  administrators read it and no one else.
--
--  Prerequisites: 011 (verified_admin), 140 (current_masjid, masjid_or_sole),
--  037 (rate_limit_by_contact), 171 (masjids_to_purge), and admin_audit.
--  Idempotent — safe to run twice.
--
--  *** STANDING RULE: re-run 011_require_two_step.sql after this. ***
-- ===========================================================================

begin;

do $$
begin
  if to_regprocedure('public.verified_admin()') is null then
    raise exception 'public.verified_admin() does not exist. Run 011_require_two_step.sql first.';
  end if;
  if to_regclass('public.admin_audit') is null then
    raise exception 'public.admin_audit does not exist. Run the earlier migrations first.';
  end if;
  if to_regprocedure('public.rate_limit_by_contact()') is null then
    raise exception 'public.rate_limit_by_contact() does not exist. Run 037_rate_limit_every_public_form.sql first.';
  end if;
  if to_regprocedure('public.masjid_or_sole(text)') is null
     or to_regprocedure('public.current_masjid()') is null
     or to_regprocedure('public.masjids_to_purge()') is null then
    raise exception 'The multi-masjid helpers do not exist. Run the masjid-platform migrations first.';
  end if;
end $$;


-- ---------------------------------------------------------------------------
--  1. The table
-- ---------------------------------------------------------------------------
create table if not exists public.child_class_registrations (
  id                       uuid primary key default gen_random_uuid(),
  masjid_id                uuid        not null references public.masjids(id),
  reference                text        not null unique,

  programme                text        not null,

  child_name               text        not null,
  child_age                int         not null,
  home_address             text        not null,

  allergies                boolean     not null default false,
  allergies_detail         text,
  disabilities             boolean     not null default false,
  disabilities_detail      text,

  emergency_name           text        not null,
  emergency_relationship   text        not null,
  emergency_phone          text        not null,
  emergency_email          text,

  comments                 text,

  consent                  boolean     not null,
  consented_at             timestamptz not null default now(),

  -- The office's own working state. Nothing the parent sees.
  status                   text        not null default 'registered',
  note                     text,

  created_at               timestamptz not null default now()
);

do $$
begin
  --  THE TWO GROUPS, AND ONLY THOSE TWO. Matched to what the app offers.
  if not exists (select 1 from pg_constraint where conname = 'cc_programme_known') then
    alter table public.child_class_registrations add constraint cc_programme_known
      check (programme in ('deeni-boys', 'deeni-girls'));
  end if;

  if not exists (select 1 from pg_constraint where conname = 'cc_status_known') then
    alter table public.child_class_registrations add constraint cc_status_known
      check (status in ('registered', 'withdrawn'));
  end if;

  --  A sane child age. The programme is 6–11; the bound is wider so an honest
  --  edge case is not refused, but a typo (211, 0) is.
  if not exists (select 1 from pg_constraint where conname = 'cc_age_sane') then
    alter table public.child_class_registrations add constraint cc_age_sane
      check (child_age between 3 and 17);
  end if;

  --  CONSENT IS THE LAWFUL BASIS, SO A ROW WITHOUT IT IS NOT LAWFUL TO HOLD.
  --  Not "the form has a tick box" — the row cannot exist without the tick.
  if not exists (select 1 from pg_constraint where conname = 'cc_consent_required') then
    alter table public.child_class_registrations add constraint cc_consent_required
      check (consent is true);
  end if;

  --  Detail only belongs with a yes. Keeps a stray allergy note from sitting
  --  on a row that says "no allergies", which would read as a contradiction to
  --  whoever runs the class.
  if not exists (select 1 from pg_constraint where conname = 'cc_detail_needs_yes') then
    alter table public.child_class_registrations add constraint cc_detail_needs_yes
      check ((allergies    or allergies_detail    is null)
         and (disabilities or disabilities_detail is null));
  end if;
end $$;

create index if not exists cc_created_idx   on public.child_class_registrations (created_at desc);
create index if not exists cc_programme_idx on public.child_class_registrations (programme);
create index if not exists cc_status_idx    on public.child_class_registrations (status);
create index if not exists cc_masjid_idx    on public.child_class_registrations (masjid_id);

comment on table public.child_class_registrations is
  'Children registered through the app for a children''s class (Deeni Children''s Programme). Special-category data: admin-only, never through the notify webhook. Deleted twelve months after registering — see purge_old_child_class_registrations().';

create sequence if not exists public.child_class_reference_seq;


-- ---------------------------------------------------------------------------
--  2. Row level security
--
--  Nobody reads this table without being signed in, verified at aal2, holding
--  admin, AND acting for the masjid the row belongs to. It is a list of
--  children, their ages, addresses and health notes; there is no "public" that
--  is right, and it is not the hall office's.
--
--  No INSERT policy: the public writes through the function in section 3 and
--  nowhere else. UPDATE is granted on the office's working-state columns only
--  (status, note) — the office does not edit a child's own details here; a
--  correction is a fresh submission or a deletion.
-- ---------------------------------------------------------------------------
alter table public.child_class_registrations enable row level security;

drop policy if exists cc_read   on public.child_class_registrations;
drop policy if exists cc_update on public.child_class_registrations;

create policy cc_read on public.child_class_registrations
  for select using (public.verified_admin() and masjid_id = public.current_masjid());

create policy cc_update on public.child_class_registrations
  for update using (public.verified_admin() and masjid_id = public.current_masjid())
          with check (public.verified_admin() and masjid_id = public.current_masjid());

revoke all on public.child_class_registrations from anon;
revoke all on public.child_class_registrations from authenticated;
grant select on public.child_class_registrations to authenticated;
grant update (status, note) on public.child_class_registrations to authenticated;


-- ---------------------------------------------------------------------------
--  3. Registering
--
--  security definer, because the anon role cannot touch the table. Everything
--  the public can put in this table goes through here. Every error is a fixed
--  sentence — no field value is ever interpolated into a message, so nothing a
--  parent typed can surface in an error, a log, or a transcript.
-- ---------------------------------------------------------------------------
create or replace function public.register_for_child_class(payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_masjid    uuid := public.masjid_or_sole(payload->>'masjid');
  v_programme text := lower(btrim(coalesce(payload->>'programme', '')));
  v_name      text := btrim(coalesce(payload->>'child_name', ''));
  v_age       int;
  v_address   text := btrim(coalesce(payload->>'home_address', ''));
  v_allergy   boolean := coalesce((payload->>'allergies')::boolean, false);
  v_allergy_d text := nullif(btrim(coalesce(payload->>'allergies_detail', '')), '');
  v_disab     boolean := coalesce((payload->>'disabilities')::boolean, false);
  v_disab_d   text := nullif(btrim(coalesce(payload->>'disabilities_detail', '')), '');
  v_em_name   text := btrim(coalesce(payload->>'emergency_name', ''));
  v_em_rel    text := btrim(coalesce(payload->>'emergency_relationship', ''));
  v_em_phone  text := btrim(coalesce(payload->>'emergency_phone', ''));
  v_em_email  text := nullif(btrim(lower(coalesce(payload->>'emergency_email', ''))), '');
  v_comments  text := nullif(btrim(coalesce(payload->>'comments', '')), '');
  v_consent   boolean := coalesce((payload->>'consent')::boolean, false);
  v_ref       text;
  v_existing  record;
begin
  --  Age parsed defensively: a non-number must fail the clean way, not throw a
  --  cast error that carries the bad value.
  begin
    v_age := (payload->>'child_age')::int;
  exception when others then
    v_age := null;
  end;

  if v_programme not in ('deeni-boys', 'deeni-girls') then
    raise exception 'Please choose the class to register for.' using errcode = 'check_violation';
  end if;
  if v_name = '' or length(v_name) < 2 then
    raise exception 'Please give the child''s name.' using errcode = 'check_violation';
  end if;
  if v_age is null or v_age < 3 or v_age > 17 then
    raise exception 'Please give the child''s age.' using errcode = 'check_violation';
  end if;
  if v_address = '' then
    raise exception 'Please give your home address.' using errcode = 'check_violation';
  end if;
  if v_em_name = '' then
    raise exception 'Please give an emergency contact name.' using errcode = 'check_violation';
  end if;
  if v_em_rel = '' then
    raise exception 'Please say how the emergency contact is related to the child.'
      using errcode = 'check_violation';
  end if;
  if length(regexp_replace(v_em_phone, '\D', '', 'g')) < 10 then
    raise exception 'Please give an emergency contact number.' using errcode = 'check_violation';
  end if;
  if not v_consent then
    raise exception 'The masjid cannot keep these details without your agreement.'
      using errcode = 'check_violation';
  end if;

  --  Detail only when the answer is yes, so the row never contradicts itself.
  if not v_allergy then v_allergy_d := null; end if;
  if not v_disab   then v_disab_d   := null; end if;

  --  REGISTER ONCE PER PROGRAMME. A parent who submits again for the same
  --  child and group (a corrected allergy, say) updates their row and gets the
  --  same reference back, rather than creating a duplicate in the office's
  --  list. Matched on the child's name and the emergency number within the one
  --  programme — the closest to an identity there is without a login.
  select * into v_existing
    from public.child_class_registrations
   where masjid_id = v_masjid
     and programme = v_programme
     and lower(child_name) = lower(v_name)
     and regexp_replace(emergency_phone, '\D', '', 'g') = regexp_replace(v_em_phone, '\D', '', 'g')
   order by created_at
   limit 1;

  if found then
    update public.child_class_registrations
       set child_age              = v_age,
           home_address           = v_address,
           allergies              = v_allergy,
           allergies_detail       = v_allergy_d,
           disabilities           = v_disab,
           disabilities_detail    = v_disab_d,
           emergency_name         = v_em_name,
           emergency_relationship = v_em_rel,
           emergency_email        = v_em_email,
           comments               = coalesce(v_comments, comments),
           status                 = 'registered'
     where id = v_existing.id;

    return jsonb_build_object('reference', v_existing.reference, 'already', true);
  end if;

  --  CCR-26-0001, from a sequence, not count(*)+1 — two parents registering at
  --  once must not be handed the same reference.
  v_ref := 'CCR-' || to_char(now(), 'YY') || '-' ||
           lpad(nextval('public.child_class_reference_seq')::text, 4, '0');

  insert into public.child_class_registrations
    (masjid_id, reference, programme, child_name, child_age, home_address,
     allergies, allergies_detail, disabilities, disabilities_detail,
     emergency_name, emergency_relationship, emergency_phone, emergency_email,
     comments, consent)
  values
    (v_masjid, v_ref, v_programme, v_name, v_age, v_address,
     v_allergy, v_allergy_d, v_disab, v_disab_d,
     v_em_name, v_em_rel, v_em_phone, v_em_email,
     v_comments, v_consent);

  return jsonb_build_object('reference', v_ref, 'already', false);
end $$;

grant execute on function public.register_for_child_class(jsonb) to anon, authenticated;

comment on function public.register_for_child_class(jsonb) is
  'The only way the public can write to child_class_registrations. Refuses a row without consent or a known programme. Errors name no field values.';

--  RATE LIMITED like every other public form: three from the same emergency
--  number or email in a day is a glitch or a bot, not three real families.
--  (No notify trigger — see the header: a child''s health data must not go
--  through the notify webhook.)
drop trigger if exists child_class_rate_limit_trg on public.child_class_registrations;
create trigger child_class_rate_limit_trg
  before insert on public.child_class_registrations
  for each row execute function public.rate_limit_by_contact('emergency_phone', 'emergency_email', 'created_at', '3');


-- ---------------------------------------------------------------------------
--  4. What the office sees
--
--  The screen reads the rows themselves through the RLS select policy above —
--  that is its job, to put the register in front of the administrator entitled
--  to see it. The figure for the dashboard comes from here instead, count-only,
--  so a tile never has to pull the children's rows to show a number.
-- ---------------------------------------------------------------------------
create or replace function public.child_class_registration_summary()
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select case when not public.verified_admin()
              then jsonb_build_object('allowed', false)
         else jsonb_build_object(
           'allowed',    true,
           'total',      count(*) filter (where status = 'registered'),
           'boys',       count(*) filter (where programme = 'deeni-boys'  and status = 'registered'),
           'girls',      count(*) filter (where programme = 'deeni-girls' and status = 'registered'),
           'withdrawn',  count(*) filter (where status = 'withdrawn'))
         end
    from public.child_class_registrations
   where masjid_id = public.current_masjid()
$$;

revoke all     on function public.child_class_registration_summary() from public, anon;
grant  execute on function public.child_class_registration_summary() to authenticated;


-- ---------------------------------------------------------------------------
--  5. Erasure — a parent's right, actionable
--
--  A submit-only table still has to be able to forget a child. The office can
--  set status = 'withdrawn' through the update policy, but a withdrawal is not
--  an erasure — the row, with the health data, is still there. This deletes it
--  outright for a parent who asks. Admin only; audited by reference, which is
--  not personal data (never by name).
-- ---------------------------------------------------------------------------
create or replace function public.erase_child_class_registration(p_reference text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare v_masjid uuid := public.current_masjid();
begin
  if not public.verified_admin() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;

  delete from public.child_class_registrations
   where reference = p_reference and masjid_id = v_masjid;

  if not found then
    raise exception 'No registration with that reference' using errcode = 'no_data_found';
  end if;

  insert into public.admin_audit (masjid_id, actor, action, detail)
  values (v_masjid, auth.uid(), 'child_class_registration_erased',
          jsonb_build_object('reference', p_reference, 'by', auth.uid()));
end $$;

revoke all     on function public.erase_child_class_registration(text) from public, anon;
grant  execute on function public.erase_child_class_registration(text) to authenticated;


-- ---------------------------------------------------------------------------
--  6. Twelve months, on a timer
--
--  The app tells parents the details are kept for twelve months; a published
--  retention period is a promise kept automatically, never a reminder for
--  somebody to act on. Loops masjids_to_purge() so the cron (auth.uid() null)
--  purges every masjid, a signed-in admin only their own, and a signed-in
--  non-admin is refused rather than silently deleting nothing.
-- ---------------------------------------------------------------------------
create or replace function public.purge_old_child_class_registrations(dry_run boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare v_m uuid; v_n int; v_total int := 0;
begin
  if auth.uid() is not null and not public.verified_admin() then
    raise exception 'Only an administrator who has completed two-step may purge these registrations.'
      using errcode = '42501';
  end if;

  for v_m in select * from public.masjids_to_purge() loop
    if dry_run then
      select count(*) into v_n from public.child_class_registrations
       where masjid_id = v_m and created_at < now() - interval '12 months';
      v_total := v_total + v_n;
      continue;
    end if;

    delete from public.child_class_registrations
     where masjid_id = v_m and created_at < now() - interval '12 months';
    get diagnostics v_n = row_count;

    if v_n > 0 then
      insert into public.admin_audit (masjid_id, action, detail)
      values (v_m, 'child_class_registrations_purged', jsonb_build_object('deleted', v_n));
    end if;

    v_total := v_total + v_n;
  end loop;

  if dry_run then
    return jsonb_build_object('would_delete', v_total, 'dry_run', true);
  end if;
  return jsonb_build_object('deleted', v_total, 'dry_run', false);
end $$;

revoke all on function public.purge_old_child_class_registrations(boolean) from public, anon, authenticated;

commit;

-- ---------------------------------------------------------------------------
--  7. The schedule, outside the transaction
--
--  03:29, after the vacancy purge (03:27), so a slow night does not have
--  several contending at once.
-- ---------------------------------------------------------------------------
select cron.unschedule('purge-child-class-registrations')
 where exists (select 1 from cron.job where jobname = 'purge-child-class-registrations');

select cron.schedule('purge-child-class-registrations', '29 3 * * *',
                     $$select public.purge_old_child_class_registrations()$$);

-- ===========================================================================
--  REMINDER: re-run 011_require_two_step.sql now.
--
--  Then prove the guarantees. ALL of these must fail (invented data only —
--  never a real child):
--
--    -- no consent is refused:
--    select public.register_for_child_class(
--      '{"programme":"deeni-girls","child_name":"Test Child","child_age":8,
--        "home_address":"1 Example St","emergency_name":"Test Adult",
--        "emergency_relationship":"parent","emergency_phone":"07700900000"}'::jsonb);
--
--    -- an unknown programme is refused:
--    select public.register_for_child_class(
--      '{"programme":"adult-arabic","child_name":"Test Child","child_age":8,
--        "home_address":"1 Example St","emergency_name":"Test Adult",
--        "emergency_relationship":"parent","emergency_phone":"07700900000",
--        "consent":true}'::jsonb);
--
--    -- a row without consent cannot be inserted directly either:
--    insert into public.child_class_registrations
--      (masjid_id, reference, programme, child_name, child_age, home_address,
--       emergency_name, emergency_relationship, emergency_phone, consent)
--    values (public.sole_masjid(), 'CCR-TEST-X', 'deeni-girls', 'Test Child', 8,
--            '1 Example St', 'Test Adult', 'parent', '07700900001', false);
--
--  And this must return nothing at all when signed out:
--
--    select count(*) from public.child_class_registrations;
--
--  A valid call (with "consent":true) must return a CCR- reference; calling it
--  again with the same child_name + emergency_phone + programme must return the
--  SAME reference and 'already', true — not a second row.
-- ===========================================================================
