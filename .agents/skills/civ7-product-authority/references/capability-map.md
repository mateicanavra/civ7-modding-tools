# Capability Map

Use this map to identify the actor outcome and sole writers before selecting a
container or public surface. The sealed product authority remains normative;
this reference carries no migration, admission, or proof status.

## Capability Chains

| Capability | Actor outcome | Semantic or fact-owner chain | Explicit non-owners |
| --- | --- | --- | --- |
| Official game knowledge | Establish which official Civ7 identifiers, schemas, relationships, and resources are supported by one identified source revision | Qualified extraction owns its receipt; published official corpus owns the source revision; generated type/policy packages own derived contracts | Studio, MapGen, runtime services, adapters, generated output as policy |
| Generic mod authoring | Express a complete portable mod definition and deterministic render plan | `packages/civ7-mod-format` renders manifest and payload data; each mod definition owns product identity and content | CLI, installer mechanics, realization app, generated tree, loader |
| Map definition and generation | Author, run, inspect and compare a map across hosts | The selected definition owns its settings, algorithm and declared outputs. Core compiles and executes. | Studio, CLI, adapter, game entry, installer |
| Production mod realization | Materialize, install and verify one exact deployable mod | The release app owns selection, staging and installation for each mod. Verify loading separately. | Definition, registration builder, pure install planner, CLI topic |
| Civ7 controller | Inspect or perform one closed typed native operation in the current Civ7 realm | `services/civ7-controller` owns the native operation. The mod constructs its client in the game. The host sends typed requests over Tuner without regenerating operation bodies. | Play owning native execution; Tuner/window resources owning controller semantics; CLI/API/web; Civ 7 Operations; raw diagnostics |
| Civ7 play | Understand the playable situation, check or perform one lawful gameplay action, reconcile uncertainty, and choose the next safe action | `services/civ7-play` owns actor-facing observation, checks, requests, reconciliation, no-repeat policy and next actions over typed Controller calls | Controller for actor policy, resources/providers, CLI/API/web projections, postcondition observer |
| Map configuration authoring | Import, edit, validate, save and export one map file | Authored settings contract and portable envelope. The daemon owns source write and rollback effects. | Studio UI, Local API, Operations, filesystem provider |
| Shared operations | Admit and reconcile one request across callers, including Save, Studio Play and player session actions | `services/civ7-operations` owns admission, order, state, correlation, retention, cancellation, reconciliation and outcome. Daemon adapters supply physical effects and observations. Play decides player actions. | API, browser or host as semantic owner, Tuner, Swooper definition for operation state, production realization targets |

## Selected Owner Inventories

### Civ7 Controller

The controller's outer modules follow official Civ7 runtime realms and APIs.
Narrower city, diplomacy, notification, player, progression, turn, and unit
nouns remain nested below the game boundary. Exact `observe`, `check`, and
single-dispatch `send` leaves own native facts and expose realm/boot identity.
The TypeScript implementation and private router run inside the dedicated
controller mod. Raw Tuner facts and window captures remain separate
resource/provider or qualified app evidence. Actor-facing requests and
gameplay reconciliation remain Play-owned.

### Actor-Facing Play

Play modules own gameplay situation, policy, reconciliation, no-repeat, and
next-action meaning where baseline behavior proves the capability. They consume
typed Controller operations supplied by the host.

### Civ 7 Operations

[Operations](../../../../services/civ7-operations/AGENTS.md) admits shared actions
and reconciles the original request. Play checks player intent. App-bound
adapters own physical effects and exact receipts. A [lost Return to Menu reply](../../civ7-architecture-authority/references/service-callers.md#recover-a-lost-reply)
can leave dispatch uncertain even after recovery.

After a lost Save reply, only a matching receipt can settle the submitted
draft. Studio advances that document's baseline only after confirmed write
and installation. It preserves later edits and leaves another document alone.
An empty active list never authorizes replay.

## Map authoring boundaries

| Boundary | Owns | Does not own |
| --- | --- | --- |
| Standard and Heartlands definitions | Domains, algorithms, inputs, presets, placement order and inspection meaning | Host effects or admission of shared writes |
| [Map catalog](../../../../docs/projects/civ7-capability-realization/TOPOLOGY.md#map-composition) | Discover public entries and resolve the requested choice | Defaulting incomplete imports or authorizing actions |
| Core and map integration | Core executes the selected plan. Map integration supplies native setup, registration and file planning. | Installation, host paths or operation state |
| [Map releases](../../civ7-mapgen-workstream/SKILL.md#build-a-mixed-map-pack) | Select and stage each standalone mod and the optional mixed pack independently | Recipe policy or a second runner |
| `apps/civ7-daemon/src/runtime/adapters/map-realization.ts` | Install the named package for Save or replace the Controller draft script for Studio Play and return receipts | Production target outcome, semantic run state, final operation result |
| `services/civ7-operations` | Intent, transaction order, operation state, correlation, cancellation, retention, reconciliation, and final semantic outcome | Definition truth, physical filesystem/deployment effects |

## Product Surfaces

CLI topics, Local API and Studio web, SDK exports, docs/examples, and mod-loader
entrypoints are authorized projections or consumers, not additional semantic
owners. Each surface preserves owner results, typed errors, refusal,
uncertainty, and proof facts required for its claim.

Studio and CLI share the Local API for contested operations. Only Civ 7
Operations admits that work. Independent CLI reads may use Play directly.

## Supporting Observations

Tuner health/raw execution, generic window capture, app restart, fresh-log
reads, generated artifacts, installation receipts, loader signals, and engine
readbacks remain facts of their exact resource, provider, qualified adapter,
realization, or external authority. They may support a capability Question;
they do not form one diagnostic service or inherit gameplay-success meaning.

## Deletion Boundary

The former facade/direct-control inventory is migration evidence only. It has no
semantic capability, compatibility promise, or target owner. Consumers move to
the exact resource diagnostic, controller client, Play client, Civ 7 Operations client,
or app-bound capability that owns the fact.
