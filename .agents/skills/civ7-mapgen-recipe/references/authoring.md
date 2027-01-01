# From a landscape question to a graph

## Which side receives the rain?

[Windward](../../../../packages/mapgen-catalog/test/fixtures/windward.ts) samples two ridges on a cylinder.
Each row starts at an ocean hex. Air picks up moisture over water and loses
a fraction of what remains over land. Higher ground extracts a larger
fraction. A west wind moves east. Switch it and the wetter slope should
move with it. A global mean cannot tell you which slope got wetter.

The rain index runs from 0 to 200. It saturates, so its sum cannot measure
the water budget. This model has no transport between rows. A landlocked row
must stay dry. Starting with a full reservoir at column zero would invent
a source there. Rotate a row through the seam and check that the rain
rotates with it.

## Find the primitive

Check [Core’s exports](../../../../packages/mapgen-core/package.json) and the
corresponding built declarations under `packages/mapgen-core/dist` before
writing a helper. Use public imports in the model.

| Job | Start here | Check |
| --- | --- | --- |
| Neighbours, flood fills and paths | `@civ7/mapgen-core/lib/grid` | [OddQ names](../../../../packages/mapgen-core/src/lib/grid/neighborhood/hex-oddq.ts) use **row** parity. Try even and odd rows across the X seam. Y clips. Check traversal order when ties or random draws depend on it. |
| Repeatable terrain | `@civ7/mapgen-core/lib/noise` | `PerlinNoise.fromFullSeed` preserves seed distinctions. Sample around a cylinder for periodic X. Give independent random processes stable labels. |
| Starts, resources and map sizes | [Map Policy](../../../../packages/civ7-map-policy/AGENTS.md) | Check the actual roster, budget and eligible plots before interpreting a forecast as placement. |
| Rivers, wonders and placement | [Adapter contract](../../../../packages/civ7-adapter/AGENTS.md) and [generated map declarations](../../../../packages/civ7-game-api/AGENTS.md) | Identify the phase, possible rejection and available readback. An official call site alone establishes neither a signature nor host availability. |
| Dependencies and observations | `graph()`, the compiled plan and `@civ7/mapgen-core/trace` | Look for a declared artifact, metric or emitted layer at the step of interest before adding logging. |

**Can a flood fill cross the seam?** Find `collectMaskComponentsOddQ` in
`@civ7/mapgen-core/lib/grid`. Put two marked cells at opposite ends of
one row. They should form a single component.

**Can this hex take silver?** From the root, trace the eligibility check
through the write and readback.

```sh
rg 'canHaveResource|canPlace|setResourceType|getResourceType' packages/civ7-adapter/src/types.ts packages/mapgen-game/src
rg 'resource-' packages/civ7-game-api/src/map-resolution.json
```

Check the receiver and phase. A weighted candidate test and a final
placement check can pass different flags. The resolution table identifies
mapped script modules. It cannot establish the behavior of a host global.

## Build the graph

Use [Core authoring](../../../../packages/mapgen-core/src/authoring/index.ts)
through `@civ7/mapgen-core/authoring`. Keep the first experiment together.

- **Field.** `grids("windward")` defines a factory for typed fields with
  one value per hex, indexed by `y * width + x`. Give each output a unique
  name. Document units and missing values. Use `defineArtifact` for other
  shapes, such as a list of river segments.
- **Dependency.** In `recipe`, put producers first. In `step`, pass a
  single-output producer or the exact artifact in `from`. Order alone
  grants no read. Windward’s `from: [ridge]` gives the rain step
  `inputs.ridge.height`. Return a new field and leave upstream arrays
  intact. If erosion moves a river, the settlement step needs the new course.
- **Model inputs.** Heartlands’ four editable controls feed the model
  directly. For example, canopy and succession both read `recovery`.
  Reuse the same schema for a shared input.
- **Stage knobs.** A stage can translate a higher-level choice into several
  parameters. Standard’s [Hydrography stage](../../../../packages/swooper-physics/src/recipes/standard/stages/hydrology/hydrography/index.ts)
  compiles `riverDensity` into adjustments to `minorPercentile` and `majorPercentile`.
