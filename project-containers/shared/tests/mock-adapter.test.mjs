import test from "node:test";
import assert from "node:assert/strict";
import { createMockAdapter } from "../mock-adapter.mjs";

test("mock healthcheck is deterministic and explicitly simulated", async () => {
  const adapter = createMockAdapter("SIOS");
  const result = await adapter.invoke({
    correlation_id: "test-1",
    operation: "contract.healthcheck"
  });
  assert.equal(result.mode, "mock");
  assert.equal(result.simulated, true);
  assert.equal(result.side_effects, false);
  assert.equal(result.status, "ok");
  assert.equal(result.project_id, "SIOS");
});

test("unknown domain operations fail closed without side effects", async () => {
  const adapter = createMockAdapter("Project-OWL");
  const result = await adapter.invoke({
    correlation_id: "test-2",
    operation: "domain.execute"
  });
  assert.equal(result.status, "unavailable");
  assert.equal(result.side_effects, false);
  assert.equal(result.error.code, "MOCK_OPERATION_NOT_IMPLEMENTED");
});

test("unknown project IDs are rejected", () => {
  assert.throws(() => createMockAdapter("unregistered-project"), /Unknown project boundary/);
});

test("requests without correlation or operation are rejected", async () => {
  const adapter = createMockAdapter("Archangel-8");
  await assert.rejects(() => adapter.invoke({ operation: "contract.healthcheck" }), /correlation_id and operation/);
});
