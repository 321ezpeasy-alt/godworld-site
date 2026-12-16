/**
 * Deterministic, side-effect-free adapter for local contract development.
 * This module has no network, filesystem, credential, payment, or deployment access.
 */
const PROJECTS = new Set([
  "SIOS",
  "Archangel-8",
  "EZ-PEASy",
  "Intelligent-DJ-Station",
  "Project-OWL"
]);

export function createMockAdapter(projectId, contractVersion = "1.0.0") {
  if (!PROJECTS.has(projectId)) throw new Error("Unknown project boundary");

  return Object.freeze({
    mode: "mock",
    async invoke(request) {
      if (!request || typeof request !== "object" ||
          typeof request.correlation_id !== "string" || !request.correlation_id ||
          typeof request.operation !== "string" || !request.operation) {
        throw new TypeError("A correlation_id and operation are required");
      }

      const common = {
        contract_version: contractVersion,
        project_id: projectId,
        correlation_id: request.correlation_id,
        mode: "mock",
        simulated: true,
        side_effects: false
      };

      if (request.operation === "contract.healthcheck") {
        return {
          ...common,
          status: "ok",
          data: { adapter: "mock", contract_compatible: true }
        };
      }

      return {
        ...common,
        status: "unavailable",
        data: {},
        error: {
          code: "MOCK_OPERATION_NOT_IMPLEMENTED",
          message: "No domain operation is simulated by this adapter."
        }
      };
    }
  });
}
