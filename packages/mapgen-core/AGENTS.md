# MapGen Core

`packages/mapgen-core/**` owns the shared authoring SDK, compiler, execution
lifecycle, artifacts, tracing and reusable algorithms. Start with the
[source router](src/AGENTS.md) or the [MapGen overview](../../docs/system/libs/mapgen/MAPGEN.md).

## Choose the owner

- For product algorithms, stages and authored maps, see [Swooper Standard](../swooper-physics/AGENTS.md)
  or [Heartlands](../orison-heartlands/src/definition.ts). A pure function can still belong to a product.
- For product selection, setup and the game loader, see [MapGen game integration](../mapgen-game/README.md).
  Keep direct Civ VII imports out of Core. Core keeps `@civ7/adapter` private.
  Steps may call only the engine methods declared by their frozen contracts.
- Keep mutable state local to one run. `MapContext` holds setup and execution
  state. Steps exchange data through declared artifacts. Each `step.id` is
  unique within a recipe. Use `stepId` for tracing and plan fingerprints.

## Verify

Use `nx run mapgen-core:build`, `nx run mapgen-core:check` and
`nx run mapgen-core:test` from the repository root. Nx orders dependencies.
Treat `dist/` as generated output. Follow the [test guide](test/README.md)
and run [workspace validation](../../docs/system/TESTING.md) for cross-package contracts.

See [architecture](../../docs/system/libs/mapgen/explanation/ARCHITECTURE.md),
[policies](../../docs/system/libs/mapgen/policies/POLICIES.md) and the
[normalization history](../../docs/projects/engine-refactor-v1/architecture-normalization-packet.md).
