# Game API evidence for starting a map

`@civ7/game-api` projects official scripts for a particular build. The
[projection receipt](../../../packages/civ7-game-api/src/provenance.ts) identifies Civ VII 1.5.1.38 (1334128).
The references below are relative to `Base/modules/` in the
[resources submodule](../../process/resources-submodule.md) at
`9cca6c6521aa7e5ae2f78d90982acd5d96c2cc18`. Recheck these call sites when
the pin changes. A matching declaration alone cannot qualify a running target.

## Find related controls in the pinned build

Run this offline from the repository root. The query reads generated metadata
and never loads a game script.

```sh
(cd packages/civ7-game-api && bun -e '
import { appUiCalls } from "@civ7/game-api/catalog";
for (const m of appUiCalls.modules) {
  for (const s of m.shipped) {
    const name = s.selector ?? s.member;
    if (["canExitToDesktop", "exitToDesktop", "exitToMainMenu", "userConfirmedClose", "startGame",
         "hostGame", "notifyUIReady", "restartGame"].includes(name)) {
      console.log(m.id, s.line, m.staticImports, s.receiver, name, s.operandCount);
    }
  }
}')
```

The [materializer](../../../apps/civ7-api-materializer/src/native-calls.ts)
scans direct calls in `Base/modules/*/ui/` and `ui-next/`. For this pin it
reads 1,346 shipped JS files and 902 embedded TS or TSX sources. The 85
matching modules contain 265 shipped observations and 262 source observations.
Count each column separately. For example, 42 shipped `engine.call` sites
include 39 literals with eight distinct names and three unresolved selectors.
The embedded sources contain 39 such calls. The three additional JS sites
belong to the speech bridge. A selector that appears only in a source map
cannot satisfy a shipped-site check.

| Caller under `Base/modules/` | Shipped observation | Limit |
| --- | --- | --- |
| `core/ui/shell/main-menu/main-menu.js:394,1647,2009` | `UI.canExitToDesktop()`, `engine.call("startGame")` and `engine.call("exitToDesktop")` | Check the foreground menu and capability again on the current boot. Neither bridge call proves completion. |
| `base-standard/ui-next/screens/pause-menu/pause-menu-model.js:78,146,158,352` | `Network.restartGame()`, return to menu and desktop exit | The game caller confirms exit separately. Sharing the desktop selector grants no permission to abandon a game. |
| `base-standard/ui-next/screens/load-screen/load-screen-model.js:439` | `UI.notifyUIReady()` | The shared component loader also uses this method. Only the actual waiting state can establish manual Begin readiness. |
| `base-standard/ui/automation/automation-base-play-game.js:229` | `Network.hostGame` with one operand | All four direct Host sites are in automation, outside both scanned import paths. Keep Host distinct from Start. |

Keep the receiver and caller when comparing names. The shell's
`core/ui/shell/mp-staging/model-mp-staging-new.js:906,1080` calls
`Network.startGame()` during multiplayer staging. The main menu uses the
engine bridge instead. `core/ui/shell/root-shell.js:38–60` calls
`userConfirmedClose` in response to a close request and confirmation.
It supplies no alternative entry point for quitting from the menu.

Use `appUiCalls.snapshotSha256` to join the observations to
`provenance.receipt.sourceSnapshot.sha256`. Prefix the virtual module ID with
`Base/modules` for the shipped path. The adjacent `.js.map` holds the
`source` when present. Line and column start at one in each artifact.
`staticImports` follows static JS imports and re-exports within the UI
scan from the existing modinfo roots. `declarations` follows retained
declaration edges. For the pause model these are `game` and `neither`.
`neither` means no path was found. HTML entries, dynamic imports, DLC,
runtime conditions and injected globals need separate evidence.

The current scan includes `engine.call`, UI capability and state checks
(`can…`, `isIn…`, `notifyUIReady…`), Network methods starting with `can`
or ending in `Game` or `AgeTransition`, GameSetup methods containing
`Parameter` or `CreateGameSettings`, and GameStateStorage calls. It skips
local bindings, aliases, indirect receivers and computed members. A null
selector is unresolved. Spread arguments leave counts unknown. Operand
syntax and immediate result use describe the caller only. A discarded
result can still be a Promise.

For Controller, use a type-only import so game bundles carry no inventory.

```ts
import type { ShippedUiCall } from "@civ7/game-api/catalog";

type Menu = ShippedUiCall<"/core/ui/shell/main-menu/main-menu.js">;
type MenuSelector = Extract<Menu, {
  receiver: "engine";
  member: "call";
  argumentCount: 1;
  operandCount: 0;
}>["selector"];
const selector = "exitToDesktop" satisfies MenuSelector;
```

The bridge selector counts as an argument. Direct methods count all
arguments as operands. Keep the reviewed selector literal, native checks
and completion rules in Controller. This type supplies no function, return
type, input semantics or permission to send.

After a pin update, run `nx run civ7-api-materializer:api:generate`, inspect
the observations alongside the changed callers, then run
`nx run civ7-api-materializer:api:check` and
`nx run civ7-game-api:check:contract` from the repository root. To extend
coverage, change the syntactic families in the materializer, add a contrasting
fixture and check the intended caller in the
[type contract](../../../packages/civ7-game-api/test/contract/civ7-v8.typecheck.ts).

## Which UI answered?

Both `app-ui/shell` and `app-ui/game` declare the lexical class `Loading`.
Both roots load `core/ui/component-support.js` as a classic script. A lookup
on `globalThis` can miss a class in global lexical scope. The generated
declarations type the flags as booleans and leave the promises as `any`.
The native configuration, loading enum and network calls below still need
host checks in the answering document.

