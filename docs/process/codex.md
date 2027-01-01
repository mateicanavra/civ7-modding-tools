# Use the Codex desktop actions

The [local environment](../../.codex/environments/environment.toml) gives
this checkout a toolbar. You can do the same work in a terminal without
Codex. [Start here](../../README.md) for the editor, maps and CLI.

## Prepare a checkout

Select the [workspace runtimes](CONTRIBUTING.md#prerequisites) in the
shell used for setup and actions. The configured setup initializes the
[game data](resources-submodule.md) and [Effect source](effect-source-submodule.md),
installs frozen dependencies, builds and runs `bun run check`. The Effect
checkout is for reading source. A normal build uses the installed package.

If setup stops, inspect the first failed command and the checkout's
`git status --short --branch`. A resource sync failure is not a reason
to refresh or publish. Run `bun run resources:status` before retrying.
For an Nx failure, find the project with `nx show project <name> --json`
and [choose the relevant check](../system/TESTING.md#choose-a-check).

## Choose an action

| Toolbar action | Effect and limit |
| --- | --- |
| **Rebuild workspace** | Builds projects in this checkout. It doesn't install mods. |
| **Sync resources snapshot** or **Inspect resources snapshot** | Sync checks out the pin. Inspect reports its state without updating it. |
| **Refresh game resources** | Reads the installed game on macOS. Can replace the snapshot and regenerate the Game API. [Review both changes](resources-submodule.md#compare-or-refresh-an-installed-build). |
| **Publish resources snapshot** | [Publishes to a separate repository](resources-submodule.md#publishing-resources) and stages the new pin. Use only for an approved release. Inspect both repositories after an interruption. |
| **Serve Docs** | Starts [Mintlify](../../apps/docs/TESTING.md#preview). It can normalize MDX in place. For the manual, use [the Markdown preview](../DOCS.md#preview-the-guides). |
| **Build Playground** | Produces a [sample mod](../system/sdk/overview.md#check-a-scout-icon-before-installing), not a server or game installation. |
| **Start MapGen Studio** | Opens a local editor session in the foreground. Visit the printed URL. |
| **Build MapGen diagnostic dump** | Generates [offline evidence](../system/libs/mapgen/how-to/diagnose-with-viz-dumps.md) for the action's fixed setup. |
| **Deploy Swooper Maps**, **Deploy Heartlands** or **Deploy Civ VII Map Pack** | Replaces the corresponding [installed add-on](../system/mods/map-releases.md#check-the-destination) on macOS. A pack is independent of the two standalone releases. |
| **Probe Civ7 Tuner** | Reads a turn on the responding Controller target on macOS. It doesn't identify the map or prove a player is ready. |

## Studio and MapGen flow

The first [Studio](../../apps/mapgen-studio/README.md#local-draft-session)
terminal owns the editor and Local API. Repeating the action with matching
settings prints its address. Keep the first terminal open. **Run** creates
a preview, not an installation. For [Play](../PRODUCT.md#try-an-unsaved-revision-in-civ-vii)
you need Controller and a game at the main menu.

Keep the original tab and address for a pending [Save](../../apps/mapgen-studio/README.md#recover-a-save)
or [Play](../../apps/mapgen-studio/README.md#recover-a-play-request).
A CLI activity report might describe another request. Check the
[host settings](../../apps/mapgen-studio/README.md#where-the-editor-is-served)
if a second terminal can't connect. When pending operations finish,
stop the first launcher with Ctrl+C.

## Change the environment

Use the single checked-in [environment file](../../.codex/environments/environment.toml).
Keep shared commands in workspace targets. Name actions that write, publish
or contact the game explicitly, and scope platform-specific actions to
the appropriate host. Do not copy credentials, local game files or generated
state between worktrees. Keep formatting, broad cleanup, Graphite operations
and game actions that change a session out of automatic setup.

Review the generated TOML diff after editing the environment. Check the
command in a clean checkout and verify the displayed action before relying
on it. A valid configuration alone does not prove the action ran.
