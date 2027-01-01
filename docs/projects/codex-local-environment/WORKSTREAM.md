# Codex Local Environment Workstream

## Authority

The project-local environment is governed by OpenAI's [Local Environments](https://learn.chatgpt.com/docs/environments/local-environment) and [Git Worktrees](https://learn.chatgpt.com/docs/environments/git-worktrees) documentation. The installed Desktop editor was inspected to record the schema it currently exposes. Repository behavior is governed by `AGENTS.md`, `docs/process/resources-submodule.md`, and Nx project metadata.

## Corpus

- `.codex/environments/environment.toml` is the executable Desktop configuration selected by the installed app.
- [Local environment and toolbar](../../process/codex.md) covers setup, actions and recovery. The [original editor compatibility record](../../_archive/process/CODEX-LOCAL-ENVIRONMENT-REFERENCE.md) describes the version inspected during this work.
- `docs/process/CONTRIBUTING.md` now defers to the explicit resource-publication workflow rather than claiming a hook publishes resources.

## Decisions

- Fully prime each managed worktree through the ordinary repository flow: initialize resources and the pinned Effect reference source, perform a frozen Bun install, build, and check.
- Keep the source-configured Habitat Nx plugin loadable in a clean checkout before ignored `tools/habitat/dist` exists. Codex setup must not need a separate Habitat prebuild.
- Do not introduce `.worktreeinclude`. Ignored secrets, local game files, ports, and Studio state must not cross worktrees.
- Keep the action bar owner-oriented. Builds, resource lifecycle, apps, Studio
  development, MapGen evidence, deployment, and Tuner health are visible;
  routine validation chains, formatter writes, Graphite actions, broad cleanup,
  direct game mutations, and package publishing remain documented terminal
  workflows.
- Start Studio through the [local host](studio-refactor-handoff.md).
  The first action terminal owns the listener. A second invocation can exit.
- Keep resource publishing, mod deployment, and runtime control visibly intentional operations.

## Proof Ledger

| Proof | Command or evidence | Result |
| --- | --- | --- |
| TOML syntax | `python3 -c 'import tomllib; tomllib.load(open(".codex/environments/environment.toml", "rb"))'` | Required before handoff. |
| Clean-worktree bootstrap | Resource and Effect initialization, frozen install, workspace build, and workspace check with no pre-existing `tools/habitat/dist` | Required after changing setup or the Nx plugin bootstrap path. |
| Resource initialization regression | `nx run civ7-cli:test` | Passes with hermetic temp-Git coverage for initializing an empty configured resource gitlink from a linked worktree, refusing a nonempty non-submodule directory without changing its contents, and preserving a required global URL rewrite while bypassing a failing global post-checkout hook. |
| Desktop schema | Open the Local Environments editor and inspect the setup, cleanup, actions, and platform filters | Required on a Desktop session; the app editor is the final UI authority. |
| Studio task graph | `nx run mapgen-studio:dev --graph=stdout` plus a bounded startup/interrupt probe | Producer tasks finish before the host starts. The editor and API share a listener. Reopen preserves it and interrupting the original command releases it. |
| Owner actions | Resource status, Docs/Playground, Studio, MapGen visualization, and Tuner health where a game is available | Run only with their stated host prerequisites. |
| Documentation | Markdown link and relevant Nx/Habitat checks | Required before merge. |

## Deferrals

No ignored files are copied today. Add `.worktreeinclude` only when a specific ignored file is both safe to duplicate and required for managed-worktree operation; document its owner, sensitivity, and deletion behavior before adding it.

The Desktop editor is currently the supported executor. A future non-Desktop consumer must explicitly adopt this contract and own its own lifecycle semantics rather than assuming compatibility.
