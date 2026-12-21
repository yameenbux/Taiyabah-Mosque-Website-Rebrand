/* ===========================================================================
   Taiyabah Masjid — notify
   Bolton Central Islamic Society · Registered charity 1041569

   One place that sends the masjid's transactional email. Called by:

     - stripe-webhook, server to server, when a deposit or a nikāḥ fee is
       recorded — including when the money has to go back
     - a Supabase database webhook on INSERT into nikah_requests
     - a Supabase database webhook on INSERT into charity_collections,
       admission_applications, course_registrations, foodbank_volunteers and
       vacancy_applications
     - invite-user, when an administrator invites somebody to a staff account
       or sends them a password reset
     - a trigger on INSERT into madrasah_concerns (179), telling whoever
       holds the safeguarding_lead role a concern has been raised

   EVERY FORM ON THE WEBSITE IS IN THAT LIST, AND THAT IS THE POINT. Three of
   them were added on 15 September 2026 after somebody asked, of each form
   that writes a row, "and then who is told?" For madrasah admissions, course
   registrations and foodbank volunteers the answer had been nobody: not the
   office, not the person who filled it in. If a form is ever added to this
   site and does not appear above, it is almost certainly telling nobody too.

   WHY one.com AND NOT A THIRD-PARTY EMAIL SERVICE
   -----------------------------------------------
   Because the masjid already pays for one.com, the sign-in emails already go
   through it, and every extra account is another credential, another login and
   another paragraph in the handover document that somebody has to keep alive
   after Yameen steps back. Fewer moving parts beats marginally better tooling
   for an organisation with no technical staff.

   The cost of that choice, stated plainly so nobody is surprised:

     1. Supabase's own guide for sending mail from an Edge Function uses an
        HTTPS API, not SMTP, and their docs say nothing either way about raw
        TCP from a function. This is therefore the less-travelled path. If it
        does not work it will not work on the FIRST deploy — see /selftest
        below, which exists precisely so that is found in a minute rather than
        discovered when a booking is missed.
     2. one.com gives no bounce or delivery reporting. A message accepted by
        their server and then rejected by the recipient is invisible. So every
        failure THIS function can see is written to admin_audit — that is the
        only feedback the masjid gets, and it is why it is there.
     3. The credential is a mailbox password, not a send-only key. It must be
        the noreply@ mailbox and nothing else: that mailbox holds no mail, so
        a leak exposes nothing to read.

   WHAT IS DELIBERATELY NOT SENT
   -----------------------------
   The hirer's home address; a charity collection's trustee; and ANYTHING AT
   ALL ABOUT A CHILD on a madrasah application — names, dates of birth,
   schools, SEND status, EHCP, allergies, medical conditions. Most of that
   last group is special category data under Article 9 and none of it goes to
   a mail provider or into a shared inbox. See messages.ts.

   SECURITY
   --------
   This is a public URL. It does nothing at all without the shared secret, and
   the public-facing address it sends to is only ever one the person gave for
   their own booking — never a list, never a bcc. The one exception is the
   staff invitation, which has its own fence; see that branch below.

   Secrets (Edge Functions -> notify -> Secrets):
       NOTIFY_SECRET   a long random string, also given to whoever calls this
       SMTP_HOST       send.one.com
       SMTP_PORT       465          (implicit TLS; 587 also works)
       SMTP_USER       noreply@taiyabahmosque.co.uk
       SMTP_PASS       that mailbox's password
       MAIL_FROM       noreply@taiyabahmosque.co.uk
       MAIL_TO         office@… , someone-else@…    (comma separated)
       PORTAL_URL      https://…/venue/

   Deploy:
       supabase functions deploy notify --no-verify-jwt
   =========================================================================== */

import { SMTPClient } from "https://deno.land/x/denomailer@1.6.0/mod.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import {
  type Event, concernAlertMessage, healthAlertMessage, imamAlertMessage,
  officeMessage, publicMessage, staffInviteMessage,
} from "./messages.ts";

