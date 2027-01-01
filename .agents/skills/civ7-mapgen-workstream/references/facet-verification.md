# MapGen Verification Facet

MapGen verification combines several disjoint proof surfaces. Use
`civ7-operational-debugging/references/proof-boundaries.md` for the common
taxonomy; this reference adds MapGen-specific routing.

## The First Branch: Generation Or Display?

For a Studio result, first match the finished preview to the draft revision.
Follow [Studio’s diagnostic dump example](../../../../apps/mapgen-studio/README.md#compare-a-preview-with-a-diagnostic-dump)
or [compare saved runs](../../civ7-mapgen-recipe/references/verification.md#compare-saved-heartlands-runs).
Use `--config-file` with the complete export, or `--map-id` for an unchanged
catalog choice. Supply `--map-size`, both seeds and `--players` explicitly.
If the dump cannot reproduce the draft’s setup, report the mismatch.

1. Capture deterministic diagnostic evidence for the exact recipe/config/seeds.
2. Inspect or compare the raw layer values and metadata.
3. Compare the browser projection against those values.
4. If the claim involves Civ7, compare the admitted deterministic surface with
   a correlated native observation covering the claimed fields and area.

| Evidence | Likely owner |
| --- | --- |
| Causal artifact or raw diagnostic values are wrong | Selected recipe and its domain model |
| Values are right; labels, palette, geometry, selection, or interaction are wrong | Studio web projection or retained UI component package |
| Deterministic values are right but the generated bundle differs | Shared game compiler and release selection |
| Installed tree differs from generated tree | qualified install adapter |
| Civ7 readback differs from admitted deterministic product | projection/realization or controller map observation; preserve exact controller and access correlation |
| The Studio Play request and receipts are correct but the displayed outcome is wrong | Local API or Studio web projection |

Use [CLI discovery](../SKILL.md#command-currency) for diagnostics and metrics.
Compare raw data for the same layer, step, coordinates and revision before
changing a renderer. Check both seeds, the ordered players and setup options.
An unavailable option can carry different reasons in the browser and game,
which can change the plan fingerprint even when the displayed seeds agree.

For [starting positions](../../../../docs/system/libs/mapgen/how-to/diagnose-with-viz-dumps.md#did-the-starting-positions-change),
read the grid result. The points repeat the same assignments. The count
measures changed cells. Even identical grids can assign players differently
if the ordered rosters differ. Check each run’s receipt before naming a
player. Neither representation proves native placement.

## Behavioral Expectation Gate

Before tuning, copy `assets/earthlike-expectation-ledger.md` into the workstream
and declare:

- the physical/gameplay hypothesis;
- named regimes and seed/map-size cohort;
- target metrics with direction and bounds;
- collateral `HOLD` guards;
- the decision rule and lawful amendment process;
- the stronger live claim, if any, that remains after deterministic proof.

Metric families measure; product targets decide. Keep metric mechanics in the
neutral package, Swooper target meaning in the definition, and workstream
results in the evidence record.

## Proof Ladder

### 1. Contract And Structure

Use for schemas, operation/strategy symmetry, stage/step registration,
artifacts, authoring exports, and kind law. This closes only contract and
structural claims.

### 2. Domain Semantics

Use focused tests for physical algorithms, policy, invariants, conservation,
classification, fairness, and deterministic edge cases. This closes owner-local
semantics under supplied inputs.

### 3. Deterministic Recipe Execution

Run the admitted recipe/config against exact seeds and inspect artifacts,
metrics, trace, and diagnostic layers. This proves the portable product outcome
for those inputs, not Civ7 execution.

### 4. Browser Projection

Verify that the browser consumes the same admitted values and renders correct
geometry, palette, labels, selection, and interactions. Pixel/display proof is
a projection claim. It does not promote the browser to MapGen truth owner.

### 5. Realization Artifact

Check the [shared program and file plans](../../../../packages/map-realization/README.md).
For a [mixed pack](../SKILL.md#build-a-mixed-map-pack), match each map row
and script to its selected recipe and config. Swapping two Standard scripts
preserves the count while putting each map under the wrong name.
For Studio output, compare the plan for the selected catalog or draft with
the [daemon’s file checks](../../../../apps/civ7-daemon/src/runtime/adapters/map-realization.ts).
File checks cannot establish native terrain behavior.

### 6. Installation And Loader

Use the matching host’s receipt to check which files were installed. A
matching script, a shell selection and an accepted Start each establish
different facts. None establishes the identity of the loaded world.

### 7. Live Behavior And Parity

Read the [evidence checklist](../assets/live-verification-runbook.md).
The Swooper [script and saved-log verifier](../../../../apps/map-releases/test/live/studio-run-in-game.live.test.ts)
and [archived replay](../../../../apps/map-releases/test/live/final-surface-parity.live.test.ts)
do not start the game. A replay without a qualified full grid leaves
surface parity unresolved. Report exactly what ran and what is missing.

## Save And Studio Play Evidence

Trace [Civ 7 Operations](../../../../services/civ7-operations/AGENTS.md)
and the [daemon adapters](../../../../apps/civ7-daemon/src/runtime/adapters)
for the selected request.

- For Save, compare the named source revision, selected catalog and
  installation receipt. Save has no launch step.
- For Studio Play, match the admitted draft and generation manifest to
  the script installed in the Controller add-on. Verify sibling files
  stayed intact. Check setup, Start reply and native observation separately.
  Keep the original request and origin when checking uncertain outcomes.
  A missing reply does not justify another Start.

Record the last confirmed phase and exact failure. Missing output alone
cannot establish rollback.

## Live Observation Discipline

- Snapshot logs before the action and read only fresh bytes/lines.
- Record controller realm/boot identity and the independently owned host-access
  epoch used to reach it.
- Keep map/game/process/operation identities distinct.
- Use supported Controller game observations or Play’s visible-map reads.
  Keep hidden plots unknown. Never add a caller-local raw script for proof.
- Preserve stale, partial, unavailable, refused, uncertain, and unresolved
  states.
- Do not repeat a mutation when dispatch may already have occurred.
- Treat window capture as separate raw evidence; it can be stale or occluded
  while log/readback proof remains valid.

## Proof By Change Class

| Change class | Minimum useful proof |
| --- | --- |
| Structural, output-preserving definition change | contract/structure checks plus explicit output/identity invariants |
| Behavioral definition change | focused semantics, stable metric cohort, deterministic run, then live realization if Civ7 behavior is claimed |
| Diagnostic/metric presentation change | package/CLI projection tests against fixed evidence |
| Browser display change | raw-value agreement plus browser view/interaction proof |
| Realization/compiler change | artifact/runtime compatibility, install receipt, loader/live proof |
| Civ 7 Operations change | service semantics, app-adapter execution proof, projection proof, and live reconciliation when claimed |
| Controller map observation change | controller contract/semantics/execution plus realm/boot and access-epoch-correlated live evidence |

## Failure Patterns

- A clean deterministic run is called live proof.
- A screenshot overrides raw values.
- Installed files are called loader acceptance.
- A log line is generalized beyond its bounded run.
- Seeds/dimensions are used as a substitute for missing game/process identity.
- A projection recomputes a parity or failure classification already owned by
  the definition, controller, or Civ 7 Operations.
- A superseded verification script is revived instead of using current CLI/Nx
  discovery.
