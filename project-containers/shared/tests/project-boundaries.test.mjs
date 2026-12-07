import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const projects = ["SIOS", "Archangel-8", "EZ-PEASy", "Intelligent-DJ-Station", "Project-OWL"];

test("every project has an isolated manifest and simulation-only fixture", async () => {
  for (const projectId of projects) {
    const root = new URL(`../../${projectId}/`, import.meta.url);
    const manifest = JSON.parse(await readFile(new URL("project.json", root), "utf8"));
    const fixture = JSON.parse(await readFile(new URL("mocks/adapter.fixture.json", root), "utf8"));
    assert.equal(manifest.project_id, projectId);
    assert.equal(manifest.production_adapter_enabled, false);
    assert.equal(fixture.project_id, projectId);
    assert.equal(fixture.mode, "mock");
    assert.equal(fixture.simulated, true);
    assert.equal(fixture.side_effects, false);
  }
});

test("shared schemas and stasis register are valid JSON", async () => {
  const base = new URL("../", import.meta.url);
  for (const path of [
    "../STASIS-REGISTER.json",
    "shared/schemas/worker-task.schema.json",
    "shared/schemas/adapter-envelope.schema.json",
    "shared/schemas/stasis-item.schema.json"
  ]) {
    const parsed = JSON.parse(await readFile(new URL(path, base), "utf8"));
    assert.equal(typeof parsed, "object");
  }
});
