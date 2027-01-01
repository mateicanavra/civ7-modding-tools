---
name: civ7-mapgen-recipe
description: |
  Use in Civ7 for "author a new map recipe", "build a world generator", "prototype a recipe with MapGen Core", "build a new rain shadow generator", "extend my Windward prototype", "make this procedural across seeds" or "take a headless recipe to a playable map". Use civ7-mapgen-workstream to change or investigate Standard, including its rain model. For Heartlands previews use civ7-ui. Use civ7-recipe-book for an illustrated guide.
---

# Author a MapGen recipe

Start from a place a player could recognize. Decide what should produce it
and what a different seed should change. The first working example should
answer one question about a landscape.

## Choose the change

| Intent | Where to work |
| --- | --- |
| A drier Earthlike, a different Standard landmask strategy or an unexplained valley | [Change or investigate Standard](../civ7-mapgen-workstream/SKILL.md#route-the-request). |
| Assemble saved maps from existing recipes | [Select a map pack](../civ7-mapgen-workstream/SKILL.md#build-a-mixed-map-pack). |
| A new generator where drainage and erosion co-evolve in place of Standard’s stage sequence | Define the shared state and its first producer and consumer. Continue here. |
| Inspect a flooded coast and save a rerollable map | [Raise the sea in Heartlands](#raise-the-sea-in-heartlands). |
| Replay a numbered Heartlands candidate on one setup | [Pin it for a study](references/verification.md#hold-the-continent-fixed). Studio and playable maps reject numbered study pins. |
| Explain a documented result to readers | [Compose a recipe book](../civ7-recipe-book/SKILL.md). |

An algorithm can be pure, portable and used in three hosts without becoming
part of the SDK. Keep the product's rules with its definition. Read
[MapGen Core](../../../packages/mapgen-core/AGENTS.md) and the instructions
for the definition you are changing.
If ownership itself is changing, use
[civ7-architecture-authority](../civ7-architecture-authority/SKILL.md) first.

## Raise the sea in Heartlands

This is an existing recipe. [Keep continents and compare two runs](../civ7-ui/SKILL.md#compare-previews)
before you [export the map](../../../apps/mapgen-studio/README.md#keep-a-portable-copy).
For an experiment tied to one setup, [hold a numbered candidate](references/verification.md#hold-the-continent-fixed).
Only the rerollable map settings can go into a pack.

## Build one complete path

1. **Pick one contrast.** A wet side and a dry side of one range, or two
   viable openings on the same river. Predict one change, one invariant and
   one plausible failure. [Look up existing primitives](references/authoring.md#find-the-primitive)
   and decide what stays fixed. Use the [design sheet](assets/experiment.md)
   for comparisons and handoffs.
2. **Run Windward.** Follow [Write a recipe](../../../docs/system/libs/mapgen/tutorials/write-a-recipe.md)
   with the [experiment](assets/windward.mjs.template). Reverse the wind.
   The wetter slope must switch while the ridge stays fixed. Check the
   [consumer assertions](../../../packages/mapgen-catalog/test/semantics/windward.test.ts)
   for the model, rain layer and proposed cells. The [fixture](../../../packages/mapgen-catalog/test/fixtures/windward.ts)
   enters a test catalog only. A passing experiment cannot make it appear
   in Studio.
3. **Substitute your model.** Start with a field another step needs.
   [Declare its producer and consumers](references/authoring.md#build-the-graph)
   and inspect the result before tuning it. [Extend one calculation](references/authoring.md#extend-a-recipe)
   with the [paired growth experiment](assets/windward-growth.mjs.template).
   When extending Standard, use its [production scaffolds](../civ7-mapgen-workstream/assets/recipe-scaffolds.md).
4. **Try to disprove it.** Compare paired worlds, boundaries and unused
   seeds. Check the same spatial feature and a player-facing consequence.
   Use [the evidence guide](references/verification.md) to separate
   computation, display, installation and actual game behavior.
5. **Deliver what was requested.** For a model, return the reproducible
   run and limits. For a playable product, [declare the map and its effects](references/authoring.md#declare-the-map)
   and follow the release path. A request for a book is a separate publication decision.
   Keep enough of the experiment to make that later step possible.
