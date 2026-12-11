import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.mjs";

function environment(activation = null) {
  return {
    STRIPE_MODE: "test",
    DB: {
      prepare() {
        return {
          bind() { return this; },
          first: async () => activation
        };
      }
    }
  };
}

test("health endpoint reports configured test mode", async () => {
  const response = await worker.fetch(new Request("https://worker.example/health"), environment());
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { service: "godworld-paid-activation", mode: "test" });
});

test("activation status reports an unactivated storefront", async () => {
  const response = await worker.fetch(new Request("https://worker.example/v1/activations/business-001"), environment());
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { business_id: "business-001", activated: false, activation: null });
});

test("activation status reports a verified paid activation without exposing payment data", async () => {
  const activation = {
    business_id: "business-001",
    activation_plan: "interactive-avatar",
    activated_at: 1_800_000_000
  };
  const response = await worker.fetch(new Request("https://worker.example/v1/activations/business-001"), environment(activation));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { business_id: "business-001", activated: true, activation });
});

test("rejects invalid or oversized business identifiers", async () => {
  const invalid = await worker.fetch(new Request("https://worker.example/v1/activations/a%2Fb"), environment());
  const oversized = await worker.fetch(new Request("https://worker.example/v1/activations/" + "x".repeat(129)), environment());
  assert.equal(invalid.status, 400);
  assert.equal(oversized.status, 400);
});
