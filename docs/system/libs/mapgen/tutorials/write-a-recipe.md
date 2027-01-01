<toc>
  <item id="run-windward" title="Run Windward"/>
  <item id="change-the-rain" title="Change the rain"/>
  <item id="write-your-own-recipe" title="Write your own recipe"/>
  <item id="where-the-recipe-runs" title="Where the recipe runs"/>
  <item id="anchors" title="Ground truth anchors"/>
</toc>

# Write a MapGen recipe

Which side of a mountain range gets the rain? In Windward, you can reverse
the wind without moving the mountains. Then you can change how quickly
clouds lose water and see whether the same slopes get wetter or drier.

Start here for a **new generator**. To make an existing map drier without
writing TypeScript, [tune Earthlike instead](tune-a-preset-and-knobs.md).

## Run Windward

[Prepare the checkout](../../../../process/CONTRIBUTING.md#getting-started),
including the pinned resources. From the repository root, build the public
dependencies and run the [experiment](../../../../../.agents/skills/civ7-mapgen-recipe/assets/windward.mjs.template).
You don't need Studio or an installed game.

```sh
bunx --no-install nx run mapgen-game:build
bun --cwd packages/mapgen-catalog - < .agents/skills/civ7-mapgen-recipe/assets/windward.mjs.template
```

Read the two numbers in each output row as rain indices, not millimeters.
On **Large**, map seed `0`, game seed `1`, a ridge rises between two
sample plots on row 30:

| Wind from | West slope (x=12) | East slope (x=36) |
| --- | ---: | ---: |
| West | 28 | 0 |
| East | 0 | 65 |

The wet side switched. The experiment also checks that **every elevation
stayed fixed**. Otherwise the new rain shadow could just be a new mountain.

Open [the recipe](../../../../../packages/mapgen-catalog/test/fixtures/windward.ts).
The two named maps, `windward` and `windward-east`, are presets of one
recipe. Their `wind` setting feeds only the `rain-shadow` step.
Its `from: [ridge]` declaration supplies the elevation grid that the
`uplift` step published. Both the rain layer and the proposed game plots
read the resulting water grid. The experiment checks both against it.

## Change the rain

In [the calculation](../../../../../packages/mapgen-catalog/test/fixtures/windward-fields.ts),
each ocean crossing replenishes the air. Each land tile takes a fraction
of the remaining moisture: a base rate plus a contribution from elevation.
Halving those rates leaves more water for the next tile. Does that mean
both sample plots get less rain?

In `windward.ts`, temporarily replace the `water:` line in `rain-shadow`
with this call. Leave the shared reference rates alone.

```ts
water: windRain(inputs.ridge.height, setup.dimensions.width, settings.wind, {
  base: 0.045,
  lift: 0.37,
}),
```

Rerun the second command. The west wind now gives `[33, 0]` and the
east wind `[0, 52]`. The west slope got *wetter* under a west wind:
more moisture survived the trip to that plot. The model transports water
along rows only, so it says nothing about moisture arriving from the north.

Undo just that edit and rerun. Check that the original numbers return
before using the fixture for another experiment.

## Write your own recipe

Now give Windward a new rule: forest grows wherever the rain index reaches
20. The forest should move with the rain without changing the rainfall
itself. Try this in your own checkout, keeping the fixture edits local.

In `windward.ts`, add `grids` to the import from `@civ7/mapgen-core/authoring`.
Insert this step just before `export const windward`:

```ts
const forest = step("grow-forest", {
  from: [rain],
  output: grids("windward")("forest", { cover: "u8" }),
  run: ({ inputs }) => ({
    cover: Uint8Array.from(inputs.rain.water, wet => wet >= 20 ? 1 : 0),
  }),
});
```

In the `recipe(...)` call, change the stage to
`{ atmosphere: [ridge, rain, forest] }`. The list puts the steps in order.
`from: [rain]` declares which result the new step reads. The grid contract
requires one byte per tile. The threshold is your recipe's decision.

Append this readout to the same `windward.mjs.template` experiment:

```js
console.log("Forest cover", {
  west: [west.forest.cover[left], west.forest.cover[right]],
  east: [east.forest.cover[left], east.forest.cover[right]],
});
```

Rerun the experiment. Expect the original rain numbers and forest cover
`[1, 0]` from the west, `[0, 1]` from the east. You just added a field to
the generated world. You haven't drawn trees or proposed them to the game:
the layer and proposal still read only their original inputs. Undo the
fixture and readout edits together. Check the restored example from the
repository root:

```sh
bun test packages/mapgen-catalog/test/semantics/windward.test.ts
```

For a new world, [look for existing primitives](../../../../../.agents/skills/civ7-mapgen-recipe/references/authoring.md#find-the-primitive)
and [compose your own steps](../reference/STAGE-AND-STEP-AUTHORING.md#composing-a-single-output-model).
Keep the generator in TypeScript. Save a complete set of settings as a
named map. Try another seed to check whether the rule generalizes.

When you need several rainfall strategies or one control for both rates,
[follow Windward's staged version](../reference/STAGE-AND-STEP-AUTHORING.md#growing-a-model-into-a-map).
It keeps the ridge and the final proposal. With the original rates,
persistence `2` compiles to the two rates you tried. Save the authored settings,
not the adjusted rates together with that multiplier.

## Where the recipe runs

| Goal | What makes it available |
| --- | --- |
| Experiment locally | Windward passes its entry to `createMapCatalog` from `@civ7/mapgen-catalog/factory`. Only this experiment sees that catalog. |
| Preview in Studio | Register [editor metadata](../../../../../packages/mapgen-catalog/src/shipped.ts) and a matching [lazy recipe loader](../../../../../packages/mapgen-catalog/src/index.ts). Importing JSON selects settings for a known recipe; it cannot add a generator. |
| Ship a playable map | Give the definition a [game host](../../../../../packages/map-realization/src/products/heartlands.ts) in the [host declarations](../../../../../packages/map-realization/src/declarations.ts). The [release app](../../../../../apps/map-releases/src/products/releases.ts) chooses what to package. [Adding a saved variant to a pack](../../../mods/map-releases.md#include-a-saved-variant) assumes that host already exists. |

Windward stays a test fixture. Its proposed plots are evidence of what
the recipe asked for, not what Civilization VII placed.

## Ground truth anchors

- [Compact and staged recipe checks: `packages/mapgen-catalog/test/semantics/windward.test.ts`](../../../../../packages/mapgen-catalog/test/semantics/windward.test.ts)
- [Studio's editor catalog](../../../../../packages/mapgen-catalog/src/editor.ts)
- [Game programs and file plans](../../../../../packages/map-realization/README.md)
