# Ownership Boundaries

Use this reference to place a capability after its actor outcome and sole fact
writers are known. The sealed topology remains normative; this is a compact
routing map, not a status ledger.

## Shared Kind Authority

Do not derive generic kind law from this file. Use the installed Habitat pack
for selected package, resource, provider, service, plugin and app structure.
The sealed Civ7 topology defines the product relationships below.

## Package Ownership

Use the system relationships in `TOPOLOGY.md` and check current paths
in the workspace view of `habitat-architecture.md` before placing source.

| Package | Durable ownership |
| --- | --- |
| `packages/civ7-game-api` | Generated, state-scoped official Civ7 API declarations and provenance |
| `packages/civ7-adapter` | Portable engine-adapter contract, static capability vocabulary, and headless simulation (recorders belong in tests); ambient engine implementation belongs to a qualified realization |
| `packages/civ7-map-policy` | Pure official-source-derived setup, placement, legality, and map facts |
| `packages/civ7-mod-install` | Pure rendered-tree admission, comparison, digest, replacement planning, and receipt construction over caller-supplied observations |
| `packages/mapgen-core` | Canonical steps, settings binding, setup admission, plan authority, execution, artifacts and trace |
| `packages/mapgen-catalog` | [Compose public entries](../../../../docs/projects/civ7-capability-realization/TOPOLOGY.md#map-composition), list presets and load the selected definition on demand |
| `packages/mapgen-game` | Portable map definition and ordered proposal effect. Use `/registration` for file plans, `/compiler` in builds and `/loader` in game scripts. |
| `packages/swooper-physics` | Standard recipe, domains, settings, setup projection, presets and authored evidence |
| `packages/orison-heartlands` | Model, controls, placement preferences, forecasts and inspection projections |
| `packages/map-realization` | Combine selected membership, declared contributions and emitted program bytes for named packages and the registered Studio draft script |
| `packages/mapgen-diagnostics` | Product-neutral diagnostic evidence, binary admission, dump/diff, and qualified publication mechanics |
| `packages/mapgen-metrics` | Product-neutral measurements, summaries, projections, and target-evaluation mechanics |
| `packages/mapgen-viz` | Environment-neutral visualization representations, geometry, projection, and injected materialization |
| `packages/mapgen-cartography` | Draw supplied cells on a canvas and resolve a point to the original hex. The caller owns selection, camera and lens meaning. |
| `packages/mapgen-config` | Portable configuration envelope, identity, admission, snapshot, and serialization vocabulary |
| `packages/mapgen-studio-ui` | Reusable components and styles, not browser routes, providers, or process authority |
| `packages/civ7-mod-format` | Manifest and payload rendering; the community-derived SDK is not engine authority |
| `packages/studio-run-workspace` | Pure paths, manifests, correlation, marker, and comparison mechanics over supplied values |

A package may support several owner chains. Reuse does not give it semantic
product authority or permission to hide filesystem, socket, engine-global, or
process effects.

Pure saved-configuration parsing and product-neutral schema mechanics are
package concerns if needed. Do not assume either has a dedicated project.

## Managed External Capabilities

### Tuner

- `resources/civ7-tuner` owns provider-neutral session value, epoch, health,
  raw-command, and foreign-failure vocabulary.
- `resources/civ7-tuner/providers/local-socket` owns connection, reconnect,
  execution, health, interruption, and release mechanics.
- The host selects the provider and supplies its ready execution capability
  to `packages/civ7-controller-link`. Only the game constructs the Controller
  client. Both sides validate values from `packages/civ7-controller-wire`.
- The binding carries typed envelopes, correlation, realm/boot validation, and
  the live-proven completion mechanism only. It never regenerates a mature
  operation body.
- The controller owns native Civ7 semantics; Play owns gameplay meaning.
  Neither resource nor provider owns either.

### Window Capture

- `resources/window-capture` owns generic selected-window capture value and
  failure vocabulary.
- `resources/window-capture/providers/macos-screencapturekit` owns
  ScreenCaptureKit, permission translation, helper execution, child
  supervision, capture, interruption, and release.
- Window capture is generic diagnostic or qualified app evidence. It is not a
  Controller or Play dependency and does not acquire controller semantics.
- Civ7 matching, evidence interpretation, app activation, and restart remain
  qualified app concerns, not generic capture-resource policy.

## Semantic Services

For a new procedure or plugin route, [compare siblings and trace the caller](service-callers.md)
before adding a module.

### Civ7 Controller

`services/civ7-controller` owns typed native observation, check, and
single-dispatch operation semantics executed inside Civ7. Its outer modules
follow official Civ7 runtime realms and APIs; narrower city, diplomacy,
notification, player, progression, turn, and unit nouns stay nested beneath
the game boundary rather than becoming peer platform domains.

The service contract exposes bootstrap-issued API version, realm, and boot
identity alongside exact native evidence, refusal, failure, and uncertainty.
Its TypeScript implementation and private router are bundled into the
dedicated controller mod. It acquires no Tuner or window-capture capability,
executes no caller-authored JavaScript, owns no actor strategy or gameplay
reconciliation, and mounts no host transport. A named controller operation may
perform bounded native observation required by its own contract, but never
replays a mutation or decides actor meaning.

### Actor-Facing Play

`services/civ7-play` owns actor-facing modules such as attention, city,
diplomacy, notifications, progression, planning, turn, and unit only where
baseline behavior proves the capability:

- actor-facing situation and observation;
- checks and semantic requests;
- gameplay reconciliation and no-repeat policy;
- next lawful action.

The host projects typed Controller calls from the selected Tuner resource.
Play policy receives those calls without a socket or private Controller code.
Narrower gameplay nouns compose beneath play rather than becoming peer
foundational services.

### Civ 7 Operations

`services/civ7-operations` owns request-correlated Save & Deploy, Studio Play,
autoplay and player session actions. One writer admits competing requests,
orders work and tracks phase evidence through cleanup. Operations owns the
records, retention, adoption, cancellation, timeouts and reconciliation
across daemon restarts. It delegates player decisions to Play.

The daemon supplies one host port, `OperationsAdapters`, for target ownership,
records, realization and observations. Operations declares Play as its service
dependency. Studio Play requires a host observation tied to its launch. Operations
does not own recipe truth, filesystem effects, deployment receipts, controller
semantics, HTTP projection, or app startup.

## Projection Plugins

- `plugins/cli/topics/{data,docs,game,git-mod,mapgen}` own command names,
  flags, parsing, help, command-local presentation, and calls to app-bound
  public capabilities.
- `plugins/server/internal/civ7-local` owns its caller-shaped contract, request
  context, projection, public caller client, and server-registration face. It
  delegates shared work only to Civ 7 Operations. For the independent
  [seed read](service-callers.md#trace-a-manual-seed-read),
  it uses a bound Play reader. That grant cannot start autoplay.
- `plugins/web/app/mapgen-studio` owns browser views and interactions over
  public API and definition clients. It does not own the retained Studio
  component package.

A projection preserves the owner result vocabulary. A caller-specific API
grouping does not merge the services it projects or select a general-purpose
API for another caller.

## Apps And Qualified Adapters

### CLI App

`apps/cli` owns the managed process, sole topic-membership
declaration, command-scope capability binding, provider selection when needed,
and idempotent finalization. Topic plugins keep command ownership.

### Studio and the Civ 7 Daemon

`apps/mapgen-studio` selects the web plugin. Its browser worker runs
offline preview. Neither acquires Tuner nor coordinates shared writes.

`apps/civ7-daemon` binds providers, mounts the Local API and owns process
lifetime. Its `src/runtime/adapters/map-realization.ts` supplies physical
effects to Civ 7 Operations. Save installs the selected named revision.
Studio Play replaces only the registered draft script in the Controller
add-on. The holder of the installation claim performs the write.
An adapter receipt alone cannot establish the operation outcome.

### Map release and authoring hosts

[Map releases](../../../../apps/map-releases/AGENTS.md) stages Swooper,
Heartlands and an optional [mixed pack](../../civ7-mapgen-workstream/SKILL.md#build-a-mixed-map-pack)
as independent mods. The app selects members. [Map realization](../../../../packages/map-realization/README.md)
supplies shared programs and file plans under the [map contract](../../../../docs/projects/civ7-capability-realization/SYSTEM-MODEL.md#mapgen-realization-chains).
Keep recipe choices in declarations so a consumer needs no recipe-specific branch.

For Studio Play, check that the enabled Controller registration supports
the planned script and dependencies. For Save, verify the whole mod,
including siblings. For recovery, use the original request even after a
recipe switch. Never apply that result to an unrelated draft.

### Controller Mod Realization App

`apps/civ7-controller-mod` packages the Controller UI with the stable
`{civ7-controller}/maps/studio-run.js` registration. This is the only add-on
needed for local [Studio Play](../../civ7-operational-debugging/references/debugging-workflow.md#studio-play-is-unavailable).
It bundles `services/civ7-controller`, supplies the
versioned shell/game ingress, creates realm/boot instance identity, and keeps
generated, installed, loader, and live proof separate. It owns no Play policy
or host Tuner lifecycle.

## Required Deletions

- The legacy control facade and direct-control convenience shape have no target
  owner. Preserve their capability inventory only as migration evidence.
- Consumers use the selected public clients. Keep service contracts,
  routers and module schemas private. Do not recreate a forwarding facade.
- Tuner acquisition leaves services and ordinary commands.
- Gameplay policy leaves the controller.
- Semantic operation state leaves Local API and host code for Civ 7 Operations.
- Physical realization effects leave Civ 7 Operations and remain in the
  daemon adapter.

## Documentation And Evidence

The sealed project packet owns the accepted model. Upstream Habitat owns
selected shared-kind law. Civ7 retains qualified product overlays.
Global vendor skills plus exact installed source own generic
Effect/oRPC mechanics. Canonical docs receive promoted stable knowledge.
Current source, tests, generated files, and live checks remain scoped
evidence; none can silently reassign an owner.
