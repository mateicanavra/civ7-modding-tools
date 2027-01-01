<toc>
  <item id="purpose" title="Purpose"/>
  <item id="audience" title="Audience"/>
  <item id="tutorials" title="Tutorial list"/>
  <item id="anchors" title="Ground truth anchors"/>
</toc>

# MapGen tutorials

## Purpose

Run a map, change one input and check what happened to the landscape.

## Audience

Start in Studio to edit an existing map. Start with Windward to write a
new generator in TypeScript without launching the game.

## Tutorial list

- [Run the Standard recipe in Studio](run-standard-recipe-in-studio.md): change the plate count and trace the result through the pipeline.
- [Make Earthlike drier](tune-a-preset-and-knobs.md): tune the existing recipe rather than writing a new one.
- [Write a MapGen recipe](write-a-recipe.md): reverse the wind over a fixed ridge, then change the rain calculation.
- [Inspect artifacts and projections](inspect-artifacts-and-projections.md): trace a displayed layer back to its source.

## See also

- [MapGen overview](../MAPGEN.md)
- [How-to guides](../how-to/HOW-TO.md)
- [SDK reference](../reference/REFERENCE.md)

## Ground truth anchors

- [Studio recipe choices](../../../../../plugins/web/app/mapgen-studio/src/recipes/catalog.ts)
- [Windward recipe: `packages/mapgen-catalog/test/fixtures/windward.ts`](../../../../../packages/mapgen-catalog/test/fixtures/windward.ts)
