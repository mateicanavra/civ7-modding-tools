# Civ7 CLI Operating Contract

[Build the CLI and try an offline command](overview.md) if this is your
first run. Examples use `civ7` for the linked executable. From the
repository root you can use `bun apps/cli/bin/run.js` in its place.

## Find a command

| Topic | Tasks |
| --- | --- |
| `data` | [Configure archives and paths](configuration.md) · [Explore XML and copy sources](xml-graph.md) |
| `docs` | [Preview the documentation](#documentation-preview) |
| `game` offline | [Inspect saves and databases](#inspect-local-files) · [Read a logged map load](#inspect-a-map-load-without-a-controller) · [Find Play commands](#game-commands) |
| `game` connected | [Check the session](#inspect-the-current-session) · [Read seeds](#recover-the-current-map-and-game-seeds) · [Count visible plots](#check-local-map-visibility) · [Inspect a grid](#inspect-one-plot-or-a-small-area) · [Check a city](#inspect-a-local-city) · [Preview a move](#preview-a-visible-unit-path) |
| `game` actions | [Launch](#launch-civ-vii-on-macos) · [Start](#start-an-installed-single-player-map) · [Begin](#confirm-begin-game-separately) · [Return to menu](#leave-a-single-player-game-for-the-main-menu) · [Restart](#request-one-single-player-restart) · [Exit](#exit-civ-vii-from-the-main-menu) |
| `game` recovery | [Check shared operations](#game-commands) · [Review autoplay](#review-an-autoplay-start) · [Trace a Local API read](#trace-a-local-api-read) · [Replace legacy calls](#legacy-game-commands) |
| `git` | [Inspect links](#local-git-links) · [Import a subtree](#importing-a-subtree) · [Publish a subtree](#publishing-a-subtree) |
| `mapgen` | [Generate, inspect and compare diagnostic runs](../libs/mapgen/how-to/diagnose-with-viz-dumps.md) |
| `mod` | [Check mod Git status](#mod-git-status) · [Choose a map release](#map-releases) · [List or replace installed mods](#mod-replacement) |

## Reading command results

Read the [exact command's help](#build-and-discovery) before scripting it.
Output options vary. For example, `game watch --json` collects a finite
set of observations. Use `--jsonl` to stream one per line. A command can
change the game even when you ask for JSON.

For game commands, capture the exit code, stdout and stderr separately.

| Exit code | What to do |
| --- | --- |
| 0 | Check what succeeded. A prepared request, a successful lookup and a confirmed observation answer different questions. |
| 1 | Keep any structured result on stdout. Check the reason and the command's recovery instructions before acting. A lost response can follow a successful send. |
| 2 | Check stderr for a usage error. Do not assume stdout contains JSON. |

For Start, Begin, Return to Menu, Restart and Exit, preserve the complete
`result.request` from preparation. If a send loses its reply, use that
command's `--receipt` with the saved request. Never prepare a replacement
to check an earlier attempt. A missing receipt leaves the outcome unknown.
[Autoplay start](#review-an-autoplay-start) uses its own request ID.

The examples below use a POSIX shell, `mktemp` and `jq`. Keep the same
shell variables between steps. Stop if preparation fails. Review the
target before running a separate confirmation block.

## Scope

The Civ7 CLI is an oclif application executed by Bun. oclif owns command and
plugin discovery; Bun owns the process; Nx owns build ordering and workspace
dependency freshness. This contract covers local development, built workspace
execution, linking, manifests, and the current distribution boundary.

oclif remains Node-first upstream, but its templates explicitly support Bun
launchers and `@oclif/core` detects Bun at runtime. We use that supported path
deliberately rather than maintaining parallel Node and Bun entrypoints.

## Execution Matrix

| Use | Supported command | Entrypoint |
| --- | --- | --- |
| Development composition | `nx run civ7-cli:run -- <args>` | `apps/cli/src/index.ts` with freshly built topic plugins |
| Built workspace CLI | `bun apps/cli/bin/run.js <args>` | production shell and compiled topic plugins |
| Linked CLI | `nx run civ7-cli:link:global`, then `civ7 <args>` | Bun shebang in `bin/run.js` |
| Shell manifest | `bun run --bun oclif manifest` through `civ7-cli:build` | assembled CLI shell |
| npm-style archive | `bun pm pack` | validation only; not a standalone executable |
| Standalone executable | unsupported | deferred distribution design |

Do not invoke `node apps/cli/bin/run.js`. Do not use `src/index.ts` for a deployment
or other production-shaped execution. Do not hand-edit topic `dist` output or
an `oclif.manifest.json` file.

## Build and discovery

After [workspace setup](overview.md#run-your-first-command), rebuild with
`bunx --no-install nx run civ7-cli:build`. Follow each level of help to
discover subcommands and their arguments without a game connection.

```sh
civ7 --help
civ7 game --help
civ7 game map --help
civ7 game map grid --help
```

For example, the last command shows the required `--bounds` format.
Running the grid command without `--help` requires a connected game.

Nx builds the dependencies and five topic packages before the shell.
Each topic owns its command definitions under `plugins/cli/topics/<topic>`.
The shell selects each topic once in `apps/cli/civ7.app.ts`. Habitat derives
the command bundle from that selection in `apps/cli/cli.ts`. oclif loads
`COMMANDS` and the finalization hook from the compiled module. Topic packages
supply topic metadata, not independent manifests, launchers or hooks.

The shell build emits the command manifest and makes `bin/run.js` executable.
Run `civ7 --version` for the installed package version. Unknown and retired
commands exit 2.
The [shell inventory](../../../apps/cli/test/pre-migration.json) tracks all 96
historical commands, including their aliases. Only `selected` rows are
executable. The shell also exposes `game launch`, `game exit`,
`game operations current`, `game start`, `game begin` and
`game return-to-menu`, added after that inventory.
See [legacy game commands](#legacy-game-commands) before adapting a script.

See [CLI resource configuration](configuration.md) for profile and archive inputs.
For graph rendering and source selection, see [XML graphs](xml-graph.md).

## Distribution Boundary

Workspace and linked execution are supported. The CLI package is private;
`bun pm pack` exists only to inspect its npm-style archive. Publishing that
archive or a standalone executable is not yet a supported delivery contract.
The archive does not bundle private runtime dependencies, while stock `oclif pack`
downloads and embeds Node. A future standalone Bun executable must prove
dynamic plugin discovery, manifest access, and all private dependency closure
outside the workspace. That work remains governed by DEF-020 in
[`docs/system/DEFERRALS.md`](../DEFERRALS.md).

## Proof

Run `nx run civ7-cli:check` from the workspace root. It builds the topics and
shell manifest, makes the binary executable, typechecks the tests and runs
the [shell suite](../TESTING.md#cli). The suite starts both launchers outside
the package and compares their help and registered topics.

For deployment callers, verify their owning project graph and use a non-mutating
CLI command such as `mod manage deploy --help`; do not use a real deploy as a
build-time smoke test.

## Documentation preview

Use the built CLI from the workspace. Relative `--siteDir` paths start at
the workspace root. The chosen directory must contain the selected
engine's entry file.

| Command after `bun apps/cli/bin/run.js` | Result |
| --- | --- |
| `docs serve --skipSync --no-open` | Preview the Mintlify site at `apps/docs` without updating resources or opening a browser. |
| `docs serve --engine docsify` | Serve the project reader from `docs/index.html` on loopback without staging game data. |
| `docs serve --engine docsify --siteDir ./my-site --port 4010` | Serve the custom site's `index.html` and files. Use `--skipSync` to leave its resources alone. |

The default port is 4000. `--host` applies only to Docsify. Preview only
trusted site directories. The Docsify page is served as static files.
For project sidebar regeneration and live reload, use `bun run docs:project`.

Mintlify requires `docs.json`. Unless you pass `--skipSync`, Mintlify and
custom Docsify sites prepare local reference files under
`public/civ7-official` and `civ7-official` respectively. A local archive
takes precedence over the extracted directory. If neither is available,
the CLI keeps the previous resources. Preparation failure stops the command.
With `CI` set, the command prepares files but does not start a server or
open a browser.
[Site checks](../../../apps/docs/TESTING.md) describe the separate Nx opt-in.

## Importing a subtree

From anywhere in a checkout, run `civ7 git subtree import <slug> --repoUrl <url>`
for `<slug>` or `civ7 mod git import <slug> --repoUrl <url>` for `mods/<slug>`.
Both paths start at the repository root. Both `setup` commands perform the
same import. For remote configuration alone, use `update`.

Git requires a missing destination. Choose another slug if the target exists,
even as an empty directory. The CLI checks the path before changing the remote,
fetching or saving the link. It stops on inspection errors and symbolic links.
`--yes` skips the CLI's clean-tree check. Git's own checks still apply.
If a later step fails, inspect the remote and saved link before retrying.

## Local Git links

Use `civ7 git subtree list` for general imports or `civ7 mod git list`
(alias `civ7 link list`) for mods. Add `--json` for machine output.
Both read this repository's local Git configuration, shared by its
worktrees. Neither inspects files to decide whether a link exists.

Use `remove <slug>` for one entry, or `remove --repoUrl <url>` for a
unique match. Use `clear` to forget all links in that family. These
commands remove only the saved URL, branch and remote name. They leave
Git remotes, push settings and imported files alone. If Git cannot
update the configuration, inspect `list` before retrying. Each key
is a separate Git update.

The CLI rejects `--deleteLocal`. To remove imported source, review and
commit that change separately in Git.

## Publishing a subtree

`civ7 git subtree push <slug>` and `civ7 mod git push <slug>` publish
the committed subtree to the configured branch or `--branch`. They require
a matching saved URL and a single push URL. Uncommitted files are not
part of the split, even with `--yes`.

Only `--autoFastForwardTrunk` requests a second update. The CLI selects
`--trunk`, the saved trunk, or the remote's default branch, in that order.
If none is available, it stops before publishing. A named branch may be
created if missing. Both updates use the same split commit without force.
If the second update fails, the first stands. Inspect the remote before
retrying. Saved automation settings are informational: the CLI does not
create or merge pull requests.

## Mod Git status

Run `civ7 mod git status <slug>` (alias `civ7 link status <slug>`) in a Git
checkout. Status reads local configuration only. It does not fetch refs,
contact a remote, or test push access.

- Text shows the repository root, subtree prefix and push settings for
  the saved remote name.
- `--json` matches the stored repository URL to the first matching local
  remote. A missing or stale URL gives only `repoRoot` and `modsPrefix`.
  If the name and URL disagree, inspect `git remote -v` before syncing.
- Outside a checkout the command fails. `git subtree status` is separate:
  its slug is optional and its settings come from the Git link, not the mod.

Run `nx run cli-git-mod:check` to verify these commands with local fixtures.

## Map releases

From the repository root, choose the release you want. Each deploy target
builds that release, checks its inventory and replaces its own mod folder.
Set `CIV7_MODS_DIR` to an absolute Mods directory to override the destination.

| Release | Build only | Install | Manifest ID for `game start` |
| --- | --- | --- | --- |
| Swooper Maps | `nx run map-releases:build-swooper` | `nx run map-releases:deploy-swooper` | `swooper-maps` |
| Orison Heartlands | `nx run map-releases:build-heartlands` | `nx run map-releases:deploy-heartlands` | `orison-heartlands` |
| Optional map pack | `nx run map-releases:build-pack` | `nx run map-releases:deploy-pack` | `civ7-map-pack` |

The pack installs selected maps from both recipes in one mod. It works
without the standalone mods. Studio **Save & Deploy** updates the recipe’s
own destination. It leaves the installed pack unchanged.

Use the release targets for these maps. Passing a build folder directly to
`mod manage deploy` bypasses the release inventory check.

## Mod replacement

For Studio **Play**, [install and enable the Controller](../../process/CIV-DEVELOPMENT-HOST.md#install-the-controller).
The Controller is the only add-on a draft needs. It registers the Studio
map alongside its UI scripts. Play replaces only `maps/studio-run.js`.
The draft script digest covers that file alone.

**Do not deploy a script-only folder over the Controller.** The command
`mod manage deploy` replaces the entire target directory, including the
Controller UI files.

`mod manage list` and `mod manage deploy` accept `--dir` to name the
Mods directory explicitly. A relative override is relative to the caller.
Without an override, the installer needs a fully qualified `USERPROFILE`
on Windows or an absolute `HOME` on macOS and Linux (`USERPROFILE` if
`HOME` is empty or unset). If that fails, correct the environment or use
`--dir`. No command infers a profile from the working directory.

For a full mod replacement, supply a nonempty directory of regular files,
separate from the target. The installer captures the input before copying
beside `Mods`, then reads the completed staging tree. Every relative path
and SHA-256 digest must match. Missing, extra, linked or changed files
stop the install before either rename. A staging receipt verifies the
copied bytes. Check separately that the game loaded them.

Use a direct path for `--dir`. Listing and installing reject a path when
a link followed by `..` would select a different directory after normalization.
The installer rechecks both the Mods directory and the target before
replacement. If moving the old install hides the build or the route to Mods,
it attempts to restore the old install instead of promoting the new one.
The installer claims the Mods directory before replacement. A competing
deployment fails without changing the installed mod.

The parent of `Mods` must be writable and support renames onto the same
filesystem. Only one writer should deploy a given mod at a time. Replacement
uses two renames, not a crash-atomic directory exchange. If promotion fails,
the installer tries to put the previous directory back. If it cannot, stop
other writers and inspect the reported `.civ7-<mod-id>-*/previous` directory
before retrying. Never replace a competing install blindly. A cleanup warning
after a successful deployment does not mean the mod needs deploying again.

## Inspect local files

To inspect a copy without opening any databases, point the command at
the directory containing `Saves/` and `Logs/`. Replace the path with your
own. A successful empty result can mean the directory is missing.

```sh
civ7 game local-data inspect --app-support-dir ./saved-session --no-table-counts --json
```

The CLI selects the read-only filesystem provider in its local profile.
`civ7 game local-data inspect` inventories local databases, saves and logs.
Only a local database with a native path can receive a separate read-only
SQLite table-count probe. Use `--no-table-counts` to skip that probe.
Missing directories return an empty inventory. Denied access fails inspection.

## Inspect a map load without a Controller

Run `civ7 game local-data inspect --map-generation` after opening or restarting
a game. This reads only the recent Modding, Scripting and GameCore logs. Use
`--app-support-dir <directory>` to inspect a saved copy containing `Logs/`.

Each read covers at most the last MiB of a log. The command reads Modding
again after GameCore and Scripting. If the selection log changes or is
replaced during those reads, the result is unknown. This check cannot make
three independently written logs an atomic snapshot.

The latest map selection starts a new window. The command shows the selected
script, a MapGen completion record if present, a script error if logged, and
players reported without starts. A missing or ambiguous completion is not
replaced by the last successful one. Maps without MapGen instrumentation can
still have a logged selection.

With `--json`, `ok` means the inspection ran. A null `generation` means the
selection is unavailable; a null `summary` means there is no unambiguous
completion record. These logs cannot establish that the game is still running,
which world is on screen, or that native placement matches an earlier run.

## Game commands

- `game play topics --json` lists current command shortcuts offline. Use
  `-f end-turn` to filter by family or alias. Each row explains what the
  commands can establish and where historical project notes go further.
  An empty `commands` array means the family offers references only.
  Family aliases are filters. Check a shortcut’s `--help` for required
  arguments before using it.
- `game health --json` lists advertised Tuner states (`health.probe` is
  `states`). Add `--state "App UI"` to require a state by name or ID.
  Discovery can succeed without an active game.
- `game health --tuner --json` verifies the active Controller target and
  reads the turn (`health.probe` is `turn`). `game status --json` reports
  the same observation under `status.target` and `status.evidence`.
  Both can succeed with `evidence.playerId` equal to `-1` (unassigned).
  Neither checks map dimensions, enumerates players or authorizes actions.
  A failed probe exits 1 with `ok: false` and a reason.
- These reads use `127.0.0.1` and `CIV7_TUNER_PORT` (default 4318).
  Invalid endpoint settings fail before connecting.
- `game play end-turn --json` checks readiness only. `--send` exits 1 with
  `not-dispatched` before connecting. Ordinary turn completion needs an
  admitted Local API operation and a qualified native action. Force is
  neither an alternative nor a fallback.
- `game operations current --json`, `game autoplay --json` and
  `game restart --json` read from the shared Local API. For ordinary
  [local Studio](../../../apps/mapgen-studio/README.md#local-draft-session),
  use the CLI built in the same checkout, under the same OS account and
  with the same installation paths and port settings. Leave both Local API
  variables unset. Studio serves the editor and `/rpc` on one loopback port
  (`STUDIO_DEV_PORT`, default `5173`). The CLI verifies the running Studio
  session before sending a command. Opening Studio again reuses that session.
  After the original host stops, `game operations current --json` exits 1
  with `ok: false`. A failed read leaves the outcome of pending work unknown.
  Autoplay changes require an explicit `start`, `configure` or `stop` action.
- For a separately managed daemon, set `CIV7_LOCAL_API_TOKEN` and optionally
  `CIV7_LOCAL_API_URL` (default `http://127.0.0.1:5174/rpc`). Supplying
  either variable disables discovery. A URL alone is incomplete. A failed
  connection never switches to another session or retries a command.

The raw `game exec` command is retired. See [legacy game commands](#legacy-game-commands)
for supported alternatives. For a pending Exit request, follow
[Exit recovery](#exit-civ-vii-from-the-main-menu) before taking any further action.

### Inspect the current session

Use `civ7 game status --session` to check where Civ VII is after launch,
during loading or after leaving a game. It reads once without starting a
watch, pressing a button or preparing an operation. Ordinary `game status`
still requires an active game and a verified turn.

For automation, use `civ7 game status --session --json`. Inspect each
field under `session` separately.

| Field | What it establishes |
| --- | --- |
| `process` | On macOS, `status: "observed"` gives the local Civ VII bundle count. Zero is a valid count. `unsupported` and `unknown` leave the count open. |
| `tuner` | `observed` gives the loopback endpoint and advertised states. Discovery can succeed without a Controller. |
| `controller` | `matched` identifies the responding document by realm, boot and connection epoch. A game document may also report `gameActive`. |
| `controller.evidence` | Details from that same target. If the document changes or the read fails, the original target remains visible without the details. |

On the shell, check `foregroundMainMenu`, `interactiveMainMenu` and
`inLoading`. A foreground menu can still be obscured by the intro.
Civ VII checks input eligibility when you act. This probe never skips
animations or tests input by attempting an action.

In a game, `loadingState` can report `WaitingForUIReady`, `WaitingToStart`
or `GameStarted`. Only `manualBegin: true` shows an observed participant
waiting for manual Begin. Check `viewer.kind` for a `participant` with
`playerId` and `turn`, or an `observer`. An unassigned player alone
cannot establish observer mode. Missing fields mean unknown.

Exit 0 and `ok: true` mean the CLI obtained a process count or Tuner
discovery. If both are unavailable, the command exits 1 with
`ok: false`. The observations can occur at different times. Neither
success nor a positive count establishes readiness or authorizes an action.

### Launch Civ VII on macOS

`civ7 game launch` asks Steam to open Civ VII once if the application is
stopped. It requires neither Studio nor a Tuner connection. Use
`civ7 game launch --json` for automation.

| `result.status` | Exit code | What the operator knows |
| --- | --- | --- |
| `requested` | 0 | macOS accepted the Steam handoff. Check the main menu separately. |
| `already-running` | 1 | Civ VII was already running. The CLI skipped the launch. |
| `unsupported` | 1 | The current host does not support this launcher. |
| `failed` | 1 | The CLI could not establish that Civ VII was stopped or the handoff failed. |
| `unknown` | 1 | The handoff may have occurred. Inspect Steam and Civ VII before deciding what to do. |

Only `requested` sets `ok` to true. Never retry automatically. Launching
the application selects no map and sends no Begin notification.
[Inspect the current session](#inspect-the-current-session) separately.

### Exit Civ VII from the main menu

At the main menu, use `civ7 game exit --now` to request Exit to Desktop
once through the [shared Local API](#game-commands). The command prepares
a request for the current shell and submits it through the same client.
The Controller checks the menu and native Exit capability at execution.
The command cannot leave a loaded game, dismiss a dialog or force quit.

For automation, keep the request before sending. This preserves the
receipt key even if the CLI stops before it prints a reply.

```sh
exit_record=$(mktemp) &&
  printf 'Keep %s for receipt checks\n' "$exit_record" &&
  civ7 game exit --json > "$exit_record" &&
  jq -e 'select(.ok and .result.status == "prepared") | .result.request' "$exit_record"
```

Preparation identifies a shell. Verify the intended main menu before
using the saved request. Stop if preparation fails or the shell changes.

```sh
request=$(jq -ec '.result.request' "$exit_record") &&
  civ7 game exit --send "$request" --json
```

After a lost reply, use `civ7 game exit --receipt "$request" --json`
with the same complete request. With `--now --json`, keep `result.request`
from the response. If the whole CLI output is lost and you have no request,
check the application independently. Never repeat the send to recover it.

| `result.dispatch` | Exit code | Evidence |
| --- | --- | --- |
| `sent` | 0 | The native Exit request was issued. Check process closure separately. |
| `not-dispatched` | 1 | The request was refused or could not be sent. Inspect `result.reason`. |
| `indeterminate` | 1 | Dispatch remains uncertain. A missing receipt cannot rule out a prior send. |

A failed preparation returns `result.status: "unavailable"` and exits 1.
Invalid combinations of `--now`, `--send` and `--receipt` exit 2 before
connecting.

**If Civ stays open, stop.** Do not resend or click Exit again. On macOS
with Civ VII 1.5.1, the same menu remained interactive for over three minutes
after `sent`, with no quit dialog. In a separate test, clicking Exit once
reached the native call and left Civ VII open.

[Inspect the session](#inspect-the-current-session) on the same host with
`civ7 game status --session --json`. If `session.controller` reports a
matched shell, compare its `target.boot` with the saved request's
`expectedTarget.target.boot`. The same boot with
`evidence.interactiveMainMenu: true` shows that the original menu was
still interactive at the check. Report that observation with the request.
A different boot, missing evidence or a disconnect cannot establish how
the original process ended.

Before relaunching or changing settings or databases, verify independently
that the original process exited and no replacement is running. Session
status can exit 0 on Tuner discovery alone. The macOS process count gives
no process IDs.

Even a confirmed quit can crash during shutdown. Check the game's shutdown
log and the matching Steam exit code and macOS crash report before calling
it a clean exit.

### Start an installed single-player map

Use the authenticated Local API above with Civ VII at the **main menu**.
Stay there while preparing and confirming Start. Leave single-player setup
and leader selection closed.

For a Studio draft, use **Play** in Studio. `game start` accepts an
independently installed named map. It rejects the Controller ID even
when you pass `--map-id studio-run`.

Use the installed mod's manifest ID. If it registers one map, the mod ID
alone selects it. For a catalog, also pass the exact map configuration ID
with `--map-id`. For example, `--mod-id swooper-maps --map-id sundered-archipelago`
selects the registration `{swooper-maps}/maps/sundered-archipelago.js`.
For the [optional map pack](#map-releases), use
`--mod-id civ7-map-pack --map-id orison-heartlands` to select
`{civ7-map-pack}/maps/orison-heartlands.js` from the pack. An ambiguous
mod ID stops preparation. Paths, script names and localized labels are
not accepted.

Prepare the selection without changing setup. Both seeds are required signed
32-bit integers, including zero. Use the native size identifier. The game
determines the roster for the size.

```sh
start_record=$(mktemp) &&
  printf 'Keep %s for receipt checks\n' "$start_record" &&
  civ7 game start --mod-id orison-heartlands --size MAPSIZE_LARGE \
    --map-seed=-1486618096 --game-seed 0 --json > "$start_record" &&
  jq -e 'select(.ok and .result.status == "prepared") | .result.request' "$start_record"
```

Stop if preparation fails. A verified shell refusal exits 1 with
`result.status` set to `unavailable` and no request to send. Report the
check code in `result.reason`, for example `size-defaults`. The code
`shell-unavailable` means the shell did not identify the failed check.

On success, review the mod ID, optional map ID, size, signed
seeds, `expectedTarget.mapScript` and shell target in the saved request.
The inventory digest covers the whole installed mod, including sibling maps.
Changing any file requires fresh preparation before a new launch. The digest
does not establish that the installation matches a published release.

To apply the settings and request Host once, use the complete request.

```sh
request=$(jq -ec '.result.request' "$start_record") &&
  civ7 game start --send "$request" --json
```

**Setup may change even when Host fails.** If you lose the reply, keep the
original file. Look up the request under the same Local API identity without
preparing or sending again.

```sh
request=$(jq -ec '.result.request' "$start_record") &&
  civ7 game start --receipt "$request" --json
```

Read the following fields together under `result` on send or receipt.

| Field | Meaning |
| --- | --- |
| `setupWrites` | `none`, `possible` or `observed` reports what is known about changes to setup. |
| `host` | `withheld` means the daemon stopped before Host. `returned-false` and `returned-true` report the native return value. `unknown` leaves dispatch unresolved. |
| `mapScript` | When available, the registered script selected by the daemon. |
| `reason` | The outcome or the reason the command stopped. |

Only `returned-true` exits 0 for send or receipt. It cannot confirm that
the new game loaded. All other outcomes exit 1. A missing or mismatched
response leaves the effects unknown. Invalid flags or request JSON exit 2
before contacting the daemon. On exit 2 read stderr and skip JSON parsing.

If Host remains `unknown`, do not repeat Start. Once the local player can
be verified, run [`civ7 game map summary --json`](#recover-the-current-map-and-game-seeds).
Compare the configured script and both signed seeds with the saved Start
request. The summary shows the current game. It cannot attribute that
game to this request. Start never presses Begin.

### Confirm Begin Game separately

Use `game begin` only when a loaded single-player game is waiting for
manual confirmation. A successful Host call, a loading log entry or a
waiting state in a map summary cannot authorize this action. Start and
Restart never send Begin.

Ask the shared Local API for a fresh game target. This read checks the
local participant and manual readiness independently of the turn controls.

```sh
begin_record=$(mktemp) &&
  printf 'Keep %s for receipt checks\n' "$begin_record" &&
  civ7 game begin --json > "$begin_record" &&
  jq -e 'select(.ok and .result.status == "prepared") | .result.request' "$begin_record"
```

Stop if no request is available. Verify the game document and daemon
before you confirm. A saved Start or Restart request cannot be used here.

```sh
request=$(jq -ec '.result.request' "$begin_record") &&
  civ7 game begin --send "$request" --json
```

If the reply is lost, check the same request without sending again.

```sh
request=$(jq -ec '.result.request' "$begin_record") &&
  civ7 game begin --receipt "$request" --json
```

For send or receipt, `result.dispatch` equal to `sent` (exit 0) confirms
only the readiness notification. Stop on `not-dispatched` or `indeterminate`
(exit 1). A missing receipt leaves the original send unresolved. Invalid
requests exit 2 before connecting.

To check whether play started, run [`civ7 game map summary --json`](#recover-the-current-map-and-game-seeds).
Require a confirmed read with `result.value.target` matching the saved Begin
request’s `expectedTarget.target` and `result.value.loadingState` equal to
`GameStarted`. This can confirm play even when dispatch remains indeterminate.
Do not resend Begin if the game is waiting or the target differs.

### Leave a single-player game for the main menu

**Leaving discards unsaved progress.** Save first if needed. To play an
edited draft, return to the menu separately before requesting Play in
Studio. Restart can reuse the earlier draft. Returning to the menu does
not quit Civ VII or start another game.

Prepare through the authenticated Local API. This only reads the target.

```sh
menu_record=$(mktemp) &&
  civ7 game return-to-menu --json > "$menu_record" &&
  jq -e 'select(.ok and .result.status == "prepared") | .result.request' "$menu_record"
```

Stop if preparation fails. Check the daemon, game boot and epoch, player
and turn in `expectedTarget`. The turn cannot identify changes within it.
If the game has changed or you are unsure, stop. To leave now, pass the
complete request and explicitly accept losing unsaved progress.

```sh
request=$(jq -ec '.result.request' "$menu_record") &&
  civ7 game return-to-menu --send "$request" --discard-unsaved-progress --json
```

If the reply is lost, look up the same request without sending again.

```sh
request=$(jq -ec '.result.request' "$menu_record") &&
  civ7 game return-to-menu --receipt "$request" --json
```

On send or receipt, `result.dispatch` of `sent` (exit 0) confirms dispatch
only. `not-dispatched` and `indeterminate` exit 1. A missing receipt leaves
the outcome unknown. Do not retry. Verify the main menu directly before
choosing another action. Invalid requests or missing confirmation exit 2
before a call to the daemon.

### Request one single-player Restart

**Restart can discard progress.** Save the game first if you need to keep it.
Use the authenticated Local API above. Preparing a request only reads the
target. The daemon checks eligibility and competing operations when you send.

Save the preparation output before sending. This example uses `jq` and
keeps a separate file for each decision.

```sh
record=$(mktemp) &&
  printf 'Keep %s for receipt checks\n' "$record" &&
  civ7 game restart --json > "$record" &&
  jq -e 'select(.ok and .result.status == "prepared") | .result.request' "$record"
```

Stop on any failure. Keep the file and its path. Review the daemon
(`expectedTarget.serverInstanceId`) and the game document
(`expectedTarget.target`, including boot and epoch). Only if you intend
to discard progress in that game, pass the entire saved request once.

```sh
request=$(jq -ec '.result.request' "$record") &&
  civ7 game restart --send "$request" --json
```

If the process stops or the reply is missing, **do not send again or
prepare a replacement**. Use the original file and the same Local API
identity to check the receipt. This lookup never requests a Restart.

```sh
request=$(jq -ec '.result.request' "$record") &&
  civ7 game restart --receipt "$request" --json
```

| `result.dispatch` for send or receipt | Meaning and next step |
| --- | --- |
| `sent` (exit 0) | The game received the Restart call. Check the game separately for a new world. |
| `not-dispatched` (exit 1) | The CLI or daemon refused this request. Review `result.reason` and the current target. |
| `indeterminate` (exit 1) | The effect is unknown. A missing or unrelated receipt cannot rule out a send. Keep the request and reconcile with the game. |

Preparation exits 0 with `result.status` equal to `prepared`, or exits 1
without a usable target. An invalid request or conflicting flags exit 2
before connecting. Inspect stderr on usage errors.

Restart does not launch the application, set seeds, press Begin or wait
for loading. A fresh [map summary](#recover-the-current-map-and-game-seeds)
can show the current configuration once the player is verified. It cannot
attribute that state to a particular request.

### Recover the current map and game seeds

To check a game after launch or Restart, read its configuration and
loading state together. The Controller must be active in the game and
able to verify the local player.

```sh
civ7 game map summary --json
```

Require exit 0, `ok: true` and `result.status` equal to `confirmed`.
**A confirmed read can still report a waiting game.** Check these fields
together in `result.value` before continuing.

| Field | What to check |
| --- | --- |
| `target`, `turn`, `playerId`, `observerId` | Match the intended game and viewer. A new boot means a different Controller document. |
| `mapScript` | Compare the exact configured script identifier, including its mod prefix when present. Every Studio draft uses `{civ7-controller}/maps/studio-run.js`, so this value cannot identify a revision or verify the loaded bytes. |
| `loadingState` | Only `GameStarted` reports a started game. Stop on `WaitingForUIReady` or `WaitingToStart`. Neither waiting state grants permission to press Begin. |
| `mapSize.width`, `mapSize.height` | Check the dimensions in plots. They do not identify a size preset. |

To use **Civ's settings** in [Studio](../../../apps/mapgen-studio/README.md#choose-the-two-seeds),
take both values from the same result. To repeat a **Studio draft** after
native Restart, keep the draft's embedded map seed and use the reported
game seed. [Both settings changed in Civ while the draft kept its map seed](../../projects/civ7-capability-realization/native-execution.md#the-local-authoring-loop).

| Civ VII field | Studio field |
| --- | --- |
| `result.value.mapSeed` | **World → Seed** |
| `result.value.gameSeed` | **Game setup → Game seed** |

Keep each sign. Zero and equal values are valid. Omit `--json` for labeled
values. On exit 1, stop and check the active game. A `not-dispatched`
result means the CLI could not verify the game or player before the
summary request. An advertised App UI state alone cannot tell you whether
the game is loading. The Controller can answer a ping before the action
panel is available to verify the player.

Use matching CLI and Controller builds. A previous Controller can answer
a ping but lack the required summary fields. A changed target, missing
script, unknown loading state or incomplete seed pair can also prevent
a confirmed read.
Never fill in missing evidence from a previous read.
Unsupported flags such as `--player-id` or `--bounds` exit 2 before the read.
On a usage error, inspect stderr and skip JSON parsing even with `--json`.

The command makes at most one summary request. It cannot confirm that
Restart occurred or update Studio.
Named catalog maps use the native map seed. A temporary script can override
it, so the reported pair alone cannot establish which inputs generated the map.

### Legacy game commands

Use `civ7 game --help` and the selected command's help to check arguments.
An old command or alias in a study describes how that study ran. The
inventory records its outcome separately from current availability.
For selected rows, `evidence` names a current topic test or an app fixture.
For unavailable rows it names the historical topic test at `cb93c27fa`.
Read `remaining` for the limit or the evidence needed to revisit a decision.

| Decision | What to do now |
| --- | --- |
| Consolidated | Use only the narrower outcome named in `into`. The old name is unavailable. A retained destination still needs implementation. |
| Retained | Keep the study requirement. No CLI operation currently satisfies it. |
| Deferred | Stop at the missing fact or decision. A new implementation needs the evidence described below. |
| Retired | Remove the old call. Its mechanism or inference is unsuitable for the operator workflow. |

**Inspecting a map.** Use the [summary](#recover-the-current-map-and-game-seeds)
for the configured script, loading state, both seeds and dimensions.
Use the [grid](#inspect-one-plot-or-a-small-area)
for the visible part of the old map and plot reads. Use
[visibility](#check-local-map-visibility) for counts. Neither gives another
player's view. The old starts command used a unit's current location. Even on
turn one that unit could have moved. Actual starting positions need immutable
placement evidence and permission to read each position.

**Reproducing a study.** Two requirements remain open. The
[navigation study](../../projects/native-map-controls/native-navigation.md)
needed one legal move, a single admitted request and confirmation that the
same vessel arrived. A visible preview cannot prove arrival. The
[visual audit](../../projects/native-map-controls/visual-audit.md) needed
the correct window, verified camera center and zoom, an unobscured frame
and verified restoration. Camera readback belongs to that capture workflow.
Neither study justifies a general right-click command or clearing the UI queue.

**Reviewing a turn.** For the first blocker, use
`game play notifications list --json` and `game play priorities --json`.
These cover triage from the [old queue workflow](../../projects/civ7-live-play-support/topics/notification-queue-scheduling.md).
They do not plan the whole queue. A dismissible notice may still need review.
Bulk dismissal and display queue commands are retired. Individual dismissal
and warning acknowledgment need the exact reviewed notice and a fresh check.

City, unit, progression and diplomacy decisions need current legal options
for that actor and decision. Any write also needs admission and a way to
confirm the specific effect. Missing choices on ready-city or ready-unit
are unknown. Tactical analysis needs viewer-safe coverage of nearby forces,
progress needs current age and reward data, and settlement suggestions
would be AI advice. Never fill these gaps from hidden plots.

**Diagnosing a build.** Installed help replaces the old wrapper catalog for
command discovery. Runtime root enumeration and arbitrary execution are
retired. Static game declarations and offline XML cannot confirm which rows
loaded. Revisit GameInfo and AI levers for a [specific comparison](../../projects/civ7-live-play-support/topics/rhq-ai-mod-baseline.md)
with bounded fields and build and mod provenance. Loaded values alone do
not establish AI behavior.

### Inspect a local city

Run `civ7 game play ready-city --json` to inspect the selected city.
Only when the game confirms that no city is selected can the current
blocking notification supply an owned city target. To inspect a specific
city, pass its ComponentID JSON with `--city-id`. An invalid or unavailable
request never falls back to another city.

Check `view.cityId` and `view.city` for identity, name, location, population
and town status. The view is partial. Null production, town focus, placement
and legal operation fields mean unknown, including counts in `--compact` output.
`game watch --include-ready-city` reports an error for a sample if the
city cannot be matched to the selection or blocking target in that sample.

### Check local map visibility

Run `civ7 game play unit ready --json` and look for `view.unit.location`.
If the location is null, there is no coordinate to check. If it reports
`{"x":1,"y":5}`, check that plot with
`civ7 game map visibility --bounds 1,5,1,1 --json`.

The command checks the supplied coordinates in the current game. Suppose
a later read on the same turn reports the unit at `8,5`. The original command still
checks `1,5`, even if both plots are visible. To check a newer location,
read the unit again, verify its ID and pass the new coordinates. Separate
reads cannot establish that the unit stayed there or that the same game
remained loaded between calls.

A larger rectangle such as `--bounds 6,4,3,2` covers columns 6 through 8
and rows 4 and 5.

Supply `x,y,width,height` as four unsigned decimal integers without spaces.
Coordinates start at zero. Both dimensions must be positive and the area
must fit within 512 plots. Each coordinate plus its dimension must fit
within 2147483647. The whole rectangle must fit on the current map.

The CLI checks the local player through Play on the selected loopback
Tuner connection. This read requires no daemon or token. It verifies the
game target without authenticating the peer. The local observer must
match the participating player and autoplay must be inactive.

On exit 0, `ok` is true and `result.status` is `confirmed`. Check
`result.value.target`, `playerId`, `observerId` and `turn` before comparing
samples. The value includes `mapSize`, the requested `bounds` and three
mutually exclusive counts. `counts.visible` covers plots visible now,
`counts.revealed` covers revealed plots outside current sight, and
`counts.hidden` covers hidden plots. The counts sum to the requested area.
The command returns no terrain, units or plot grid and never changes fog
of war. Player selection, Explore and Reveal are unavailable.

If the CLI cannot identify the player or Play cannot confirm the entire
sample, the command exits 1 with `ok: false` and `result.reason`. Treat
missing counts as unknown. Invalid arguments fail during parsing before
the CLI connects. Omit `--json` to print the result with indentation.

### Inspect one plot or a small area

To inspect the plot at `1,5`, run `civ7 game map grid --bounds 1,5,1,1 --json`.
For three columns and two rows starting at `6,4`, run
`civ7 game map grid --bounds 6,4,3,2 --json`. Supply all four numbers.
The same [bounds and local player checks](#check-local-map-visibility)
apply to both commands. The rectangle must fit without wrapping and cover
at most 512 plots. You can request a grid directly. An earlier visibility
count cannot establish which plots are visible now.

On exit 0, check `ok` and `result.status` (`confirmed`). The sample in
`result.value` includes the target, player and observer IDs, turn, map size,
requested bounds and a flat `plots` array. Columns increase within each row,
then the next row starts at the original column. Each plot has `x`, `y`
and `visibility`.

- `visible` includes the game's `terrainType` and `biomeType` keys. A coast
  terrain key alone cannot distinguish a lake from the sea.
- `revealed` and `hidden` include only the coordinates and visibility.
  A hidden 1×1 result is a successful observation with no terrain details.

On exit 1, check `result.reason`. A failed read supplies no partial grid.
Invalid arguments fail before connection. Omit `--json` for an indented
result. Use `--bounds` even for a single plot. Positional plot or grid
arguments, field selection and other players' views are unavailable.

### Preview a visible unit path

Run `civ7 game play unit ready --json` and copy the full `view.unitId` for
the local unit you want to inspect. If the ID lacks `owner`, `id` or `type`,
stop. The preview requires all three values. For example, if the ID is
`{"owner":0,"id":7,"type":26}` and your destination is column 1, row 5, run

```sh
civ7 game play unit move-preview --unit-id '{"owner":0,"id":7,"type":26}' --destination 1,5 --json
```

Use zero-based unsigned decimal coordinates without spaces. The command
reads the current unit position through Play on the selected Tuner connection.
If the unit moved to `8,5` after the earlier read, even on the same turn,
the path must start at `8,5`. The participating local player must own the
unit and match the observer. Autoplay must be inactive.

On exit 0, check `ok` and `result.status` (`confirmed`). The ordered
`result.value.plots` contains 2 to 512 distinct coordinates, including
`origin` and `destination`. Each step must have distance one according to
the game, including steps across a map edge. Every plot must be visible
now. A previously revealed plot outside current sight fails that check.
The value also identifies the `target`, `playerId`, `observerId`, `turn`,
`mapSize` and `unitId`.

Invalid arguments fail before connecting. If the read fails or Play refuses
it, the CLI exits 1 with `ok: false` and `result.reason`. Treat the route
as unknown. The command returns no partial path. A confirmed preview neither
moves the unit nor establishes that a move is legal or when it would arrive.

### Trace a Local API read

Tracing is off by default. Set `CIV7_OTLP_TRACE_PORT` only on the daemon
process to select a trusted local OTLP HTTP collector. Start the daemon
with `nx run civ7-daemon:start` and use the same Local API token in the
CLI. The destination is fixed to `http://127.0.0.1:<port>/v1/traces`.
Invalid ports, the Local API port (`5174`) and the configured Tuner port
disable tracing. The default Tuner port (`4318`) stays reserved even when
you set `CIV7_TUNER_PORT` to another port.

Run `civ7 game operations current --json`. In HyperDX Traces, filter by
`ServiceName:"civ7-daemon"` and match `service.instance.id` to the returned
`serverInstanceId`. Find `server.operation` and its descendant
`service.operation` with `rpc.method=operations.current` in one trace.
The instance changes when the daemon restarts. Unset the variable and
restart the daemon to stop export. If the collector rejects a batch, the
read can still succeed. A missing trace does not justify retrying an operation.

For one isolated `autoplay.status` read, follow parent span IDs from
`server.operation` through the two `service.operation` spans. Operations
uses a ping and an observation to identify the player. Play makes its own
observation. Each `controller.exchange` covers one `tuner.begin` and any
`tuner.take` calls for that ticket. A `ready` take can still contain an
invalid reply. Check `controller.outcome` for host validation and the
matching client receipt for the actual decision. If the trace ends early,
only the recorded steps are visible. The game exports no spans.

For **Read Civ seeds** in Studio, find `server.operation` with
`rpc.method=control.reportedSeeds`. Follow parent IDs to Play's
`service.operation` with `rpc.method=map.summary`, then to
`controller.exchange` with `controller.method=game.mapSummary`.
The server owns the initial `instance.ping` and the recheck after a
confirmed summary. Pings alone cannot establish a seed read. A ready
take with `controller.outcome=unavailable` means the Controller could
not supply the pair. Even an `observed` summary can arrive too late
for Studio to display. Neither seed value appears in the trace.

If a shell Host ticket has an indeterminate outcome, follow its own
`tuner.take` spans. For `tuner.outcome=invalid`, the first failed check
determines `tuner.rejection`. Older traces lack this detail.

| Rejection | What the link observed |
| --- | --- |
| `invalid-context` | The App UI name or connection epoch failed validation. |
| `empty` or `multiple` | The response contained zero or several output parts. |
| `non-json` | The single output part could not be parsed as JSON. |
| `state-changed` | The App UI state ID differed from the one at submission. |
| `invalid-ticket` | The completion supplied a malformed or mismatched ticket. |
| `envelope` | The remaining envelope checks failed. |

None establishes whether the host call ran. Keep the original receipt and
avoid resubmitting the action.

The daemon selects traces only. It exports timing, technical status,
process identity, approved method names and fixed outcome categories.
Keep arguments, credentials, paths and results out of telemetry.
Use operation receipts for recovery.

### Review an autoplay start

If a start loses its reply or receives a reply for another request, keep
the original `result.requestId`. The CLI exits 1 with
`uncertain` and `noRepeat: true`. Never retry automatically. Read the recorded
outcome and check what is happening in the game.

```sh
civ7 game autoplay --action start-receipt --request-id "$request_id" --json
civ7 game autoplay --json
```

Omit `--request-id` to find the latest start that may have taken effect for
the authenticated actor and endpoint. The daemon can read its records even
when the game is offline. Exit 0 and `ok: true` mean the lookup succeeded.
Read `result.receipt.status` for the recorded outcome. Even a confirmed
receipt cannot establish whether autoplay is still active.
A null receipt means no matching record was found in scope. It cannot prove
that the game received nothing. A failed lookup exits 1. The CLI rejects
a receipt for a different requested ID or a review that names a different
start. It never substitutes the latest receipt for a failed exact lookup.

If you need to regain control, use `civ7 game autoplay --action stop --json`.
Leave player flags unset to let Play choose the trusted return player.
Check status again if the result is uncertain. Status and stop remain
available without reviewing a start, even if autoplay changed the observed
player in the same game session. After a restart, verify the current player
and game before acting. Changing players or restarting does not clear the
review requirement.

A start that needs review exits 1 with `guarded` and `not-dispatched` for
the new request. Inspect `result.priorStart` and any `result.refusedSuccessor`
separately. If you decide to start again, copy the complete, current
`result.decisionAfter` object into `decision_after` and choose the settings
for the new start.

```sh
civ7 game autoplay --action start --turns 1 --new-decision-after "$decision_after" --json
```

Each start gets a fresh ID. The service consumes the reviewed pair of
`requestId` and `revision` when it records admission, even if the start
is subsequently refused before dispatch. A rejection before admission
leaves the pair unchanged. If the pair is stale or missing, read the current
receipt again and review it before making another decision. A historical
lookup with `decisionAfter: null` cannot authorize a new start.

## Upstream References

- [oclif templates and runtime hashbangs](https://oclif.io/docs/templates/)
- [oclif plugin model](https://oclif.io/docs/plugins)
- [oclif plugin loading and manifests](https://oclif.io/docs/plugin_loading/)
- [Bun runtime](https://bun.sh/docs/runtime)
- [`bunx` runtime selection](https://bun.sh/docs/pm/bunx)
- [Bun publishing](https://bun.sh/docs/pm/cli/publish)
- [Bun standalone executables](https://bun.sh/docs/bundler/executables)
