# Contributing to Civ7 Modding Tools

For a first preview or map installation, use the [quick start](../../README.md#installation-and-setup).
To try the CLI, [run an offline command](../system/cli/overview.md#run-your-first-command).
This guide covers changes to the tools.

## Prerequisites

- [Node 26.15.1](../../.nvmrc)
- [Bun 1.5.0](../../.bun-version)

The root `package.json` declares these versions in `engines.node` and
`packageManager` for the whole workspace, including MapGen Studio. The
published SDK also declares its Node version in `packages/sdk/package.json`
for consumers who install it separately.

Select both versions before installing dependencies. For example, from
the repo root you can use mise to open a shell with the workspace tools
first on `PATH`. This can install missing versions under mise. Exit the
shell to return to your usual tools.

```bash
MISE_ACTIVATE_AGGRESSIVE=1 mise exec "node@$(cat .nvmrc)" "bun@$(cat .bun-version)" -- "$SHELL"
```

If you already have both runtimes, put their binary directories first
on the workspace shell's `PATH`. Check the selection in the shell that
launches Git hooks, Nx, the Studio workbench or packaging. For Codex
desktop, select the runtimes before setup and check the same versions
in the shells used for setup and actions. Both inherit their tools from
`PATH`.

```bash
node --version
bun --version
bun -e 'await Bun.$`node --version`'
```

The first and last lines should show the Node version in `.nvmrc`. The
middle line should match `.bun-version`. The last command runs Node from
Bun. If the Node versions differ, check the order of directories on
`PATH` in that shell before installing.

## Getting Started

From the repository root, initialize each checkout once. The build uses
the [pinned resource snapshot](resources-submodule.md) even when Civ VII
isn't installed.

```sh
bun install --frozen-lockfile
bun run resources:init
```

If a build reports missing game data, check that you ran `bun run resources:init`
in this checkout and that Git can fetch the [snapshot](resources-submodule.md).
You can work on one project without building the whole workspace.

Run `bunx --no-install nx --version` to check that the local CLI is available.
The examples below use `nx` for short. If it isn't on your path, substitute
`bunx --no-install nx` wherever you see `nx` at the start of a command.

| Work on | Start with | More |
| --- | --- | --- |
| Studio | `nx run mapgen-studio:dev --outputStyle=stream` | [React and browser checks](../system/studio/verification.md) |
| Maps | `nx run map-releases:build-pack` | [Check the pack without installing](../system/mods/map-releases.md#choose-a-release) |
| CLI | `nx run civ7-cli:build` | [Run from source or link the CLI](../system/cli/overview.md) |
| Mod SDK | `nx run civ7-sdk:test` | [Check an isolated consumer](../system/sdk/testing.md) |
| Examples | `nx run civ7-playground:build` | [Playground](../../apps/playground/) |
| Repository guides in `docs/` (Markdown) | `bun run docs:project` | [Preview the guides](../DOCS.md#preview-the-guides) |
| [Modding reference](../../apps/docs/index.mdx) in `apps/docs/` (MDX) | `nx run civ7-docs:check` | [Preview and check the site](../../apps/docs/TESTING.md) |

## Package Validation

[Choose a check](../system/TESTING.md#choose-a-check) for the result you
want to verify. For example, `nx run cli-game:check` prepares dependencies
and tests the game commands. A test started directly from the topic
folder can read stale compiled dependencies.

- [Set up your editor](../system/TESTING.md#effect-diagnostics) for the same
  Effect diagnostics as the project checks.
- Install Gitleaks on your path before workspace checks. The [CI workflow](../../.github/workflows/ci.yml)
  pins 8.28.0. The [pre-push hook](../../.husky/pre-push) runs `bun run check`,
  including the [privacy check](../../scripts/check-privacy.sh).
- Run `bun run ci` locally for the integrated build, check and test graph.
  [Keep tasks that share outputs in one Nx invocation](../system/TESTING.md#one-graph-per-output-namespace).

When adding tasks, put dependency edges in Nx, not in package scripts.
Keep package-local scripts scoped to that project. Don't start another
Nx invocation from a target or build sibling packages by hand. The
[CLI build and link targets](../../apps/cli/project.json) show how a
local action gets fresh build output.

## Outputs policy

Keep generated files out of the repository root. Builds belong under their
projects. [CLI data profiles](../system/cli/configuration.md#resolve-paths)
control archive, extraction and graph output under `.civ7/outputs`.

The `.civ7/outputs/resources` submodule is a separate snapshot. Never unzip
into it. Use `bun run resources:init` after the pin changes. Updating it from a
game installation and publishing it are [separate maintenance actions](resources-submodule.md).

## Commit

Use [Graphite](GRAPHITE.md) to submit a focused, independently verifiable
change. Format with two spaces. Biome handles formatting and ordinary lint,
Habitat checks structure, and ESLint enforces Nx project boundaries.
Keep the related tests and user guidance with the change.

### Commit message conventions

Use `[TICKET] type(scope): summary`, omitting the prefix if no ID exists.
Describe the user-visible change and how to verify it. Reference the
project and linked issue when applicable.

```text
[CIV-123] docs(cli): show how to find a command with Civ closed

Verify game play topics against the built workspace CLI.

Project: civ7-cli
Linear: CIV-123
Docs: docs/system/cli/overview.md
```

## Publish the SDK

The [release workflow](../../.github/workflows/publish.yml) publishes the SDK to
GitHub Packages with `NPM_TOKEN_SDK`. For an approved release, the tag
`vX.Y.Z` or `sdk-vX.Y.Z` must match [the SDK version](../../packages/sdk/package.json).
The explicit local publication target is `nx run civ7-sdk:publish:npm`.
For validation without publication use `nx run civ7-sdk:test`.

The CLI is [workspace-only](../system/DEFERRALS.md#def-020-publishable-civ7-cli-dependency-closure).
Linking it to your shell doesn't publish a package.
