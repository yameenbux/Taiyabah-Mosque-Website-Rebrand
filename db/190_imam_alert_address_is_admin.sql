/* =============================================================================
   Imam question alerts — admin@taiyabahmasjid.com, not noreply@taiyabahmosque.co.uk
   Bolton Central Islamic Society · 25 December 2026

   db/189 set app_settings.advice_alert_email to the masjid's one.com sending
   mailbox so the alert was not tied to one person's own inbox. The masjid has
   since asked for it at admin@taiyabahmasjid.com instead. Same mechanism,
   different value — see db/189 for why this is a setting and not a change to
   anybody's profiles.email/auth.users.email.
   ============================================================================= */
update public.app_settings
   set value = 'admin@taiyabahmasjid.com'
 where masjid_id = 'f1a55e9e-2215-4831-b9b9-c257e9b1fe0e'
   and key = 'advice_alert_email';
