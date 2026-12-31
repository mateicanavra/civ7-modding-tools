# Civ7 oRPC Migration Gates

## 1. Ground The Slice

- Check the [architecture guidance](../SKILL.md#purpose) and the selected revision.
- Identify the actor outcome, current callers, current owner, destination
  owner, preserved behavior, and deletion trigger.
- Use `nx show project <project> --json` to discover the real project and
  target names before choosing verification commands.
- Treat current implementation shape as migration evidence, not destination
  authority.

## 2. Close Semantic Ownership

- Trace the [decision](civ7-procedure-map.md) from the caller to its owner.
  Controller executes native operations in the game. Play interprets player
  outcomes. Civ 7 Operations admits shared work and reconciles receipts.
- Identify who owns portable definitions and who performs host effects.
  A shared route or provider does not transfer ownership.

## 3. Close The Service Boundary

- Check the service’s public `./client` export and the actual selection
  supplied to each caller. Contracts, schemas, procedure DTOs and routers
  remain private to that service.
- Confirm the app supplies ready dependencies and the consumer uses public
  client types without duplicating the interface.
- Expected failures, defects, interruption, cancellation, and context
  requirements are preserved at the one native procedure boundary selected by
  the exact installed vendor lane.

## 4. Close The API Projection

- Follow the [Local API projection](orpc-server-shape.md#local-api-projection)
  from its caller contract through authentication to the selected bound
  client or declared host capability.
- Check that the manual seed route reaches only Play’s `map.summary`.
  Confirm that shared actions still reach Operations and the plugin has
  no direct autoplay binding. Check that no other plugin receives the reader.

## 5. Close App Composition

- Check one Operations writer and one managed Controller connection for
  both Play selections within the daemon. Verify the actual graph against
  the [relationship proof](../../../../docs/projects/civ7-capability-realization/TOPOLOGY.md#relationship-proof).
- Match each resource and provider to the app that selects it. The host
  link carries typed calls. The game executes native operations.
- Check disposal on success, failure, partial startup and interruption.

## 6. Pass The Vendor Source Gate

- Load `dev:orpc`; add `dev:effect-orpc` and `dev:effect-ts` when Effect crosses
  the procedure boundary.
- Load `dev:inngest` and, when relevant, `dev:effect-inngest` only for an earned
  durable workflow.
- Record the installed package tuple from the workspace manifest and lockfile.
- Inspect that exact published source and declarations for the proposed
  mechanism.
- Add a discriminating compile or lifecycle fixture for any choice that could
  differ across vendor lanes.
- Do not freeze guessed builder names, extension behavior, initialization
  order, error mapping, runtime/scoping, or cancellation semantics in Civ7
  architecture guidance.

## 7. Verify The Owning Proof

- Exercise the public client, including a valid result and relevant refusal,
  stale, unavailable or uncertain outcomes. Check authorization at runtime.
- Check projection and assembly separately. For example, a working direct
  turn request cannot establish that the reader can send it. Prove that
  the managed client omits the request with a working sender present.
- Run the affected Nx targets for the changed code. Distinguish contract,
  behavior, execution and app assembly evidence.

## 8. Bound Live Claims

- Run read-only live evidence before mutation evidence.
- Mutate only with explicit authorization and a scope tied to the current
  player and game state.
- Preserve stable no-repeat identity for uncertain play mutations and require
  reconciliation against the original game. A new boot cannot justify replay.
- Label type, contract, semantics, execution, projection, assembly, generated,
  installed, loader, and live claims independently.

## Stop Conditions

Revisit the design if any of these conditions apply.

- Controller and Play require shared semantic write authority.
- Play policy needs raw transport, provider access or private Controller source.
- An API cannot state a caller contract distinct from a service mirror.
- A service or API must expose private router source.
- A concrete vendor mechanism cannot be proven against the installed source.
- A workflow has no process-independent resumption need.
- Relationship labels outrun official relationship evidence.
- Local proof is being used to claim live Civ7 behavior.

## Bounded Residue Review

Search the changed service, API, app, tests, and guidance roots only. The slice
must contain no private cross-service imports, caller-selected providers,
copied service contracts, duplicate writers or claims that one proof class
establishes another.
