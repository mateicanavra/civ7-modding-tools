<toc>
  <item id="make-a-baseline" title="Make a baseline"/>
  <item id="change-one-value" title="Change one value"/>
  <item id="what-did-you-verify" title="What did you verify?"/>
  <item id="go-deeper" title="Go deeper"/>
  <item id="ground-truth-anchors" title="Ground truth anchors"/>
</toc>

# Run the Standard recipe in Studio

Make a preview, change one recipe setting and trace it through the pipeline.
You need a desktop browser with WebGL. Civ VII can stay closed throughout.

## Make a baseline

1. Follow [Try a map](../../../../../apps/mapgen-studio/README.md#try-a-map)
   through the first **Ready** result in **Swooper Maps / Standard**.
   For a new checkout, [start local Studio](../../../../../apps/mapgen-studio/README.md#local-draft-session)
   first. A standalone editor also works.
2. Leave Auto-run off. In **Preview inputs and limits**, note the two
   seeds, size and player order. Keep those inputs fixed for this exercise.
3. Open **Pipeline** and expand the hydrography stage
   (`hydrology-hydrography`). The graph shows the recipe's dependencies.
   Return to **Map**. You should still see your preview and seed.

## Change one value

1. Expand **Config**. Choose **Enable Overrides** if editing is locked.
   If you see only one step, choose **Show All Steps**.
2. Find the plate count in the mantle mesh settings. Its config path is
   `foundation-mantle → mesh → computeMesh → config → plateCount`.
   On a fresh Studio Current draft, change eight to nine and press Tab.
   If your draft has another value, record it first and choose a different
   valid count.
3. Look for **Modified**. The previous run is still on screen. Choose
   **Run** and wait for **Ready**. Open **Inspect preview changes** in
   **Config**. Expand the changed step to check the compiled input.
4. Restore the original value and run again. Check that the same input
   changed back. You can do this without saving or playing the draft.

## What did you verify?

The editor supplied a complete config and the browser worker compiled
and ran it. The dependency graph shows which steps could be affected.
[Inspect preview changes](../../../../../apps/mapgen-studio/README.md#inspect-preview-changes)
compares compiled inputs and the visible tile fields that actually changed.
A step can run without publishing a layer. A browser preview cannot tell you
what Civ loaded.

## Go deeper

- [Compare a preview with a diagnostic dump](../../../../../apps/mapgen-studio/README.md#compare-a-preview-with-a-diagnostic-dump)
  or [investigate traces and layers](../how-to/debug-with-trace-and-viz.md).
- See the [Standard recipe](../reference/STANDARD-RECIPE.md),
  [stage and step contracts](../reference/STAGE-AND-STEP-AUTHORING.md)
  and [artifacts and projections](inspect-artifacts-and-projections.md).
- Follow the [worker integration](../reference/STUDIO-INTEGRATION.md),
  [visualization outputs](../reference/VISUALIZATION.md) and
  [deck.gl rendering](../pipeline-visualization-deckgl.md).

## Ground truth anchors

- Recipe catalog: [`plugins/web/app/mapgen-studio/src/recipes/catalog.ts`](../../../../../plugins/web/app/mapgen-studio/src/recipes/catalog.ts)
- Standard defaults and graph: [`packages/swooper-physics/src/maps/catalog/public.ts`](../../../../../packages/swooper-physics/src/maps/catalog/public.ts)
- Config editor: [`packages/mapgen-studio-ui/src/components/panels/RecipePanel.tsx`](../../../../../packages/mapgen-studio-ui/src/components/panels/RecipePanel.tsx)
- config validation: [`plugins/web/app/mapgen-studio/src/features/configAuthoring/canonicalConfig.ts`](../../../../../plugins/web/app/mapgen-studio/src/features/configAuthoring/canonicalConfig.ts)
- Worker client: [`plugins/web/app/mapgen-studio/src/features/browserRunner/workerClient.ts`](../../../../../plugins/web/app/mapgen-studio/src/features/browserRunner/workerClient.ts)
- worker entry: [`plugins/web/app/mapgen-studio/src/browser-runner/pipeline.worker.ts`](../../../../../plugins/web/app/mapgen-studio/src/browser-runner/pipeline.worker.ts)
- Desktop check for the mesh edit: [`apps/mapgen-studio/test/acceptance/studio-run.ts`](../../../../../apps/mapgen-studio/test/acceptance/studio-run.ts)
