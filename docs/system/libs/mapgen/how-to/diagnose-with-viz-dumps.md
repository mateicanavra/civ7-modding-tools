<toc>
  <item id="purpose" title="Purpose"/>
  <item id="what-is-a-dump" title="What a dump contains"/>
  <item id="quickstart" title="Quickstart (deterministic probes)"/>
  <item id="match-a-saved-dump" title="Match a saved dump to a preview"/>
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

[Build the CLI](../../../cli/overview.md#run-your-first-command) first.
From the repository root, replace `civ7` with `bun apps/cli/bin/run.js`
in these examples. You don't need a running game.

Run `civ7 mapgen diagnostics dump --help` to see named maps. Select one
with `--map-id` or pass a complete exported envelope with `--config-file`.
Each run requires an official map size, both seeds and an ordered roster.
The CLI no longer merges `--override` patches. To compare settings, edit
the map in Studio and export the complete variant.

For example, export Earthlike with a changed plate count as
`./variant.config.json`. Hold setup fixed across the two runs.

```sh
civ7 mapgen diagnostics dump --map-id swooper-earthlike --map-size MAPSIZE_STANDARD \
  --map-seed 1337 --game-seed 7331 --players 0,1,2,3,4,5,6,7 --label probe-baseline
civ7 mapgen diagnostics dump --config-file ./variant.config.json --map-size MAPSIZE_STANDARD \
  --map-seed 1337 --game-seed 7331 --players 0,1,2,3,4,5,6,7 --label probe-variant
```

The manifest can contain zero layers. In that case, inspect the trace.
A successful run alone supplies no evidence about a specific grid.

## Match a saved dump to a preview

After a Studio preview finishes, open **Preview inputs and limits**. Keep
those values and export the current config without editing it. If Studio
shows setup overrides, the CLI cannot supply them. For a fresh Studio Current
draft with map seed `-456`, game seed `123` and six players, run this
from the repository root. Replace the example file with the path to your
download. Use the displayed inputs and a fresh output directory.

```sh
civ7 mapgen diagnostics dump --config-file "./studio-current.config.json" \
  --map-size MAPSIZE_STANDARD --map-seed=-456 --game-seed=123 \
  --players 0,1,2,3,4,5 --output-root ./runs > preview-123.json
```

Keep the JSON receipt from stdout with the dump. Keep local exports, receipts
and dumps out of Git. Use a different
filename for each attempt and check the exit status before accepting the
receipt. Warnings go to stderr. A failed dump produces no success receipt.

1. Open `outputDir` or your relocated copy. Match the receipt's `runId` and `planFingerprint` to
   `manifest.json` and the trace. A directory name can change.
2. Compare `inputs.recipeId`, `mapId`, `mapSeed`, `gameSeed`, `mapSizeId` and
   `aliveMajorPlayerIds` in order with the completed preview. Two previews
   can share an export and map seed while using different game seeds.
3. Run `shasum -a 256 ./studio-current.config.json` and compare the hex
   result with `inputs.configFileSha256`. This identifies the exact bytes
   read from the file. It is `null` for a named map.
4. Compare `inputs.effectiveConfigDigest` across receipts to check the complete
   canonical envelope, including map metadata and latitude bounds. Reformatting
   a file can change its byte hash while leaving this digest unchanged.

Check `execution` for headless limitations and compare the
layers themselves to assess results. A plan fingerprint cannot recover
missing setup values.

### Did the starting positions change?

Repeat the example with `--game-seed=789` and save the receipt as
`preview-789.json`. Compare the two saved runs from the same directory.

```sh
run_a=$(node -p "require('./preview-123.json').outputDir")
run_b=$(node -p "require('./preview-789.json').outputDir")
civ7 mapgen diagnostics diff "$run_a" "$run_b" --data-type-key placement.starts.startPosition
```

Look in `diffs` for the `integer-comparison` row with format `u16`.
`hamming` counts cells whose seat value changed. A move to an empty
cell changes two cells. `firstDifference` locates the first change, or
is `null` when every seat value matches. The points row reports
`unsupported` with reason `non-grid` and contributes no measurement.

The [Standard projection](../../../../../packages/swooper-physics/src/recipes/standard/stages/placement/steps/assign-starts/viz.ts)
encodes the same assignments as a grid and as points. Zero in
the grid means no start. A positive value `n` means seat `n - 1`, whose
[player ID](../../../../../packages/swooper-physics/src/domain/placement/modules/starts/ops/plan-starts/rules/seat-identity.ts)
is `inputs.aliveMajorPlayerIds[n - 1]` in that run's receipt. Changing
`--players 0,1,2,3,4,5` to `--players 1,0,2,3,4,5` can exchange the first
two players' starts without changing any grid bytes. Without the ordered
roster, compare seats only. Neither representation proves where Civ VII
placed a player.

## Canonical metrics

Dump inspection answers where evidence changed. Product thresholds, cohorts, and map-identity
expectations belong to the Standard recipe metric study bank so tests and reports consume the same
authority:

```bash
civ7 mapgen metrics report
```

## A/B diff workflow

Set `run_a` and `run_b` to the two `outputDir` paths, as above. For the
plate-count experiment, use the baseline and variant runs. Check where
the first measured difference appears:

1) Confirm the upstream layers changed (Foundation)
```bash
civ7 mapgen diagnostics diff "$run_a" "$run_b" --prefix foundation.
```

2) Confirm Morphology fields changed (elevation, landmask)
```bash
civ7 mapgen diagnostics diff "$run_a" "$run_b" --data-type-key morphology.topography.elevation
civ7 mapgen diagnostics diff "$run_a" "$run_b" --data-type-key morphology.topography.landMask
```

3) Locate the first changed cell in each layer. For example, compare river
class across both runs, then compare the projected river mask across both runs.

```bash
civ7 mapgen diagnostics diff "$run_a" "$run_b" --data-type-key hydrology.hydrography.riverClass
civ7 mapgen diagnostics diff "$run_a" "$run_b" --data-type-key map.rivers.projectedRiverMask
```

For each comparable `u8`, `i8`, `u16`, `i16`, `i32` or `f32` grid, `hamming` counts all changed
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
civ7 mapgen diagnostics trace "$run_a" --event-prefix morphology.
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
- Use `mapgen diagnostics list` to enumerate layers for a run:

```bash
civ7 mapgen diagnostics list "$run_a" --prefix foundation.
```

- Keep comparisons deterministic: select one canonical Civ7 map-size preset,
  fix the map seed, game seed, and ordered players, and change one input at a
  time. Use custom dimensions only when the investigation explicitly targets
  out-of-preset behavior.
