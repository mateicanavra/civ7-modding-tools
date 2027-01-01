# System

Civ7 Modding Tools is a Bun and Nx monorepo whose components compose product
capabilities by role rather than by historical package name.

## System Roles

- **Packages** own pure reusable contracts, algorithms, parsing, planning, and
  deterministic policy.
- **Resources and providers** own one foreign capability's acquire/use/release
  contract and concrete acquisition.
- **Services** own semantic capability facts, policy, transitions, correction,
  and a public in-process client.
- **Plugins** project capabilities into CLI, server API, web, workflow, or mod
  definition surfaces.
- **Apps** declare product composition, profiles, roles, qualified adapters,
  and process entrypoints. Shared runtime owns acquisition, binding, mounting,
  observation, and disposal.

Every admitted kind is closed: required leaves define its spine and optional
leaves are finite, explicit capabilities.

## Current Product Chains

- **Game knowledge.** The [official resource workflow](process/resources-submodule.md)
  supplies source evidence for generated script declarations and map policy.
- **Map preview.** [Studio](../apps/mapgen-studio/README.md) runs Standard or
  Heartlands in its browser worker. The [CLI diagnostic dump](system/libs/mapgen/how-to/debug-with-trace-and-viz.md)
  runs either recipe locally. Both hosts use the headless adapter.
  [Heartlands Explore](../apps/mapgen-studio/README.md#explore-heartlands-offline)
  uses [cartography](../packages/mapgen-cartography/src/index.ts) to draw
  and pick hexes from a completed preview without rerunning the recipe.
- **Standalone maps.** The [map releases app](system/ARCHITECTURE.md#from-recipe-to-selectable-map)
  builds [Swooper Maps](system/mods/swooper-maps/architecture.md),
  [Orison: Heartlands](system/mods/orison-heartlands.md) and the optional
  Civ VII Map Pack independently. The pack mixes both recipes in one mod.
  Each map runs its own recipe through the shared [game adapter](../packages/mapgen-game/README.md).
- **Save & Deploy.** Studio submits one configuration to Civ 7 Operations
  through the Local API. The daemon writes its project file and replaces
  that recipe’s standalone installation. The pack stays unchanged. The
  [CLI](system/cli/OPERATIONS.md#game-commands) can inspect the same operation.
- **Local playtests.** The [local Studio launcher](../apps/mapgen-studio/README.md#local-draft-session)
  pairs the editor with the Local API. **Play** sends the draft to Operations,
  which deploys the temporary script and asks Controller to apply and check
  setup before starting from the main menu. The standalone web build offers
  browser preview without game access.
- **Live observations.** The CLI can [inspect visible plots](system/cli/OPERATIONS.md#inspect-one-plot-or-a-small-area)
  through Play and the in-game Controller over Tuner. This read cannot
  establish which launch produced the map.
- **Study reading.** [Civ VII Atlas](../apps/civ7-atlas/README.md) builds
  a static reader. Selected books and their assets are separate from the
  build. Neither Studio nor the Local API serves as its backend.

## Toolchain

- **Package manager and runtime:** Bun
- **Task graph:** Nx
- **Language:** TypeScript
- **Architecture and policy:** Habitat
- **Stacked changes:** Graphite

## References

- [Architecture](system/ARCHITECTURE.md)
- [Testing](system/TESTING.md)
- [Architecture Decisions](system/ADR.md)
- [Deferrals](system/DEFERRALS.md)
- [Mod authoring SDK](system/sdk/overview.md)
- [CLI](system/cli/OPERATIONS.md)
- [Dacia release](system/mods/dacia.md)
- [Swooper Physics](system/mods/swooper-maps/architecture.md)
