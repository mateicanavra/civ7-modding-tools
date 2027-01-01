<toc>
  <item id="purpose" title="Purpose"/>
  <item id="system" title="System model (what MapGen is)"/>
  <item id="layers" title="Layers (contracts → execution)"/>
  <item id="ownership" title="Ownership + boundaries"/>
  <item id="anti-goals" title="Anti-goals"/>
  <item id="anchors" title="Ground truth anchors"/>
</toc>

# MapGen architecture (explanation)

## Purpose

The same generator can run in a browser, the CLI and Civ VII. The recipe
decides how the world forms. Core turns its stages into an executable plan.
The host supplies the setup and the adapter, so a calculation does not
need to know which application started it.

See [the contracts](../reference/REFERENCE.md) for signatures and
[the policies](../policies/POLICIES.md) for rules that span modules.
The [normalization packet](../../../../projects/engine-refactor-v1/architecture-normalization-packet.md)
records the earlier design decisions.

## System model (what MapGen is)

MapGen is a deterministic pipeline system that produces:
- **pipeline artifacts** (internal products used to build other products), and
- **engine fields/effects** (adapter-visible outputs consumable by Civ7).

The system is designed so:
- ordering is explicit and reviewable,
- dependencies are explicit and validated,
- and observability (trace + viz) is first-class.

## Layers (contracts → execution)

Think of MapGen as these layers:

1) **Domains**
   - own algorithmic “ops” (compute/plan modules) + shared semantics (e.g., knob enums).
2) **Steps**
   - orchestration units that:
     - select exact artifact authorities and typed completion ids in `requires`/`provides`,
     - declare operation bindings,
     - and implement `run()` (plus optional `normalize()`).
3) **Stages**
   - author-facing grouping and config surface:
     - knobs and stage/step config surfaces,
     - compile “surface config” → per-step config inputs.
4) **Recipe**
   - composes stages/steps into a canonical pipeline for a given output posture (e.g. “standard”).
5) **Compilation**
   - config compilation (strict schema validation + normalization),
   - plan compilation (turn recipe into step nodes and validate exact dependency providers).
6) **Execution**
   - executor runs step nodes with:
     - exact artifact admission and write-once publication proof,
     - executor-owned trace sessions and revocable step-event leases,
     - optional post-step metrics/visualization facet sinks.
7) **Consumers**
   - Studio and other runtimes run the pipeline via a run boundary (often a worker).
   - Host-specific controls and installation decisions stay outside the recipe.

## Ownership + boundaries

- Domains own ops and shared semantics; steps own orchestration, not algorithms.
- Stages own author surface shape; recipes own pipeline composition and ordering.
- Plan compilation owns selected-provider validation, including exact artifact identity and one
  earlier provider. The executor owns artifact-publication proof, trace
  identity/selection/lifecycle, and optional facet dispatch; steps must not reimplement gating or
  observe an environment sink.
- Occurrence-scoped authority covers declared artifact access, exact engine methods, deterministic
  random helpers, and step trace events. The executor retains the raw
  adapter privately; each step receives only the engine methods named by its frozen contract.
- Authoring factories detach caller-owned contract graphs and capture tuple/map declarations through
  data descriptors, so admission never invokes accessors or retains mutable container structure.
- Studio owns UX and run boundary; it must not require SDK internals beyond stable surfaces.

## Anti-goals

- Implicit cross-step coupling (“it works because we happen to run step X before Y”).
- “Magic” dependencies not expressed as exact artifacts or typed completions.
- Tutorials that teach internal alias imports or fragile module paths.

## Ground truth anchors

- Step + stage + recipe authoring surfaces: `packages/mapgen-core/src/authoring/index.ts`
- Authoring caller-data and contract-graph snapshotting: `packages/mapgen-core/src/authoring/snapshot/`
- Config compilation: `packages/mapgen-core/src/compiler/recipe-compile.ts`
- Execution plan schema + compilation hooks: `packages/mapgen-core/src/engine/execution-plan.ts`
- Pipeline executor (artifact publication + trace scoping): `packages/mapgen-core/src/engine/PipelineExecutor.ts`
- Standard recipe (canonical consumer-facing pipeline): `packages/swooper-physics/src/recipes/standard/recipe.ts`
