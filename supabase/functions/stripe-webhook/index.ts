// ===========================================================================
//  stripe-webhook — records a payment made to the masjid
//  Taiyabah Masjid · Bolton Central Islamic Society · Charity 1041569
//
//  ONE ENDPOINT, THREE KINDS OF PAYMENT, decided by client_reference_id:
//      HH-26-0001   hall hire deposit -> mark_deposit_paid()
//      NK-26-0001   nikāḥ fee         -> mark_nikah_fee_paid()
//      MF-26-0042   masjid membership -> mark_membership_fee_paid()
//      DN-…         a donation with a reference already made
//      general|sadaqah|lillah|newbuild
//                   a donation from the DONATE PAGE -> record_public_donation()
//
//  THE LAST ONE IS WHY THE MASJID'S FIRST REAL PAYMENT WENT MISSING. The
//  donate page sends the PURPOSE as client_reference_id, because a Stripe
//  Payment Link cannot carry anything else in its URL. But this function was
//  already routing on the first three characters of that same field, so
//  "sadaqah" matched nothing and no donation was recorded. A purpose has no
//  prefix and never will, so it is checked BEFORE the prefix table. The
//  reference is minted by the DATABASE — donations.reference is UNIQUE, so a
//  fixed "DN-sadaqah" would collide on the second one. See db/032.
//
//  Rules that are easy to get wrong and expensive to get wrong:
//    1. VERIFY THE SIGNATURE FIRST. Without it, anybody who finds this URL
//       can mark any booking paid by posting some JSON. constructEventAsync,
//       because Deno has no synchronous crypto and the sync version silently
//       fails here.
//    2. ALWAYS RETURN 200 ONCE THE SIGNATURE IS GOOD. Stripe retries a non-2xx
//       for days; a retry storm buries the real problem.
//    3. AND THE AUDIT WRITE HAS TO ACTUALLY WORK. Until 032 service_role held
//       no INSERT on admin_audit and no USAGE on its sequence, so every "money
//       arrived that I cannot match" row was silently discarded.
//
//  RULE 3 BROKE A SECOND TIME, AND NOBODY FOUND OUT FOR A FORTNIGHT.
//  admin_audit gained masjid_id NOT NULL with no default. This function was
//  still inserting into that table directly, with no masjid_id, so every
//  safety-net row failed with 23502 from 17 September 2026 — and because the
//  result of that insert was never checked, the failure was thrown away and
//  Stripe was told 200. On 2 October alone, FORTY-TWO paid checkout sessions
//  arrived with no reference and left no trace in the masjid's systems.
//
//  Two things changed as a result, and both matter more than the fix itself:
//    * Audit rows are written through record_unmatched_payment(), a function
//      that owns the masjid_id question. A webhook that writes to a TABLE
//      inherits every future change to that table's shape; one that calls a
//      function does not.
//    * EVERY audit write is now checked and shouts if it fails. An unchecked
//      write is not a safety net. It is a safety net with a hole in it that
//      nobody can see, which is worse than none, because people trust it.
//
//  Deploy:  supabase functions deploy stripe-webhook --no-verify-jwt
//  --no-verify-jwt is REQUIRED: Stripe does not send a Supabase JWT.
//
//  Secrets — none is the Stripe API key:
//      STRIPE_WEBHOOK_SECRET / STRIPE_WEBHOOK_SECRET_TEST  whsec_…
//      SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY (from the platform)
//  Verifying a signature is a local HMAC and never calls Stripe. Do not add
//  an sk_live_ "just in case": it can issue refunds and read every customer.
//
//  In Stripe, subscribe the endpoint to `checkout.session.completed`,
//  `invoice.paid` AND `payment_intent.succeeded`.
//
//  invoice.paid EXISTS BECAUSE checkout.session.completed IS NOT ENOUGH FOR
//  A STANDING GIFT. "Monthly" and "Friday Pay" on the donate page are
//  Stripe Payment Links running in SUBSCRIPTION mode — the only way Stripe
//  does a recurring charge. checkout.session.completed fires once, when the
//  donor signs up. Every charge after that fires invoice.paid instead, and
//  until this file nothing here was listening for it: a donor's first £10
//  a month was recorded, and every £10 after it left no row in `donations`
//  and no row in `admin_audit` either — Stripe never called this endpoint
//  for it, so even the safety net never saw it. See db/152.
//
//  payment_intent.succeeded EXISTS FOR THE CARD MACHINE, which creates a
//  PaymentIntent directly with no Checkout Session behind it at all. It is
//  filtered to payment_method_types containing `card_present` — a web
//  Checkout payment's own underlying PaymentIntent also fires this event,
//  and that one is already recorded via checkout.session.completed, so
//  acting on every payment_intent.succeeded would record every online
//  donation twice. See db/153.
// ===========================================================================

