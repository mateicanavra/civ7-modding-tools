# Inspect a map or turn

Choose the question before interpreting a result. A map selection in a
log, the current game's setup and the contents of a Studio draft can differ.

| Question | Evidence to use |
| --- | --- |
| Is Civ VII at the main menu or in a game? | [Inspect the current session](#inspect-the-current-session). Check each observation separately. |
| What did Civ VII select during the last recorded load? | [Read the latest window in the logs](#inspect-a-map-load-without-a-controller). Files alone suffice. |
| Which script, dimensions and seeds does the current game report? | [Read the active game's configuration](#recover-the-current-map-and-game-seeds). |
| Which plots can I inspect? | [Count visible plots](#check-local-map-visibility) or [read a bounded grid](#inspect-one-plot-or-a-small-area). |
| What is selected or ready? | [Inspect a city](#inspect-a-local-city), [preview a unit path](#preview-a-visible-unit-path) or [check turn readiness](OPERATIONS.md#check-end-turn-readiness). |
| Did my Studio attempt finish? | [Check the original Play request](../../../apps/mapgen-studio/README.md#recover-a-play-request). A shared script name cannot identify the draft revision. |

Use the [built CLI](overview.md#run-your-first-command). For in-game reads,
[verify the game and player](OPERATIONS.md#game-commands) with the matching
Controller available through Tuner. These CLI reads do not need a Studio session.
Keep each result with its own observation. A later result can describe a
different game, player or turn.

## Inspect the current session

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

## Recover the current map and game seeds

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

## Check local map visibility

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

## Inspect one plot or a small area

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

## Inspect a local city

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

## Preview a visible unit path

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