const SECRET     = Deno.env.get("NOTIFY_SECRET") ?? "";
const SMTP_HOST  = Deno.env.get("SMTP_HOST")     ?? "send.one.com";
const SMTP_PORT  = Number(Deno.env.get("SMTP_PORT") ?? "465");
const SMTP_USER  = Deno.env.get("SMTP_USER")     ?? "";
const SMTP_PASS  = Deno.env.get("SMTP_PASS")     ?? "";
const MAIL_FROM  = Deno.env.get("MAIL_FROM")     ?? SMTP_USER;
const MAIL_TO    = Deno.env.get("MAIL_TO")       ?? "";
//  Iʿtikāf bookings go to their own inbox, not the general office list, and
//  the person's confirmation invites a reply there. A masjid address on the
//  masjid's own one.com domain, so From and Reply-To are both authentic — no
//  third-party sending domain to verify. Overridable by a secret, defaulted
//  so the function works the moment it is deployed.
const BOOKINGS_TO = Deno.env.get("BOOKINGS_TO")  ?? "bookings@taiyabahmosque.co.uk";
const PORTAL_URL = Deno.env.get("PORTAL_URL")    ?? "";
const SELF_URL   = Deno.env.get("SUPABASE_URL")  ?? "";

// Used only to record a send that failed. Provided by the platform.
const db = createClient(
  Deno.env.get("SUPABASE_URL") ?? "",
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
  { auth: { persistSession: false } },
);

const officeList = () =>
  MAIL_TO.split(",").map((s) => s.trim()).filter(Boolean);

/*  PORTAL_URL points at /venue/, which is the page the office wants and the
    one page an imam cannot open. The front door is derived from it rather than
    configured separately, so there is no second setting to get wrong — and if
    PORTAL_URL is ever unset or malformed this returns nothing and the email
    goes out without a button instead of carrying the word "undefined". */
const portalFrontDoor = () => {
  try { return new URL(PORTAL_URL).origin + "/portals/"; }
  catch { return ""; }
};

/* ---------------------------------------------------------------------------
   Sending

   A fresh connection per message. Reusing one across invocations sounds
   thriftier but an Edge Function may be frozen between calls, and a half-open
   SMTP socket fails in ways that are very hard to read in a log. At a handful
   of emails a week this costs nothing.

   Implicit TLS on 465 by default rather than STARTTLS on 587: it is one fewer
   negotiation to go wrong, and one.com supports both.
   --------------------------------------------------------------------------- */
async function send(to: string[], subject: string, html: string, text: string,
                    replyTo?: string) {
  if (!to.length) return { ok: false, why: "no recipient" };

  const client = new SMTPClient({
    connection: {
      hostname: SMTP_HOST,
      port: SMTP_PORT,
      tls: SMTP_PORT === 465,
      auth: { username: SMTP_USER, password: SMTP_PASS },
    },
  });

  try {
    // One message per recipient. The office must never appear in a header the
    // hirer can read, and one hirer must never see another's address.
    for (const address of to) {
      await client.send({
        from: MAIL_FROM.includes("<") ? MAIL_FROM : `Taiyabah Masjid <${MAIL_FROM}>`,
        to: address,
        //  A Reply-To only where one is given. A booking confirmation points
        //  the person at the inbox that handles it; everything else is left
        //  to reply to From, which is the behaviour every other message has
        //  always had.
        ...(replyTo ? { replyTo } : {}),
        subject,
        content: text,
        html,
      });
    }
    return { ok: true, why: "" };
  } catch (err) {
    return { ok: false, why: (err as Error).message.slice(0, 200) };
  } finally {
    try { await client.close(); } catch { /* already gone */ }
  }
}

/* one.com tells us nothing after a message is accepted, so a failure this
   function CAN see is the only feedback there is. It goes where the office
   already looks for things that need a human. */
