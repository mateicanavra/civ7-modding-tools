# Civ7 Capability Realization Topology

**Status:** Selected destination topology
**Date:** 2026-08-06

This comparison expands each plausible architecture far enough to expose its
product owners, execution realms, relationship directions, and compensating
layers. The selection follows the Product, System, Outcome, and Actor/Outcome
models. It does not preserve a branch merely because transition code exists.

## Alternative A: Host-Injected Control

```text
packages/
  civ7-direct-control/
    session/ runtime/ setup/ play/ live/

resources/
  civ7-tuner/providers/local-socket/
  window-capture/providers/macos-.../

services/
  civ7-control/modules/{app,game,map,ui}/
  civ7-play/modules/{attention,city,diplomacy,notifications,
                     progression,planning,turn,unit}/

apps/
  cli/runtime/{providers,control-client,play-client}/
  mapgen-studio/runtime/{providers,control-client,play-client}/
```

Mature operations are assembled as JavaScript on the host and sent through
Tuner for evaluation in App UI.

### Product Card

| Question | Answer |
| --- | --- |
| Actor outcome | Live control and Play remain available through existing host paths |
| Apparent benefit | Least immediate source movement; existing tests are close to the mechanism |
| Actual owner | Ambiguous between package, service, resource, and app |
| Hidden cost | Every operation duplicates Civ7 code as a string, crosses realms without a stable implementation identity, and keeps the mixed package alive |
| Falsifier | A deployable realm-local controller can own mature operations and Tuner can invoke a bounded global ingress |

### Disposition

Rejected. Official UIScript loading makes a realm-local controller a
falsifiable selected direction. Container 1 must still prove actual Tuner
ingress and contract round-trip before mature consumers move. Continuing to
send mature operation bodies is not the destination; raw execution survives
only as an explicit diagnostic escape hatch.

## Alternative B: Layer-Per-Noun Platform

```text
packages/
  civ7-tuner-protocol/
  civ7-game-api/

resources/
  civ7-live-connector/providers/civ7-tuner/
  desktop-app/providers/civ7-macos/
  catalog/providers/civ7-official-data/

services/
  civ7-control/modules/{session,app,game,map,ui}/
  civ7-live/modules/{readiness,observation,logs}/
  civ7-play/modules/{attention,city,diplomacy,progression,turn,unit}/
  civ7-data/modules/{resources,mods,logs}/
  civ7-mapgen/modules/{recipe,generation,projection,diagnostics}/

plugins/
  server/api/{civ7-live,civ7-data,civ7-play,civ7-hq}/
  async/workflows/{civ7-control,mapgen}/

apps/
  server/civ7-control-plane/
  cli/civ7/
  web/mapgen-studio/
```

Every conceptual layer receives its own container and most are projected over a
network API.

### Product Card

| Question | Answer |
| --- | --- |
| Actor outcome | A broad control plane appears complete on paper |
| Apparent benefit | Symmetric repository tree and many extension points |
| Actual owner | Several services only forward resources or other services |
| Hidden cost | Duplicate lifecycle, reciprocal clients, caller-less APIs, premature workflows, and loss of portable MapGen ownership |
| Falsifier | Each proposed service/API/workflow can name an independent actor, state or policy authority, caller, and lifecycle boundary |

### Disposition

Rejected. Most extra layers are not earned by current actors or behavior. They
increase state space and create new places to hide policy. A future component
may re-enter independently when its falsifier is satisfied.

## Alternative C: Realm-Local Controller Chain

**Selected.** The following shows the offline composition for `service@8`.
The [file-level plan](habitat-migration-design.md) lists further operations
to qualify. A bundle is not an installation or a live observation.

