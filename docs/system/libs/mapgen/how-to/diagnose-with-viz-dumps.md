<toc>
  <item id="purpose" title="Purpose"/>
  <item id="what-is-a-dump" title="What a dump contains"/>
  <item id="quickstart" title="Quickstart (deterministic probes)"/>
  <item id="metrics" title="Canonical metrics"/>
  <item id="ab-diff" title="A/B diff workflow"/>
  <item id="anchors" title="Ground truth anchors"/>
  <item id="notes" title="Notes + footguns"/>
</toc>

# How-to: diagnose pipeline behavior with visualization dumps

## Purpose

Use **visualization dumps** (manifest + trace + binary layers) as the canonical, deterministic observability surface to answer questions like:

- “Did my config change reach the compiled plan and step configs?”
- “Did an upstream change move the landmask (or is this lever dead)?”
- “Is land coherent (continents) or speckled (salt-and-pepper)?”

This workflow is intentionally **data-first**: diagnostic commands read persisted dump evidence;
Studio separately renders live worker emissions.

See also:
- `docs/system/libs/mapgen/how-to/debug-with-trace-and-viz.md`

## What a dump contains

A dump run directory contains:
- `manifest.json` — the list of emitted layers (`dataTypeKey`, stepId, format, stats, file path)
- `trace.jsonl` — step trace events (including summary events emitted by steps)
- `data/*.bin` — raw grid binaries referenced from `manifest.json`

In this repo, definition-owned dumps are written under
`.civ7/outputs/mapgen/visualization/...`.

## Quickstart (deterministic probes)

Use one official Civ7 map-size preset, independent fixed map/game seeds, and a
fixed ordered player set so diffs are meaningful. The runner defaults only the
map size to `MAPSIZE_STANDARD`; all other setup evidence is explicit.

From repo root:

```bash
# baseline
civ7 mapgen diagnostics dump --map-size MAPSIZE_STANDARD --map-seed 1337 --game-seed 7331 --players 0,1,2,3,4,5,6,7 --label probe-baseline

# variant (example: change plateCount)
civ7 mapgen diagnostics dump --map-size MAPSIZE_STANDARD --map-seed 1337 --game-seed 7331 --players 0,1,2,3,4,5,6,7 --label probe-platecount6 --override '{"foundation-lithosphere":{"plate-graph":{"computePlateGraph":{"config":{"plateCount":6}}}}}'
```

Each run prints:

```json
{"runId":"...","outputDir":"..."}
```

## Canonical metrics

Dump inspection answers where evidence changed. Product thresholds, cohorts, and map-identity
expectations belong to the Standard recipe metric study bank so tests and reports consume the same
authority:

```bash
civ7 mapgen metrics report
```

## A/B diff workflow

Use diffs to localize where the causal chain breaks:

1) Confirm the upstream layers changed (Foundation)
```bash
civ7 mapgen diagnostics diff <runDirA> <runDirB> --prefix foundation.
```

2) Confirm Morphology fields changed (elevation, landmask)
```bash
civ7 mapgen diagnostics diff <runDirA> <runDirB> --data-type-key morphology.topography.elevation
civ7 mapgen diagnostics diff <runDirA> <runDirB> --data-type-key morphology.topography.landMask
```

3) Locate the first changed cell in each layer. For example, compare river
class across both runs, then compare the projected river mask across both runs.

```bash
civ7 mapgen diagnostics diff <runDirA> <runDirB> --data-type-key hydrology.hydrography.riverClass
civ7 mapgen diagnostics diff <runDirA> <runDirB> --data-type-key map.rivers.projectedRiverMask
```

For each comparable `u8`, `i16` or `f32` grid, `hamming` counts all changed
cells and `hammingPct` gives their fraction. Read `firstDifference` for the
lowest zero-based element index that differs. For example, on a grid 60
cells wide, this change is at the start of the second row.

```json
{ "index": 60, "valueA": 0, "valueB": 1, "x": 0, "y": 1 }
```

A single change at index 59 has the same count but lands at `(59, 0)`.
Reversing the directories swaps the values. The index counts elements in
storage order, even for multi-byte values. Treat each layer independently.
The first difference says where to inspect the grid, without establishing
what caused the change.

- `x` and `y` are zero-based column and row within the layer. They appear
  only for matching tile spaces (`tile.hexOddQ` or `tile.hexOddR`) when both
  grids have bounds `[0, 0, width, height]`. Other layouts retain the index
  and values. These coordinates describe the stored grid only.
- Float values use JSON numbers except for `"-0"`, `"NaN"`, `"Infinity"`
  and `"-Infinity"`. Two NaNs compare equal. Positive and negative zero differ.
- Equal grids have `firstDifference: null`. Unsupported, incompatible and
  unmatched layers omit the field. If a selected comparison cannot read a
  required binary, the command fails without printing a partial report.

4) Extract step summaries from trace (landmask, sea level, etc.)
```bash
civ7 mapgen diagnostics trace <runDirA> --event-prefix morphology.
```

Keep each trace with its original manifest. Two attempts can share a plan
fingerprint. Check for `"success": false` before using a summary to explain
a completed map. See [how to interpret trace results](debug-with-trace-and-viz.md#workflow-inspect-a-dump).

If Foundation layers change but landmask doesn’t, the problem is usually one of:
- “Foundation output isn’t consumed by Morphology” (contract/wiring gap),
- “Morphology normalizes/thresholds away the difference” (algorithmic trap),
- “the knob is dead / normalized away upstream.”

## Ground truth anchors

- Dump and readback commands:
  - `plugins/cli/topics/mapgen/src/commands/mapgen/diagnostics/`
- Reusable evidence admission, exact binary reads, inventory, and neutral diffing:
  - `packages/mapgen-diagnostics/src/index.ts`
- Swooper product metric studies:
  - `packages/swooper-physics/src/recipes/standard/metrics/studies/index.ts`
- Trace + visualization sink wiring:
  - `packages/mapgen-diagnostics/src/dump.ts`
- Standard recipe styles:
  - `packages/swooper-physics/src/recipes/standard/viz.ts`

## Notes + footguns

- Dumps include per-layer `field.stats` in `manifest.json`. These are often enough to detect degeneracy (e.g. `min == max`) without parsing the binaries.
- Use `diag:list` to enumerate layers for a run:

```bash
civ7 mapgen diagnostics list <runDirA> --prefix foundation.
```

- Keep comparisons deterministic: select one canonical Civ7 map-size preset,
  fix the map seed, game seed, and ordered players, and change one input at a
  time. Use custom dimensions only when the investigation explicitly targets
  out-of-preset behavior.
