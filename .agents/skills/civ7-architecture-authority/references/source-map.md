# Source Map

Use this map to select the right authority lane. There is no single source order
for product meaning, generic structure, vendor mechanics, and implementation
evidence.

For current owner names and paths, start with
`docs/projects/civ7-capability-realization/habitat-architecture.md` and
`habitat-migration-design.md` in that directory. The earlier Studio host
and MapGen-runs proposals describe responsibilities now split between
Civ 7 Operations, the daemon and the Local API. Do not build both.

## Find the installed guidance

From the workspace root, run `bun habitat resolve --json`. Match the
application to the owner's `habitat.toml`. Check the installed CLI and the
owner's SDK versions against their manifests and `bun.lock` before using an
example. In this workspace the SDK is under the consuming project, so start
at `services/civ7-play/node_modules/@habitat-ai/sdk/` for Play.

For the 0.44.0 release, open these paths relative to that SDK.

| Question | Installed source |
| --- | --- |
| Which caller gets which methods? | `README.md` → **Choose who calls the service** and **Give managed callers different operations**. Compare the full router with selected leaves. |
| Can sibling procedures share a module? | `dist/blueprints/service/versions/11/components/funnel/router.md` → **Canonical** groups count, read and save. The unversioned service `skill.md` describes version 1. |
| What does a projection own? | `dist/blueprints/plugin/versions/2/skill.md` for the [Local API selection](../../../../plugins/server/internal/civ7-local/habitat.toml). See **Call a managed service over internal HTTP** in the SDK README. |

For the rationale see Habitat's [design philosophy](https://github.com/rawr-ai/rawr-hq-template/blob/habitat-cli-v0.44.0/docs/system/HABITAT_DESIGN_PHILOSOPHY.md),
[architecture](https://github.com/rawr-ai/rawr-hq-template/blob/habitat-cli-v0.44.0/docs/system/HABITAT_ARCHITECTURE.md)
and [plugin caller guide](https://github.com/rawr-ai/rawr-hq-template/blob/habitat-cli-v0.44.0/docs/system/plugin-invocation.md#internal-rpc)
at the matching tag. These are upstream documents. The installed blueprint
files are available to read directly even when the host lists no authoring skill.

## Sealed Civ7 Authority

The following packet controls the accepted destination model:

| Source | Controls |
| --- | --- |
| `docs/projects/civ7-capability-realization/PRODUCT-AUTHORITY.md` | Capabilities, semantic owners, explicit non-owners, consumer gates, and proof sets |
| `docs/projects/civ7-capability-realization/SYSTEM-MODEL.md` | Kind placement, relationships, lifecycle ownership, composition, and forbidden edges |
| `docs/projects/civ7-capability-realization/OUTCOME-MODEL.md` | Honest intent, admission, effect, observation, receipt, reconciliation, and result boundaries |
| `docs/projects/civ7-capability-realization/ACTOR-ROLE-OUTCOME-MODEL.md` | External actors, contextual roles, Tasks, Questions, scenes, and cross-channel parity |
| `docs/projects/civ7-capability-realization/TOPOLOGY.md` | Selected owner graph, package ledger, qualified shapes, consumer/proof obligations, and deferred candidates |
| `docs/projects/civ7-capability-realization/WORKSTREAM.md` | Ratified migration sequence, quarantine law, per-container deletion obligations, and stop conditions |

Read the exact source when a detail matters. This overlay summarizes routing
only and never owns the packet's readiness, admission, migration, or proof
status.

## Authority Lanes

1. **Current instruction and scope:** explicit user direction and applicable
   repo/subtree `AGENTS.md` files control the task and workflow.
2. **Civ7 product and destination meaning:** the sealed packet above controls
   owner selection. Stale routers or canonical descriptions do not override an
   accepted project model.
3. **Shared structural law:** the installed release's published upstream
   Habitat packets own the selected shared kind shells and structure/source
   relations. Civ7 decides service policy and caller grants. See the [installed examples](#find-the-installed-guidance).
4. **Generic vendor mechanics:** use global `dev:effect-orpc`, `dev:effect-ts`,
   and `dev:orpc` guidance. For syntax, lifecycle, or API behavior that varies
   by version, exact installed package source and fixtures outrank a profile
   verified against a different version. Use a type or lifecycle fixture
   that distinguishes the behaviors in question.
5. **Promoted canonical guidance:** evergreen product/system/process docs and
   ADRs apply where they agree with, or explicitly incorporate, the sealed
   model.
6. **Implementation evidence:** current source, tests, dependency graphs, and
   generated artifacts describe behavior and migration scope, not destination
   authority.
7. **External evidence:** official Civ7 resources and live checks support only
   the exact game fact or runtime observation inspected.

## Evidence Classes

| Evidence | May support | May not decide |
| --- | --- | --- |
| Sealed model | Civ7 product/system/outcome/actor/topology authority | Whether migration or proof has completed unless the exact status section is read |
| Upstream Habitat | Selected shared-kind and structural law | Civ7 product meaning, caller grants or migration status |
| Global vendor skill | Generic framework model and verified mechanics | Version-sensitive behavior outside its verified profile |
| Exact installed vendor source/fixture | Behavior of the installed version | Civ7 ownership or product policy |
| Current source and tests | Current behavior, consumers, and migration evidence | Target owner merely because the code lives there |
| Generated output | Exact generation result | Editable source, installation, loader, or live behavior |
| Official resources | Identified game facts | Repo container boundaries |
| Live observation | Exact setup/epoch behavior observed | General behavior or missing proof classes |

## Re-Grounding Procedure

1. Read the relevant sealed capability, placement, outcome, and topology rows.
2. Name the actor Task or Question and each owner-local fact.
3. Classify current paths as keep, move, consolidate, or delete evidence.
4. Resolve generic structure upstream and generic framework mechanics globally.
5. Check the exact construction/admission state in the sealed project sources;
   do not copy it into this overlay.
6. If evidence falsifies the model, reopen the owning sealed authority before
   implementing an alternate topology.

## Excluded Inputs

Do not derive target architecture from:

- legacy package families, facade method inventories, or compatibility
  wrappers;
- archived docs, chat carry-forward, scratch summaries, or generated trees;
- dormant/unselected Habitat SDK material or a Civ7-local generic blueprint;
- framework examples for a different installed version;
- tests that pass only through the owner being deleted.
