<toc>
  <item id="purpose" title="Purpose"/>
  <item id="what-youll-learn" title="What you’ll learn"/>
  <item id="prereqs" title="Prereqs"/>
  <item id="walkthrough" title="Walkthrough"/>
  <item id="verification" title="Verification"/>
  <item id="anchors" title="Ground truth anchors"/>
</toc>

# Tutorial: inspect artifacts and projections

## Purpose

Learn how to inspect “what the pipeline produced” using:
- **artifacts** (pipeline-internal data products), and
- **projections** (views of domain truth into tile space),
with live Studio visualization and path-backed diagnostic dumps.

This tutorial uses the Standard recipe visualization harness, which emits the current projection layers used by Studio.

## What you’ll learn

- How to produce a deterministic run dump (`trace.jsonl` + `manifest.json` + binary layer payloads).
- How to inspect a dump using the MapGen CLI.
- How to reason about truth vs projection in practice (without guessing).

## Prereqs

[Build the CLI](../../../cli/overview.md#run-your-first-command) first.
From the repository root, replace `civ7` with `bun apps/cli/bin/run.js`
in these examples. You don't need a running game.

## Walkthrough

### 1) Run the existing trace+viz dump harness

This harness runs the complete Standard recipe and writes a dump under
`.civ7/outputs/mapgen/visualization/<label>/<runId>/`.

```bash
civ7 mapgen diagnostics dump --map-id swooper-earthlike --map-size MAPSIZE_STANDARD --map-seed 1337 --game-seed 7331 --players 0,1,2,3,4,5,6,7
```

Inputs:
- Choose a named map with `--map-id` or pass a complete export with `--config-file`.
- `--map-size` selects a required official Civ7 map-size id.
- `--map-seed` and `--game-seed` are required independent Civ7 signed seeds.
- `--players` is the required ordered list of alive major-player ids.

For a negative seed, use the unambiguous native-parser form such as
`--game-seed=-7331`.

Use `outputDir` from the JSON result. Check `inputs` for the map and both seeds.

### 2) Inspect the outputs on disk

Inside the run directory:
- `trace.jsonl`: step start/finish plus any verbose structured step events
- `manifest.json`: indexed list of steps and layers emitted, with stable `layerKey`s
- `data/`: binary payload files referenced by the manifest

### 3) Inspect the dump

[Inspect a dump](../how-to/debug-with-trace-and-viz.md#workflow-inspect-a-dump).
For this example, find `hydrology.ocean.basinId` in the layer list and
`morphology.volcanoes.summary` in the trace. The first identifies a
grid. The second records a step's summary.

The diagnostic commands admit `manifest.json` and read its referenced `data/*` payloads. Studio's
deck.gl viewer consumes live worker emissions rather than path-backed dump folders.

### 4) Open the deck.gl visualization workflow (system reference)

Follow the canonical viz doc (do not invent alternate viewers):
- [`docs/system/libs/mapgen/pipeline-visualization-deckgl.md`](../pipeline-visualization-deckgl.md)

### 5) Correlate projections back to their source step

Use `manifest.json` to identify:
- which exact recipe location emitted the layer (`stageId` + `stepId`),
- what data type key it used,
- and what scalar format it wrote (e.g. `u8`, `i16`, `f32`).

Then jump to the step code and confirm:
- the data being emitted matches your expectations,
- the emitted meta (label/group) is consistent with the domain model.

### 6) Concrete example: a step projecting visualization evidence

The Foundation projection step returns completed invocation-local evidence from `run`, then its
optional `viz` facet maps that observation into multiple portable tile-space projections.

Example (one projection):

```ts
import { config } from "./config.js";

export const ProjectionStep = createStep(config, {
  run: (context, stepConfig, ops, deps) => {
    const result = ops.computePlates(/* admitted inputs */, stepConfig.computePlates);
    deps.artifacts.plates.publish(result.plates);
    return result;
  },
  viz: ({ observation, dimensions }) => [
    {
      kind: "grid",
      dataTypeKey: "foundation.plates.tilePlateId",
      spaceId: "tile.hexOddQ",
      dims: dimensions,
      field: { format: "i16", values: observation.plates.id },
      meta: defineStandardVizMeta(
        "foundation.plates.tilePlateId",
        "category.distinct",
        { label: "Plate Id", group: "Foundation / Plates" }
      ),
    },
  ],
});
```

The projector receives only `{ observation, config, dimensions }`. Studio and the Node dump harness each
supply their own facet sink; trace verbosity is unrelated to whether the projection is materialized.

## Verification

- A new directory is created under `.civ7/outputs/mapgen/visualization/`.
- The directory contains `trace.jsonl` and `manifest.json`.
- `manifest.json` contains at least one `layers[]` entry.
- You can load the dump in the deck.gl viewer and see layers rendered.

## Ground truth anchors

- Standard recipe wiring: `packages/swooper-physics/src/recipes/standard/recipe.ts`
- Foundation projection step (source of many viz layer dumps): `packages/swooper-physics/src/recipes/standard/stages/foundation/projection/steps/projection/step.ts`
- Trace+viz dump capability (writes `trace.jsonl`, `manifest.json`, and `data/*`): `packages/mapgen-diagnostics/src/dump.ts`
- Map diagnostics command: `plugins/cli/topics/mapgen/src/commands/mapgen/diagnostics/dump.ts`
- Trace core contract: `packages/mapgen-core/src/trace/index.ts`
