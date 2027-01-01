# Civ7 System Model

**Status:** Normative destination model
**Date:** 2026-08-06
**Owner:** Civ7 platform architecture

This model places the capabilities in
[PRODUCT-AUTHORITY.md](./PRODUCT-AUTHORITY.md) into one directional system. It
defines ownership and relationships, not migration chronology or permission to
copy the current estate into similarly named folders.

## System Boundary

Inside the Civ7 modding platform:

- official-data extraction and generated API authority;
- portable mod and MapGen authorship;
- in-engine controller semantics and realization;
- host access, Play policy, MapGen run state, and caller projections;
- qualified app composition and proof.

Outside the boundary:

- Firaxis' engine, UI documents, loader, files, sockets, processes, and windows;
- Steam and operating-system lifecycle;
- actor goals that the product has not explicitly admitted;
- unproven future network APIs and durable workflows.

Foreign systems cross the boundary only through generated evidence, resource
contracts, or qualified realization adapters. Their globals and failures do
not become platform-wide state.

## Placement Laws

| Kind | Owns | Must not own |
| --- | --- | --- |
| Package | Runtime-free reusable or generated authority | Foreign lifecycle, process selection, product orchestration |
| Resource | Provider-neutral foreign capability contract and failure vocabulary | Concrete runtime facts, product semantics, controller operations, caller policy |
| Provider | Concrete acquisition, use mechanics, runtime facts, and release under a resource contract | Product meaning or app membership |
| Service | One semantic contract, policy, state, and operation authority | Provider acquisition, HTTP/CLI presentation, foreign process lifetime |
| Plugin | A portable definition or caller projection | Host realization, service write authority, provider lifecycle |
| App | Concrete selection, binding, mounting, process lifetime, and disposal | Portable definition or reusable product semantics |
| Workflow | Durable orchestration across a request/process boundary | Service state, public API envelopes, provider ownership |

Habitat owns the generic closed kind shells. Civ7 owns qualified instances,
domain overlays, and product proof. Missing generic kinds are upstream
construction refusals; Civ7 neither copies nor substitutes shared Habitat law.

## Selected Semantic Topology

```text
packages/
  civ7-game-api/               generated official script declarations and provenance
  civ7-controller-wire/        closed values at the foreign boundary
  civ7-controller-link/        typed calls over a supplied host executor
  civ7-map-policy/             generated map policy
  mapgen-{config,core,diagnostics,metrics,viz}/
                               portable authoring, execution and evidence
  mapgen-cartography/          hex drawing and picking on a supplied canvas
  mapgen-catalog/              public map choices and lazy definition loading
  mapgen-game/                 portable map contract, registration, build and native entry
  orison-heartlands/           Heartlands definition, proposals and forecast
  swooper-physics/             portable Swooper product definition
  civ7-mod-format/             pure payload and manifest rendering
  civ7-mod-install/            pure planning, validation, digest, receipt data

resources/
  civ7-tuner/
    providers/local-socket/    managed foreign Tuner session
  window-capture/
    providers/macos-.../       generic selected-window evidence and scoped child lifecycle

services/
  civ7-controller/             TypeScript native operations, executed in Civ7
  civ7-play/                   actor intent, policy, reconciliation, next action
  civ7-operations/             shared operation records and exclusion

plugins/
  cli/topics/.../              command projections
  server/internal/civ7-local/  internal RPC for Studio and CLI
  web/app/mapgen-studio/       editor and preview worker

apps/
  civ7-controller-mod/         realm entry and bundle; verify loading separately
  map-releases/                Swooper, Heartlands and optional mixed pack
  cli/                         local composition and command host
  mapgen-studio/               web entry and asset delivery
  civ7-daemon/                 Local API, provider and service composition
```

Names beneath an unimplemented destination are semantic cards, not permission
to scaffold an empty container. A component lands only when its complete
capability chain and qualified Habitat law are ready.

## Service Shape

Each service owns one contract and one implementation authority:

```text
contract  -> private definition of the callable operations
router    -> complete private implementation
client    -> typed callable projection of that contract
```

The three faces are not three contracts. Consumers receive the public client.
API plugins compose clients; they do not mount private service routers or pick
contract leaves to manufacture parallel interfaces. In the same runtime,
use the service's native oRPC router client. Managed consumers declare a
service dependency and receive an invocation-scoped client. They never
construct a transport or call a second client factory.

The controller is unusual only in its execution environment, not its semantic
model. Its TypeScript implementation and router are bundled into the controller
mod. The mod app registers the shell and game UIScripts. Its bootstrap
creates the document's boot identity and exposes a versioned ingress.
The realm entry constructs the Controller client. An in-process call
cannot reach another runtime. The host owns the crossing to that ingress
over the ready Tuner connection, not an additional public service API. The
transport owns envelopes, correlation, realm/boot validation, and the
live-proven completion mechanism only. It knows no controller operation
semantics.

