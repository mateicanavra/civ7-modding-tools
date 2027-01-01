<toc>
  <item id="walkthrough" title="Walkthrough"/>
  <item id="verification" title="Verification"/>
  <item id="ground-truth-anchors" title="Ground truth anchors"/>
</toc>

# Make Earthlike drier

**Swooper Earthlike** is a named preset for the **Standard** recipe.
It supplies a complete map config. You'll change one setting in Studio,
check the value that reaches the climate calculation, then undo the edit.
You can do all three in a standalone preview with Civ VII closed.

## Walkthrough

### Start with the bundled map

1. [Open Studio](../../../../../apps/mapgen-studio/README.md#local-draft-session).
   If you have work to keep, [export it](../../../../../apps/mapgen-studio/README.md#keep-a-portable-copy)
   and record your setup first. Turn **Auto-run** off.
2. Choose **Swooper Maps / Standard** under **Recipe**. Under
   [**Map**](../../../../../apps/mapgen-studio/README.md#open-a-map), choose the
   bundled **Swooper Earthlike** (`swooper-earthlike`). Confirm
   **Replace draft** if asked. Selecting the recipe alone gives you its default draft.
3. Set **Size** to **Standard**, **Players** to six and **Seed** to `-456`.
   Open **Game setup** with the gear and set **Game seed** to `789`.
4. Choose **Run** and wait for **Ready**. In **Preview inputs and limits**,
   check both seeds, `MAPSIZE_STANDARD` and players `0,1,2,3,4,5`. Keep this
   draft and setup for the rest of the exercise.

### Change one setting

1. Open **Config**. Choose **Enable Overrides** if editing is locked and
   **Show All Steps** if only one step is visible.
2. Find `hydrology-climate-baseline → knobs → dryness`. Change `mix` to
   `dry`. Leave `wetnessScale` at `1`. The recipe applies the adjustment
   for you.
3. **Modified** means you still see the original map. Choose **Run** and
   wait for **Ready** again.

## Verification

Open [**Inspect preview changes**](../../../../../apps/mapgen-studio/README.md#inspect-preview-changes)
in **Config**. Read the comparison from top to bottom.

| Where to look | What to check |
| --- | --- |
| **Edited settings** | Only `dryness` changed, from `mix` to `dry`. |
| **Changed step inputs** | Expand `hydrology-climate-baseline.climate-baseline`. Find `computeMoistureForcing.config.wetnessScale`. It went from `1` to `0.85`. |
| **Changed tiles by preview layer** | Look for **Precipitation (Baseline Index)**. Its count tells you how many tile values differ. **Unchanged** means zero differences. **Unavailable** means Studio couldn't compare the layer. |

The climate stage multiplies Earthlike's authored `1` by `0.85` once.
This reduces the moisture supplied by the ocean by 15%. Wind carries that
moisture inland and terrain affects where it falls. Expect less rain overall.
An individual tile can stay the same, and the count alone gives no direction
or amount of change.

If the comparison is missing, check whether you replaced the draft or
changed either seed. Run `mix` again with the same setup before retrying
`dry`.

### Undo the edit

To keep a copy, [export the dry map](../../../../../apps/mapgen-studio/README.md#keep-a-portable-copy)
first. Change `dry` back to `mix` and run again. Studio compares the restored
map with the dry preview, so look for `0.85` changing back to `1`.

For another experiment, [choose a Standard setting](../how-to/tune-realism-knobs.md).

## Ground truth anchors

- [Bundled Earthlike config: `packages/swooper-physics/src/maps/configs/swooper-earthlike.config.json`](../../../../../packages/swooper-physics/src/maps/configs/swooper-earthlike.config.json) and [Standard's catalog and defaults](../../../../../packages/swooper-physics/src/maps/catalog/public.ts)
- [Climate stage compilation](../../../../../packages/swooper-physics/src/recipes/standard/stages/hydrology/climate/baseline/index.ts), [dryness multipliers](../../../../../packages/swooper-physics/src/recipes/standard/stages/hydrology/climate/model/policy/climate-knob-policy.ts) and [compilation test](../../../../../packages/swooper-physics/test/recipes/swooper-physics-standard/stages/hydrology/climate/baseline/steps/climate-baseline/config.test.ts)
- [Marine moisture calculation](../../../../../packages/swooper-physics/src/domain/hydrology/modules/climate/ops/compute-moisture-forcing/rules/index.ts) and [baseline precipitation layer](../../../../../packages/swooper-physics/src/recipes/standard/stages/hydrology/climate/baseline/steps/climate-baseline/viz.ts)
- [Studio recipe catalog](../../../../../plugins/web/app/mapgen-studio/src/recipes/catalog.ts) and [Standard recipe](../../../../../packages/swooper-physics/src/recipes/standard/recipe.ts)
- [Studio config editor](../../../../../packages/mapgen-studio-ui/src/components/panels/RecipePanel.tsx) and [preview comparison](../../../../../plugins/web/app/mapgen-studio/src/features/browserRunner/previewImpact.ts)
