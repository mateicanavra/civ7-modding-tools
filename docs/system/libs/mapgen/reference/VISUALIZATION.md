<toc>
  <item id="purpose" title="Purpose"/>
  <item id="contract" title="Contract (what must stay stable)"/>
  <item id="kernel" title="Projection and materialization kernel"/>
  <item id="ownership" title="Stage and step ownership"/>
  <item id="canon" title="Canonical implementation doc"/>
  <item id="anchors" title="Ground truth anchors"/>
</toc>

# Visualization (contract + routing)

## Purpose

Define the canonical visualization contract and route readers to the single canonical deck.gl visualization doc.

## Contract (what must stay stable)

- Visualization is **external** to the pipeline runtime (pipeline does not depend on deck.gl).
- Runs may emit streaming layer events and/or replayable dumps (manifest + binary payloads), keyed by a unique execution `runId`, a stable `planFingerprint`, and layer keys.
- MapGen Studio renders visualization via deck.gl:
  - live runs consume streamed layer upserts (`viz.layer.upsert`),
  - Swooper diagnostic commands consume path-backed dump folders through
    `@civ7/mapgen-diagnostics` when produced.
- Studio’s primary UI terminology is:
  - **Data type**: `dataTypeKey` (semantic identity; what a visualization *means*),
  - **Space**: `spaceId` (coordinate space),
  - **Render mode**: derived from `kind[:role]` (grid / points / segments / gridFields + optional role),
  - **Variant**: `variantKey` (optional; disambiguates multiple variants of the same data type).
    - Temporal scrubbing is expressed via `variantKey`, not `dataTypeKey` (e.g. `era:1`, `era:2`, ... for per-era history; `snapshot:latest` for “current” mesh snapshots).

Hard rule:
- There must be **exactly one** canonical deck.gl visualization doc. Do not fork competing viz architecture pages.

## Projection and materialization kernel

`@civ7/mapgen-viz` owns the environment-neutral path from spatial evidence to a v2 layer:

```text
typed VizProjection
  -> materializeVizProjection(projection, execution identity, binary materializer)
  -> VizLayerEmissionV2<inline ref | path ref>
```

- A projection carries semantic data identity, coordinate space, metadata, and typed array sources.
  It does not carry run/trace identity, output paths, browser state, Node state, recipes, or domain
  policy.
- Scalar format and typed-array representation are one closed union. Dimensions, cardinality,
  geometry, vector references, bounds, counts, and scalar statistics are validated centrally.
- Binary materialization is the only environment boundary. The Viz kernel privately snapshots each
  exact typed-array view, then derives bounds and scalar statistics from those snapshots before
  invoking an environment adapter. Each binary slot transfers that single owned snapshot to its
  synchronous materializer. Studio transfers its buffer inline; `@civ7/mapgen-diagnostics`
  persists the same bytes and returns a relative path. No second copy capability or intermediate
  ownership state exists, and caller-owned source storage never crosses the boundary.
- `admitPathVizManifest` is the single runtime admission boundary for untrusted path-backed v2
  manifests. Viz owns the closed TypeBox schema and exact stage/step execution relation; the
  diagnostics package owns filesystem reads and supplies the parsed JSON value.
- When reading a scalar grid, diagnostics verifies both the slot and the payload
  against the dump writer’s exact `data/slot-<slot>__sha256-<payload>.bin` path.
  Both digests use 64 lowercase hexadecimal digits. Other portable paths remain
  valid. Listing layers reads only the manifest and does not verify file contents.
- Materialization does not render, persist, emit trace events, or synthesize evidence; it serializes
  the projection it receives. Explicitly selected projection helpers may derive visualization-only
  evidence such as vector magnitude from completed semantic sources before materialization.
- Steps author optional `viz` and `metrics` projectors inline on the same
  `createStep(config, { run, viz, metrics })` implementation that owns their invocation-local
  observation. Here
  `config` is the owner-local binding for the step contract, not a different
  kind of value. After `run`
  completes and declared artifact providers are admitted, the executor invokes each matching
  projector/sink pair at most once. Without both halves, no projection or execution identity is
  computed. The observation is discarded after projection and never becomes artifact or pipeline
  state. These facets observe completed evidence; they never change generation behavior.
- When a caller requests a filesystem dump, call `outputs.assertNoFailures(runId)` on the
  adapters from `createDiagnosticDumpAdapters` after generation succeeds and before reporting
  success. The check requires a persisted `run.start` followed by a successful `run.finish`.
  A failed trace write, visualization projection or visualization write disqualifies that run
  even if later writes succeed. A run can legitimately produce zero layers. This check uses
  the adapter’s observations during execution and does not reopen the files.
- Recipe algorithms cannot access a visualization sink. Imperative `context.viz` calls and trace
  event envelopes are not visualization authoring surfaces.

## Stage and step ownership

Visualization helpers have three reusable ownership shapes:

Here `<stage-root>` means the stage's semantic physical path, such as
`morphology/shelf`, `hydrology/climate/baseline`, or direct `placement`.

```text
recipes/<recipe>/viz.ts
  Recipe-wide semantic style and palette vocabulary. Style identities resolve to portable
  colors before projection; exact category identities remain with their stage or step owner.

stages/<stage-root>/viz.ts
  Projection geometry or metadata helpers shared by multiple owner-stage steps
  or consumed outside the owner stage.

stages/<stage-root>/steps/<step>/viz.ts
  Projection helpers private to one step.
```

The `createStep({ viz })` facet remains the projection authoring surface for the
stage and step shapes; a
`viz.ts` module is only reusable implementation placement. This keeps debug
surfaces predictable without turning `steps/` into a public namespace. If a
second step or another stage needs a helper, promote it to the owner stage's
`viz.ts` and delete any wrapper at the old private path. Portable projection
geometry belongs in `@civ7/mapgen-viz`, not in a recipe stage helper.

Forbidden shapes:

- `stages/<stage-root>/steps/viz.ts` shared hubs.
- importing `stages/<stage-root>/steps/<step>/viz.ts` outside that step directory.
- broad shared visualization buckets without a named invariant and concrete
  consumers.
- renderer-owned recipe palette registries. Studio receives resolved portable colors and does not
  interpret recipe style names.

## Canonical implementation doc

- [`docs/system/libs/mapgen/pipeline-visualization-deckgl.md`](/system/libs/mapgen/pipeline-visualization-deckgl.md)

## Ground truth anchors

- Canonical deck.gl viz doc: `docs/system/libs/mapgen/pipeline-visualization-deckgl.md`
- Viz manifest contract types: `packages/mapgen-viz/src/model.ts`
- Path-backed manifest admission: `packages/mapgen-viz/src/path-manifest.ts`
- Step facet contract and dispatch: `packages/mapgen-core/src/engine/step-projectors.ts` and
  `packages/mapgen-core/src/engine/step-facets.ts`
- Path-backed diagnostic capture/read/diff capability: `packages/mapgen-diagnostics/src/index.ts`
- Studio worker facet sink: `plugins/web/app/mapgen-studio/src/browser-runner/worker-viz-facet-sink.ts`
- Standard recipe style vocabulary: `packages/swooper-physics/src/recipes/standard/viz.ts`
- Recipe-step source topology:
  `.habitat/blueprints/recipe-step/require_recipe_step_source_topology/structure.toml`
- Runtime capability boundary: `MapContext` omits a visualization sink and
  `createStep({ viz })` is the only authored projection surface in
  `packages/mapgen-core/src/authoring/step/create.ts`
