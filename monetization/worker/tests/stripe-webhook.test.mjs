import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import { acceptPaidActivation, verifyStripeSignature } from "../src/stripe-webhook.mjs";

globalThis.crypto ??= webcrypto;

async function signature(secret, timestamp, body) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const digest = new Uint8Array(await crypto.subtle.sign("HMAC", key,
    new TextEncoder().encode(`${timestamp}.${body}`)));
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

const secret = "whsec_test_local_only";
const now = 1_800_000_000;

function fakeDb({ inserted = true } = {}) {
  return {
    batch: async () => [{ meta: { changes: inserted ? 1 : 0 } }, { meta: { changes: inserted ? 1 : 0 } }],
    prepare: () => ({
      bind() { return this; },
      first: async () => ({
        business_id: "business-001",
        checkout_session_id: "cs_test_001",
        activation_plan: "interactive-avatar",
        amount_paid_cents: 10000,
        currency: "usd",
        activated_at: now
      })
    })
  };
}

async function signedRequest(event, timestamp = now) {
  const body = JSON.stringify(event);
  const digest = await signature(secret, timestamp, body);
  return new Request("https://worker.example/webhooks/stripe", {
    method: "POST",
    headers: { "stripe-signature": `t=${timestamp},v1=${digest}` },
    body
  });
}

function paidEvent(overrides = {}) {
  return {
    id: "evt_test_001",
    type: "checkout.session.completed",
    livemode: false,
    data: { object: {
      id: "cs_test_001",
      object: "checkout.session",
      payment_status: "paid",
      payment_link: "plink_test_activation",
      currency: "usd",
      amount_total: 10000,
      metadata: { business_id: "business-001", activation_plan: "interactive-avatar" }
    } },
    ...overrides
  };
}

const env = () => ({
  STRIPE_MODE: "test",
  STRIPE_WEBHOOK_SECRET: secret,
  GODWORLD_ACTIVATION_PRICE_CENTS: "10000",
  GODWORLD_ACTIVATION_PAYMENT_LINK_ID: "plink_test_activation",
  DB: fakeDb()
});

test("accepts a correctly signed Stripe test webhook", async () => {
  const body = JSON.stringify({ id: "evt_test", livemode: false });
  const digest = await signature(secret, now, body);
  assert.equal(await verifyStripeSignature(body, `t=${now},v1=${digest}`, secret, now), true);
});

test("rejects a tampered webhook body", async () => {
  const body = JSON.stringify({ id: "evt_test" });
  const digest = await signature(secret, now, body);
  await assert.rejects(() => verifyStripeSignature(body + " ", `t=${now},v1=${digest}`, secret, now), /signature/);
});

test("rejects stale webhook signatures", async () => {
  const body = "{}";
  const digest = await signature(secret, now, body);
  await assert.rejects(() => verifyStripeSignature(body, `t=${now},v1=${digest}`, secret, now + 301), /expired/);
});

test("rejects configuration drift away from the established $100 activation price", async () => {
  const configuration = env();
  configuration.GODWORLD_ACTIVATION_PRICE_CENTS = "9900";
  await assert.rejects(
    async () => acceptPaidActivation(await signedRequest(paidEvent()), configuration, now),
    /established \\$100 price/
  );
});

test("records a paid test-mode activation at the configured amount", async () => {
  const response = await acceptPaidActivation(await signedRequest(paidEvent()), env(), now);
  assert.equal(response.accepted, true);
  assert.equal(response.duplicate, false);
  assert.equal(response.activation.amount_paid_cents, 10000);
});

test("recognizes duplicate Stripe event delivery", async () => {
  const configuration = env();
  configuration.DB = fakeDb({ inserted: false });
  const response = await acceptPaidActivation(await signedRequest(paidEvent()), configuration, now);
  assert.equal(response.duplicate, true);
});

test("rejects live-mode payment events", async () => {
  await assert.rejects(
    async () => acceptPaidActivation(await signedRequest(paidEvent({ livemode: true })), env(), now),
    /Live-mode/
  );
});

test("rejects amount mismatches", async () => {
  const event = paidEvent();
  event.data.object.amount_total = 100;
  await assert.rejects(
    async () => acceptPaidActivation(await signedRequest(event), env(), now),
    /amount or currency/
  );
});

test("refuses to run outside explicit test mode", async () => {
  const configuration = env();
  configuration.STRIPE_MODE = "live";
  await assert.rejects(
    async () => acceptPaidActivation(await signedRequest(paidEvent()), configuration, now),
    /locked to Stripe test mode/
  );
});

test("rejects a Checkout Session from a different Payment Link", async () => {
  const event = paidEvent();
  event.data.object.payment_link = "plink_unrelated";
  await assert.rejects(
    async () => acceptPaidActivation(await signedRequest(event), env(), now),
    /configured activation Payment Link/
  );
});

test("rejects an activation with a non-USD currency", async () => {
  const event = paidEvent();
  event.data.object.currency = "eur";
  await assert.rejects(
    async () => acceptPaidActivation(await signedRequest(event), env(), now),
    /amount or currency/
  );
});

test("rejects a paid session without required activation metadata", async () => {
  const event = paidEvent();
  delete event.data.object.metadata.business_id;
  await assert.rejects(
    async () => acceptPaidActivation(await signedRequest(event), env(), now),
    /activation metadata/
  );
});

test("does not activate a session whose payment is still pending", async () => {
  const event = paidEvent();
  event.data.object.payment_status = "unpaid";
  const configuration = env();
  configuration.DB = {
    batch: async () => { throw new Error("pending payment must not write"); },
    prepare: () => { throw new Error("pending payment must not query activation"); }
  };
  const response = await acceptPaidActivation(await signedRequest(event), configuration, now);
  assert.equal(response.accepted, true);
  assert.equal(response.pending, true);
});

test("ignores unrelated signed Stripe event types without touching the ledger", async () => {
  const event = paidEvent({ type: "customer.updated" });
  const configuration = env();
  configuration.DB = {
    batch: async () => { throw new Error("unrelated event must not write"); },
    prepare: () => { throw new Error("unrelated event must not query activation"); }
  };
  const response = await acceptPaidActivation(await signedRequest(event), configuration, now);
  assert.equal(response.accepted, true);
  assert.equal(response.ignored, true);
});

test("rejects a webhook with no explicit livemode=false marker", async () => {
  const event = paidEvent();
  delete event.livemode;
  await assert.rejects(
    async () => acceptPaidActivation(await signedRequest(event), env(), now),
    /Live-mode/
  );
});

test("rejects a missing Stripe signature header", async () => {
  await assert.rejects(
    () => verifyStripeSignature("{}", null, secret, now),
    /signature is not configured/
  );
});

test("returns a client error for malformed JSON with a valid Stripe signature", async () => {
  const body = "{not-json";
  const digest = await signature(secret, now, body);
  const request = new Request("https://worker.example/webhooks/stripe", {
    method: "POST",
    headers: { "stripe-signature": `t=${now},v1=${digest}` },
    body
  });
  await assert.rejects(
    () => acceptPaidActivation(request, env(), now),
    /event JSON is invalid/
  );
});
