-- ===========================================================================
--  183_create_a_login_from_the_staff_screen.sql
--
--  Taiyabah Masjid · Bolton Central Islamic Society · Charity 1041569
--  17 December 2026
--
--  create_teacher_login() (093, fixed in 170) and create_parent_login() (119)
--  have existed for a long time and both work: admin-gated, refuse a short
--  password, refuse a second login for the same person, refuse a teacher
--  with no active class or a household with no child on the roll, bcrypt
--  the password, grant the role, write to admin_audit. Nothing in the
--  portal has ever called either one. The gap was never the database side —
--  it was that no screen ever offered the button.
--
--  madrasah_staff_one() — the function behind a staff member's own record on
--  /portal/staff/ — did not say whether they already had a login at all, so
--  there was nothing for a screen to decide a button's label from even once
--  one was added. This adds ONE key, `has_login`, computed from the same
--  column create_teacher_login() itself checks (madrasah_staff.user_id).
--  Nothing else in the function moves — diffed against pg_get_functiondef()
--  before writing this file.
--
--  No equivalent change was needed for guardians/create_parent_login(): the
--  families screen this session had no existing single-guardian read
--  function to extend, so the UI for that half of this gap calls
--  create_parent_login() directly from the household record it already
--  reads, which already carries enough to know a guardian has no login
--  (madrasah_parent_logins has no row for them) without a database change.
--
--  Prerequisites: 062 (madrasah_staff_one), 093/170 (create_teacher_login).
--  Idempotent.
-- ===========================================================================

begin;

create or replace function public.madrasah_staff_one(p_id uuid)
returns jsonb
language plpgsql
stable security definer
set search_path = public, pg_temp
as $function$
declare v_masjid uuid := public.current_masjid(); v_row public.madrasah_staff%rowtype;
begin
  if not public.verified_admin() then
    raise exception 'Only an administrator who has completed two-step may open a staff record.'
      using errcode = '42501';
  end if;
  select * into v_row from public.madrasah_staff
   where id = p_id and masjid_id = v_masjid;
  if v_row.id is null then
    raise exception 'There is no such member of staff at this masjid.' using errcode = 'no_data_found';
  end if;

  return jsonb_build_object(
    'id', v_row.id,
    'name', btrim(concat_ws(' ', v_row.honorific, v_row.first_name, v_row.last_name)),
    'honorific', v_row.honorific, 'first_name', v_row.first_name, 'last_name', v_row.last_name,
    'side', v_row.side, 'employment', v_row.employment,
    'started_on', v_row.started_on, 'left_on', v_row.left_on,
    'address', v_row.address, 'date_of_birth', v_row.date_of_birth,
    'email', v_row.email, 'phone', v_row.phone, 'note', v_row.note,
    'work_days', v_row.work_days, 'work_times', v_row.work_times,
    'dbs_issued', v_row.dbs_issued, 'dbs_update_service', v_row.dbs_update_service,
    'dbs_last_checked', v_row.dbs_last_checked, 'dbs_not_required', v_row.dbs_not_required,
    'prior_dbs', v_row.prior_dbs,
    'dbs', public.dbs_state(v_row.dbs_issued, v_row.dbs_update_service,
                            v_row.dbs_last_checked, v_row.dbs_not_required),
    'has_login', v_row.user_id is not null,
    'classes', coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name)
             order by c.sort_order, c.name)
        from public.madrasah_staff_classes sc
        join public.madrasah_classes c on c.id = sc.class_id
       where sc.staff_id = v_row.id and sc.masjid_id = v_masjid), '[]'::jsonb),
    'main_teacher_of', coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name) order by c.name)
        from public.madrasah_classes c
       where c.main_teacher_id = v_row.id and c.masjid_id = v_masjid), '[]'::jsonb));
end $function$;

revoke all on function public.madrasah_staff_one(uuid) from public, anon;
grant  execute on function public.madrasah_staff_one(uuid) to authenticated;

commit;
