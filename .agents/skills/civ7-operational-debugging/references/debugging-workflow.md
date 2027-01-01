# Choose evidence for the question

## A preview differs from a build or a game

Start with [Studio's preview comparison](../../../../apps/mapgen-studio/README.md#compare-a-preview-with-a-diagnostic-dump).
Match the recipe revision, draft, both seeds, size, ordered players and
supported options. Compare the first differing artifact or trace. Record
any option the other path cannot reproduce. **Run** in Studio previews
offline. Even identical grids cannot identify a running game.

## A mod looks stale

Identify the producer first. For a [mixed pack](../../civ7-mapgen-workstream/SKILL.md#build-a-mixed-map-pack),
check the declared pair of recipe and config ID, then the staged inventory
and the installed `civ7-map-pack`. A Studio Save can change a project file
without updating the installed pack. Check both the mod ID and map ID when
the same map also ships separately. For example, the [installed map selector](../../../../docs/system/cli/OPERATIONS.md#start-an-installed-single-player-map)
`--mod-id civ7-map-pack --map-id orison-heartlands` identifies Heartlands
inside the pack. A menu label cannot identify the registration.
Check the selected file plan and [installation receipt](../../../../docs/system/cli/OPERATIONS.md#mod-replacement).
For the current saved catalog, use [Check installation](../../../../apps/mapgen-studio/README.md#check-installation).
It excludes unsaved edits. For loader or execution questions, correlate
[fresh log events](operational-paths.md#files-and-logs) with the intended
build and document. Do not redeploy just to inspect the installation.

## Find the local Studio session

For a [lost reply](#save-or-play-is-unclear), keep the submitting tab.
Only that tab has the original submission record.

**Standalone preview** can run a map offline. For project files, Save or
Play, run `nx run mapgen-studio:dev --outputStyle=stream` at the repository
root. Open the
[local editor](../../../../apps/mapgen-studio/README.md#local-draft-session)
at the printed URL. Keep the first terminal open. Repeating the command
from the same checkout reuses a matching session.

Local Studio serves the editor and `/rpc` on the same origin. For
[CLI discovery](../../../../docs/system/cli/OPERATIONS.md#game-commands),
use the same checkout, OS account, installation paths and port settings.
Leave `CIV7_LOCAL_API_URL` and `CIV7_LOCAL_API_TOKEN` unset. Setting
either disables discovery. Check `civ7 game operations current --json`.
A failed read leaves pending work unresolved.

## Studio Play is unavailable

First [check the local session](#find-the-local-studio-session).
**Run** previews offline without mods. Local **Play** needs one enabled
add-on, **Civ VII Controller** (`civ7-controller`). It supplies the UI and registers
`{civ7-controller}/maps/studio-run.js` for every supported recipe.
An unsaved draft needs no named release. Check that Civ is at the main
menu with local Tuner access and Studio uses the same Mods directory.

Follow [Install the Controller](../../../../docs/process/CIV-DEVELOPMENT-HOST.md#install-the-controller)
for build, update and activation. For an authorized first install, set
`CIV7_MODS_DIR` to the absolute path of the intended Mods directory.
From the repository root, build and inspect the destination first.

```sh
nx run-many -t build -p civ7-cli,civ7-controller-mod
bun apps/cli/bin/run.js mod manage list --dir "$CIV7_MODS_DIR"
```

If the Controller is absent, install it once.

```sh
bun apps/cli/bin/run.js mod manage deploy --dir "$CIV7_MODS_DIR" \
  --input apps/civ7-controller-mod/dist/mod --id civ7-controller
```

If installed, check activation in Civ.
For an update, close Civ and preserve edits first. A full deploy replaces
the entire package. Each Play request updates only the registered script.

## Save or Play is unclear

- **Save & Deploy** — Follow [Recover a Save](../../../../apps/mapgen-studio/README.md#recover-a-save).
  Check the original submission and receipt. Separate the project write
  from catalog installation. A current file match cannot settle an
  unknown request.
- **Play** — Check the [local draft session](../../../../apps/mapgen-studio/README.md#local-draft-session)
  and [live connection requirements](../../../../docs/projects/civ7-capability-realization/habitat-architecture.md#live-game-demand).
  Determine whether this host admits Start before looking for a write.
  For a lost reply, use [Check original attempt](../../../../apps/mapgen-studio/README.md#configure-a-draft-for-play).
  Distinguish refusal before dispatch from an accepted request with an unknown outcome.
  Never replay Start as a status check.
- **Which world loaded?** — Follow the [native evidence guide](../../../../docs/projects/civ7-capability-realization/native-execution.md#which-launch-produced-this-map).
  A script path, seed pair or new turn alone cannot identify a launch.
  Check the [game entry](../../../../packages/mapgen-game/README.md) for
  the selected script’s seed source. A draft can carry a requested map
  seed while a catalog map reads Civ’s current seed.

## A session action lost its reply

For **Exit to Desktop**, [check the exit request and the process separately](graceful-exit.md#quit-to-desktop).

Find the saved request for [Begin](../../../../docs/system/cli/OPERATIONS.md#confirm-begin-game-separately),
[Restart](../../../../docs/system/cli/OPERATIONS.md#request-one-single-player-restart)
or [Return to Menu](../../../../docs/system/cli/OPERATIONS.md#leave-a-single-player-game-for-the-main-menu).
Use that command’s `--receipt` lookup with the exact request. Never resend to
check status. A missing receipt leaves the outcome unknown. A dispatch
alone cannot confirm the new game state. For a [lost ticket collection](../../civ7-architecture-authority/references/service-callers.md#recover-a-lost-reply),
check whether submission already occurred.

## Autoplay Start lost its reply

Follow [Review an autoplay start](../../../../docs/system/cli/OPERATIONS.md#review-an-autoplay-start)
with the original request ID. Check current status separately. Cancelling
the HTTP request can leave the daemon working. An initially absent receipt
can still become confirmed. Never repeat Start to find out.

For a shutdown claim, use the [offline interruption test](../../../../apps/civ7-daemon/test/runtime/interrupted-start.ts).
It holds discovery at the same point, then interrupts either the daemon
or the caller. Only daemon shutdown in that case closes admission before
dispatch. This test covers autoplay, not launching a Studio draft.

## A caller disagrees with the game

Check the [game commands and limits](../../../../docs/system/cli/OPERATIONS.md#game-commands).
For an independent read, compare the Controller target, Play's actor
checks and the CLI result for the same inputs. For a shared operation,
[trace the Local API read](../../../../docs/system/cli/OPERATIONS.md#trace-a-local-api-read)
to the correct daemon instance and Operations receipt. Keep credentials
out of reports. A missing trace leaves the outcome unresolved unless
another owner supplies evidence.

For a missing command, check the selected build's help and the [CLI operating contract](../../../../docs/system/cli/OPERATIONS.md)
for the disposition of legacy game commands. A movement preview cannot show arrival.
An end-turn readiness check cannot establish dispatch. If the outcome is
unsupported, report the gap and stop at the last verified fact.
