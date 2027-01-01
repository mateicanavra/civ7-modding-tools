<toc>
  <item id="purpose" title="Purpose"/>
  <item id="what-youll-learn" title="What you’ll learn"/>
  <item id="prereqs" title="Prereqs"/>
  <item id="walkthrough" title="Walkthrough"/>
  <item id="verification" title="Verification"/>
  <item id="next" title="Next steps"/>
  <item id="anchors" title="Ground truth anchors"/>
</toc>

# Tutorial: run the standard recipe in Studio

## Purpose

Run the current canonical **standard recipe** end-to-end inside **MapGen Studio** and learn the “happy path” for:
- selecting a recipe/runtime,
- compiling config → plan,
- running the plan in a worker,
- and inspecting trace/viz outputs.

This tutorial intentionally avoids re-teaching contracts; it routes to reference/policies when needed.

## What you’ll learn

- Where Studio gets its bundled runtime recipes.
- How “compile” and “run” are separated.
- How to use Studio’s worker run boundary as the canonical dev posture.

## Prereqs

- You can run the repo locally (`bun install` has completed).
- You have a working browser with WebGL.

## Walkthrough

### 1) Start Studio

From the repo root:

- `nx run mapgen-studio:dev`

### 2) Confirm Studio is in Browser mode (live runs)

In the Studio header:
- set **Mode** to `Browser` (live run in a Web Worker)

Note: `Dump` mode is for **replaying** a saved trace/viz dump; “Run” will open a folder picker instead of running a recipe.
Replay is covered in:
- [`docs/system/libs/mapgen/how-to/debug-with-trace-and-viz.md`](/system/libs/mapgen/how-to/debug-with-trace-and-viz.md)

### 3) Select the Standard recipe runtime

Choose **Swooper Maps / Standard**. Its map file uses `"recipe": "standard"`.
The pipeline diagram uses the namespaced graph key `mod-swooper-maps/standard`.

### 4) Choose run settings and start a run

- Set seed and map dimensions (or accept defaults).
- Click the run action (the run executes inside a Web Worker).

### 5) Edit the selected complete config (for tuning)

In the left panel, open **Config** and enable editing. The selected catalog
entry supplies one complete recipe config. Form and JSON edits replace values
inside that complete object; they are not sparse overrides.

Optional:
- enable Auto-run so edits re-run quickly (when enabled, changing config causes a run to trigger automatically after a short debounce).

### 6) Observe pipeline stages and step progress

- Verify the UI reflects stage/step identities derived from the recipe’s UI meta.
- Open step detail views (if present) to correlate:
  - full step id (namespace + recipe + step)
  - the exact recipe-assigned stage

### 7) Inspect trace/viz outputs

- Use Studio’s trace/viz views to confirm:
  - step start/finish ordering aligns with the canonical standard recipe doc
  - viz layers appear for steps that own optional `viz` projectors

Today’s posture (implementation detail, but important for expectations):
- Studio’s worker supplies separate trace and visualization facet sinks. Trace verbosity does not
  gate visualization.

When you need deeper grounding:
- Standard recipe reference: [`docs/system/libs/mapgen/reference/STANDARD-RECIPE.md`](/system/libs/mapgen/reference/STANDARD-RECIPE.md)
- Visualization reference: [`docs/system/libs/mapgen/reference/VISUALIZATION.md`](/system/libs/mapgen/reference/VISUALIZATION.md)
- Studio seam reference: [`docs/system/libs/mapgen/reference/STUDIO-INTEGRATION.md`](/system/libs/mapgen/reference/STUDIO-INTEGRATION.md)
- Canonical deck.gl viz doc: [`docs/system/libs/mapgen/pipeline-visualization-deckgl.md`](/system/libs/mapgen/pipeline-visualization-deckgl.md)

## Verification

- Studio can compile and run the selected Standard recipe without crashing.
- The run shows step-level progress (at minimum: started/finished).
- With both worker sinks installed, you can see:
  - step start/finish events
  - at least one viz layer for stages that emit layers

## Next steps

- Learn how to debug with trace + viz outside Studio: [`docs/system/libs/mapgen/how-to/debug-with-trace-and-viz.md`](/system/libs/mapgen/how-to/debug-with-trace-and-viz.md)
- Learn the reference contract model for stages/steps: [`docs/system/libs/mapgen/reference/STAGE-AND-STEP-AUTHORING.md`](/system/libs/mapgen/reference/STAGE-AND-STEP-AUTHORING.md)
- Inspect the artifact/projection model: [`docs/system/libs/mapgen/tutorials/inspect-artifacts-and-projections.md`](/system/libs/mapgen/tutorials/inspect-artifacts-and-projections.md)

## Ground truth anchors

- Shared recipe loaders used by the worker: `packages/mapgen-catalog/src/index.ts`
- Standard's catalog entry (defaults, schema and graph): `packages/swooper-physics/src/maps/catalog/public.ts`
- Studio bundled recipe catalog (config schema + UI meta): `plugins/web/app/mapgen-studio/src/recipes/catalog.ts`
- Studio mode selector (Browser/Dump): `packages/mapgen-studio-ui/src/components/composites/AppHeader.tsx`
- Studio complete-config form + JSON view: `packages/mapgen-studio-ui/src/components/panels/RecipePanel.tsx`
- Studio canonical config admission: `plugins/web/app/mapgen-studio/src/features/configAuthoring/canonicalConfig.ts`
- Recipe-owned complete default artifact: `packages/swooper-physics/src/recipes/standard/artifacts.ts`
- Studio worker client (worker creation): `plugins/web/app/mapgen-studio/src/features/browserRunner/workerClient.ts`
- Studio worker entrypoint (plan compile + run): `plugins/web/app/mapgen-studio/src/browser-runner/pipeline.worker.ts`
- Standard recipe module: `packages/swooper-physics/src/recipes/standard/recipe.ts`
