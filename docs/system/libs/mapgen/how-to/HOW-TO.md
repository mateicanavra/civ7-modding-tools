<toc>
  <item id="purpose" title="Purpose"/>
  <item id="audience" title="Audience"/>
  <item id="tasks" title="Task list"/>
  <item id="anchors" title="Ground truth anchors"/>
</toc>

# MapGen how-to guides

## Purpose

Choose where to make a change: in a map setting, in the recipe that
computes a field, or in the tools that display it.

## Audience

These guides assume you have a recipe to work on. For a first experiment,
[run Windward without Studio or the game](../tutorials/write-a-recipe.md#run-windward).

## Task list

- [Choose a Standard setting](tune-realism-knobs.md) to change an existing map.
- [Add a step](add-a-step.md) to the recipe's execution sequence.
- [Add an operation](add-an-op.md) when a calculation needs its own contract and strategies.
- [Add an artifact](add-a-new-artifact.md) to pass a result between steps.
- [Add a completion dependency](add-a-completion.md) when a step must wait for an effect rather than read a field.
- [Debug with trace and visualization](debug-with-trace-and-viz.md).
- [Visualize the pipeline with deck.gl](visualize-pipeline-deckgl.md).
- [Integrate the Studio worker](integrate-mapgen-studio-worker.md).

## See also

- [MapGen overview](../MAPGEN.md)
- [SDK reference](../reference/REFERENCE.md)
- [MapGen policies](../policies/POLICIES.md)
- [Tutorials](../tutorials/TUTORIALS.md)

## Ground truth anchors

- [Stage and step contracts](../reference/STAGE-AND-STEP-AUTHORING.md)
- [Core public exports: `packages/mapgen-core/package.json`](../../../../../packages/mapgen-core/package.json)
