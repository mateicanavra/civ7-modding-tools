# Civ7 CLI Operating Contract

[Build the CLI and try an offline command](overview.md) if this is your
first run. Examples use `civ7` for the linked executable. From the
repository root you can use `bun apps/cli/bin/run.js` in its place.

## Find a command

| Task | Where to start |
| --- | --- |
| Check a turn | [End-turn readiness](#check-end-turn-readiness) · [Cities](game-observations.md#inspect-a-local-city) · [Unit paths](game-observations.md#preview-a-visible-unit-path) |
| Identify a map | [Last logged selection](game-observations.md#inspect-a-map-load-without-a-controller) · [Current game and seeds](game-observations.md#recover-the-current-map-and-game-seeds) · [Studio request](#check-shared-activity) |
| Check a session | [Process, menu and loading](game-observations.md#inspect-the-current-session) · [Tuner and player](#game-commands) |
| Inspect plots | [Visibility counts](game-observations.md#check-local-map-visibility) · [Terrain and biomes](game-observations.md#inspect-one-plot-or-a-small-area) |
| Change a session | [Launch](session-actions.md#launch-civ-vii-on-macos) · [Start](session-actions.md#start-an-installed-single-player-map) · [Begin](session-actions.md#confirm-begin-game-separately) · [Return to menu](session-actions.md#leave-a-single-player-game-for-the-main-menu) · [Restart](session-actions.md#request-one-single-player-restart) · [Exit](session-actions.md#exit-civ-vii-from-the-main-menu) |
| Recover a missing reply | [Shared activity and original submissions](#check-shared-activity) · [Autoplay](session-actions.md#review-an-autoplay-start) |
| Work offline | [Saves and databases](#inspect-local-files) · [Resource profiles](configuration.md) · [XML graphs](xml-graph.md) · [MapGen diagnostics](../libs/mapgen/how-to/diagnose-with-viz-dumps.md) |
| Install mods | [Map releases](#map-releases) · [Replacement and recovery](#mod-replacement) |
| Manage Git subtrees | [Inspect links](#local-git-links) · [Mod status](#mod-git-status) · [Import](#importing-a-subtree) · [Publish](#publishing-a-subtree) |
| Work on the CLI | [Build and discovery](#build-and-discovery) · [Preview docs](#documentation-preview) · [Older commands](#legacy-game-commands) · [Tracing](#trace-a-local-api-read) · [Checks](#proof) |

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

For a lost reply, [identify the original operation](#check-shared-activity)
before acting. Keep its request and never repeat a send to test the outcome.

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

### Check end-turn readiness

With an active game and a verified local player, run this read once.

```sh
civ7 game play end-turn --json
```

Read `result.status` and `result.reason` together. **`dispatch: "not-dispatched"`
describes this check.** It can appear both when the player is ready and
when the game already reports a completion request.

| Result | What to do |
| --- | --- |
| Exit 0, `confirmed`, reason `available`, `available: true` | The player could end the observed turn. Leave the decision and action to the player. |
| Exit 1, `refused`, `cannot-end-turn` | Check `game play priorities --json` and `game play notifications list --json` for decisions to review. Neither promises a complete list of blockers. |
| Exit 1, `guarded`, `turn-complete-sent` | Respect `noRepeat: true`. Stop and check for advancement. The earlier request may still be pending. |
| Exit 1, `not-dispatched`, another refusal or a failed read | Read the reason. Verify the target, player and permissions before checking again. Readiness is unknown. An early failure can omit `dispatch` and `noRepeat`. |

A separate `civ7 game status --json` reports `status.target` and
`status.evidence`. Compare the boot, epoch, player and turn with the
original observation if available. The readiness check alone gives no
boot or epoch. If you cannot match the original target, leave the earlier
outcome unknown even if the turn number increased.

You can repeat a lost **read**. It cannot settle a lost action reply or
justify repeating an action. The CLI refuses `--send` before connecting.
Do not use force or autoplay to work around the refusal.

### Check shared activity

Use `civ7 game operations current --json` to see what the shared Local API
is doing. This read uses the host, even when there is no running game.

- For [local Studio](../../../apps/mapgen-studio/README.md#local-draft-session),
  keep Studio running. Use the CLI built in the same checkout under the
  same OS account, with matching installation paths and ports. Leave
  `CIV7_LOCAL_API_URL` and `CIV7_LOCAL_API_TOKEN` unset. The CLI verifies
  the local session. Studio serves the editor and `/rpc` on one loopback
  port (`STUDIO_DEV_PORT`, default `5173`). Opening Studio again reuses it.
- For a separately managed daemon, set `CIV7_LOCAL_API_TOKEN` and optionally
  `CIV7_LOCAL_API_URL` (default `http://127.0.0.1:5174/rpc`). Either variable
  disables discovery. A URL alone is incomplete. A failed connection never
  switches to another session or retries a command.

Exit 0 and `ok: true` mean the activity read succeeded. Inspect
`result.saveDeploy` and `result.runInGame` for `active` and `recent` entries.
Another caller can appear here. A matching ID alone cannot verify the
submitted inputs. Absence from this list cannot rule out a write. If the
host stops, the read fails with exit 1 and `ok: false`. Pending work stays
unresolved.

**Lost a reply?** Keep the original tab or request. Follow the path that
started the operation.

| Original submission | Where to check |
| --- | --- |
| Studio Save or Save & Deploy | [Recover the Save in Studio](../../../apps/mapgen-studio/README.md#recover-a-save). Check installation separately if deployment is uncertain. |
| Studio Play | [Check the original Play attempt](../../../apps/mapgen-studio/README.md#recover-a-play-request), even if another draft is now open. |
| CLI Start, Begin, Return to Menu, Restart or Exit | [Look up the saved request](session-actions.md) with the same Local API identity. |
| Autoplay start | [Review the start by request ID](session-actions.md#review-an-autoplay-start). |

`game autoplay --json` reads status. Changing autoplay requires an explicit
`start`, `configure` or `stop` action. `game restart --json` prepares a
request. Neither command settles a missing Studio reply.

## Inspect a game

### Inspect the current session

[Read `game status --session`](game-observations.md#inspect-the-current-session)
to distinguish process count, Tuner discovery and menu or loading evidence.
Exit 0 alone cannot confirm readiness or closure.

### Recover the current map and game seeds

[Read `game map summary`](game-observations.md#recover-the-current-map-and-game-seeds)
for the active game's script, size, seeds and loading state. A Studio draft
can override the map seed. A script name cannot identify a draft revision.

### Inspect a local city

[Check the selected or blocking city](game-observations.md#inspect-a-local-city).
Missing production or placement information remains unknown.

### Check local map visibility

[Count visible plots in explicit bounds](game-observations.md#check-local-map-visibility)
for the local player. An old unit location may be stale.

### Inspect one plot or a small area

[Read a bounded grid](game-observations.md#inspect-one-plot-or-a-small-area)
to see terrain and biomes where currently visible.

### Preview a visible unit path

[Preview a move](game-observations.md#preview-a-visible-unit-path) using the
observed unit ID and a destination. A path cannot establish legality or arrival.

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

### Inspect a map load without a Controller

[Inspect the latest map selection in saved logs](game-observations.md#inspect-a-map-load-without-a-controller).
A missing or ambiguous completion leaves that load unresolved.

## Choose a session action

Use the [session guide](session-actions.md) for the complete steps. A
successful command can leave the game waiting for a separate decision.

### Launch Civ VII on macOS

[`game launch`](session-actions.md#launch-civ-vii-on-macos) can open Steam
immediately. A launch request does not establish menu readiness.

### Start an installed single-player map

[Prepare `game start`](session-actions.md#start-an-installed-single-player-map)
at the main menu. Select the installed mod and map separately from size
and seeds. Setup can change even when hosting fails. For a draft, use
[Studio Play](../../../apps/mapgen-studio/README.md#local-draft-session).

### Confirm Begin Game separately

[Check manual Begin](session-actions.md#confirm-begin-game-separately)
for the loaded participant. A waiting state alone cannot authorize Begin.

### Leave a single-player game for the main menu

[Review the target and discard confirmation](session-actions.md#leave-a-single-player-game-for-the-main-menu)
before leaving. Save progress first if you need it.

### Request one single-player Restart

[Check the Restart request or its receipt](session-actions.md#request-one-single-player-restart).
Restart can discard progress and reuse an earlier draft.

### Exit Civ VII from the main menu

[Request Exit once or check its receipt](session-actions.md#exit-civ-vii-from-the-main-menu).
If Civ stays open, stop. Do not resend or click Exit again. Verify the
original process exited independently before changing settings or databases.

### Review an autoplay start

[Check the original start and any review requirement](session-actions.md#review-an-autoplay-start).
A confirmed receipt cannot establish whether autoplay is still running.

## Map releases

From the repository root, choose the release you want. Each deploy target
builds that release, checks its inventory and replaces its own mod folder.
[Check the profile first](../mods/map-releases.md#check-the-destination).
Set `CIV7_MODS_DIR` to the absolute Mods directory the game reads.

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

## Documentation preview

Choose [the project reader or the Mintlify site](../../DOCS.md#preview-the-guides)
for the preview procedure. The options below apply to `civ7 docs serve`.

Use the built CLI from the workspace. Relative `--siteDir` paths start at
the workspace root. The chosen directory must contain the selected
engine's entry file.

| Command after `bun apps/cli/bin/run.js` | Result |
| --- | --- |
| `docs serve --skipSync --no-open` | Preview the Mintlify site at `apps/docs` without updating resources or opening a browser. |
| `docs serve --engine docsify` | Serve the project reader from `docs/index.html` on loopback without staging game data. |
| `docs serve --engine docsify --siteDir ./my-site --port 4010` | Serve the custom site's `index.html` and files. Use `--skipSync` to leave its resources alone. |

The direct CLI defaults to port 4000. `--host` applies only to Docsify.
Serve only trusted directories. Refresh the page after editing.
`bun run docs:project` serves the project reader on port 7979 with
`--no-open`. Both project reader commands use the checked-in sidebar.

Mintlify requires `docs.json`. Unless you pass `--skipSync`, Mintlify and
custom Docsify sites prepare local reference files under
`public/civ7-official` and `civ7-official` respectively. A local archive
takes precedence over the extracted directory. If neither is available,
the CLI keeps the previous resources. Preparation failure stops the command.
With `CI` set, the command prepares files but does not start a server or
open a browser.
[Site checks](../../../apps/docs/TESTING.md) describe the separate Nx opt-in.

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

## Developer reference

### Legacy game commands

The raw `game exec` command is retired.

Use `civ7 game --help` and the selected command's help to check arguments.
An old command or alias in a study describes how that study ran. The
[shell inventory](../../../apps/cli/test/pre-migration.json) records its
outcome separately from current availability.
For selected rows, `evidence` names a current topic test or an app fixture.
For unavailable rows it names the historical topic test at `cb93c27fa`.
Read `remaining` for the limit or the evidence needed to revisit a decision.

| Decision | What to do now |
| --- | --- |
| Consolidated | Use only the narrower outcome named in `into`. The old name is unavailable. A retained destination still needs implementation. |
| Retained | Keep the study requirement. No CLI operation currently satisfies it. |
| Deferred | Stop at the missing fact or decision. A new implementation needs the evidence described below. |
| Retired | Remove the old call. Its mechanism or inference is unsuitable for the operator workflow. |

**Inspecting a map.** Use the [summary](game-observations.md#recover-the-current-map-and-game-seeds)
for the configured script, loading state, both seeds and dimensions.
Use the [grid](game-observations.md#inspect-one-plot-or-a-small-area)
for the visible part of the old map and plot reads. Use
[visibility](game-observations.md#check-local-map-visibility) for counts. Neither gives another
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
`result.serverInstanceId`. Find `server.operation` and its descendant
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

## Upstream References

- [oclif templates and runtime hashbangs](https://oclif.io/docs/templates/)
- [oclif plugin model](https://oclif.io/docs/plugins)
- [oclif plugin loading and manifests](https://oclif.io/docs/plugin_loading/)
- [Bun runtime](https://bun.sh/docs/runtime)
- [`bunx` runtime selection](https://bun.sh/docs/pm/bunx)
- [Bun publishing](https://bun.sh/docs/pm/cli/publish)
- [Bun standalone executables](https://bun.sh/docs/bundler/executables)
