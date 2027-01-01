<toc>
  <item id="purpose" title="Purpose"/>
  <item id="scope" title="Scope + ownership"/>
  <item id="contract" title="Contract (what is guaranteed)"/>
  <item id="stage-order" title="Stage order (current)"/>
  <item id="completion-topology" title="Completion topology"/>
  <item id="config" title="Config surface (schema + posture)"/>
  <item id="domains" title="Domains + ops registry"/>
  <item id="anchors" title="Ground truth anchors"/>
</toc>

# Standard recipe (Swooper Maps)

## Purpose

[Standard](../../../../../packages/swooper-physics/src/recipes/standard/recipe.ts)
is the recipe behind Earthlike, Desert Mountains and The Sundered
Archipelago. To change a named map, [edit a setting in Studio](../tutorials/tune-a-preset-and-knobs.md).
To change the calculations, find the stage below and follow its inputs
to the [domain operations](domains/DOMAINS.md).

## Scope + ownership

The standard recipe is **content-owned** (not SDK-owned):

- Recipe implementation lives in the reusable Standard content package:
  `packages/swooper-physics/**`. The shared renderer in `packages/map-realization`
  supplies plans to `apps/map-releases` for standalone builds and the mixed pack.
- The core SDK (`@civ7/mapgen-core`) provides the authoring/runtime mechanism.

## Contract (what is guaranteed)

- The standard recipe is authored via the MapGen authoring SDK (`createRecipe`, `createStage`, `createStep`).
- Stage order is explicit in `contract-manifest.ts`; recipe composition is checked against it.
- Config surface is strict and stage-scoped.
- Selected plans validate exact artifact authorities and typed engine-transaction completions.
- Domain routers contribute one canonical executable operation surface to recipe composition.

## Stage order (current)

The names below are stable runtime stage IDs. Physical source roots use semantic
family nesting and do not need to mirror those hyphenated identities. The current
stage order is:

1. `foundation-mantle`
2. `foundation-lithosphere`
3. `foundation-tectonics`
4. `foundation-orogeny`
5. `foundation-projection`
6. `morphology-coasts`
7. `morphology-erosion`
8. `morphology-islands`
9. `morphology-shelf`
10. `hydrology-climate-baseline`
11. `hydrology-hydrography`
12. `morphology-features`
13. `hydrology-climate-refine`
14. `ecology-pedology`
15. `ecology-biomes`
16. `map-morphology`
17. `map-hydrology`
18. `map-elevation`
19. `map-rivers`
20. `ecology-features`
21. `map-ecology`
22. `placement`

The five `foundation-*` stages are a sibling family decomposed from the former
single `foundation` stage; their steps run in the same order, so output is
byte-identical (see the FOUNDATION domain reference for the stage→step map).
The `morphology-shelf` stage computes the continental shelf after
`morphology-islands` publishes initial island ground, so every
new island and microcontinent receives coherent coast and shelf evidence.
Initial hillslope diffusion has no preliminary routing or sediment-transport
lane. Hydrography runs one `network` step that privately composes certified
water solves and channel incision, seals integer final topography once, then
solves the final network on that publication. All three retained products use
one certified cycle at rate 0.02, m 0.5, n 1 while retaining independent
hillslope diffusion, era, age and posture controls. These are model-coordinate
controls, not calibrated metres or geological ages.
`morphology-features`
selects exposed mountains and volcanoes outside wet bodies and reserved dry
channels and derives landmasses/coastlines from final exposed truth.
Original-water and initially submerged ground, marine geography, fixed sea
datum and material substrate remain unchanged; climate
refinement and terrestrial ecology use the appropriate original-marine or
exposed-land population rather than one interchangeable water mask.

Note:

- “foundation-\*/morphology-\*/hydrology/ecology-\*” stages are primarily **truth** producers.
- “map-\*” and “placement” stages are primarily **projection** / engine-facing surfaces.

## Completion topology

The Standard catalog contains only transactions whose successful mutation of
invisible Civ7 state is consumed by a later selected step and cannot be replaced
by an admitted outcome artifact.