import { readGiftAid, donorDetails } from "./giftaid.ts";
import Stripe from "https://esm.sh/stripe@14.21.0?target=deno";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

// The empty key is not an oversight. This client is only ever used for
// constructEventAsync(), which verifies an HMAC locally and makes no request
// to Stripe — verified against stripe@14.21.0, where an empty key verifies a
// good signature and still rejects a forged one.
const stripe = new Stripe("", {
  apiVersion: "2024-06-20",
  httpClient: Stripe.createFetchHttpClient(),
});

/* WHICH MASJID SENT THIS, and why it is derived from the signing secret.
 *
 * Each masjid takes its own money, through its own Stripe account, so each
 * has its own webhook signing secret. The secret that verifies a delivery is
 * therefore the identity of the masjid that sent it — and that is the whole
 * point: a forged delivery cannot claim to be another masjid, because the
 * name never comes out of the request body. It comes out of an HMAC only the
 * real Stripe account can produce.
 *
 * Adding a masjid is an environment variable and a Stripe endpoint. It is not
 * a code change and not a deploy:
 *
 *     STRIPE_WEBHOOK_SECRET__BOLTON_WELFARE        whsec_…   live
 *     STRIPE_WEBHOOK_SECRET__BOLTON_WELFARE_TEST   whsec_…   test
 *
 * The part after the double underscore is the slug in upper case with hyphens
 * written as underscores, because an environment variable name cannot contain
 * a hyphen. A slug is ^[a-z][a-z0-9-]*$ and may never contain an underscore,
 * so translating it back is unambiguous.
 *
 * The two original unsuffixed names are kept and mean Taiyabah, so this
 * deploys without touching the configuration already in place. */
type Signer = { masjid: string; secret: string };

function signers(): Signer[] {
  const out: Signer[] = [];
  for (const key of ["STRIPE_WEBHOOK_SECRET", "STRIPE_WEBHOOK_SECRET_TEST"]) {
    const secret = Deno.env.get(key);
    if (secret) out.push({ masjid: "taiyabah", secret });
  }
  /* GUARDED, because this runs at module load and a throw here would take the
     whole function down — every delivery for every masjid, including the two
     named secrets above that were read perfectly well a line earlier.

     Deno.env.toObject() needs blanket env access. Deno.env.get() needs only
     the one variable, so a runtime that grants env by allow-list would serve
     the loop above and throw on this one. Whether Supabase grants it wholesale
     was not verifiable from here, and "it probably works" is not a good enough
     reason to risk the payment path.

     So a failure here costs the ability to find ADDITIONAL masajid, and
     nothing else: Taiyabah keeps working on the unsuffixed names. */
  try {
    for (const [key, secret] of Object.entries(Deno.env.toObject())) {
      const m = /^STRIPE_WEBHOOK_SECRET__([A-Z0-9_]+?)(_TEST)?$/.exec(key);
      if (m && secret) {
        out.push({ masjid: m[1].toLowerCase().replaceAll("_", "-"), secret });
      }
    }
  } catch (err) {
    console.error(
      "stripe-webhook: could not enumerate the environment, so only the " +
      "unsuffixed secrets are available. Any other masjid's webhook will be " +
      `rejected until this is fixed. ${(err as Error).message}`,
    );
  }
  return out;
}

