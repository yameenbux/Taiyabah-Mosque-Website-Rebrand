--  =====================================================================
--  191 — THE VACANCY CV SWEEP ONLY COMPLAINS WHEN IT HAS WORK IT CANNOT DO
--  27 December 2026
--  =====================================================================
--
--  sweep_vacancy_cvs() runs hourly (177). When storage_key is not set it
--  writes vacancy_cv_sweep_not_configured to admin_audit and returns, every
--  single run, whether or not anything is actually queued to delete.
--
--  129 already fixed this exact defect for sweep_bmcc_certificates() —
--  storage_key has never been set, the queue was empty, and the sweep wrote
--  91 rows to admin_audit in four days, one an hour, announcing that it
--  could not do work that did not exist. 177 was written after 129 but
--  copied 060's original not-configured block rather than 129's fixed one,
--  so the same defect shipped again in the sibling sweep. Measured today:
--  storage_key is still not set, and the vacancy sweep has been writing the
--  same row every hour since the CV feature went live — the office noticed
--  it in the Daily Log.
--
--  So: no queue, no complaint, exactly as 129 reasoned for BMCC. A CV queued
--  while the key is still missing starts the hourly row again on the next
--  run, which is the moment it begins to matter and not before.
--
--  SETTING THE KEY IS STILL A JOB FOR A PERSON. storage_key is the
--  service_role key, shared with the BMCC sweep. It is not in this file, is
--  not in the repository, and must never be. See 060's header for the one
--  statement that sets it.
--  =====================================================================

do $mig$
declare v_def text; v_new text;
begin
  select pg_get_functiondef(p.oid) into v_def
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'sweep_vacancy_cvs';

  if v_def is null then
    raise exception '191: sweep_vacancy_cvs() is not there to patch.';
  end if;

  if position('191' in v_def) > 0 then
    raise notice '191: already quiet on an empty queue.';
    return;
  end if;

  --  READ-PATCH-REFUSE. The anchor is 177's whole not-configured block. If
  --  it has moved, this refuses rather than writing half a function.
  v_new := replace(v_def,
$a$  if v_url is null or v_key is null then
    insert into public.admin_audit (masjid_id, action, detail)
    values (v_masjid, 'vacancy_cv_sweep_not_configured',$a$,
$b$  if v_url is null or v_key is null then
    --  191: SILENT WHEN THERE IS NOTHING TO SWEEP. Not configured AND an
    --  empty queue is not a fault anybody can act on, and saying so every
    --  hour is the same noise 129 already removed for the BMCC sweep. The
    --  moment a CV is queued this speaks again, on the next run.
    if not exists (select 1 from public.vacancy_cv_purge_queue) then
      return 0;
    end if;
    insert into public.admin_audit (masjid_id, action, detail)
    values (v_masjid, 'vacancy_cv_sweep_not_configured',$b$);

  if v_new = v_def then
    raise exception '191: the not-configured block did not match. NOT changed.';
  end if;

  execute v_new;
end $mig$;

--  The grant pair, restated. 102's ruling I4: a migration that omits it is
--  the defect, because replayed standalone it would leave the function on
--  whatever ACL happened to be there.
revoke all on function public.sweep_vacancy_cvs() from public, anon;
grant execute on function public.sweep_vacancy_cvs() to postgres;

--  =====================================================================
--  PROOF, exactly as 129's own proof ran, against this sweep instead.
--  =====================================================================
--
--    do $$
--    declare a int; b int; c int; m uuid;
--    begin
--      select count(*) into a from admin_audit where action='vacancy_cv_sweep_not_configured';
--      perform public.sweep_vacancy_cvs();
--      select count(*) into b from admin_audit where action='vacancy_cv_sweep_not_configured';
--      select id into m from public.masjids order by created_at limit 1;
--      insert into public.vacancy_cv_purge_queue (path, masjid_id)
--           values ('zz/throwaway.pdf', m);
--      perform public.sweep_vacancy_cvs();
--      select count(*) into c from admin_audit where action='vacancy_cv_sweep_not_configured';
--      raise exception 'empty queue added % row(s); with one queued added % row(s)',
--                      b - a, c - b;
--    end $$;
--
--    Expected, and what it printed:
--      empty queue added 0 row(s); with one queued added 1 row(s)
--  =====================================================================
