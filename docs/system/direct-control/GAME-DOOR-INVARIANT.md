# Civ7 Game Door Invariant

## Invariant

**ID:** `civ7-live/CIV7-GAME-DOOR`

**Owners:** `resources/civ7-tuner` owns the provider-neutral capability;
`resources/civ7-tuner/providers/local-socket` owns concrete socket acquisition,
state discovery, epochs, request/response facts, interruption, and release;
`services/civ7-controller` owns the public contract and typed native operations
executed inside the controller mod; each qualified host app owns provider
selection and one controller-client transport binding for its process.

**Scope:** CLI and MapGen Studio app composition, `services/civ7-controller`,
`services/civ7-play`, MapGen-runs, and their CLI/API projections.

**Rule:** Every product call into a running Civ7 process follows one direction:

```text
qualified app
  -> acquire one selected Tuner provider scope
  -> discover and verify the realm-local controller ingress
  -> bind the controller's public client through a narrow typed-envelope transport
  -> supply that public controller client to Play and MapGen-runs where selected
  -> supply only bound public capabilities to CLI/API projections
  -> drain admitted work and release the provider during app shutdown
```

Raw Tuner health, epochs, dispatch evidence, and transport failures remain
resource/provider facts. Realm identity and mechanical `{shell,game,map,ui}`
operations belong to the controller running inside Civ7. Actor-facing decisions
and no-repeat reconciliation belong to Play; run correlation and terminal
operation outcomes belong to MapGen-runs. The host binding carries an unchanged
typed procedure envelope; it never generates a mature operation body.

### Completion over Tuner

App UI serializes a returned Promise as `{}` before it settles. The host calls
`Civ7ControllerV1.begin` once with a fresh token and the typed request. For
`instance.ping` with `discover: true`, a current document in the other realm
can return `unavailable` synchronously, echoing the token, request ID, operation
and requested realm. This ends discovery without a ticket, target or `take`.
Malformed or uncorrelated responses leave the outcome indeterminate.

For admitted requests the synchronous ticket binds the token to the request ID,
realm, operation and document boot. Only `take` on that same App UI connection
epoch may collect the reply. Only a matching `pending` permits another
collection attempt, up to seven reads within two seconds. The document holds
at most 128 tickets for five seconds each and releases each reply on first
consumption.

The host validates the completed reply against the original request and ticket.
A verified replacement refusal prevents retargeting. If collection fails after
submission, even before a `take` reaches the socket, the operation remains
indeterminate. The binding never resubmits it. Deploy matching host and mod
versions and load the mod in a fresh document.

### Game map summary

For the game build, loading states and native calls behind map selection,
Start, Begin and Restart, see [Map start evidence](MAP-START-EVIDENCE.md).

`game.mapSummary` reads the current game for a verified local participant
whose observer matches and whose autoplay is off. It samples
`Configuration.getMap().script` and `.mapSeed` together with
`Configuration.getGame().gameSeed`. The script is the configured path.
The path and signed seed pair cannot establish which bytes ran, which
inputs the script used or whether a particular launch succeeded.

Controller checks `UI.getGameLoadingState()` against the document's own
`UIGameLoadingState` before and after reading the configuration. Only
`WaitingForUIReady`, `WaitingToStart` and `GameStarted` can accompany a verified
summary. Observing either waiting state requires an already active game and
verified viewer. The state alone cannot authorize Begin. A missing target,
an unknown state or a change of boot, viewer, turn, dimensions, configuration
or loading state withholds the summary.

Update the reader and Controller mod together. The closed reply schema
rejects an older seed-only summary even if the Controller answered a ping.

### Deliberate Begin

Only the shared link exposes `game.beginObserve` and `game.beginSend`.
The observation identifies the active local participant, observer, turn
and selected script while the original document reports both
`Loading.isLoaded` and `WaitingForUIReady`. It requires single player,
inactive autoplay and automation, no start-button skip and no running
benchmark. It needs neither a map grid nor the turn panel.

The send checks that evidence again and consumes the document's one
attempt before calling `UI.notifyUIReady()`. No deferred callback runs
when a game finishes loading. Begin and Restart report `dispatched` for a
void return and add `returned: true` for a literal true. Both confirm the
call only. False, other values, throws and lost replies leave dispatch
indeterminate.
Start and Restart never request Begin. Observe the game's later state
separately.

### In-game Restart

Only the shared Controller link supplies `game.restartObserve` and
`game.restartSend`. Play checks the current participant under the Operations
reservation. The send carries that observation, the same request ID and the
original target. It accepts no seeds or setup options.

Controller verifies the active game, local participant, matching observer,
inactive autoplay and `GameStarted` state again before dispatch. It refuses a
changed observation, a prior age, a saved game, a script ending in
`huge.civ7map` (case insensitive), or multiplayer reported by either the UI
or configuration, including hotseat. Missing evidence prevents dispatch.

