# Operational Field Guide

Use the [toolbar](.codex/environments/environment.toml) for common tasks.
Studio preview runs offline. Shared operations need the Civ 7 daemon.
Live observations need a reachable game. Start only what the task requires.

## Operating Posture

Select the [workspace runtimes](docs/process/CONTRIBUTING.md#prerequisites)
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

Environment setup runs the same bootstrap expected in a fully provisioned clean worktree: initialize the resources submodule and pinned read-only Effect source reference, install the frozen Bun graph and Husky hooks, build the workspace, then run its static checks. It has no Codex-specific prebuild and does not copy ignored files because this repository has no `.worktreeinclude`.

The Effect checkout at `.repos/effect` is reference source, not a build input. `bun run effect:init` validates the recorded pin without updating it remotely or replacing a conflicting checkout; recovery belongs to [the Effect source-submodule runbook](docs/process/effect-source-submodule.md).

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
| Start MapGen Studio | Installed workspace | Starts the Vite editor. Run a browser preview to exercise the worker. | Check the action terminal for build or port errors. See [Studio startup](#studio-and-mapgen-flow) for the separate daemon. |
| Build MapGen diagnostic dump | MapGen runtime dependencies | Builds the CLI and runs the [documented Standard diagnostic](docs/system/libs/mapgen/how-to/debug-with-trace-and-viz.md#1-run-a-dump-harness). Use the returned `outputDir`, not its parent. | Use `civ7 mapgen diagnostics list`, `diff`, or `trace` on the generated evidence; product expectations run through `civ7 mapgen metrics report`. |
| Deploy Swooper Maps (macOS) | Reviewed mod build and local Civ7 mod destination | `nx run swooper-physics-mod:deploy` checks the staged release against its build inventory before replacing the stable mod. This changes the local game installation. | Rebuild and redeploy deliberately; do not edit `dist/mod/` output by hand. |
| Probe Civ7 Tuner (macOS) | Authorized live read, active game and loaded Controller | Builds the CLI and runs `game health --tuner --json`. Success verifies a turn read on the responding game target. | Read `health.reason` on failure. [Separate discovery from turn verification](#civ7-runtime-control). |

Platform-filtered actions are shown only where the local Civ7 workflow requires
macOS. Studio, Docs, Playground, resource inspection, builds, and headless
MapGen reports remain unfiltered.

## Resource Snapshot Flow

Use `bun run resources:init` to check out the pin. Follow the
[resource runbook](docs/process/resources-submodule.md#daily-usage) for
refresh and verification. Only use `bun run resources:publish` for an
explicitly approved publication. A normal workspace commit does not publish
resources.

## Studio and MapGen Flow

**Offline preview.** Choose **Start MapGen Studio** or run the same command
from the workspace root. This starts Vite alone.

```bash
nx run mapgen-studio:dev
```

Open `http://127.0.0.1:5173` and keep the terminal open. Set
`STUDIO_DEV_PORT` before startup to change the editor port. Run a preview
before editing. Check that the map appears and Studio returns to **Ready**
without a page reload. Open **Preview inputs and limits** beside the World
status to [compare an export with a diagnostic dump](apps/mapgen-studio/README.md#compare-a-preview-with-a-diagnostic-dump).

The browser worker simulates the map without a token, daemon or running
game. For headless evidence, use **Build MapGen diagnostic dump**.
Neither result proves installation or what Civ VII will load.

**Shared operations.** Set the same `CIV7_LOCAL_API_TOKEN` in the Vite and
daemon environments before starting either process. Use
nonempty printable ASCII without spaces. Keep it out of browser code and
`VITE_*` variables. Leave `CIV7_LOCAL_API_URL` unset for the fixed listener
at `http://127.0.0.1:5174/rpc`. Use `127.0.0.1` in the browser address.
The proxy rejects `localhost` and adds the token only to same-origin POSTs to
`/rpc`. Civ 7 Operations decides which requests to admit.

**Save & Deploy** writes the checkout and installs a mod. With authorization
for both effects, set `CIV7_MODS_DIR` on the daemon to the absolute path of
an existing, accessible Mods directory. Save needs no Tuner connection. See the
[Studio setup and shutdown instructions](apps/mapgen-studio/README.md#where-the-editor-is-served).

Start the editor as above. Start the daemon separately from the workspace
root in another terminal.

```bash
nx run civ7-daemon:start
```

Wait for the Local API listening message. In a shell with the same token,
check authenticated access using the [workspace CLI](docs/system/cli/OPERATIONS.md#build-and-discovery).

```bash
nx run civ7-cli:build
bun apps/cli/bin/run.js game operations current --json
```

This reads active and recent operations. For a lost Save reply, use
[**Check status**](apps/mapgen-studio/README.md#recover-a-save) in the submitting tab.

With `CIV7_MODS_DIR` configured, open a project map in Studio and choose
[**Map → Check installation**](apps/mapgen-studio/README.md#check-installation).
The same check is available after a confirmed Save. It compares the full
saved catalog with disk, excludes unsaved edits and writes nothing.
A difference can come from the menu or another map. A match
at the displayed time cannot confirm a Save or identify the loaded world.
Stop each process in its own terminal with Ctrl+C.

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
To try the current draft, use the [local authoring session](apps/mapgen-studio/README.md#local-draft-session)
and choose **Start a new game with this draft** once from Civ's main menu.
Ordinary and static Studio sessions offer preview, not Start.

If the reply is lost, check the original attempt in the submitting tab.
Do not press Start again to check. **Connect to live game** reads the turn,
not the identity of the world. The [CLI activity read](docs/system/cli/OPERATIONS.md#game-commands)
lists active and recent requests. It does not replace checking the original
attempt in Studio. The CLI needs the same Local API token as the daemon.
The local session's inline token is not available in a second terminal.

## Release and Repository Changes

Use Graphite stacks rather than ad hoc branches. Keep deploy, package publication, and resource publication explicit and separately reviewed. For package release, follow `docs/process/CONTRIBUTING.md`; the SDK publish target is intentionally absent from the toolbar, and the private CLI has no publication target until DEF-020 is resolved.

Routine `bun run lint`, `bun run test`, `bun run check`, `bun run format`, broad `bun run clean`, Graphite mutation, and direct game control remain terminal commands. They are valuable but not frequent owner controls, and some write broadly enough to deserve a deliberate terminal invocation.

## Recovery Checklist

1. Inspect worktree and Graphite state: `git status --short --branch`, then `gt log short`.
2. Inspect the owner with `nx show project <project> --json` before rerunning a failed check.
3. For resources, use `bun run resources:status`; do not hand-edit the submodule or remove a lock speculatively.
4. **Lost Save reply** — Keep the submitting tab open. Use [**Check status**](apps/mapgen-studio/README.md#recover-a-save) when available. After a reload, **Previous Save** checks the submission separately from the current draft. If the receipt is missing or mismatched, do not resubmit.
5. **Shared access failed** — Check the browser origin for a proxy 403 and the Vite token for a proxy 503. For an unauthorized RPC, check that the caller and daemon use the same token. If port 5174 is busy, identify its owner. The daemon cannot switch ports. Allow it to drain on shutdown.
6. **Turn probe failed** — Check the selected port and advertised states, then verify an active game with the intended Controller. Discovery alone cannot establish readiness.
7. For setup failure, check the [environment prerequisites](docs/process/CONTRIBUTING.md#prerequisites) and the first failed setup command.
