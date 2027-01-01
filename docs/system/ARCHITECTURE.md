# Architecture

## Model

Start with the action a caller requests. The app supplies access to a
host, a plugin presents the action and a service owns the decision when
callers must agree. Offline preview can run entirely in a browser worker.
Installing a draft needs one service to coordinate competing writes.

## Studio and map deployment

**You chose Play for draft A. Studio lost the reply. You changed the
game seed to make draft B, and Civ shows a turn. Which draft ran?**

Studio submitted only A. It can recover what happened to that request
if Operations recorded the result. The turn tells you a game is running.
Even matching seeds and a matching script path cannot establish which
revision is on screen.

1. **Preview A.** In this example the game seed is `-456`.
   The [Studio worker](../../plugins/web/app/mapgen-studio/src/browser-runner/pipeline.worker.ts)
   runs the selected recipe offline. A lens change or hex selection can
   reuse the result. A recipe can also produce a trace without visual layers.
2. **Choose Play in local Studio.** The [editor](../../plugins/web/app/mapgen-studio/src/app/hooks/useRunInGameLaunch.ts)
   takes the current draft, even if the preview is older. Before sending
   `runInGame.start` it [stores the request](../../plugins/web/app/mapgen-studio/src/features/runInGame/session.ts)
   in the submitting tab with a new ID, the issuing host’s identity and
   the submitted inputs, including both seeds.
