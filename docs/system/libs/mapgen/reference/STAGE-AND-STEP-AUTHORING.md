<toc>
  <item id="purpose" title="Purpose"/>
  <item id="composing-a-single-output-model" title="Composing a single-output model"/>
  <item id="growing-a-model-into-a-map" title="Growing a model into a map"/>
  <item id="step-contract" title="Step contract (defineStep)"/>
  <item id="step-module" title="Step module (createStep)"/>
  <item id="stage-contract" title="Stage contract (config compilation boundary)"/>
  <item id="recipe-dag-projection" title="Recipe DAG projection"/>
  <item id="anchors" title="Ground truth anchors"/>
</toc>

# Stage and step authoring

## Purpose

Define the canonical authoring-time contracts for stages and steps.

Artifact definitions and catalogs are not stage authoring surfaces. They live
with the direct producing domain module; step contracts select those exact
immutable product authorities for reads and publication.

## Composing a single-output model

Use one pipeline: artifact contracts, steps, stages, then a recipe. The
following helpers from `@civ7/mapgen-core/authoring` remove repetitive
wiring for synchronous models. They do not discover a graph from source
files or infer dependencies from execution order.

```ts
import { grids, recipe, step, Type } from "@civ7/mapgen-core/authoring";

const grid = grids("climate");
const ridge = step("ridge", {
  output: grid("relief", { z: "f32" }),
  controls: { uplift: Type.Number({ default: 2, minimum: 0 }) },
  run: ({ setup, settings }) => raiseRidge(setup, settings.uplift),
});
const clouds = step("clouds", {
  from: [ridge],
  output: grid("sky", { water: "f32" }),
  run: ({ inputs }) => condense(inputs.relief.z),
});
export const climate = recipe("climate", { terrain: [ridge], air: [clouds] });
```

Here `raiseRidge` and `condense` are the author's calculations. They return
`{ z: Float32Array }` and `{ water: Float32Array }`, respectively, with one
value per tile. The grid helper creates ordinary artifacts. A `from`
entry selects one exact artifact, either directly or via its single-output
producer. Moving a contract to a producer module does not require importing
its executable step into its consumers. Use `defineArtifact` for non-grid
payloads, custom metadata, or refinements.

- `step` returns the actual `createStep` module. Use it unchanged in
  `createStage`. Keep the producing module's contract separate when other
  steps or tools need it. For operations, strategies, multiple outputs,
  normalization, initial setup or engine access, use the explicit contract
  and implementation below, not extra properties on `step`.
- `recipe` binds the given groups through `createStage` and `createRecipe`.
  It exposes one flat settings object for models with unique output names.
  It does not add empty knobs or guess an order. `graph()` projects the Core
  DAG; `affectedBy(key)` reports potential downstream effects, not measured
  changes. Keep a shared control definition in one place.
- A **preset** is a complete value. Construct it with
  `climate.resolve({ uplift: 3 })`. For saved JSON use
  `climate.admit(JSON.parse(text))`; no omissions are filled in.
  `climate.compile(setup, settings)` binds those settings to a Core plan.
  Omit settings to use the recipe defaults. Run the plan with
  `run(adapter)` or `runAsync(adapter)`; both use the same executor.
- A **knob** is a higher-level instruction, not another preset. When it
  adjusts several operation fields, keep the authored values intact and
  translate them once in a typed `createStage` compiler. For example,
  Standard's [hydrography stage](../../../../../packages/swooper-physics/src/recipes/standard/stages/hydrology/hydrography/index.ts)
  applies river density to two authored percentiles. Compose such stages
  with `createRecipe` and the operation registry. Do not persist both the
  adjustment and already-adjusted values.

The [public execution tests](../../../../../packages/mapgen-core/test/semantics/recipe-execution.test.ts)
show a step before and after a strategy-backed operation. In a product
with an enforced module layout, retain its contract, implementation,
manifest and router boundaries. The helpers do not replace those owners.

## Growing a model into a map

[Windward](../../../../../packages/mapgen-catalog/test/fixtures/windward.ts)
asks which side of a ridge gets rain. Reverse the wind and the rain shadow
moves. Neither the ridge nor the game's cell projection needs to know how
many seasons there are.

When the question changes to *what if the wind reverses for part of the
year?*, promote only the rain calculation. Compare the
[staged recipe](../../../../../packages/mapgen-catalog/test/fixtures/windward-staged.ts)
with the [shared fields and calculation](../../../../../packages/mapgen-catalog/test/fixtures/windward-fields.ts).

| Change | Owner | Windward example |
| --- | --- | --- |
| Adjust a coefficient | Strategy config | Change `lift` while keeping `base` fixed. |
| Change how rain is computed | Strategy of the same operation | `seasonal` mixes opposite sweeps; `prevailing` uses one. |
| Change several rates together | Stage compiler | Divide both rates by cloud lifetime. |
| Save a world | Map preset | Save the complete authored settings, not the compiled rates. |
| Display or deliver the field | Step facet or terminal projection | Both read the published rain; neither reruns the model. |