| Observation | What the pinned scripts establish |
| --- | --- |
| Controller boot | Identifies one Controller installation in a UI document. Initial scripts can run before `Loading.isLoaded`. |
| `Loading.isInitialized` | GameCore initialization can precede visualization. Only some APIs are available. |
| `Loading.isLoaded` | The component loader has reached its final callback after two layout frames. Script errors can still reach that callback. |
| `Loading.isFinished` | Outside a game this can be true immediately after load. In game the loader waits for `GameStarted`. |

See `core/ui/component-support.js:1334–1549` and
[Controller installation](../../../apps/civ7-controller-mod/src/bootstrap.ts).
Check realm and boot independently. `ContextManager.isGameActive()` in
`core/ui/context-manager/context-manager.js:659–661` checks age and retirement.
The event `user-interface-loaded-and-ready` in `base-standard/ui/root-game.js:178–202`
can fire even after a DOM timeout. Neither establishes that play can proceed.

## Shell selection and Start

In `core/ui-next/screens/create-game/`, `map-select.js:85–115` groups maps by
`Maps.File` and selects the option value. `create-game-setup-model.js:43–55`
gets those values from the current parameter domain. `game-parameters-model.js:28–31`
uses `GameSetup.findGameParameter` and `GameSetup.setGameParameterValue`.
Match the exact file to an eligible `Map` value. Localized names are labels.
After changing the selection, recheck the domain, selected value, configured
script, size and both seeds before hosting.

- The setup screen dispatches `StartCampaignEvent` and calls the engine's
  `startGame` in `create-game-screen.js:80–83`. The quick start in
  `core/ui/shell/main-menu/main-menu.js:1630–1648` resets single-player
  configuration and explicitly restores only the map seed.
- In `base-standard/ui/automation/`, `automation-test-support.js:137–170,252–285`
  sets script and size before seeds and updates counts after each selection.
  It accounts for hidden players separately from the map's default players.
  Both `automation-test-ui.js:85–117` and
  `automation-base-play-game.js:79–96,117–124,225–230` check `UI.isInShell()`,
  default to `ServerType.SERVER_TYPE_NONE` and use `Network.hostGame`.
  The latter waits for a setup revision change before hosting. A revision
  change alone does not confirm the values.

These are separate launch paths. Never follow an uncertain Host response with
another Start. Seek fresh game evidence through the managed Controller.

## Game observation, Begin and Restart

Read `UI.getGameLoadingState()` against the answering realm's
`UIGameLoadingState` constants. Keep these observations distinct.

- `WaitingForUIReady` can precede the enabled Begin button. The load screen
  enables it through `Loading.runWhenLoaded`, hides it for network games,
  hotseat and benchmarks, and calls `UI.notifyUIReady()` on Begin.
  `skipStartButton` or active automation can notify automatically.
  When the normal single-player screen waits for Begin, treat it as a
  separate user action. Never queue it behind Start or Restart.
- `WaitingToStart` is still in progress. It gives no reason to send Begin.
- `GameStarted` is the game's start signal. It cannot establish successful map
  generation, valid player starts or an unobstructed player turn.

See `base-standard/ui-next/screens/load-screen/load-screen-model.js:402–443,663–675`
and `core/ui/component-support.js:1493–1549`.

The pause menu reads `Game.turn`, `Configuration.getMap().script`, the map's
`mapSeed` and `Configuration.getGame().gameSeed`. Use
`GameplayMap.getGridWidth()` and `getGridHeight()` for the observed dimensions
(`base-standard/ui/lenses/layer/random-events-layer.js:16–17`). The script
and seeds describe configuration. Establish the executed bytes and generation
inputs independently, especially when a script embeds a seed or reuses a path.

In `base-standard/ui-next/screens/pause-menu/`, `pause-menu.js:114–186`
hides Restart when `UI.isMultiplayer()` is true. The model in
`pause-menu-model.js:71–82,267–284,335–346,377` also disables Restart for
a previous age count above zero, a lowercased script ending in
`huge.civ7map`, network multiplayer or a saved game.
Confirmation calls `Network.restartGame()` without arguments. The call gives
no guarantee about the next seeds. Reacquire a verified game target and
observe its settings and loading state again.

Run `nx run civ7-game-api:check:contract` to check the generated declaration
boundary in isolated consumers. Live Control separately verifies the native
bindings and transition on the running build.

## Confirmed return to the main menu

In `base-standard/ui-next/screens/pause-menu/pause-menu-model.js:136–149`,
confirmation calls `engine.call("exitToMainMenu")` without further arguments.
The event-specific branch clears settings. The managed action instead refuses
events, checking both `Online.LiveEvent.getLiveEventGameFlag()` and
`Online.Metaprogression.isPlayingActiveEvent()` independently of SSO support.

`core/ui/cohtml.js:140–144,323–387` distinguishes an attached engine from the
browser mock and implements the promise bridge. A missing handler can reject
after the call returns. The scripts establish no native fulfillment value and
no guarantee the old document survives to deliver one. A separate, fresh
shell observation establishes only what the new document reports.

Transition signals are used by `core/ui/component-support.js:1493–1518`
(`UIGameLoadingStateChanged`), `base-standard/ui/action/panel-action.js:203`
(`GameStarted`) and `base-standard/ui/city-banners/city-banners.js:132,179`
(`BeforeUnload`). No source guarantee establishes that every replacement
emits these signals or creates a fresh document.
