import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import { verifyStripeSignature } from "../src/stripe-webhook.mjs";

globalThis.crypto ??= webcrypto;

async function signature(secret, timestamp, body) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const digest = new Uint8Array(await crypto.subtle.sign("HMAC", key,
    new TextEncoder().encode(`${timestamp}.${body}`)));
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

test("accepts a correctly signed Stripe test webhook", async () => {
  const secret = "whsec_test_local_only";
  const timestamp = 1_800_000_000;
  const body = JSON.stringify({ id: "evt_test", livemode: false });
  const digest = await signature(secret, timestamp, body);
  assert.equal(await verifyStripeSignature(body, `t=${timestamp},v1=${digest}`, secret, timestamp), true);
});

test("rejects a tampered webhook body", async () => {
  const secret = "whsec_test_local_only";
  const timestamp = 1_800_000_000;
  const body = JSON.stringify({ id: "evt_test" });
  const digest = await signature(secret, timestamp, body);
  await assert.rejects(() => verifyStripeSignature(body + " ", `t=${timestamp},v1=${digest}`, secret, timestamp), /signature/);
});

test("rejects stale webhook signatures", async () => {
  const secret = "whsec_test_local_only";
  const timestamp = 1_800_000_000;
  const body = "{}";
  const digest = await signature(secret, timestamp, body);
  await assert.rejects(() => verifyStripeSignature(body, `t=${timestamp},v1=${digest}`, secret, timestamp + 301), /expired/);
});
