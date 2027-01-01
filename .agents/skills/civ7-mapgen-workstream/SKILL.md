---
name: civ7-mapgen-workstream
description: |
  Use in the Civ7 Modding Tools repo for Swooper Physics, map diagnosis and map releases. Examples include "build a mixed map pack", "ship saved Standard and Heartlands maps together", "make a drier Standard preset", "why is this valley dry", "change the rain shadow model in Standard", "split a recipe stage", "add an operation strategy", "why is placement wrong", "compare generated maps", "a map field disagrees with its layer", "verify this map in Civ7", or "run a mapgen workstream". For a new generator use civ7-mapgen-recipe. For an illustrated guide use civ7-recipe-book.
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

For changes to an owner boundary, [check the accepted model](../civ7-architecture-authority/references/source-map.md).

## Route The Request

- **Try a drier Earthlike.** [Tune a copy](../../../docs/system/libs/mapgen/tutorials/tune-a-preset-and-knobs.md).
  [Choose the setting](../../../docs/system/libs/mapgen/how-to/tune-realism-knobs.md)
  by its effect. Lower marine supply can lower total precipitation while
  a particular valley stays wet. To ship a new standalone preset, check
  [Swooper membership](../../../packages/swooper-physics/src/maps/catalog/membership.ts)
  and [shipped sources](../../../packages/swooper-physics/src/maps/configs/shipped.ts).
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
  [Studio state](../civ7-ui/SKILL.md). **Play** sends the current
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

Start with a project map or a [portable export](../../../apps/mapgen-studio/README.md#keep-a-portable-copy).
[Select the files and build the pack](../../../docs/system/mods/map-releases.md#include-a-saved-variant).
Match recipe and config ID in [pack.members](../../../apps/map-releases/src/products/releases.ts).
Check the full configuration in the [planned script](../../../packages/map-realization/test/semantics/plans.test.ts).
A build request ends at the staged inventory. **Save & Deploy** replaces
a standalone catalog and leaves the pack alone.

For a missing installed map, [check the existing pack](../../../docs/system/mods/map-releases.md#check-a-pack-without-redeploying)
before any redeploy. A matching file count can hide a changed selection.

## For changes to the generator or its integration

1. Trace the first wrong quantity from producer to actual consumer.
   Match the run, units, grid and iteration. For a contested explanation,
   [check the affected physical systems](references/orchestration.md#physical-coupling-review).
2. State the expected change and what must stay fixed in the
   [expectation ledger](assets/earthlike-expectation-ledger.md) before tuning.
   For a stage split, [trace a producer and consumer](assets/mapgen-workstream-starting-frame.md).
3. Compare the model to emitted layers before editing the renderer.
   A generated file, installed file and loaded script each need their own
   evidence. [Check live behavior](assets/live-verification-runbook.md)
   only when requested and authorized. Preserve unavailable evidence as unknown.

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
| [orchestration](references/orchestration.md) | Reviewing physical coupling or explaining a model |
| [recipe-scaffolds](assets/recipe-scaffolds.md) | Copying current definition-authoring skeletons after checking live source |
| [earthlike-expectation-ledger](assets/earthlike-expectation-ledger.md) | Pre-declaring behavioral expectations |
| [live-verification-runbook](assets/live-verification-runbook.md) | Running the realization and live-proof gates |
