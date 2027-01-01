# Operational Field Guide

> Archived. See [current setup, toolbar actions and recovery](../../process/codex.md).

Use the [toolbar](../../../.codex/environments/environment.toml) for common tasks.
One command starts local Studio and its Local API. Preview runs in the browser.
Live observations need a reachable game. Start only what the task requires.

## Operating Posture

Select the [workspace runtimes](../../process/CONTRIBUTING.md#prerequisites)
in the shell that launches setup and actions. From the worktree root, check
the branch and installed workspace.

```bash
git status --short --branch
gt log short
nx show projects
```

Resolve the owning project with Nx, inspect it with
`nx show project <project> --json`, and run its concrete targets with
`nx run <project>:<target>`. Habitat projects its policy targets into that
same graph. `bun habitat check --owner <project>` is the focused diagnostic
surface. Root `bun` scripts are reserved for repository-wide workflows and
explicit operational commands. Generated `dist/`, `mod/`, map output,
lockfiles, and `.civ7/outputs` are evidence surfaces: regenerate them rather
than editing them.

Environment setup runs the same bootstrap expected in a fully provisioned clean worktree: initialize the resources submodule and pinned read-only Effect source reference, install the frozen Bun graph and Husky hooks, build the workspace, then run [the workspace checks](../../system/TESTING.md#choose-a-check). It has no Codex-specific prebuild and does not copy ignored files because this repository has no `.worktreeinclude`.

The Effect checkout at `.repos/effect` is reference source, not a build input. `bun run effect:init` validates the recorded pin without updating it remotely or replacing a conflicting checkout; recovery belongs to [the Effect source-submodule runbook](../../process/effect-source-submodule.md).

## Toolbar Actions

| Action | Prerequisites | Side effect and proof | Recovery |
| --- | --- | --- | --- |
| Rebuild workspace | Bun and dependencies | Rebuilds all Nx projects. Successful Nx exit is the proof boundary. | Read the first failed Nx target, inspect its project metadata, and rerun that concrete target. |
| Sync resources snapshot | Git access to the submodule | Checks out the pinned revision of `.civ7/outputs/resources`. | Inspect local changes before resolving a blocked checkout and rerunning `bun run resources:init`. |
| Inspect resources snapshot | Initialized submodule | Reports initialization, dirtiness, lock, and gitlink state; read-only. | Follow the emitted command, usually `git -C .civ7/outputs/resources status` or the explicit publish path. |
| Refresh game resources (macOS) | Authorized access to the local game installation | The materializer stages official evidence and updates the snapshot and generated Game API. | Inspect both diffs and `bun run resources:status` before considering publication. |
| Publish resources snapshot | Reviewed resource diff and permission to push | Commits to the resources repo's `main`, pushes it, and stages the monorepo gitlink. Its output and a clean resource status are proof. | Do not retry blindly after a partial push; inspect both repositories, then retry the explicit command. |
| Serve Docs | Built workspace | Starts the Docs dev server in the action terminal. Its pre-dev code-fence normalizer can write documentation files; the printed local URL is proof. | Stop the terminal process, review any normalization diff, and use `nx run civ7-docs:fix:mdx-links` only when link repair is intended. |
| Build Playground | Built workspace | Builds the Playground's generated example output; the emitted artifact list is proof. This project has no long-lived local server target. | Inspect the build output and rerun after rebuilding its reported dependency. |
| Start MapGen Studio | Installed workspace | Starts or reuses [local Studio](#studio-and-mapgen-flow). Choose **Run** to exercise the worker. | Check the first terminal for startup errors and the editor URL. |
| Build MapGen diagnostic dump | MapGen runtime dependencies | Builds the CLI and runs the [documented Standard diagnostic](../../system/libs/mapgen/how-to/debug-with-trace-and-viz.md#1-run-a-dump-harness). Use the returned `outputDir`, not its parent. | Use `civ7 mapgen diagnostics list`, `diff`, or `trace` on the generated evidence; product expectations run through `civ7 mapgen metrics report`. |
| Deploy Swooper Maps, Deploy Heartlands or Deploy Civ VII Map Pack (macOS) | Reviewed selection and local Mods directory | Each [map release](../../system/mods/map-releases.md) action builds, verifies and replaces only its own folder. The pack is a single add-on. | Rebuild from the selected configs. Do not edit staged files. |
| Probe Civ7 Tuner (macOS) | Authorized live read, active game and loaded Controller | Builds the CLI and runs `game health --tuner --json`. Success verifies a turn read on the responding game target. | Read `health.reason` on failure. [Separate discovery from turn verification](#civ7-runtime-control). |

Platform-filtered actions are shown only where the local Civ7 workflow requires
macOS. Studio, Docs, Playground, resource inspection, builds, and headless
MapGen reports remain unfiltered.

## Resource Snapshot Flow

Use `bun run resources:init` to check out the pin. Follow the
[resource runbook](../../process/resources-submodule.md#daily-usage) for
refresh and verification. Only use `bun run resources:publish` for an
explicitly approved publication. A normal workspace commit does not publish
resources.

## Studio and MapGen Flow

Choose **Start MapGen Studio** in the toolbar or run this from the checkout:

```bash
nx run mapgen-studio:dev --outputStyle=stream
```

Open the printed URL (default [127.0.0.1:5173](http://127.0.0.1:5173/)).
The editor and Local API share one loopback port. Running the command again
with the same settings finds that session. The first terminal owns shutdown.
Keep it open until pending operations finish, then press Ctrl+C.

**Preview.** Select a recipe and choose **Run**. Check for a rendered map
and a return to **Ready**. The browser worker can also run in the standalone
editor without a daemon, game or installed mod. Use **Preview inputs and limits**
to [compare an export with a diagnostic dump](../../../apps/mapgen-studio/README.md#compare-a-preview-with-a-diagnostic-dump).
Neither result proves which map Civ VII loaded.

**Shared operations.** Leave `CIV7_LOCAL_API_URL` and `CIV7_LOCAL_API_TOKEN`
unset. The browser posts to the same origin. The [workspace CLI](../../system/cli/OPERATIONS.md#build-and-discovery)
finds the host under the same OS account, checkout, installation and port.
For a custom port, set `STUDIO_DEV_PORT` in both shells. See
[local host settings](../../../apps/mapgen-studio/README.md#where-the-editor-is-served).

```bash
nx run civ7-cli:build
bun apps/cli/bin/run.js game operations current --json
```

**Save & Deploy** writes a named map to the checkout and installs it.
For a nonstandard installation, set `CIV7_MODS_DIR` to the absolute path
of the existing Mods directory before starting Studio. Save needs no Tuner.
If the reply is lost, use [**Check status**](../../../apps/mapgen-studio/README.md#recover-a-save)
in the submitting tab before saving again.

[**Map → Check installation**](../../../apps/mapgen-studio/README.md#check-installation)
compares the saved catalog with disk. It writes nothing and excludes unsaved
edits. A difference can come from another map or the menu. A match cannot
confirm a Save or identify the loaded world.

## Civ7 Runtime Control

For authorized live reads, the CLI uses the managed Tuner connection at
`127.0.0.1:4318` by default. Select another game port with `CIV7_TUNER_PORT`.
Neither probe uses the daemon. Build the CLI once with `nx run civ7-cli:build`
for terminal use.

| Command | What success establishes |
| --- | --- |
| `bun apps/cli/bin/run.js game health --json` | `health.probe` is `states`. Tuner advertised a list of states. Add `--state "App UI"` to require that state. Discovery can succeed without an active game. |
| `bun apps/cli/bin/run.js game health --tuner --json` | `health.probe` is `turn`. The toolbar runs this check. The CLI verifies the Controller target and reads a turn on the same boot and connection epoch. The local player may still be unassigned. |

Neither read authorizes a game action or identifies which draft loaded.
For [local Play](../../../apps/mapgen-studio/README.md#local-draft-session),
[install and enable Civ VII Controller](../../process/CIV-DEVELOPMENT-HOST.md#install-the-controller).
It is the only add-on needed to play a draft. From Civ's main menu, choose
**Play** in Studio once. To try an edit, return to the main menu and choose
**Play** again. Leave Civ running. Studio replaces only the draft script.

If a reply is lost, [check the submitted attempt](../../../apps/mapgen-studio/README.md#recover-a-play-request)
in the original tab. Use **Check latest attempt** for the newer of two
requests. Do not use **Play** to check. **Watch Civ VII** can show
a turn without identifying the world. The [CLI activity read](../../system/cli/OPERATIONS.md#game-commands)
lists shared activity, not a receipt for that tab.

**Exit to Desktop.** The [CLI Exit command](../../system/cli/OPERATIONS.md#exit-civ-vii-from-the-main-menu)
requests the same action as the main menu. If the menu stays open after
`sent`, check the session without issuing Exit again. A Tuner disconnect
doesn't establish that Civ closed. On macOS, a confirmed Quit can still
end in a crash.

## Release and Repository Changes

Use Graphite stacks rather than ad hoc branches. Keep deploy, package publication, and resource publication explicit and separately reviewed. For package release, follow `docs/process/CONTRIBUTING.md`; the SDK publish target is intentionally absent from the toolbar, and the private CLI has no publication target until DEF-020 is resolved.

Routine `bun run lint`, `bun run test`, `bun run check`, `bun run format`, broad `bun run clean`, Graphite mutation, and direct game control remain terminal commands. They are valuable but not frequent owner controls, and some write broadly enough to deserve a deliberate terminal invocation.

## Recovery Checklist

1. Inspect worktree and Graphite state: `git status --short --branch`, then `gt log short`.
2. Inspect the owner with `nx show project <project> --json` before rerunning a failed check.
3. For resources, use `bun run resources:status`; do not hand-edit the submodule or remove a lock speculatively.
4. **Lost Save reply** — Keep the submitting tab open. Use [**Check status**](../../../apps/mapgen-studio/README.md#recover-a-save) when available. After a reload, **Previous Save** checks the submission separately from the current draft. If the receipt is missing or mismatched, do not resubmit.
5. **Shared access failed.** Use the printed editor address. Check the [host settings](../../../apps/mapgen-studio/README.md#where-the-editor-is-served) in both shells. Keep the original tab and origin for pending requests. Identify a port's owner before stopping anything.
6. **Turn probe failed** — Check the selected port and advertised states, then verify an active game with the intended Controller. Discovery alone cannot establish readiness.
7. For setup failure, check the [environment prerequisites](../../process/CONTRIBUTING.md#prerequisites) and the first failed setup command.