const SECRETS = signers();

const db = createClient(
  Deno.env.get("SUPABASE_URL") ?? "",
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
  { auth: { persistSession: false } },
);

// The donate page's own vocabulary. Kept here rather than inferred, so that a
// stray client_reference_id cannot talk this function into creating donations
// out of somebody else's payment.
const PURPOSES = ["general", "sadaqah", "lillah", "newbuild"];

/* The safety net, and the only way money that cannot be matched is ever seen
   by a human. It goes through a function because admin_audit has a masjid_id
   this webhook has no way to know, and it is CHECKED because the previous
   version was not: an insert that fails silently reads exactly like one that
   worked, which is how forty-two payments went unrecorded for a fortnight
   while this endpoint answered 200 to every one of them. */
async function auditPayment(
  masjid: string,
  action: string,
  detail: Record<string, unknown>,
) {
  /* p_masjid is what selects the overload that does not guess. The original
     record_unmatched_payment(p_action, p_detail) resolves the masjid with
     sole_masjid(), which RAISES as soon as a second masjid exists — so on
     the day of the second onboarding this safety net would have broken for
     a third time, and in the same silent way, with Stripe still being told
     200. Passing the masjid is what stops that. */
  const { error } = await db.rpc("record_unmatched_payment", {
    p_masjid: masjid,
    p_action: action,
    p_detail: detail,
  });
  if (error) {
    // Nothing else can be done from here — Stripe must still get its 200 or
    // it will retry for days — but this must never be silent again.
    console.error(
      `stripe-webhook: COULD NOT AUDIT "${action}" — money has arrived that ` +
      `nothing has recorded. ${error.message}`,
    );
    return false;
  }
  return true;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") {
    return new Response("Method not allowed", { status: 405 });
  }

  const signature = req.headers.get("stripe-signature");
  if (!signature || SECRETS.length === 0) {
    console.error("stripe-webhook: no signature, or no webhook secret is set");
    return new Response("Bad request", { status: 400 });
  }

  // The RAW body. Reading it as JSON first and re-serialising changes the
  // bytes and the signature will not match.
  const raw = await req.text();

  let event: Stripe.Event | null = null;
  let masjid = "";
  let lastError = "";
  for (const signer of SECRETS) {
    try {
      event = await stripe.webhooks.constructEventAsync(raw, signature, signer.secret);
      masjid = signer.masjid;
      break;
    } catch (err) {
      lastError = (err as Error).message;
    }
  }
  if (!event) {
    console.error("stripe-webhook: signature rejected —", lastError);
    return new Response("Bad signature", { status: 400 });
  }

  // Signed and genuine from here on. Everything below answers 200.
  if (event.type === "invoice.paid") {
    return await handleInvoicePaid(masjid, event.data.object as Stripe.Invoice);
  }

  if (event.type === "payment_intent.succeeded") {
    return await handlePaymentIntentSucceeded(masjid, event.data.object as Stripe.PaymentIntent);
  }

  if (event.type !== "checkout.session.completed") {
    return new Response(JSON.stringify({ ignored: event.type }), {
      status: 200, headers: { "content-type": "application/json" },
    });
  }

  const session = event.data.object as Stripe.Checkout.Session;
  const reference = session.client_reference_id;
  const sessionId = session.id;
  const amount = session.amount_total ?? null;

  if (session.payment_status !== "paid") {
    console.log(`stripe-webhook: ${sessionId} completed but payment_status=${session.payment_status}`);
    return new Response(JSON.stringify({ ok: true, note: "not paid" }), {
      status: 200, headers: { "content-type": "application/json" },
    });
  }

  if (!reference) {
    const paymentLink = (session.payment_link as string) ?? null;

    if (!paymentLink) {
      // No Payment Link AND no reference. Every payment this codebase
      // creates goes through a Payment Link — the donate matrix, New Build,
      // nikāḥ fees, the hall deposit — because that is the only way a
      // Stripe Payment Link can carry a fixed price at all (see the DONATE
      // comment further down). So a session with neither isn't one of ours
      // paid the wrong way; it was never created by anything this codebase
      // owns. The masjid's Stripe account is shared with iBeams, which
      // bills madrasah fees by creating a Checkout Session directly through
      // the API — a different amount every time, for exactly that reason —
      // and has no reason to know this codebase's reference convention.
      // Real money, on the masjid's own account, so still recorded — just
      // not as a problem needing a person's attention. audit_kind() files
      // this under 'auto' (db/148), the same bucket as a cron job: counted,
      // not listed in the Daily Log a committee member reads.
      console.log(`stripe-webhook: ${sessionId} has no payment_link and no reference — ` +
                  `likely iBeams, on the masjid's shared Stripe account`);
      const audited = await auditPayment(masjid, "external_payment_received", {
        session: sessionId,
        amount_pence: amount,
        email: session.customer_details?.email ?? null,
      });
      return new Response(JSON.stringify({ ok: true, note: "other system", audited }), {
        status: 200, headers: { "content-type": "application/json" },
      });
    }

    // A Payment Link WAS used, but without going through the form that sets
    // the reference — typically by opening a Payment Link URL directly.
    // This one genuinely is ours: real money, paid the wrong way, and still
    // worth a person looking at.
    console.error(`stripe-webhook: ${sessionId} arrived with no client_reference_id`);
    const audited = await auditPayment(masjid, "payment_without_reference", {
      session: sessionId,
      amount_pence: amount,
      payment_link: paymentLink,
      email: session.customer_details?.email ?? null,
    });
    return new Response(JSON.stringify({ ok: true, note: "no reference", audited }), {
      status: 200, headers: { "content-type": "application/json" },
    });
  }

  // ---------------------------------------------------------------------
  //  A DONATION FROM THE DONATE PAGE. Checked before the prefix table
  //  because a purpose has no prefix.
  // ---------------------------------------------------------------------
  const purpose = reference.trim().toLowerCase();
  if (PURPOSES.includes(purpose)) {
    const ga = readGiftAid(session.custom_fields as never);
    const who = donorDetails(ga.giftAid, session.customer_details?.name,
                             session.customer_details?.address);

    console.log(`stripe-webhook: donation (${purpose}) gift aid = ${ga.giftAid} ` +
                `(matched by ${ga.matchedBy}, answer "${ga.answer}")`);

    // A donation link with no Gift Aid question on it records every donation
    // as "no" with no error anywhere — 25p in every eligible pound quietly
    // not claimed. The only way anybody finds out is if something says so.
    if (ga.fieldMissing) {
      console.error(`stripe-webhook: a ${purpose} donation had NO Gift Aid field on the checkout`);
      await auditPayment(masjid, "gift_aid_field_missing", {
        session: sessionId,
        purpose,
        payment_link: (session.payment_link as string) ?? null,
      });
    }

    // mode is "subscription" for Monthly and Friday Pay, "payment" for a
    // one-off gift. The subscription id is what lets a later invoice.paid
    // find its way back to this row — see db/152.
    const subscriptionId = session.mode === "subscription"
      ? (session.subscription as string) ?? null
      : null;

    const { data, error } = await db.rpc("record_public_donation", {
      /* From the verified signature, never from the payload. */
      p_masjid: masjid,
      p_session_id: sessionId,
      p_amount_p: amount,
      p_purpose: purpose,
      p_gift_aid: ga.giftAid,
      p_name: who.name,
      p_address: who.address,
      p_postcode: who.postcode,
      p_subscription_id: subscriptionId,
    });

    if (error) {
      // 500 so Stripe retries: unlike an unknown reference, this one might
      // genuinely be transient.
      console.error(`stripe-webhook: record_public_donation failed for ${purpose} —`, error.message);
      return new Response("Could not record the donation", { status: 500 });
    }

    console.log(`stripe-webhook: donation ${data?.reference} (${purpose}) recorded` +
                (data?.already_recorded ? " (already recorded)" : ""));

    // Deliberately no email. Nobody has to act when a donation arrives, and
    // one message per donation would bury the two that DO need a human.
    return new Response(JSON.stringify({ ok: true, result: data }), {
      status: 200, headers: { "content-type": "application/json" },
    });
  }

  // Which kind of payment is this? Decided by the prefix and nothing else —
  // not by the amount (a hall deposit and a member's nikāḥ fee are both £100),
  // and not by which payment link was used.
  const KINDS: Record<string, { rpc: string; state: string; what: string }> = {
    "HH-": { rpc: "mark_deposit_paid",     state: "deposit_status", what: "hall deposit" },
    "NK-": { rpc: "mark_nikah_fee_paid",   state: "fee_status",     what: "nikāḥ fee" },
    "DN-": { rpc: "record_donation_paid",  state: "status",         what: "donation" },
    /*  MF- IS NOT LIKE THE OTHERS. A hall deposit and a nikāḥ fee each pay
        one named thing, so the reference is the whole instruction. A
        membership payment can cover one year or five, and the amount cannot
        tell them apart — £100 is this year for one member and a single year
        of arrears for another. The years travel in the session's metadata,
        put there by the Worker from the quote it priced, and are passed
        through below. */
    "MF-": { rpc: "mark_membership_fee_paid", state: "ok",           what: "membership fee" },
  };
  const kind = KINDS[reference.slice(0, 3).toUpperCase()];

  if (!kind) {
    // Money has still been taken, so this is audited rather than ignored — but
    // not retried, because retrying will not teach this function a new prefix.
    console.error(`stripe-webhook: ${sessionId} has an unrecognised reference "${reference}"`);
    const audited = await auditPayment(masjid, "payment_with_unknown_reference_kind", {
      session: sessionId,
      reference,
      amount_pence: amount,
      payment_link: (session.payment_link as string) ?? null,
      email: session.customer_details?.email ?? null,
    });
    return new Response(JSON.stringify({ ok: true, note: "unknown reference kind", audited }), {
      status: 200, headers: { "content-type": "application/json" },
    });
  }

  let args: Record<string, unknown> = {
    /* Selects the p_masjid overload of whichever function kind.rpc names.
       Without it PostgREST picks the one that resolves the masjid itself,
       and that one stops working the day a second masjid exists. */
    p_masjid: masjid,
    p_reference: reference,
    p_session_id: sessionId,
    p_amount_p: amount,
  };

  if (kind.rpc === "mark_membership_fee_paid") {
    const meta = (session.metadata ?? {}) as Record<string, string>;
    args = {
      ...args,
      /*  Which years this money is for. Empty is survivable — the function
          falls back to the year in the reference and says so — but it should
          never happen, because the Worker always sets it. */
      p_years: meta.years ?? "",
      /*  THE ADDRESS THE REGISTER DOES NOT HAVE. Stripe collects one in order
          to send its own receipt; almost no member on the register has one
          recorded, which is exactly why the Ramadan reminder cannot reach
          anybody today. mark_membership_fee_paid() writes it back, and only
          into a blank — it never overwrites an address the office was given
          deliberately. */
      p_email: session.customer_details?.email ?? null,
    };
  }

  if (kind.rpc === "record_donation_paid") {
    const ga = readGiftAid(session.custom_fields as never);
    const who = donorDetails(ga.giftAid, session.customer_details?.name,
                             session.customer_details?.address);

    console.log(`stripe-webhook: gift aid = ${ga.giftAid} ` +
                `(matched by ${ga.matchedBy}, answer "${ga.answer}")`);

    if (ga.fieldMissing) {
      console.error(`stripe-webhook: ${reference} had NO Gift Aid field on the checkout`);
      await auditPayment(masjid, "gift_aid_field_missing", {
        reference,
        session: sessionId,
        payment_link: (session.payment_link as string) ?? null,
      });
    }

    args = {
      ...args,
      p_gift_aid: ga.giftAid,
      p_name: who.name,
      p_address: who.address,
      p_postcode: who.postcode,
    };
  }

  const { data, error } = await db.rpc(kind.rpc, args);

  if (error) {
    console.error(`stripe-webhook: ${kind.rpc} failed for ${reference} —`, error.message);
    return new Response("Could not record the payment", { status: 500 });
  }

  /*  A FUNCTION THAT RETURNS {ok: false} HAS NOT RECORDED THE PAYMENT.
      mark_membership_fee_paid() answers rather than raising when it cannot
      find the member or cannot read the reference, deliberately: raising
      makes Stripe retry, and a retry will not conjure a member who is not on
      the register. But the money HAS been taken, so this cannot be allowed
      to fall through the success path below and be logged as a membership
      fee that landed. It is audited instead, which is the same place
      record_unmatched_payment() puts everything else nobody can match. */
  if (data && data.ok === false) {
    console.error(`stripe-webhook: ${kind.what} ${reference} was NOT recorded — ${data.reason}`);
    const audited = await auditPayment(masjid, "payment_could_not_be_matched", {
      session: sessionId,
      reference,
      kind: kind.what,
      reason: data.reason,
      amount_pence: amount,
      email: session.customer_details?.email ?? null,
    });
    return new Response(JSON.stringify({ ok: true, note: data.reason, audited }), {
      status: 200, headers: { "content-type": "application/json" },
    });
  }

  console.log(`stripe-webhook: ${kind.what} ${reference} -> ${data?.[kind.state]}` +
              (data?.already_recorded ? " (already recorded)" : "") +
              (data?.already ? " (already recorded)" : "") +
              (data?.duplicate_payment ? " (DUPLICATE — needs refunding)" : ""));

  /*  notify() is written around the hall/nikāḥ shapes and the membership
      receipt is Stripe's own, sent to the address it collected at the
      checkout — so there is nothing for the office to be told here that the
      audit row does not already carry. */
  if (!data?.already_recorded && !data?.already
      && kind.rpc !== "record_donation_paid"
      && kind.rpc !== "mark_membership_fee_paid") {
    await notify(reference, kind, data, session);
  }

  return new Response(JSON.stringify({ ok: true, result: data }), {
    status: 200, headers: { "content-type": "application/json" },
  });
});

