import test from "node:test";
import assert from "node:assert/strict";
import { calculateAllocations, validatePromptToRevenueCommand } from "../src/domain.mjs";

const validCommand = () => ({
  function: "prompt_to_revenue",
  version: "1.0.0",
  intent_id: "intent-001",
  project_id: "godworld.org",
  executor: "SIOS",
  action: "create_checkout",
  offer_id: "configured-business-offer",
  customer_reference: "customer-001",
  currency: "usd",
  allocation_profile: "business-default",
  authorization: { checkout_creation: true, fund_transfer: false }
});

test("accepts a normalized checkout command without authorizing transfers", () => {
  const command = validatePromptToRevenueCommand(validCommand());
  assert.equal(command.executor, "SIOS");
  assert.deepEqual(command.authorization, { checkout_creation: true, fund_transfer: false });
  assert.equal(Object.isFrozen(command), true);
});

test("rejects arbitrary amounts, price IDs, unknown fields, and transfer authorization", () => {
  assert.throws(() => validatePromptToRevenueCommand({ ...validCommand(), amount: 100 }));
  assert.throws(() => validatePromptToRevenueCommand({ ...validCommand(), stripe_price_id: "price_live" }));
  assert.throws(() => validatePromptToRevenueCommand({
    ...validCommand(),
    authorization: { checkout_creation: true, fund_transfer: true }
  }));
  assert.throws(() => validatePromptToRevenueCommand({ ...validCommand(), project_id: "SIOS" }));
});

test("calculates configured allocations in integer cents and preserves total", () => {
  const result = calculateAllocations(101, [
    { bucket: "operating", weight_bps: 4000 },
    { bucket: "reserve", weight_bps: 3000 },
    { bucket: "owner", weight_bps: 3000 }
  ]);
  assert.deepEqual(result, [
    { bucket: "operating", cents: 41 },
    { bucket: "reserve", cents: 30 },
    { bucket: "owner", cents: 30 }
  ]);
  assert.equal(result.reduce((sum, item) => sum + item.cents, 0), 101);
});

test("rejects incomplete, duplicated, or unsafe allocation profiles", () => {
  assert.throws(() => calculateAllocations(100, []));
  assert.throws(() => calculateAllocations(100, [
    { bucket: "a", weight_bps: 5000 }, { bucket: "b", weight_bps: 4000 }
  ]));
  assert.throws(() => calculateAllocations(100, [
    { bucket: "a", weight_bps: 5000 }, { bucket: "a", weight_bps: 5000 }
  ]));
  assert.throws(() => calculateAllocations(-1, [{ bucket: "a", weight_bps: 10000 }]));
});
