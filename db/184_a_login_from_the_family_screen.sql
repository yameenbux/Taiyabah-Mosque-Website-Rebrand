-- ===========================================================================
--  184_a_login_from_the_family_screen.sql
--
--  Taiyabah Masjid · Bolton Central Islamic Society · Charity 1041569
--  17 December 2026
--
--  The second half of gap #8 (183 did the teacher side). create_parent_login()
--  (119) has worked for a long time — admin-gated, refuses a short password,
--  a second login for the same guardian, or a household with no child on
--  the roll, bcrypt, grants 'parent', writes madrasah_parent_logins and
--  admin_audit. Nothing in the portal has ever called it.
--
--  madrasah_household_one() — the one call behind a family's own record on
--  /portal/families/ — lists every guardian but never said which of them
--  already had a login, so a screen had nothing to decide a button's label
--  from. Added as `has_login`, computed from exactly the row
--  create_parent_login() itself checks for (madrasah_parent_logins.guardian_id).
--  Nothing else moves — diffed against pg_get_functiondef() before writing
--  this file.
--
--  Prerequisites: 068 (madrasah_household_one), 119 (create_parent_login,
--  madrasah_parent_logins). Idempotent.
-- ===========================================================================

begin;

create or replace function public.madrasah_household_one(p_id uuid)
returns jsonb
language plpgsql
stable security definer
set search_path = public, pg_temp
as $function$
declare
  v_masjid uuid := public.current_masjid();
  v_out    jsonb;
begin
  if not public.verified_admin() then
    raise exception 'Only an administrator who has completed two-step may see a family.'
      using errcode = '42501';
  end if;

  select jsonb_build_object(
           'id',        h.id,
           'reference', h.reference,
           'name',      h.name,
           'note',      h.note,
           'guardians', coalesce((
             select jsonb_agg(jsonb_build_object(
                      'id', g.id, 'full_name', g.full_name,
                      'email', g.email, 'phone', g.phone,
                      'is_primary', g.is_primary,
                      'has_login', exists (select 1 from public.madrasah_parent_logins l
                                            where l.guardian_id = g.id))
                    order by g.is_primary desc, g.full_name)
               from public.madrasah_guardians g
              where g.household_id = h.id), '[]'::jsonb),
           'pupils', coalesce((
             select jsonb_agg(jsonb_build_object(
                      'id', p.id,
                      'name', btrim(p.first_name || ' ' || coalesce(p.last_name, '')),
                      'left_on', p.left_on)
                    order by p.first_name)
               from public.madrasah_pupils p
              where p.household_id = h.id), '[]'::jsonb)
         )
    into v_out
    from public.madrasah_households h
   where h.id = p_id and h.masjid_id = v_masjid;

  if v_out is null then
    raise exception 'There is no such family at this masjid.' using errcode = 'no_data_found';
  end if;
  return v_out;
end $function$;

revoke all on function public.madrasah_household_one(uuid) from public, anon;
grant  execute on function public.madrasah_household_one(uuid) to authenticated;

commit;
