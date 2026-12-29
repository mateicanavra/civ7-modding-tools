# Civ 7 on Habitat

**Target architecture, not the current deployment.** One local daemon, one authority for shared operations,
two first-party clients. Studio can close without ending a run. The CLI
can reconnect to that run without starting Studio. Neither owns it.

Read [file destinations](habitat-migration-design.md) for migration details,
[native execution](native-execution.md) for the engine evidence pipeline and
[workspace qualification](workspace-qualification.md) for verified revisions.
The [system model](SYSTEM-MODEL.md#authority-direction) specifies the
one-way service calls. The diagrams show the target, not a live cutover.
The candidate replaced `services/mapgen-runs` with `services/civ7-operations`.
Do not compose both.

## Where the implementation stands

Compare shipping source at `7d0926f96` (resources 1.5.1.38) with the
pinned control at `b0cb2ec8b` (1.5.0.43). Integration uses the shipping
resources and [Habitat 0.38.0 service clients](habitat-migration-design.md#service-and-caller-contracts).
Neither a refreshed source
snapshot nor a generated declaration proves the running game loaded it.
Read the [restart goals](migration-resumption.md) before
using either. These dispositions apply to individual claims, not entire
domains. **Implemented and verified** refers only to the named revision
and environment. **Implemented, awaiting qualification** means the path
exists on the candidate but the integrated result is unproven.

| Domain | Shipping owner | Implemented, awaiting qualification on the candidate |
| --- | --- | --- |
| Controller | `packages/civ7-direct-control` | `services/civ7-controller` and `apps/civ7-controller-mod/src/build.ts`. Synthetic realms cannot establish actual loader activation or asynchronous completion. |
| Play | `services/civ7-control` and direct calls | `services/civ7-play` owns intent and preview. The daemon supplies the shared Controller. Turn send still refuses; preview is not permission. |
| Operations | `packages/studio-server` and independent CLI paths | `apps/civ7-daemon/src/runtime/composition.ts` composes one authority; `plugins/server/internal/civ7-local/src/api.ts` exposes it. Observation is null, so Run must refuse before writes. |
| Studio | `apps/mapgen-studio` React source, Studio server and contract packages | `apps/mapgen-studio/mapgen-studio.app.ts` selects `plugins/web/app/mapgen-studio`. Browser editing and the preview worker stay separate from local authority. |
| CLI | oclif host and five topic plugins | `apps/cli/civ7.app.ts` composes five topics. The selected surface has 47 legacy commands plus operation inspection (61 identities), not all 96 original commands. |
| MapGen | MapGen Core and Swooper | `packages/mapgen-core` provides machinery, `packages/swooper-physics/src/recipes/standard` owns decisions and `packages/civ7-adapter/src/headless-adapter.ts` supports offline execution. The release app supplies native bindings. |

- **Implemented and verified:** at `9ec8e35e7`, offline preview compared six
  grids and exercised Save. Subsequent changes at `c4300a35e` invalidate
  reuse of that proof for the current candidate. It never proved game fidelity.
- **Designed, not implemented:** connect the real game observation to Run
  and prove the same operation survives a client reconnect. Do not turn a
  successful build, a matching seed or an accepted request into a load receipt.
- **Unresolved:** identify the supported native visibility operation and
  qualify completion inside the intended game realm. Do not restore display
  queue manipulation, force a turn, or assume all remaining CLI gaps are ports.

## Migration sequence

Read top to bottom. Workspace and native research can progress independently.
Build at the destination. Require both proofs before enabling the first live caller.

```mermaid
flowchart TD
    B["Verified product baseline"] --> R["Recovered source review"]
    R --> H["Habitat CLI and SDK"]
    H --> Q["Required checks and rollback"]
    H --> P["Replace legacy owners in the integration stack"]
    Q --> A
    P --> S["Effect 4 services and native host graphs"]
    S --> O["Studio and CLI offline proof"]
    O --> A
    N["Official engine sources"] --> E["Typed native capabilities"]
    E --> C["Controller in the game"]
    S --> C
    C --> A["Verify retained client workflows"]
    A --> D["Land the tested stack"]
    classDef baseline fill:#216044,color:#fff,stroke:#62cb95
    classDef workspace fill:#244e83,color:#fff,stroke:#82bafa
    classDef proof fill:#784b0c,color:#fff,stroke:#efbd51
    class B,R baseline
    class H,Q,S workspace
    class P,N,E,C,A,D proof
```

[Recovered source review](pre-migration-reconciliation.md#recovered-source-review)
clears the workspace change only. A verified build cannot authorize a game action.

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
        Play["Play"]
        API --> Reads["Host and game reads"]
        Ops --> Files["Deployment and records"]
        Ops -.->|"Run: requires launch attribution"| Link["Typed game calls"]
        Ops -->|"Player decision"| Play
        Play --> Link
        Reads --> Link
        Link --> Tuner["Tuner socket provider"]
    end
    Studio -->|"Internal RPC"| API
    CLI -->|"Shared target or request"| API
    Local -->|"Independent live read only"| Read["CLI Tuner provider"]
    subgraph Civ["Civilization VII"]
        Entry["Versioned global entry"] --> Client["Controller client"]
        Client --> Native["Private router and native calls"]
    end
    Tuner -->|"Tuner protocol"| Entry
    Read -->|"Tuner protocol"| Entry
    classDef caller fill:#155942,color:#fff,stroke:#57c999
    classDef owner fill:#234f82,color:#fff,stroke:#83b8f4
    classDef game fill:#663d85,color:#fff,stroke:#cda0ef
    class Studio,Worker,CLI,Local,Read caller
    class API,Ops,Play,Reads,Files,Link,Tuner owner
    class Entry,Client,Native game
```

Arrows show calls, not imports. Only live operations need the game. The
CLI may select the same provider for independent reads in its own process;
it does not borrow the daemon's socket. The daemon
can start headless. Do not add a second Studio server, a network hop for
pure work, or a background game connection at startup. Split the daemon
only if an independently deployed or separately trusted workload requires
it, not because a second client appears.

**Deployment boundary.** Keep one React web application, with the preview
worker as a Vite build input and the Local API as a separate RPC plugin.
Habitat 0.29.1 supports Bun HTMLBundle and explicit Effect routes; that
does not establish Vite distribution (HAB-207) or safe SPA routing (HAB-188).
Resolve assets and RPC before client routes. Missing workers and RPC paths
must never return the app shell. Preserve streaming and cancellation, and
never give a deployed page implicit access to a local machine. The static
Railway Caddyfile and the isolated Stagehand check of the built app and
Storybook do not prove daemon connectivity or deployment.

### Studio execution

```mermaid
flowchart LR
    E["Composition entry"] --> W["Studio web plugin"]
    W --> D["Editor and offline draft"]
    D -->|"Start or cancel"| P["Dedicated preview worker"]
    P -->|"Progress and transferred layers"| D
    P --> R["Standard recipe and headless adapter"]
    D -->|"Save or Run"| C["Typed oRPC client"]
    C -->|"/rpc"| A["Civ 7 Local API"]
    A --> S["Civ 7 Operations"]
    S --> F["Configured file and game resources"]
    classDef local fill:#155b46,color:#fff,stroke:#62ce9e
    classDef host fill:#234f82,color:#fff,stroke:#83b8f4
    class W,D,P,R local
    class C,A,S,F host
```

The React application lives in `plugins/web/app/mapgen-studio`, not in
the Studio entry point. The entry chooses hosts and mounts. The web plugin
owns route and view state, storage recovery, query integration and the worker
lifetime. A worker needs a separate TypeScript program and browser proof,
not an independent deployment. Reconsider if a second product must select,
version or run it independently.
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

Import the simulation from `@civ7/adapter`. Only tests import the recorder
from `@civ7/adapter/testing`. Both reuse the same deterministic map state.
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
    A["Swooper: recipe decisions"] --> B["MapGen Core: execution"]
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

Keep operation recovery separate from live observation. The editor can
recover a Save by request ID without opening a game connection.
The [earlier watcher design](../../../openspec/changes/mapgen-studio-live-game-watch/design.md)
starts one loop with the daemon. On the replacement branch only a live subscription starts polling. Neither
an operation stream nor a recipe read should contact the game. Opening the Game panel is not live intent:
the same panel also shows diagnostics for a previous Save.

```mermaid
flowchart TD
    Open["Open editor or reconnect"] --> Passive["Hello, current and operation events"]
    Passive --> Inspect["Edit, preview or inspect a receipt"]
    Open -->|Connect to live game| Watch["First interested client"]
    Watch --> Poll["One daemon watcher"]
    Poll --> Fresh["Fresh game state and setup"]
    Fresh --> Actions["Status, setup suggestions and autoplay review"]
    Poll -->|Last viewer leaves| Stop["Finish in-flight read, stop new ticks"]
    Open -->|Run in Game| Run{"Can the host identify the launch?"}
    Run -->|No, current daemon| Refuse["Refuse before writing"]
    Run -->|Required for release| Read["Admit Run and verify its own launch and map"]
    Read --> Passive
    classDef live fill:#234f82,color:#fff,stroke:#83b8f4
    classDef passive fill:#19583f,color:#fff,stroke:#76cfac
    class Watch,Poll,Fresh,Actions,Stop live
    class Open,Passive,Inspect passive
```

Use **Connect to live game** in the Game bar for turn updates.
Opening the editor does not opt in. Closing the panel does not
turn watching off. Ending the watch invalidates live actions and cancels
local setup reads. Neither a cached event nor another tab can opt this
editor in. Only fresh state can enable actions; preserve the observed
player, not a default slot. A shared Tuner session still belongs to the
daemon and is not closed by a browser.

Prove idle startup, health, reconnect, diagnostics and Pipeline cause zero
game reads over two poll intervals. Two watchers share one cadence; the
last release stops it even during a pending read. In the current daemon,
`apps/civ7-daemon/src/runtime/composition.ts` supplies no launch observation.
`startRun` in Civ 7 Operations returns `dependency-unavailable` before a
write. A live snapshot cannot identify which save was loaded. Require
[evidence linking a launch to the current load](native-execution.md#which-launch-produced-this-map)
before enabling Run. Then test that an accepted Run completes its own
readback after the browser disconnects.

### Failure ownership

A service owns its expected failures. In [Habitat service v8](https://github.com/rawr-ai/rawr-hq-template/blob/2747acd71efaa5b20e13a33c043d23784e0fd05a/.habitat/blueprints/service/versions/8/structure.toml),
put a module's errors in `src/service/modules/<module>/model/errors/`.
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
    Send["Submit once"] --> Pending["Studio: submitting"]
    Pending -->|Declared refusal| Refused["Keep draft"]
    Pending -->|Lost reply| Unknown["Outcome unknown"]
    Pending -->|Receipt| Active["Daemon: queued or running"]
    Unknown -->|Original operation found| Active
    Unknown -->|Retained result| Result["Terminal receipt"]
    Pending -->|Fast completion| Result
    Active --> Result
    Result -->|Write and copy confirmed| Saved["Update submitted baseline once"]
    Result -->|Either unconfirmed| Refused
    Saved -->|Cleanup failed| Warning["Show warning, keep new edits"]
    classDef local fill:#234f82,color:#fff,stroke:#83b8f4
    classDef owner fill:#19583f,color:#fff,stroke:#76cfac
    classDef caution fill:#754512,color:#fff,stroke:#efbb71
    class Pending,Send,Saved local
    class Active,Result owner
    class Unknown,Refused,Warning caution
```

Treat events as invalidations. Across a restart match the original request ID,
actor, endpoint, installation, source and submitted payload through
`saveDeploy.status`. A new daemon ID alone does not invalidate the receipt. A newer active operation may be visible while a retained receipt
settles the original Save. Never replay a mutation, move a phase backwards,
or discard newer edits. Timing out releases only the local wait; it cannot
cancel the operation or erase an acknowledged queue entry.

The service may offer a new Save only after an explicit refusal before the
write. A confirmed write alone may have been rolled back. When both steps
are confirmed, a later cleanup failure changes the message, not the saved
baseline. On orderly shutdown, stop admission, let an in-flight write or
copy settle under the existing lease, then finish cleanup and release the
lease. A killed process cannot supply this guarantee.

### Which work needs a writer?

Reading a receipt requires no writer. An installation is a file change. Neither is a game
command. One operations service coordinates those actions because the
decision to admit another write and the record it consumes must agree.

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

## System: who decides

```mermaid
flowchart TB
    UI["Studio web plugin"] --> API["Local API plugin"]
    Topic["CLI topics"] --> API
    Topic -->|"Independent reads"| P["Play service"]
    API --> R["Civ 7 Operations"]
    API -->|"Authorized reads via host"| C["Controller service"]
    R -.->|"Run: not yet attributed"| C
    R -->|"Player decision"| P
    P -->|"Native actions"| C
    R --> H["Host effects"]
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
| Civ 7 Operations | One authoritative service instance for Save, deploy, Run, cancellation, retention and conflicting autoplay. Authorize and admit against the actual targets, own the request through completion. No duplicate CLI or Studio registry. |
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

The tree shows target responsibilities. On the qualification stack, the
Swooper definition is a package and the [map release](workspace-qualification.md#map-release-placement)
is a separate `app@1`. This establishes source ownership, not installed
[game integration](#game-mods). Other proposed apps still need qualification.

```text
apps/
  civ7-api-materializer/         Extract official sources and command evidence
  civ7-daemon/                   Local process, profiles, adapters, RPC mount
  cli/                           Command host and local composition
  mapgen-studio/                 Composition entry only: mount, assets, process selection
  civ7-controller-mod/           Bundle, install and prove realm activation
  dacia-civ-mod/                 Private Dacia selection, assembly and release
  swooper-physics-map-mod/       Stable map release and concrete game bindings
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
  mapgen-core, mapgen-viz        Generation and trace projection
  swooper-physics/               Standard and maps (package@2)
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

## Game mods

**A mod extends Civ VII. An app assembles it.** The unit the game loads is
a manifest identity, its dependencies and a tree of files. One manifest
can combine several contributions through conditional action groups in the
shell, the game, or both. A script is optional. Count separately loaded mod
identities, not action groups, npm packages, services or JavaScript entries.

### What the author owns

**A map is authored against MapGen, not against the Civ loader.** A MapGen
authoring plugin is a product with a public recipe and its proofs. It need
not start a process, load a game or produce a mod. This is a Civ design
role, not a claim that Habitat has admitted a new plugin kind.

The game defines what it can ingest. The [release app](KIND-LAW-MATRIX.md#mod-realization-project)
selects complete authored contributions, binds the engine, generates any
entry points and packages the result. The app chooses dependencies, scope,
action order and files. `@civ7/mod-format` renders the selected manifest
and English text from data and checks each reference against supplied
paths. One file may serve both the shell and game. The package has no
filesystem, game or product dependency. The community SDK in `packages/sdk`
is prior art, not the official game contract. Neither the renderer nor the
app reconstructs assets or unlocks from a second list.
One authored product can serve several hosts. One game package can combine
several contributions. The author selects the contents of each contribution;
the app selects which whole contributions ship together.

```mermaid
flowchart TD
    Core["packages/mapgen-core: authoring SDK"] --> Standard
    subgraph Product["packages/swooper-physics: authored maps and recipe"]
        Standard["Standard recipe and domains"] --> Config["Maps, catalog and assets"]
    end
    Standard --> Preview["Studio preview worker"]
    Config --> Preview
    Standard --> Diagnostics["CLI diagnostics"]
    Config --> Diagnostics
    Standard --> App["Map release app"]
    Config --> App
    Loader["Civ VII loader requirements"] --> Format["@civ7/mod-format: XML from selected inputs"]
    Format --> App
    App --> Tree["Game entry, manifest and payload"]
    classDef authored fill:#244e83,color:#fff,stroke:#82bafa
    classDef built fill:#216044,color:#fff,stroke:#62cb95
    class Standard,Config authored
    class Tree built
```

| Concern | Authored responsibility | Keep out |
| --- | --- | --- |
| Map | Product identity, domains, Standard, catalog, configs, pure authoring plans | Concrete engine globals, installer, daemon |
| Civilization | Content, assets, localization, units, unlocks and their required contributions | Map recipe, mandatory script or process |
| Controller | Native service operations; release app supplies realm entries and registration | Host transport or Play policy in the mod |

Do not derive an authoring kind from each row. Dacia needs content and
unlock validation, not MapGen. A UI script needs realm-specific activation
proof, not necessarily a UI authoring SDK. Start with a release-local
selection for a single consumer. Add a distinct public authoring contract
when there are independent authors or consumers with shared invariants.

### Map authoring contract

1. **Compose a recipe.** [MapGen Core](../../../packages/mapgen-core/src/authoring/recipe/create.ts)
   checks the recipe identity, ordered stages, setup and operation bindings.
   Standard (`src/recipes/standard/recipe.ts` in `packages/swooper-physics`)
   chooses them and owns the resulting behavior. Validate and execute a
   recipe with the headless adapter before introducing any Civ packaging.
2. **Configure a map.** The catalog schema (`src/maps/configs/canonical.ts`)
   fixes the recipe to `standard`. Changing Earthlike's values is not a
   new recipe, project or plugin. A different recipe must be selected by
   each supporting host; Studio's preview worker (`plugins/web/app/mapgen-studio/src/browser-runner/recipeRuntime.ts`)
   does not discover it just because it compiles.
3. **Adapt the output.** Pure setup rules can be game-specific. Capturing
   game globals, binding concrete adapters and attaching run evidence
   cannot be required to declare a recipe. Today's `MapDefinition` in `src/recipes/standard/initial-setup.ts`
   describes a loader declaration, not the minimum recipe contract. Keep
   schema generation and pure file plans with the author. The application
   binds concrete capabilities. A recipe never discovers a checkout.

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

### Source and build outputs

**Where a config is saved and where a mod is built are different questions.**
Swooper admits the data, serializes it and chooses catalog membership. The
daemon binds the config store and deployment process once from its launch
environment. The request supplies a config and save intent, not a directory. Nx declares
the build outputs; there is no Git or workspace selector in the service.

```mermaid
flowchart LR
    Draft["Studio draft"] --> Admit["Swooper: admit and serialize"]
    Admit --> Choice{"Save intent"}
    Choice -->|Current| Store["Write current ID"]
    Choice -->|Save As| New["Create a new ID only"]
    New -->|ID in use| Refuse["Keep draft, skip deploy"]
    New -->|Created| Rev["Saved ID and source SHA-256"]
    Store --> Rev
    Rev --> Overlay["Studio deployment build"]
    Rev --> Gate["Match selection and staged files"]
    Catalog["Shipped catalog"] --> Overlay
    Catalog --> Release["Release build"]
    Overlay --> S["dist/studio-deploy + sibling inventory"]
    Release --> R["dist/mod + sibling inventory"]
    S --> Gate
    R --> Gate
    Gate --> Install["mod-swooper-maps"]
    Draft --> Run["Run in Game"]
    Run --> Temp["mod-swooper-studio-run"]
    classDef source fill:#244e83,color:#fff,stroke:#82bafa
    classDef output fill:#216044,color:#fff,stroke:#62cb95
    class Admit,Catalog source
    class Install,Temp output
```

Save to current can create a first file or update a shipped map. Save As
creates a sibling. Compare the normalized ID with the open draft in Studio,
reserve shipped IDs from Swooper and publish the file only if the name is
free. A collision leaves the draft open. Status and reconnect use the
original request ID. Submitting a corrected name starts a new operation.

The Studio build reads the selected file once. It checks those bytes
against the Save and parses the same bytes. Saving a new ID does not
enroll it in the release. The release
command takes no saved selection. Neither path accepts the other's output.

Each build writes its mode, selection and planned file digests beside the
output tree. Nx tracks both outputs. Only the ordinary build is cacheable.
The daemon checks the saved bytes before the build and again before handing
the plan to the installer. The installer verifies the entire staged tree
under its physical installation claim. A matching
inventory does not establish who built it. Keep the builds and cache trusted.

A failed Save may restore its source only while the same file and bytes remain.
That is not proof of restoring an installation. See the
[installation checks](workspace-qualification.md#exact-catalog-installation).

The daemon adapters in `apps/civ7-daemon/src/runtime/adapters/` own
`swooper-map-config-source.ts` and `studio-run-files.ts`. They currently
use Node for filesystem I/O. [Effect 4 filesystem and path layers](https://linear.app/mateic/issue/HAB-220#comment-11737a78-c8a5-40e6-ae90-99f380a25d49)
are appropriate for portable operations, not a reason to discard precise
file identity or atomic create semantics. Scope temporary paths and handles to the request. Cancellation
must release them without abandoning an authorized rollback. Distinguish
a missing file from denied access. Preserve preimages, modes, link checks
and protection against intervening edits.

Expose the bounded store to Civ 7 Operations, not a general filesystem or a
checkout resource. The provider performs I/O; the workflow decides when
to commit or undo. Nx metadata generation works without a daemon.

### Run in Game delivery

A request ID identifies a directory, not its contents. Two valid requests
can use the same ID and different seeds. Keep the original digest through
generation and installation. Neither process may choose a request based on
its current directory or the latest file.

```mermaid
sequenceDiagram
    participant W as Run workflow
    participant H as Host storage
    participant F as Run format
    participant G as Map generator
    W->>H: Record the admitted launch input
    H->>F: Snapshot, serialize and derive IDs before I/O
    F-->>H: Manifest text and digests
    H->>H: Create once under the bound root
    H-->>W: File reference and original digests
    W->>W: Record materializing with the reference
    W->>H: Start generation
    H->>H: Check path, request and digest
    H->>G: One manifest path
    G->>F: Verify file contents against the request ID
    G->>G: Admit Standard, render and label the script
    G-->>H: Request-local output
    H->>H: Recheck input and compare output to original
```

The format is a library used by both processes. The workflow controls
when to persist; it does not open files. A failed or cancelled write
must not start generation. The generator checks the exact file itself
and never installs the result. Compare the script even after the input
passes its second check: a different manifest can be substituted for
the duration of the build and restored before it returns.

```mermaid
flowchart TD
    A["Civ 7 Operations: admitted request"] -->|One manifest path| B["Swooper: verified output"]
    A -->|Expected digest| C["Compare script to admitted input"]
    B -->|Read generated tree| C
    C -->|Match| D["Recheck staged tree before replacement"]
    C -->|Missing or different| R["Leave installed mod alone"]
    D -->|Changed| R
    D -->|Match| P["Installer: copy outside Mods and compare files"]
    P -->|Partial or changed| R
    P -->|Complete| E["Replace request mod"]
    E -->|Promotion fails| Bk["Restore or retain previous install"]
    E -->|Installed| F["Compare installed tree with generated tree"]
    F -->|Different| X["Stop before launch"]
    F -->|Match| G["Ready for separate game checks"]
    classDef owner fill:#244e83,color:#fff,stroke:#82bafa
    classDef gate fill:#754512,color:#fff,stroke:#efbb71
    classDef stop fill:#812f39,color:#fff,stroke:#fa939b
    classDef ready fill:#19583f,color:#fff,stroke:#76cfac
    class A,B,E owner
    class C,D,P,F gate
    class R,X,Bk stop
    class G ready
```

The script's first line records the manifest the trusted generator used.
Inspect that line and the request markers in the same bytes used to hash
the tree. A matching string elsewhere in the bundle is not a receipt.
These checks detect input drift. They neither authenticate arbitrary
code nor establish which script the game loaded.

The CLI, release app and temporary Studio run pass an explicit destination
to `@civ7/plugin-mods`. Only a host that needs the default supplies platform
and profile values for that calculation. The native helper stages the files
and checks the source and destination again during replacement. The pure
`@civ7/mod-install` plan compares paths and digests without opening files.
A matching copy does not prove promotion, and promotion does not prove
that the game activated the mod.

```mermaid
flowchart LR
    A["Run in Game: generated snapshot"] --> P["Installation plan"]
    B["Stable: plan matching release or Save"] --> P
    G["Generic CLI: source inventory"] --> P
    P --> C["Host copies beside Mods"] --> D["Read final staging tree"]
    P --> V{"Exact files and digests?"}
    D --> V
    V -->|No| K["Keep previous install"]
    V -->|Yes| H["Recheck both paths and promote"]
    H -->|Run in Game| R["Verify installed bytes"]
    classDef plan fill:#dbeafe,stroke:#2563eb,color:#172554
    classDef keep fill:#dcfce7,stroke:#15803d,color:#14532d
    class P,V plan
    class K,R keep
```

Run one writer per destination. Checking that the target directory has
not changed catches a competing replacement during copy; it is not a lock.
Promotion and recovery use separate renames, not a crash-atomic exchange.
Run in Game checks the installed bytes independently before launch.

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
requires the pure authoring surface and its test. The separate
[source](../../../.habitat/blueprints/map-mod-realization/require_map_mod_realization_source_topology/structure.toml)
and [proof](../../../.habitat/blueprints/map-mod-realization/require_map_mod_realization_proof_topology/structure.toml)
rules cover the game build. Preserve their intent. They are
[migration inputs](../../../.habitat/AUTHORITY.md), not authority to add
new families under the old roots.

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
    Map["One Standard recipe"] --> Build["Map build app"]
    Map --> Preview["Studio worker"]
    Map --> CLI["CLI diagnostics"]
    Map --> Run["Daemon run adapter"]
    Build --> Stable["Installed map mod"]
    Run --> Temp["Temporary run mod"]
    Temp -.->|"Requires"| Stable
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
    class Build,CivBuild,Bundle,Run assembly
    class Stable,Temp,Mod,Content artifact
    class World,Shell,Game,Data runtime
```

Arrows show production or use. Blue is source, amber is assembly, green is an artifact and
purple is game execution. Emitted realm scripts do not prove activation.

**Stable and temporary maps.** Preserve [ADR-016](../../system/ADR.md#adr-016-swooper-physics-definition-and-civ7-realization-are-separate-projects).
At `13ef1dcfb` the daemon binds the catalog and the installation once.
Its `src/runtime/adapters/map-realization.ts` replaces the
[Studio launcher](https://github.com/mateicanavra/civ7-modding-tools/blob/a1418d209634f0d11639461593120e3f995cd521/apps/mapgen-studio/src/server/studio/engines.ts).
Save builds the stable catalog, checks the saved revision again and
promotes the verified files. The temporary producer still calls the
map app's `gen:run-manifest`. Its four-file plan depends on the installed
`swooper-maps` module and must never replace it. Production Run refuses
before writing because the host cannot yet identify the launched save.
Prove a separate producer without the release app before retiring that target.
Keep the concrete engine binding with the map entry as
[ADR-019](../../system/ADR.md#adr-019-concrete-civ7-map-adaptation-belongs-to-the-mod-realization)
requires.

**One executable definition.** Studio's preview worker (`plugins/web/app/mapgen-studio/src/browser-runner/recipeRuntime.ts`),
[CLI diagnostics](../../../plugins/cli/topics/mapgen/src/commands/mapgen/diagnostics/dump.ts)
and the release app's `src/runtime/map-script/entrypoint.ts`
consume the same `@swooper/swooper-physics/standard` export.
The interpreter can be a support package. The selected stages, domains,
configuration and catalog are the product. Require the same recipe and
configuration revision in all three hosts, including synchronous offline
game execution. Do not duplicate the recipe, move it into the release app
or wrap it in a service getter just to satisfy a directory rule.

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

Keep `standard` (recipe), `swooper-earthlike` (configured map) and
`swooper-maps` (installed mod) distinct. Removing the build app must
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
