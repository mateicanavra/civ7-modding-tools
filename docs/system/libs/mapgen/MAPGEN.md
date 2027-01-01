<toc>
  <item id="choose-an-experiment" title="Choose an experiment"/>
  <item id="follow-a-result" title="Follow a result"/>
  <item id="ground-truth-anchors" title="Ground truth anchors"/>
</toc>

# MapGen

A **recipe** describes how to make a world. A named map, such as Swooper
Earthlike, pairs a recipe with settings. A run adds the seeds and setup.
You can try different settings without writing a recipe, and write a
recipe without building a mod.

## Choose an experiment

| Question | Try it | How to check |
| --- | --- | --- |
| Can I flood this coast without moving the continents? | [Compare two Heartlands previews](../../../../apps/mapgen-studio/README.md#compare-two-heartlands-previews) in Studio. | At `71:43`, compare land and water, then river channels. |
| Can I make Earthlike drier? | [Change a Standard setting](tutorials/tune-a-preset-and-knobs.md). | Read the compiled climate value. Undo the edit and check it again. |
| Can I write my own generator? | [Run Windward](tutorials/write-a-recipe.md) with wind from opposite directions. | Rain moves to the other slope. Elevation stays fixed. |
| Why is a valley dry in this run? | [Match a dump to a preview](how-to/diagnose-with-viz-dumps.md#match-a-saved-dump-to-a-preview). | Check the inputs and completed step before comparing fields. |

[More walkthroughs](tutorials/TUTORIALS.md) · [Change a calculation or add a step](how-to/HOW-TO.md) · [Include a saved map in a pack](../../mods/map-releases.md#include-a-saved-variant)

## Follow a result

The [Standard recipe](reference/STANDARD-RECIPE.md) connects
[domains](reference/domains/DOMAINS.md) such as morphology and hydrology.
[MapGen Core](../../../../packages/mapgen-core/AGENTS.md) compiles and runs the steps.
A [Studio preview](reference/STUDIO-INTEGRATION.md) and a
[Civ VII map script](../../../../packages/mapgen-game/README.md) use
different adapters. A preview can show where a recipe proposed a resource.
It cannot tell you that the game placed it there.

- **Understand** [what a step produces](explanation/EXPLANATION.md) and
  [what the renderer displays](pipeline-visualization-deckgl.md).
- **Look up** [setup, settings and execution contracts](reference/REFERENCE.md)
  or [rules for changing them](policies/POLICIES.md).
- **Investigate** [one run](how-to/debug-with-trace-and-viz.md) or
  [a benchmark across runs](benchmarks/BENCHMARKS.md).

## Ground truth anchors

- [Recipe exports: `packages/mapgen-core/src/authoring/index.ts`](../../../../packages/mapgen-core/src/authoring/index.ts)
- [Shipped maps: `packages/mapgen-catalog/src/shipped.ts`](../../../../packages/mapgen-catalog/src/shipped.ts)
