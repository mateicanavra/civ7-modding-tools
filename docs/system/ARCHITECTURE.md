# Architecture

## Model

Civ7 Modding Tools composes actor-facing capabilities through six system
roles:

```text
pure package or product definition
  -> managed foreign capability where needed
  -> semantic service where product transitions exist
  -> caller projection
  -> qualified app composition and native host entrypoint
  -> external system and owner-issued evidence
```

The chain is not mandatory ceremony. Pure authoring may stop at a package or
definition. A service is earned only by semantic capability authority. A
resource is earned only by acquired foreign lifecycle. A workflow is earned
only when work must outlive one request.

## Authority

| Role | Owns | Does not own |
| --- | --- | --- |
| Package | Pure contracts, algorithms, parsing, planning, comparison, static policy | Host acquisition, product write authority, projection, process startup |
| Resource | Provider-neutral external-capability contract, lifecycle vocabulary, ready value, and typed failures | Concrete acquisition, product policy, caller projection, or provider selection |
| Provider | One concrete acquisition, health, interruption, and release implementation | Product policy, provider selection, process composition, or caller UX |
| Service | Semantic facts, admission, policy, transitions, correction, private implementation, public client | Transport mounting, provider selection, process startup |
| Plugin | CLI topics, server API routes and web interfaces | Reusable product truth, private service implementation, process lifetime |
| App | Runtime configuration, provider selection, ready-capability acquisition, public-client binding, plugin mounting, native role entrypoints, qualified adapters, process lifetime, and realization proof | Reusable semantics, provider implementation, or a second service contract |

Every relation must read in one direction: `defines`, `derives`, `acquires`,
`selects`, `binds`, `calls`, `projects`, `realizes`, `observes`, or `proves`.
Imports are evidence of those relations, not the architecture itself.

## Durable Boundaries

- Official Civ7 resources are identified source evidence. Generated types and
  policy are deterministic derived contracts, not runtime truth.
- Authors own content and declare release requirements. The release app
  selects the package to stage. `@civ7/mod-format` renders supplied
  manifests and English text without filesystem access. Installation,
  loader selection and live behavior each require their own evidence.
- Portable map definitions use the package blueprint with the `kind:mod`
  project tag. See [Swooper Physics](../../packages/swooper-physics/habitat.toml)
  and [Heartlands](../../packages/orison-heartlands/habitat.toml). A release
  selects maps from these definitions; a recipe doesn't install its own mod.
- Core compiles and executes the recipe. Swooper Physics owns Standard
  and its presets. Orison owns Heartlands, including its controls,
  landscape model, placement preferences and offline forecast.
- A MapGen artifact is deterministic pipeline truth. A Civ7 readback is
  epoch-scoped engine observation.
- `services/civ7-controller` owns typed mechanical Civ7 operations executed as
  TypeScript inside the dedicated controller mod. Qualified host apps acquire
  the selected Tuner provider and bind the controller's public client through a
  bounded transport that carries typed envelopes without regenerating operation
  bodies. `services/civ7-play` owns actor-facing attention, planning, gameplay
  decisions, reconciliation, no-repeat policy, and next-action meaning while
  consuming only that public controller client.
