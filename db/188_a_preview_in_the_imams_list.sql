/* =============================================================================
   The imam's question list — a short preview, not just a subject
   Bolton Central Islamic Society · 25 December 2026

   WHY THIS CHANGES db/132
   ------------------------
   db/132 made imam_advice_list() return the reference, the subject and the
   state, and nothing of what the person actually wrote. The reasoning was
   that a screen left open on a desk should not show a confidential question
   just by sitting there; the full text only ever arrived through
   imam_advice_read(), a call that also writes an audit row.

   The masjid has now asked for less clicking to triage which questions need
   an urgent answer — the subject line alone ("I Want To Get Married") often
   is not enough to tell. The agreed middle ground is a short preview, not
   the full question: trimmed to roughly the first line, long enough to
   triage by, short enough that it is not the whole of what somebody wrote in
   confidence.

   WHAT STILL DOES NOT APPEAR IN THE LIST, on purpose: the person's name,
   phone number, email address, and anything past the preview's length. Those
   still arrive only from imam_advice_read(), which still writes the audit
   row — reading a preview to triage is not the same act as opening a
   question, and is not logged as one.
   ============================================================================= */
create or replace function public.imam_advice_list()
returns jsonb language plpgsql stable security definer
set search_path = public, pg_temp as $$
declare v_masjid uuid;
begin
  if not public.verified_imam() then
    return jsonb_build_object('allowed', false);
  end if;
  v_masjid := public.current_masjid();
  return jsonb_build_object(
    'allowed', true,
    'waiting', (select count(*) from public.advice_requests
                 where masjid_id = v_masjid and state = 'open'),
    'unread',  (select count(*) from public.advice_requests
                 where masjid_id = v_masjid and unread_for_imam),
    'requests', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', r.id, 'reference', r.reference, 'subject', r.subject,
               'state', r.state, 'submitted_at', r.submitted_at,
               'last_activity_at', r.last_activity_at,
               'unread', r.unread_for_imam,
               'preview', case
                 when length(regexp_replace(coalesce(r.body, ''), '\s+', ' ', 'g')) > 140
                   then left(regexp_replace(r.body, '\s+', ' ', 'g'), 140) || '…'
                 else regexp_replace(coalesce(r.body, ''), '\s+', ' ', 'g')
               end,
               'answers', (select count(*) from public.advice_answers a
                            where a.request_id = r.id))
             order by (r.state = 'open') desc, r.last_activity_at desc, r.id)
        from public.advice_requests r
       where r.masjid_id = v_masjid), '[]'::jsonb));
end $$;
revoke all on function public.imam_advice_list() from public, anon, authenticated;
grant execute on function public.imam_advice_list() to authenticated;
comment on function public.imam_advice_list() is
  'The imam''s inbox list: reference, subject, state and now a short (~140 char) preview of the question, trimmed to one line. Still not the person''s name, phone, email or the rest of the text — those arrive only from imam_advice_read(), which is audited; this is not.';