The document records the request ID before calling `Network.restartGame()`
once. The same return rules apply as for Begin. A duplicate after invocation
remains indeterminate regardless of the original return.
Operations owns durable replay protection across document or daemon changes.
Restart never hosts a game or presses Begin. A later summary can describe the
current world without proving which action produced it.

### Confirmed return to the main menu

The shared link exposes `game.returnToMenuObserve` and
`game.returnToMenuSend`. The host binds the reviewed server, connection epoch,
game document, player and turn to a separate confirmation that discards unsaved
progress. The Controller checks the matching participant and observer in a
started, active single-player game. It refuses hotseat, network play,
automation, autoplay, running benchmarks, active events or incomplete evidence.
It needs no turn panel, map grid, script, age or save restriction.

The first eligible observation watches for a loading-state change, another
game start or unload. Any such signal invalidates this document for the action,
even if the player and turn match again. The watch cannot initiate a call.
The boot and progress checks cannot distinguish a silent replacement with
identical observations, or detect all edits within one turn.

After a fresh check, Controller consumes one attempt before calling
`engine.call("exitToMainMenu")`. It reports dispatch only if the bridge
promise fulfills with void or true. A throw, rejection, unexpected result,
expired wait, teardown or lost reply leaves dispatch indeterminate. Never replay the
call on recovery. Observe a fresh shell independently. Return does not save,
clear event flags, quit to desktop, start another game or request Begin.

### Shell module status

After discovery, `shell.moduleStatus` inspects one to three distinct module IDs
on the expected connection epoch and shell boot. Use the module ID from the
manifest, not its directory. The shell must report the native single-player
mode, no multiplayer, no saved game and no loading transition.

For each requested ID, in order, the Controller counts exact matches in
the game configuration, installed mods, explicitly enabled installed mods
and active handles resolved to IDs. Preserve duplicates and disagreements.
A missing module yields zero matches. Unreadable evidence, a changed setup
revision or disagreement between the two samples withholds the observation.
The indexed configuration scan stops at a reader limit of 4,096 entries.

