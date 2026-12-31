# Capability Map

Use this map to identify the actor outcome and sole writers before selecting a
container or public surface. The sealed product authority remains normative;
this reference carries no migration, admission, or proof status.

## Capability Chains

| Capability | Actor outcome | Semantic or fact-owner chain | Explicit non-owners |
| --- | --- | --- | --- |
| Official game knowledge | Establish which official Civ7 identifiers, schemas, relationships, and resources are supported by one identified source revision | Qualified extraction owns its receipt; published official corpus owns the source revision; generated type/policy packages own derived contracts | Studio, MapGen, runtime services, adapters, generated output as policy |
| Generic mod authoring | Express a complete portable mod definition and deterministic render plan | `packages/civ7-mod-format` renders manifest and payload data; each mod definition owns product identity and content | CLI, installer mechanics, realization app, generated tree, loader |
| Swooper map definition and generation | Author, run, inspect, compare, and explain one deterministic Swooper Physics map outside Civ7 | `packages/swooper-physics` owns domains, Standard recipe, authored config, product diagnostics/metrics/trace/visualization; MapGen packages own only product-neutral language and mechanics | Studio, CLI, adapter, generated map entry, production realization, engine readback |
| Production mod realization | Materialize, install, replace, and verify one exact deployable mod build | `apps/swooper-physics-map-mod` owns Swooper build/deploy meaning, qualified host effects, deployable artifact, and its own deployment/loader/live proof | Definition owner, generic renderer, pure install planner, CLI topic, generated tree |
| Civ7 controller | Inspect or perform one closed typed native operation in the current Civ7 realm | `services/civ7-controller` owns the native operation. The mod constructs its client in the game. The host sends typed requests over Tuner without regenerating operation bodies. | Play owning native execution; Tuner/window resources owning controller semantics; CLI/API/web; Civ 7 Operations; raw diagnostics |
| Civ7 play | Understand the playable situation, check or perform one lawful gameplay action, reconcile uncertainty, and choose the next safe action | `services/civ7-play` owns actor-facing observation, checks, requests, reconciliation, no-repeat policy and next actions over typed Controller calls | Controller for actor policy, resources/providers, CLI/API/web projections, postcondition observer |
| Map configuration authoring | Import, edit, validate, save, and export one stable MapGen configuration | The Swooper definition owns canonical admission/serialization; the qualified daemon source adapter owns exact write/rollback effects and receipts | Studio UI/API, Civ 7 Operations, production realization, generic filesystem package |
| Shared operations | Save & Deploy, Run in Game, autoplay, adopt, inspect, or cancel one request-correlated operation | `services/civ7-operations` owns admission, order, state, correlation, retention, cancellation, reconciliation and outcome. Daemon adapters supply physical effects and observations. Play decides player actions. | API, browser or host as semantic owner, Tuner, Swooper definition for operation state, production realization targets |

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

The service modules are `{autoplay, operations, run-in-game, save-deploy}`.
The service owns semantic operation records and result meaning. App-bound
adapters own physical effects and exact receipts.

After a lost Save reply, only a matching receipt can settle the submitted
draft. Studio advances that document's baseline only after confirmed write
and installation. It preserves later edits and leaves another document alone.
An empty active list never authorizes replay.

## Swooper Boundary Card

| Boundary | Owns | Does not own |
| --- | --- | --- |
| `packages/swooper-physics` | Portable product domains, recipe, config, diagnostics, metrics, trace, visualization, and cold authoring metadata | Filesystem effects, deployment, provider acquisition, live runtime |
| [Shared map renderer](../../../../packages/swooper-map-realization/README.md) | Game program, engine bindings and file plans for both producers | Installation, host paths, operation state |
| `apps/swooper-physics-map-mod` | Catalog and companion staging, production install/loader/live evidence | Definition truth, reusable Studio runtime |
| `apps/civ7-daemon/src/runtime/adapters/map-realization.ts` | Stable Save and ephemeral Run materialization/install effects and opaque receipts from the definition and shared renderer | Production target outcome, semantic run state, final operation result |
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