- The former `services/civ7-control` and `packages/civ7-direct-control`
  containers and the raw [`game exec` command](cli/OPERATIONS.md#game-commands)
  are retired. Native camera control and window capture remain deferred
  for map authors.
- The CLI app owns oclif startup and topic registration only. Topic plugins own
  command UX and call public clients or qualified adapters.

## From recipe to selectable map

Studio and the CLI discover recipes and shipped presets through
`@civ7/mapgen-catalog`. A saved variant is a complete project file.
Opening it validates the named recipe and settings. Only creating a new
draft or editing a preset can supply defaults.

The [release declaration](../projects/civ7-capability-realization/habitat-migration-design.md#map-releases)
chooses what ships together. One optional Civ VII Map Pack installs maps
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
    L["Studio Play"] --> T["Controller draft script"]
    S --> G["Civ VII loads one registered script"]
    K --> G
    T --> G
    G --> R["Core runs the selected recipe with host setup"]
    H --> R
    classDef authored fill:#234f82,color:#fff,stroke:#83b8f4
    classDef host fill:#19583f,color:#fff,stroke:#76cfac
    classDef evidence fill:#754512,color:#fff,stroke:#efbb71
    class A,C,F,D,P authored
    class H,B,M,L,G,R host
    class S,K,T evidence
```

Each host compiles from its own admitted setup. In the game, the map
script captures the current seed and grid. The recipe determines which
other inputs it needs. Standard uses game options and player evidence.
Heartlands ranks placement candidates and the game checks eligibility.
A preview can show a forecast without claiming that the game placed
those resources or players.

The [execution contract](../projects/civ7-capability-realization/SYSTEM-MODEL.md#mapgen-realization-chains)
describes how to add a recipe and prove that all consumers ran it.
For a playable example, [install Heartlands](mods/orison-heartlands.md)
and reroll. Verify which script ran on each start.

## Studio and map deployment

- **Preview.** The [worker](../../plugins/web/app/mapgen-studio/src/browser-runner/pipeline.worker.ts)
  executes the selected recipe offline. The editor can change a lens or
  select a hex without regenerating the map. A recipe may produce a trace
  with no visual layers.
- **Save & Deploy.** The [daemon](../../apps/civ7-daemon/src/runtime/composition.ts)
  authenticates the caller and binds the project and installation. Its
  [Local API](../../plugins/server/internal/civ7-local/src/api.ts) projects
  [Operations](../../services/civ7-operations/src/client.ts), which owns the
  writer and the request outcome. The daemon reinstalls all declared
  members plus the selected revision once. A later Save of a different
  variant can displace the first from that mod. Both source files remain.
- **Try a draft.** An explicit [local authoring session](../../apps/mapgen-studio/README.md#local-draft-session)
  needs a compatible temporary registration. A draft leaves the named
  release untouched. Changing recipes cannot redirect a pending Save or
  Start. Check the original request separately. An observed turn cannot
  [identify the loaded revision](../projects/civ7-capability-realization/native-execution.md#which-launch-produced-this-map).

## Atlas and browser execution

The [Atlas site](../../apps/civ7-atlas/README.md) serves a reader. Its
[web plugin](../../plugins/web/app/civ7-atlas/src/index.ts) loads a shelf
and the selected Markdown document relative to the site. Images and
links resolve from the document. Editing a chapter or adding a photograph
does not require a site build. The host chooses the shelf and who can
reach it. Neither choice changes the reader.

An interactive study is a linked page. It can bundle its own recipe and
worker. The Markdown is content, not a module loader. A static chapter
does not need the study, Studio or the daemon to run.

Share **execution**, not the two sites' UI or worker protocols. A study
can return a finished world for one seed. Studio streams progress and
layers and can cancel a run. Both can use the same MapGen Core recipe
machinery and headless adapter. Compile and execute inside the worker
using the plan's setup. Exchange data with the page, not recipe functions
or live adapter instances. A shared worker entry makes sense only when
two callers actually need the same inputs, outputs and lifecycle.

## Construction Gate

The shared Habitat platform defines how components are constructed.
See the [workspace manifest](../../package.json) for the CLI pin and
the [Operations manifest](../../services/civ7-operations/package.json)
for the matching SDK dependency.

Current behavior, accepted destination ownership, constructibility, migration,
and proof remain separate claims. The normative packet, exact source corpus,
and proof ledger are under
[Civ7 Capability Realization](../projects/civ7-capability-realization/).

## Component Guides

- [SDK](sdk/overview.md)
- [CLI](cli/OPERATIONS.md)
- [MapGen](libs/mapgen/MAPGEN.md)
- [Swooper Physics](mods/swooper-maps/architecture.md)
- [Civ7 Controller And Access Invariant](direct-control/GAME-DOOR-INVARIANT.md)
- [Native Civ7 Engine Evidence](direct-control/SIEVE-ENGINE-REFERENCE.md)
