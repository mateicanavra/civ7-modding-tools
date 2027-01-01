<toc>
  <item id="checklist" title="Checklist"/>
  <item id="how-settings-affect-the-calculation" title="How settings affect the calculation"/>
  <item id="verification" title="Verification"/>
  <item id="ground-truth-anchors" title="Ground truth anchors"/>
</toc>

# Choose a Standard setting

Use a stage **knob** to change how Standard runs an existing calculation.
For a first edit, [make Earthlike drier](../tutorials/tune-a-preset-and-knobs.md).
To define your own steps and decide how they exchange data,
[write a recipe](../tutorials/write-a-recipe.md).

## Checklist

Start with a [complete Standard map](../../../../../packages/swooper-physics/src/maps/configs/).
In **Config**, find the stage, open `knobs` and edit one setting. In a
map file the same value lives at `config[stage].knobs[setting]`.
Keep the rest of the file intact. Studio validates the
[complete config](../reference/RECIPE-SCHEMA.md) when it opens a map.

| What to adjust | Stage | Setting | Accepted values |
| --- | --- | --- | --- |
| Plate activity | `foundation-tectonics` | `plateActivity` | `0` to `1`, neutral `0.5` |
| Land and ocean coverage | `morphology-coasts` | `seaLevel` | `land-heavy`, `earthlike`, `water-heavy` |
| Coastal shelf width | `morphology-shelf` | `shelfWidth` | `narrow`, `normal`, `wide` |
| Erosion | `morphology-erosion` | `erosion` | `low`, `normal`, `high` |
| Mountain building | `morphology-features` | `orogeny` | `low`, `normal`, `high` |
| Volcanic activity | `morphology-features` | `volcanism` | `low`, `normal`, `high` |
| Marine moisture supply | `hydrology-climate-baseline` | `dryness` | `wet`, `mix`, `dry` |
| Temperature | `hydrology-climate-baseline` | `temperature` | `cold`, `temperate`, `hot` |
| Seasonal variation | `hydrology-climate-baseline` | `seasonality` | `low`, `normal`, `high` |
| Ocean influence | `hydrology-climate-baseline` | `oceanCoupling` | `off`, `simple`, `earthlike` |
| Snow and ice | `hydrology-climate-refine` | `cryosphere` | `off`, `on` |
| River classification | `hydrology-hydrography` | `riverDensity` | `sparse`, `normal`, `dense` |

## How settings affect the calculation

- **Moisture.** The stage multiplies the map's `wetnessScale` by `1.15`
  for `wet`, `1` for `mix` or `0.85` for `dry`. For an exact scale, use
  `mix` and set the authored number directly within its range of `0` to `2`.
  Local rainfall also depends on transport and terrain.
- **Seasons.** When comparing two seasonal observations with four, use the
  shared phases `phase:0.25` and `phase:0.75`. Regenerate both previews
  if an older run labels observations by position (`season:0`).
- **Snow and ice.** With `cryosphere` set to `off`, the map retains baseline
  temperature and base albedo. Snow, sea ice, freeze index, ground ice,
  permafrost and melt potential are zero.
- **Rivers.** `riverDensity` shifts the minor and major discharge percentile
  thresholds relative to the authored values. `dense` lowers both thresholds
  and `sparse` raises them, bounded by `0` and `1`. Actual channel counts
  depend on flow. This is the only knob in
  `hydrology-hydrography`.

## Verification

Run before and after the edit in the same draft with both seeds, size,
players and setup fixed. [Inspect preview changes](../../../../../apps/mapgen-studio/README.md#inspect-preview-changes)
to check the [compiled inputs](../reference/CONFIG-COMPILATION.md) first.
Then check which preview layers changed. A step can receive a different
input and still produce the same value on a particular tile.

## Ground truth anchors

- [Standard recipe](../reference/STANDARD-RECIPE.md), [schema and defaults: `packages/swooper-physics/src/recipes/standard/artifacts.ts`](../../../../../packages/swooper-physics/src/recipes/standard/artifacts.ts) and [stage definitions](../../../../../packages/swooper-physics/src/recipes/standard/stages/)
- [Authored moisture limits](../../../../../packages/swooper-physics/src/recipes/standard/stages/hydrology/climate/baseline/index.ts) and [moisture operation schema](../../../../../packages/swooper-physics/src/domain/hydrology/modules/climate/ops/compute-moisture-forcing/strategies/source-limited/config.ts)
- [Climate settings](../../../../../packages/swooper-physics/src/recipes/standard/stages/hydrology/climate/model/policy/climate-knob-policy.ts) and [climate refinement](../../../../../packages/swooper-physics/src/recipes/standard/stages/hydrology/climate/refine/index.ts)
- [River thresholds](../../../../../packages/swooper-physics/src/recipes/standard/stages/hydrology/hydrography/index.ts) and [river density policy](../../../../../packages/swooper-physics/src/recipes/standard/stages/hydrology/hydrography/model/policy/hydrography-knob-policy.ts)
- [Studio config validation](../../../../../plugins/web/app/mapgen-studio/src/features/configAuthoring/canonicalConfig.ts)
