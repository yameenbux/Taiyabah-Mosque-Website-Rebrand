-- ===========================================================================
--  187_itikaf_booking.sql — booking a place for iʿtikāf in the last ten nights
--
--  The Ramadan section of the app offers one thing that has to be booked:
--  iʿtikāf, the whole of the last ten nights, brothers only, a fixed number
--  of places. The app has called request_itikaf_place() and itikaf_is_open()
--  since the screen was written, with a comment that says in as many words
--  "DARK UNTIL THE DATABASE HAS IT" — itikafIsOpen() answers false to a
--  function that is not there, so no form is drawn and nothing posts into
--  nowhere. This file is the database catching up to the app.
--
--  FAIL CLOSED, TWICE OVER. Applying this file does NOT open booking. The
--  form stays dark until a committee switch — a row in itikaf_settings with
--  is_open = true — exists for the masjid, which is itikaf_open_booking()'s
--  job and nobody else's. So this can be applied weeks before Ramadan with no
--  visible effect, and "going live" is one function call that is shown to the
--  trustees first.
--
--  A WAITING LIST, NOT A LOCKED DOOR. The committee set 20 places for this
--  year. The 21st person is not turned away with an error into a form that
--  offered itself: they are recorded on the waiting list and told so, exactly
--  as course_registrations has done since db/009 — outcome is 'place' or
--  'waiting', the database decides it against the places, and the confirmation
--  email says which. A person sent home from a full room in front of everybody
--  is the thing that pattern exists to prevent.
--
--  WHAT IS STORED. A name, a phone number and an email — the three things the
--  app asks for, and the three the office needs to confirm a place and send
--  instructions. Nothing else: no address, no age, no notes. It is still
--  personal data the masjid controls, so there is a retention purge at the
--  foot of this file, the same as nikāḥ.
--
--  EMAILS. On insert, the generic notify_the_office() trigger (the same one on
--  nikah_requests and every other form) posts {type, table, record} to the
--  notify Edge Function. The service-role JWT and the shared secret live in
--  app_settings keyed by masjid_id, never in this file. notify learns the
--  itikaf_bookings table in supabase/functions/notify/{index.ts,messages.ts}
--  and sends two messages: a confirmation to the person (branded, Reply-To
--  bookings@taiyabahmosque.co.uk, with what to prepare and bring) and an
--  office copy to bookings@taiyabahmosque.co.uk. DEPLOY notify THAT KNOWS THIS
--  TABLE BEFORE opening booking — a trigger firing at a function that does not
--  recognise the table is harmless ("nothing to send for this") but silent.
--
--  Prerequisites: masjids, app_settings, masjid_or_sole(), sole_masjid(),
--  admin_audit, and notify_the_office(). All present in production.
-- ===========================================================================

begin;

-- ---------------------------------------------------------------------------
--  The committee's switch. One row per masjid. No row, or is_open = false,
--  means booking is closed — the whole screen falls back to telling people
--  what iʿtikāf is and when it begins.
--
--  `season` is the Ramadan this applies to (e.g. '1448'); bookings carry it so
--  the count of places resets each year without deleting last year's record.
--  Change the season and the places fill from zero again.
-- ---------------------------------------------------------------------------
create table if not exists public.itikaf_settings (
  masjid_id  uuid        primary key references public.masjids(id) on delete cascade,
  season     text        not null check (length(trim(season)) > 0),
  places     int         not null default 20 check (places between 0 and 500),
  is_open    boolean     not null default false,
  book_by    date,                                  -- optional deadline; null = none
  updated_at timestamptz not null default now()
);

comment on table public.itikaf_settings is
  'The committee switch for iʿtikāf booking: which Ramadan, how many places, '
  'open or not, and an optional deadline. No row means closed.';