The compact `step` that raises the ridge is already a Core step. Keep it.
For rain, declare the operation in `defineStep.ops`; Core adds its strategy
selection to the step's schema. Reuse that schema in the stage's public
surface. In `createStep`, call the bound operation and publish its result.
Pure operations receive dimensions as data; the grid artifact instead
checks cardinality against the active map.

```ts
// Both examples use the same fields, proposal, metadata and native loader.
const effects = createEffectStage(fields, propose);
const core = createRecipe({
  id: metadata.id,
  namespace: metadata.id,
  stages: [atmosphere, effects],
  operations: { [operation.id]: operation },
});
const definition = map({ ...metadata, recipe: bindRecipe(core, fields) });
```

`createEffectStage` declares what the projection **reads**. Its keys name
the inputs to the projection; the values are exact artifact identities.
`bindRecipe` selects what the caller **gets back**. These can differ.
The registered terminal step alone hands its result to the synchronous
host sink. A headless run may omit the sink. Do not apply a proposal again
after execution, or add a proposal to a recipe that already writes those
same changes through its ordered engine steps.

For the staged example a complete inner config looks like this:

```json
{
  "atmosphere": {
    "knobs": { "persistence": 2 },
    "rain-shadow": {
      "wind": "west",
      "rainfall": { "strategy": "prevailing", "config": { "base": 0.09, "lift": 0.74 } }
    }
  },
  "effects": {}
}
```

Core requires one settings object per explicit stage, including the empty
terminal stage. At lifetime 2 the operation receives `0.045` and `0.37`.
Setting those rates directly at lifetime 1 must give the same plan and
world. Persisting the adjusted rates **and** lifetime 2 would apply the
change twice. The compact file has only `wind`; these are two snapshots
of one example, not two registrations or interchangeable file formats.

Run `nx run mapgen-catalog:check` for the
[consumer checks](../../../../../packages/mapgen-catalog/test/semantics/windward.test.ts).
For an unchanged graph and resolved config, compare the plan fingerprint.
Adding the operation changes the resolved config, so compare the whole
ridge, rainfall, visualization and proposed cells instead. The tests also
replace the bound strategy with one that throws: it must run once and
prevent the terminal write. Packaging proves a loadable entry was built,
not that the game executed it.

## Step contract (defineStep)

A step contract defines:

- `id` (kebab-case, stable)
- optional `description` (the sole semantic description authority for the step)
- `requires` / `provides`, the sole ordered dependency lists. Exact `Artifact`
  authorities and typed completion id constants appear together; raw
  `artifact:*` strings are invalid.
- optional `engine` method keys (an exact occurrence-scoped adapter capability set)
- optional recipe-owned `initialSetup` authority (types immutable
  `context.initialSetup` for that step and must match the recipe's exact
  authority; it is invocation context, not a dependency edge)
- optional `ops` decl (op contracts used by the step, with schema-enveloped strategies)
- optional additive `schema` for genuine step-local authored fields

The step is a closed authoring kind. Its directory contains exactly
`config.ts` and `step.ts`, plus an optional `viz.ts` only when the step
definition attaches that visualization. Private orchestration stays in
`step.ts`. Reusable policy, algorithms, immutable products, diagnostics, and
metrics move to their qualified stage, domain, recipe, or SDK owner rather than
becoming loose step helpers.

Operation config is composed into the step schema automatically. Omit `schema`
when that operation surface is complete; Core creates a fresh closed empty
object when a step has neither operation nor step-local fields. An explicit
schema adds only real step-local authoring and must not be an empty shell or
restate bound operation config. Root-schema `description` is refused: author
the step's purpose once through `description`, which Core projects onto the
final composed schema consumed by Stage and Studio.

Representative example (completion + artifact requirements; excerpt; see full file in anchors):

Definition-internal imports are ordinary relative imports. Contract authors
consume the pure root contract and the exact producing module's artifact
catalog; recipe runtime composition alone consumes each domain `router.ts`.
Do not recreate private aliases, flat `/ops`, domain-root artifact catalogs, or
stage-local artifact catalogs as compatibility surfaces.

```ts
import { artifacts as hydrologyHydrographyArtifacts } from "../../../../../../../domain/hydrology/modules/hydrography/artifacts/index.js";
import { artifacts as morphologyLandformsArtifacts } from "../../../../../../../domain/morphology/modules/landforms/artifacts/index.js";
import { artifacts as morphologyShelfArtifacts } from "../../../../../../../domain/morphology/modules/shelf/artifacts/index.js";
import { defineStep } from "@civ7/mapgen-core/authoring/contracts";

import { STANDARD_COMPLETIONS } from "../../../../../completions.js";

/** Contract and compiled configuration boundary for Civ7 river projection. */
export const config = defineStep({
  id: "plot-rivers",
  engine: [
    "isWater",
    "getTerrainType",
    "setTerrainType",
    "getRiverCapabilities",
    "setRiverInfo",
    "finalizeRivers",
    "validateAndFixTerrain",
    "storeWaterData",
    "recalculateAreas",
    "readRiverProjection",
  ] as const,
  requires: [
    STANDARD_COMPLETIONS.elevationBuilt,
    hydrologyHydrographyArtifacts.hydrography,
    hydrologyHydrographyArtifacts.lakePlan,
    hydrologyHydrographyArtifacts.projectedLakes,
    morphologyShelfArtifacts.shelf,
    morphologyLandformsArtifacts.topography,
  ],
  provides: [
    STANDARD_COMPLETIONS.riversPlotted,
    hydrologyHydrographyArtifacts.projectedRivers,
  ],
});
```