```text
packages/
  civ7-game-api/                     # generated official declarations
  civ7-controller-wire/         # data and validation, no host
  civ7-controller-link/         # typed calls over supplied execution
  civ7-map-policy/
  civ7-adapter/                 # headless execution; recorder for tests only
  civ7-mod-format/              # rendering without installation
  civ7-mod-install/             # planning and receipts
  mapgen-{config,core,diagnostics,metrics,viz}/
  mapgen-cartography/           # draw and inspect supplied hex fields
  mapgen-catalog/               # recipe entries, named choices and lazy loading
  mapgen-game/                  # shared map definition, registration, build and game entries
  map-realization/              # mapHosts and private programs for release, Save and Run
  orison-heartlands/            # definition, settings, recipe and forecast
  studio-run-workspace/
  swooper-physics/
    src/mod-definition.ts
    src/{domain,recipes,authoring,maps}/

resources/
  civ7-tuner/
    contract.ts
    providers/local-socket/
  window-capture/
    contract.ts
    providers/macos-screencapturekit/

services/                       # each has src/client.ts and src/service/
  civ7-controller/src/service/modules/{instance,shell,game}/
  civ7-play/src/service/modules/{attention,autoplay,city,map,notifications,planning,session,turn,unit}/
  civ7-operations/src/service/modules/{autoplay,operations,run-in-game,save-deploy,session,start}/

plugins/
  cli/topics/{data,docs,game,git-mod,mapgen}/
  server/internal/civ7-local/src/{api,client,actions,autoplay,game-action,reads,start,studio-host}.ts
  web/app/mapgen-studio/src/     # editor and preview worker

apps/
  civ7-api-materializer/
  civ7-controller-mod/
    src/{shell,game,bootstrap,entry,build}.ts
    test/runtime/realm.test.ts
  map-releases/
    src/products/releases.ts     # named releases and ordered pack members
    src/{build,deploy,install}.ts
  cli/
    src/runtime/adapters/
  mapgen-studio/                 # web entry and browser proofs
  civ7-daemon/
    src/runtime/{composition,observations}.ts
    src/runtime/adapters/
```

The topology is intentionally asymmetric. Official API knowledge is static;
Tuner is managed; controller semantics execute in Civ7; Play runs in a host
composition over typed calls to the game. MapGen remains portable. API
and workflow layers appear only where actors and lifetimes earn them.

### Package Cards

| Container | Authority | Producers | Consumers | Refusal |
| --- | --- | --- | --- | --- |
| `packages/civ7-game-api` | Generated state-scoped official API declarations and provenance | Exact official source/binary or controlled inventory-capture pipeline | Controller, qualified realizations, adapters, investigators | No handwritten wildcard, current-live claim, or cross-realm omnibus API |
| `packages/civ7-adapter` | MapGen engine contract, static metadata and headless simulation | MapGen maintainers | MapGen SDK and previews | No concrete Civ7 globals or test recorder in either runtime |
| `packages/civ7-mod-install` | Pure path grammar, supplied-tree validation, replacement plan, digest and receipt data | Generic mod tooling | Qualified app adapters | No filesystem discovery or mutation |
| `packages/mapgen-{config,core,diagnostics,metrics,viz}` | Configuration, authoring, deterministic execution and evidence | MapGen platform | Map products and tools | No native map writes or product selection |
| `packages/mapgen-catalog` | Compose public recipe entries and named choices | Authored packages | Editor, worker, CLI and qualified hosts | No copies of recipes, placement decisions or host defaults |
| `packages/mapgen-game` | Portable map binding, file-plan builder, compiler and native loader in separate entries | Map integration maintainers | Definitions, builds and map scripts | No catalog import, compiler or engine globals in the portable entry |
| `packages/mapgen-cartography` | Hex projection, drawing, symbols and picking | Cartography maintainers | Views supplying a canvas and cells | No recipe execution, draft state or forecast policy |
| `packages/orison-heartlands` | Model, controls, forecast, field projection and placement preferences | Heartlands authors | Catalog and release composition | No game globals, canvas or installer |
| `packages/swooper-physics` | Standard recipe, domains, presets, setup projection and authored evidence | Swooper authors | Catalog and release composition | No installation or concrete engine globals |
| `packages/map-realization` | Combine selected products, emitted programs and declared contributions in one file plan | Map definitions and build outputs | Release apps and daemon | No second catalog, recipe execution, installation or compiler at request time |

### Resource Cards

| Container | Authority | Consumer | Refusal |
| --- | --- | --- | --- |
| `resources/civ7-tuner` | Provider-neutral session contract and foreign-failure vocabulary | Qualified host apps through a selected provider | No concrete epoch/health ownership, Civ7 operation meaning, or actor policy |
| `local-socket` provider | Socket acquisition, framing, state discovery, concrete epoch/health/request-response facts, reset and release | Host apps under the Tuner contract | No semantic retry after indeterminate mutation |
| `resources/window-capture` | Provider-neutral selected-window contract and failure vocabulary | Qualified apps and explicit observation adapters | No Civ7-specific matching or concrete runtime fact ownership |

### Service Cards

| Service | Durable authority | Primary consumers | Non-owner boundary |
| --- | --- | --- | --- |
| Controller | Typed native observation/check/dispatch semantics in current Civ7 realm | Realm entry serving typed host calls for Play and qualified observations | No Tuner lifecycle, OS effects, actor policy, HTTP or CLI |
| Play | Situation, intent, policy, orchestration, reconciliation, effect-specific retry safety and next action | Operations for shared decisions, CLI for independent reads and Local API for reported seeds | No raw Tuner, private controller implementation, or provider state |
| Civ 7 Operations | Shared admission, phases, cancellation, durable receipts, recovery and reviewed re-entry | Civ 7 Local API | No portable config ownership, filesystem mechanics, or controller semantics |