An empty active list occurred before a successful catalog start in the
[River Trial](../../projects/civ7-capability-realization/workspace-qualification.md#same-map-different-starts).
The list cannot establish setup readiness. None of these counts proves
editability, script selection, installed byte identity or execution.

### Shell map selection

After shell discovery, the private `shell.mapSelection` read requires that
document's boot and connection epoch. It accepts no script, SQL or module ID.
Controller verifies the configured script against the valid selected Map
parameter and checks the shell state, setup revision and database change
counter around a single pass over the configuration `Maps` table.

The observation contains only `mapScript`, `rowCount` and `matchingRowCount`.
Every raw row whose `File` exactly equals the selected script counts, including
duplicates hidden by menu filters. Zero and multiple matches are observations.
Unreadable rows or a changing selection withhold the observation. Operations
compares the script to the installed artifact and requires one match. A
selection establishes neither module activation nor execution of installed
bytes. Any later start must recheck its preconditions at dispatch.

### Shell map eligibility

Use `shell.mapEligibility` on the same pinned shell to inspect an ordinary
StandardMaps candidate before changing the selection. Supply `desiredScript`
from the verified installation. The shell independently reads `selectedScript`
from the valid Map selection and configuration. These paths can differ.

Count exact desired files across all raw rows (`matchingRowCount`), then
count the subset with domain `StandardMaps` and Boolean `WorldBuilderOnly`
false (`standardRowCount`). Count exact values in the current Map parameter's
`domain.possibleValues` separately (`matchingChoiceCount`). Only a choice
whose `invalidReason` matches the native domain's `Valid` code and which has
one ordinary backing row contributes to `eligibleChoiceCount`. Without
validity evidence for a matching choice, return unavailable. The pinned
setup query filters by WorldBuilder mode and other setup inputs can remove
a choice. A valid selection string alone cannot establish eligibility.

Require all four counts to equal one for a unique ordinary candidate.
A hidden duplicate can yield two raw matches and one eligible choice.
These observations establish neither editability nor module activation.
Recheck after dependent settings change. This read applies no setup.

### Start with a named installed map

Operations resolves the installed registration to its exact module and script.
Without a map ID the shell databases declared by the mod must contain exactly
one map registration. With a map ID, exactly one row must match the full
`{modId}/maps/<mapId>.js` file. The daemon verifies one game import and a
nonempty installed file. Only the registered row supplies the script.
The prepared request pins it in `expectedTarget.mapScript`. Recheck that
choice and the full inventory under the installation claim before each
setup change and Host. Receipt lookup uses the original request.

The managed link exposes `shell.namedInspect`, `shell.namedApply` and
`shell.namedHost`. Each requires the original shell boot, a script owned by
the named module, an eligible map size and both signed seeds. The temporary
Studio module is excluded.

Controller requires one eligible size choice for the current age. When the
same size occurs in several domains, all matching `MapSizes.DefaultPlayers`
rows must agree on a valid count. An unavailable `shell.namedInspect` can
identify the failed check without returning native values.
The initial ordered roster can differ in length. After a successful settings
write, inspect once on the same shell boot. The setter-exit revision is
sufficient when both configuration and setup agree with the request, the
ordered roster matches the default count and the human assignment is
unchanged. Missing or conflicting evidence ends the attempt. Recheck before
changing slot zero and inspect again after that change. Host requires the effective
size, seeds and script, the default number of majors, slot zero human,
all other slots AI and no hidden players. A partial setup receipt records
possible changes even when Host never ran. A Host return proves only the
return value. Begin requires a separate request in the loaded game.

### Play the current Studio draft

Operations owns the request and the record of possible effects. Under
its installation claim, the daemon updates only the script registered at
`{civ7-controller}/maps/studio-run.js`. The original single-player shell
must have exactly one configured, installed and enabled Controller,
one matching map row and one eligible choice. Neither a catalog nor a
second add-on is required. The selected path alone cannot identify a draft.

`shell.setupInspect` returns the next required step. `shell.setupApply`
rechecks the evidence before performing one step. Inspect once after each
successful change. A partial reply, a lost reply or failure to advance ends
the attempt. No step opens a setup screen.

| Step | Required evidence |
|---|---|
| `saved` | Match one local single-player configuration by file and display name. A successful load requires native acceptance, a successful terminal load event and a fresh revision in the same shell. The event has no file identity of its own. |
| `rules` | Apply explicit ruleset and age choices before resolving the effective size domain again. |
| `settings` | Recheck the script, eligible size, signed seeds and roster. Use the explicit player count within native bounds or the agreed size default. The maximum slot count may exceed participation. |
| `human` | Verify ordered participants and AI slots after resizing. Promote slot zero only if necessary. |
| `options` | Resolve requested game and map parameters and the actual player slots. Check writability and live domains, applying leaders before civilizations. Read back every explicit value. |
| `ready` | `shell.hostStart` rechecks the complete snapshot and calls Host at most once per request. |

Explicit overrides take precedence over a loaded baseline. A pre-Host
observation describes the shell only. A Boolean Host return records the
native response. For named and draft starts, a void return adds
`returned: "void"` to the Controller's `unknown` receipt. It cannot establish
acceptance. Other non-Booleans, throws and uncollected replies also leave
the outcome unknown. Only a separate game observation describes the resulting
world. Emitted-mod fixtures exercise synthetic bindings and cannot establish
native registration, file loading or launch.

Raw JavaScript uses a separate, explicit app-owned diagnostic adapter. Window
capture is likewise generic diagnostic or app evidence and never enters this
controller-client dependency chain as unnamed controller or Play authority.

## Forbids

- Tuner/provider acquisition inside a service, API plugin, CLI topic, router
  leaf, browser code, or ordinary caller.
- Importing a service-private router, context, implementation, or contract leaf.
- Exposing a service router directly over HTTP instead of projecting a bound
  client through API-owned caller contracts.
- A direct-control facade, caller-local socket, alternate transport, or second
  session owner retained as compatibility.
- A host-generated mature operation body, or raw Tuner execution imported by
  the controller, Play, MapGen-runs, or an ordinary product command.
- Supplying Play with provider state, a Tuner session, raw JavaScript, or a
  private controller router instead of the public controller client.
- Treating provider dispatch as semantic gameplay or run success.

## Detection And Proof

The accepted destination is proved by disjoint owners:

- local-socket provider lifecycle and collaboration proof closes exact
  acquisition, concurrency, interruption, epoch, and release behavior;
- controller contract, router, client, and mod-realization proof closes native
  semantics, realm/boot identity, versioned ingress, and once-only dispatch;
- qualified host-link suites close typed-envelope correlation, fresh realm/boot
  validation, request isolation, and indeterminate-delivery handling without
  replay;
- Play service proof closes public-controller-client delegation and actor-facing
  reconciliation without provider or private-router imports;
- qualified app assembly and host suites close provider selection, client
  binding, mounting, process shutdown, and drain order;
- API projection suites prove caller routes delegate bound clients without
  private service or provider imports.

`services/civ7-control`, `packages/civ7-direct-control`,
`packages/studio-server`, and their session-door tests are frozen migration
evidence. They may remain temporarily only under the realization workstream's
transition quarantine; they have no destination role and authorize no new
imports or behavior.

## Remediation

When a second acquisition, transport, session, or service-private import
appears, remove it rather than wrap it. Put provider-neutral lifecycle in the
resource contract, concrete socket behavior in the selected provider, Civ7
mechanics in the realm-local controller, actor meaning in Play, caller
translation in a plugin, and transport binding or host lifetime in the app. A
genuinely new ownership mode must first change the accepted
capability-realization model and its consumer/lifecycle evidence.

## Rationale

One physical provider scope does not imply one semantic owner. Keeping the
door singular at app composition lets resources, the controller, Play, run
operations, and projections each retain their own facts without duplicating
the wire, operation implementation, or controller contract and without turning
a process singleton into a facade-shaped architecture.
