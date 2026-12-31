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
| Plugin | CLI/API/web/workflow/mod-definition projection | Reusable product truth, private service implementation, process lifetime |
| App | Runtime configuration, provider selection, ready-capability acquisition, public-client binding, plugin mounting, native role entrypoints, qualified adapters, process lifetime, and realization proof | Reusable semantics, provider implementation, or a second service contract |

Every relation must read in one direction: `defines`, `derives`, `acquires`,
`selects`, `binds`, `calls`, `projects`, `realizes`, `observes`, or `proves`.
Imports are evidence of those relations, not the architecture itself.

## Durable Boundaries

- Official Civ7 resources are identified source evidence. Generated types and
  policy are deterministic derived contracts, not runtime truth.
- A definition owns authored content. The release application selects loader
  actions, dependencies and payloads. `@civ7/mod-format` renders the supplied
  manifest and English text without filesystem access. The application owns
  packaging, installation and live proof. The community-derived SDK is a
  legacy builder surface, not the authority for what the game loads.
- MapGen Core owns generic authoring and execution mechanics. Swooper Physics
  owns its domains, recipe, product diagnostics, metrics, trace, and
  visualization.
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

## Studio and map deployment

- The [Studio app](../../apps/mapgen-studio/README.md) hosts the web plugin.
  The plugin owns the draft, the Local API client and the
  [offline preview worker](../../plugins/web/app/mapgen-studio/src/browser-runner/pipeline.worker.ts).
  **Run** executes Standard with the headless adapter.
- The [daemon](../../apps/civ7-daemon/src/runtime/composition.ts) authenticates
  callers. Its [Local API](../../plugins/server/internal/civ7-local/src/api.ts)
  exposes internal oRPC procedures to Studio and the CLI.
  [Civ 7 Operations](../../services/civ7-operations/src/client.ts) owns
  authorization, admission and the outcome of each Save.
- [Swooper map realization](../../packages/swooper-map-realization/src/index.ts)
  supplies a file plan using the same game program for the standalone release
  and **Save & Deploy**. The [release app](../../apps/swooper-physics-map-mod/src/build.ts)
  stages the shipped catalog. During Save, the daemon holds an exclusive
  installation claim while its
  [daemon adapter](../../apps/civ7-daemon/src/runtime/adapters/map-realization.ts)
  deploys the current project versions of those maps plus the selected map.
- **Start** requires an explicit [local draft session](../../apps/mapgen-studio/README.md#local-draft-session).
  The default daemon refuses it before writing. In a local session,
  Operations owns admission and the outcome of the original request.
  Starting a draft does not replace the named catalog. An observed turn
  does not [identify the loaded revision](../projects/civ7-capability-realization/native-execution.md#which-launch-produced-this-map).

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
