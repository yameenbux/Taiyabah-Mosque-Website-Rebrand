-- ===========================================================================
--  188_tell_the_office_about_app_issues.sql — a problem reported from the app
--  reaches a person, instead of sitting unread in a table.
--
--  report_app_issue() (the app's Help -> "Report a problem", and the crash
--  boundary) has been writing rows into public.app_issues for a while. Nothing
--  watched the table. No email, no admin screen — the only way to see a report
--  was to open the database. A report came in on 21 December 2026 about prayer
--  reminders arriving late and sat unseen; that is the gap this closes, and it
--  is the same question db/035 asked of every form: "and then who is told?"
--
--  THE SAME MECHANISM AS EVERY OTHER FORM. notify_the_office() is the generic
--  AFTER INSERT trigger function already on nikah_requests, charity_collections
--  and the rest: it reads the masjid's notify URL, key and secret from
--  app_settings by new.masjid_id and POSTs {type, table, record} to the notify
--  Edge Function. app_issues carries masjid_id (report_app_issue sets it), so
--  the trigger needs nothing new — only attaching. The service-role JWT and the
--  shared secret stay in app_settings, never in this file.
--
--  notify learns the app_issues table in supabase/functions/notify/{index.ts,
--  messages.ts} and sends ONE office email per report: the device, the OS, the
--  app version, the screen, the breadcrumb trail and the words the person
--  typed. No name or number — report_app_issue does not collect them (see
--  native/src/report-problem.jsx), so there is nothing to leak and no public
--  email to send. DEPLOY THE notify THAT KNOWS app_issues BEFORE this runs — a
--  trigger firing at a function that does not recognise the table is harmless
--  ("nothing to send for this") but silent, which is the very failure this
--  file is about.
--
--  Rate limiting is already handled: app_issues_rate_limit_trg caps how often a
--  device may report, so this cannot become a flood of office email.
--
--  Prerequisites: app_issues, notify_the_office(), and a deployed notify that
--  knows the table. All present in production when this was applied.
-- ===========================================================================

begin;

drop trigger if exists notify_the_office_trg on public.app_issues;
create trigger notify_the_office_trg
  after insert on public.app_issues
  for each row execute function public.notify_the_office();

commit;
