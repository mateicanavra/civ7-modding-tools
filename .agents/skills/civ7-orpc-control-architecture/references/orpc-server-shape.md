# Civ7 oRPC Service And Projection Shape

## Authority Boundary

This reference owns only Civ7 placement and dependency direction. Load global
`dev:orpc` for oRPC mechanics. When Effect crosses a procedure boundary, also
load `dev:effect-orpc` and `dev:effect-ts`. Load `dev:inngest` and, when
applicable, `dev:effect-inngest` only after a durable workflow has earned its
boundary.

The workspace manifest and lockfile identify the installed package tuple.
Choose concrete builders, adapters, context mechanisms, error mapping,
interruption behavior, and runtime/scoping only after inspecting that exact
published source and declarations and passing a discriminating fixture. This
reference deliberately freezes none of that syntax.

## Service clients

Use the [service and caller contracts](../../../../docs/projects/civ7-capability-realization/habitat-migration-design.md#service-and-caller-contracts)
to check which client a caller receives. A service exports its `./client`
entry. Its aggregate contract, router, schemas and procedure DTOs stay
private. Use the exported client, managed types and declared host ports.
Do not derive caller types from private procedure files.

## Selected service dependencies

- The controller mod uses Controller’s direct client inside the game.
  A host uses the typed [Controller link](../../../../packages/civ7-controller-link/src/index.ts)
  over a ready Tuner resource. The host does not generate operation bodies.
- [Play](../../../../services/civ7-play/src/client.ts) selects individual
  procedures from its guarded router. The CLI binds `makePlayReader` for
  independent reads. Only [Operations](../../../../services/civ7-operations/src/client.ts)
  receives `makePlay` for autoplay. Neither selection grants `turn.request`.
- The daemon owns the lifetime of one Operations writer. It supplies
  host adapters. For CIV-127, both Play selections share one managed
  Controller and Tuner connection. No second writer or connection is needed
  for an independent read.

## Local API projection

Inspect the [package exports](../../../../plugins/server/internal/civ7-local/package.json)
and [registration](../../../../plugins/server/internal/civ7-local/src/api.ts).
`@civ7/local-api/client` serves callers and `@civ7/local-api` registers the
plugin. Each API route owns its caller shape and delegates explicitly to a
bound client or host capability. Use the plugin’s actual layout.

For the [manual seed read](../../../../docs/projects/civ7-capability-realization/habitat-migration-design.md#manual-map-summary),
the Local API authenticates the caller and projects only `map.summary`
through `control.reportedSeeds`. The internal reader has additional methods.
Keep those siblings and direct autoplay access out of the projection.
Shared actions still go through Operations.

## App composition

Trace provider selection, acquisition, binding and disposal from the
[application boundary](../../../../docs/projects/civ7-capability-realization/habitat-migration-design.md#application-boundaries).
The app supplies ready dependencies, mounts the selected plugins and
owns process lifetime. Services own their decisions and records. Window
capture remains separate evidence. Never substitute arbitrary execution
for a missing typed operation.

## Durable Workflow Gate

A multi-step service operation stays service-owned while one retained process
is sufficient. A workflow is considered only when stable intent must survive a
request or process and resume with retry, waits, replay, scheduling, fanout, or
durable progress. It calls public clients and reconciles stable effect
identities on re-entry; it does not mount private routers or become a second
writer of service facts.
