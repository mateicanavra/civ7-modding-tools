# Using the Civ VII CLI

Use the CLI to inspect game data, compare map runs or check a running game.
You can explore the available commands with Civ VII closed.

## Run your first command

From the repository root, select the [workspace versions of Node and Bun](../../process/CONTRIBUTING.md#prerequisites).
A fresh checkout needs the [pinned resources](../../process/resources-submodule.md)
for the build, even without a game installation.

```sh
bun install --frozen-lockfile
bun run resources:init
bunx --no-install nx run civ7-cli:build
bun apps/cli/bin/run.js --help
```

Look for six topics under **TOPICS**. In the examples below, replace
`civ7` with `bun apps/cli/bin/run.js` from this checkout. If you prefer a
global shortcut, `bunx --no-install nx run civ7-cli:link:global` links
`civ7` to this build. Rebuild after changing commands. If the shortcut
shows different help, check which executable your shell found or use the
workspace path directly.

## Find a command without starting the game

Suppose a turn looks blocked. Start with the topic, filter the offline
index, then read the exact command's help.

```sh
civ7 game --help
civ7 game play topics --family end-turn --json
civ7 game play end-turn --help
```

The middle command uses `end-turn` as a filter and returns the `blockers`
family in `topics`. Read its `commands` for available checks and `boundary`
for their limits. In a connected game, `game play end-turn` checks
readiness and refuses `--send`. These three examples work offline.
To interpret a connected check, see [end-turn readiness](OPERATIONS.md#check-end-turn-readiness).

## Choose a task

| I want to… | Start here |
| --- | --- |
| Search official XML or copy the files behind a graph | [Crawl, render and slice a leader](xml-graph.md) or [select an archive and profile](configuration.md) |
| Compare map runs without launching Civ VII | [MapGen diagnostic dumps](../libs/mapgen/how-to/diagnose-with-viz-dumps.md) |
| Identify a map | [Find the last logged selection](game-observations.md#inspect-a-map-load-without-a-controller) or [check the current game and both seeds](game-observations.md#recover-the-current-map-and-game-seeds) |
| Check the menu, loading state or player | [Inspect the session](game-observations.md#inspect-the-current-session) and [set up local diagnostics](../../process/CIV-DEVELOPMENT-HOST.md#local-game-diagnostics) |
| Inspect a turn | [Read a city](game-observations.md#inspect-a-local-city), [inspect visible plots](game-observations.md#inspect-one-plot-or-a-small-area) or [preview a unit path](game-observations.md#preview-a-visible-unit-path) |
| Play a map | [Play a Studio draft](../../../apps/mapgen-studio/README.md#local-draft-session) or [start an installed map](session-actions.md#start-an-installed-single-player-map) |
| Recover a missing reply | [Find the original Studio submission](OPERATIONS.md#check-shared-activity) or [look up a CLI action](session-actions.md) |
| Leave a game, restart or quit | [Choose one session action](session-actions.md) |
| Check or replace installed mods | [Choose a map release](OPERATIONS.md#map-releases) or [inspect the target directory](OPERATIONS.md#mod-replacement) |
| Check a Git link | [List subtree and mod links](OPERATIONS.md#local-git-links) or [check mod Git status](OPERATIONS.md#mod-git-status) |
| Preview documentation | [Preview the guides](../../DOCS.md#preview-the-guides) or [check CLI options](OPERATIONS.md#documentation-preview) |

## Read the result before continuing

Check the command's help for output options. **A command can change the
game even with `--json`.** For example, `game exit --json` prepares a
request, while `game exit --now --json` can send it. If you lose the reply,
keep the original request and use [Exit's receipt lookup](session-actions.md#exit-civ-vii-from-the-main-menu).
Never repeat a send to find out what happened.

See [reading command results](OPERATIONS.md#reading-command-results)
for exit codes and recovery, or [legacy game commands](OPERATIONS.md#legacy-game-commands)
if an older example no longer works.

For the original crawler design and visualization milestones, see the
[historical project notes](_archive/LEGACY-cli-visualization.md).