async function recordFailure(kind: string, reference: string | null,
                             who: string, why: string) {
  console.error(`notify: FAILED ${kind} ${reference ?? ""} to ${who} — ${why}`);
  try {
    await db.from("admin_audit").insert({
      action: "notification_failed",
      detail: { kind, reference, recipient: who, error: why },
    });
  } catch (err) {
    // Nothing left to try. The log line above is the last record.
    console.error("notify: could not even record the failure —", (err as Error).message);
  }
}

/* Turn whatever called us into the one shape messages.ts understands.
   A database webhook posts {type, table, record}; stripe-webhook posts an
   event directly. Both end up here. */
export function toEvent(body: Record<string, unknown>): Event | null {
  if (body.type === "INSERT" && body.table === "nikah_requests") {
    const r = (body.record ?? {}) as Record<string, unknown>;
    return {
      kind: "nikah_requested",
      reference: r.reference as string,
      booking_date: r.preferred_date as string,
      slot: r.slot as string,
      name: r.contact_name as string,
      phone: r.contact_phone as string,
      email: r.contact_email as string,
    };
  }

  if (body.type === "INSERT" && body.table === "app_issues") {
    const r = (body.record ?? {}) as Record<string, unknown>;
    return {
      kind: "app_issue_reported",
      device: r.device as string,
      os_version: r.os_version as string,
      app_version: r.app_version as string,
      app_screen: r.screen as string,
      issue_note: r.note as string,
      log: r.log as string,
    };
  }

  if (body.type === "INSERT" && body.table === "itikaf_bookings") {
    const r = (body.record ?? {}) as Record<string, unknown>;
    return {
      kind: "itikaf_booked",
      reference: r.reference as string,
      name: r.name as string,
      phone: r.phone as string,
      email: r.email as string,
      outcome: r.outcome as string,
    };
  }

  if (body.type === "INSERT" && body.table === "charity_collections") {
    const r = (body.record ?? {}) as Record<string, unknown>;
    return {
      kind: "charity_requested",
      reference: r.reference as string,
      booking_date: r.requested_date as string,
      org_name: r.org_name as string,
      name: r.collector_name as string,
      phone: r.org_phone as string,
      email: r.org_email as string,
      charity_number: (r.charity_number as string) ?? null,
      collector_paid: r.collector_paid === true,
      // The trustee's name, number and email are deliberately NOT carried.
      // They belong to somebody who did not fill the form in; the office
      // rings them from the portal, where the outcome is recorded anyway.
      // Same rule as the hirer's home address — see messages.ts.
    };
  }

  if (body.type === "INSERT" && body.table === "admission_applications") {
    const r = (body.record ?? {}) as Record<string, unknown>;
    return {
      kind: "admission_requested",
      reference: r.reference as string,
      academic_year: r.academic_year as string,
      name: [r.parent_first_name, r.parent_surname]
              .map((x) => (x ?? "").toString().trim()).filter(Boolean).join(" "),
      phone: (r.mobile as string) || (r.telephone as string) || null,
      email: r.email as string,
      // The home address is NOT carried, and neither is anything about a
      // child — they are in admission_students, a different table this
      // webhook never sees. Dates of birth, schools, SEND, EHCP, allergies
      // and medical conditions stay in the portal. See messages.ts.
    };
  }

  if (body.type === "INSERT" && body.table === "course_registrations") {
    const r = (body.record ?? {}) as Record<string, unknown>;
    return {
      kind: "course_registered",
      reference: r.reference as string,
      course_name: (r.course_key as string) ?? null,
      cohort: (r.cohort as string) ?? null,
      // 'place' or 'waiting'. The database decides this, not the email, and
      // getting it wrong means somebody turns up to a full room.
      outcome: (r.outcome as string) ?? null,
      name: [r.first_name, r.surname]
              .map((x) => (x ?? "").toString().trim()).filter(Boolean).join(" "),
      phone: r.mobile as string,
      email: r.email as string,
      // `experience` and `notes` are free text the person typed. They are not
      // carried: the office reads them in the portal.
    };
  }

  if (body.type === "INSERT" && body.table === "foodbank_volunteers") {
    const r = (body.record ?? {}) as Record<string, unknown>;
    return {
      kind: "volunteer_registered",
      reference: r.reference as string,
      name: r.full_name as string,
      phone: r.phone as string,
      // NULLABLE. A volunteer who gave no email gets no confirmation, and
      // publicMessage already refuses to build one without an address.
      email: (r.email as string) ?? null,
      preferred_contact: (r.preferred_contact as string) ?? null,
      frequency: (r.frequency as string) ?? null,
      sunday_mornings: r.sunday_mornings === true,
      // Age, gender and `skills` are deliberately not carried.
    };
  }

  if (body.type === "INSERT" && body.table === "vacancy_applications") {
    const r = (body.record ?? {}) as Record<string, unknown>;
    return {
      kind: "vacancy_applied",
      reference: r.reference as string,
      name: r.full_name as string,
      phone: r.phone as string,
      email: r.email as string,
      category: r.category as string,
      // `message` — whatever the applicant wrote about themselves — is
      // deliberately not carried. See messages.ts's comment on the field.
    };
  }

  if (body.type && body.table) return null;   // some other table — not ours

  const kind = body.kind as Event["kind"];
  if (!kind) return null;
  return body as unknown as Event;
}