/* Stripe's own interval, translated into the two words the donate page uses.
 * Anything else (day, year — nothing this codebase sells) is left null and
 * audited rather than guessed at, exactly like an unrecognised purpose. */
function donationFrequency(invoice: Stripe.Invoice): string | null {
  // Cast rather than typed: the exact shape of a line item's price varies by
  // Stripe API version, and this only ever reads one optional field from it.
  const line = (invoice.lines?.data?.[0] as Record<string, unknown>) ?? {};
  const price = (line.price as Record<string, unknown>) ?? {};
  const recurring = (price.recurring as Record<string, unknown>) ?? {};
  const interval = recurring.interval as string | undefined;
  if (interval === "month") return "monthly";
  if (interval === "week") return "weekly";
  return null;
}

/* invoice.paid — every charge on a standing gift AFTER the first.
 *
 * billing_reason tells the two cases apart:
 *   subscription_create   the FIRST invoice. Paid in the same moment as
 *                          checkout.session.completed, which already
 *                          recorded this charge as a donation — so this
 *                          event is used only to learn the interval (the
 *                          Checkout Session itself never carries it) and
 *                          patch it onto that row.
 *   subscription_cycle    a renewal. Recorded as a new donation, inheriting
 *                          purpose, Gift Aid and the donor's declaration
 *                          from the sign-up row.
 * Anything else is audited rather than acted on — see db/152 for why an
 * unrecognised reason is not treated as "probably fine". */
