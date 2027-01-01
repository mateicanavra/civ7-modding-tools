---
name: civ7-mapgen-workstream
description: |
  Use in the Civ7 Modding Tools repo for Swooper Physics, map diagnosis and map releases. Examples include "build a mixed map pack", "ship saved Standard and Heartlands maps together", "make a drier Standard preset", "why is this valley dry", "improve rivers", "make the map more Earth-like", "split a recipe stage", "add an operation strategy", "why is placement wrong", "compare generated maps", "the Studio visualization looks wrong", "verify this map in Civ7", or "run a mapgen workstream". For a new generator use civ7-mapgen-recipe. For an illustrated guide use civ7-recipe-book.
---

# Civ7 Map-Generation Workstream

## Purpose

For a release, [choose the maps to ship](#build-a-mixed-map-pack).
For a map symptom, trace the first cause. Paths in code spans are relative to the repository root
unless a package or skill directory is named.

- [Swooper Physics](../../../packages/swooper-physics/AGENTS.md) owns Standard,
  authored maps, domains and the meaning of diagnostic layers.
  [MapGen Core](../../../packages/mapgen-core/AGENTS.md) owns reusable authoring and execution.
- `@civ7/mapgen-catalog` lists the available definitions.
  [Game integration](../../../packages/mapgen-game/README.md) binds a
  selected map to the game. [Map realization](../../../packages/map-realization/README.md)
  prepares programs and file plans for the selected maps.
- [Studio](../../../apps/mapgen-studio/README.md) edits and previews maps.
  [Civ 7 Operations](../../../services/civ7-operations/AGENTS.md) owns shared
  requests and recovery. The [daemon](../../../apps/civ7-daemon/src/runtime/adapters)
  supplies storage, installation and native observations.
- [Controller](../../../services/civ7-controller/AGENTS.md) supplies typed
  native facts. [Play](../../../services/civ7-play) owns player decisions.

Read the accepted platform packet before changing an owner boundary:
`docs/projects/civ7-capability-realization/{destination-platform-reference.md,
PRODUCT-AUTHORITY.md,SYSTEM-MODEL.md,TOPOLOGY.md,CORPUS.md}`.

## Route The Request

- **Try a drier Earthlike.** In a copy of the [Standard config](../../../packages/swooper-physics/src/maps/configs/swooper-earthlike.config.json),
  change `config["hydrology-climate-baseline"].knobs.dryness` from `mix` to
  `dry`. This [scales marine supply](../../../packages/swooper-physics/src/recipes/standard/stages/hydrology/climate/model/policy/climate-knob-policy.ts).
  Hold setup and both seeds fixed. Look for lower total
  [baseline precipitation](../../../packages/swooper-physics/src/domain/hydrology/modules/climate/artifacts/baseline-climate-field.artifact.ts)
  and unchanged winds. A particular valley can still be wet. Preview or
  export a draft without deploying.
  To keep both project maps on an authorized deployment, use
  [Save & Deploy As](../../../apps/mapgen-studio/README.md#save-a-map) with
  a distinct ID. Save installs the shipped catalog with only the selected
  project map. Other custom maps remain in the project.
  Change [Swooper membership](../../../packages/swooper-physics/src/maps/catalog/membership.ts)
  and [shipped sources](../../../packages/swooper-physics/src/maps/configs/shipped.ts)
  only to ship a new preset in the standalone catalog.
- **Ship saved maps together.** [Select a mixed pack](#build-a-mixed-map-pack).
  Studio Save never adds a pack member.
- **Why is this valley dry?** Follow [the run and the field](references/facet-verification.md)
  at that hex. Separate atmospheric aridity from plant water stress.
  Return the evidence and what it leaves open. A diagnosis alone calls
  for neither tuning nor a publication. For an illustrated account, take
  the supported findings to [recipe books](../civ7-recipe-book/SKILL.md).
- **Change the calculation.** To change how uplift affects rainfall,
  trace [moisture extraction](../../../packages/swooper-physics/src/domain/hydrology/modules/climate/ops/compute-moisture-forcing/rules/index.ts).
  A different [landmask](../../../packages/swooper-physics/src/domain/morphology/modules/terrain/ops/compute-landmask/contract.ts)
  method with the same inputs, outputs and timing is a Standard strategy.
  For more incision cycles, check [Standard’s existing loop](../../../packages/swooper-physics/src/recipes/standard/stages/hydrology/hydrography/steps/network/step.ts).
  For a distinct generator with its own causal sequence, start with
  [recipe authoring](../civ7-mapgen-recipe/SKILL.md).
- **Did Run use this edit?** For the offline preview, check
  [Studio state](../bulletproof-react/SKILL.md). **Play** sends the current
  draft to Civ VII. For setup or a lost reply, use
  [operational debugging](../civ7-operational-debugging/SKILL.md).
  For a decision during a turn, use [gameplay](../civ7-play-game/SKILL.md).

| Request | Primary edit owner | Required evidence |
| --- | --- | --- |
| Change a physical or gameplay-facing map outcome | Selected definition, e.g. Swooper’s `src/domain` and `src/recipes` | focused semantics, metric cohort, generated evidence, then live realization for engine-facing claims |
| Change recipe structure without changing output | Selected definition | contract/type tests plus explicit identity and output invariants |
| Change reusable authoring/execution mechanics | `packages/mapgen-core` | package contract and deterministic execution proof across consumers |
| Change a generated map script or engine binding | `packages/map-realization` for shared programs and file plans, `packages/mapgen-game` for engine bindings | compiled artifact, then separate installation and loader evidence |
| Stage a standalone release or a pack | [Map releases](../../../apps/map-releases/AGENTS.md) | selected files and staged inventory. Check installation separately. |
| Register the Studio draft script | `apps/civ7-controller-mod` | Controller package includes its UI and draft registration |
| Save & Deploy or Studio Play behavior | `services/civ7-operations` and `apps/civ7-daemon` | admission, adapter receipts, caller status and recovery |
| Wrong browser rendering with correct diagnostic values | Studio web projection or retained UI package | diagnostic-value comparison plus browser display/interaction proof |
| Wrong live map readback | Controller game operations and Play’s visibility rules | correlated native evidence within the observed area |

When a symptom could be generation or display, prove the branch before editing.
See `references/facet-verification.md`. For a missing layer from a second
recipe, [check registration and emitted fields](../civ7-mapgen-recipe/references/verification.md)
before changing the renderer.

## Build a mixed map pack

For one optional mod with maps from several recipes, start at
[`pack.members`](../../../apps/map-releases/src/products/releases.ts).
Use the top-level `recipe` and `id` from each project map. For example,
[Earthlike](../../../packages/swooper-physics/src/maps/configs/swooper-earthlike.config.json)
and [Heartlands](../../../packages/orison-heartlands/src/maps/configs/orison-heartlands.config.json)
give this value for `members`.

```ts
[
  { recipe: "standard", configId: "swooper-earthlike" },
  { recipe: "orison-heartlands", configId: "orison-heartlands" },
]
```

For exactly two maps, replace the member list with those two entries.
When adding one, retain the other intended members. Use distinct IDs even
across recipes because each entry needs its own `maps/<id>.js`.

**Only have a Studio export?** File → Export downloads a complete map.
Put it beside the example for its recipe as `<id>.config.json`. Give a new
variant a distinct lowercase kebab-case `id` and a distinct display `name`.
The [source reader](../../../apps/map-releases/src/sources.ts) finds the file
by recipe directory and ID. [Match both fields](../../../apps/map-releases/src/plans/pack.ts)
to the file. A saved game setup, preset fragment or Heartlands study pin
cannot stand in for a playable map.

Leave standalone membership alone. Editing a shared file affects every
release that selects it on rebuild. A separate project file lets the pack
change independently. No Studio deployment is needed to build it.

Run `nx run map-releases:build-pack` to stage `civ7-map-pack`. Under
`apps/map-releases/dist/`, check the ordered members and file digests in
`pack.json` against `pack/`. Follow each `config.xml` row to
`{civ7-map-pack}/maps/<id>.js` and the matching manifest import. Compare
the script’s [`__mapInput.config`](../../../packages/map-realization/test/semantics/plans.test.ts)
with the full saved map and check that unselected maps are absent.
Stop here for a build request.

For an authorized installation, follow the [map release guide](../../../docs/system/mods/map-releases.md).
Choose `nx run map-releases:deploy-pack` for this pack or the matching
[standalone target](../../../docs/system/cli/OPERATIONS.md#map-releases)
for Swooper or Heartlands alone. Passing a build directory to
`mod manage deploy` bypasses the release inventory check. Studio Play
uses the Controller draft script independently.

## For changes to the generator or its integration

1. **Ground owners.** For product changes read [product authority](../civ7-product-authority/SKILL.md)
   and the accepted capability packet. Check the nearest `AGENTS.md` and
   the affected Nx project descriptions. Use the owner map in
   [Pipeline and ownership](references/pipeline-map.md).
2. **Frame the claim.** Name the actor outcome, the proof class needed, and what
   would falsify the leading explanation.
3. **Re-derive the live pipeline.** Read the definition's domain contracts,
   recipe manifest, artifact owners, and tests. Trace changed physical quantities
   through their exact producer/iteration vintage and actual consumers, not
   similarly named downstream diagnostics. Route consequential climate/habitat
   and water-budget changes through the existing Earth stewards as described in
   `references/orchestration.md`. Do not preserve counts or stage inventories
   from this skill.
4. **Diagnose.** Compare causal artifacts and diagnostic layers before blaming
   rendering. For live disagreement, preserve correlation and use the public
   Operations and Controller clients.
5. **Design alternatives.** Carry at least one meaningfully different model or
   placement. For behavioral work, fill
   `assets/earthlike-expectation-ledger.md` before tuning.
6. **Implement at one owner.** Use `assets/recipe-scaffolds.md` for definition
   authoring. Keep engine globals in the map script, installation in the host
   and request state in Civ 7 Operations.
7. **Verify in layers.** Contract/semantics, deterministic run, metric cohort,
   generated artifact, deployment, logs/readback, and live behavior are
   separate claims. Use `assets/live-verification-runbook.md` when Civ7 proof is
   required.
8. **Review boundaries.** Confirm definition/realization, truth/projection,
   access/controller/Play, service/app, and evidence/outcome separation.
9. **Record the result.** Report what changed, exact inputs, proof labels,
   unresolved links, and the narrowest remaining risk.

## Command Currency

From the workspace root use the pinned runtimes in
[Contributing](../../../docs/process/CONTRIBUTING.md). Inspect the affected
owners with `nx show project <name> --json`. These commands cover common map changes.

```bash
nx show project swooper-physics --json
nx show project mapgen-game --json
nx show project map-realization --json
nx show project mapgen-catalog --json
nx show project map-releases --json
nx show project cli-mapgen --json
```

Follow the [CLI operating contract](../../../docs/system/cli/OPERATIONS.md)
to build the shell before using `bun apps/cli/bin/run.js mapgen --help`.
Check the selected leaf’s help. Read the verifier’s source before inferring
live capability from a target name.

## Reference Map

| File | Open when |
| --- | --- |
| [pipeline-map](references/pipeline-map.md) | Locating definition, realization, run, projection, and artifact boundaries |
| [facet-physics](references/facet-physics.md) | Designing or reviewing a physically grounded behavioral change |
| [facet-civ7-domain](references/facet-civ7-domain.md) | Resolving official-data, legality, runtime, and gameplay-intent evidence |
| [facet-verification](references/facet-verification.md) | Choosing proof, separating generation from display, or reading live evidence |
| [orchestration](references/orchestration.md) | Running a substantial request end to end |
| [recipe-scaffolds](assets/recipe-scaffolds.md) | Copying current definition-authoring skeletons after checking live source |
| [earthlike-expectation-ledger](assets/earthlike-expectation-ledger.md) | Pre-declaring behavioral expectations |
| [live-verification-runbook](assets/live-verification-runbook.md) | Running the realization and live-proof gates |
| [mapgen-workstream-starting-frame](assets/mapgen-workstream-starting-frame.md) | Starting a substantial workstream with a durable owner/proof frame |

## Invariants

<invariants>
<invariant name="definition-realization-split">Portable Swooper truth stays in `packages/swooper-physics`; engine-bound generation, generated artifacts, deployment, loader behavior, and live proof stay with qualified realization owners.</invariant>
<invariant name="operation-ownership">Civ 7 Operations owns shared operation state and recovery. The daemon supplies host effects and receipts.</invariant>
<invariant name="truth-before-projection">A deterministic artifact is MapGen truth; Studio pixels and Civ7 readback are projections. Neither silently replaces the other.</invariant>
<invariant name="source-before-snapshot">Re-derive paths, stage order, operation keys, target names, and command flags from current source, Nx, and CLI discovery.</invariant>
<invariant name="expectations-before-tuning">Behavioral changes declare target movements and hold guards before implementation.</invariant>
<invariant name="proof-stays-disjoint">Tests, generated files, deployment receipts, logs, readback, and live behavior support different claims.</invariant>
<invariant name="no-private-live-bypass">MapGen work consumes public Controller, Play, Civ 7 Operations, definition and diagnostic capabilities. It never acquires a provider or invents caller-local live control.</invariant>
</invariants>
