# Shared tools and authored maps

Start with the input that should produce a different result. A change to
one map should rarely change every recipe.

| Decision | Owner and first check |
| --- | --- |
| How to tune a named map | Follow [the Earthlike example](../docs/system/libs/mapgen/tutorials/tune-a-preset-and-knobs.md) before changing an algorithm. Verify the selected preset and one affected field. |
| How a recipe makes terrain | [Standard](swooper-physics/AGENTS.md) and [Heartlands](orison-heartlands/src/recipe.ts) own their stages and controls. Check `swooper-physics` or `orison-heartlands`. |
| How to author a new recipe | [Run Windward](../.agents/skills/civ7-mapgen-recipe/SKILL.md#build-one-complete-path). Keep terrain rules in the recipe, outside the SDK. |
| How all recipes compile and run | [MapGen Core](mapgen-core/AGENTS.md). Check the shared contract with `nx run mapgen-core:check`. |
| What appears in Studio or the CLI | Compare the [shipped catalog](mapgen-catalog/src/shipped.ts) with the [test fixtures](mapgen-catalog/test/fixtures/). A test recipe is not automatically discoverable. |
| Which maps ship together | [Map realization](map-realization/README.md) prepares files. [Map releases](../apps/map-releases/AGENTS.md) selects and installs them. Inspect the pack before deployment. |
| Why preview and game disagree | Check [setup and game registration](mapgen-game/README.md), the [headless adapter](civ7-adapter/AGENTS.md) and the [observed game API](../docs/system/game-api.md). Simulation does not prove live placement. |

For a measured result, distinguish [metrics](mapgen-metrics/AGENTS.md),
[portable visualization data](mapgen-viz/AGENTS.md) and
[saved diagnostic files](mapgen-diagnostics/AGENTS.md) from the
[view that displays them](../plugins/AGENTS.md). Keep host-only imports out
of browser and game entry points.

For a unit, icon or text mod, use the [mod SDK](sdk/AGENTS.md) and
[check its payload](../docs/system/sdk/overview.md#check-a-scout-icon-before-installing).
For a native call, the [wire](civ7-controller-wire/AGENTS.md) carries
data. [Controller](../services/civ7-controller/AGENTS.md) owns execution.

Use `nx run <project>:check` and verify a caller when changing public exports.
For [shared structure](../.habitat/AUTHORITY.md), check the package's
`habitat.toml` and public entry points before adding a new boundary.