async function handleInvoicePaid(masjid: string, invoice: Stripe.Invoice): Promise<Response> {
  const subscriptionId = (invoice.subscription as string) ?? null;
  const invoiceId = invoice.id;
  const amount = invoice.amount_paid ?? null;
  const reason = invoice.billing_reason ?? null;

  if (!subscriptionId) {
    // An invoice with no subscription is not a recurring gift at all — the
    // masjid's Stripe account is shared with iBeams, which has its own
    // billing and no reason to know this codebase's conventions.
    return new Response(JSON.stringify({ ok: true, note: "no subscription" }), {
      status: 200, headers: { "content-type": "application/json" },
    });
  }

  const frequency = donationFrequency(invoice);
  if (!frequency) {
    console.error(`stripe-webhook: invoice ${invoiceId} on subscription ${subscriptionId} ` +
                  `has an interval this codebase does not sell`);
  }

  if (reason === "subscription_create") {
    const { error } = await db.rpc("record_subscription_frequency", {
      p_masjid: masjid,
      p_subscription_id: subscriptionId,
      p_frequency: frequency,
    });
    if (error) {
      console.error(`stripe-webhook: record_subscription_frequency failed for ${subscriptionId} —`, error.message);
    }
    return new Response(JSON.stringify({ ok: true, note: "sign-up interval recorded" }), {
      status: 200, headers: { "content-type": "application/json" },
    });
  }

  if (reason === "subscription_cycle") {
    const { data, error } = await db.rpc("record_subscription_charge", {
      p_masjid: masjid,
      p_subscription_id: subscriptionId,
      p_invoice_id: invoiceId,
      p_amount_p: amount,
      p_frequency: frequency,
    });
    if (error) {
      // 500 so Stripe retries — a renewal charge is exactly the kind of
      // money this file exists to stop going unrecorded.
      console.error(`stripe-webhook: record_subscription_charge failed for ${invoiceId} —`, error.message);
      return new Response("Could not record the recurring charge", { status: 500 });
    }
    console.log(`stripe-webhook: recurring charge ${invoiceId} on ${subscriptionId} -> ${data?.status}`);
    return new Response(JSON.stringify({ ok: true, result: data }), {
      status: 200, headers: { "content-type": "application/json" },
    });
  }

  console.error(`stripe-webhook: invoice ${invoiceId} on ${subscriptionId} has billing_reason "${reason}"`);
  const audited = await auditPayment(masjid, "donation_subscription_other_billing_reason", {
    subscription: subscriptionId, invoice: invoiceId, amount_pence: amount, billing_reason: reason,
  });
  return new Response(JSON.stringify({ ok: true, note: "unrecognised billing reason", audited }), {
    status: 200, headers: { "content-type": "application/json" },
  });
}

