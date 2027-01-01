# Civ 7 on Habitat

Studio and the CLI share one local authority for operations. Editing and
preview stay local to the browser. Opening a project map reads the source
selected by the daemon. Saving it asks Civ 7 Operations to admit the change
and record the result. The CLI can inspect that same result without
starting Studio.

Read the three views together: [where code executes](#runtime-where-code-executes),
[who decides](#system-who-decides) and [where the code lives](#workspace-where-to-look).
For a change, follow the [request paths](#request-paths), [mod ownership](#game-mods)
and [file-level design](habitat-migration-design.md). The
[system model](SYSTEM-MODEL.md#authority-direction) defines the allowed
direction of service calls.

## Where the implementation stands

The [offline workflow](workspace-qualification.md#offline-map-authoring-on-main)
and the [local authoring loop](native-execution.md#the-local-authoring-loop)
use these owners. The [qualification record](workspace-qualification.md) separates an
installed file, a running Controller and a verified game load.

| User action | Executing owners | Limit |
| --- | --- | --- |
| Preview a map | The Studio worker and CLI diagnostics use the headless adapter and the same selected recipe. | A [static editor](workspace-qualification.md#studio-host-capabilities) needs neither a daemon nor a game. Matching outputs do not establish engine fidelity. |
| Open, Save and inspect | The Local API routes Open to host reads and Save to Operations. The daemon supplies storage and installation. The CLI reads operation history. | [Reload](workspace-qualification.md#reopening-a-draft-after-reload) can recover the draft from another tab. The [submitting tab](habitat-migration-design.md#lost-save-reply) checks its original request separately. |
| Read a running game | A host supplies Tuner. The Controller runs in Civ VII. Play interprets native facts for the caller. | The [map summary](#reading-a-map-before-taking-action) describes the current game. The [installed read](workspace-qualification.md#river-trial-in-the-installed-game) left launch attribution open. [CLI coverage](habitat-migration-design.md#cli-comparison) is narrower than before the host replacement. |
| Try an unsaved draft | [Local Studio](#run-in-game-delivery) submits one Start to Operations through the same Local API. | Ordinary Studio offers no Start. The default daemon refuses before writing. |

Keep [uncertain results](workspace-qualification.md#run-receipts-and-offline-replay) distinct
from confirmed effects. Do not reconstruct the retired display queue
workaround for [native visibility](native-execution.md#explore-remove-the-workaround-from-the-plan).

## Runtime: where code executes

```mermaid
flowchart TB
    subgraph Browser["Studio browser"]
        Studio["Editor and views"] --> Worker["Preview worker"]
    end
    CLI["Civ 7 CLI"] --> Local["Independent local work"]
    subgraph Host["Civ 7 daemon"]
        API["Civ 7 Local API"]
        API --> Ops["Civ 7 Operations"]
        Play["Play: autoplay"]
        API --> FilesRead["Project and setup files"]
        API --> Reads["Turn and autoplay watcher"]
        API -->|"Explicit seed request"| Summary["Play reader"]
        Ops --> Files["Deployment and records"]
        Ops -->|"Guarded Start in local authoring only"| Link["Typed game calls"]
        Ops -->|"Shared admission"| Play
        Play --> Link
        Reads --> Link
        Summary --> Link
        Link --> Tuner["Tuner socket provider"]
    end
    Studio -->|"Shared host only: same-origin RPC"| API
    CLI -->|"Shared target or request"| API
    Local -->|"Player query"| Reader["Play: independent reads"]
    Reader --> Read["CLI Tuner provider"]
    Local -->|"Other independent reads"| Read
    subgraph Civ["Civilization VII"]
        Entry["Versioned global entry"] --> Client["Controller client"]
        Client --> Native["Private router and native calls"]
    end
    Tuner -->|"Tuner protocol"| Entry
    Read -->|"Tuner protocol"| Entry
    classDef caller fill:#155942,color:#fff,stroke:#57c999
    classDef owner fill:#234f82,color:#fff,stroke:#83b8f4
    classDef game fill:#663d85,color:#fff,stroke:#cda0ef
    class Studio,Worker,CLI,Local,Reader,Read caller
    class API,Ops,Play,Reads,Summary,FilesRead,Files,Link,Tuner owner
    class Entry,Client,Native game
```

Arrows show calls, not imports. Both [Play selections](habitat-migration-design.md#service-and-caller-contracts)
use one implementation. Only live operations need the game. The
CLI may select the same provider for independent reads in its own process;
it does not borrow the daemon's socket. The daemon
can start headless. Do not add a second Studio server, a network hop for
pure work, or a background game connection at startup. Split the daemon
only if an independently deployed or separately trusted workload requires
it, not because a second client appears.

## System: who decides

```mermaid
flowchart TB
    UI["Studio web plugin"] --> API["Local API plugin"]
    Topic["CLI topics"] --> API
    Topic -->|"Independent reads"| P["Play service"]
    API -->|"Shared actions"| R["Civ 7 Operations"]
    API -->|"Project snapshots"| H["Host effects"]
    API -->|"Authorized reads via host"| C["Controller service"]
    API -->|"Read both seeds on request"| P
    R -->|"Guarded Start in local authoring only"| C
    R -->|"Player decision"| P
    P -->|"Native reads and actions"| C
    R -->|"Admitted effects"| H
    C --> Engine["Civ 7 native API"]
    classDef projection fill:#155942,color:#fff,stroke:#57c999
    classDef domain fill:#234f82,color:#fff,stroke:#83b8f4
    classDef external fill:#754810,color:#fff,stroke:#edbd6c
    class UI,Topic,API projection
    class R,P,C domain
    class H,Engine external
```

| Owner | Responsibility |
| --- | --- |
| Studio web plugin | Editing, selection, draft history, preview, presentation, input feedback and reconnecting to a particular request. No privileged effects or operation registry. |
| CLI topics | Flags, human and JSON output, exit codes. Offline and independent work stays local. A local service instance cannot authorize work owned by another process. |
| Civ 7 Local API | Internal oRPC projection mounted once at `/rpc`. Authenticate the caller at trusted ingress, pass verified identity and target to services, translate results and stream updates. Never infer permission from the caller, path or UI. |
| Civ 7 Operations | One service instance handles Save, deploy, Run, cancellation, retention, installed Start, session actions and autoplay. Authorize and admit against the actual targets, own the request through completion. No duplicate CLI or Studio registry. |
| Play | Authorize player decisions, not renderer behavior. Use an in-process client where no shared operation is involved. A contested action enters through shared operations, not a second independent Play send. |
| Controller | A Habitat service, built here and deployed into Civ VII. The mod installs its local oRPC client behind the game global. Validate and invoke a specific native operation. No socket, authoring, workflow or host copy of the game router. |

The shared writer protects operations, not game rules. A shared request
that needs a player decision goes from the operations service to Play.
It does not call the native action again after Play has sent it. Controller
checks native legality; it does not own filesystem deployment. The daemon
assembles services and supplies their dependencies. Its existence is not
authorization. Deny a forbidden operation through **both** RPC and an
in-process service call before any side effect. A request from another
actor must not grant access to someone else's result or cancellation.

## Workspace: where to look

```mermaid
flowchart TD
    Apps["apps: compose and deploy"] --> Plugins["plugins: present capabilities"]
    Apps --> Services["services: authorize and execute"]
    Plugins -->|"Public clients"| Services
    Apps --> Providers["providers: concrete I/O"]
    Providers --> Resources["resources: contracts"]
    Services -->|"Declared dependencies"| Resources
    Services --> Packages["packages: shared code and types"]
    Plugins --> Packages
    classDef host fill:#244e83,color:#fff,stroke:#82bafa
    classDef logic fill:#216044,color:#fff,stroke:#62cb95
    classDef boundary fill:#784b0c,color:#fff,stroke:#efbd51
    class Apps,Plugins host
    class Services,Packages logic
    class Providers,Resources boundary
```

These are dependency roles, not a requirement that every service take a
resource. The host supplies the game capability; Play never opens Tuner.

The tree shows target responsibilities. One [map releases app](habitat-migration-design.md#map-releases)
serves independent products, including packs that span recipes.
Verify installed [game integration](#game-mods) separately. Other proposed apps still need qualification.

```text
apps/
  civ7-api-materializer/         Extract official sources and command evidence
  civ7-daemon/                   Local process, profiles, adapters, RPC mount
  cli/                           Command host and local composition
  mapgen-studio/                 Composition entry only: mount, assets, process selection
  civ7-controller-mod/           Bundle, install and prove realm activation
  dacia-civ-mod/                 Private Dacia selection, assembly and release
  map-releases/                  Standalone catalogs, optional packs and comparison build
plugins/
  server/internal/civ7-local/    First-party API and its typed client
  web/app/mapgen-studio/         Editor, views, events, worker integration
  cli/topics/                    Commands, not another operation engine
services/
  civ7-controller/              In-game implementation and public client
  civ7-play/                    Player-facing decisions
  civ7-operations/              Shared operation authority
resources/
  civ7-tuner/                   Contract and local-socket provider
  window-capture/               Contract and macOS capture provider
packages/
  civ7-game-api, civ7-map-policy      Generated game knowledge and map policy
  civ7-controller-wire           Closed transport values for the mod and host
  civ7-controller-link           Typed host calls over a supplied executor
  config                        Resource profile calculation over supplied JSONC
  civ7-xml-graph                Ordered XML layers, graph and source manifest
  civ7-map-policy-tools         Private generation and freshness checks
  civ7-adapter                  Adapter contract and headless execution
  mapgen-core, mapgen-viz        Generation and trace projection
  mapgen-diagnostics, mapgen-metrics   Offline diagnostics and measures
  swooper-physics/               Standard and maps (package@2)
  orison-heartlands/             Heartlands model, placement and forecast
  mapgen-catalog/                Metadata, admission and lazy offline loading
  mapgen-game/                   Map binding, registration, compiler and game loader
  map-realization/               Host plans and private map programs (package@3)
  mapgen-config                 JSON envelope, portable snapshot and serialization
  mapgen-studio-ui              Reusable presentation
  studio-run-workspace          Portable run inputs, manifests and digests
  civ7-mod-format               Civ-owned manifest and payload rendering
  civ7-mod-install              Installation plans and receipts
```

The materializer generates `@civ7/game-api` in `packages/civ7-game-api`.
These declarations document game surfaces; the Local API serves RPC requests. Only
verified signatures for the intended realm can feed the Controller. See
[engine command evidence](native-execution.md#engine-commands-from-official-files-to-typed-calls).

The names distinguish a **process** (daemon), an **interface** (Local API),
a **native service** (Controller) and a **transport resource** (Tuner).
The app identity and the existing public route names can change separately.

## Request paths

**Deployment boundary.** Keep the preview worker in the React build and
the Local API in a separate RPC plugin. Resolve assets and RPC before
client routes. A missing worker or RPC path must not return the app
shell. Preserve streaming and cancellation. Serving the editor does
not grant access to a local machine or prove a daemon is running.

### Studio execution

```mermaid
flowchart LR
    E["Composition entry"] --> W["Studio web plugin"]
    W --> D["Editor and offline draft"]
    D -->|"Start or cancel"| P["Dedicated preview worker"]
    P -->|"Progress and transferred layers"| D
    P --> R["Headless adapter and recipe program"]
    B["Selected recipe"] -->|"Load for preview"| R
    B -->|"Core at build time"| G["Bundled Pipeline data"]
    D -->|"First Pipeline view"| G
    D -->|"Shared host only"| C["Studio RPC client"]
    C -->|"/rpc"| A["Civ 7 Local API"]
    A -->|"Open"| H["Host reads"]
    H -->|"Read snapshot"| F["Configured map sources"]
    A -->|"Save"| S["Civ 7 Operations"]
    S -->|"Guarded write via daemon"| F
    S -->|"Install via daemon"| I["Mods directory"]
    classDef local fill:#155b46,color:#fff,stroke:#62ce9e
    classDef host fill:#234f82,color:#fff,stroke:#83b8f4
    class W,D,P,R,B,G local
    class C local
    class A,H,F,S,I host
```

The React application lives in `plugins/web/app/mapgen-studio`, not in
the Studio entry point. The entry chooses hosts and mounts. The same web
build works as static files or on the [shared local listener](habitat-migration-design.md#one-listener-for-local-studio).
Only a host serving the Local API advertises shared operations. A temporarily unavailable
daemon is not a reason to switch a shared session to static mode. The web plugin
owns route and view state, storage recovery, query integration and the worker
lifetime. A worker needs a separate TypeScript program and browser proof,
not an independent deployment. Reconsider if a second product must select,
version or run it independently.

Pipeline describes the bundled recipe. Each author supplies a graph
built from that recipe's dependencies. Studio
[loads only the graph data](workspace-qualification.md#bundled-pipeline)
and checks the selected recipe identity. A missing or mismatched graph is a
local view error, not a reason to contact the host or discard the draft.
See [execution proof](KIND-LAW-MATRIX.md#web-projection-authority) and the [oRPC MessagePort adapter](https://orpc.dev/docs/adapters/message-port).

| Boundary | What to check |
| --- | --- |
| Browser storage and imported files | Check unknown bytes before restoring a local draft. Retain immediate editing feedback offline. |
| Preview worker | Check the selected recipe before compilation. No DOM, host I/O, RPC or real game adapter. Preserve layer bytes, ordering, cancellation and generation identity. |
| Local API and service | Validate wire input and output at the mounted procedure. The service authorizes and admits operations regardless of the caller. The browser takes a detached submission snapshot, not a second vote on permission. |

A preview reports which engine effects the headless adapter could not
perform. Pass that list through the worker result with its generation.
Show only the current result's limits, never a prior run's. CLI diagnostics
use the same evidence. The planner can read simulated elevation, but only
native elevation qualifies the game side of an exact wonder comparison.
River mismatch measurements must survive with no logging sink.

The worker and CLI use the catalog's `createMapHeadlessAdapter(facts)`.
Only tests import the recorder from `@civ7/adapter/testing`. Both reuse
the same deterministic map state.
Check what the production worker bundles and what a cold CLI process loads
separately. A browser build can discard an unused export that an unbundled
CLI still imports. Exercise a real recording through the test entry as the
positive control. See the [workspace comparison](workspace-qualification.md#node-26-replacement).

Use [oRPC query options](https://orpc.dev/docs/integrations/tanstack-query)
for cached service reads. A browser router can preload the same query when
a URL identifies a resource. The [React Router adapter](https://orpc.dev/docs/adapters/react-router)
mounts a handler inside a full-stack route; Studio already has a daemon mount.
Do not create another one to support navigation. Map and Pipeline currently
switch views of one draft. If deep links need stable resource identifiers,
use a [client router](https://reactrouter.com/start/modes) and reuse the same
query options from loaders and components. No server framework is required.
A local oRPC router client makes sense when several consumers need a real
local service. It is unnecessary for component state and one-way projections.

For preview keep a single typed native message channel. On oRPC 1.14.6 and
2.0.0-beta.54 a nested layer buffer became an empty object under default
MessagePort encoding, both as a reply and within an ordered stream.
Selective `experimental_transfer` preserved the bytes and detached the
sender, as native transfer already does. A future switch must also show
why adapting synchronous layer emission to an iterator is worth it.

### Offline engine evidence

```mermaid
flowchart LR
    A["Selected recipe"] --> B["MapGen Core: execution"]
    B --> C{"Host supplies adapter"}
    C --> H["Headless simulation"]
    C --> G["Game adapter"]
    C --> T["Test instrumentation"]
    H --> W["Studio worker"]
    H --> D["CLI dump and studies"]
    G --> N["Civ VII"]
    T --> X["Focused tests only"]
    classDef sim fill:#244e83,color:#fff,stroke:#82bafa
    classDef native fill:#216044,color:#fff,stroke:#62cb95
    classDef test fill:#784b0c,color:#fff,stroke:#efbd51
    class H,W,D sim
    class G,N native
    class T,X test
```

The arrows describe execution, not imports. Pass a fresh adapter per run.
Unsupported native effects belong in the evidence for that run. A missing
read that affects a decision cannot become zero. Test spies, injected
outcomes and call histories stay out of the worker and CLI. Comparing the
two hosts checks propagation and restoration, not the native result.

### Live game demand

Opening the Game panel is not a request to contact the game. The editor
can recover a Save or check a previous Start by request ID without a live
connection. **Connect to live game** starts turn observations. Reading
seeds needs a separate click.

```mermaid
flowchart TD
    Edit["Edit or preview a draft"] -->|Check attempt| Read["Read by request ID"]
    Read --> History["What happened to this request"]
    Watch["Connect to live game"] --> Poll["One shared daemon watcher"]
    Poll -->|Read succeeds| Fresh["Current turn, target and autoplay"]
    Fresh -->|Author requests seeds| Pair["One Play summary for this game"]
    Pair -->|Complete matching reply| Copy["Show both seeds and allow local copy"]
    Pair -->|Incomplete reply or changed target| Reject["Withhold the pair"]
    Poll -->|Read fails| Lost["Clear the old turn and show unavailable"]
    Poll -->|Last viewer leaves| Stop["Stop polling and discard late results"]
    API["Play without a launch adapter"] --> Refuse["Refuse before writing"]
    Edit -->|Explicit local Play| Attempt["Operations checks this attempt"]
    classDef live fill:#234f82,color:#fff,stroke:#83b8f4
    classDef passive fill:#19583f,color:#fff,stroke:#76cfac
    class Watch,Poll,Fresh,Lost,Stop,Attempt,Pair,Reject live
    class Edit,Read,History,Copy passive
```

Closing the panel does not disconnect. Each tab opts in separately and
waits for a fresh [observation](../../../apps/civ7-daemon/src/runtime/observations.ts).
Disconnecting clears actions tied to that observation. Play can still
request a fresh check of the main menu. The daemon owns the shared Tuner
session.

Prove idle startup, health, reconnect, diagnostics and Pipeline cause zero
game reads over two poll intervals. Two watchers share one cadence; the
last release stops it even during a pending read. When
[the daemon](../../../apps/civ7-daemon/src/runtime/composition.ts) binds no Start adapter,
`startRun` in Civ 7 Operations returns `dependency-unavailable` before a
write. A live snapshot cannot identify which save was loaded. In the
[desktop check](#run-in-game-delivery), disconnect the browser and check
that the daemon retains the admitted attempt without sending it again.

Keep the attempt, draft and current view separate. For example, the
author can see turn 41 and edit the game seed from 123 to 789. The
receipt still describes the attempt with 123. If the game returns to
the shell and the next read fails, clear turn 41, not the edit or the
receipt. A turn update has no setup snapshot, seed or map identity.
It cannot supply a setup suggestion or verify which draft loaded.

**Inspect seeds after Restart.** The [manual map summary](habitat-migration-design.md#manual-map-summary)
belongs to Play. Show both signed seeds together with the returned turn
and observation time. Copying them makes no game call and changes no draft.
A [named catalog map](../../../packages/map-realization/README.md#when-to-restart-standard-in-civ-or-return-to-studio)
uses Civ's map and game seeds. A Studio draft embeds its map seed but
still reads Civ's game seed. On [native Restart](native-execution.md#the-local-authoring-loop)
the draft reused its embedded map seed even as both displayed values changed.
Keep this read separate from turn polling, automatic setup changes and
the evidence for an accepted Start.

A game poll can reach the shell while the author returns to setup.
For an opposite-realm discovery ping, the
[Controller](../../../apps/civ7-controller-mod/src/completion.ts) replies
`unavailable` without issuing a ticket or identifying a new target.
That ends the read. It does not invalidate a separate setup operation
on the same connection. If the connection itself changes after inspection,
the old inspection cannot authorize setup writes. Neither outcome tells
the editor that setup is ready.

In [the ordinary Studio build](workspace-qualification.md#studio-controls-at-fb78ad066)
the footer **Run** starts the offline worker. The Game bar can show a
previous run, including its diagnostics, but offers no launch or retry,
even while connected. Reading status must never require starting a run.

### Reading a map before taking action

A script path answers “Which map is configured?” To decide whether a
specific launch produced the world, [follow the original request](native-execution.md#which-launch-produced-this-map).
Reloading a turn-one save can reproduce the path, both seeds and turn.

**Independent CLI read.** The [CLI host](../../../apps/cli/src/runtime/adapters/play.ts)
checks for an active game and observes the local player on the same
Controller boot and connection epoch. Play requests one
[map summary](habitat-migration-design.md#manual-map-summary) for that
viewer. For Studio, the daemon projects only the seed pair, turn,
observation time and target through `control.reportedSeeds`.

| Evidence | What the caller can report |
| --- | --- |
| Tuner lists App UI but the game ping fails | No verified game target. The loading phase is unknown. |
| Active game but the [action panel](../../../apps/civ7-controller-mod/src/bootstrap.ts) is absent | The [turn check](../../../services/civ7-controller/src/service/modules/game/model/policy/native.ts) cannot establish the viewer. Stop before the summary. |
| Confirmed CLI summary | Report the configured script, signed seeds, grid dimensions, turn and observed loading state together. Only `GameStarted` reports a started game. |

Treat `WaitingForUIReady` and `WaitingToStart` as distinct observations.
The Controller can boot before loading finishes. Civ can also acknowledge
readiness automatically. If operators need the phase before a viewer
exists, add a matched Controller read limited to lifecycle facts. Keep
Play's viewer checks intact.

**Check both ends.** A [ping](../../../packages/civ7-controller-wire/src/ping.ts)
can succeed across builds whose [summary shapes](../../../packages/civ7-controller-wire/src/values.ts)
differ. Test the emitted Controller with each host. On the same target,
substitute a reply missing the script or loading state. Both readers
must withhold the summary, including both seeds.

**Shared actions.** Use the [shared writer](#which-work-needs-a-writer)
through the daemon's Local API. The daemon must verify its own target.
An epoch from the CLI's independent connection cannot authorize a write.

| Request | Who decides and acts |
| --- | --- |
| Start an installed map with two seeds | Operations verifies the installed files while holding the writer. Controller checks shell eligibility, applies setup, verifies the selection and seeds, then attempts Host once. Preserve Studio's separate temporary slot and checks. |
| Begin | Play checks intent and eligibility on a fresh game target. Controller requires a loaded game in `WaitingForUIReady` and evidence that Civ expects manual confirmation. |
| Restart | Play checks the current game and player. Controller rechecks native restrictions and requests Restart once, without seed arguments. |
| Return to Menu | Operations checks the reviewed player and turn. Play verifies eligibility. Controller rechecks the session before requesting exit. Observe menu arrival separately. |

Each action needs its own admission. Never chain Begin to Host or a
loading observation. If a reply disappears after possible dispatch,
reconcile the [original request in Operations](habitat-migration-design.md#service-and-caller-contracts).
A fresh summary can describe the replacement game while the earlier
action remains uncertain.

### What a HyperDX trace can tell us

The daemon can export traces through Habitat's process
provider to a trusted local OTLP collector. For a slow Local API read,
[find the stored trace](habitat-migration-design.md#trace-a-local-api-read)
and compare time inside Civ 7 Operations with the enclosing server span.
If both are short, inspect the caller and transport separately.

| Call | Execution path | Where the evidence ends |
| --- | --- | --- |
| `civ7 game operations current --json` | CLI → HTTP `/rpc` → Local API → Civ 7 Operations | The spans measure the daemon handler and service call. Measure the full round trip at the caller. This read needs no game. |
| Studio checks a Save | Editor → same-origin `/rpc` → Local API → Civ 7 Operations | The trace identifies the daemon serving the read. A replacement can return the original issuer's receipt. Match it to the exact submission. |
| [Studio tries a draft in isolation](habitat-migration-design.md#what-a-run-can-report) | Local API → Operations → Controller link → simulated shell | The writer can outlive the HTTP reply. Follow the original Start trace through setup and the host exchange. A later status read is a different request. Neither identifies the loaded world. |
| [Studio reads autoplay status once](habitat-migration-design.md#trace-one-studio-game-read) | Editor → same-origin `/rpc` → Local API → Operations → Play | Operations identifies the player through the daemon's Controller link. Play reads again through the same link for the answer. Host timing ends at reply validation. |
| `civ7 game map grid` | CLI → Play → typed Controller link → Tuner → game document | This read bypasses the daemon. Check the reply against the connection epoch, realm, boot, viewer and bounds. A match cannot identify the loaded map or Controller build. |

The Tuner exchange includes the wait for a game reply. It cannot separate
socket latency from time spent in Civ VII. Keep the game document free of
exporters. A matched response can still fail Play's player check.

The [live Studio read](workspace-qualification.md#one-live-studio-read-at-72fa6fe58)
used the earlier preview proxy. The trace started in the daemon. Dashed
arrows below show traffic outside that recorded span tree.

```mermaid
flowchart LR
  browser["Studio browser"] -. "same-origin RPC" .-> proxy["Host proxy"]
  proxy -. "authenticated HTTP" .-> api
  subgraph host["Daemon waterfall"]
    api["Local API handler"] --> ops["Operations"]
    ops --> binding["Ping and identify player"]
    ops --> play["Play"]
    play --> status["Read activity"]
    binding --> link["Controller exchanges"]
    status --> link
    link --> transport["Tuner submit and collect"]
  end
  transport -. "game protocol" .-> game["Controller in Civ VII"]
```

Keep tracing optional. A successful handler can return a refusal. A
missing span can mean export failed after dispatch. Neither signal
authorizes a retry. Use [operation recovery](habitat-migration-design.md#lost-save-reply)
for writes and [independent game evidence](native-execution.md#which-launch-produced-this-map)
for launch attribution.

### Failure ownership

A service owns its expected failures. Put a module's errors in
`src/service/modules/<module>/model/errors/`.
Use `src/service/model/errors/` for failures shared across the service.
Handle them in [Effect's typed error channel](https://effect.website/docs/v4/error-management/expected-errors).
Only errors a remote caller can act on belong in the oRPC contract. Keep
private causes, paths and diagnostics on the host. A browser must not
interpret an exception message as a failure code.

**There is no Studio server in the target.** Removing the web interface must
leave the CLI able to inspect or cancel the same operation. Civ 7 Operations
owns that decision. The Civ 7 daemon hosts it. The Civ 7 Local API plugin
exposes the service's public failures to both clients. The plugin may set
HTTP statuses; it does not classify a Tuner failure or authorize a retry.

Studio consumes the projected [oRPC 2 client](https://orpc.dev/docs/client/error-handling).
Use `safe(call)` and narrow `definedError`. An Effect client can use
[`createEffectClient` and code-specific recovery](https://orpc.dev/docs/integrations/effect)
where a caller already runs an Effect program. A React component does not
need that runtime just to distinguish a refusal from a lost reply.

Setup reads keep only the declared observation time and
choose local copy. Abort and stale-response guards stay with the request.
A browser-only failure, such as an unreadable draft, belongs beside its
feature under `src/features/<feature>/`. Split out `errors.ts` there only
if several handlers need the same local decision. Do not project server
errors into a parallel web hierarchy.

A declared code identifies a kind of error, not the outcome of a write.
For example, `RUN_IN_GAME_BLOCKED` means the owner refused the launch.
`RUN_IN_GAME_FAILED` does not establish that nothing happened.
An undeclared defect is not a service refusal either. Surface uncertainty,
keep any authoritative event, and do not resubmit the launch.

For autoplay, return typed dispatch evidence. A busy writer rejects a **new**
request with `active-operation-conflict` and `not-dispatched`. It cannot turn
a previous possible send into a refusal. A connection lost after
a possible effect means `uncertain`. Never classify an exception by
matching its message. The absence of a response is not a refusal.

**Save illustrates the distinction.** A local spinner is not a daemon
receipt. One submission has one request ID. A refusal ends local waiting;
a lost reply cannot prove that the write failed.

```mermaid
flowchart LR
    Send["Record request in tab, then submit once"] --> Pending["Studio: submitting"]
    Pending -->|Refused before write| Refused["Keep draft"]
    Pending -->|Lost reply or reload| Unknown["Outcome unknown"]
    Pending -->|Receipt| Active["Daemon: queued or running"]
    Unknown -->|Exact match still active| Active
    Unknown -->|Retained result| Result["Terminal receipt"]
    Pending -->|Fast completion| Result
    Active --> Result
    Result -->|Reloaded tab| Review["Review submitted map separately"]
    Result -->|Original document and both steps confirmed| Saved["Update baseline once, keep edits"]
    Result -->|Either step unconfirmed| Refused
    Review -->|Keep draft| Copy["Save As only"]
    Review -->|Open project map| Open["Use the confirmed opening copy"]
    classDef local fill:#234f82,color:#fff,stroke:#83b8f4
    classDef owner fill:#19583f,color:#fff,stroke:#76cfac
    classDef caution fill:#754512,color:#fff,stroke:#efbb71
    class Pending,Send,Saved,Open local
    class Active,Result owner
    class Unknown,Refused,Review,Copy caution
```

Treat events as invalidations. Across a restart match the original request ID,
actor, endpoint, installation, source and submitted payload through
`saveDeploy.status`. A new daemon ID alone does not invalidate the receipt. A newer active operation may be visible while a retained receipt
settles the original Save. Never replay a mutation, move a phase backwards,
or discard newer edits. Timing out releases only the local wait; it cannot
cancel the operation or erase an acknowledged queue entry.

An explicit refusal before the write ends that attempt. A confirmed
write alone may have been rolled back. When both steps
are confirmed, a later cleanup failure changes the message, not the saved
baseline. On orderly shutdown, stop admission, let an in-flight write or
copy settle under the existing lease, then finish cleanup and release the
lease. A killed process cannot supply this guarantee.

### Which work needs a writer?

Reading a receipt and [checking the installed catalog](#checking-the-installed-catalog)
require no writer. Installing files requires one. Operations coordinates
write admission and request history so both agree. The diagram follows
submissions that can change files or issue game commands.

```mermaid
flowchart TD
    Request["Authenticate, authorize and identify the request"] --> Prior{"Known submission?"}
    Prior -->|Same actor, target and payload| Read["Return recorded evidence"]
    Prior -->|Different submission using that ID| Refuse["Refuse without a new effect"]
    Prior -->|Not found| Claim["Try the shared writer; never queue"]
    Claim -->|Busy| Refuse
    Claim -->|Held| Check["Recheck history under exclusion"]
    Check -->|Found| Read
    Check -->|New map write| Install["Bind the physical installation"]
    Check -->|New game command| Play["Check target, review and Play settings"]
    Play -->|Invalid| Refuse
    Play -->|Accepted input| Admit["Record admission before the effect"]
    Install --> Admit
    Admit --> Settle["Settle or retain uncertainty; clean up"]
    classDef input fill:#155942,color:#fff,stroke:#57c999
    classDef action fill:#234f82,color:#fff,stroke:#83b8f4
    classDef caution fill:#784b0c,color:#fff,stroke:#efbd51
    class Request,Read input
    class Claim,Check,Install,Play,Admit,Settle action
    class Prior,Refuse caution
```

Release every acquired claim on exit, last acquired first. A standalone
installer holds only the destination. It must not prevent the operator
from stopping autoplay. A Save or Run in the daemon **does** exclude a new
game command, even during cancellation and cleanup. Another daemon with
the same game and a different Mods path must not bypass that decision.
A game-only host needs no Mods tree. A missing installation must refuse
file work, never select a different profile.

A matching autoplay receipt belongs to an actor, game endpoint, action,
request ID and submitted values. Changing the Mods path does not change
that identity. For Save, installation and source also matter. If storage
is unreadable, return a declared record error and keep the caller's
pending request ID. This is different from a retrieved receipt that
proves an uncertain dispatch. Repairing access must recover the same
result, not dispatch again.

### Who can act?

The Local API authenticates the caller. Daemon composition binds the
operator's permissions independently of the current player. An observation
answers **which player and which game**, never **may this caller act**.
The observer needs only identity and autoplay reads. An unassigned player
is not a grant, nor sufficient reason to discard an existing Stop request.

| Same observed game | Decision | Evidence |
| --- | --- | --- |
| Read-only caller | May read within its scope; refuse Start. | No admission, consumed review or native change. |
| Authorized caller, invalid settings | Use Play's bound settings check. | No admission or native change. Checking cannot authorize execution. |
| Authorized caller, new Start | Operations records admission; Play rechecks live conditions and acts. | At most one activation. Keep partial setter evidence if a later step fails. |
| Original caller, lost Stop reply | Match the submitted request against durable history. | Even after restart with game and Mods unavailable, return that evidence without another send. |

**Why not a host Controller?** Files and Tuner have independent lifetimes.
Save needs no game. Stop needs no installer. What they share is a decision
about admitting the next conflicting change and recovering the last one.
That belongs to Civ 7 Operations. Only introduce a host session service if
another workflow needs an independent lifecycle, such as maintaining a
game identity across document replacement. A second adapter for two
resources does not establish that need.

### Repeating a start

A receipt answers *what did we admit?* Live status answers *what is the
game doing now?* A one-turn action can finish while its reply is in
flight. A fresh request ID, inactive game or restarted client cannot settle
the earlier outcome. The daemon authenticates one local operator. Read
that operator's history for the configured game endpoint without opening
Tuner. Changing source, Mods directory or game document is not a reset.

```mermaid
flowchart TD
    A["Start A admitted"] --> Lost["HTTP reply lost"]
    Lost --> Read["Read A's receipt, no game call"]
    Read --> Review["Operator reviews A at revision 1"]
    Review --> B["New decision B admitted"]
    B -->|Refused before dispatch| Keep["A remains relevant, revision 2"]
    B -->|May have acted| Replace["B is now the relevant start"]
    Keep -->|Stale revision 1| Refuse["Refuse without dispatch"]
    Keep -->|Explicit decision at revision 2| Retry["Check current authority and settings"]
    classDef prior fill:#244e83,color:#fff,stroke:#82bafa
    classDef caution fill:#784b0c,color:#fff,stroke:#efbd51
    classDef next fill:#19583f,color:#fff,stroke:#76cfac
    class A,Read,Review,B prior
    class Lost,Keep,Refuse caution
    class Replace,Retry next
```

Only the service consumes a reviewed decision. Check the request ID and
revision together under exclusive admission. Do not fetch and echo the
latest revision automatically. An old receipt never carries permission to
supersede a newer outcome. A refusal *before admission* consumes nothing.
A refusal *after admission* changes the revision even when no native setter ran.
Keep status and stop independent of a new-start decision.

The Game bar presents two distinct facts: what a previous request did,
and which game the operator sees now. A receipt is not a live observation.
A watcher uses native autoplay evidence, which stays available when the
turn panel disappears. Studio sends the observed daemon instance, realm,
document boot and connection epoch with a write. Check the same target
under the writer claim before recording a new decision. A mismatch must
not consume the review. Play and the in-game entry still check the selected
player and destination at dispatch. A one-shot CLI request that did not
observe a prior target binds at admission; it cannot bypass receipt review.

While playing, the local player can be the observer. Preserve the original
controller on the same game document. Play must check the active game's
actual return player independently of any requested change. Never carry a
previous player's authority to another document. A document boot is not
proof of a loaded save. Use native autoplay state, not action-panel readiness,
for this decision. See [one headless daemon](https://linear.app/mateic/document/one-headless-civ-vii-daemon-for-studio-and-the-cli-aa303a48e15f).

## Game mods

**A mod extends Civ VII. An app assembles it.** The unit the game loads is
a manifest identity, its dependencies and a tree of files. One manifest
can combine several contributions through conditional action groups in the
shell, the game, or both. A script is optional. Count separately loaded mod
identities, not action groups, npm packages, services or JavaScript entries.

### What the author owns

**A map is authored against MapGen, not against the Civ loader.** A MapGen
authoring plugin is a product with a public recipe and its proofs. It need
not start a process, load a game or produce a mod. This role uses the existing
Habitat package blueprint.

The [release app](KIND-LAW-MATRIX.md#mod-realization-project) selects
complete configurations and their required contributions. Standard and Heartlands each declare their own
membership, config rules, setup needs and placement order. Neither imports
the other. Standard supplies the hazards and localization that belong in
its release. Heartlands can ship without Swooper, Studio or Controller.

The catalog lets an editor inspect presets without loading either recipe.
The worker and CLI load the selected definition on demand. The separate
[map renderer](../../../packages/map-realization/README.md) binds each
definition to its emitted game program. The map releases app and daemon use
the renderer's complete plans and own the writes. `@civ7/mod-format`
renders manifests and English text and checks references against supplied
paths. A file can serve both shell and game.

| Concern | Authored responsibility | Keep out |
| --- | --- | --- |
| Map | Recipe, settings, membership, setup projection and contributions | Concrete engine globals, installer, daemon |
| Civilization | Content, assets, localization, units, unlocks and their required contributions | Map recipe, mandatory script or process |
| Controller | Native service operations; release app supplies realm entries and registration | Host transport or Play policy in the mod |

Do not derive an authoring kind from each row. Dacia needs content and
unlock validation, not MapGen. A UI script needs realm-specific activation
proof, not necessarily a UI authoring SDK. Start with a release-local
selection for a single consumer. Add a distinct public authoring contract
when there are independent authors or consumers with shared invariants.

### Map authoring contract

Name reusable tools for Civ 7 and authored products for their author.
Core executes a supplied recipe and exposes metric and visualization
types. Config carries a recipe-independent envelope. Diagnostics reads supplied evidence,
and Studio UI presents it. None chooses a map.

| Consumer needs | Public package |
| --- | --- |
| Author, compile and execute recipes | `@civ7/mapgen-core` |
| Read and serialize a configuration | `@civ7/mapgen-config` |
| Discover presets and load the selected definition | `@civ7/mapgen-catalog` |
| Bind a product, register files and run native hooks | `@civ7/mapgen-game`, `/registration` and `/loader` |
| Render project and draft file plans | `@civ7/map-realization` |
| Measure a run and describe a visualization | `@civ7/mapgen-metrics`, `@civ7/mapgen-viz` |
| Inspect recorded runs and compare layers | `@civ7/mapgen-diagnostics` |
| Display the editor and inspection controls | `@civ7/mapgen-studio-ui` |

Use the same physical Core for a recipe and the host executing it.
The setup admitted by Core carries object identity. Copying its fields or
admitting the same values a second time cannot recreate that identity.
The [consumer checks](workspace-qualification.md#shared-map-tooling)
cover both package resolution and the first step of the plan.

Each build of `@civ7/map-realization` compiles the shared private entry
once per authored definition. The [loader](../../../packages/mapgen-game/src/loader.ts)
owns hook registration and native adaptation. Heartlands uses physical
setup. Standard also projects the requested options and player evidence.
Exercise both hooks with each product and reject a mismatched envelope.

**Example: where do players start?** Civ supplies `PlayersLandmass1` and
`PlayersLandmass2`. They are not fixed compass directions. In the pinned
game resources (`9cca6c652`, `Base/modules/base-standard/maps/`),
`terra-incognita.js:78-96,159-166` can swap the two counts before use;
`pangaea-plus.js:284-295` sums them for one continent. Expose the source
values to other authors. Standard owns the decision to interpret them
as west and east start slots. Preserve that choice for existing maps.
Do not impose it on an unrelated recipe.

1. **Compose a recipe.** [MapGen Core](../../../packages/mapgen-core/src/authoring/recipe/create.ts)
   checks the recipe identity, ordered stages, setup and operation bindings.
   Standard (`src/recipes/standard/recipe.ts` in `packages/swooper-physics`)
   chooses them and owns the resulting behavior. Validate and execute a
   recipe with the headless adapter before introducing any Civ packaging.
2. **Configure a map.** The product owns its schema and defaults.
   Changing Earthlike's settings keeps the Standard binding. A new
   recipe needs an explicit catalog entry for discovery and a host
   declaration for packaging.
3. **Adapt the output.** A declaration can project launch facts without
   reading globals. The native loader captures any requested inputs,
   supplies the game adapter and runs the selected plan. Keep installation
   paths and filesystem effects with the release app or daemon.

### Official map facts

`@civ7/map-policy` exposes deterministic facts and compliance helpers. It
does not choose a recipe or fetch current game state. The private
`civ7-map-policy-tools` project combines pinned XML and SQL with reviewed
river metadata. The tool reads metadata from the public source export
because a build must first check for stale tables. A dependency on that
same build would make generation circular.

```mermaid
flowchart LR
    Data["Pinned XML and SQL"] --> Tool["Map policy tools"]
    Source["Reviewed river metadata"] -->|source export| Tool
    Tool -->|generate or verify| Tables["Tracked facts"]
    Tables --> Policy["Map policy library"]
    Policy --> Standard["Swooper"]
    Policy --> Other["Setup and verification"]
    classDef authored fill:#244e83,color:#fff,stroke:#82bafa
    classDef product fill:#216044,color:#fff,stroke:#62cb95
    class Data,Source,Tool authored
    class Tables,Policy product
```

The arrows show data flow. Callers depend on the library, never on the
generator. `civ7-map-policy:generate` writes tracked outputs;
`civ7-map-policy:generated:check` and the normal build only verify them.

### Opening a map source

The editor can open a bundled preset, import a file or read a map saved
in the project. **Open project maps** requests the
[admitted sources](workspace-qualification.md#reopening-a-project-map)
from the same recipe directories the daemon uses for Save. It does not consult
the installation, the game or previous operations.

```mermaid
flowchart LR
    B["Bundled preset"] --> Pick["Explicit selection"]
    F["Imported file"] --> Pick
    C["Current map sources"] --> Read["Daemon reads a snapshot"]
    Read -->|"Authenticated Local API"| Pick
    Pick --> Draft["Studio draft"]
    Draft --> Preview["Local worker"]
    Draft -->|"Separate Save request"| Ops["Operations"]
    Ops --> C
    Ops --> Receipt["Request history"]
    Ops --> Installed["Selected deployment"]
    classDef source fill:#244e83,color:#fff,stroke:#82bafa
    classDef effect fill:#19583f,color:#fff,stroke:#83bfa8
    class B,F,C,Draft source
    class Ops,Receipt,Installed effect
```

The open document owns its displayed name. A bundled preset and a
checkout source can share an ID but differ in name or content. Two
sources can share a name. Show the origin, name and ID. Confirm the
selected copy without another lookup. If a source is unreadable, keep
valid neighbors available and indicate a partial list. A directory
failure is not an empty list. A newer edit invalidates the choice.

Opening preserves the independent game setup. It cannot recover a Save,
grant write access, change the seeds or enroll a map for release.

### Checking the installed catalog

In authenticated Studio, [Map → Check installation](../../../apps/mapgen-studio/README.md#check-installation)
calls `saveDeploy.checkInstallation({ recipe, configId, digest })` through the
Local API. Operations reports whether the stable mod matched the full
catalog for the opened or last confirmed project copy. Send the same
canonical envelope digest used for Save to Current.
Exclude unsaved edits. The daemon selects both roots. Operations checks
its writer generation before and after the read without acquiring a lease.

The [reply](habitat-migration-design.md#check-installation) names the
responding daemon and observation time. Discard it if
the connection, daemon, document or saved baseline changed during the read.
A match covered every planned file, including the menu and sibling maps.
A difference alone cannot identify a missing map. Reopen if the selected
source changed. If the read was unavailable, check again when the writer
is idle and both roots are accessible. The observation cannot settle an
earlier Save or establish what the game loaded.

### Source and build outputs

**Where a config is saved and where a mod is built are different questions.**
Each product admits its configuration and declares shipped membership. The
daemon binds the config store and deployment process once from its launch
environment. The request supplies a config and save intent, not a directory. Nx declares
the build outputs; there is no Git or workspace selector in the service.

```mermaid
flowchart LR
    Draft["Studio draft"] -->|Unnamed| Name["Save As: author chooses a name"]
    Name --> Admit["Admit selected recipe and serialize"]
    Draft -->|Named map: Current or Save As| Admit
    Admit --> Choice{"Save intent"}
    Choice -->|Current| Match{"Does the file still match the opening copy?"}
    Match -->|Yes or allowed first file| Store["Write current ID"]
    Match -->|Conflict| Refuse
    Choice -->|Save As| New["Create a new ID only"]
    New -->|ID in use| Refuse["Keep draft, skip deploy"]
    New -->|Created| Rev["Saved ID and source SHA-256"]
    Store --> Rev
    Rev --> Read["Daemon: release members plus saved revision"]
    Catalog["Declared project members"] --> Read
    Read --> Plan["Render complete files in memory"]
    Plan --> Gate["Verify staged tree and current sources"]
    Gate --> Install["Selected project installation"]
    Catalog --> Release["Standalone catalog build"]
    Release --> R["Product tree and adjacent inventory"]
    R -->|Named deployment| Install
    Pack["Explicit recipe and configuration pairs"] --> Snapshot["Pack build and inventory"]
    Snapshot -->|Opt-in deployment| Separate["Independent pack installation"]
    Draft -->|Local Play| Run["Try an unsaved draft"]
    Run --> Temp["Controller draft script"]
    classDef source fill:#244e83,color:#fff,stroke:#82bafa
    classDef output fill:#216044,color:#fff,stroke:#62cb95
    class Admit,Catalog,Pack source
    class Install,Temp,Separate output
```

**First Save.** A new recipe has a preview label, not a project file.
Studio asks for a name and sends one create request. Cancelling writes
nothing. The installation contains the selected project's shipped maps
plus the saved map if new. See the [Swooper example](../../system/mods/swooper-maps/architecture.md).
Trying an unsaved revision uses a separate registration.

**Save to current** compares the complete starting document, including
metadata, with the source protected by the writer. Compare admitted
values, not JSON key order. A project file opened or saved in this
editor must still exist, including after an ordinary reload. Only a
named standalone map (bundled or imported) can create its first file
with Current. An unknown origin is not a new document.
Keep the starting copy independent of edits; a confirmed Save advances
it to the submitted version, not to any later edits.

[Restoring a draft](workspace-qualification.md#reopening-a-draft-after-reload)
is not recovery of a pending operation. The browser holds a single local
draft per origin. The writer checks the connected project, not an
assumed checkout or historical identity. A matching file cannot prove
a pending Save As succeeded, failed or targeted that file.

A [source conflict](workspace-qualification.md#two-editors-one-map)
ends that request. The author can export the draft or use **Save As**
to keep both versions. Save As always requests a new ID. Reserve shipped
IDs and publish only if the name is free. Status recovery uses the
original request and starting copy. Changing the name starts a new request.

The built definition fixes membership and order. Save reads every
required file from the bound directory. It checks the selected bytes
against the Save digest and parses those same bytes. Missing members
cannot fall back to the bundled catalog. A saved extra ID belongs to
this installation, not the next release or another map's Save.

Under its installation claim the daemon stages the complete plan,
verifies it, checks each source's identity and contents again, and
promotes only the verified tree. It does not run Nx. Neither the
release build nor the standalone comparison tree is an input to Save.
A matching script from the comparison build cannot establish sibling
freshness or identify the writer.

### If another editor saves during publication or recovery

Keep the draft. After a lost reply, check the original request before
trying another Save. If the source is uncertain, compare the project file
with your draft and reopen the version you intend to edit. Use **Save As**
with a new ID to keep both. Check the stable installation separately.
Restoring the source says nothing about which mod is installed. See the
[installation checks](workspace-qualification.md#exact-catalog-installation).

Current and rollback move the entry into a private directory beside the
source. The daemon checks the displaced file's identity, permissions and
exact bytes. It publishes or restores by hard link only into a free name.
Current checks hard-link support before moving the original. If the
filesystem lacks it, keep the draft and use a compatible project volume.
A reader can briefly see a missing file. A competing publisher keeps the
name. Create rollback discards only its own verified file.

If the daemon cannot safely return a displaced entry, keep both versions.
In the recipe's project directory (for Standard, `packages/swooper-physics/src/maps/configs/`),
wait for writers to finish, then show hidden files and look for
`.save-<map-id>-<random>/previous`. A recovery directory can hold the
only copy of an edit. Keep it untracked. Before staging or cleanup,
preserve the current source and all matching directories privately outside
the checkout. Do not follow links, replace a newer file or assume the
newest directory is the desired version. Compare the copies and recover
a verified regular map under a free name. Neither a receipt nor Studio's
project list can locate or rule out a recovery copy.

This protects against a competing editor replacing the named file.
It does not make a multi-file Save atomic across a crash or prevent
changes through a file handle another writer already has open.

The daemon adapters in `apps/civ7-daemon/src/runtime/adapters/` own
`map-config-source.ts` and `studio-run-files.ts`. They currently
use Node for filesystem I/O. [Effect 4 filesystem and path layers](https://linear.app/mateic/issue/HAB-220#comment-11737a78-c8a5-40e6-ae90-99f380a25d49)
are appropriate for portable operations, not a reason to discard precise
file identity or atomic create semantics. Scope temporary paths and handles to the request. Cancellation
must release them without abandoning an authorized rollback. Distinguish
a missing file from denied access. Preserve preimages, modes, link checks
and protection against intervening edits.

Expose the bounded store to Civ 7 Operations, not a general filesystem or a
checkout resource. The provider performs I/O; the workflow decides when
to commit or undo. Save and the temporary producer both render in memory.
Only the [standalone release](habitat-migration-design.md#offline-package-resolution)
needs the release build.

### Open local Studio again

**One owner.** The [launcher](migration-resumption.md#local-studio-session)
and [CLI](../../../apps/cli/src/runtime/adapters/local-api.ts) discover the
running host through a private [local socket](../../../plugins/server/internal/civ7-local/src/studio-host.ts).
Check the OS account, physical checkout, installation, configured roots
and game target. Keep credentials in host memory. The socket introduces
the caller. All shared operations still use the [Local API](habitat-migration-design.md#one-listener-for-local-studio).

Only the original launch builds the editor and owns shutdown. Before
reusing its URL, verify that the editor is served and the authenticated
API identifies the expected daemon. Reject a mismatched session. A
second launch must leave the running worker and CLI connection intact.

| Exercise | Required evidence |
| --- | --- |
| Launch twice, including simultaneous opens | Start once or reuse a compatible local session for the selected workspace, installation and game target. Keep the editor origin stable. Refuse an unrelated listener without changing ports, elevating it or stopping it. |
| Hold a write in A | Both tabs and the CLI agree on authenticated `operations.current` instance ID, start time and active request. Refuse a conflicting write. The [writer lock](../../../apps/civ7-daemon/src/runtime/adapters/target-ownership.ts) also excludes other processes, so a conflict alone cannot prove reuse. |
| Lose A's reply | Reload A and check the original [Save](habitat-migration-design.md#lost-save-reply) or [Play](habitat-migration-design.md#what-a-run-can-report) with zero new mutations. Open B without an opener. A fresh tab has its own session storage. Closing B must leave A and the CLI usable. |
| Replace the daemon | Invalidate old readiness and authenticate again. A matching durable receipt may settle A. A missing record or a different installation leaves A unresolved. Never resubmit to discover the outcome. |

### Run in Game delivery

**One local launch.** The [Studio launcher](migration-resumption.md#local-studio-session)
serves the built editor from the [daemon](../../../apps/civ7-daemon/server.ts)
on loopback. The host manages credentials, process lifetime, installation
paths and Controller access. React uses the same-origin Local API. Opening
Studio never starts Civ or replaces a game. **Run** previews locally.
**Play** requests a draft launch from Operations. Neither button
changes the destination of Save. Autoplay has its own admission checks.
[Explore](native-execution.md#explore-remove-the-workaround-from-the-plan)
remains unavailable without a verified native operation.

Keep three questions separate. **Can this host submit?** Check its
capability. **What is happening in Civ?** Observe on demand. **What
happened to Play?** Check the submitted attempt. A watcher, a completed
preview or a successful Save cannot answer the other questions.

Offer a fresh **Play** request only when both conditions hold.

1. The host marks the local editor for authoring.
2. The authenticated `hello` matches the identity in `operations.current` and
   carries `studioStart: true`. The daemon needs a selected Mods directory
   and the draft Start adapter to advertise it.

That signal says which adapter the host selected. Operations still checks
the caller and target on every request. On disconnect or replacement,
clear the old signal and retain the draft and exact request for **Check**.
An older or read-only session may lack that signal. A replacement can
still recover a matching record from the original installation.

| What the author encounters | Next action |
| --- | --- |
| Standalone web | Keep Run, inspect and file exchange available. Explain how to open local Studio. Connecting a watcher cannot add a host. |
| Local host, Civ closed | Edit or preview immediately. Direct the author to open Civ at the main menu. |
| Missing installation or disabled module | Identify the unavailable prerequisite and how to restore it. Keep the draft and its choices. |
| Eligible main menu | Play snapshots the [configured draft](habitat-migration-design.md#configured-draft-setup). Operations checks current authority and dispatches at most once. |
| Game in progress | Protect progress. Ask the author to return to the menu deliberately before playing a revision. Begin and Restart remain separate actions. |
| Reply lost | Keep later edits. Check the original operation without sending it again. Show a fresh game observation separately. |

**Register once.** [Install the Controller](../../process/CIV-DEVELOPMENT-HOST.md#install-the-controller)
and enable that single add-on before starting Civ. It supplies the shell and
game scripts and registers the draft map. Play replaces the map script only.
No named catalog, per-recipe installation or separate Studio mod is required.
Preview needs no game. Save publishes a named map independently.

**Test the local host.** Exercise the [desktop workflow](../../../apps/mapgen-studio/test/acceptance/studio-run.ts)
through the ordinary listener. Substitute only the environment, using
disposable roots and a loopback peer running the compiled Controller
with synthetic game APIs. Play, observation and Start share one managed
Controller connection on demand. Check [dispatch and recovery](habitat-migration-design.md#what-a-run-can-report)
separately from proof of a live load.

```mermaid
flowchart TD
    A["Play the current draft and setup"] --> Admit{"Operations admits this attempt?"}
    Admit -->|Busy or unavailable| Stop["Refuse this delivery before writing"]
    Admit -->|New attempt| Shell{"Usable shell and registered map?"}
    Shell -->|No| Report["Stop and report any effects so far"]
    Shell -->|Yes| Install{"Chosen revision installed and verified?"}
    Install -->|No| Report
    Install -->|Yes| Check{"Intended shell, eligible map and applied setup verified?"}
    Check -->|No| Report
    Check -->|Yes| Send["Attempt Host once"]
    Send --> Status["Show dispatch evidence or uncertainty"]
    A -->|Reply lost| Recover["Check the same attempt without resending"]
    Stop -->|Another copy may have arrived| Recover
    Recover -->|No matching receipt| Withdraw["Withdraw only if never admitted"]
    Withdraw -->|Already admitted| Status
    Withdraw -->|Recorded before delivery| Closed["Refuse delayed copies"]
    Closed --> Status
    Admit -->|Existing attempt| Status
    Recover --> Status
    Report --> Status
    Status --> Edit["Inspect and revise in Studio"]
    Edit -->|Attempt settled, author chooses a new game| A
    Status -.->|Independent evidence| Proof["Verify only a linked first load"]
    classDef author fill:#244e83,color:#fff,stroke:#82bafa
    classDef check fill:#754512,color:#fff,stroke:#efbb71
    classDef held fill:#812f39,color:#fff,stroke:#fa939b
    classDef known fill:#19583f,color:#fff,stroke:#83bfa8
    class A,Edit,Recover,Withdraw author
    class Admit,Shell,Install,Check,Send,Status check
    class Stop,Report,Closed held
    class Proof known
```

**One Start.** Operations excludes conflicting writes through installation,
[setup and dispatch](habitat-migration-design.md#map-realization), and
cleanup. Keep [the attempt and its status](habitat-migration-design.md#what-a-run-can-report)
separate from the draft. If the reply for draft A is missing, the author
can still edit, export and preview draft B.
Withdrawing a missing request is conditional. The original daemon can
record a cancellation before A arrives, but that action cannot cancel a
game it already admitted. A lost withdrawal reply needs a status check.

**Next game.** Inspect the turn and revise the draft. Return to Civ's main
menu. Once A has settled, choose Play in Studio for B with a fresh
request. Check the current shell, editable setup and both seeds again.
The world that loaded for A may remain unknown. Only
[evidence linking an accepted Start to generation
and first load](native-execution.md#which-launch-produced-this-map)
verifies completion for that load. After a disconnect or document change,
withdraw any claim about the current world.

**[One map program, two producers](habitat-migration-design.md#one-map-program-two-producers).**
The [isolated installation](workspace-qualification.md#catalog-and-temporary-map-installation)
uses the emitted daemon adapter, not a live Run.
The catalog and Run wrappers differ in supplied data. Use the prebuilt
program for the selected recipe. Keep installation authority separate.

```mermaid
flowchart LR
    Recipe["Selected map definition"] --> Compiler["Build private map ESM"]
    Native["Map entry, setup and Civ adapter"] --> Compiler
    Compiler --> Data["Built renderer with private programs"]
    Definitions["Recipe membership"] --> Release["Map releases app"]
    Members["Declared pack members"] --> Release
    Data --> Release
    Release -->|Named| Stable["Standalone recipe installation"]
    Release -->|Opt-in| Pack["Pack installation"]
    Data --> Bundle["Build Controller"]
    UI["Shell and game UI scripts"] --> Bundle
    Bundle --> Registration["One installed Controller with draft registration"]
    Save["Daemon with current sources and saved revision"] --> Stable
    Data --> Save
    Definitions --> Save
    Input["Operations: admitted request"] --> Daemon["Daemon: verify manifest"]
    Data --> Daemon
    Daemon --> Planned["One planned script"]
    Planned --> Check["Verify registration and script digest"]
    Registration --> Check
    Check -->|Play| Temporary["Replace maps/studio-run.js only"]
    classDef build fill:#244e83,color:#fff,stroke:#82bafa
    classDef host fill:#754512,color:#fff,stroke:#efbb71
    classDef artifact fill:#19583f,color:#fff,stroke:#83bfa8
    class Recipe,Native,Compiler,Data build
    class Daemon,Release,Save,Check,Bundle host
    class Stable,Pack,Temporary,Registration artifact
```

A request ID identifies a directory, not its contents. Two valid requests
can use the same ID and different seeds. Keep the original digest through
generation and installation. No producer may choose a request based on
its current directory or the latest file.

```mermaid
sequenceDiagram
    participant W as Run workflow
    participant H as Host storage
    participant F as Run format
    participant G as Built plan renderer
    W->>H: Record the admitted launch input
    H->>F: Snapshot, serialize and derive IDs before I/O
    F-->>H: Manifest text and digests
    H->>H: Create once under the bound root
    H-->>W: File reference and original digests
    W->>W: Match request, artifact and digests
    W->>H: Start generation
    H->>H: Check path, request and digest
    H->>F: Reread and verify this file against the admitted identity
    H->>G: Verified manifest value, no paths
    G->>G: Check recipe and digest, render and label the script
    G-->>H: Draft script and digest
    H->>H: Freeze inventory, write, compare staged bytes to plan
```

The workflow controls when to persist, never opens files and never
authorizes a failed or cancelled write to start generation. Only the
host reads the manifest. The renderer takes the verified value, not a
path that might name a different input during generation. Compare the
result to the retained plan, not just to a second copy of the output.

```mermaid
flowchart TD
    A["Operations: admitted request"] -->|Verified input| B["Render the selected draft script"]
    A -->|Under the installation claim| C["Check Controller registration and required files"]
    B --> D["Stage the script and compare its digest"]
    C --> D
    D --> P{"Script matches and registration unchanged?"}
    P -->|No| R["Leave installed script alone"]
    P -->|Yes| E["Rename over the registered script"]
    E --> F{"Installed digest and remaining files match?"}
    F -->|No| X["Stop before launch"]
    F -->|Yes| G["Recheck the shell and setup before Host"]
    classDef owner fill:#244e83,color:#fff,stroke:#82bafa
    classDef gate fill:#754512,color:#fff,stroke:#efbb71
    classDef stop fill:#812f39,color:#fff,stroke:#fa939b
    classDef ready fill:#19583f,color:#fff,stroke:#76cfac
    class A,B,E owner
    class C,D,P,F gate
    class R,X stop
    class G ready
```

The script's first line records the manifest the trusted generator used.
Inspect that line and the request markers in the same bytes used to hash
the script. A matching string elsewhere in the bundle is not a receipt.
These checks detect input drift. They neither authenticate arbitrary
code nor establish which script the game loaded. The shell registers
the map row. The game imports the script. Check [the effective selection
and replacement](habitat-migration-design.md#map-realization) before
claiming that a particular request executed.

Controller reports what Civ selected, not what the caller hoped to see.
Operations compares it with the installed artifact and decides whether
to proceed. The captured shell observation must predate dispatch. A
post-launch read cannot reconstruct it. If Operations loses contact
after sending, neither a rediscovered game nor a matching script may
replace the original evidence. See [the missed-read challenge](native-execution.md#which-launch-produced-this-map).

The seed written to the recipe log is a calculation input. For a
temporary Run, `draft.plan(manifest)` supplies the requested seed.
The map entry uses it in preference to `GameplayMap.getRandomSeed()`.
The saved catalog normally uses the latter. Verify the effective native
setup independently. The temporary script cannot confirm the setting
by echoing its own input.

The CLI, release app and daemon pass an explicit destination
to `@civ7/plugin-mods`. Only a host that needs the default supplies platform
and profile values for that calculation. The native helper stages the files
and checks the source and destination again during replacement. The pure
`@civ7/mod-install` plan compares paths and digests without opening files.
A matching copy does not prove promotion, and promotion does not prove
that the game activated the mod.

```mermaid
flowchart LR
    A["Controller: complete add-on"] --> P["Installation plan"]
    B["Stable: plan matching release or Save"] --> P
    G["Generic CLI: source inventory"] --> P
    P --> C["Host copies beside Mods"] --> D["Read final staging tree"]
    P --> V{"Exact files and digests?"}
    D --> V
    V -->|No| K["Keep previous install"]
    V -->|Yes| H["Recheck both paths and promote"]
    H --> R["Installed mod"]
    R -.->|Controller only| T["Play updates the registered script in place"]
    classDef plan fill:#dbeafe,stroke:#2563eb,color:#172554
    classDef keep fill:#dcfce7,stroke:#15803d,color:#14532d
    class P,V plan
    class K,R keep
```

Run one writer per destination. Checking that the target directory has
not changed catches a competing replacement during copy; it is not a lock.
Promotion and recovery use separate renames, not a crash-atomic exchange.
Play does not promote a whole directory. It verifies the one installed script
and the unchanged registration before launch.

### Other contributions

Check completeness against the authored selection, not just the files the
build emitted. A data-only mod needs no script
test. A registered UI script must reach the named realm. The portable
definition declares registration; the entry code, not the declaration,
starts the service. A mod with one private use need not publish an API.
Do not create a plugin per file, action group, unit or map preset.

The [Civ matrix](KIND-LAW-MATRIX.md#plugin-specialization-selection)
proposed `plugins/mod/{map,civ,ui}` and matching `apps/mods/...` paths.
Preserve the [definition](KIND-LAW-MATRIX.md#mod-definition-project) and
release distinction, not a requirement for three plugin kinds. The historical
[definition rule](https://github.com/mateicanavra/civ7-modding-tools/blob/a1418d209634f0d11639461593120e3f995cd521/.habitat/blueprints/map-mod-project/require_map_mod_project_root_topology/structure.toml)
requires the pure authoring surface and its test. The [release app](../../../apps/map-releases/habitat.toml)
uses Habitat's `app@1`. Two Civ rules apply the
[realization responsibilities](KIND-LAW-MATRIX.md#mod-realization-project)
to that app. The [source rule](../../../.habitat/civ7/mapgen/map-releases/rules/require_map_mod_realization_source_topology/structure.toml)
separates release declarations and file plans from build and install commands.
The [proof rule](../../../.habitat/civ7/mapgen/map-releases/rules/require_map_mod_realization_proof_topology/structure.toml)
separates artifact, deployment and runtime checks from live game tests.
A new release can use those same roles without adding a project or a rule.

### What the game loads

| Manifest sample | Total | Multiple groups | Both scopes |
| --- | ---: | ---: | ---: |
| Base | 5 | 5 | 5 |
| DLC | 41 | 40 | 37 |
| Downloaded mods | 10 | 7 | 5 |

Count distinct `ActionGroup` elements and their `scope` attributes per
`.modinfo` file. The installed Base and DLC counts agree with the pinned
1.5.0.43 corpus. Downloaded mods here means only `Mods/civmods-*`, not
development output. These are declarations, not evidence of activation.

- `mountain-natural-wonders` updates art, data and text without a script.
  The [Dacia release](workspace-qualification.md#dacia-release) combines
  a civilization, two units and two constructibles under one identity.
- `mm-compact-production-chooser` uses only `ImportFiles`. In contrast,
  `Base/modules/core/core.modinfo` registers `UIScripts` separately for
  shell and game. A copied file does not prove that either realm started it.

```mermaid
flowchart TD
    Map["Standard or Heartlands"] --> Renderer["Shared map renderer"]
    Renderer --> Build["Map build app"]
    Map --> Preview["Studio worker"]
    Map --> CLI["CLI diagnostics"]
    Renderer --> Run["Daemon run adapter"]
    Renderer --> Save["Daemon Save adapter"]
    Save --> Stable
    Build --> Stable["Installed map mod"]
    Renderer --> Bundle
    Mod -->|Registers| Temp["Draft script"]
    Run -->|Replaces only| Temp
    Stable --> World["Civ VII map generation"]
    Temp --> World
    Dacia["Private Dacia selection"] --> CivBuild["Dacia build entrypoint"]
    CivBuild --> Content["Dacia mod"]
    Content --> Data["Civ VII content loader"]
    Code["Controller service"] --> Bundle["Controller build app"]
    Entry["Realm entries"] --> Bundle
    Bundle --> Mod["Controller mod"]
    Mod --> Shell["Shell realm"]
    Mod --> Game["Game realm"]
    classDef source fill:#244e83,color:#fff,stroke:#82bafa
    classDef artifact fill:#216044,color:#fff,stroke:#62cb95
    classDef runtime fill:#663d85,color:#fff,stroke:#cda0ef
    classDef assembly fill:#805411,color:#fff,stroke:#efbd51
    class Map,Dacia,Code,Entry source
    class Build,CivBuild,Bundle,Run,Save,Renderer assembly
    class Stable,Temp,Mod,Content artifact
    class World,Shell,Game,Data runtime
```

Arrows show production or use. Blue is source, amber is assembly, green is an artifact and
purple is game execution. Emitted realm scripts do not prove activation.

**Stable and temporary maps.** Preserve [ADR-016](../../system/ADR.md#adr-016-swooper-physics-definition-and-civ7-realization-are-separate-projects).
At `13ef1dcfb` the daemon binds the catalog and the installation once.
Its `src/runtime/adapters/map-realization.ts` replaces the
[Studio launcher](https://github.com/mateicanavra/civ7-modding-tools/blob/a1418d209634f0d11639461593120e3f995cd521/apps/mapgen-studio/src/server/studio/engines.ts).
Save renders the selected project directly, checks all source revisions
and promotes the verified files. For Play the daemon passes a verified
manifest to the same renderer. Only the script in the Controller add-on
changes. See [Run in Game delivery](#run-in-game-delivery).
Test the daemon producer with the release app absent.
Keep the concrete engine binding behind the game loader as
[ADR-019](../../system/ADR.md#adr-019-concrete-civ7-map-adaptation-belongs-to-the-mod-realization)
requires.

**One recipe per selection.** The [Studio worker](../../../plugins/web/app/mapgen-studio/src/browser-runner/pipeline.worker.ts)
and [CLI diagnostics](../../../plugins/cli/topics/mapgen/src/commands/mapgen/diagnostics/dump.ts)
load the catalog entry. The [native bootstrap](../../../packages/map-realization/src/map-script/bootstrap.ts)
receives a build-selected definition. Compare the recipe, configuration
revision and compiled plan for equivalent setup. Heartlands adds inspection
through its offline `/study` entry while keeping the native binding intact.

**SDK playground.** The [example build](workspace-qualification.md#playground-mod-assembly)
is a consumer of the SDK, not a release pipeline. It knows which icon
and SQL inputs are required. Resolve those files relative to the example
before replacing output. Compare the loader's registrations and the
shipped files against the authored choices. Agreement between the manifest
and the output tree alone cannot detect a contribution missing from both.
Do not require local files for game-provided asset references.

**Dacia.** The private release app at `apps/dacia-civ-mod` is the only consumer of this content.
Its civilization definition selects the builders, assets and unlocks. The
entrypoint realizes that selection through the workspace SDK. Nothing
outside the application imports it. This does not require a new Habitat
kind. See [Dacia release qualification](workspace-qualification.md#dacia-release).

| Contribution | Shipped | Not selected |
| --- | --- | --- |
| Mongolia, Prussia | Shell rows target Modern | Exploration gameplay rules |
| Catherine | Shell choice for Dacia, Exploration, bias 6 | Database rule and localized text |
| Mountain Sanctuary | Three +1 base yields and three +1 adjacency rows | Additional +3 Influence rule |

The app binds 16 modifiers to the civilization trait. In this SDK
`ModifierBuilder.build()` returns no files. Only the binding writes the
selected trait rows and effect definitions. Keep Mountain Sanctuary's
additional modifier separate until its terrain requirements and balance
are decided. The existing rows alone do not prove an in-game bonus.

The original assembly at `61528e98a` inherited an empty `sharedUnlocks`
list from `4768200d4`. Binding an unlock wrote a shell row, but did not
install the builder's gameplay files. Replacing the empty list with
every available builder would have silently changed the game. Instead,
the definition declares each choice once. The shell uses all three.
Only a choice marked `shell-and-game` contributes the corresponding
gameplay files. The build must honor that selection even if a dropped
contribution would be missing from both the manifest and the tree.

**Before enabling an unlock**, settle the destinations, ages and
localization. The message for `b6c36fe19` says Exploration for Mongolia,
but the code targets Modern. The pinned game's Exploration data
(`9f6b93e`) registers Mongolia in that age. `136072bfd` added Prussia
and Catherine. Catherine's authored `PLAY_AS_` text does not supply the
`UNLOCK_PLAY_AS_` keys used by the
[gameplay requirement](../../../packages/sdk/src/builders/LeaderUnlockBuilder.ts).
A successful test assembly is not a decision to enable those rules.

**Controller.** The service owns native operations. The release app
bundles the authored realm entries and service code into one installable
mod. Civ VII starts each entry. Tuner stays on the host machine.

### What Habitat must support

Keep `standard` (recipe), `swooper-earthlike` (configured map),
`swooper-maps` (standalone manifest) and `mod-swooper-maps` (folder)
distinct. The pack can select that same map under `civ7-map-pack`.
Removing the build app must
leave the worker and CLI able to use Standard. Its `./standard`
export ships compiled ESM. No extra build, service or new plugin kind
is needed to make the calculation portable.

**Qualified offline.** [Habitat 0.31.0](https://github.com/rawr-ai/rawr-hq-template/blob/06cf6432a2783ace1bd59da1872134a5e1f88220/packages/core/sdk/README.md#share-a-calculation-across-hosts)
ships `package@2`. [HAB-219](https://linear.app/mateic/issue/HAB-219#comment-ba5bef7c-6e5c-4a0d-9c68-33807af97e37)
allows a package to own a product calculation when callers supply the
inputs. `packages/swooper-physics` selects that blueprint, retains its
`kind:mod` tag for Civ boundaries and exposes the same public entry points.
It owns the recipe and catalog. It does not own the engine adapter, loader
or deployment. Do not move product policy into MapGen Core or reinterpret
the [neutral v1 role](KIND-LAW-MATRIX.md#package-project).
The [engine ownership plan](../engine-refactor-v1/package-ownership-migration.md)
still applies. The definition computes without host I/O; a host verifies
which export and revision it selected and what it delivered. Services
recheck current authority before acting. A valid calculation cannot
authorize a write, install or game command.

**Reusable native tools.** The [package@2 contract](https://github.com/rawr-ai/rawr-hq-template/blob/habitat-cli-v0.35.0/.habitat/blueprints/package/versions/2/skill.md)
also admits shared mechanics. A native build can call a public helper
to compare files, stage a copy or create an archive. Importing the helper
must not touch disk. The caller selects the scope and owns publication
and recovery. Determinism applies to calculations, not to every adapter.

A [managed CLI command](https://github.com/rawr-ai/rawr-hq-template/blob/habitat-cli-v0.35.0/docs/system/HABITAT_ARCHITECTURE.md#88-cli-projection)
uses a service client or an authorized resource-backed host operation.
A provider can reuse the same helper. A pathname alone cannot grant
the command direct Node access: the chosen filesystem may be read-only
or virtual. Keep command-specific Git and GitHub policy in the CLI.

The [cross-host replay](workspace-qualification.md#swooper-calculation)
exercises the emitted worker and CLI, then compiles through the generated
release callback with simulated game imports. It does not prove live game
activation. Test public exports, selected semantics and actual rule coverage
after a move. A green rule scanning an empty directory proves nothing.
Track private implementation access separately in [HAB-190](https://linear.app/mateic/issue/HAB-190).

**Discriminating test.** In the river junction fixture (`test/domains/hydrology/hydrography/ops/project-river-network/classification.test.ts`),
set upstream cells 0 and 2 to 30/40, 40/30 and 30/30. At thresholds 30
and 150 the respective classes are 1/2, 2/1 and 2/1. Reversing only the
tie-break changes only the last result to 1/2. This synthetic tie has only
been exercised in memory.
The public density replay does not force this tie. Require the change and its
reversal in preview and the disconnected game, with CLI diagnostics on
the same revision. Reject a stale bundle even if its schema matches.
Generated data is viable only if it selects the exact executable locally
without moving Standard's decisions into Core or duplicating them.

**Separate activation question.** [HAB-209](https://linear.app/mateic/issue/HAB-209)
covers registration in an external runtime. A public calculation does not
choose a game realm, generate a loader or activate the installed mod.

Candidate designs must accept
changed presets, reject invalid overrides and work offline. For example,
Earthlike's major discharge percentile must be 0.95, not the old 0.92.
Reject authored wetness 2.01 even on dry; see the
recipe tests (`test/maps/map-config-schema.test.ts`).
Vary the seed from 1234 to 1235 after bundling: require a new fingerprint
with the same 53-step order for this fixture. Repeating identical inputs
must reproduce the original plan. Rebuild for an authored configuration
change because the game script embeds it.

The shared compiler and a Node VM running the built Earthlike callbacks
agreed on the plan. With simulated engine imports, Tiny, game seed -1234
and players 0 and 1, map seeds 1234, 1235 and 1234 produced fingerprints
`f9338f82a15f`, `d5e543155499` and `f9338f82a15f` (prefixes) from the same
bundle. The probe stopped before engine execution. It does not establish
live game behavior or parity across all three hosts.

Standard's independent callers establish the ownership gap without a
second mod family. A generic mod blueprint would require stronger evidence:
another family that needs the same authoring rules despite a different
renderer. Dacia needs complete private selection, not a public API.
Keep the [original ownership split](TOPOLOGY.md); use neither an
arbitrary plugin registry nor a Civ-specific fork of the platform.

## Migration sequence

Use the [integration order](migration-resumption.md#integration-order) for
delivery and the [qualification record](workspace-qualification.md) for
tested revisions. This diagram shows dependencies, not completion status.

The [local Studio session](migration-resumption.md#local-studio-session)
uses the editor and daemon built by Nx. Preview, the Controller fixture and
Save can check the same build independently. Each deliberate Start can
dispatch once. After A settles, the author can start B without changing
the named catalog.

```mermaid
flowchart TD
    B["Pinned control and independent policy"] --> Q["Verify one integrated build"]
    H["Resources and Habitat pair"] --> Q
    P["Replacement owners and Effect 4 services"] --> Q
    Q --> O["Compare Studio and CLI previews"]
    Q --> C["Check Controller on a fixture"]
    Q --> W["Recover Save and inspect via CLI"]
    O --> A["Accept offline authoring"]
    W --> A
    C --> A
    A --> D["Check the saved catalog on disk"]
    A --> I["Check the separate draft installation"]
    A --> T["Preview A in local Studio"]
    T --> U["Choose Start and check shell selection"]
    I --> U
    U --> V["Inspect the turn"]
    V --> N["Edit B and return to the menu"]
    N --> E["Choose Start for B"]
    V --> S["Read both Civ seeds on demand"]
    C -.-> L["Qualify the installed Controller"]
    L --> M["Compare Studio and CLI with the pause menu"]
    S --> M
    U -.-> F["Link dispatch to generation and first load"]
    F -.-> R["Verify which draft loaded"]
    classDef baseline fill:#244e83,color:#fff,stroke:#82bafa
    classDef author fill:#216044,color:#fff,stroke:#62cb95
    classDef live fill:#784b0c,color:#fff,stroke:#efbd51
    classDef future fill:#663d85,color:#fff,stroke:#cda0ef
    class B,H,P,Q,O,C,W,A,I,D baseline
    class T,U,V,N,E,S author
    class L,M live
    class F,R future
```

The [seed comparison](habitat-migration-design.md#manual-map-summary)
checks what Civ reports for that turn. The author can compare the seeds
and try a revision even when the loaded draft is unknown. The dotted
purple branch shows the additional evidence a future
[current-world identity check](native-execution.md#which-launch-produced-this-map)
would need.

[Recovered source review](pre-migration-reconciliation.md#recovered-source-review)
clears the workspace change only. These checks grant no release authority.
