# SIOS — Super Intelligent Operating System

Independent project repository remains authoritative; this folder is an integration boundary only.

This directory contains only this project's manifest, versioned adapter boundary, and deterministic mock fixture. Add project code only under this project boundary and only when its canonical source-of-truth policy permits it.

## Boundary

- Project ID: `SIOS`
- Shared contract: `../shared/schemas/adapter-envelope.schema.json`
- Mock fixture: `mocks/adapter.fixture.json`
- No cross-project filesystem, storage, secret, or runtime access by default.
- Mock mode is simulation-only and must never be enabled as a production adapter.

## Work policy

Use the shared worker task schema and stasis register. Tasks with no dependency on a held requirement continue. Do not infer or fabricate this project's unresolved requirements; register them only when the owner supplies the requirement and evidence needed to release it.