/* payment_intent.succeeded — the card machine, and ALSO every online
 * Checkout payment, because a Checkout Session has an underlying
 * PaymentIntent that fires this same event. The two are told apart by
 * payment_method_types: a web Checkout payment is never `card_present`, and
 * nothing else on this account creates a `card_present` PaymentIntent — see
 * db/153 and terminal-worker's own README for the rest of this decision. */
async function handlePaymentIntentSucceeded(masjid: string, pi: Stripe.PaymentIntent): Promise<Response> {
  const types = (pi.payment_method_types as string[]) ?? [];
  if (types.indexOf("card_present") === -1) {
    // An online Checkout payment's own PaymentIntent (already recorded via
    // checkout.session.completed), or something on this shared Stripe
    // account that is not a donation at all. Either way, not ours to record
    // a second time.
    return new Response(JSON.stringify({ ok: true, note: "not card_present" }), {
      status: 200, headers: { "content-type": "application/json" },
    });
  }

  const purpose = typeof pi.metadata?.purpose === "string" ? pi.metadata.purpose : null;

  const { data, error } = await db.rpc("record_card_machine_donation", {
    p_masjid: masjid,
    p_payment_intent_id: pi.id,
    p_amount_p: pi.amount_received ?? pi.amount ?? null,
    p_purpose: purpose,
  });

  if (error) {
    console.error(`stripe-webhook: record_card_machine_donation failed for ${pi.id} —`, error.message);
    return new Response("Could not record the card-machine donation", { status: 500 });
  }

  console.log(`stripe-webhook: card-machine donation ${pi.id} -> ${data?.status}` +
              (data?.already_recorded ? " (already recorded)" : ""));
  return new Response(JSON.stringify({ ok: true, result: data }), {
    status: 200, headers: { "content-type": "application/json" },
  });
}

