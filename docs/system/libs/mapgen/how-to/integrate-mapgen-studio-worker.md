<toc>
  <item id="purpose" title="Purpose"/>
  <item id="when" title="When to use this pattern"/>
  <item id="shape" title="Minimal shape of the integration"/>
  <item id="protocol" title="Use the protocol boundary"/>
  <item id="trace-viz" title="Wire trace + viz correctly"/>
  <item id="cancellation" title="Cancellation posture"/>
  <item id="verification" title="Verification"/>
  <item id="anchors" title="Ground truth anchors"/>
</toc>

# How-to: integrate the MapGen Studio worker runner

## Purpose

Use MapGen Studio’s **browser worker runner** as the canonical integration posture for:
- running recipes without blocking the UI,
- getting step-level progress,
- and enabling the canonical deck.gl visualization pipeline.

This is a how-to: it focuses on “what to do” and “what to copy”.
For contracts and invariants, see:
- [`docs/system/libs/mapgen/reference/STUDIO-INTEGRATION.md`](/system/libs/mapgen/reference/STUDIO-INTEGRATION.md)

## When to use this pattern

Use this pattern if you are:
- adding a new Studio-like app that runs MapGen in the browser,
- refactoring the existing runner,
- or adding worker-side observability features.

Do not use this pattern for:
- Node/headless runs (use a Node runner harness; see standard recipe tooling).

## Minimal shape of the integration

1. Read the recipe choices, defaults and graph from `@civ7/mapgen-catalog/editor`.
   The UI can display them without importing the executable recipe.
2. Post `run.start` to a module worker with the complete map document and the host setup.
3. In the worker, admit the document before loading the selected recipe. Use the same
   host facts for compilation and the headless adapter. Run the compiled program once.

The selection and execution portion of `runRecipe` in `pipeline.worker.ts` is:

```ts
import { mapCatalog } from "@civ7/mapgen-catalog";
import { createMapHeadlessAdapter } from "@civ7/mapgen-catalog/factory";

const envelope = mapCatalog.admit(request.canonicalConfig);
const definition = await mapCatalog.get(envelope.recipe).load();
if (abortSignal.aborted) throw new DOMException("Preview canceled", "AbortError");
const selected = definition.select(envelope);
const facts = { ...request.initialSetup, latitudeBounds: envelope.latitudeBounds };
const program = selected.compile(facts);
const adapter = createMapHeadlessAdapter(facts);
const result = await program.runAsync(
  adapter,
  executionOptions(request, program.plan.nodes, abortSignal)
);
```

Use the worker's `executionOptions` to wire progress, visualization and cooperative
cancellation. Forward `runId` and `planFingerprint` from the executor's first
`run.start` trace event as `run.started`. Do not derive one identity from the other.

## Use the protocol boundary

Keep the boundary narrow and stable:
- `BrowserRunRequest` (`run.start` / `run.cancel`)
- `BrowserRunEvent` (`run.started`, `run.progress`, `viz.layer.upsert`, `run.finished`, `run.canceled`, `run.error`)

Send the complete `canonicalConfig` envelope, not a separate recipe ID or partial
overrides. The envelope owns the recipe, latitude bounds and settings. Its catalog
entry validates the settings; the worker does not supply missing defaults.

Send the remaining host facts in `initialSetup`: distinct map and game seeds, size,
dimensions, roster and options. Render progress and layers as events arrive.
On `run.finished`, read the adapter's execution evidence and the recipe's optional
inspection view. Neither is a readback from a running game.

## Wire trace + viz correctly

Key posture:
- Trace and visualization are separate execution outputs.
- The worker should enable trace and choose a verbosity strategy for progress and structured debug
  events.
- The worker should supply a visualization facet sink when it wants portable step projections.

To align with current canon:
- Worker installs a `TraceSink` that forwards `step.start` / `step.finish` to `run.progress`.
- Worker installs `createWorkerVizFacetSink(...)` under `facets.viz`.
- A step's pure `viz` projector runs only after `run` succeeds and its providers are admitted.
- The facet sink attaches Core-owned identity, requests one host-owned copy from each Viz kernel
  snapshot, materializes an inline layer, and posts `viz.layer.upsert` with Transferables.
- Recipe-owned style choices arrive as resolved portable colors. The worker and Studio renderer do
  not maintain a recipe palette registry.

Concrete forwarding logic (excerpt):

```ts
// plugins/web/app/mapgen-studio/src/browser-runner/worker-trace-sink.ts
if (event.kind === "step.start") post({ type: "run.progress", runToken, generation, kind: "step.start", stageId: event.stageId, stepId: event.stepId, stepIndex: event.stepIndex });
if (event.kind === "step.finish") post({ type: "run.progress", runToken, generation, kind: "step.finish", stageId: event.stageId, stepId: event.stepId, stepIndex: event.stepIndex, durationMs: event.durationMs });

// plugins/web/app/mapgen-studio/src/browser-runner/worker-viz-facet-sink.ts
const emitted = materializeVizProjection(projection, identity, materializeInline);
postWorkerVizLayer({
  post,
  runToken,
  generation,
  layer: { ...emitted, stepIndex: context.stepIndex },
});
```

Routing:
- Canonical deck.gl visualization doc: [`docs/system/libs/mapgen/pipeline-visualization-deckgl.md`](/system/libs/mapgen/pipeline-visualization-deckgl.md)

## Cancellation posture

Cancellation must be:
- cooperative,
- scoped to a stable token/generation identity,
- and guaranteed not to leak partial UI state updates after abort.

Current canon:
- Worker uses `AbortController`, suppresses events after abort, and emits a single `run.canceled` when unwound.
- UI should cancel stale runs when starting a new run.

## Verification

You’re wired correctly if:
- you can run **Swooper Maps / Standard** in Studio (`nx run mapgen-studio:dev`),
- step progress updates show start/finish ordering,
- viz layers appear for steps with a `viz` projector,
- canceling a run does not “spam” progress events after cancel.

## Ground truth anchors

Use these as the “copy from / verify against” sources:

- Worker entrypoint: `plugins/web/app/mapgen-studio/src/browser-runner/pipeline.worker.ts`
- Protocol types: `plugins/web/app/mapgen-studio/src/browser-runner/protocol.ts`
- Worker client creation: `plugins/web/app/mapgen-studio/src/features/browserRunner/workerClient.ts`
- Worker trace sink: `plugins/web/app/mapgen-studio/src/browser-runner/worker-trace-sink.ts`
- Worker visualization facet sink: `plugins/web/app/mapgen-studio/src/browser-runner/worker-viz-facet-sink.ts`
- Shared recipe loaders: `packages/mapgen-catalog/src/index.ts`
- Host setup and headless adapter: `packages/mapgen-game/src/host.ts`
- UI bundled recipe artifacts: `plugins/web/app/mapgen-studio/src/recipes/catalog.ts`