-- ---------------------------------------------------------------------------
--  The bookings themselves. Deny-all like the rest of this database; the only
--  doors are the definer functions below.
-- ---------------------------------------------------------------------------
create table if not exists public.itikaf_bookings (
  id           uuid        primary key default gen_random_uuid(),
  masjid_id    uuid        not null references public.masjids(id) on delete cascade,
  season       text        not null check (length(trim(season)) > 0),
  reference    text        not null unique,
  submitted_at timestamptz not null default now(),

  name         text        not null check (length(trim(name)) > 1),
  phone        text        not null check (length(trim(phone)) > 0),
  email        text        not null check (email ~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),

  -- Decided by the database against the places, never by the caller.
  outcome      text        not null check (outcome in ('place','waiting')),
  -- Office workflow. A cancelled 'place' frees a place for the next booker.
  status       text        not null default 'booked'
                 check (status in ('booked','cancelled')),
  office_notes text,
  reviewed_by  uuid        references auth.users(id) on delete set null,
  reviewed_at  timestamptz
);

comment on table public.itikaf_bookings is
  'Requests for an iʿtikāf place in the last ten nights. outcome is place or '
  'waiting, decided by the database against itikaf_settings.places.';

create sequence if not exists public.itikaf_reference_seq;
create index if not exists itikaf_bookings_scope_idx
  on public.itikaf_bookings (masjid_id, season, status, outcome);

-- ---------------------------------------------------------------------------
--  Privileges — anon holds nothing on either table. The office (verified
--  admin) reads bookings and may move the status and add notes; it may not
--  touch what the person asked for. Everything else is a definer function.
-- ---------------------------------------------------------------------------
revoke all on public.itikaf_settings from anon, authenticated;
revoke all on public.itikaf_bookings from anon, authenticated;
grant select, update (status, office_notes, reviewed_by, reviewed_at)
  on public.itikaf_bookings to authenticated;

alter table public.itikaf_settings enable row level security;
alter table public.itikaf_bookings enable row level security;

-- Not FORCE: the definer functions below read these tables and FORCE would
-- apply RLS to the owner and silently return nothing — the same reasoning as
-- nikah_requests in db/010. anon still holds no privilege here at all.
create policy office_read_itikaf on public.itikaf_bookings
  for select to authenticated
  using (public.verified_admin());
create policy office_update_itikaf on public.itikaf_bookings
  for update to authenticated
  using (public.verified_admin())
  with check (public.verified_admin());
create policy definer_insert_itikaf on public.itikaf_bookings
  for insert with check (true);
create policy definer_delete_itikaf on public.itikaf_bookings
  for delete using (true);

create policy office_read_itikaf_settings on public.itikaf_settings
  for select to authenticated
  using (public.verified_admin());

-- ---------------------------------------------------------------------------
--  itikaf_is_open(p_masjid) — p_masjid is OPTIONAL. The native app posts an
--  empty body (no argument → sole masjid); the web build posts {p_masjid}.
--  The default makes both callers work against one function. Returns true
--  only when a committee row says so and any deadline is still ahead.
--  Capacity is NOT part of this: a full list still takes waiting-list names,
--  and the committee closes booking by is_open or book_by, not by the room
--  filling.
-- ---------------------------------------------------------------------------
create or replace function public.itikaf_is_open(p_masjid text default null)
returns boolean
language sql
stable security definer
set search_path to 'public', 'pg_temp'
as $fn$
  select coalesce(
    (select s.is_open and (s.book_by is null or current_date <= s.book_by)
       from public.itikaf_settings s
      where s.masjid_id = public.masjid_or_sole(p_masjid)),
    false);
$fn$;

revoke execute on function public.itikaf_is_open(text) from public;
grant  execute on function public.itikaf_is_open(text) to anon, authenticated;

