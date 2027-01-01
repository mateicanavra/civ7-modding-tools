<toc>
  <item id="purpose" title="Purpose"/>
  <item id="seam" title="The Studio seam (what it is)"/>
  <item id="protocol" title="Worker protocol"/>
  <item id="config" title="Complete config admission"/>
  <item id="execution" title="Plan compile + execution"/>
  <item id="observability" title="Trace + visualization in Studio"/>
  <item id="cancellation" title="Cancellation + concurrency"/>
  <item id="determinism" title="Determinism posture"/>
  <item id="anchors" title="Ground truth anchors"/>
</toc>

# Studio integration seam (reference)

## Purpose

Define the **canonical seam** between MapGen’s core runtime (pipeline / recipe / executor) and **MapGen Studio’s browser worker runner**.

This page is:
- contract-oriented (stable boundaries and invariants),
- target-architecture-first,
- and anchored to current code.

For “how do I build this in my app?”, see:
- [`docs/system/libs/mapgen/how-to/integrate-mapgen-studio-worker.md`](/system/libs/mapgen/how-to/integrate-mapgen-studio-worker.md)

## The Studio seam (what it is)

Studio’s runtime posture is:

- **UI/main thread** owns: recipe selection, UI schema, portable initial-setup inputs, run requests,
  and rendering.
- **Web Worker** owns: config validation, plan compilation, pipeline execution, and emitting progress/trace/viz events back to the UI.

The UI reads `@civ7/mapgen-catalog/editor` for defaults, schemas, presets and
the authored graph. Studio checks the graph's recipe key, namespace and recipe ID
against the selected entry. Inspecting a recipe does not load its executable.
The worker uses the same catalog membership through `@civ7/mapgen-catalog` and
loads only the selected definition when a run starts.

This seam exists to keep:
- the core pipeline runtime environment-agnostic (no browser coupling),
- and the UI responsive (no long synchronous work on the main thread).

## Worker protocol

Studio’s worker runner uses a small message protocol:
- `run.start` (begin a new run with inputs and one complete recipe config)
- `run.cancel` (cooperative cancellation by token/generation)
- `run.started`, `run.progress`, `viz.layer.upsert`, `run.finished`, `run.canceled`, `run.error`

A `run.start` request adds a `runToken` and `generation` to these inputs:

```ts
export type BrowserRunInitialSetup = Omit<MapHostSetup, "latitudeBounds">;
export type BrowserRunnerInputs = Readonly<{
  canonicalConfig: MapConfigEnvelope;
  initialSetup: BrowserRunInitialSetup;
  documentGeneration?: number;
}>;
```

## Complete config admission

`canonicalConfig` is the sole source of recipe identity, latitude bounds and settings.
`mapCatalog.admit` takes a portable snapshot and validates it through the named
catalog entry before loading any recipe code. An unknown recipe or invalid
document produces `run.error`. The worker never merges defaults or repairs a file.

## Plan compile + execution

1. Load the admitted envelope's recipe and call `definition.select(envelope)`.
2. Combine `initialSetup` with the envelope's latitude bounds once. Pass the same
   facts to `selected.compile` and `createMapHeadlessAdapter`. The map definition
   owns the projection into recipe setup; Studio does not reconstruct it.
3. Call `program.runAsync` with that adapter, step tracing, visualization and
   cooperative cancellation. The program owns the Core plan and execution context.
4. Forward the executor's `runId` and `planFingerprint` in `run.started`. On success,
   return headless execution evidence, any recipe-provided inspection view, the
   binding's graph, admitted settings and each plan node's resolved config in
   `run.finished`. These describe the preview, not native game placement.

The request token identifies Studio's request lifecycle. The executor allocates
a distinct run identity only after the context enters its active execution
state, so callers never derive or supply `runId` themselves.

## Trace + visualization in Studio

Studio surfaces two observability channels from the worker:

- **Progress events**: step start/finish + duration for UI progress bars and logs.
- **Visualization events**: `viz.layer.upsert` events that carry `VizLayerEntryV2` payloads to be rendered by Studio’s deck.gl visualization pipeline.

Key posture:
- A step's optional `viz` projector runs after successful execution and provider admission, and only
  when the worker supplies a visualization facet sink.
- The projector sees only `{ observation, config, dimensions }`; it cannot observe browser state, trace,
  or the sink.