Every leaf `config.ts` exports its step contract through the owner-local binding
`config`. Step contracts import the domain root contract when selecting operations and
the exact producing module's catalog when selecting artifacts. A stage-local
catalog is not an alternate owner. Step contracts never import a domain router.
Each runtime-only domain `router.ts` is imported once by the recipe root to
register executable implementations. Composition code may alias imported
configs when multiple leaves would otherwise collide; it does not rename the
leaf export.

## Step module (createStep)

A step module pairs a step contract with an implementation:

- optional `normalize(config, ctx)` hook (must be shape-preserving)
- `run(context, config, ops, deps)` implementation

`createStep` binds behavior only. `requires` and `provides` select the same canonical artifact
objects used by their owning catalogs, so implementations cannot declare a second provider or validator surface. At each
invocation, Core derives only the exact occurrence-bound `read()` and `publish(value)` capabilities
declared by that step contract; there is no provider runtime registry, map, or cache.

`context.setup` always exposes Core's physical `MapSetup`. A step declaring a
recipe-owned `initialSetup` authority also receives the exact already-admitted
recipe value as `context.initialSetup`. That declaration selects the invocation
context type and preserves exact recipe compatibility; it does not add a
provider, reader, or second admission transition to `deps`.

The same contract binds `deps.engine` to only the declared adapter methods. Calls are
context-first (`deps.engine.method(context, ...)`) and valid only during that exact step
occurrence; `MapContext` never exposes the raw adapter.

Representative example (createStep boundary; excerpt; see full file in anchors):

```ts
import { createStep } from "@civ7/mapgen-core/authoring";
import { config } from "./config.js";

/** Projects admitted river evidence into Civ7 and captures engine readback. */
export const PlotRiversStep = createStep(config, {
  run: (context, stepConfig, ops, deps) => {
    const hydrography = deps.artifacts.hydrography.read();
    const lakePlan = deps.artifacts.lakePlan.read();
    // ... preflight the complete dry-source network against physical water and native capabilities ...
    // ... publish exact projectedRivers intent, submit setRiverInfo writes, and finalize once ...
    // ... maintain Civ caches and retain mutable readback only at the proof boundary ...
  },
});
```

Do not use the old `TerrainBuilder.modelRivers` delegation pattern as a new
MapGen truth template. Hydrology owns river truth; `map-rivers` projects every
admitted dry minor/major source through `setRiverInfo` and finalizes once.
It does not select a visible subset or run procedural native river generation.
Mutable engine readback is observed at the decision or proof boundary that
needs it; it is not a later-consumed artifact.

## Stage contract (config compilation boundary)

Stages exist to compile stage-level configuration into per-step config:

- `stage.surfaceSchema` validates the stage config surface.
- `stage.toInternal({ setup, stageConfig })` returns:
  - `knobs` (derived tuning)
  - `rawSteps` (per-step raw config objects)
- Stage contracts compose step contracts; they do not define artifact catalogs
  or turn mutable engine observations into pipeline products.

The output is then strictly validated and normalized step-by-step by config compilation.

## Recipe DAG projection

`buildRecipeDag(...)` is the read-only authoring projection for visualizing a
recipe's artifact dependency graph. It consumes authored stage contracts and
returns a JSON-safe DTO for tools such as MapGen Studio.

Projection rules:

- Stages are graph nodes.
- Exact `Artifact` references in step `requires` and `provides` create artifact
  edges.
- Typed string completion dependencies in those same lists remain metadata;
  they are not converted into artifact edges.
- Same-stage artifact dependencies are retained as internal edges.
- Recipe order remains the source of truth for stage and step order.

The projection may report diagnostics for missing artifact providers, duplicate
artifact providers, and provided artifacts with no consumers. It must not invent
topology by sorting or repairing the authored recipe.

## Ground truth anchors

- Step contract definition and invariants: `packages/mapgen-core/src/authoring/step/contract.ts`
- Step module creation: `packages/mapgen-core/src/authoring/step/create.ts`
- Artifact runtime implementation: `packages/mapgen-core/src/authoring/artifact/runtime.ts`
- Config compilation uses StageContractAny/StepModuleAny: `packages/mapgen-core/src/compiler/recipe-compile.ts`
- Recipe DAG projection: `packages/mapgen-core/src/authoring/recipe/dag.ts`
- Policy: schemas and validation: `docs/system/libs/mapgen/policies/SCHEMAS-AND-VALIDATION.md`
- Example step config (contract + artifacts): `packages/swooper-physics/src/recipes/standard/stages/hydrology/rivers/steps/plot-rivers/config.ts`
- Example step module (createStep boundary): `packages/swooper-physics/src/recipes/standard/stages/hydrology/rivers/steps/plot-rivers/step.ts`
