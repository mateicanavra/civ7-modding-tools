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
when a game finishes loading. A void return confirms dispatch only.
An unexpected return, throw or lost collection leaves the effect unknown.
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
once. A normal void return confirms dispatch only. A throw, unexpected return,
duplicate after invocation or lost response leaves the outcome indeterminate.
Operations owns durable replay protection across document or daemon changes.
Restart never hosts a game or presses Begin. A later summary can describe the
current world without proving which action produced it.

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

### Studio Start in the offline shell fixture

The shared Controller link accepts the registered
`{mod-swooper-studio-run}/maps/studio-run.js` with `swooper-maps`, Standard,
two signed seeds and six ordered majors 0 through 5. The fixture starts
after registration. Operations owns the installation check, request identity
and durable record of possible effects. There is no production Start caller
for these shell methods.

1. `shell.setupInspect` reads the single-player shell and its enabled,
   configured modules. Require one valid map and one valid Standard choice.
   Compare the selected values to Configuration, including the size hash,
   seeds, participants, AI, hidden count and slot zero. Refuse missing evidence.
2. `shell.setupApply` rechecks that snapshot. Change only differing settings.
   After settings, wait outside the document for a different revision from
   the setter exit and inspect again. A revision change alone proves nothing
   about the values. If all six are AI, a separate step may make slot zero
   human. Read again even if the revision did not move. Skip both steps
   when the shell is ready. A partial write ends the attempt.
3. `shell.hostStart` independently rechecks the ready snapshot and calls
   `Network.hostGame(ServerType.SERVER_TYPE_NONE)` at most once per request
   in that document. A Boolean records the native return only. A throw or
   non-Boolean leaves the outcome unknown. Losing collection never schedules
   another step. A later observation cannot prove that the game launched.

The emitted VM uses synthetic globals and a simulated frame. Live registration,
slot changes, timing and game launch remain unverified.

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
