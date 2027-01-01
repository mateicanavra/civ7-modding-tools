# System

Studio, the CLI and Civilization VII can run the same authored recipe.
They differ in how they get inputs, what they can change and what they
can tell you about the result.

## System Roles

- **Packages** contain reusable code or portable product definitions.
  [MapGen Core](../packages/mapgen-core/) builds and executes recipes.
  [Swooper Physics](../packages/swooper-physics/) defines Standard.
  [Orison](../packages/orison-heartlands/) defines Heartlands.
- **Resources** describe access to external systems. **Providers** open
  and close that access, for example a connection to Civ's Tuner.
- **Services** decide which actions are allowed and track their outcomes.
  Operations coordinates Save and Play. Controller calls the game.
  Play interprets game state for a player.
- **Plugins** expose capabilities through the [CLI](../plugins/cli/),
  the [Local API](../plugins/server/) and [web interfaces](../plugins/web/).
- **Apps** select those components and supply the runtime or build target.
  For example, the map release app turns selected configurations into
  mods that Civ can load.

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
  [Civ VII Map Pack](system/mods/map-releases.md) independently. The pack mixes both recipes in one mod.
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
