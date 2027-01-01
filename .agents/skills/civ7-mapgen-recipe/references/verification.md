# Test the world you promised

Start with the lowest-level comparison that can distinguish explanations.
Use [the existing evidence guide](../../civ7-mapgen-workstream/references/facet-verification.md)
for diagnostic and game-facing checks.

## Reproducible experiments

1. Run the same admitted setup twice with fresh state, once after another
   seed. Compare relevant artifacts, not just counts. Exercise seed zero,
   accepted negative values, a wrap boundary and an inconvenient size.
   Reject invalid inputs at the actual admission boundary.
2. Predict the affected steps with `windward.affectedBy("wind")`. It
   should include `rain-shadow` and `realize-map`. Check each proposed plot
   against the model and the layer. Compare both slopes and verify the
   entire ridge array stays unchanged.
3. Choose a cohort before tuning. Keep other seeds for confirmation.
   Report failures and denominator. Show a bad world and a representative
   world as well as a beautiful one. An average can hide a blocked opening,
   an isolated capital or a dry continent.
4. Check a structural property and a player consequence. Require adjacent
   downstream neighbours and drainage to an allowed sink. Count reachable
   fresh-water expansion sites, excluding inaccessible tiles in the radius.
   Run the definition's own checks in addition to the focused experiment.
   For example, see [Swooper's checks](../../../../packages/swooper-physics/AGENTS.md).

## Hold the continent fixed

For a map you can save or ship, [keep continents in Studio](../SKILL.md#raise-the-sea-in-heartlands).
A numbered study pin replays a candidate on one setup. Explore’s **Pin preview**
keeps a finished result for inspection. Run
`nx run orison-heartlands:test` and follow the
[sea test](../../../../packages/orison-heartlands/test/semantics/parity.test.ts)
on Large, seed `-315697329` and the recipe’s latitude bounds.

Import `heartlands`, `presets`, `latitudeBounds` and `pin` from
`@civ7/orison-heartlands/recipe`. Capture the original selection with
`const anchor = pin(setup, heartlands.defaults)`. Run each settings object
with `heartlands.compile(setup, settings).run(adapter)` and a fresh adapter.
Compare each plot to `presets.original` (sea 0.38).

| Question at sea 0.60 | Settings | Expected result |
| --- | --- | --- |
| What would this preset generate? | `presets.inlandSeas` | Candidate 2 gives way to 0. The shield changes and 2,059 cells switch land status. |
| What does the saved hold generate? | `{ ...presets.inlandSeas, anchor: { referenceSea: 0.38 } }` | Candidate 2 stays. The fields match the pinned study on this setup. |
| What floods on the original continent? | `{ ...presets.inlandSeas, anchor }` | Same `world.crust.shield`, 204 changed cells in `world.catchments.land`. |

Read the winner with `pin(setup, settings).candidate`. Count changed mask
cells in both directions. The `ice-ages` land metric gives only a total,
and its `heartlands.sediment` layer measures another field. A study pin belongs
to this model, seed, grid and latitude range. To replay the study, keep the
setup, complete settings including the pin, and recipe revision. Check
`inspect().planFingerprint` and the actual arrays on a fresh run.

A [playable map](../../../../packages/orison-heartlands/src/maps/configs/orison-heartlands.config.json)
can use `"auto"` or a reference datum. Neither kind of pin ships.

## Compare saved Heartlands runs

Check the [CLI commands](../../civ7-mapgen-workstream/SKILL.md#command-currency)
for the selected map. For a headless study, capture trace and facets
with `createDiagnosticDumpAdapters` from `@civ7/mapgen-diagnostics`
and call `assertNoFailures(runId)` on the adapters after each run. With
the two saved run directories in `A` and `B`, use the built CLI.

```sh
bun apps/cli/bin/run.js mapgen diagnostics diff "$A" "$B" --data-type-key heartlands.sediment
```

Require one `f32-comparison` and empty `unmatched.left` and `unmatched.right`.
A missing key can exit successfully with `diffs: []`. The comparison’s
`hamming` counts changed sediment cells. For land and shield, compare
the model arrays directly.

## Claim only the layer you reached

| Claim | Evidence | Not enough |
| --- | --- | --- |
| The model runs | Compiled plan, fresh context, expected artifacts, declared effects available | A config that parses |
| A browser can explore it | Same inputs and inspected fields, working layer and hex selection, second seed, failed request recovery | A screenshot or a matching histogram |
| It can be delivered | Realized files, selected map and verified payload identity | Output directory exists |
| It is playable | Authorized launch, intended loaded map, playable turn and observations of the feature | A start request, preview or same seed |

Use the same declared product across consumers. Check what each observed.

- **[Studio](../../../../apps/mapgen-studio/README.md#explore-heartlands-offline).**
  Re-roll changes the draft’s map seed and runs it once.
  Record the seed and setup separately from the exported map. Match
  the completed run to the draft before checking a hex in Explore.
  Check the full Heartlands `config` against the [definition](../../../../packages/orison-heartlands/src/definition.ts).
  Export and reimport without filling missing fields.
  Compare the catalog entry’s `loadDag()` result to the selected recipe’s
  `graph()`. Check Save for the selected project map. For a local draft,
  [Play uses the Controller add-on](../../civ7-operational-debugging/references/debugging-workflow.md#studio-play-is-unavailable).
  After switching recipes, check a pending request by its original identity.
- **Forecast.** In `@civ7/orison-heartlands/forecast`,
  `atlas(setup, world, preview(setup, world))` adds estimated deposits
  and founders. Compare occupied plots and proposed starts. In the sea
  experiment above, all three forecasts have 342 deposits but different
  locations. For numerical sediment comparisons use the raw field.
  The Atlas silt display compresses its range.
- **Game.** Import `definition` as the default from `@civ7/orison-heartlands`
  and `presets` from its `/recipe` export. To try [Monsoon](../../../../packages/orison-heartlands/src/presets/monsoon.json)
  under the original map ID, use
  `definition.select({ ...definition.preset(), config: presets.monsoon })`.
  For a saved map, use `definition.select(JSON.parse(text))`. Check the
  release host’s selected file and the emitted script against that same
  envelope. A study pin cannot ship.

If a worker and CLI agree under one headless policy, that is evidence of
repeatability, not two independent tests of the game. Report unsupported
operations. Distinguish proposed sites, accepted placements and a
subsequent native read. For a live run, coordinate the operator first
and follow [operational debugging](../../civ7-operational-debugging/SKILL.md).
Do not launch or change someone's installation merely to complete a book.

For a guide, send the author the admissible subset of the
[experiment record](../assets/experiment.md), along with named locations,
field units and known discrepancies. Hand off the evidence, not private
profiles or raw unreviewed captures.