### Plugin Cards

| Plugin | Authority | Realized by | Refusal |
| --- | --- | --- | --- |
| CLI topics | Commands, flags, help and presentation | CLI app | No provider acquisition or semantic implementation |
| Civ 7 Local API | First-party RPC, authentication and response projection | Civ 7 daemon | No authorization, run state or private service routers |
| Studio web | Authoring, preview, draft adoption and presentation | Studio web entry | No deployment or shared writer |

### App Cards

| App | Authority | Runtime composition | Refusal |
| --- | --- | --- | --- |
| Civ7 API materializer | Installed-root selection, exact staged evidence snapshot, provenance receipt, deterministic API projection and replacement | Identified Civ7 installation + pinned resource submodule + generated API destination | No public API authority, handwritten declarations, CLI presentation or reusable support owner without a second consumer |
| Controller mod app | Select shell and game UIScripts, bundle realm-local ingress and register one client per document | Controller service and official-source wire values | No gameplay policy, Tuner or proof of activation merely from building |
| `apps/map-releases` | Declare, stage and install each [independent release](habitat-migration-design.md#map-releases) | Swooper and Heartlands catalogs, explicit pack members, shared renderer and installer | No recipe defaults, Studio dependency or pack installation during named deployment |
| CLI app | oclif process, topic registration, provider selection, client binding, disposal | Tuner and Play for independent reads, Local API for shared work | No command implementation in app root |
| Civ 7 daemon | Provider selection, service composition, Local API mount, draft installation and disposal | Operations, Play and the temporary plan | No operation semantics or direct Play writer binding for the Local API |
| Studio entry | Web composition and asset delivery | Studio web plugin | No second daemon or registry |

## Runtime Flows

### Map composition

`@civ7/mapgen-catalog` composes the authors' lightweight `/catalog`
exports. Keep the authored packages independent. Neither Core nor
`@civ7/mapgen-game` imports the catalog.

For offline runs, load `@swooper/swooper-physics/map` or
`@civ7/orison-heartlands/study` on demand. The native Heartlands entry
uses `@civ7/orison-heartlands`. Both Heartlands entries bind the same
recipe. Only `/study` adds forecast and inspection views. Compare the
compiled plans for the same settings and setup to check parity.

```mermaid
flowchart TD
    Editor["Studio editor"] -->|Metadata| C["Map catalog"]
    Worker["Worker and CLI diagnostics"] -->|Select and load| C
    C --> S["Standard"]
    C --> H["Heartlands"]
    S --> M["Portable map definition"]
    H --> M
    M --> K["Core recipe binding"]
    S --> Build["Map realization"]
    H --> Build
    Choice["Release declaration"] -->|One catalog or selected members| Build
    Save["Daemon Save"] -->|Recipe members plus saved revision| Build
    Build -->|Selected programs and contributions| P["Registration builder"]
    P --> F["One complete mod plan"]
    classDef author fill:#234f82,color:#fff,stroke:#83b8f4
    classDef use fill:#19583f,color:#fff,stroke:#76cfac
    classDef plan fill:#754512,color:#fff,stroke:#efbb71
    class S,H,M,K author
    class C,Editor,Worker,Build,Choice,Save use
    class P,F plan
```

- **Discover.** `mapCatalog.get(recipeId)` requires a known recipe.
  `choice(mapId)` selects a named preset. Preserve the complete settings
  when importing a map. Never fall back to the first registered entry.
- **Edit.** Show the declared direct settings paths for the selected
  step. With no direct path, show the complete form. Only authored edits
  use defaults. Use `canonicalMapConfigDigest` from
  `@civ7/mapgen-catalog/digest` for the complete file identity.
- **Run.** Call `definition.select(envelope)`, then
  `selected.compile(facts)`. The Studio worker and CLI import
  `createMapHeadlessAdapter` through the catalog and pass it the same
  facts. Run the program with trace and facets. Derive
  inspection from its result and `program.plan.setup`. Keep the headless
  factory and inspection views out of native bundles. Both hosts follow
  the same [execution contract](SYSTEM-MODEL.md#mapgen-realization-chains).
- **Package.** [Map realization](../../../packages/map-realization/README.md)
  exposes `mapHosts` by recipe ID. Each host binds a project and a
  compatible draft registration. A pack uses `buildMapPackFilePlan`
  with members from those definitions. It adds no recipe host.
  Both paths supply selected products, emitted scripts and contributions
  to `@civ7/mapgen-game/registration`.
  Verify the complete file inventory before installation.

**Third recipe check.** Inject Windward through `createMapCatalog` in
tests. Keep it out of the shipping choices. With Large, seed 0 and
latitude bounds ±65°, switching west to east must leave the ridge intact
and change rain at row 30, columns 12 and 36, from `[28, 0]` to
`[0, 65]`. Require a completed trace even without visible layers. Reject
missing or invalid wind on import and a copied binding with a replacement
compiler, even if it returns the expected rain. A recipe-specific code
change to the editor, CLI or loader to pass this check breaks the contract.

### Controller Construction

```text
official source revision
  -> generated civ7-game-api
  -> controller TypeScript service
  -> Controller app realm entries and bundle
  -> separate installation and activation proof
  -> Civ7 shell/game loader
  -> versioned global ingress
```

### Host Invocation

```text
host app
  -> acquire Tuner
  -> discover App UI
  -> verify realm + controller boot
  -> deliver typed procedure envelope to the realm-local ingress
  -> prove ingress and actual controller contract round-trip
  -> select direct result or later correlated observation from live evidence
```

### Play

```text
independent read -> CLI -> Play client -> Play service -> typed call into the game
  -> native evidence -> Play reconciliation -> actor result
explicit seed read -> Studio -> authenticated Local API -> Play reader
  -> shared Controller link -> game settings -> labeled pair for copying
CLI or Studio autoplay -> Local API -> Operations -> Play with the controlling player
CLI session action -> Local API -> Civ 7 Operations
  -> authorized exact receipt? return it without a new game call
  -> new send: claim writer, recheck history, validate target and record possible dispatch
  -> Play client -> Play service -> Controller in the intended game
  -> native evidence -> Play reconciliation -> Operations records result or uncertainty
  -> release writer -> caller result
```

### Diagnostics

A research probe is not a product command. The raw `game:exec` path was
retired. Admit named, typed reads rather than arbitrary source execution.

## Relationship Proof

The Local API binds Civ 7 Operations for shared actions and the Play
reader for [one manual seed read](habitat-migration-design.md#manual-map-summary).
Only Operations binds the [selected Play writer procedures](habitat-migration-design.md#service-and-caller-contracts)
for session transitions and autoplay. Neither managed view exposes
`turn.request`. Both Play clients share the daemon's Controller link
and Tuner connection.

```text
civ7-play       -> civ7-controller
civ7-operations -> civ7-controller  (guarded shell Start via the opted-in local daemon)
civ7-operations -> civ7-play        (contested player actions)
```

The [system model](SYSTEM-MODEL.md#authority-direction) owns these edges.
Use the [migration packet](habitat-architecture.md#workspace-where-to-look)
for the current file destinations. Apps compose providers and services but
own no service semantics. Consumers use the service's public client without
binding a link. The mod app realizes the Controller router. The host link
transports that same contract without adding a second API.

## Conditional Extensions

| Candidate | Exact admission evidence |
| --- | --- |
| Standalone Play API | A browser or network agent needs a caller contract distinct from Studio and CLI |
| Aggregate Civ7 HQ API | One concrete operator client needs a curated cross-service control-plane surface |
| Durable MapGen workflow | A run must survive request/process loss with stable intent, idempotency and reconciliation |
| Desktop-application resource | Process/window control has a reusable managed acquire/use/release lifetime |
| Generic catalog resource | Multiple qualified consumers need managed roots and generic catalog operations |
| Tuner protocol package | A second independently released consumer needs pure framing outside the provider |

## Mandatory Deletions

- `packages/civ7-direct-control`;
- `Civ7ControlOrpcDirectControlFacade` and all facade-derived types;
- host-generated mature operation bodies;
- direct provider acquisition in services or ordinary commands;
- duplicated Studio live observations where an owner-issued fact exists;
- false plugin packages that own support or mutation logic;
- stale docs, tests, skills, and Habitat rules that teach the rejected host
  control model;
- any alternate mature controller path retained as compatibility.

## Selection Rationale

Alternative C is the only topology in which each product authority has one
execution environment and each cross-environment edge is explicit. It adds the
controller mod because the product requires a durable in-engine implementation,
while deleting more host machinery than it adds. It keeps transport behind typed operations
and reserves raw probes for separate research. The selection is
conditional on the Container 1 ping/identity experiment; failure reopens the
transport and realm model before any mature consumer migrates.

## Falsifiers

The selection reopens if the controller realm experiment fails, the bounded
transport must resend implementation bodies, the owner graph requires a
service cycle, or a selected component cannot state a unique actor outcome,
semantic authority, caller, or lifecycle.
