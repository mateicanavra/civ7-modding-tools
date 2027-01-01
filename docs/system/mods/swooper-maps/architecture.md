# Status: Mod doc (Swooper Maps)

This page documents the Swooper Maps mod’s own architecture.
It is **not** canonical MapGen SDK documentation.

Canonical MapGen docs:

- `docs/system/libs/mapgen/MAPGEN.md`
- `docs/system/libs/mapgen/reference/REFERENCE.md`
- `docs/system/libs/mapgen/explanation/ARCHITECTURE.md`

# Map Generator Runtime Architecture

## Overview

`@swooper/swooper-physics` owns the Standard recipe, its domains, authored
maps, metrics, visualizations and diagnostics. A preview runs the recipe
with the headless adapter. It does not build or install a mod.

[`@civ7/map-realization`](../../../../packages/map-realization/README.md)
builds a private program for each product. Its `mapHosts` entry for
Standard pairs the Swooper membership, hazards and localization with
that program. Heartlands has its own project plan. The workflows below
describe Swooper.

| Caller | Input | Output and owner |
| --- | --- | --- |
| Map releases: Swooper | Shipped catalog at build time | Stages stable `mod-swooper-maps` for standalone deployment. |
| Map releases: [mixed pack](../map-releases.md) | Selected recipe and configuration IDs | Stages one `civ7-map-pack` mod with its own labels and physical effect IDs. |
| Controller build | Shipped Earthlike with the game's seed, plus the Controller UI | Registers the draft map inside `civ7-controller`. |
| Civ 7 daemon: Save | Current release members plus the exact saved revision | Renders and installs stable `mod-swooper-maps` directly. |
| Civ 7 daemon: Run | Reread, admitted draft manifest | Verifies the Controller registration and replaces only `maps/studio-run.js`. |

