# Worker Orchestration — Mock-Driven, Stasis-Aware

## Objective

Keep independent work moving while unresolved requirements remain in stasis. Stasis applies to a requirement and its dependency edges—not to an entire project, worker, or repository.

## Worker roles

- **Orchestrator:** decomposes work, assigns project scope, maintains dependency edges, and prevents cross-project scope leakage. Does not silently decide held requirements.
- **Project owner/lead:** supplies project-specific acceptance criteria and approves changes within that project's authority.
- **Builder:** implements against approved contracts and mock adapters; may not treat mock output as production evidence.
- **Verifier:** runs tests and checks boundaries, schemas, security assumptions, and acceptance criteria independently of the builder.
- **Integrator:** connects only versioned, approved interfaces; checks compatibility and data-flow permissions.

A person or agent may hold more than one role on a small task, but builder and verifier should be separate review steps. Consequential actions still require the user's authorization.

## Work states

`READY → ACTIVE → VERIFY → COMPLETE`

Other states:
- `STASIS`: an explicit unresolved requirement awaiting evidence or authority.
- `BLOCKED`: this task has a direct dependency on a stasis item or failed prerequisite.
- `DEFERRED`: intentionally not scheduled; not a synonym for stasis.

A task is blocked only when its declared dependency is blocked. Independent tasks remain READY/ACTIVE. Never propagate a block to an entire project unless every remaining task truly depends on the held item.

## Mock-driven development protocol

1. **Register the requirement.** Give it an ID, owner, project, reason for stasis, evidence needed to release it, and affected dependency IDs. Do not invent acceptance criteria.
2. **Define the boundary.** Publish a versioned request/response contract with schemas, error states, idempotency/correlation fields, and side-effect classification.
3. **Build a deterministic mock.** Use synthetic fixtures only. Return an explicit `mode: "mock"`, `simulated: true`, and `side_effects: false` marker. Fail closed for unsupported operations.
4. **Parallelize.** Builders can implement UI, domain logic, validation, tests, documentation, and integration against the contract while the held requirement is unresolved.
5. **Verify the seam.** Contract tests validate request/response shape, error handling, timeout behavior, duplicate requests, and that mock mode cannot reach live services.
6. **Release stasis explicitly.** The project owner records the evidence, decision, approver, and timestamp. The real adapter is enabled only after independent verification and required authorization.
7. **Reconcile and remove mocks.** Compare real behavior against the contract, retain regression tests, and prevent fixtures from leaking into production configuration.

## Scheduling and bottleneck controls

- Maintain a dependency graph; schedule all tasks whose prerequisites are satisfied.
- Use small, independently reviewable work packages and parallelize across project containers.
- Keep one project-specific backlog and one project-specific acceptance gate per container.
- Use asynchronous handoffs: each task records inputs, outputs, owner, status, blockers, and next action.
- Escalate only missing decisions that actually gate work. Do not repeatedly ask for held requirements while independent work can proceed.
- Reserve integration checkpoints for contract compatibility, not for every individual commit.
- If a contract changes, version it and support a migration window; do not silently change mocks underneath active workers.

## Hard safety gates

Mocks never prove that a live integration works. A successful mock test is not production verification. No mock may authorize payments, subscriptions, customer communications, secrets access, production writes, deployments, biometric processing, or physical-device operations. Those actions require a real implementation, independent verification, project-scoped credentials, and the relevant explicit approval.

## Handoff record

Every worker task should record: `task_id`, `project_id`, `owner`, `status`, `contract_version`, `inputs`, `outputs`, `depends_on`, `stasis_refs`, `verification`, `next_action`. Use the task schema in `shared/schemas/worker-task.schema.json`.
