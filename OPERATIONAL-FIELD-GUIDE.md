# Operational Field Guide

This is the owner-facing operating manual for Civ7 Modding Tools. The toolbar is a short control surface; this guide holds the prerequisites, effects, proof, and recovery that make those controls safe.

## Operating Posture

Start in a clean, correctly targeted worktree:

```bash
git status --short --branch
gt log short
bunx nx show projects
```

Resolve the owning project with Nx, inspect it with
`bunx nx show project <project> --json`, and run its concrete targets with
`bunx nx run <project>:<target>`. Habitat projects its policy targets into that
same graph; `bun habitat check --owner <project>` is the focused diagnostic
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
| Sync resources snapshot | Git access to the submodule | Initializes or updates `.civ7/outputs/resources`; no resource content is changed. | Resolve a local directory that blocks checkout, then rerun `bun run resources:init`. |
| Inspect resources snapshot | Initialized submodule | Reports initialization, dirtiness, lock, and gitlink state; read-only. | Follow the emitted command, usually `git -C .civ7/outputs/resources status` or the explicit publish path. |
| Refresh game resources (macOS) | Local Civ7 data and initialized resources | Zips then unzips game data into the resource submodule. A dirty submodule is expected evidence, not publication. | Check `bun run resources:status`; inspect the submodule diff before publishing. |
| Publish resources snapshot | Reviewed resource diff and permission to push | Commits to the resources repo's `main`, pushes it, and stages the monorepo gitlink. Its output and a clean resource status are proof. | Do not retry blindly after a partial push; inspect both repositories, then retry the explicit command. |
| Serve Docs | Built workspace | Starts the Docs dev server in the action terminal. Its pre-dev code-fence normalizer can write documentation files; the printed local URL is proof. | Stop the terminal process, review any normalization diff, and use `nx run civ7-docs:fix:mdx-links` only when link repair is intended. |
| Build Playground | Built workspace | Builds the Playground's generated example output; the emitted artifact list is proof. This project has no long-lived local server target. | Inspect the build output and rerun after rebuilding its reported dependency. |
| Start MapGen Studio | Bun and Nx | Runs the one Nx-owned continuous graph for the daemon and Vite frontend. Their startup output and URLs are the proof surface. | Stop the action terminal; Nx terminates the composed process graph. Inspect the reported target output if either process exits early. |
| Build MapGen diagnostic dump | MapGen runtime dependencies | Builds the CLI and runs the [documented Standard diagnostic](docs/system/libs/mapgen/how-to/debug-with-trace-and-viz.md#1-run-a-dump-harness). Use the returned `outputDir`, not its parent. | Use `civ7 mapgen diagnostics list`, `diff`, or `trace` on the generated evidence; product expectations run through `civ7 mapgen metrics report`. |
| Deploy Swooper Maps (macOS) | Reviewed mod build and local Civ7 mod destination | `nx run swooper-physics-mod:deploy` checks the staged release against its build inventory before replacing the stable mod. This changes the local game installation. | Rebuild and redeploy deliberately; do not edit `dist/mod/` output by hand. |
| Probe Civ7 Tuner (macOS) | Running game with Tuner reachable | Builds the CLI and asks `@civ7/direct-control` for JSON Tuner health. Successful JSON health is proof. | Check game/Tuner state and `CIV7_TUNER_HOSTS`, `CIV7_TUNER_HOST`, or `CIV7_TUNER_PORT`; default is `127.0.0.1:4318`. |

Platform-filtered actions are shown only where the local Civ7 workflow requires
macOS. Studio, Docs, Playground, resource inspection, builds, and headless
MapGen reports remain unfiltered.

## Resource Snapshot Flow

Initialize once per clone with `bun run resources:init`. Refreshing is deliberately separate:

```bash
bun run refresh:data
bun run resources:status
git -C .civ7/outputs/resources diff
bun run resources:publish
```

`resources:publish` is the sole resource commit/push path. Husky pre-commit validates resource state; it does not publish it. A dirty, uninitialized, locked, or unstaged gitlink is a stop signal. Use `bun run resources:unlock` only after understanding why the lock exists.

## Studio and MapGen Flow

Nx owns Studio development as one graph. The Vite target depends on the
continuous daemon target, while the daemon target owns every one-shot build and
recipe prerequisite.

```bash
nx run mapgen-studio:dev
```

The command remains attached to its terminal. Stop that terminal or send
`SIGINT`; do not recreate the graph with separate daemon and Vite processes.
Use `STUDIO_DAEMON_PORT`, `STUDIO_DEV_PORT`, and `STUDIO_DEV_RPC_TARGET` when a
nondefault port pair is required.

For a browser run, use Studio's `mod-swooper-maps/standard` recipe with an explicit seed and dimensions, then inspect progress and visualization in the browser. For deterministic headless evidence, use `civ7 mapgen diagnostics dump` and the sibling readback commands above. Treat `nx run swooper-physics:test`, `:check`, and `:build` as the normal definition proof, and `nx run swooper-physics-mod:build` as the deployable Civ7 realization proof, not as toolbar defaults.

## Civ7 Runtime Control

All runtime operations must go through `@civ7/direct-control`; do not create local socket scripts or alternate transports. Health is the safe first move. Game restart, map reads, autoplay, and other mutations are terminal workflows, not toolbar buttons, because they affect a live game.

On macOS, live proof may use `CIV7_SCRIPTING_LOG` to override the default game scripting log. A valid run-in-game proof snapshots the log, requires fresh completion markers, and rejects failure markers. Treat existing game installation, save, and log paths as host configuration, not repository configuration.

## Release and Repository Changes

Use Graphite stacks rather than ad hoc branches. Keep deploy, package publication, and resource publication explicit and separately reviewed. For package release, follow `docs/process/CONTRIBUTING.md`; the SDK publish target is intentionally absent from the toolbar, and the private CLI has no publication target until DEF-020 is resolved.

Routine `bun run lint`, `bun run test`, `bun run check`, `bun run format`, broad `bun run clean`, Graphite mutation, and direct game control remain terminal commands. They are valuable but not frequent owner controls, and some write broadly enough to deserve a deliberate terminal invocation.

## Recovery Checklist

1. Inspect worktree and Graphite state: `git status --short --branch`, then `gt log short`.
2. Inspect the owner with `bunx nx show project <project> --json`, then rerun its concrete Nx or projected Habitat target.
3. For resources, use `bun run resources:status`; do not hand-edit the submodule or remove a lock speculatively.
4. For Studio, inspect the single Nx action terminal and stop that owning process before retrying.
5. For a failed runtime probe, validate Civ7/Tuner availability before retrying; no environment action starts or changes a game.
6. For setup failure, fix [`.codex/environments/environment.toml`](.codex/environments/environment.toml) or the underlying repository prerequisite, not a single managed worktree, then create a fresh worktree to prove it.
