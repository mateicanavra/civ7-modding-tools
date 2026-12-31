# Repo-Local Skills

These skills encode durable Civ7-specific authority and operating guidance for
Civ7 Modding Tools. They are not project status, migration notes, chat
carry-forward, or local copies of published vendor or substrate guidance.
A repo-local skill must add durable Civ7 product, domain, runtime, or repository
authority.

For MapGen and the wider Civ7 platform, the skills route agents to the accepted
capability-realization packet, current owner source, and repository proof
surfaces. They shape ownership, proof, sequencing, and domain judgment; they do
not duplicate the packet or freeze a migration snapshot.

## Skills

| Skill | Use When |
|---|---|
| [`civ7-mapgen-recipe`](civ7-mapgen-recipe/SKILL.md) | Authoring a new world generator, trying a causal model with the public SDK, or taking a prototype toward a playable map. |
| [`civ7-recipe-book`](civ7-recipe-book/SKILL.md) | Writing an illustrated guide, deriving plates and evidence from a recipe, or staging a static book in Atlas. |
| [`bulletproof-react`](bulletproof-react/SKILL.md) | Designing or reviewing Studio React features, UI package stories, worker boundaries, request state or Stagehand checks. The local guidance routes to a pinned, licensed reference, not a Habitat implementation. |
| [`civ7-mapgen-workstream`](civ7-mapgen-workstream/SKILL.md) | Creating a preset from an existing Standard map, changing Standard or tracing a result to the recipe, preview, delivered script or game. |
| `civ7-architecture-authority` | Placing code, moving boundaries, changing MapGen stage/step/domain shape, separating core/mod/adapter/generated concerns, or reviewing architecture drift. |
| `civ7-product-authority` | Deciding product/domain ownership, public SDK/CLI/mod behavior, official game-data authority, consumer contract claims, or proof boundaries. |
| `civ7-operational-debugging` | Debugging build/deploy/log/in-game evidence across generated mod output, deployed Civ7 Mods folders, official resources, and proof boundaries. |
| `civ7-orpc-control-architecture` | Deciding which responsibilities belong to Controller, Play, Civ 7 Operations, the Local API, apps and providers. Use the published vendor skills for oRPC and Effect mechanics. |
| `civ7-play-game` | Inspect a running game with the built CLI, check turn readiness and preview a visible path. See [current limits](../../docs/system/cli/OPERATIONS.md#legacy-game-commands) before planning any action. |

## Global Skills

The following guidance is published by RAWR HQ. Load it from the global
provider under its exact skill name rather than recreating it locally:

- `habitat:workstream-runner`
- `habitat:systematic-workstream`
- `habitat:dual-role-workstream`
- `habitat:workstream-review-loops`
- `habitat:dra-structural-watcher`
- `dev:graphite`
- `dev:orpc`
- `dev:effect-orpc`
- `dev:effect-ts`
- `dev:inngest`
- `dev:effect-inngest`
- `dev:refactor-typescript`

## Operating Rules

- Read the root `AGENTS.md` first, then the closest subtree `AGENTS.md` for files being touched.
- Load the smallest skill set that covers the work.
- Create or retain a local skill only when it contributes Civ7-specific durable authority. Compose global skills for vendor, language, tooling, or Habitat substrate/workstream guidance instead of copying them.
- Keep `SKILL.md` files lean. Put deeper rules in `references/` and copy-forward templates in `assets/`.
- Do not store temporary workstream state in these skills. Use `docs/projects/<project>/...` for project state and phase artifacts.
- Use `openspec/` for implementation change records once a project slice becomes an OpenSpec workstream.
- Update a skill only when durable authority changes.