Deno.serve(async (req) => {
  // Always 200 once we recognise the caller. A non-2xx makes Supabase retry,
  // and a retry storm means the office gets the same booking emailed to them
  // over and over — which is how people learn to ignore these.
  const ok = (note: string) =>
    new Response(JSON.stringify({ ok: true, note }), {
      status: 200, headers: { "content-type": "application/json" },
    });

  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });

  if (!SECRET || req.headers.get("x-notify-secret") !== SECRET) {
    console.warn("notify: rejected, bad or missing x-notify-secret");
    return new Response("Unauthorized", { status: 401 });
  }

  if (!SMTP_USER || !SMTP_PASS) {
    console.error("notify: not configured — set SMTP_USER and SMTP_PASS");
    // `sent:false` alongside the usual ok:true. The webhook callers ignore the
    // body entirely, but invite-user reads it, and "ok" has to stop meaning
    // "delivered" for a caller that then tells a human it was emailed.
    return new Response(JSON.stringify({ ok: true, sent: false, note: "not configured" }),
      { status: 200, headers: { "content-type": "application/json" } });
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return ok("unreadable body");
  }

  /* --- the selftest ------------------------------------------------------
     Sending mail over SMTP from an Edge Function is the less-travelled path,
     so this exists to answer "does it work at all?" in one minute rather than
     by waiting for a booking that never gets emailed. It reports the real
     error back to the caller instead of only logging it.

     It still needs the secret, and it only ever sends to MAIL_TO — never to
     an address supplied in the request. */
  if (body.kind === "selftest") {
    const r = await send(officeList(),
      "Test — Taiyabah Masjid website",
      "<p>This is a test from the masjid website. If you are reading it, " +
      "booking alerts will work.</p>",
      "This is a test from the masjid website. If you are reading it, " +
      "booking alerts will work.");
    console.log(`notify: selftest -> ${r.ok ? "sent" : r.why}`);
    return new Response(JSON.stringify({
      ok: r.ok,
      note: r.ok ? `sent to ${officeList().join(", ")}` : r.why,
      host: `${SMTP_HOST}:${SMTP_PORT}`,
    }), { status: 200, headers: { "content-type": "application/json" } });
  }

  /* --- the health check (db/122, db/130, db/149) -------------------------
     health_watch() has posted this every time the result changes since
     before this function existed, and nothing here ever read it — it fell
     through to toEvent() returning null, every single time. See the long
     comment on healthAlertMessage() in messages.ts for why this is the
     only place a human ever sees the result at all right now. */
  if (body.kind === "health_alert") {
    const status = String(body.status ?? "fail");
    const names  = Array.isArray(body.failing) ? body.failing.map(String) : [];
    const checks = Array.isArray(body.checks)
      ? body.checks as { check?: string; detail?: string }[]
      : [];
    const failing = names.map((name) => ({
      check: name,
      detail: checks.find((c) => c.check === name)?.detail ?? "(no detail given)",
    }));
    const m = healthAlertMessage(status, failing);
    const r = await send(officeList(), m.subject, m.html, m.text);
    if (!r.ok) await recordFailure("health_alert", null, "office", r.why);
    console.log(`notify: health_alert (${status}, ${failing.length} failing) — ` +
                `${r.ok ? "sent" : r.why}`);
    return ok(r.ok ? "office told" : r.why);
  }

  /* --- a staff invitation, or a password reset ---------------------------
     The only message this function sends to an address the CALLER supplies.
     Everything else goes to MAIL_TO or to the contact on a booking that is
     already in the database, so this one needs its own fence.

     THE FENCE IS ON THE LINK, NOT ON THE RECIPIENT. Restricting who it can be
     sent to would not help — an invitation is by definition for somebody not
     yet in the database. What matters is that the thing being sent cannot be
     attacker-chosen. So the link must be a one-time sign-in URL on THIS
     project's own Supabase domain. With that rule in place, the worst anybody
     holding a leaked NOTIFY_SECRET can send from the masjid's address is a
     genuine Supabase link for this project — and making one of those already
     requires the service key.

     Without it, notify would be an open relay for "click here to sign in"
     emails carrying the masjid's name, SPF and DKIM. That is a far worse
     thing to leak than a booking alert. */
  if (body.kind === "staff_invite") {
    const to     = String(body.email ?? "").trim();
    const link   = String(body.link ?? "").trim();
    const name   = String(body.name ?? "").trim();
    const byWhom = String(body.invited_by ?? "").trim();
    const says   = Array.isArray(body.says) ? body.says.map(String) : [];

    const bad = (why: string) => {
      console.warn(`notify: staff_invite refused — ${why}`);
      return new Response(JSON.stringify({ ok: true, sent: false, note: why }),
        { status: 200, headers: { "content-type": "application/json" } });
    };

    if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(to)) return bad("not an email address");
    if (!name) return bad("no name");
    // The `!SELF_URL` half is not belt and braces: if SUPABASE_URL were ever
    // unset, `${undefined}/auth/v1/` would be the string "undefined/auth/v1/"
    // and the fence would simply be a different, weaker rule rather than an
    // error anybody notices.
    if (!SELF_URL || !link.startsWith(`${SELF_URL}/auth/v1/`)) {
      return bad("the link is not a sign-in link for this project");
    }

    const m = staffInviteMessage({
      name, link, invitedBy: byWhom || "An administrator",
      says: says.length ? says : ["the masjid portal"],
      existing: body.existing === true,
      //  A reset uses the same Supabase recovery link as an invitation to an
      //  existing account, so without this flag the person would be told they
      //  had been "given access" they already had.
      reset: body.reset === true,
    });

    const r = await send([to], m.subject, m.html, m.text);
    if (!r.ok) await recordFailure("staff_invite", null, to, r.why);
    return new Response(JSON.stringify({ ok: true, sent: r.ok, note: r.why }),
      { status: 200, headers: { "content-type": "application/json" } });
  }

  /* --- a safeguarding concern (091/179) -----------------------------------
     SAME FENCE AS THE IMAMS' ADVICE INBOX BELOW, ONE KIND NOT TWO, AND
     STRICTER STILL. The database posts {kind, request_id, masjid_id} and
     nothing else — not what_happened, not the child, not who raised it.
     concern_for_notify() hands back only a reference; the recipients come
     from concern_alert_addresses(), which asks who holds the
     safeguarding_lead role — never from the request. There is no "answer"
     branch the way advice has one: a concern's outcome is recorded in the
     portal by update_concern_status(), not emailed anywhere. */
  if (body.kind === "concern_raised") {
    const id = String(body.request_id ?? "");
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
      console.warn("notify: concern_raised event with no usable request id");
      return ok("no request id");
    }

    const { data: concern, error: cErr } =
      await db.rpc("concern_for_notify", { p_id: id });
    if (cErr || !concern) {
      console.warn(`notify: concern ${id} — ${cErr?.message ?? "no such concern"}`);
      return ok("no such concern");
    }

    const { data: addrs, error: addrErr } =
      await db.rpc("concern_alert_addresses", { p_masjid: concern.masjid_id });
    const to: string[] = Array.isArray(addrs) ? addrs : [];
    if (addrErr || !to.length) {
      //  NOBODY HOLDS THE ROLE. Unlike request_imam_advice(), raise_concern()
      //  has no reason to refuse outright — a teacher raising a concern must
      //  never be blocked by a staffing gap elsewhere — so this state is
      //  reachable, and it must be on the record rather than silent.
      await recordFailure("concern_raised", concern.reference ?? null,
        "safeguarding_lead", addrErr?.message ?? "nobody holds the safeguarding_lead role");
      console.warn(`notify: concern ${concern.reference} — no safeguarding lead to tell`);
      return ok("no safeguarding lead to tell");
    }

    const m = concernAlertMessage({
      kind: "concern_raised",
      reference: concern.reference,
      portal: portalFrontDoor() || null,
    });
    const r = await send(to, m.subject, m.html, m.text);
    if (!r.ok) await recordFailure("concern_raised", concern.reference ?? null, "safeguarding_lead", r.why);
    console.log(`notify: concern_raised ${concern.reference} — ${r.ok ? "sent" : r.why}`);
    return ok(r.ok ? "safeguarding lead told" : r.why);
  }

  /* --- the imams' advice inbox (db/132) ----------------------------------
     TWO KINDS, AND NEITHER OF THEM IS TRUSTED WITH ANYTHING BUT AN ID.

     The database posts {kind, request_id} and nothing else — no question, no
     name, no address — so a confidential question never travels through
     pg_net's queue. Everything this branch sends, and everybody it sends to,
     is read back out of the database here. That keeps the fence the
     staff_invite branch describes above: the recipient is not attacker-chosen
     even if NOTIFY_SECRET leaks, because it is not in the request at all.

     advice_waiting is NOT handled here. It is a count to the office and goes
     down the ordinary path, where officeMessage draws it and publicMessage
     declines it for want of an address. */
  if (body.kind === "advice_requested" || body.kind === "advice_answered") {
    const id = String(body.request_id ?? "");
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
      console.warn("notify: advice event with no usable request id");
      return ok("no request id");
    }

    const { data: req, error: reqErr } =
      await db.rpc("advice_for_notify", { p_request: id });
    if (reqErr || !req) {
      //  A request that is not there is not an error worth retrying: the most
      //  likely cause is that it was purged. The id is safe to log; nothing
      //  about the person is.
      console.warn(`notify: advice ${id} — ${reqErr?.message ?? "no such request"}`);
      return ok("no such request");
    }

    const front = portalFrontDoor();

    if (body.kind === "advice_requested") {
      const { data: addrs, error: addrErr } =
        await db.rpc("advice_alert_addresses", { p_masjid: req.masjid_id });
      const to: string[] = Array.isArray(addrs) ? addrs : [];
      if (addrErr || !to.length) {
        //  NOBODY HOLDS THE ROLE. request_imam_advice() refuses in that state,
        //  so this should be unreachable — but if it happens, the question is
        //  sitting unread and that must be on the record. advice_chase() is
        //  what eventually tells the office.
        await recordFailure("advice_requested", req.reference ?? null,
          "imam", addrErr?.message ?? "nobody holds the imam role");
        return ok("no imam to tell");
      }
      const m = imamAlertMessage({
        kind: "advice_requested",
        reference: req.reference,
        portal: front || null,
      });
      const r = await send(to, m.subject, m.html, m.text);
      if (!r.ok) await recordFailure("advice_requested", req.reference ?? null, "imam", r.why);
      console.log(`notify: advice_requested ${req.reference} — ${r.ok ? "sent" : r.why}`);
      return ok(r.ok ? "told the imam" : r.why);
    }

    //  THE ANSWER, to the address on the request and to no other.
    const m = publicMessage({
      kind: "advice_answered",
      reference: req.reference,
      name: req.name,
      email: req.email,
      subject: req.subject,
      answer: req.answer,
    });
    if (!m) {
      console.warn(`notify: advice_answered ${req.reference} — nothing to send`);
      return ok("nothing to send");
    }
    const r = await send([req.email], m.subject, m.html, m.text);
    //  Deliberately not logging the address, the same rule as a hirer's.
    if (!r.ok) await recordFailure("advice_answered", req.reference ?? null, "asker", r.why);
    console.log(`notify: advice_answered ${req.reference} — ${r.ok ? "sent" : r.why}`);
    return ok(r.ok ? "answer sent" : r.why);
  }

  const event = toEvent(body);
  if (!event) return ok("nothing to send for this");

  event.portal = event.portal ?? PORTAL_URL;

  /*  A course is stored by key — 'arabic', 'ghusl' — and "Your place is
      booked - arabic" is not something to send to a person. This turns the
      key into the course's real name.

      BEST EFFORT ON PURPOSE. If the lookup fails for any reason the key is
      used and the email still goes. A slightly ugly email is enormously
      better than no email, and this whole function exists because a form once
      told nobody anything.

      It needs `grant select on public.courses to service_role` — see
      db/035. service_role bypasses RLS but a GRANT is a different thing, and
      this repository has now been caught by that three times. */
  if (event.kind === "course_registered" && event.course_name) {
    try {
      const { data } = await db.from("courses").select("name")
        .eq("key", event.course_name).maybeSingle();
      if (data?.name) event.course_name = data.name as string;
    } catch (err) {
      console.warn("notify: could not resolve the course name —", (err as Error).message);
    }
  }

  const results: string[] = [];

  //  Iʿtikāf is handled by its own inbox. Its office copy goes to BOOKINGS_TO
  //  rather than the general office list, and both messages carry a Reply-To
  //  there so a reply reaches the people who run the bookings. Every other
  //  kind keeps the behaviour it has always had: office list, no Reply-To.
  const isBooking    = event.kind === "itikaf_booked";
  const officeTo     = isBooking ? [BOOKINGS_TO] : officeList();
  const bookingReply = isBooking ? BOOKINGS_TO : undefined;

  const office = officeMessage(event);
  if (office) {
    const r = await send(officeTo, office.subject, office.html, office.text, bookingReply);
    results.push(`office:${r.ok ? "sent" : r.why}`);
    if (!r.ok) {
      await recordFailure(event.kind, event.reference ?? null, "office", r.why);
    }
  }

  // Only ever to the address this person gave, about their own booking.
  const theirs = publicMessage(event);
  if (theirs && event.email) {
    const r = await send([event.email], theirs.subject, theirs.html, theirs.text, bookingReply);
    results.push(`hirer:${r.ok ? "sent" : r.why}`);
    if (!r.ok) {
      // Deliberately not logging which address. The failure needs recording;
      // the person's email does not need to sit in an audit table for it.
      await recordFailure(event.kind, event.reference ?? null, "hirer", r.why);
    }
  }

  console.log(`notify: ${event.kind} ${event.reference ?? ""} — ${results.join(" ") || "nothing sent"}`);
  return ok(results.join(" ") || "nothing sent");
});