- Visualization is independent of trace verbosity. Trace owns progress; the visualization facet
  owns portable layer projections.
- The Viz kernel snapshots each exact typed-array view; the worker requests one host-owned byte copy
  from that snapshot and transfers it across the worker boundary.
- Standard recipe style choices have already resolved to portable colors before Studio receives a
  layer. Studio does not maintain a recipe palette registry.

Concrete Transferables posture (excerpt):

```ts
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
- Visualization architecture and deck.gl rendering are canonical in [`docs/system/libs/mapgen/pipeline-visualization-deckgl.md`](/system/libs/mapgen/pipeline-visualization-deckgl.md).

## Cancellation + concurrency

Studio uses a token + generation pair to:
- cancel stale runs,
- avoid mixing events across concurrent/rapidly restarted runs.

Cancellation posture:
- the worker aborts the active run via an `AbortController`,
- suppresses user-facing trace sink events after abort,
- and emits a single `run.canceled` event when execution unwinds.

## Determinism posture

To reproduce a preview, keep the recipe version, complete map document and host
setup fixed, including both seeds, size, dimensions, roster and options. The
headless adapter uses the map seed for its random stream. The recipe determines
which setup values enter its plan.

Compare the plan fingerprint for plan identity. Each execution has a fresh
`runId`, even on a replay. Matching fingerprints alone do not prove identical
native game output.

## Comparing two accepted previews

The editor retains the last accepted finish and its default scalar tile grids
in memory. It shares buffers with the layer viewer. The worker client rejects
stale generations before that baseline can advance. A new document, recipe,
graph or host setup (including the complete options, ordered players, both
seeds and latitude bounds) starts a fresh comparison. Dirty edits hide the
report until the next successful run.

The panel distinguishes three kinds of evidence:

- **Declared**: shared controls identify direct readers. Core follows exact
  artifact edges from those readers, never completion fences. A staged
  recipe's editor focus paths are not a declaration of knob dependencies.
- **Resolved**: the selected settings and actual compiled step configs are
  compared separately. A knob may change several operation settings or none.
- **Measured**: Studio uses the same numeric comparison as path-backed
  diagnostics. It matches raw layers by identity, space, dimensions and
  format. Missing or incompatible layers are unavailable, not unchanged.
  A recipe may report its actual selection in the inspection view. A
  different selection is a whole-result comparison, not a controlled edit
  to one landscape. The editor neither reruns selection nor pins the game.

## Ground truth anchors

Worker seam + protocol:
- Worker entrypoint: `plugins/web/app/mapgen-studio/src/browser-runner/pipeline.worker.ts`
- Message protocol types: `plugins/web/app/mapgen-studio/src/browser-runner/protocol.ts`
- Definition selection and compilation: `packages/mapgen-game/src/product.ts`
- Host setup and headless adapter: `packages/mapgen-game/src/host.ts`
- Worker trace sink (progress): `plugins/web/app/mapgen-studio/src/browser-runner/worker-trace-sink.ts`
- Worker visualization facet sink (materialization + Transferables):
  `plugins/web/app/mapgen-studio/src/browser-runner/worker-viz-facet-sink.ts`

Recipe selection + artifacts boundary:
- Shared recipe loaders: `packages/mapgen-catalog/src/index.ts`
- Bundled recipe artifacts (UI schema + defaults + ui meta): `plugins/web/app/mapgen-studio/src/recipes/catalog.ts`
- Shipped recipe metadata: `packages/mapgen-catalog/src/shipped.ts`
- Editor catalog without executable loaders: `packages/mapgen-catalog/src/editor.ts`
- Standard's defaults, schema and graph: `packages/swooper-physics/src/maps/catalog/public.ts`
- Worker creation boundary: `plugins/web/app/mapgen-studio/src/features/browserRunner/workerClient.ts`

Core SDK contracts this seam depends on:
- Step facet contracts: `packages/mapgen-core/src/engine/step-facets.ts`
- Portable visualization projection and materialization contracts: `packages/mapgen-viz/src/index.ts`
- Stable plan fingerprint + fresh run identity: `packages/mapgen-core/src/engine/observability.ts`
  and `packages/mapgen-core/src/core/map-context.ts`
- Public trace contracts and sinks: `packages/mapgen-core/src/trace/index.ts`
- Executor-owned trace session: `packages/mapgen-core/src/trace/session.ts`