Each Swooper script supplies one input to the same Standard program. The catalog
uses the game's seed. A draft carries its requested calculation seed and
correlation. Neither host executes the game program. See [ADR-019](../../ADR.md#adr-019-concrete-civ7-map-adaptation-belongs-to-the-mod-realization).

Canonical JSON map configs plus recipe selection let shipped variants share
one product definition while keeping each selectable world's identity and full
recipe config in one source file.

Shipped map variants are authored only as
`packages/swooper-physics/src/maps/configs/*.config.json`. Each file contains the
map id, display name, description, recipe id, sort order, optional latitude
bounds, and the full flat standard-recipe config payload.
The shipped catalog explicitly selects its JSON imports in
`src/maps/configs/shipped.ts` and orders them by `MAP_CONFIG_CATALOG_IDS`.
Putting an extra file in the directory does not publish it.
`nx run map-releases:build-swooper` validates this selection, renders the
catalog plan and writes the release to `dist/swooper`.
`nx run swooper-physics:gen:studio-map-catalog` projects the same selection
into Studio's built-in catalog.

An explicit authenticated `authoring.mapConfigs({})` request reads the
project directories used by Save. It returns complete map envelopes
ordered by ID and then recipe. Display names can repeat and a local copy can
differ from the bundled preset with the same ID. Each read stands alone.
Opening a copy grants no write access and cannot settle a pending Save.

If a direct `*.config.json` entry is unreadable, redirected, invalid or
misnamed, the response keeps valid siblings and sets `incomplete` to
`true`. The reader skips missing directories and requires at least one
readable project. An unreadable or redirected directory stops the read.
The response exposes no paths and never substitutes bundled presets.

Studio sends the verified daemon identity (`serverInstanceId` and
`serverStartedAt`) as `origin` with the request ID, intent and canonical
draft. Only that daemon can admit a new write. After a lost reply,
`saveDeploy.status` checks the original identity in `expected.origin`
against the stored receipt, together with the submitted intent and draft.
The replacement daemon must also match the actor, game endpoint, source
and installation. An alias resolving to the same Mods directory qualifies.
A receipt issued elsewhere for the same request ID and draft cannot settle
the Save. Keep the draft pending if the match fails and never replay it.
The receipt confirms what was deployed then. Check the current installation
independently before any later write. Recovery grants no right to restore
over another writer.

**Save & Deploy** writes the validated config to the daemon's source
directory. The built definition fixes the release IDs and order. The
daemon reads their current files and the saved revision from that
directory, checking the saved bytes against the writer's digest. A
release member keeps its position. A new ID joins this installation
only; the next Save does not include earlier extra IDs.

The daemon renders the complete file plan using the built program.
Under one installation claim it stages and verifies the files, checks
each source again and replaces the previous installation. Missing,
redirected or changed inputs stop replacement. After failure, the writer
can undo its own source change only if that revision is still present.
Save never runs Nx or uses the release application's output.

**Standalone comparison.** `map-releases:build:studio-deploy`
can stage a reference in `dist/studio-deploy` with one saved revision
overlaid on the shipped catalog. Without a selection this is for
inspection only. A matching selected script does not verify its siblings
or prove which operation installed it.

Each standalone build records intended paths and byte digests beside its tree
(`dist/swooper.json` or `dist/studio-deploy.json`). The build refuses unexpected
files. Inspect unexpected output before removing it and rebuilding. Do not
copy an inventory from another build. Nx restores the release inventory
and tree together. Neither inventory ships in the mod. The mixed pack uses `dist/pack` and
`dist/pack.json` independently. Studio Save never updates the pack.

`nx run map-releases:deploy-swooper` installs the ordinary release. For a
saved revision use Studio Save & Deploy. Both install as `mod-swooper-maps`.
The standalone `deploy:studio` target requires an explicit Mods directory
and a saved revision. None of these checks establishes that the game
loaded the mod. Installing a temporary map cannot enable Run in Game.

### Play a draft

[Install and enable Controller](../../../process/CIV-DEVELOPMENT-HOST.md#install-the-controller).
Play needs no named map pack. The Controller build reuses Standard's authored
hazard definitions under distinct native identifiers. The game adapter maps
those identifiers for a draft, so installing the named catalog alongside
Controller cannot register conflicting effects. Named releases retain their
original identifiers. The mixed pack has a third set of identifiers
shared by all its Standard maps.

### Authored maps

Do not hand-author shipped map wrappers or shipped `.config.ts` files. Generated
TypeScript entrypoints and a tracked deployment tree are intentionally absent:
the build plan derives the deployable output directly from admitted definition
data.

## Physics-Truth Cutover (Ecology + Placement)

Current architecture for ecology, lakes, and placement is intentionally physics-first:

- Pipeline artifacts are immutable products owned and cataloged by their direct
  domain modules (`hydrography`, `lakePlan`, biome/feature intents, and
  resource/wonder plans). Recipe stages select and publish those authorities;
  they do not define artifact catalogs.
- Map and placement stages project admitted Swooper products to engine state.
  In `map-morphology`, mountain and hill projection must finish before volcano
  projection. Where a hill and a volcano overlap, the volcano owns the final
  mountain terrain and feature together.
  Discovery placement is the explicit exception: Civ7's narrative-coupled
  generator owns that product because Swooper has no independent discovery
  policy or stable catalog to materialize.
- The Hydrology hydrography module owns both physical truth and the immutable
  Civ7 river projection (`artifact:map.rivers.projectedRivers`). Its tagged
  variants distinguish legacy navigable selection from complete authored
  minor/navigable source writes. The stable `map.rivers`
  runtime namespace identifies that projection product, not a stage catalog.
- Mutable/current Civ7 state is observed fresh through exact, declared adapter
  bulk-layer capabilities and remains invocation-local. Terrain, elevation,
  biome, feature, water, lake, area, and river reads return detached storage;
  steps request only the layers needed at that lifecycle boundary rather than a
  privileged complete-surface snapshot. Metrics facets may retain completed
  scalar or component evidence, but neither the observation nor the facet
  evidence is a pipeline artifact.
- Certified Earthlike water is computed after final ground but before exposed
  mountain/volcano selection. Exposed land is derived from original land minus
  the accepted physical wet footprint, not a second mutable mask authority.
  The lake step needs both the physical plans and the completed mountain and
  volcano projections. Both follow continent and coast projection. Only then
  can the adapter refresh and read back water across the entire map.
  Classified dry river sources are reserved separately from wet land; neither
  reservation changes ground or turns a dry channel into a lake.
  Thermal forcing retains original marine geography; terrestrial ecology uses
  exposed land. See [ADR-020](../../ADR.md#adr-020-earthlike-water-precedes-exposed-landform-selection).
- Certified bodies project whole footprints, and elevation/river maintenance
  requires every accepted cell to remain water with COAST terrain. Native
  `isLake` classification is observed independently, not required of every
  physical body. Physical ground, the certified spill-level water surface, and
  native numeric height are separate authorities: native inland-water leveling
  does not rewrite either physical field or establish spill-height parity.
  Numeric adjustments require available readback and qualified local surface
  evidence, not the physical wet mask alone.
- Earthlike explicitly selects `certified-sill-spill` water and
  `authored-network` river projection. Other shipped maps retain explicit legacy
  models, not automatic fallback. Final placement observes water, native lake
  category, elevation and authored river-class parity without rewriting intent.
  River classes do not prove directed native edges, through-lake navigation,
  or freshwater bonuses. Complete production-native qualification remains
  separate from the passing headless integration proof; its bounded evidence
  lives in the [integration packet](../../../projects/native-map-controls/basin-integration.md).

Placement runtime now uses:

- deterministic stamping for natural wonders,
- deterministic resource plans materialized through typed adapter intent APIs,
- typed per-placement outcomes for resource reconciliation,
- Civ7's official discovery generator, with observed counts retained as metric
  and log evidence rather than a second Swooper-authored discovery product.

The adapter, not a downstream mod-specific generator path, owns Civ7 feasibility
checks and engine materialization calls. Resource rejections are accepted only when
typed by the adapter; resource readback mismatches are fail-hard drift evidence.
Discovery materialization delegates to Civ7 because no independent Swooper
discovery policy exists. Swooper supplies the already-assigned major starts and
polar exclusion margin, then retains attempted, placed, and rejected totals
without claiming per-tile reconciliation that Civ7 does not expose.
After discovery placement, Civ7 recalculates fertility and assigns advanced
start regions. Terminal parity reads the surface only after both calls finish
so it can report drift introduced during placement.

## Current code pointers

- Definition owner: `packages/swooper-physics/`
- Map config authority: `packages/swooper-physics/src/maps/configs/*.config.json`
- Recipes and domains: `packages/swooper-physics/src/{recipes,domain}/*`
- Catalog staging and deployment: `apps/map-releases/`
- Game entry: [program.ts](../../../../packages/map-realization/src/map-script/program.ts) and [bootstrap.ts](../../../../packages/map-realization/src/map-script/bootstrap.ts)
- Setup and execution: [game loader](../../../../packages/mapgen-game/src/loader.ts), [capture](../../../../packages/mapgen-game/src/capture.ts) and [adapter](../../../../packages/mapgen-game/src/adapter.ts)
- File plans: [map hosts](../../../../packages/map-realization/src/index.ts) and [registration](../../../../packages/mapgen-game/src/registration.ts)
- Draft installation: `apps/civ7-daemon/src/runtime/adapters/map-realization.ts`
- Generated Civ7 mod tree: `apps/map-releases/dist/swooper/*`

## Legacy TypeScript Architecture (M6)

- Entry scripts resolve map init data via `applyMapInitData` / `resolveMapInitData` in `src/maps/_runtime/map-init.ts`.
- Entry scripts build run settings + recipe config (see `src/maps/_runtime/standard-config.ts`).
- Entry scripts select a recipe (e.g., `standardRecipe`) and execute via `runStandardRecipe` (or `recipe.run` directly).
- Steps read per-step config from the recipe config; run-global overrides live in `RunRequest.settings` and surface as `context.settings`.

This section is retained as historical context and is not used by the current code pointers above.

Example (minimal runnable pipeline):

```ts
import standardRecipe from "./recipes/standard/recipe.js";
import { applyMapInitData } from "./maps/_runtime/map-init.js";
import { runStandardRecipe } from "./maps/_runtime/run-standard.js";

const init = applyMapInitData({ logPrefix: "[MOD]" });
runStandardRecipe({ recipe: standardRecipe, init, overrides: {} });
```

## Dependency Chain Visualization (M6)

```
┌─────────────────────────────────────────────────┐
│ CIV VII Engine                                  │
│ Loads: entry script (map variant)               │
└───────────────────┬─────────────────────────────┘
                    │
        ┌───────────▼──────────┐
        │ Entry File           │
        │ ├─ applyMapInitData  │  ← Adapter seed + init
        │ └─ runStandardRecipe │  ← Executes recipe
        └───────────┬──────────┘
                    │
        ┌───────────▼──────────┐
        │ recipe.run()         │
        │ ├─ compile plan      │  ← ExecutionPlan
        │ └─ execute plan      │  ← PipelineExecutor
        └───────────┬──────────┘
                    │
        ┌───────────▼──────────┐
        │ Step graph            │
        │ └─ steps read config  │  ← recipe config + context.settings
        └──────────────────────┘
```

## Operational Note

Civ 7 Operations owns admission, cancellation, evidence and recovery. A
Controller read can establish which script the shell selected. It cannot
establish which launch loaded a map. A second start can produce the same
terrain, and Restart can reuse the first game's identifiers. Report dispatch
separately from an observed load. Do not retry a launch to recover a lost reply.
See the [Run outcome](../../../projects/civ7-capability-realization/OUTCOME-MODEL.md#map-run-operation).

## Legacy JS Architecture (Archived)

The pre-M4 JS architecture relied on presets, global runtime config storage, and `tunables` rebinds to feed the orchestrator. That flow (including `bootstrap({ presets })` and `stageConfig` enablement) is intentionally removed in M4 and should not be used for current mod entrypoints.
