# Civ7 Game Door Invariant

**Exit returned `sent`. Did Civ VII close?** The receipt records dispatch.
It cannot tell you whether the application shut down.
[Recover the original receipt](../cli/session-actions.md#exit-civ-vii-from-the-main-menu)
to check the request. [Inspect the session](../cli/game-observations.md#inspect-the-current-session)
to see which document answers now. Never send another Exit to test the first.

## Invariant

**ID** `civ7-live/CIV7-GAME-DOOR`

Each host that needs live access selects one
[Tuner binding](../../../resources/civ7-tuner/runtime.ts) for its process.
The managed [socket provider](../../../resources/civ7-tuner/providers/local-socket/index.ts)
opens a connection on the first query or command and handles interruption
and release. The host drains admitted work before shutdown.
The [Controller link](../../../packages/civ7-controller-link/src/index.ts)
sends typed requests over that connection. In Civ VII, the
[mod entry](../../../apps/civ7-controller-mod/src/entry.ts) calls the local
Controller client in the current UI document. Only that document can check
its native bindings at the moment of dispatch.

| Question | Caller and authority | What can answer it |
| --- | --- | --- |
| Which document answered? | The CLI uses `createController` for a read without the daemon. | [Session observations](#observe-a-session) from a matching document |
| Did we send Exit? | The [daemon](../../../apps/civ7-daemon/src/runtime/composition.ts) binds `createSharedController`. Operations checks a separate Exit grant for the authenticated Local API caller. | The [Exit receipt](#exit-to-desktop) for the original request |
| Can this player begin, restart or leave a match? | Operations admits one writer. Play checks player intent and evidence through its bound client. | The action's own checks, followed by a fresh observation of the game or menu |
| Did the application shut down cleanly? | The operator checks the original process independently. | Process identity, shutdown logs, exit status and crash evidence |

A **realm** identifies the shell or game. A **boot** identifies one loaded UI
document. An **epoch** identifies a connection within its Tuner session.
The document can change while the connection survives. A separate CLI read
has its own connection, so matching epoch numbers across callers cannot
identify the same document. Compare the realm and boot for a later observation
on the intended host. Keep the entire original target for dispatch and recovery.

### Observe a session

`civ7 game status --session` is a passive read. The
[command](../../../plugins/cli/topics/game/src/session.ts) checks
the local process count and asks Tuner which scripting states it advertises.
Either observation can make the command succeed, even a count of zero.
Discovery of `App UI` alone tells you nothing about Controller activation.

After discovery the [CLI reader](../../../apps/cli/src/runtime/adapters/play.ts)
pings the shell. Only an `unavailable` result allows a separate game probe.
On a match it requests `sessionObserve` for that exact target. If the boot
changes or the detail read fails, the CLI keeps the ping result and omits
the details. Missing evidence means unknown.

- **Shell.** [Controller](../../../services/civ7-controller/src/service/modules/shell/model/policy/session.ts)
  samples the foreground screen twice. `foregroundMainMenu: true` means the same
  main menu is on top inside Civ. The intro can still cover it. This
  observation says nothing about which application has OS focus.
  `interactiveMainMenu: true` also requires the activated, enabled menu
  and its slot to be visible, with no subscreen, setup view or movie.
  The UI must report a shell outside loading and gameplay.
  The [menu check](../../../apps/civ7-controller-mod/src/bootstrap.ts)
  avoids `canPerformInputs()`, which can skip the intro. Reading status
  leaves the Exit capability unchecked and the attempt untouched.
- **Game.** [Controller](../../../services/civ7-controller/src/service/modules/game/model/policy/session.ts)
  keeps stable loading and viewer facts independently. A participant can
  report a turn without an action panel. Observer mode requires the explicit
  observer ID. Only positive [Begin evidence](#deliberate-begin) yields
  `manualBegin: true`. The read never presses Begin.

### Exit to Desktop

1. [Operations](../../../services/civ7-operations/src/service/model/policy/game-action.ts)
   checks the actor's Exit grant and prepares a request tied to the daemon
   instance and shell target. Preparation identifies the document. It gives
   no guarantee about the menu when the request arrives.
2. Operations checks for a prior receipt before claiming the writer and
   checks again under the reservation. For a fresh send it rechecks the
   grant, verifies the daemon instance and records admission before the
   [daemon adapter](../../../apps/civ7-daemon/src/runtime/adapters/exit-to-desktop.ts)
   calls `shell.exitToDesktop`. This action needs no player or Play grant.
3. The [shell handler](../../../services/civ7-controller/src/service/modules/shell/router/exit-to-desktop.ts)
   verifies the boot. [Controller](../../../services/civ7-controller/src/service/modules/shell/model/policy/exit-to-desktop.ts)
   checks the interactive foreground menu, attached engine and
   `UI.canExitToDesktop()`. A failed check stops before the call.
   Controller rechecks the menu, bindings and boot,
   consumes the document's attempt, then calls `engine.call("exitToDesktop")`
   once. A new request ID cannot restore that attempt.
4. The [bridge reply check](../../../services/civ7-controller/src/service/model/policy/acknowledgement.ts)
   starts an 800 ms timer after the call returns. It bounds the wait for
   the reply only. Fulfillment with void or `true` on the same boot can
   produce `dispatched`. The adapter maps a matching dispatch to `sent`
   and a verified refusal to `not-dispatched`. A throw after the attempt,
   rejection, unexpected value, timeout or lost document leaves dispatch
   uncertain.

**If the reply is lost**, use the same complete request for receipt lookup.
Operations reads its record without another native call. A missing receipt
cannot rule out a send. If the request itself is lost, do not prepare a
replacement to look up the earlier action.

**If the menu is still interactive**, compare the observed shell boot with
the original request. A match shows the original menu was still there at
the check. A new boot or a disconnect leaves the original process outcome
open. The OS quit dialog belongs to a separate action. Never synthesize
confirmation or switch to an OS quit as an automatic fallback.

### Completion over Tuner

App UI serializes an unsettled Promise as `{}`. The link submits the typed
request once with a fresh token through `Civ7ControllerV1.begin`. For a
discovery ping in the wrong realm, the document can immediately return
`unavailable` with the token, request ID, operation and requested realm.
No ticket or target exists in that case.

For an admitted request, the [mod](../../../apps/civ7-controller-mod/src/completion.ts)
returns a ticket binding those fields to the document boot. The link collects
the reply with `take` on the same connection epoch and App UI state ID.
Only a matching `pending` permits another collection attempt, up to seven
reads within two seconds. Each document holds at most 128 tickets for five
seconds each. The first successful collection consumes the reply.

The link validates the reply against the ticket and request. A verified
replacement refusal stops the action. A malformed or uncorrelated reply
leaves the result indeterminate. Even if the first `take` never reached the
socket, the earlier `begin` may already have caused a native action.
Never resubmit it or retarget a replacement document.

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

After shell discovery, the `shell.mapSelection` read requires that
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
The initial roster can differ in length. After a successful settings write,
inspect once on the same shell boot. No extra revision is necessary if the
configuration and setup already agree with the request, the ordered roster
matches the default count and the human assignment is unchanged.
Missing or conflicting evidence ends the attempt. Recheck before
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

## Forbids

- Do not open a socket or acquire a provider in a service, CLI topic, API
  plugin, browser or router. The app selects the provider and owns its lifetime.
- Do not expose a private service router over HTTP or import a service's
  internal context, implementation or contract into a caller. Project the
  public client with only the permissions the caller needs.
- Do not generate operation bodies in a host, send arbitrary JavaScript as a
  product action or add a second transport. A diagnostic or screenshot
  cannot grant access to the game.
- Do not infer a gameplay effect from a socket write, ticket or dispatch
  receipt. Never repeat a possible write to get better evidence.

## Detection And Proof

Choose the check that distinguishes the failure. These tests run offline.

| Question | Where to look |
| --- | --- |
| Can an interrupted discovery write a command later? | [Socket lifecycle](../../../resources/civ7-tuner/providers/local-socket/test/execution/lifecycle.test.ts) holds discovery, interrupts one request and checks a sibling. |
| Can a lost collection send the original request again? | [Link tests](../../../packages/civ7-controller-link/test/semantics/dispatch.test.ts) separate submission from ticket collection and reject mismatched replies. |
| Can status mix observations from different boots? | [CLI session cases](../../../apps/cli/test/support/controller-session.ts) change the document between ping and detail and check which facts survive. |
| Can an interactive menu rearm Exit? | [Emitted Controller tests](../../../apps/civ7-controller-mod/test/runtime/realm.test.ts) keep the menu open after dispatch, cover it, then uncover it. A second request cannot call the engine again. |
| Can a different actor or a lost receipt bypass the writer? | [Operations tests](../../../services/civ7-operations/test/behavior/exit.test.ts) check the Exit grant, competing requests and lost settlement. |

Use the [Game API guide](../../../packages/civ7-game-api/README.md#choose-the-script-context) to find
the correct script context. Check the selector and operands against the
[pinned call sites](MAP-START-EVIDENCE.md#find-related-controls-in-the-pinned-build).
Neither a declaration nor a simulated binding establishes that the
installed game loaded this build, accepted input or completed shutdown.

## Remediation

When a check fails, follow the first missing fact. For a connection problem,
inspect the [provider](../../../resources/civ7-tuner/providers/local-socket/AGENTS.md).
For a mismatched ticket, compare the link and the mod's completion logic.
For a native refusal, inspect the Controller handler in the responding realm.
For a lost action, start with [Operations recovery](../../../services/civ7-operations/src/service/model/policy/action.ts).
Keep player decisions in Play. Fix the failing path without adding a second
writer or relaxing a target check.

## Rationale

The reader can still describe the menu after the writer has spent its one
attempt. Keeping these responsibilities separate lets an operator diagnose
an unchanged screen without making another change to the game.
