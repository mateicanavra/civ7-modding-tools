---
name: civ7-orpc-control-architecture
description: |
  Use in the Civ7 Modding Tools repo when designing, migrating, or reviewing
  Civ7 oRPC service boundaries, service clients, API projections, app binding,
  or durable-workflow candidates. Trigger phrases include "where should this
  oRPC router live", "which Play methods can this API call", "should this service mount
  HTTP", "how does the daemon bind a reader", "can this API expose the service router",
  "does this need Inngest", and "trace the reported seeds route". This is a Civ7 ownership
  and proof overlay; generic oRPC, Effect, and Inngest mechanisms belong to the
  global dev skills.
---

# Civ7 oRPC Architecture Overlay

## Purpose

Use this guide to decide which Civ VII service owns an outcome, which
client the caller can use and what the evidence proves.

For changes to what a player can conclude from a result, start with
[product authority](../civ7-product-authority/SKILL.md). For live play instructions use
[civ7-play-game](../civ7-play-game/SKILL.md). For ownership, trace the call
using the [application boundaries](../../../docs/projects/civ7-capability-realization/habitat-migration-design.md#application-boundaries),
[service and caller contracts](../../../docs/projects/civ7-capability-realization/habitat-migration-design.md#service-and-caller-contracts)
and [relationship proof](../../../docs/projects/civ7-capability-realization/TOPOLOGY.md#relationship-proof).
Check the selected revision before claiming a route is available.

## Vendor Authority

| Need | Load |
| --- | --- |
| oRPC contracts, routers, middleware, clients, handlers, links, or testing | Global `dev:orpc` |
| An Effect computation crossing an oRPC procedure boundary | Global `dev:effect-orpc` and `dev:effect-ts` |
| A genuinely durable workflow | Global `dev:inngest`; also `dev:effect-inngest` when Effect participates |

Those global skills own all generic syntax and lifecycle guidance. Before
selecting any concrete mechanism, identify the installed package tuple from
the workspace manifest and lockfile, inspect that exact package's published
source and declarations, and prove the choice with a discriminating type or
lifecycle fixture. Do not infer an API from another prerelease, a transitive
dependency, or remembered examples.

## Destination Boundaries

### Services and callers

Use each service’s `./client` entry. Keep service contracts, routers, schemas
and procedure DTOs private. Check the actual selection on the bound client.

| Decision | Follow this path |
| --- | --- |
| Which native operation ran, and in which document? | [Controller](../../../services/civ7-controller/AGENTS.md) executes inside Civ VII. The host uses the typed Controller link over its selected Tuner resource. |
| What can this player conclude or do next? | [Play](../../../services/civ7-play/AGENTS.md) interprets Controller evidence. Independent CLI reads use `makePlayReader` in the CLI process. |
| May a shared action proceed or be repeated? | [Civ 7 Operations](../../../services/civ7-operations/AGENTS.md) owns admission, records and reconciliation for Save and Deploy, Run in Game and contested autoplay. Studio and CLI reach the same writer through the authenticated Local API. Only Operations receives Play’s autoplay methods through `makePlay`. |
| Which seeds does the connected game report? | CIV-127 selects one authenticated Local API read, `control.reportedSeeds` → Play reader `map.summary`. See the [manual map summary](../../../docs/projects/civ7-capability-realization/habitat-migration-design.md#manual-map-summary). |

### Local API and apps

The [Local API](../../../plugins/server/internal/civ7-local/src/api.ts)
owns caller contracts, authentication and explicit delegation. Project only
the selected route. A bound reader does not publish its sibling procedures.
Neither managed Play selection exposes `turn.request`.

The [daemon](../../../apps/civ7-daemon/src/runtime/composition.ts) composes
the writer, ready dependencies and host adapters. For CIV-127, both Play
selections share its managed Controller and Tuner connection. Provider selection,
host lifetime and disposal belong to the app. Keep native dispatch in the
game and gameplay decisions in Play.

### Durable Workflows

No Civ7 workflow is selected merely because an operation has several steps.
Admit one only when work must survive a request or process and needs durable
resume, retry, scheduling, waits, replay, fanout, or progress. A workflow calls
public clients, rechecks product authority on re-entry, and reconciles stable
effect identities; it never becomes the writer of service-owned facts.

## Domain Safety

- Keep accepted intent, native dispatch, observation, caller acceptance, and
  final product outcome distinct.
- Preserve stale, partial, unavailable, refused, and uncertain results rather
  than translating them into success.
- An uncertain gameplay mutation retains a no-repeat identity and is reconciled
  against the original target. A later boot cannot prove success or authorize replay.
- Owner mismatch, proximity, or attack legality is not proof of
  hostile/enemy/opponent/threat status. Require official relationship, team,
  war, suzerain, or equivalent validator evidence.
- Raw Tuner health, epoch, and command facts remain owned by their
  resource/provider boundary. Window capture remains separate diagnostic/app
  evidence. Neither is a controller dependency.
- Type, schema, service, projection, assembly, installation, and live-game
  evidence prove different claims. Report only the strongest proof collected.

## Default Workflow

1. Trace the caller to Controller, Play, Civ 7 Operations, a host adapter or a
   local computation. Identify any shared action before choosing a route.
2. Load the applicable global vendor skills and complete the exact-source gate
   before choosing an implementation mechanism.
3. Place the operation in one selected module and name its stable input,
   output, failure, uncertainty, and proof boundary.
4. Use the public client with the grants selected by the app. Keep the
   service contract and router private.
5. For a network caller, author an API-owned contract leaf and explicit
   delegation through bound public clients or declared host capabilities.
6. Verify the owning contract, semantics, execution, projection, or assembly
   layer, then label any live evidence separately.
7. Use the [migration checks](references/migration-gates.md) before handoff.

## Reference Map

| Reference | Open when |
| --- | --- |
| [oRPC server shape](references/orpc-server-shape.md) | Checking service exports, API routes and app composition |
| [Civ7 procedure map](references/civ7-procedure-map.md) | Choosing the owner of a decision |
| [Migration gates](references/migration-gates.md) | Planning or closing a migration slice |
| [Failure patterns](references/failure-patterns.md) | Reviewing ownership, safety, or proof drift |

## Asset Map

Use the [preflight template](assets/procedure-slice-preflight.md) when a
change spans service or API boundaries.

## Core Invariants

<invariants>
<invariant name="one-semantic-owner">Controller owns native facts, Play owns player decisions and Civ 7 Operations owns shared admission and recovery.</invariant>
<invariant name="native-controller-kernel">Controller runs typed operations inside the selected Civ VII document and preserves dispatch evidence.</invariant>
<invariant name="public-client-private-router">Consumers use public clients. Service contracts, routers and implementation stay private.</invariant>
<invariant name="apps-compose">Apps select providers and bind ready capabilities. The controller mod runs native operations.</invariant>
<invariant name="api-owns-caller-contract">The Local API publishes only selected caller routes and delegates to bound clients or host capabilities.</invariant>
<invariant name="play-depends-on-controller">Play uses typed Controller operations without acquiring providers or accessing raw transport.</invariant>
<invariant name="raw-execution-is-diagnostic">Raw diagnostics confer no authority to dispatch gameplay operations or execute caller scripts.</invariant>
<invariant name="uncertainty-survives">Keep dispatch, observed acceptance and uncertainty distinct. Never replay a possible effect on a lost reply.</invariant>
<invariant name="vendor-mechanism-is-source-gated">Concrete vendor APIs are selected only from the exact installed source, declarations, and discriminating fixtures.</invariant>
<invariant name="proof-stays-scoped">Contract, semantics, execution, projection, assembly, generated, installed, and live evidence are not interchangeable.</invariant>
</invariants>
