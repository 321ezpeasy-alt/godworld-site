# Project Containers

This directory establishes isolated project workspaces inside the existing `godworld-site` repository. It does not replace or reorganize the live site, and it does not copy project source code out of its authoritative repositories.

## Containers

- `SIOS/` — Super Intelligent Operating System. Its independent source repository remains authoritative; this directory holds only the godworld.org integration boundary and mock contract.
- `Archangel-8/`
- `EZ-PEASy/`
- `Intelligent-DJ-Station/`
- `Project-OWL/`
- `godworld.org-business-agent/` — the godworld.org Prompt-to-Revenue business-agent integration boundary; SIOS remains the deterministic execution engine.

Each container owns its manifest, contract boundary, and mock adapter. Project-private source, data, secrets, credentials, databases, and deployment state must remain in project-scoped systems. Shared hosting is not shared authority.

## Isolation rules

1. No project reads another project's private data, secrets, storage, or runtime state by default.
2. Cross-project communication is denied unless an explicit, versioned interface and data classification authorize it.
3. Each project has separate credentials, storage namespaces, environment bindings, and deployment permissions.
4. Never put secrets, personal data, production records, or real customer payloads in fixtures.
5. Mock adapters are simulation-only. They cannot create charges, change entitlements, deploy code, contact users, execute device actions, or mutate production data.
6. The root site and existing storefront directories remain outside these project workspaces and must not be rewritten as part of container setup.

## Source-of-truth policy

A container is an integration boundary, not a license to fork or duplicate a project's canonical repository. Where a project already has a separate repository, that repository remains the code source of truth. The container may hold a manifest, adapter contract, and safe fixtures only.

## Change flow

Work on a branch, make the smallest isolated change, run the project's checks, verify the changed paths, and open a pull request. Do not merge or deploy this scaffolding automatically.