No separate controller resource is selected. Tuner already owns the foreign
acquire/use/release lifetime; the controller link is an app-bound integration
over a ready Tuner capability and projection-owned wire values. The
host does not load the game service to validate those values. The link has
no separate lifetime. Civ 7 Operations declares Play as a service dependency,
and Play receives typed operations over the selected Tuner resource.
Only the daemon supplies the contested mutation capabilities.

## Authority Direction

```text
official Civ7 corpus
  -> generated civ7-game-api
  -> controller contract and TypeScript implementation
  -> app-owned realm entries and Controller mod build
  -> Civ7 loader
  -> realm-local controller instance

host app
  -> selected Tuner provider
  -> ready Tuner resource value
  -> typed request over Tuner
  -> versioned realm-local ingress
  -> in-game Controller client
  -> correlated reply checked against the original target

independent player read
  -> CLI projection
  -> public Play client
  -> Play service
  -> typed Controller operation over Tuner
  -> realm-local controller
  -> official Civ7 API
  -> native evidence
  -> Play reconciliation
  -> caller result
```

These arrows show who uses whose capability, not where the services
are constructed. Only Civ 7 Operations and Play are siblings in the daemon.
A Controller call crosses into the game. Play receives the game actions.
The host observer gets identity and autoplay reads, not player actions or
grants. Operations interprets [dispatch and load evidence](habitat-architecture.md#run-in-game-delivery)
separately. The intended graph is acyclic:

```text
civ7-play       -> civ7-controller
civ7-operations -> civ7-controller  (guarded shell Start via the opted-in local daemon)
civ7-operations -> civ7-play        (contested player actions)
civ7-controller -> none
```

For a contested action such as starting autoplay, the CLI and Studio
call the same Local API. Civ 7 Operations authorizes and reserves the target,
then calls Play under that reservation. Play authorizes the player action,
interprets Controller facts and reports whether repeating that effect is
unsafe. Civ 7 Operations preserves the result or uncertainty and decides
whether to admit a **new** request after restart. Seeing an inactive game
does not erase the prior receipt. Play never calls back into Operations.
An independent status read needs no reservation.
See [caller and bypass checks](habitat-migration-design.md#application-boundaries).

## Cross-Owner Relationships

| From | To | Relationship | Rule |
| --- | --- | --- | --- |
| Controller | Generated Civ7 API | Conformist static contract | Controller imports state-qualified official declarations; it does not redefine them |
| Controller mod app | Controller | Realm entry | Bundle shell and game scripts. Each document constructs the service client and exposes its versioned ingress. The service owns the operations. |
| Controller mod app | Civ7 loader | Foreign realization | Generated, installed, loaded, and ready remain separate receipts |
| Host app | Tuner provider | Runtime realization | App selects and scopes the provider; the provider implements the resource contract and owns concrete acquisition/use/release facts |
| Host app | Controller | Cross-runtime delivery | The host supplies ready Tuner execution to the typed link and checks the original realm, boot and epoch. Only the realm entry constructs the Controller client. |
| Play | Controller | Typed game operation | The host supplies the call. Only the game constructs the Controller client. A local service dependency cannot stand in for this crossing. |
| Local API | Play | Read client | Project only the requested [map summary](habitat-migration-design.md#manual-map-summary) with read permission for the authenticated caller and observed game. |
| Civ 7 Operations | Play | Bound client | Check the exact settings without effects before admission. Dispatch through Play only after admission. |
| Civ 7 Operations | Controller | Typed shell call through the selected local host | Operations admits each Start. A dispatch report alone cannot establish which world loaded. |
| CLI/API plugin | Services | Caller projection | May translate and compose, never write owner state directly |
| Workflow | Public service clients | Durable orchestration | Admitted only when work crosses request/process lifetime |
| Map catalog | Authored packages | Select offerings | One entry per recipe pairs its own metadata with a lazy definition. |
| Studio and CLI | Map catalog | Discover and inspect | Load the selected definition in the executing host. Project views from that run. |
| Map definition | Core | Bind a recipe | Core admits setup, compiles and executes the exact plan. |
| Release app and daemon | Map registration | Stage a complete file plan | Each host verifies its own destination. Neither runs embedded game code. |

## Civ7 V8 Runtime Closure

`runtime:civ7-v8` is an orthogonal execution-realm fact, not a replacement for
Habitat service, plugin, package, or app kinds. It applies only to a whole
closed production project that is admissible inside Civ7's embedded V8. Every
workspace dependency reachable from that production source carries the same
tag. Every npm import belongs to the exact compatibility set proved for the
emitted bundle. Qualified source law refuses `node:` and `bun:` imports and
same-project escape into host tools or deployment code.

The generated Civ7 API activates this closure first, in the same cut as its
executable import proof. Only tag the Controller service with its own import and bundle
proof. The realm entries live beside their build; verify the emitted scripts
without tagging all of the app's host-side tools. The controller mod app, Tuner resource/provider, host bindings,
build/install code, and live proof do not. A mixed project must split before
selection; it never receives an exception. Live shell/game loading remains the
final behavior oracle.

## Controller Runtime Realms

Official Civ7 resources prove separate shell, loading, and game document roots
and support shell- and game-scoped `UIScripts`. They do not yet prove how the
Tuner-observed App UI global behaves across those transitions. The selected
architecture proposes the same controller bootstrap in both scopes and must
prove its versioned callable surface through the live gate before source
migration depends on it.

The model therefore requires:

- a bootstrap-created controller boot identity whose replacement behavior is
  measured across document transitions;
- explicit observation of whether the controller is absent, retained, or
  replaced during the dedicated loading document;
- validation of the intended realm and boot at invocation. Rediscover on
  change, but never replace the original target with a fresh probe or
  require a separate probe before every native call;
- no stable numeric Tuner state ID;
- idempotent bootstrap installation;
- no mutation replay after an indeterminate transport result.

The current Tuner protocol proves only request/response framing. Live proof must
first discriminate direct Promise handling, continued asynchronous work, and
later global visibility. Only then may the transport select a direct response
or bounded correlated mailbox. No mutating asynchronous controller operation is
admitted before that selection.

## Control And Play Boundaries

Controller modules follow official platform realms and remain mechanical.
Gameplay nouns can appear beneath the controller's game boundary as native
operation groups, but they do not become root platform services or policy
owners.

Play uses actor language and may organize around city, diplomacy, progression,
planning, turn, unit, or other proven gameplay concerns. It owns:

- situation and attention;
- goal and choice admission;
- multi-operation coordination;
- post-dispatch observation;
- uncertainty and no-repeat policy;
- next-action recommendation.

The controller owns:

- fresh native observation and readiness checks;
- exact native operands;
- at-most-once dispatch;
- immediate engine evidence when available;
- exposure of bootstrap-issued realm/boot identity and ownership of operation
  identity.

This boundary removes the old facade rather than moving it.

## Supporting Host Capabilities

The Tuner provider can execute a request. That does not justify a raw
operator command. The CLI retires `game:exec`. Keep research probes out of
the application and expose verified operations through the Controller.

Window capture is selected as a generic managed capability because its provider
scope owns admitted in-flight capture children and release drains or terminates
them. The resource owns only the provider-neutral selected-window contract and
failure vocabulary; the macOS provider owns concrete preparation, capture,
child lifecycle, and release facts. Current use remains an explicit diagnostic
or qualified app observation; Play has no unnamed window-capture dependency.

OS process launch, restart, and focus similarly become a generic desktop-app
resource only when their managed lifecycle is implemented and reused. Until
then they are explicit qualified app effects, never controller operations.

## MapGen Realization Chains

Start with the [public catalog](TOPOLOGY.md#map-composition).
A recipe ID identifies the authoring contract. Shipped preset IDs are
unique in the catalog. A project document can reuse an ID across recipes,
so keep its recipe and source identity when opening or reconciling it.
Digest the complete envelope separately from its settings. A mod ID
identifies a unit of installation, which can contain several maps. A
native choice identifies an exact registered `Maps.File`.

### Authoring and execution

1. **Declare.** Core's `createRecipe` owns the stages, operations and
   setup contract. The `recipe()` shorthand lowers ordered model steps to
   that same machinery. The binding provides the public settings schema,
   defaults, graph, direct control paths and declared results. A flat
   control can feed several steps. Persist it once. A dependent step is
   not necessarily a place to edit that control.
2. **Select.** Snapshot the complete [map envelope](../../../packages/mapgen-config/src/map-config-envelope.ts).
   The recipe admits the supplied settings. Reject a missing field, a
   foreign recipe or an unknown value before execution or writing. Keep
   setup-bound studies distinct from rerollable releases.
3. **Compile.** Project the available host facts to the recipe's declared
   initial setup. Keep adapter observations separate. Each host compiles
   once and inspects its own plan. Create the context from `plan.setup`.
   A matching fingerprint cannot grant authority to execute a plan made
   by another registry.
4. **Execute.** Sync and async execution use the same ordered steps and
   trace contract. A model can declare a final step that applies its map
   proposal. Standard already owns its placement steps. It assigns starts
   before adjusting and placing resources. Heartlands places deposits
   before settling starts. Preserve both orders. Reject a second placement
   pass while allowing later steps to refine the same terrain.
5. **Observe.** Publish completion only after the final effect succeeds.
   A failed readback cannot authorize a second write. The worker returns
   data to the page. Selecting another lens reuses that result. A late
   result belongs to its original run even if the new seed matches.

Source layout and execution order have different proofs. The
[stage](../../../.habitat/blueprints/recipe-stage/require_recipe_stage_source_topology/structure.toml)
and [step](../../../.habitat/blueprints/recipe-step/require_recipe_step_source_topology/structure.toml)
checks cover file placement in the trees they select. Core verifies
artifact ownership and producer order for every recipe. Compare the
graph supplied to Studio with the authored graph, then verify the
compiled plan independently.

### Release, Save and draft Run

A [release declaration](habitat-migration-design.md#map-releases)
selects a standalone catalog or an ordered list of recipe and configuration
pairs for a pack. A pack owns a separate installation. It is neither a new
recipe nor a destination for Studio Save.

One host renderer serves permanent releases, Save and temporary drafts.
It uses the selected product, emitted program and declared contributions.
The shared registration builder derives the shell row, game import,
script path and supporting files together. For local Play, the Controller
app bundles this registration with its UI scripts in one add-on. The
daemon changes only the draft program, never the running UI or a named
catalog. Drafts cannot add dependencies to an already loaded registration.
Each new initialization clears prior setup. Generate only after
`SetMapInitData` succeeds for the current initialization.

| Intent | What the host must verify |
| --- | --- |
| Release | Stage the complete declared membership and shared contributions. Compare the path and digest of every file before promotion. Rerolls use the native map seed. |
| Save & Deploy | Under the installation claim, write the submitted source, read the saved revision and current siblings, then recheck every input before replacing the whole mod. |
| Try an unsaved draft | Before writing, check compatibility with the preloaded temporary registration. Keep the requested calculation seed and correlation with the temporary program. Leave permanent membership unchanged. |
| Start an installed map | Resolve an unambiguous local registration. Verify continuity with the selected inventory and native choice. A mod ID alone cannot distinguish siblings. |

The map releases app owns standalone map installation. For shared writes, Operations
owns admission, cancellation, retention and reconciliation. The daemon
binds the installation and performs the physical work under the claim.
Use built program bytes without running a build inside a request.
Keep the claim through dispatch and cleanup. A fresh incompatible
selection must fail before writing. Check an earlier request against its
original identity even after switching recipes or refreshing the catalog.

For Save recovery, call `saveDeploy.status` with the original request ID
and `expected` submission (issuing daemon's `serverInstanceId` and
`serverStartedAt`, intent and canonical configuration). An ID alone
supports display only. Operations checks the submitted values
against the stored submission and checks the actor, game endpoint, source
and installation against the serving host. A replacement can return the
original receipt but cannot admit a new write for the old issuer. The same
ID and payload at another installation cannot settle this request. A receipt
establishes a historical result, never the current contents of the target.

## System Dynamics

The legacy reinforcing loop was:

```text
mixed direct-control consumers
  -> more convenience exports and facade methods
  -> more consumers bypass semantic owners
  -> more local rules needed to protect the hybrid
  -> greater direct-control gravity
```

The selected balancing loop is:

```text
product authority
  -> closed kind and dependency law
  -> violations become explicit
  -> each behavior moves to one qualified owner or is deleted
  -> consumer proof removes the displaced owner
```

Live operation stability has its own balancing loop: every realm transition
invalidates controller identity; fresh discovery and boot validation prevent a
stale caller from dispatching into the wrong document.

## Forbidden Relations

- controller or Play -> raw Tuner execute;
- controller -> host process, window, filesystem, CLI, HTTP, or workflow;
- Play -> Tuner provider, controller router, or controller implementation;
- API plugin -> private service router or provider;
- provider -> product policy;
- app -> duplicated service semantics;
- service -> app construction or another service's private state;
- package -> runtime acquisition or host mutation;
- mature operation -> generated JavaScript implementation body;
- deleted or transitional source -> destination authority.

## Construction Gate

Before source migration resumes, the model packet must prove:

1. every baseline behavior has one owner and disposition;
2. every cross-owner edge has one relationship kind and direction;
3. the service dependency graph is acyclic;
4. controller realm, bootstrap, transport, and proof gaps are explicit;
5. every generic destination kind is constructible through the installed
   Habitat substrate, with only qualified Civ7 overlays layered above it;
6. no compatibility facade or alternate mature execution path survives.

## Falsifiers

Reopen the system topology if a live experiment disproves the controller realm
model, a selected owner requires reciprocal service calls, an app binding grows
independent lifecycle authority, or a claimed service/resource cannot state an
owned semantic transition or acquire/use/release obligation respectively.