| Provider | Completion | Consumer | External state consumed |
|---|---|---|---|
| `plot-coasts` | `map.coasts-plotted` | `plot-continents` | materialized coast terrain |
| `plot-continents` | `map.continents-plotted` | `plot-mountains`, `plot-volcanoes` | validated continent terrain |
| `plot-mountains` | `map.mountains-plotted` | `build-elevation` | projected mountain terrain |
| `plot-volcanoes` | `map.volcanoes-plotted` | `build-elevation` | projected volcano terrain |
| `build-elevation` | `map.elevation-built` | `plot-rivers` | current Civ7 elevation |
| `plot-rivers` | `map.rivers-plotted` | `plan-natural-wonders` | final native river surface |
| `plot-biomes` | `engine.biomes-applied` | `features-apply` | current engine biome classification |
| `features-apply` | `engine.features-applied` | `plan-natural-wonders` | admitted current feature surface |
| `place-natural-wonders` | `placement.natural-wonders-placed` | `prepare-placement-surface` | wonder-driven terrain mutations |
| `prepare-placement-surface` | `placement.surface-prepared` | `plan-resource-demands`, `observe-placement-parity` | maintained water, terrain, and area state |
| `place-resources` | `placement.resources-placed` | `place-discoveries` | current resource occupancy |
| `place-discoveries` | `placement.discoveries-placed` | `assign-advanced-starts` | discovery state consumed by fertility recalculation |

This table documents product causality; the typed step configs and selected-plan
compiler remain the executable authorities. Accepted lake projection and start
assignment use post-action outcome artifacts instead. The certified lake
artifact is the exact accepted physical water footprint, not a retained native
`isLake` snapshot. Advanced starts have no
completion because no selected consumer reads their resulting engine state.

## Config surface (schema + posture)

An internal stage exposes step settings alongside any knobs. A stage with
its own compiler can expose different public controls. Both shapes are
closed. A compiled stage with no controls persists exactly `{}` even if
it supplies fixed step settings. An `advanced` wrapper or invented empty
knobs are not valid substitutes. See [validation](../policies/SCHEMAS-AND-VALIDATION.md).

The standard recipe publishes:

- `STANDARD_RECIPE_CONFIG_SCHEMA` (strict)
- `STANDARD_RECIPE_CONFIG` (default config)

Config is stage-scoped and must be strict (`additionalProperties: false`).

Examples in Standard:

- Step overrides on internal stages live at `<stageId>.<stepId>`.
- `hydrology-hydrography.water` contains the `certified-sill-spill` identity
  and its four physical operation envelopes. `knobs.riverDensity` controls
  physical classification. There is no legacy solver, lake quota or fallback.
- `map-rivers` is configurationless: Core supplies its closed empty surface,
  with no redundant projection identity or selection controls. All shipped Standard maps use this physical/native
  chain, preserving their own forcing and density settings. Retired config
  identities are refused rather than silently interpreted as current physics.
- `map-hydrology` projects final-refined rainfall and accepted lake water before
  `map-elevation` submits authored numeric elevation. `map-rivers` then writes
  every admitted dry MINOR/NAVIGABLE source, finalizing the authored network once.
  Immutable projection intent and later engine readback remain separate.
  Physical water, native lake category, and native numeric water level are not
  interchangeable. Final river-class readback does not establish directed-edge,
  through-lake navigation, or freshwater parity; production-native qualification
  remains separate from headless recipe proof.
- The fixed Swooper biome-to-Civ7 projection policy stays beside `plot-biomes`
  rather than becoming authored configuration.
- Mountain/foothill strategy config belongs to
  `morphology-features.mountains`. The `map-morphology.plot-mountains` step is
  projection-only and rejects truth-planning knobs/config.
- Placement exposes product-facing controls for natural wonders, discoveries,
  resources, starts, and the resource↔start support pass; the `resources`,
  `starts`, and `support` groups are derived from the owning op's default
  strategy config schema (no hand-shadowed schemas). Adapter resource catalogs
  and runtime player counts are supplied by the run environment rather than
  authored map config. Resource planning runs before start assignment;
  resource stamping runs after the support pass (`plan-resource-demands →
  select-resource-sites → assign-starts → adjust-resources →
  place-resources`). The final `placement`
  step consumes product artifacts; it does not rerun product materialization.
  See [`docs/system/libs/mapgen/reference/domains/PLACEMENT.md`](domains/PLACEMENT.md).

## Domains + ops registry

`collectOperations` registers Foundation, Morphology, Hydrology, Ecology,
Placement **and Resources**. Configuration compilation uses the registry
to bind operation contracts to implementations by ID. For example, the
placement stage calls `resources.sites.ops.selectResourceSites`.
[Trace the plan](domains/DOMAINS.md#trace-a-resource) before changing
a placement step.

## Ground truth anchors

- Standard recipe composition: `packages/swooper-physics/src/recipes/standard/recipe.ts`
- Standard completion catalog: `packages/swooper-physics/src/recipes/standard/completions.ts`
- Example stage schema/knobs posture: `packages/swooper-physics/src/recipes/standard/stages/foundation/mantle/index.ts`
- Stage authoring contract: `packages/mapgen-core/src/authoring/stage/create.ts`
- Policy: truth vs projection: `docs/system/libs/mapgen/policies/TRUTH-VS-PROJECTION.md`
