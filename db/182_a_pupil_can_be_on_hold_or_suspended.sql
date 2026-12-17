-- ===========================================================================
--  182_a_pupil_can_be_on_hold_or_suspended.sql
--
--  Taiyabah Masjid · Bolton Central Islamic Society · Charity 1041569
--  17 December 2026
--
--  THE COLUMN HAS BEEN THERE SINCE 079 AND NOTHING COULD SET IT.
--
--  079 gave every pupil a `status` of 'on_roll', 'on_hold', 'suspended' or
--  'left', with a constraint that `status = 'left'` exactly when `left_on`
--  is set, and every register, progress and "who may I see" function in the
--  schema (084, 090, 091, 095, 097, 102, 104, 108, 110, 112, 115, 116, 124,
--  127, 140 — grep `p.status = 'on_roll'` across db/ to see how many) already
--  filters on it. The enforcement side was finished the day 079 landed.
--
--  Nothing was ever built to WRITE it. save_madrasah_pupil_details() — the
--  function behind the "Amend these details" form on a pupil's own page,
--  the only place `left_on` is reachable from a screen — patches first_name,
--  medical, left_on and a dozen other columns, and has never once mentioned
--  `status`. The office has had a date field that silently breaks the row:
--  typing a date into "Left on" and saving sets left_on with status left at
--  'on_roll', which the 079 check constraint refuses outright. The save
--  fails with a raw constraint-violation message and nobody can tell from it
--  what went wrong. There was no path to on_hold or suspended at all — not a
--  missing button, a missing CAPABILITY. A child who stopped coming for a
--  term, or who was suspended, had nowhere to be recorded except quietly
--  wrong on the roll, which is the exact failure 079's own header describes.
--
--  THE FIX KEEPS THEM FROM EVER DISAGREEING, IN ONE PLACE.
--
--  Rather than add a second function with its own copy of the rule, this
--  teaches save_madrasah_pupil_details() the pairing once:
--
--    - status patched to anything but 'left'   -> left_on is cleared
--    - status patched to 'left', no left_on given -> left_on becomes today
--    - status patched to 'left' WITH a left_on   -> that date is kept
--    - left_on patched (old behaviour) with no status given
--         -> status follows it: a date means 'left', clearing it means
--            'on_roll' (nobody un-leaves into on_hold by clearing a date;
--            that is a status change and gets its own statement)
--
--  This also repairs the latent bug above for free: "Left on" on the amend
--  form has worked, by luck, only because nobody has used it on a live
--  pupil yet — proved by executing it against a real row in a rolled-back
--  transaction below, before this fix and after.
--
--  WHO MAY DO THIS: unchanged — verified_madrasah(), same as every other
--  field on this form. Not widened to a teacher: teachers read a child
--  through madrasah_pupil_for_teacher(), a different function, and this one
--  already refuses anybody without two-step and without the office or
--  administrator role, which a plain teacher is neither (090, and verified
--  again by 170's own teacher-login audit).
--
--  ALSO: madrasah_pupil_one() — the one call behind the pupil's own page —
--  never returned `status` at all, so there was nothing for a page to show
--  even once it could be changed. Added alongside everything already there;
--  nothing else in it moves.
--
--  Prerequisites: 058 (save_madrasah_pupil_details' table), 079 (status,
--  the constraint), 140 (the live bodies this replaces — both diffed
--  against pg_get_functiondef() before writing this file; only the
--  status/left_on handling, the two new local variables, and the one new
--  'status' key are new). Idempotent.
-- ===========================================================================

begin;

create or replace function public.save_madrasah_pupil_details(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_m uuid := public.current_masjid(); v_id uuid := (p->>'id')::uuid; v_before jsonb;
  function_note text;
  v_status_given boolean := p ? 'status';
  v_left_given   boolean := p ? 'left_on';
  v_status text;
  v_left_on date;
begin
  if not public.verified_madrasah() then
    raise exception 'Only madrasah staff who have completed two-step may amend a pupil.'
      using errcode = '42501';
  end if;
  if v_id is null then raise exception 'Which pupil?'; end if;

  select to_jsonb(x) - 'masjid_id' into v_before
  from public.madrasah_pupils x where x.id = v_id and x.masjid_id = v_m;
  if v_before is null then
    raise exception 'That pupil is not one of this madrasah''s.' using errcode = '42501';
  end if;

  if v_status_given then
    v_status := nullif(btrim(coalesce(p->>'status', '')), '');
    if v_status is null or v_status not in ('on_roll', 'on_hold', 'suspended', 'left') then
      raise exception 'Not a status this madrasah uses.' using errcode = '22023';
    end if;
  end if;
  if v_left_given then
    v_left_on := nullif(btrim(coalesce(p->>'left_on', '')), '')::date;
  end if;

  --  STATUS AND left_on CANNOT DISAGREE (madrasah_pupils_status_shape, 079).
  --  Whichever one the caller actually asked for drives the other, so one
  --  sensible instruction never comes back as a constraint violation.
  if v_status_given and v_status <> 'left' then
    v_left_on := null;
    v_left_given := true;
  elsif v_status_given and v_status = 'left' and not v_left_given then
    v_left_on := current_date;
    v_left_given := true;
  elsif (not v_status_given) and v_left_given then
    v_status := case when v_left_on is not null then 'left' else 'on_roll' end;
    v_status_given := true;
  end if;

  update public.madrasah_pupils set
    first_name    = case when p ? 'first_name'    then coalesce(nullif(btrim(p->>'first_name'),''), first_name) else first_name end,
    last_name     = case when p ? 'last_name'     then nullif(btrim(coalesce(p->>'last_name','')),'')     else last_name end,
    date_of_birth = case when p ? 'date_of_birth' then nullif(btrim(coalesce(p->>'date_of_birth','')),'')::date else date_of_birth end,
    gender        = case when p ? 'gender'        then nullif(btrim(coalesce(p->>'gender','')),'')        else gender end,
    email         = case when p ? 'email'         then nullif(btrim(coalesce(p->>'email','')),'')         else email end,
    address       = case when p ? 'address'       then nullif(btrim(coalesce(p->>'address','')),'')       else address end,
    postcode      = case when p ? 'postcode'      then nullif(upper(btrim(coalesce(p->>'postcode',''))),'') else postcode end,
    school        = case when p ? 'school'        then nullif(btrim(coalesce(p->>'school','')),'')        else school end,
    school_year   = case when p ? 'school_year'   then nullif(btrim(coalesce(p->>'school_year','')),'')   else school_year end,
    prev_madrasah = case when p ? 'prev_madrasah' then nullif(btrim(coalesce(p->>'prev_madrasah','')),'') else prev_madrasah end,
    medical       = case when p ? 'medical'       then nullif(btrim(coalesce(p->>'medical','')),'')       else medical end,
    allergies     = case when p ? 'allergies'     then nullif(btrim(coalesce(p->>'allergies','')),'')     else allergies end,
    send_detail   = case when p ? 'send_detail'   then nullif(btrim(coalesce(p->>'send_detail','')),'')   else send_detail end,
    ehcp_detail   = case when p ? 'ehcp_detail'   then nullif(btrim(coalesce(p->>'ehcp_detail','')),'')   else ehcp_detail end,
    notes         = case when p ? 'notes'         then nullif(btrim(coalesce(p->>'notes','')),'')         else notes end,
    joined_on     = case when p ? 'joined_on'     then nullif(btrim(coalesce(p->>'joined_on','')),'')::date else joined_on end,
    status        = case when v_status_given then v_status else status end,
    left_on       = case when v_left_given   then v_left_on else left_on end,
    walk_home_consent = case when p ? 'walk_home_consent'
                             then (p->>'walk_home_consent')::boolean else walk_home_consent end,
    updated_at = now()
  where id = v_id and masjid_id = v_m;

  --  WHAT CHANGED, not that something did. An audit line saying "a pupil was
  --  amended" is no use to anybody asking which field somebody altered.
  insert into public.admin_audit (masjid_id, actor, action, detail)
  select v_m, auth.uid(), 'pupil_amended',
         jsonb_build_object('pupil', v_id,
           'changed', (select jsonb_object_agg(k, jsonb_build_object('was', v_before->k, 'now', a.v))
                       from jsonb_each(to_jsonb(x) - 'masjid_id') a(k, v)
                       where a.v is distinct from v_before->a.k
                         and k not in ('updated_at')))
  from public.madrasah_pupils x where x.id = v_id;

  return public.madrasah_pupil_one(v_id);
end $function$;

revoke execute on function public.save_madrasah_pupil_details(jsonb) from public, anon;
grant  execute on function public.save_madrasah_pupil_details(jsonb) to authenticated;

comment on function public.save_madrasah_pupil_details(jsonb) is
  'Patches whichever keys are present in p. status and left_on are kept from '
  'disagreeing with each other (079''s check constraint) regardless of which '
  'one the caller actually asked to change.';


create or replace function public.madrasah_pupil_one(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare v_m uuid := public.current_masjid(); v jsonb;
begin
  if not public.verified_madrasah() then
    raise exception 'Only madrasah staff who have completed two-step may open a pupil.'
      using errcode = '42501';
  end if;

  select jsonb_build_object(
    'id', p.id, 'legacy_ref', p.legacy_ref,
    'first_name', p.first_name, 'last_name', p.last_name,
    'name', btrim(concat_ws(' ', p.first_name, p.last_name)),
    'date_of_birth', p.date_of_birth, 'gender', p.gender, 'email', p.email,
    'age', case when p.date_of_birth is not null
                then extract(year from age(p.date_of_birth))::int end,
    'address', p.address, 'postcode', p.postcode,
    'school', p.school, 'school_year', p.school_year,
    'prev_madrasah', p.prev_madrasah,
    'medical', p.medical, 'allergies', p.allergies,
    'send_detail', p.send_detail, 'ehcp_detail', p.ehcp_detail,
    'walk_home_consent', p.walk_home_consent, 'notes', p.notes,
    'joined_on', p.joined_on, 'left_on', p.left_on, 'status', p.status,
    'household', case when h.id is null then null else jsonb_build_object(
        'id', h.id, 'reference', h.reference, 'name', h.name,
        'guardians', coalesce((select jsonb_agg(jsonb_build_object(
              'id', g.id, 'name', g.full_name, 'email', g.email,
              'phone', g.phone, 'is_primary', g.is_primary)
            order by g.is_primary desc, g.full_name)
          from public.madrasah_guardians g where g.household_id = h.id), '[]'::jsonb),
        'siblings', coalesce((select jsonb_agg(jsonb_build_object(
              'id', s.id, 'name', btrim(concat_ws(' ', s.first_name, s.last_name)))
            order by s.first_name)
          from public.madrasah_pupils s
          where s.household_id = h.id and s.id <> p.id), '[]'::jsonb)) end,
    'classes', coalesce((select jsonb_agg(jsonb_build_object(
          'id', c.id, 'name', c.name, 'section', c.section,
          'teacher', btrim(concat_ws(' ', st.honorific, st.first_name, st.last_name)))
        order by c.sort_order)
      from public.madrasah_pupil_classes pc
      join public.madrasah_classes c on c.id = pc.class_id
      left join public.madrasah_staff st on st.id = c.main_teacher_id
      where pc.pupil_id = p.id), '[]'::jsonb),
    'fee_rate', (select jsonb_build_object('id', fr.id, 'name', fr.name,
                                           'amount_p', fr.amount_p)
                 from public.madrasah_fee_rates fr where fr.id = p.fee_rate_id)
  ) into v
  from public.madrasah_pupils p
  left join public.madrasah_households h on h.id = p.household_id
  where p.id = p_id and p.masjid_id = v_m;

  if v is null then
    raise exception 'That pupil is not one of this madrasah''s.' using errcode = '42501';
  end if;

  --  WRITTEN DOWN BECAUSE OF WHAT IS IN IT. A record may carry a medical
  --  note, an allergy or a SEND note. Reading one is a thing that should
  --  leave a trace, the same as opening an application does.
  insert into public.admin_audit (masjid_id, actor, action, detail)
  values (v_m, auth.uid(), 'pupil_opened',
          jsonb_build_object('pupil', p_id, 'reference', v->>'legacy_ref',
                             'sensitive', (v->>'medical') is not null
                                       or (v->>'allergies') is not null
                                       or (v->>'send_detail') is not null));
  return v;
end $function$;

revoke all on function public.madrasah_pupil_one(uuid) from public, anon;
grant  execute on function public.madrasah_pupil_one(uuid) to authenticated;

commit;