/* Handing off to the notify function. Deliberately best-effort: the payment is
   already recorded by the time this runs, and that is the part that matters.
   Throwing here would make Stripe retry a payment recorded perfectly well. */
async function notify(
  reference: string,
  kind: { rpc: string; state: string; what: string },
  data: Record<string, unknown> | null,
  session: Stripe.Checkout.Session,
) {
  const url    = Deno.env.get("NOTIFY_URL") ?? "";
  const secret = Deno.env.get("NOTIFY_SECRET") ?? "";
  if (!url || !secret) return;                      // not wired up yet

  const state = String(data?.[kind.state] ?? "");
  const hall  = kind.rpc === "mark_deposit_paid";

  let payload: Record<string, unknown> | null = null;

  // mark_deposit_paid() returns the hall_bookings row's own date and hire
  // details alongside the status — see db/192. Without these the hall
  // branch had nothing to put in booking_date, and every "booked and paid"
  // and "refund owed" email showed "(no date)" and a generic "Whole day"
  // regardless of what was actually booked.
  const bookingName = [data?.first_name, data?.last_name]
    .filter((x) => typeof x === "string" && x.trim())
    .join(" ") || null;

  if (state === "paid") {
    payload = {
      kind: hall ? "deposit_paid" : "nikah_fee_paid",
      reference,
      amount_p: session.amount_total ?? null,
      email: hall ? (session.customer_details?.email ?? null) : null,
      name: hall ? (bookingName ?? session.customer_details?.name ?? null)
                 : (session.customer_details?.name ?? null),
      ...(hall ? {
        booking_date: data?.booking_date ?? null,
        hire_type: data?.hire_type ?? null,
        halls_count: data?.halls_count ?? null,
        phone: data?.phone ?? null,
      } : {}),
    };
  } else if (state === "refund_due" || data?.duplicate_payment) {
    payload = {
      kind: "refund_due",
      reference,
      amount_p: session.amount_total ?? null,
      reason: data?.duplicate_payment
        ? "Paid twice — the first payment is the one on file"
        : "Paid for a date the masjid cannot give them",
      ...(hall ? {
        booking_date: data?.booking_date ?? null,
        name: bookingName,
        phone: data?.phone ?? null,
      } : {}),
    };
  } else if (state === "unmatched") {
    payload = {
      kind: "refund_due",
      reference,
      amount_p: session.amount_total ?? null,
      reason: "Paid against a reference that does not exist",
    };
  }

  if (!payload) return;

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", "x-notify-secret": secret },
      body: JSON.stringify(payload),
    });
    if (!res.ok) console.error(`notify returned ${res.status} for ${reference}`);
  } catch (err) {
    console.error(`notify unreachable for ${reference} —`, (err as Error).message);
  }
}