- **Presets.** A saved preset supplies a complete set of settings.
  Windward’s `schema` describes those flat settings and `nativeSchema`
  describes the staged configuration the recipe derives from them.
  For a new preset, `definition.preset(metadata, { wind: "east" })`
  resolves authored edits against defaults. For a saved file, pass
  `catalog.admit(JSON.parse(text))` the whole envelope. The recipe’s
  `admit` checks only the inner settings. [Reject incomplete input](../../../../docs/system/libs/mapgen/policies/SCHEMAS-AND-VALIDATION.md)
  so a missing wind cannot silently become west.
- **Run.** Follow the [experiment](../assets/windward.mjs.template).
  Select a complete map file. Compile once with
  `const program = selected.compile(facts)`. For offline runs, import
  `createMapHeadlessAdapter` from `@civ7/mapgen-catalog/factory` and call
  `program.run(createMapHeadlessAdapter(facts))`. Keep the map seed,
  game seed, dimensions, latitude bounds, roster and options together.
  Models see only their declared setup, inputs and settings.

## Extend a recipe

One artifact can contain many fields. For independent outputs, operations,
engine access or explicit setup capabilities, use `defineStep` and
`createStep` for the step that needs them. Keep the existing model steps.
They work directly in `createStage({ id: "atmosphere", steps: [ridge, rain] })`.
For explicit stages, pass the `createRecipe` result to `bindRecipe`.
Choose result fields using the exact artifacts the steps provide.
Preserve effect order when moving steps. Compare the inspected plan,
execution order and resulting fields for identical inputs.

Follow [Windward's promotion](../../../../docs/system/libs/mapgen/reference/STAGE-AND-STEP-AUTHORING.md#growing-a-model-into-a-map)
when one calculation needs another strategy. Keep the ridge, field
authorities, visualization and map proposal. Pass the same proposal to
`createEffectStage(fields, propose)` as the last stage. Confirm a failing
strategy stops the run before the host writes anything. Do not add a
second dispatch path in a host.

For a larger paired check, run the [growth experiment](../assets/windward-growth.mjs.template)
after building the public dependencies. It compares both winds across 32
seeds and four sizes, then compares the knob with its exact rate edits.
The printed counts measure the effect of the knob, not a target for tuning.

```sh
bun --cwd packages/mapgen-catalog - < .agents/skills/civ7-mapgen-recipe/assets/windward-growth.mjs.template
```

For two ways to compute the same result, keep the operation’s input and
output contract and add a strategy. See the
[operation and strategy templates](../../civ7-mapgen-workstream/assets/recipe-scaffolds.md)
and [Standard’s registration](../../../../packages/swooper-physics/src/recipes/standard/recipe.ts).
Changing only the strength of an existing strategy is a settings edit.

## Declare the map

Windward's `mapEffect` proposes a cell for each plot. Its rain comes
from the same field as the `windward.rain` layer. The effect runs in the
plan, after both fields exist. Preserve the order of placement decisions
in the recipe. A host that applies them again could place resources twice.

Use `map` from `@civ7/mapgen-game` to pair the recipe with its identity
and latitude bounds. Expose the complete default, named presets, schema,
graph and settings paths from that definition. Register the product once
in `@civ7/mapgen-catalog`. The editor reads metadata from
`@civ7/mapgen-catalog/editor`. The worker looks up the recipe, loads its
definition and selects the file. Show only the outputs the map provides.
Windward supplies rain without a resource forecast.

For local experiments, import `createMapCatalog` from
`@civ7/mapgen-catalog/factory` and supply only the entries you need.
Try `const file = catalog.choice("windward-east")` in the lesson.
Its `recipe` is still `"windward"`, so `catalog.get(file.recipe)` returns
the same entry for both winds.

For a new playable recipe, check the [map host declaration](../../../../packages/map-realization/README.md)
and match the map row, imported script and planned bytes to the same selection.
For existing recipes, [select saved maps for a pack](../../civ7-mapgen-workstream/SKILL.md#build-a-mixed-map-pack)
without adding another host.
