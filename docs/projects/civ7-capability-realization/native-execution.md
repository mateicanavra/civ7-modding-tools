# Native execution: what must cross the game boundary?

**Direction from the product owner.** Prefer a direct native operation to
UI automation. Keep immediate engine work synchronous. Let the in-game
Effect/oRPC service own genuinely asynchronous native work. Do not port
the display-queue workaround, automatic dismissal, blanket waiting or an
observation loop merely because an old caller used it.

**Engineering finding.** A synchronous engine function, a completed
client call, a Tuner response and a visible game outcome are different
things. Test them separately. The [three views](habitat-architecture.md)
show the intended ownership, not proof that all four boundaries work.

## What can I do in this session?

Start with the operator's decision. Opening Civ, hosting a game and
entering a loaded world are three independent requests. An uncertain
reply to one never authorizes the next. The [CLI guide](../../system/cli/OPERATIONS.md#game-commands)
owns usage. The table follows the [game topic](../../../plugins/cli/topics/game/src/index.ts)
and [Operations](../../../services/civ7-operations/src/service/router.ts).

| Decision | Entry and owner | What the result establishes |
| --- | --- | --- |
| Open Civ | `game launch` asks the macOS host for one Steam handoff only when the Civ bundle count is zero. | `requested` means the OS accepted the handoff. Check the menu independently. |
| Find out where Civ is | [`game status --session`](../../system/cli/OPERATIONS.md#inspect-the-current-session) reads the host process count, Tuner states and matching Controller document. | A foreground menu can still be playing its intro. Missing facts are unknown. No action is prepared. |
| Set up a new game | `game start` selects an installed map. Local Studio **Play** uses one configured draft. Operations coordinates the daemon's file work and Controller's shell calls. | Preserve partial setup and Host evidence separately. A [saved setup](#saved-setup-and-overrides) supplies options for a new game. |
| Enter a loaded game | `game begin` goes through Operations and Play. Controller checks the [waiting participant](../../../services/civ7-controller/src/service/modules/game/model/policy/begin.ts). | Dispatch of the manual readiness notification. Observe `GameStarted` separately. |
| Inspect and decide | Check the world with `game map summary`. Find a blocker with `game play priorities` and inspect a unit or city through the [Play reader](../../../services/civ7-play/src/client.ts). | Current evidence for that viewer. A path preview cannot move a unit. |
| Delegate turns | `game autoplay` reports status with read access. Operations admits changes and Play checks the player and settings. | Configuration can change even if activation fails. [Review the original start](../../system/cli/OPERATIONS.md#review-an-autoplay-start) before another decision. |
| Try again | `game restart` asks Civ to restart the current game. To change a draft, return to the menu, edit and choose **Play** again. | A [native Restart](#two-drafts-in-one-civ-process) can reuse an embedded seed. Verify the new world independently. |
| Leave a game | `game return-to-menu` requires a reviewed participant and turn plus explicit acceptance of lost progress. Operations consumes that review once. | The native request can discard unsaved progress. Check arrival at the menu separately. |
| Close Civ | `game exit --now` uses Operations and the shell Controller. Only the foreground main menu can accept Exit to Desktop. | Dispatch, refusal or uncertainty. A disconnect leaves closure unknown. Even observed process absence cannot establish a clean shutdown. |

**One exit path.** Bare `game exit` prepares a shell target. The shortcut
keeps that same request in memory and sends it once. For recovery across
loss of the CLI itself, save the preparation before `--send`. Both paths
use the authenticated Local API and [Operations writer](../../../services/civ7-operations/src/service/model/policy/action.ts).
Record possible dispatch before calling Controller. After reply loss use `--receipt` with
the original request. Never replace its daemon, shell boot or connection
epoch. A replacement daemon can recover a matching receipt without Civ.
There is no player decision at the idle menu and no automatic return,
forced quit or relaunch.

**Input is not always an action.** In the shipped main menu, an input during
an intro can skip the movie and return `false` from `canPerformInputs()`.
Do not use that method as a passive probe. The [Controller](../../../apps/civ7-controller-mod/src/bootstrap.ts)
checks the foreground menu without changing it. [Exit](../../../services/civ7-controller/src/service/modules/shell/model/policy/exit-to-desktop.ts)
also requires the native capability on the current document. There is no
fixed delay after the menu becomes available.

**Choose the read for the question.** Use `game health` for Tuner discovery,
`game status` for a verified turn and `game operations current` for shared
work. `game status --session` distinguishes loading, an interactive menu,
a manual Begin prompt and a participant or observer when the current
[document](../../../services/civ7-controller/src/service/modules/instance/router/ping.ts)
can supply those facts. It never calls the menu input handler or prepares
[Return to Menu](../../../services/civ7-controller/src/service/modules/game/model/policy/return-to-menu.ts),
which can register listeners. Check eligibility again at execution.

### Exit and shutdown

On Civ VII 1.5.1 for macOS, the normal menu and Controller issued the
same native request. A successful request did not establish a clean exit.

| Action | What the game did |
| --- | --- |
| Select **Exit** on the foreground main menu | Mouse release activated the button and called `engine.call("exitToDesktop")` once. The same menu stayed interactive. No quit dialog appeared. |
| Send Exit through Controller | The bridge fulfilled the call. The original receipt said `sent`. The same shell still accepted input. |
| Choose macOS **Quit** directly on a fresh menu | `UserRequestClose` opened **Confirm Quitting**. **OK** invoked `userConfirmedClose` from `core/ui/shell/root-shell.js`. Shutdown began, then the game crashed. The fault also occurred without any community mods active. |

A quit dialog is not a missing step in the menu action. Never have
Controller confirm a dialog, retry the command or switch quit paths.
[Check the original attempt](../../system/cli/OPERATIONS.md#exit-civ-vii-from-the-main-menu)
and observe the process independently. The [shell regression](../../../apps/civ7-controller-mod/test/runtime/realm.test.ts)
checks that observing a still-interactive menu cannot rearm Exit.

To qualify a fix, verify one action on the target game build. Match the
process and launch time to a normal Steam exit and check for a matching
crash report. Neither `GUIShutdown start` nor process disappearance proves
success. The native fault's cause is unknown.

### Which controls are missing?

1. **Protect progress before automating Continue.** Save & Deploy writes
   map content. Keep saving and loading game progress in Civ until a caller
   can identify a completed save, review an overwrite and select a compatible
   save unambiguously. At resources `9cca6c652`, under `Base/modules/core/ui`,
   `shell/main-menu/main-menu.js:1114–1122,1158–1163,1189–1194` selects the
   newest local single-player game state, checks mods and can reset setup
   **before** requesting the load. Admit before that first possible write.
   If the selected save changes, stop. `save-load/model-save-load.js:395–435`
   distinguishes age transitions from ordinary loads. A new boot alone
   cannot identify the loaded save.
2. **Resolve a blocker before advancing.** Follow one offered decision
   through eligibility, one permitted action and a fresh observation of its
   effect. `game play end-turn` checks readiness only. Neither managed Play
   view exposes `turn.request` and [Controller refuses the send](../../../services/civ7-controller/src/service/modules/game/router/turn-send.ts).
   Require an ordinary native action and shared admission before offering it.

## Which launch produced this map?

**Play once from local Studio.** The [local session](habitat-architecture.md#run-in-game-delivery)
separates asking the shell to start once from proving which world loaded.
To verify completion, connect the accepted Start, its generation and its
first live load. A Controller boot identifies a document and a Tuner
epoch identifies a connection. Neither is a launch receipt.

Of the four startup files below under `Base/modules/`, only the main
menu changed between `9f6b93e12` and `9cca6c652`. Neither revision
demonstrates a link from an accepted start to the current load.

- `core/ui/shell/create-panels/create-game-model.js:125-129` calls
  `engine.call("startGame")` without consuming a result.
- `core/ui/shell/main-menu/main-menu.js` issues the campaign GUID during
  setup, even if the player abandons it (lines 1619–1624 in the earlier
  pin, 1623–1628 in the later one).
- `base-standard/ui/automation/automation-test-support.js:664-677`
  distinguishes starting from loading, not which request succeeded.
  The same directory's `automation-test-load-game.js:24` handles
  `GameStarted` on load as well.

The shared map loader records the admitted plan around generation.
Another launch can reuse that plan and a save can retain it.

**Counterexample for the adapter.** Keep A's setup and fresh log. Supply
a first runtime snapshot from another game B with the same seed and
dimensions, or a reload at turn 11. At `b8e0e64b2` Operations returned
`completed` in both cases, even after recovery. At `16c3a4157` it returned
`uncertain` and recorded the missing link, `runtime.loadedArtifact`. With
no first runtime read it also recorded `runtime`, without discarding a
valid log. These are [controlled substitutions](workspace-qualification.md#run-receipts-and-offline-replay),
not a way to identify the current world. No use of `Game.getHash()` as
a launch identifier is established.

Ordinary [daemon startup](../../../apps/civ7-daemon/server.ts) supplies
no Start adapter. Operations refuses a new Run before writing.
The [selected session](habitat-architecture.md#run-in-game-delivery)
uses the same Controller boundary as the [private trial](#two-drafts-in-one-civ-process).
The desktop check substitutes a simulated game. Neither a successful
dispatch nor a current turn establishes which draft loaded.

**What a fresh scripting log proves.** On the migration candidate,
`apps/civ7-daemon/src/runtime/adapters/maps/fresh-log-files.ts`
checks one observation window. The log may initially be absent in an
existing directory if the file's creation time shows it appeared after
the baseline. Once seen, the file must keep its identity and every
sampled byte. The reader includes appends visible at the post-read size check.
Both lifecycle markers must use bounded JSON, even for one part. A gap,
a failure marker or extra generation fragments invalidate the evidence.
A single ordered pair supports generation through the last sample only.
It cannot exclude a later Restart or
identify the currently loaded game.

**Native evidence.** In [diagnostic start D](workspace-qualification.md#same-map-different-starts),
compare the shell before and after `Network.hostGame` returned true,
the first pre-resolution config, three map hooks (`RequestMapInitData`,
`GenerateMap`, after execution), and the started game. All seven samples
agreed on `GUIDHi`, `GUIDLo`, `LogFrameGUID`, `GUIDCampaignSetup`,
`RandomSeed` and `IsSavedGame`. The map script used
`Configuration.getGameValue(key)`; App UI used
`Configuration.getGame().getValue(key)`. `gameGUIDHexString` was empty.
**None of the GUIDs, even together, identifies a generation.**

```mermaid
flowchart LR
  D["D: host River Trial and save"] --> R["R: Restart, new generation"]
  R --> B["B: fresh start, original seeds"]
  B --> C["C: reload D, no new generation"]
  D -.->|Same identifiers| R
  D -.->|Same recorded map outputs| B
  D -.->|Same identifiers and seeds| C
  classDef anchor fill:#244e83,color:#fff,stroke:#82bafa
  classDef other fill:#754512,color:#fff,stroke:#efbb71
  class D anchor
  class R,B,C other
```

**Compare representations without guessing.** Preserve both halves in
order and record the source and type. In B the UI's negative signed
`bigint` low half plus 2^64 exactly equalled the map's positive `bigint`
and the config's original UInt64 decimal token. Never round through a
JavaScript number. Reject missing, out-of-range or all-zero pairs. In R
both negative UI seeds plus 2^32 matched the respective config UInt32s.
Validate the signed range first. The map hooks recorded only an
out-of-range number for R's game seed. Its raw value is unknown.

**Miss the first game read on purpose.** Hold D's accepted dispatch fixed.
R retained the identifiers and reported a fresh game. B matched both seeds
and the output. C retained both seeds and identifiers but was a saved game.
Withhold the current saved flag or D's original anchor and require an
unresolved result, not a replacement anchor from the first reconnect.

The observed Restart changed seeds. A **same-seed** Restart is a test
case, not an observation. Two generations in D's window disqualify it,
but one visible pair cannot exclude a second buffered or omitted generation.
Even a later end marker cannot prove a missing event never happened.
Require a link from this accepted dispatch to its generation and the
current unsaved load. A single-use native identity would work. So would
a callback reserved by the dispatch for its first game document at
creation, even if that document never becomes ready. A failed or replaced
document must invalidate the callback. A static token in the generated
script can be reused. Neither form of exclusive handoff is established.

**Why a generic game event cannot fill the gap.** At `9cca6c652`,
`base-standard/ui/world-input/world-input.js:61–68` handles `GameStarted`
on UI hotload. `core/ui/component-support.js:1412–1478` can initialize the
default scripts at several loading states. The flag in
`base-standard/ui/automation/automation-test-load-game.js:16–25,90–111`
belongs to the automation test, not to an ordinary host request.
A Controller boot, a persistent flag or the next ready event could all
refer to a replacement. No initial poll or browser session is required
if the handoff itself survives until readback.

| Change just the timing | Required outcome |
| --- | --- |
| Stop polling after dispatch. Resume on the original ready document. | Only an independent link to that dispatch and generation can establish success. |
| Replace it before verification. Deliver the original reply late. | Uncertain, even for an identical seed. Do not redispatch. |
| Replace it after verified readback but before cleanup. | On clean finalization, keep the original result as history. The new live map is unknown. |

The last check must establish the three facts together. The current
`services/civ7-operations/src/service/model/policy/evidence.ts` reads
runtime then log. Read order does not provide that guarantee. The
receipt lookup time (`operations.current.observedAt`) cannot renew it.

Rediscover the game after the shell changes and keep the target stable
during readback. If an accepted dispatch loses its response, report an
uncertain outcome and do not resend it. A newer log line alone cannot
resolve that uncertainty.

### Configured Play with one Controller

In [CIV-144](https://linear.app/mateic/issue/CIV-144), one desktop editor
and one running Civ VII process played three unsaved drafts. Neither named
map pack nor the old Studio map add-on was present. Controller supplied
both UI scripts and a single registration. **Play** replaced only
`{civ7-controller}/maps/studio-run.js`. The other six files stayed unchanged.

| Draft | Size | Major players | Map seed | Game seed | Observed |
| --- | --- | ---: | ---: | ---: | --- |
| Heartlands, sea 0.40 | Large, 96 x 60 | 10 | -1486618096 | -1486618097 | Turn 1 |
| Heartlands, sea 0.46 | Large, 96 x 60 | 10 | -1486618096 | -1486618097 | Turn 1 |
| Standard | Standard, 84 x 54 | 6 | 1234 | -1234 | Turn 1 |

The operator returned to the main menu between drafts. No application
restart, catalog installation or Save was needed. The reference to
**Standard** in the last row is the recipe, not the named map pack.

**What to compare.** Match the request and artifact IDs and the config,
manifest and launch digests in the installed program to the generation
and completion logs. Each draft had a distinct plan and game boot.
Check `GameCoreAppConfig.log` for the selected script, age, signed seeds,
active slots and player choices. All three used Antiquity, King, Quick
and Augustus leading Rome. Independently read the game with
[`game map summary`](../../system/cli/OPERATIONS.md#recover-the-current-map-and-game-seeds).
A shared script path alone cannot distinguish the drafts.

**What remained unknown.** HyperDX recorded three Start operations,
three indeterminate `shell.hostStart` exchanges and three invalid Tuner
results. The daemon spans were internal. Neither a browser-to-daemon trace
edge nor a successful Host reply was observed. Do not retry to obtain one.
The generation record and a current turn are still separate evidence.

### Saved setup and overrides

Local Studio and the Local API shared one listener. With Civ at the main
menu, the author chose a saved single-player configuration in Studio,
edited the draft and selected **Play** once. No manual setup in Civ was
needed for the launch.

- With a required add-on unavailable, [Controller](../../../services/civ7-controller/src/service/modules/shell/model/policy/saved.ts)
  refused the file before loading it. No setup writes, draft replacement
  or Host followed. The manual file had category `0` even though the
  `NORMAL` query used `1`. Pass the category from the unique result.
- With a compatible file, Civ kept **Quick** without a speed override.
  The draft replaced Small and six players with Large and eight. Controller
  read back **Balanced** for Start Position before Host. This verifies the
  option, not a change in where Civ placed a player.
- The game configuration confirmed Antiquity, Emperor, Augustus leading
  Rome, slots 0 to 7, map seed `-315697329` and game seed `-315697330`.
  The game reported the Controller script, 96 x 60 and a playable Founder
  on turn one. **Read Civ seeds** in the same editor returned both seeds.

**Why turn one is insufficient.** Before [the native footprint fix](https://linear.app/mateic/issue/CIV-148),
the same Heartlands draft (sea 0.46) reached turn one despite a generation
error at Nachi Falls. All eight starts were missing. With the same config,
seeds and plan, the corrected loader recorded matching generation and
completion data, eight starts, and no land/water or cover discrepancies.
Only the Controller draft script changed during Play.

The trace showed one `shell.hostStart` and an unreadable Tuner result.
The operation stayed uncertain. Check the original receipt, generation
log and game state independently; never submit again to get a clearer
reply.

### Named Heartlands and Restart

The [named release](../../system/mods/orison-heartlands.md#play-and-reroll)
uses `{orison-heartlands}/maps/orison-heartlands.js`, not the draft slot.
[Start](../../system/cli/OPERATIONS.md#start-an-installed-single-player-map)
from the menu and [native Restart](../../system/cli/OPERATIONS.md#request-one-single-player-restart)
used the same installation, without opening a new Civ process.

| Action | Map seed | Game seed | Confirmed starts |
| --- | ---: | ---: | ---: |
| Start on Large | -315697329 | -315697330 | 10 |
| Restart | 1991888296 | 1991887993 | 10 |

Both game boots reported 96 x 60, a fresh completed generation without
missing starts and a movable Founder on turn one. Studio did not supply
the map. Controller operated and observed these checks; they do not
demonstrate a session with Controller absent.

### The local authoring loop

In [CIV-129](https://linear.app/mateic/issue/CIV-129), the
[ordinary local launcher](../../../apps/mapgen-studio/README.md#local-draft-session)
served the editor and daemon from the tree merged at `6d059c810`.
One desktop tab and one Civ VII 1.5.1 process ran Standard with six
players. The author previewed A, started it once from the main menu,
chose **Restart** in Civ, edited and previewed B, returned to the main
menu and started B once. All three games reached turn one.

| Action | Plates | Map seed in Civ settings | Map seed in generation | Game seed in both |
| --- | ---: | ---: | ---: | ---: |
| Start A | 8 | 417301 | 417301 | 613021 |
| Native Restart | 8 | 1757683717 | 417301 | 1757683679 |
| Start B | 9 | 417302 | 417302 | 613022 |

**What the author can recover.** The pause menu, Studio and the CLI
agreed on both **settings** at each turn. Studio confirmed each Copy
and withheld the old pair during transitions. The same public Controller
reader rejected the wrong realm and the previous game and shell boots,
then answered valid requests on the same connection.

**What generated.** The installed scripts matched the two submitted
manifests. Each fresh log window contained one complete generation and
completion pair. At the recorded setup, only the corresponding recipe
reproduced the plan. Restart reused A's script and changed only the game
seed in the recorded setup. Substituting the displayed map seed changed
the plan. This comparison distinguishes the draft edit from changes to
game options. It does not establish final grid equality.

**Independent count.** In each of the three windows Civ recorded one
`Network Session Hosted` in `net_connection_debug.log` and one complete
`Stage_NewGame` in `AppStateLoadGame.log`. Count the hosted event, not
the two setup lines describing the server and transport. The middle
load came from native Restart, not a third Studio action. There was no
additional load on reconnect or status check. These observations count
effects, not outgoing commands.

**What stayed unknown.** Operations recorded setup writes for two
requests. Both Host replies were unreadable. Checking each original
attempt did not dispatch again. The [daemon traces](habitat-architecture.md#what-a-hyperdx-trace-can-tell-us)
showed two Starts, two status checks and three manual seed reads. They
contained internal spans only, not a browser-to-server trace edge.
Neither the traces nor the independent generation comparison turn an
uncertain receipt into proof of the world on screen.

### Two drafts in one Civ process

In CIV-119 at `574410f9a` on Civ VII 1.5.1 (1334128, Metal), the shell
already recognized one eligible `{mod-swooper-studio-run}/maps/studio-run.js`
row. The author returned to Civ's main menu and explicitly started B
from Studio without restarting Civ. Both games used Standard with six
players. The game menu confirmed both seed pairs. Studio observed turn 1
in each game.

| Draft | Mantle plates | Preview sites | Map seed | Game seed |
| --- | ---: | ---: | ---: | ---: |
| A | 8 | 16 | 417301 | 613021 |
| B | 9 | 18 | 417302 | 613022 |

For each request, the submitted draft, manifest and captured script
matched the ordered generation and completion records in its fresh log
window. Each recorded plan matched the independently compiled Standard plan.
Substituting the other mesh at the same setup changed the plan fingerprint.
For both drafts the offline comparison rejected missing evidence, the
other log, the other script and the other operation. Restoring each
matching set reproduced the original comparison. This check uses
captured inputs, not a wait or a log reader in the editor.

Both receipts had already settled with setup writes observed and the
host return unknown. Each `shell.hostStart` issued a ticket and its single
`take` was classified `invalid`. The independent comparison identifies
the draft used for each generation. It leaves both receipts uncertain
and supplies no durable identity for the active world. The trial did
not exercise Civ's **Restart** button or first discovery of a new row.
The [earlier browser trial](https://github.com/mateicanavra/civ7-modding-tools/blob/e2974becff85a50a3c767134e7920456b03f5613/docs/projects/civ7-direct-control/workstream/studio-run-in-game-robustness/proof-ledger.md#L47-L94)
used the former catalog path `{swooper-maps}/maps/studio-current.js`.

### Which draft did this world use?

A reload can preserve a world's origin without being the start that
Studio requested. Answer the author's question separately:

| Claim | Evidence required |
| --- | --- |
| A recorded generation used the draft | The admitted full configuration digest, including metadata, in the generation record. This does not identify the world on screen. |
| This world used that draft and program | A successful generation bound both digests to the world being read. Read them from that world, not the installed files. |
| The generation inputs match | Also compare the actual seeds and settings. Neither program identity nor the visible portion of the map establishes complete terrain equality. |
| This Run loaded that world | The dispatch, generation and first document must also satisfy the preceding test. A valid reload cannot close a new Run. |

**What to compare at `b8e0e64b2`.** The catalog's `envelopeHash` and a
temporary map's `canonicalConfigDigest` cover the whole admitted draft.
The catalog's `configHash` covers the recipe settings only. A metadata
edit can change the draft without changing those settings. Compare against
the submitted draft, not the editor's latest contents.

For a given recipe, the [two producers](habitat-migration-design.md#one-map-program-two-producers)
use the same emitted game program. The [build](../../../packages/map-realization/src/tools/build.ts)
records `programSha256` for Standard and `heartlandsProgramSha256` for
Heartlands in `packages/map-realization/dist/program.json`. Each digest
covers the private program and excludes modules supplied by the game.
The selected map's `Script` is a path. Replacing its contents leaves the
selection unchanged.
Neither the build receipt nor the latest successful generation can tell
the Controller which program created a world it reopened.

**A path is a valid configuration read.** At `9cca6c652`, under
`Base/modules`, `base-standard/ui-next/screens/pause-menu/pause-menu-model.js:340–344`
reads `Configuration.getMap().script` in the game UI. The Controller's
typed selection read is in the shell. The separate game UI probes in
[A, D, Restart, B and reload](workspace-qualification.md#same-map-different-starts)
all returned the same script path. Restart produced different terrain.
D and its reload kept the same registration; no substitution was tested.
Even a filename containing the draft digest would identify a configuration
value, not prove that the selected file ran.

**Candidate, not an API contract.** At `9cca6c652`, under `Base/modules`,
`base-standard/ui/tutorial/tutorial-manager.js:1859–1880` uses
`GameTutorial` properties for the current save. The non-player branch in
`core/ui/utilities/utility-serialize.js:8–19` uses the same calls. The
catalog helper can write missing metadata during initialization. Do not
construct one to make a read. No map script in the pinned corpus shows
that successful generation can write to this same store.

Only if a new trial is justified, check for the writer at successful
generation and the reader in the active game first. A supported path
would have to preserve A after replacing the installed program with B
and reloading A. Generate B with the same draft and require B, then vary
just the seed. A world without a record, or a change of viewer or
document during readback, must yield unknown. Never backfill from UI,
the current catalog or the latest log. Even a positive result would be
local provenance, not proof of launch authority.

## Explore: remove the workaround from the plan

Which outcome does the author need? Inspect the rendered map without
changing player knowledge, reveal hidden terrain to a player, and keep
live sight over every tile are distinct. The [official UI](../../../.civ7/outputs/resources/Base/modules/base-standard/ui/district/district-health-manager.js)
distinguishes hidden, revealed under fog and visible. A filled minimap
does not prove persistent sight or unchanged gameplay.

| Lead | Evidence and disposition |
| --- | --- |
| Native Map panel: Explore All | Best lead for inspection. Installed Mac 1.5.1.38 contains distinct Explore All, Reveal All and Enable FOW labels. The [earlier investigation](../cli-command-taxonomy/workstream-record.md) D9-D11 described a render override and found no script binding on that build. A string proves neither a callable command nor its absence today. |
| `Visibility.revealAllPlots(playerId)` | [Historical live evidence](../cli-command-taxonomy/HANDOFF-2026-06-11-live-validation.md) includes discovery effects. The [current CLI](../../system/cli/OPERATIONS.md#check-local-map-visibility) counts visibility without changing it. It offers neither `--reveal` nor `--explore`. |
| `WorldBuilder.MapPlots.setAllRevealed(playerId, revealed)` | [App UI inventory](../../system/direct-control/SIEVE-ENGINE-REFERENCE.md#worldbuilder-and-map-mutation-endpoints) records this editor endpoint. Its name is not evidence of render-only behavior or safe reversal. |
| `EFFECT_EXPLORE_ENTIRE_MAP` and `setFoWVisibility` | The [SDK constant](../../../packages/sdk/src/constants/EFFECT.ts) identifies a game effect. The installed executable groups the latter with WorldUI overlays. Neither proves a whole-world scripting command. |
| Tracked grants, visibility counters, queue suspension and purge | Reject for Explore, including fallback use. [September's 6,996 visible plots](../native-map-controls/earthlike-climate.md) used suspension. [October's report](../native-map-controls/relief-coherence.md) still had a wonder cinematic. Neither identifies a simpler replacement. |

The [June decision](../cli-command-taxonomy/workstream-record.md) D11
changed the default from fogged terrain to sustained visibility. Test the
author's actual view, not just a count. On the Pro, `dcd75d502a` extracted
the reveal wrapper **before** the June tracked-grant change `2e12d02b29`.
The September Huge 1018 receipt still used grants and queue suspension.
That rules out this wrapper as a later replacement, not all native paths.

At `f44ba7ca4`, review of available Mini sessions, local Git refs, the
pinned resource tree and installed game strings did not identify a later
callable Explore All. A second search on the Pro checked refs and reflogs
after July 31 for visibility, reveal, explore and fog operations across
TS, JS, MJS, Lua and Markdown, plus the stash inventory and archived viewer
scripts. No later binding surfaced. This cannot exclude a differently
named primitive, an unrecorded console session or a newer build.

The October 9 script receipt (`fog-off-receipt.json`, `--explore
--disposable --settle-ms 1200`) also used the tracked grant: visibility
rose from 7 to 2,280 with three cinematics and two popups suppressed.
That result does not qualify a native Explore command.

The old [proof corpus](PROOF-CORPUS.md) preserves questions about outcomes,
not a requirement to preserve grant calls.

**Two adjacent defects.** The [reveal wrapper](https://github.com/mateicanavra/civ7-modding-tools/blob/a1418d209634f0d11639461593120e3f995cd521/packages/civ7-direct-control/src/play/map/visibility.ts)
can label 5 of 100 unchanged as already revealed and 5 to 6 as revealed.
Missing evidence is not a zero count. [Screenshot capture](https://github.com/mateicanavra/civ7-modding-tools/blob/a1418d209634f0d11639461593120e3f995cd521/services/civ7-control/src/service/modules/view/router/appshot-capture.ts)
also suspends and clears unrelated displays, then resumes the queue.
Do not do that for capture. Report an obscured frame if a non-destructive
native capture cannot provide a clean one. Explicit screen dismissal is a
different action, never a side effect of inspection.

**Qualification, not a runtime wait loop.** First compare the current
App UI and Tuner member inventories with the prior [owner probes](../civ7-direct-control/workstream/capability-inventory/owner-runtime-probes.md).
On an authorized disposable save, compare the native panel action and each
supported candidate on separate identical starts. Keep build, realm, boot,
player, map and camera fixed. Include hidden and fogged plots, an unrelated
prompt and a pre-suspended queue. Record the native return, revealed and
visible counts against the full plot count, render and discoveries at
invocation and at a later independent sample. Assert no queue or grant
writes, no lost prompts and no automatic repeat. For a render-only claim,
player knowledge must not change. For lasting visibility, require full
sight later. If only reveal passes, expose only reveal under its own name.

## Engine commands: from official files to typed calls

**Share the evidence. Keep execution in each realm.** Neither MapGen nor
Controller calls the other. When a map script and the game UI use the same
native method name, qualify each use independently. This applies to reads
as well as commands.

```mermaid
flowchart TD
    A["Pinned game files"] --> B["Materializer reads source maps and JS"]
    A --> C["Command IDs and metadata"]
    B --> D["Observed calls and evidence of realm membership"]
    C --> D
    D -->|"UI call sites"| T["ShippedUiCall: source facts only"]
    D -->|"Map script and other bindings"| E{"Verified for this build and realm?"}
    T --> E
    E -->|"No"| U["Research inventory only"]
    E -->|"Yes"| F["Generated type in the matching game-api entry"]
    F -->|"Shell UI"| S["Controller shell operations"]
    F -->|"Map script"| G["Map script adapter"]
    F -->|"Game UI"| H["Controller game operations"]
    classDef source fill:#244e83,color:#fff,stroke:#82bafa
    classDef admitted fill:#216044,color:#fff,stroke:#62cb95
    classDef held fill:#784b0c,color:#fff,stroke:#efbd51
    class A,B,C,D,T source
    class E,U held
    class F,G,H,S admitted
```

### What the generator knows

The [materializer](../../../apps/civ7-api-materializer/src/projection.ts)
records the build, snapshot digest, declaration sources, diagnostics and
unresolved dependencies in `@civ7/game-api`. Keep three facts distinct.

- [Shipped UI call sites](../../system/direct-control/MAP-START-EVIDENCE.md#find-related-controls-in-the-pinned-build)
  preserve receiver, member, bridge selector, argument syntax and source
  location. `ShippedUiCall` describes the shipped JS only. [Controller's
  document binding](../../../services/civ7-controller/src/service/base.ts)
  checks the two main-menu Exit calls against it without importing data
  into Civ or assuming a native return type.
- [Realm membership](../../../apps/civ7-api-materializer/src/realms.ts)
  starts at official map configuration or UI registrations and follows
  retained **declaration** edges. Function bodies can use additional modules.
- [Module resolution](../../../apps/civ7-api-materializer/src/module-resolution.ts)
  maps selected absolute imports to declarations. The map app selects
  support modules explicitly. Controller selects ContextManager and its
  dependencies within the game UI set. Neither path discovers native globals.

### Terrain read across two realms

**Both callers pass two coordinates. A common numeric signature and
identical semantics remain unverified.** The Base snapshot for 1.5.1.38
(build 26660673, resources `9cca6c652`) gives these examples under
`Base/modules/base-standard/`.

| Shipped source | Evidence for `GameplayMap.getTerrainType(x, y)` | Limit |
| --- | --- | --- |
| `maps/archipelago.js:225–228` | The map loop compares the result with ocean and coast IDs. | No guarantee about freshness after a terrain write. |
| `ui/unit-flags/unit-flag-manager.js:397–405` | A game UI helper passes the result to `GameInfo.Terrains.lookup`. | Its loop allows `x == width`. This cannot establish valid bounds or wrapping. |
| `ui-next/tooltips/plot-tooltip/helpers.js:13–23` | The tooltip also checks `isLake` before labelling a coast as a lake. | Display logic cannot redefine the raw terrain key. This module is outside the game declaration set. |

To reproduce the comparison, match the SHA-256 of `.civ7-source-receipt.json`
to `provenance.receipt.sourceSnapshot.sourceReceiptSha256`. Parse Base JS
and embedded TS/TSX with TypeScript 6.0.3. Count direct call expressions
with the literal receiver and member above. Join each virtual module ID
to `catalog.realms.{map,game,shell}.moduleIds`.

The 16 JS files each match the call count in their embedded sources.
Counting each pair once gives **37 calls**, all with two arguments.
Eight fall in the map set, two in game UI, none in shell and 27 outside
all three. Nine of those 27 occur in `maps/map-utilities.js`, which
`map-resolution.json` explicitly resolves. Missing membership leaves
the realm unresolved. These counts exclude aliases and dynamic selectors.

**Why keep the arguments?** In an in-memory copy of embedded
`maps/archipelago.ts:285`, swapping `iX` and `iY` changed the source digest
and argument order. The count and TypeScript's `transpileDeclaration`
output stayed identical with the materializer's compiler options.
The snapshot detects changed bytes. Recording the ordered expressions
identifies the changed call even when the declaration stays the same.

**MapGen Core** uses `EngineAdapter`. Studio's worker and the CLI run the
selected recipe headlessly without a daemon or game. Only Civ runs the
installed script. Its [loader](../../../packages/mapgen-game/src/loader.ts)
supplies the [native adapter](../../../packages/mapgen-game/src/adapter.ts).
The numeric terrain result is a local expectation. MapGen owns when to
sample after maintenance and checks river metadata separately from terrain.

**Controller** binds the actual receiver in the current document.
Keep boot, viewer, observer and bounds checks. Recheck sight before
reading details and validate each numeric ID and row key. Hidden and
revealed cells carry no terrain. Discard the sample if the viewer or
individual visibility changes, even with identical totals. Copying the
map snapshot's integer coercion here could turn a missing value into zero.
See **Generating native signatures** in the [migration design](habitat-migration-design.md).

### Extending the evidence

**First batch for [session controls](#what-can-i-do-in-this-session).**
Use the [materializer's existing generation and drift checks](../../../apps/civ7-api-materializer/package.json)
to compare Host, Begin, Restart, Return to Menu and Exit to Desktop together.
Keep a bounded set of call-site facts in the existing [game API catalog](../../../packages/civ7-game-api/package.json).
Distinguish shipped JS from mapped sources. For each module, record which
roots reach it through static JS imports separately from declaration edges.
For example, under `base-standard/ui-next/screens`, `pause-menu/pause-menu.js:15`
imports the pause menu model, which in turn imports the load screen model
at line 13. A declaration scan alone can miss both bodies. Neither graph
proves a native method is available in a running document.

Check the shipped module, literal selector and observed argument count in
the [Controller contract tests](../../../services/civ7-controller/test/mechanics/contract/client.typecheck.ts). Include a missing selector,
a changed receiver and a dynamic selector as negative cases. Leave unresolved
calls in the evidence. Keep the catalog out of the shipped mod. Never derive
grants or CLI verbs from a discovered call.

For example, `core/ui/shell/main-menu/main-menu.js:394–401,1402–1411,2008–2010`
checks `UI.canExitToDesktop()` and menu input state, then calls
`engine.call("exitToDesktop")` without awaiting it. The source supports the
selector and observed argument count. Only the current shell can establish
whether the menu is on top and the capability is available. A menu underneath
a dialog must refuse. The pause menu also calls `exitToDesktop` in
`base-standard/ui-next/screens/pause-menu/pause-menu-model.js:158`.
That second occurrence gives the player no new command. The accepted Exit
path is restricted to the foreground shell.

Collect observations from [embedded sources](../../../apps/civ7-api-materializer/src/source-maps.ts)
before [declaration emit](../../../apps/civ7-api-materializer/src/declaration-emit.ts)
discards bodies. Keep these observations separate from callable types.

| Source in official Base | What it proves | What it cannot prove |
| --- | --- | --- |
| `modules/core/ui/cohtml.js`, `engine.call` | Named C++ handlers use a promise-returning bridge. | Which handlers are bound or what each resolves to. The shell's `create-game-model` wrapper drops the promise from `startGame`. |
| `modules/base-standard/data/unit-commands.xml` and gameplay schema | Command identifiers and metadata in a particular content set. | Payloads, eligibility or availability in another realm or DLC set. |
| Embedded `ui/interface-modes/interface-mode-add-to-army.ts` | A check uses an empty object; the request supplies X and Y. | That check and send share an input type. Both argument objects are typed as `any`. |

On Base 1.5.0.43 the stewards found 52 direct `engine.call` sites with
10 literal names in 960 embedded TS/TSX sources. The installed 1.5.1.38
sample had 53 sites with the same 10 names in 990 sources. Neither count
includes all JS or indirect selectors. Separately, 152 three-argument
`Game.*Commands.sendRequest` or `Game.*Operations.sendRequest` sites in
the pin included 107 nonliteral selectors. These counts are **uses**, not
the number of commands or supported signatures.

1. Traverse the TS AST and unmatched shipped JS. Keep revision, content
   set, source location, receiver, selector expression, argument tuple
   and result use. Deduplicate mapped JS against its source. Retain
   dynamic and unresolved expressions as such.
2. Join IDs, enums and declarations. Keep check and request distinct.
   Test the promise-discarding wrapper and mismatched payloads as negative
   controls. A module import or name match alone cannot establish a realm.
3. Emit callable types only with an authoritative signature or independent
   binding evidence for that build and realm. Reject unsupported variants.
   Test regeneration and drift before either consumer adopts a signature.
   Do not infer a typed native Explore command from its UI label.

## Controller: discriminate three boundaries

The CLI and daemon first used [service v8](habitat-migration-design.md#service-and-caller-contracts)
at `c92b856a9`. The [separate callers](workspace-qualification.md#managed-play-callers) landed on Habitat 0.40.0
and service v9 for [host composition](habitat-architecture.md#runtime-where-code-executes).

1. **Local invocation.** Only the mod's realm entry constructs the
   Controller client. `Civ7ControllerV1` validates the request and awaits
   that client inside the document. Keep one entry over the public
   contract and issue each native action once.
2. **Host composition.** Both Play bindings declare `resourceDep` and
   project the ready Tuner executor through `packages/civ7-controller-link`.
   The CLI uses `makePlayReader` with `createController` for independent
   reads. Only the daemon supplies `makePlay` with `createSharedController`
   to Operations for autoplay, Begin, Restart and Return to Menu.
   Neither managed binding grants `turn.request`.
3. **Engine completion.** The App UI console serializes the return value
   immediately. On Civ VII 1.5.1 the shell returned the direct string but
   `{}` for a fulfilled Promise, a deferred one and a handled rejection.
   All three callbacks left their distinct markers in the same document.
   The old Node peers awaited a Promise that the real console did not.

**One submission, one result.** The Controller remains an in-process
service. Only its App UI entry and the host link know that
[Tuner](../../../resources/civ7-tuner/providers/local-socket/session.ts)
needs synchronous strings. See `apps/civ7-controller-mod/src/completion.ts`,
`packages/civ7-controller-wire/src/completion.ts` and
`packages/civ7-controller-link/src/index.ts` on the candidate.

```mermaid
sequenceDiagram
    participant Host as Controller link
    participant UI as App UI entry
    participant Service as In-process Controller
    Host->>UI: begin(request, fresh token) once
    UI->>Service: Invoke typed operation
    UI-->>Host: Ticket for this document and call
    Service-->>UI: Settle in this document
    Host->>UI: take(ticket)
    alt Ready
        UI-->>Host: Consume once, validate nested reply
    else Matching pending
        UI-->>Host: Permit another bounded take only
    else Missing, replaced, interrupted or malformed
        UI-->>Host: No result to rely on, never repeat begin
    end
```

The ticket binds the exchange token, request, operation, realm and boot.
The link also checks App UI state and connection epoch. It permits at most
seven reads within two seconds. The document retains up to 128 entries
for five seconds, including a duplicate guard after consumption. This is
not durable idempotency or a loop waiting for gameplay. An absent result
after submission is indeterminate. A valid reply from a different boot
cannot authorize a new target.

**Loader before transport.** The original shell script was registered
but failed to parse a TypeBox Unicode property escape. App UI also lacks
`TextEncoder`. The mod build at `7598e36cd` handles both locally, without
changing globals or the host dependency. Unused hostname and IDN format
validators fail explicitly. Check both emitted scripts against the real
loader. Registration, an advertised Tuner state and a fixture are each
insufficient.

For example, a native turn request can return immediately. If the caller
asked for dispatch, report that result. If the caller asked whether the turn
advanced, that is a separate claim. Prefer a native notification for it.
Do not require UI quiescence for either. A request interrupted after dispatch
has an unknown outcome, not automatic permission to send again.

### Local experiment

**Historical comparison.** In Habitat 0.28.2, [serviceDep and useService](https://github.com/rawr-ai/rawr-hq-template/blob/habitat-cli-v0.28.2/packages/core/runtime/definition/src/service.ts)
selected [local service construction](https://github.com/rawr-ai/rawr-hq-template/blob/habitat-cli-v0.28.2/packages/core/runtime/process-runtime/src/create-process-runtime.ts#L146-L182).
[Public startup](https://github.com/rawr-ai/rawr-hq-template/blob/habitat-cli-v0.28.2/packages/core/sdk/src/app/start-app.ts)
did not expose the lower-level semantic adapter override. The current
resource projection needs no such override.

Reproduced with Habitat templates and SDK 0.28.2, oRPC 2.0.0-beta.54,
Effect 4.2.2, TypeBox 1.4.9, esbuild 0.28.1 and Node 24.24.0. Browser
IIFEs in Node VM, no external imports. Both needed `TextEncoder`.
**Not a live Civ or Tuner test.**

| Stimulus | Result |
| --- | --- |
| Plain synchronous handler or generator with Effect.sync | Client returned a Promise before the callback ran. Immediate JSON serialization yielded `{}`, not the eventual token. |
| Held Effect.promise | Callback started; settlement waited for explicit release. |
| Bad input / thrown error / bad output | BAD_REQUEST before callback / rejection after invocation / INTERNAL_SERVER_ERROR after callback. An error does not prove nothing happened. |
| Change simulated boot immediately after obtaining the Promise | Unguarded callback ran on the replacement. Checking expected boot next to the native action refused with zero sends. This demonstrates ordering, not actual engine interleaving. |

Replay the [VM fixture](habitat-migration-discovery-replay.md) with an
output object containing a string token. Inject a logging identity callback
via `deps`. Compare plain handler, generator yielding `Effect.sync` and
generator yielding `Effect.promise` over a manually resolved Promise.
Record call return, callback entry, fulfillment and rejection. Serialize
immediately, pass one `setImmediate`, then release. Change simulated boot
between call return and callback; compare against the original request.

### What to prove next

| Owner | Smallest discriminating check | Decision |
| --- | --- | --- |
| Delivery and Live Control | Recheck the [installed Controller](workspace-qualification.md#river-trial-in-the-installed-game) after a loader or bundle change. Match both the nested reply and realm to the expected boot. | Both realms answered in the trial. A built bundle, VM evaluation, Tuner state or ticket alone cannot establish activation. |
| Game Knowledge and Live Control | Seek a native distinction that survives the missed-first-read test. | Restart reused the identifiers. Reload preserved them and the seeds. A new boot proves only document replacement. |
| Play and Testing Design | Compare an immediate native action, a native rejection and an acknowledged but unfinished action. Change target between client invocation and callback. | At the last synchronous point, check the target tied to this request. Return immediate evidence. Do not make completion depend on a UI transition or silently repeat an uncertain send. |

Even a verified reply leaves [launch attribution](#which-launch-produced-this-map)
open. Require that link for verified completion. A local author can still
[try the next draft](migration-resumption.md#local-studio-session) after settlement.

The earlier scan for Effect sleep/iterate/retry/repeat, timers and polling
found 18 files in the retired `services/civ7-control/src/service/modules`.
Prefer direct results or native events for player actions. Observe separately
only when the native return cannot establish the requested outcome.
A load across realms or a user-requested watch does not require ordinary actions to poll.
Timeouts bounding resource use are not gameplay completion algorithms.
The [bounded grid read](../native-map-controls/tuner-runtime-boundary.md)
already uses synchronous native getters. Keep its chunk limits. A host
timeout does not cancel native work, and synchronous does not mean cheap.
