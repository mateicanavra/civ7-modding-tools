# Service and plugin decisions

## Compare session actions

Suppose Play already supports Begin and Restart. Where would Return to Menu go?
Compare [Play’s neighboring contracts](../../../../services/civ7-play/src/service/modules),
the player context selected in `module.ts` and the handlers in `router.ts`.
Follow `actionTarget` and `dispatchResult` from those handlers to the shared
policy. All three need a verified player on the selected game. Group them
as named procedures in one session module. Return to Menu can check the
expected turn without cloning that context or hiding different inputs
behind `send(kind)`.

Make the decision again for each owner.

- [Operations](../../../../services/civ7-operations/AGENTS.md) admits competing requests to one writer. Compare [admission and recovery](../../../../services/civ7-operations/src/service/model/policy/game-action.ts). Keep Restart's target selection distinct. Installed Start holds an installation claim through shell execution, a different lifetime.
- [Controller](../../../../services/civ7-controller/AGENTS.md) executes typed native operations. The [game router](../../../../services/civ7-controller/src/service/modules/game/router.ts) groups individual handlers in one realm. Shell work belongs outside that group. An instance probe can stand alone.
- The [Local API](../../../../plugins/server/internal/civ7-local/src/api.ts) authenticates and delegates. Compare the `useService` bindings. Session routes call Operations through `current(context)`. The seed route calls the reader. Keep public contracts and receipt identities stable when service paths move.

Try the next change against those same neighbors. Reuse an existing intent.
If the caller alone changes, check its projection and authority. Split when
sharing would grant unrelated powers or tie independent lifetimes together.

**Try it outside Civ.** A library can add renewal beside checkout with the
same borrower context and a separate due date check. A kiosk can offer that
renewal through a route that grants only renewal. Keep lending policy in the service
and collection management out of the kiosk grant. If the route and grant
already work and only labels differ, change the display alone.

Remove this example when Habitat's installed authoring guide covers reuse,
placement and exposure together.

## Check the grant

Check identity separately from data shape. The [Local API](../../../../plugins/server/internal/civ7-local/src/api.ts)
authenticates the request and binds the actor, never an actor from the input.
[Operations middleware](../../../../services/civ7-operations/src/service/middleware/authorize.ts)
authorizes that actor. Play's [session middleware](../../../../services/civ7-play/src/service/modules/session/module.ts)
derives the [player and grants](../../../../services/civ7-play/src/service/model/policy/player.ts)
per call. Keep that context out of shared service scope.

Compare [Autoplay status and Start](../../../../services/civ7-operations/src/service/model/policy/autoplay.ts).
An operator allowed to start autoplay still reads status with only `read`.
The host supplies the permissions once at construction. Its player observation
cannot grant new ones. [Exercise a read-only actor](../../../../services/civ7-operations/test/behavior/admission.test.ts):
a readable target does not authorize Restart. For a lost reply, check the
same actor's exact receipt without requiring a fresh game observation.

Habitat's `RuntimeSchema.fromTypeBox` checks the invocation shape before
capture. It cannot establish who called. The direct client bypasses that
managed check, so exercise both paths: a malformed invocation and a valid
invocation without the required grant must each reach zero Controller calls.

Follow the [daemon binding](../../../../apps/civ7-daemon/src/runtime/composition.ts)
to [Play’s public client](../../../../services/civ7-play/src/client.ts).
Read each inline `view` in `sealService`. The direct `createClient` uses the
full router. It cannot tell you what a managed caller receives. The daemon
shares one Controller connection across these two selections.

- `makePlayReader` selects independent reads. Even an invocation claiming extra permissions cannot add a missing procedure.
- The daemon calls `makePlay` for autoplay and session actions. Only [Operations](../../../../services/civ7-operations/src/client.ts) binds that selection via `serviceDep(play)`. Check the captured actor, target, player and action permission at invocation. A selected procedure can still refuse.
- Neither managed view includes `turn.request`. The [CLI end-turn command](../../../../plugins/cli/topics/game/src/commands/game/play/end-turn.ts) can check readiness and refuses `--send` before connecting. Verify omissions and denials in the [managed client tests](../../../../services/civ7-play/test/mechanics/client/managed.test.ts).

Adding a Play procedure leaves both managed selections unchanged until
explicitly included. Operations seals its own full router. Adding a procedure
there expands its managed client **even if `client.ts` has no diff**.
Trace [which plugin gets each binding](../../../../apps/civ7-daemon/test/authority.test.ts)
and the routes it actually exposes. If the binding is unknown, report it as
unknown. Keep service contracts, routers, schemas and procedure DTOs private.

## Trace a manual seed read

Follow [Studio’s manual read](../../../../docs/projects/civ7-capability-realization/habitat-migration-design.md#manual-map-summary)
through authenticated [`control.reportedSeeds`](../../../../plugins/server/internal/civ7-local/src/api.ts) to the Play reader’s
`map.summary` and Controller `game.mapSummary`. The daemon checks the selected
instance, game target and local player. The route grants read permission and
projects this result alone. Independent CLI reads use Play in process.

Keep both signed seeds, including zero, or withhold both. Discard a reply
after replacement or disconnect. The current settings cannot identify
which draft produced the map.

## Recover a lost reply

Trace Return to Menu from the authenticated caller through Operations,
Play’s player and turn checks, the [Controller link](../../../../packages/civ7-controller-link/src/index.ts),
the selected Tuner connection and the [game entry](../../../../apps/civ7-controller-mod/src/game.ts).
After submission even an [unsent ticket collection](../../../../packages/civ7-controller-link/test/semantics/dispatch.test.ts)
leaves the original effect uncertain. A later healthy ping cannot settle it.

Keep the exact request and original target, including epoch and boot.
Recover the original receipt without resending. The [daemon example](../../../../apps/civ7-daemon/test/runtime/return-to-menu.ts)
checks one native send across reply loss and daemon restart. A changed turn
does not match. A dispatch receipt alone cannot prove arrival at the menu.

Compare the [CLI tests for Restart](../../../../apps/cli/test/local-api.test.ts).
Invalid connection settings can block a new Restart before dispatch. The
same settings blocking a receipt lookup leave the earlier attempt unresolved.
