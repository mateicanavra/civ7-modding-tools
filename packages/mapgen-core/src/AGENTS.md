# MapGen Core sources

Follow the [Core package rules and Nx checks](../AGENTS.md) for `packages/mapgen-core/src/**`.

- Start with the [authoring exports](authoring/index.ts) for shared SDK contracts.
  See [stage and step authoring](../../../docs/system/libs/mapgen/reference/STAGE-AND-STEP-AUTHORING.md).
- Trace settings through [recipe compilation](compiler/recipe-compile.ts)
  and [execution planning](engine/execution-plan.ts).
- For runtime behavior, start with the [pipeline executor](engine/PipelineExecutor.ts).
  Keep steps deterministic from `MapContext` and validated config. Publish
  data for later steps only through declared artifacts.

Keep product algorithms, mod entrypoints and Civ VII imports outside Core.
For concrete Standard behavior, follow the [Swooper router](../../swooper-physics/AGENTS.md).
Choose tests by [component](../test/README.md).