3. **Admit and run A.** The [Local API](../../plugins/server/internal/civ7-local/src/api.ts)
   authenticates the caller and forwards the request to
   [Civ 7 Operations](../../services/civ7-operations/src/client.ts).
   If Operations admits the request, it excludes competing writes and
   [coordinates the launch](../../services/civ7-operations/src/service/model/policy/run.ts).
   The [daemon](../../apps/civ7-daemon/src/runtime/composition.ts) supplies
   the installation and game access. It replaces only the draft script
   already registered by the Controller mod. The daemon uses its
   [Tuner connection](../../apps/civ7-daemon/runtime/profiles/local.ts)
   to call the Controller client’s [setup and Start methods](../../apps/civ7-daemon/src/runtime/adapters/studio-start.ts).
   The [shell Controller](direct-control/GAME-DOOR-INVARIANT.md#play-the-current-studio-draft)
   applies and checks setup before asking Civ to start.
4. **Edit after the lost reply.** The author changes the game seed to `789`.
   [Checking the submitted attempt](../../apps/mapgen-studio/README.md#recover-a-play-request)
   sends `runInGame.status` with A’s ID, original host and inputs,
   including `-456`. The editor keeps `789`. Checking never repeats Start.
   A later Play for B gets a new request ID.

### Which read answers which question?

| Question | Path | What the result establishes |
| --- | --- | --- |
| Did A finish? | Submitting tab → Local API → [Operations lookup](../../services/civ7-operations/src/service/model/policy/ownership.ts) | A matching receipt must have left `running` and report `settled: true`. Civ’s answer to Start can still be unknown. |
| What work is visible to this caller? | [`game operations current`](cli/OPERATIONS.md#check-shared-activity) → Local API → Operations | Active and recent work can include a different request. An empty list cannot settle A. |
| What seeds does Civ report now? | [Read Civ seeds](../../apps/mapgen-studio/README.md#watch-a-game) → Local API → Play reader, or [`game map summary`](cli/game-observations.md#recover-the-current-map-and-game-seeds) → Play reader inside the CLI | Both call `map.summary` through Play. Only Studio needs the daemon for this read. Both need a verified player in Civ. |
| What did the latest map load record? | [`game local-data inspect --map-generation`](cli/game-observations.md#inspect-a-map-load-without-a-controller) → local log files | Look for a completion record or a script error. The CLI can inspect a saved copy with Civ and the daemon closed. |

**What if the daemon restarted?** Operations can still return the original
receipt for the same caller, game, project and installation. If the new
daemon uses a different Mods directory, even an identical request ID
and payload cannot settle A. A missing receipt leaves admission
unknown. Only the original host can withdraw
a request that has yet to be admitted.

A positive response from Civ’s Host call acknowledges Start. It cannot
identify the loaded world. See [how to test lost replies](studio/verification.md#verify-play-and-lost-replies)
and [why a reload can match the same evidence](../projects/civ7-capability-realization/native-execution.md#which-launch-produced-this-map).

**Save & Deploy is separate.** [Saving a named map](../../apps/mapgen-studio/README.md#save-a-map)
also goes through Operations. The daemon writes the project file and
installs the recipe’s shipped maps plus that revision. Saving another
variant can displace the first from the installation while both project
files remain. [Checking the installation](../../apps/mapgen-studio/README.md#check-installation)
compares files now. [Recovering a Save](../../apps/mapgen-studio/README.md#recover-a-save)
checks what happened to that write. If the project copy is uncertain,
[preserve the copies](studio/save-recovery.md) before writing again.

## Authority

Choose where to make a change by asking what it should affect.

| Change | Owner | What stays independent |
| --- | --- | --- |
| Change how a recipe ranks terrain | The recipe **package** supplies the algorithm. [MapGen Core](libs/mapgen/MAPGEN.md) compiles and runs it. | Hosts supply setup and adapters. The recipe never installs a mod. |
| Change how callers select a named Tuner state | The [Tuner **resource**](../../resources/civ7-tuner/contract.ts) defines the interface, lifetime and failures. | Callers use the same contract across providers. |
| Change how the local socket connects or closes | The [socket **provider**](../../resources/civ7-tuner/providers/local-socket/) opens, interrupts and releases the connection. | Connecting grants no permission to act for a player. |
| Decide whether a second write may start | The Operations **service** owns admission, execution and receipts. | Studio and the CLI use public clients. Neither can bypass the writer. |
| Change how a command or page presents a result | A [CLI topic](../../plugins/cli/topics/game/src/index.ts), [web interface](../../plugins/web/app/mapgen-studio/) or server **plugin** adapts the service for its caller. | The service keeps its policy and private implementation. |
| Select a provider or supply a client | The **app** composes plugins, binds clients and owns startup and shutdown. | Changing the daemon’s provider leaves the independent CLI profile intact. |

The [CLI app](../../apps/cli/civ7.app.ts) registers command topics and
supplies a Local API client for shared actions, a
[Play reader](../../apps/cli/src/runtime/adapters/play.ts)
for independent game reads and a host for local inspection. Its
[profile](../../apps/cli/runtime/profiles/local.ts) selects filesystem and
Tuner providers. The [daemon profile](../../apps/civ7-daemon/runtime/profiles/local.ts)
selects its own Tuner provider. Both hosts bind the public Controller
client through the [Controller link](../../packages/civ7-controller-link/src/index.ts).
For example, [Studio’s seed read](../../plugins/web/app/mapgen-studio/src/app/hooks/useReportedSeeds.ts)
and the [CLI summary](../../plugins/cli/topics/game/src/commands/game/map/summary.ts)
reach the same [Play policy](../../services/civ7-play/src/service/modules/map/model/policy/observation.ts)
through those separate connections.

## Durable Boundaries

- **Play has two meanings.** The Studio button submits a draft to Operations.
  The [Play service](../../services/civ7-play/src/client.ts) interprets game
  state for a player and decides which gameplay actions to offer. Controller
  performs native operations inside Civ’s shell or game UI. A service client
  alone cannot reach either context.
- **Game knowledge.** Generated declarations and map policy derive from
  identified sources. A declaration cannot establish that a method is
  available in a running game. A map artifact records a computation.
  A live observation belongs to the game instance and document that answered.
- **Native access.** The former `services/civ7-control`,
  `packages/civ7-direct-control` and raw `game exec` command are retired.
  Camera control and window capture remain deferred for map authors.
- **Mod authoring.** Authors supply content and release requirements.
  `@civ7/mod-format` renders supplied manifests and English text without
  filesystem access. The release app selects what to stage. Installation,
  loader selection and live behavior each require separate evidence.

## From recipe to selectable map

Studio and the CLI discover recipes and shipped presets through
[the map catalog](../../packages/mapgen-catalog/src/catalog.ts). A saved variant is a complete project file.
Opening it validates the named recipe and settings. Only creating a new
draft or editing a preset can supply defaults.

The [release app](../../apps/map-releases/src/products/releases.ts) selects
what ships together. One optional Civ VII Map Pack installs maps
from both recipes without either standalone mod or Controller. Players
can also keep the standalone mods installed. Pack labels distinguish
the choices, and each choice resolves to its own module and script.

```mermaid
flowchart TB
    A["Authored recipe and named maps"] --> C["Editor and CLI catalog"]
    C --> H["Offline preview or inspection"]
    F["Saved project variant"] --> H
    A --> D["Standalone release membership"]
    A --> P["Explicit pack selection"]
    F -->|Only if selected| P
    D --> B["Map releases app"]
    P --> B
    B -->|Named build| S["Swooper or Heartlands mod"]
    B -->|Pack build| K["Civ VII Map Pack"]
    D --> M["Daemon builds one catalog with the saved revision"]
    F -->|Save and Deploy| M
    M --> S
    L["Studio Play"] -->|Local API| O["Operations directs the daemon"]
    O --> T["Controller draft script"]
    S --> G["Civ VII loads one registered script"]
    K --> G
    T --> G
    G --> R["Core runs the selected recipe with host setup"]
    H --> R
    classDef authored fill:#234f82,color:#fff,stroke:#83b8f4
    classDef host fill:#19583f,color:#fff,stroke:#76cfac
    classDef evidence fill:#754512,color:#fff,stroke:#efbb71
    class A,C,F,D,P authored
    class H,B,M,L,O,G,R host
    class S,K,T evidence
```

The [file plans](../../packages/map-realization/README.md) separate the
standalone catalog, pack and temporary script. Each host compiles from its
own setup. The [game adapter](../../packages/mapgen-game/README.md) uses
the initialized grid and the native seed or the draft’s embedded map
seed. The recipe determines which other inputs it needs.
Standard uses game options and player evidence.
Heartlands ranks placement candidates and the game checks eligibility.
A preview can show a forecast without claiming that the game placed
those resources or players.

[Swooper Physics](../../packages/swooper-physics/habitat.toml) defines
Standard and [Orison](../../packages/orison-heartlands/habitat.toml) defines
Heartlands. Both use the package blueprint with the `kind:mod` project tag.
To change the algorithm, [write a recipe](libs/mapgen/tutorials/write-a-recipe.md).
To ship an existing variant, [change pack membership](mods/map-releases.md#include-a-saved-variant).
For a playable example, [install Heartlands](mods/orison-heartlands.md)
and reroll. Verify which script ran on each start.

## Atlas and browser execution

The [Atlas site](../../apps/civ7-atlas/README.md) serves a reader. Its
[web plugin](../../plugins/web/app/civ7-atlas/src/index.ts) loads a shelf
and the selected Markdown document relative to the site. Images and
links resolve from the document. Editing a chapter or adding a photograph
does not require a site build. The host chooses the shelf and who can
reach it. Neither choice changes the reader.

An interactive study is a linked page. It can bundle its own recipe and
worker. The reader treats Markdown as content. A static chapter
does not need the study, Studio or the daemon to run.

Studio and an interactive study can share recipe execution. A study
can return a finished world for one seed. Studio streams progress and
layers and can cancel a run. Both can use the same MapGen Core recipe
machinery and headless adapter. Compile and execute inside the worker
using the plan's setup. Send data to the page. Keep recipe functions
and live adapter instances inside the worker. Share a worker entry only
when both callers need the same inputs, outputs and lifecycle.

## Construction Gate

The [workspace manifest](../../package.json) pins the Habitat CLI and the
[Operations manifest](../../services/civ7-operations/package.json) selects
the SDK. A construction check can establish that the selected components
fit together. [Choose a behavior check](TESTING.md#choose-a-check) to show
what the caller can actually do. A simulated game cannot verify an installed mod.

For a design change, compare the [intended ownership](../projects/civ7-capability-realization/SYSTEM-MODEL.md#mapgen-realization-chains)
with current callers and [recorded qualifications](../projects/civ7-capability-realization/workspace-qualification.md).
A proposed component or an earlier trial alone cannot establish current behavior.

## Component Guides

- [Studio](../../apps/mapgen-studio/README.md) and [Studio verification](studio/verification.md)
- [CLI](cli/OPERATIONS.md) and [Controller access](direct-control/GAME-DOOR-INVARIANT.md)
- [MapGen](libs/mapgen/MAPGEN.md), [Swooper Physics](mods/swooper-maps/architecture.md) and [map releases](mods/map-releases.md)
- [Mod authoring SDK](sdk/overview.md) and [native engine evidence](direct-control/SIEVE-ENGINE-REFERENCE.md)
