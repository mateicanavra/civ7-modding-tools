# System

Studio, the CLI and Civilization VII can run the same map recipe. Where
it runs determines which inputs it sees, what it can change and what you
can learn from the result.

**Studio lost the reply to Play. Can I tell which draft ran?**
[Follow the submitted draft while the author keeps editing](system/ARCHITECTURE.md#studio-and-map-deployment).
For the controls in the Game bar, [recover a Play request](../apps/mapgen-studio/README.md#recover-a-play-request).

## Current Product Chains

| What do you want to do? | Where it happens |
| --- | --- |
| [Preview a map](../apps/mapgen-studio/README.md#try-a-map) or [record a diagnostic dump](system/libs/mapgen/how-to/debug-with-trace-and-viz.md) | The browser worker and CLI run recipes locally with the headless adapter. Neither needs the daemon or Civ. [Match their inputs](system/libs/mapgen/how-to/diagnose-with-viz-dumps.md#match-a-saved-dump-to-a-preview) before comparing results. |
| [Explore Heartlands offline](../apps/mapgen-studio/README.md#explore-heartlands-offline) | Studio uses [cartography](../packages/mapgen-cartography/src/index.ts) to draw and inspect hexes from a finished preview without regenerating it. |
| [Play an unsaved draft](../apps/mapgen-studio/README.md#configure-a-draft-for-play) | [Local Studio](../apps/mapgen-studio/README.md#local-draft-session) sends the current draft through the Local API to Operations. The daemon replaces the temporary script and Controller asks Civ to start from the main menu. |
| [Save a named map](../apps/mapgen-studio/README.md#save-a-map) | The daemon writes the project file and replaces that recipe’s standalone installation. The map pack stays unchanged. |
| [Choose which maps ship together](system/ARCHITECTURE.md#from-recipe-to-selectable-map) | The release app builds [Swooper Maps](system/mods/swooper-maps/architecture.md), [Orison: Heartlands](system/mods/orison-heartlands.md) and the [map pack](system/mods/map-releases.md) independently. Each uses the [game adapter](../packages/mapgen-game/README.md). |
| [Inspect visible plots](system/cli/game-observations.md#inspect-one-plot-or-a-small-area) | The CLI reads the current game through the Play service and Controller over Tuner. |
| [Read a study](../apps/civ7-atlas/README.md) | Atlas serves a [static reader](system/ARCHITECTURE.md#atlas-and-browser-execution). A chapter can link to an interactive study that runs its own worker. |
| [Look up a game script or declaration](../packages/civ7-game-api/README.md) | Generated declarations describe a particular build and script context. The [resource workflow](process/resources-submodule.md) maintains the source snapshot. |

## System Roles

[MapGen Core](../packages/mapgen-core/) compiles and runs recipes.
[Swooper Physics](../packages/swooper-physics/) defines Standard and
[Orison](../packages/orison-heartlands/) defines Heartlands. These packages
can serve several hosts.

Apps choose which plugins, service clients and providers to use. A plugin
presents a command, route or interface. A service decides how to handle
a request. A resource describes access to an external system and a provider
opens and closes that access. See [which part to change](system/ARCHITECTURE.md#authority).

## Toolchain

The workspace uses Bun, Nx, TypeScript, Habitat and Graphite.
See [prerequisites](process/CONTRIBUTING.md#prerequisites) and
[how to contribute](PROCESS.md).

## References

- [Architecture](system/ARCHITECTURE.md) and [choosing a check](system/TESTING.md#choose-a-check)
- [Architecture decisions](system/ADR.md) and [deferrals](system/DEFERRALS.md)
- [Mod authoring SDK](system/sdk/overview.md) and [Dacia release](system/mods/dacia.md)
- [CLI commands](system/cli/overview.md) and [operating requirements](system/cli/OPERATIONS.md)
