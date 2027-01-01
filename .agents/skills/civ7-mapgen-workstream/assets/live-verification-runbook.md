# Swooper Live Verification Runbook

Use this checklist when a claim requires Civ7 loader or live-behavior proof.
Deterministic generation, browser rendering, generated output, and installation
are earlier evidence classes; none alone closes a live claim.

## 0. Declare The Claim

- Exact behavior to prove: `<...>`
- Recipe/config/map and game seeds/map size/player setup: `<...>`
- Definition source identity: `<commit/digest>`
- Required deterministic expectation rows: `<ledger ids>`
- Required live observation: `<log/readback/visual>`
- Correlation identities required for parity: `<...>`
- Stop/retry rule: `<...>`

## 1. Identify the owner and the limit of the check

Follow [Command currency](../SKILL.md#command-currency). Check the selected
target’s implementation and help before treating it as a live operation.
The target name alone cannot establish what it verifies.

- Check the [selected map release](../../../../apps/map-releases/AGENTS.md)
  for a named map. For an unsaved draft, check the
  [Controller add-on](../../civ7-operational-debugging/references/debugging-workflow.md#studio-play-is-unavailable).
- [Studio](../../../../apps/mapgen-studio/README.md) describes the available
  actions and recovery. [Operations](../../../../services/civ7-operations/AGENTS.md)
  owns shared requests, and the daemon supplies physical effects.
- [Game integration](../../../../packages/mapgen-game/README.md)
  owns native registration. Check the selected script’s seed source.

## 2. Prove The Definition First

1. Run focused contract/semantics checks on the changed definition owner.
2. Run the named metric study cohort from the expectation ledger.
3. Capture deterministic diagnostic evidence for the exact live inputs.
4. Confirm the ledger's target rows and `HOLD` guards pass.
5. Record deterministic run ids and artifact/diagnostic digests.

If deterministic truth is wrong, stop. Live execution will not repair it.

## 3. Identify the generated and installed files

Record the selected configuration, program, file plan, destination and
installation receipt for the path under test. Preserve digests and counts.
Compare the actual installed bytes with the intended output. Never edit
generated files. Keep loader acceptance separate.

- **Release** uses the [selected build and deploy targets](../SKILL.md#build-a-mixed-map-pack).
  Record the mod ID as well as the map ID. The same map can appear in
  a standalone mod and a pack.
- **Interactive Save** writes a named revision and installs the corresponding
  catalog through the daemon. The standalone build tree can be stale.
- **Studio Play** replaces only `{civ7-controller}/maps/studio-run.js`.
  Check the script against the admitted draft manifest. Verify the UI,
  registration and other files stayed intact. The path is shared across
  attempts, so match the request, script digest and effective seeds.

## 4. Check what existing evidence supports

For Swooper, the [Studio verifier](../../../../apps/map-releases/test/live/studio-run-in-game.live.test.ts)
can compare one installed script against a staged reference or inspect a
saved completion for the supplied map seed. Neither check ties a Save to
the current world. Its mutation mode refuses before dispatch.

The [parity verifier](../../../../apps/map-releases/test/live/final-surface-parity.live.test.ts)
replays archived authorship evidence with its validated generation manifest.
A public receipt alone is insufficient. A successful replay without a
qualified full-grid observation returns `observation-unqualified` (exit 2).

## 5. Prepare an authorized live observation

For a separate live claim, use the selected app’s supported path and confirm
the relevant permission and readiness first. Record process, connection
epoch, Controller document and boot, map setup, and the request if applicable.
Snapshot logs before the action. Keep window capture separate. If the action
or observation is unavailable, report the missing evidence.

## 6. Follow the original operation

For a shared action, retain its origin and request ID. Distinguish admission,
installation and any Start reply from evidence of generation and the current
load. Check an uncertain request through the existing caller. Never submit
another Start to recover the first reply.

## 7. Bound Logs And Readback

- Read only bytes/lines after the pre-action log snapshot.
- Record context creation/destruction and authored success/failure markers as
  log facts, not as a substitute for the complete outcome.
- Treat any current-run engine/runtime exception as a failed or unresolved live
  gate even when deterministic tests passed.
- Record the area, visibility and fields covered by the observation.
  [Play’s map grid](../../../../plugins/cli/topics/game/src/commands/game/map/grid.ts)
  limits terrain and biome details to visible plots. It cannot establish
  complete terrain, river, feature and resource parity.
- Check that document, boot, access epoch and map identity remain coherent.
  If they change, preserve the gap. Restart can reuse identifiers.
- Keep window-capture evidence separate. A modal, occluded window, permission
  failure, or stale frame can block visual QA without invalidating unrelated
  log/readback evidence.

## 8. Run Parity Only With Honest Correlation

Check the replay and any independent full-grid evidence separately.
Parity must join:

- exact authored config and deterministic run evidence;
- generation/materialization manifest;
- request identity from Civ 7 Operations or the matching diagnostics identity;
- exact realization/install identity;
- one coherent controller map observation;
- controller realm/boot, access epoch, and game/map/process identity.

Report outcomes without weakening them:

- complete pass: every required comparison and identity link passed;
- complete failure: a required product comparison failed;
- blocked/unresolved: known comparisons remain visible, but a required identity
  or evidence link is missing;
- correlation failure: do not replay or read live state as though it belonged
  to the run.

Seeds, dimensions, turn, endpoint, or similar values are not substitutes for a
missing game/process identity.

## 9. Recovery

Route the first failed layer to its owner:

| Failure | Owner/action |
| --- | --- |
| Metric/artifact mismatch | Swooper definition; redesign or retune |
| Browser-only mismatch | web projection/UI over fixed diagnostic values |
| Generated artifact/runtime incompatibility | realization compiler/runtime |
| Installed-tree mismatch | qualified install adapter and app config |
| Tuner acquisition/epoch failure | Tuner provider/resource and app scope |
| Wrong native Civ7 readiness/map/UI fact | controller module |
| Wrong operation phase/reconciliation | Civ 7 Operations |
| Wrong API/browser translation | projection plugin |
| Missing identity link | preserve unresolved; add owner-issued identity capability rather than guessing |

After a source fix, repeat the affected checks. A new deployment or live
trial still needs its own authorization. Preserve any uncertain dispatch.

## 10. Proof Record

- Definition/config/seeds/map size/setup: `<...>`
- Nx target and arguments discovered: `<...>`
- Generated artifact identity: `<...>`
- Installation receipt: `<...>`
- App/process identity: `<...>`
- Civ 7 Operations request/operation identity: `<...>`
- Tuner resource epoch: `<...>`
- Fresh log boundary and findings: `<...>`
- Controller realm/boot and map/UI observation: `<...>`
- Window-capture evidence, if used: `<...>`
- Parity result and unresolved links: `<...>`
- Supported proof classes: `<...>`
- Generalization limits: `<...>`
- Retry lawful: `<yes/no and why>`