-- ---------------------------------------------------------------------------
--  request_itikaf_place(payload) — take a booking.
--
--  Called from the app as rpc("request_itikaf_place", {name, phone}) which
--  wraps it as {payload:{masjid:'taiyabah', name, phone, email}}. Validates
--  the three fields, refuses if booking is not open, then decides place vs
--  waiting against the committee's places under a row lock so two people
--  cannot both take the last place. Returns the reference, the outcome, and
--  how many places remain.
-- ---------------------------------------------------------------------------
create or replace function public.request_itikaf_place(payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $fn$
declare
  v_masjid  uuid := public.masjid_or_sole(payload ->> 'masjid');
  v_name    text := btrim(coalesce(payload ->> 'name',  ''));
  v_phone   text := btrim(coalesce(payload ->> 'phone', ''));
  v_email   text := lower(btrim(coalesce(payload ->> 'email', '')));
  v_set     public.itikaf_settings%rowtype;
  v_taken   int;
  v_outcome text;
  v_left    int;
  v_ref     text;
begin
  if v_masjid is null then
    raise exception 'We could not take that booking just now. Please ring the office on 01204 535 997.';
  end if;
  if length(v_name) < 2 then
    raise exception 'Please give the name the place should be in.';
  end if;
  if v_phone = '' then
    raise exception 'Please give a phone number the office can reach you on.';
  end if;
  if v_email !~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'Please give an email address — your confirmation and instructions are sent there.';
  end if;

  -- The switch, locked so the count below is taken against a settled room.
  select * into v_set from public.itikaf_settings
   where masjid_id = v_masjid for update;

  if v_set.masjid_id is null or not v_set.is_open
     or (v_set.book_by is not null and current_date > v_set.book_by) then
    raise exception 'Booking for iʿtikāf is closed at the moment. Please ring the office on 01204 535 997.';
  end if;

  -- One active request per email per season. A second tap is not a second place.
  if exists (select 1 from public.itikaf_bookings
              where masjid_id = v_masjid and season = v_set.season
                and status = 'booked' and lower(email) = v_email) then
    raise exception 'We already have a booking under this email for this year. The office will be in touch.';
  end if;

  select count(*) into v_taken
    from public.itikaf_bookings
   where masjid_id = v_masjid and season = v_set.season
     and status = 'booked' and outcome = 'place';

  if v_taken < v_set.places then
    v_outcome := 'place';
    v_left    := v_set.places - v_taken - 1;
  else
    v_outcome := 'waiting';
    v_left    := 0;
  end if;

  v_ref := 'IT-' || to_char(now(), 'YY') || '-' ||
           lpad(nextval('public.itikaf_reference_seq')::text, 4, '0');

  insert into public.itikaf_bookings
    (masjid_id, season, reference, name, phone, email, outcome)
  values
    (v_masjid, v_set.season, v_ref, v_name, v_phone, v_email, v_outcome);

  -- Thin audit row: a reference and the outcome, never the person's details.
  insert into public.admin_audit (masjid_id, action, detail)
  values (v_masjid, 'itikaf_booking',
          jsonb_build_object('reference', v_ref, 'outcome', v_outcome, 'season', v_set.season));

  return jsonb_build_object('reference', v_ref, 'outcome', v_outcome, 'places_left', v_left);
end;
$fn$;

revoke execute on function public.request_itikaf_place(jsonb) from public;
grant  execute on function public.request_itikaf_place(jsonb) to anon, authenticated;

-- ---------------------------------------------------------------------------
--  itikaf_open_booking(...) — the committee switch, service-role only.
--
--  The trustee admin panel reads and writes everything through the sender
--  Worker, which carries the service key and has already gated the request —
--  the same pattern as installs_for_office() (db/186) and usage. Opening or
--  closing booking, and setting the year and the number of places, is one
--  call here rather than hand-written SQL, so there is one audited door and
--  "go live" is a thing a person presses, not a migration.
-- ---------------------------------------------------------------------------
create or replace function public.itikaf_open_booking(
  p_season  text,
  p_places  int,
  p_is_open boolean,
  p_book_by date default null
) returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $fn$
declare
  v_masjid uuid := public.sole_masjid();
begin
  if v_masjid is null then
    raise exception 'No masjid to set iʿtikāf booking for' using errcode = '42501';
  end if;
  if p_season is null or length(trim(p_season)) = 0 then
    raise exception 'A season (the Ramadan year) is required';
  end if;
  if p_places is null or p_places < 0 or p_places > 500 then
    raise exception 'places must be between 0 and 500';
  end if;

  insert into public.itikaf_settings (masjid_id, season, places, is_open, book_by, updated_at)
  values (v_masjid, trim(p_season), p_places, coalesce(p_is_open, false), p_book_by, now())
  on conflict (masjid_id) do update
    set season     = excluded.season,
        places     = excluded.places,
        is_open    = excluded.is_open,
        book_by    = excluded.book_by,
        updated_at = now();

  insert into public.admin_audit (masjid_id, action, detail)
  values (v_masjid, 'itikaf_booking_set',
          jsonb_build_object('season', trim(p_season), 'places', p_places,
                             'is_open', coalesce(p_is_open, false), 'book_by', p_book_by));

  return jsonb_build_object('ok', true, 'season', trim(p_season),
                            'places', p_places, 'is_open', coalesce(p_is_open, false),
                            'book_by', p_book_by);
end;
$fn$;

revoke all on function public.itikaf_open_booking(text, int, boolean, date) from public;
grant execute on function public.itikaf_open_booking(text, int, boolean, date) to service_role;

-- ---------------------------------------------------------------------------
--  itikaf_status_for_office() — the live figures, read the way usage is.
--  Count-only; no booking row ever leaves. service-role only, so the admin
--  panel can show "iʿtikāf: 7 of 20 booked, 2 waiting" through the Worker.
-- ---------------------------------------------------------------------------
create or replace function public.itikaf_status_for_office()
returns jsonb
language sql
stable security definer
set search_path to 'public', 'pg_temp'
as $fn$
  with scope as (select public.sole_masjid() as masjid),
       s as (select * from public.itikaf_settings, scope where masjid_id = scope.masjid)
  select jsonb_build_object(
    'ok',          true,
    'configured',  (select count(*) from s) > 0,
    'season',      (select season  from s),
    'places',      (select places  from s),
    'is_open',     coalesce((select is_open from s), false),
    'book_by',     (select book_by from s),
    'booked',      (select count(*) from public.itikaf_bookings b, scope
                     where b.masjid_id = scope.masjid and b.status = 'booked'
                       and b.outcome = 'place'
                       and b.season = (select season from s)),
    'waiting',     (select count(*) from public.itikaf_bookings b, scope
                     where b.masjid_id = scope.masjid and b.status = 'booked'
                       and b.outcome = 'waiting'
                       and b.season = (select season from s))
  );
$fn$;

revoke all on function public.itikaf_status_for_office() from public;
grant execute on function public.itikaf_status_for_office() to service_role;

-- ---------------------------------------------------------------------------
--  Retention. The same shape as purge_old_nikah_requests(): an administrator
--  removes cancelled bookings older than a number of months. Live bookings
--  for a current or future season are never touched.
-- ---------------------------------------------------------------------------
create or replace function public.purge_old_itikaf_bookings(retain_months int)
returns int
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $fn$
declare v_deleted int;
begin
  if not public.verified_admin() then
    raise exception 'Only an administrator may purge bookings' using errcode = '42501';
  end if;
  if retain_months is null or retain_months < 1 then
    raise exception 'retain_months must be a positive number of months';
  end if;
  with gone as (
    delete from public.itikaf_bookings
     where status = 'cancelled'
       and submitted_at < now() - make_interval(months => retain_months)
    returning 1
  ) select count(*) into v_deleted from gone;
  insert into public.admin_audit (masjid_id, action, detail)
  values (public.sole_masjid(), 'itikaf_bookings_purged',
          jsonb_build_object('deleted', v_deleted, 'retain_months', retain_months));
  return v_deleted;
end;
$fn$;

revoke all on function public.purge_old_itikaf_bookings(int) from public;
grant execute on function public.purge_old_itikaf_bookings(int) to authenticated;

-- ---------------------------------------------------------------------------
--  Emails. The same generic trigger every other form carries — it reads the
--  masjid's notify URL, key and secret from app_settings by new.masjid_id and
--  posts {type, table, record} to the notify Edge Function. Nothing secret is
--  written here.
-- ---------------------------------------------------------------------------
drop trigger if exists notify_the_office_trg on public.itikaf_bookings;
create trigger notify_the_office_trg
  after insert on public.itikaf_bookings
  for each row execute function public.notify_the_office();

commit;
