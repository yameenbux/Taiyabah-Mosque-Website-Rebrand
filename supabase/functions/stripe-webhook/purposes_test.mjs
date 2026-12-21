/* Run with:  node supabase/functions/stripe-webhook/purposes_test.mjs

   The donate page sends the PURPOSE of a gift as its Stripe
   client_reference_id, and the webhook will only record a purpose that is on
   its whitelist — anything else is audited as unmatched, never a donation.
   record_public_donation() stores an unknown purpose as NULL, so a tag the
   webhook does not know is money with no designation and no line in any total.

   Feed Bolton gives through this same pipe under the tag 'ramadan_foodbank'.
   This test reads the real PURPOSES list in index.ts (not a copy) and proves
   the tag is on it and that the donation branch is gated by that list. */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import assert from "node:assert/strict";

const here = dirname(fileURLToPath(import.meta.url));
const src = readFileSync(join(here, "index.ts"), "utf8");

// Extract the exact `const PURPOSES = [ ... ];` array literal.
const m = src.match(/const\s+PURPOSES\s*=\s*\[([^\]]*)\]/);
assert.ok(m, "PURPOSES array not found in index.ts");
const purposes = [...m[1].matchAll(/"([^"]+)"/g)].map((x) => x[1]);

assert.deepEqual(
  purposes,
  ["general", "sadaqah", "lillah", "newbuild", "ramadan_foodbank"],
  `PURPOSES must carry the four donate-page funds plus ramadan_foodbank; got ${JSON.stringify(purposes)}`,
);
assert.ok(
  /PURPOSES\.includes\(purpose\)/.test(src),
  "the donation branch must be gated by PURPOSES.includes(purpose)",
);

console.log("purposes_test: OK — PURPOSES =", purposes.join(", "));
