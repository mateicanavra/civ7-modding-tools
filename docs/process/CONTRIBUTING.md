# Contributing to Civ7 Modding Tools

This repository is a Bun + Nx monorepo.

## Prerequisites
- Node 26.15.1 (see `.nvmrc`)
- Bun 1.5.0 (see `.bun-version`)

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

Both Node results should match `.nvmrc` and Bun should match `.bun-version`.
A Bun process can still find a different Node executable through `PATH`.

## Getting Started
The CLI and Studio builds verify generated policy against the pinned
[resource snapshot](resources-submodule.md). Initialize it in each checkout.

```bash
bun install --frozen-lockfile
bun run resources:init
bun run build
bun run test
```

### Developing the CLI (@mateicanavra/civ7-cli)
Run the examples from the repository root. Use `bunx --no-install nx` for
the workspace copy of Nx wherever a command below starts with `nx`.

- Local dev:
  ```bash
  bunx --no-install nx run civ7-cli:build
  bun apps/cli/bin/run.js --help
  ```
- Global link (optional):
  ```bash
  bunx --no-install nx run civ7-cli:link:global
  civ7 --help
  ```

### Workspace apps/packages
- Docs:
  ```bash
  nx run civ7-docs:dev
  nx run civ7-docs:fix:mdx-links
  ```
- CLI:
  ```bash
  nx run civ7-cli:build
  bun apps/cli/bin/run.js --help
  ```
- SDK:
  ```bash
  nx run civ7-sdk:build
  ```
- Playground:
  ```bash
  nx run civ7-playground:build
  ```
- MapGen Studio:
  ```bash
  nx run mapgen-studio:dev
  nx run mapgen-studio:build
  ```

### Project task commands
- Dev per package:
  ```bash
  nx run civ7-cli:run -- --help
  nx run civ7-sdk:dev
  nx run civ7-docs:dev
  ```
- Run CLI from root:
  ```bash
  nx run civ7-cli:run -- <civ7-command-and-args>
  # example
  bun run refresh:data
  ```

## Outputs policy
- No outputs at repo root.
- Defaults and configuration live in `civ.config.jsonc`. All CLI commands write to a central `.civ7/outputs` directory by default.
- Apps like `docs` are responsible for pulling the resources they need from `.civ7/outputs` as part of their build/dev process. They should not be written to directly by the CLI.
- Defaults:
  - Base outputs: `.civ7/outputs`
  - Zip archives: `.civ7/outputs/archives`
  - Unzip directory: `.civ7/outputs/extracted`
- Graph exports: `.civ7/outputs/graph/<seed>`
- The pinned snapshot lives separately in the `.civ7/outputs/resources`
  submodule. Do not extract an archive into it.
  - Update to a changed pin with `bun run resources:init`.
  - `bun run refresh:data` stages and validates an exact installed-source
    snapshot before replacing the submodule working tree; diffs show up in the
    submodule. `bun run resources:publish` is the explicit and sole resource
    commit/push path.
- Docs: `civ7-docs` runs from `apps/docs-authoring` and serves `apps/docs` directly. The default build verifies local inputs without rendering or publishing.
- SDK: emits to `packages/sdk/dist`
- Playground: generated content remains under its app directory

## Publish readiness (Phase 9)
- SDK: `bunx --no-install nx run civ7-sdk:test` builds, packs and checks an [isolated consumer](../system/sdk/testing.md) without publishing.
- CLI: `nx run civ7-cli:link:global && civ7 --help`

## Package Validation

Use root scripts for package validation so Nx builds workspace
dependencies before running package tests:

```bash
nx run civ7-cli:build
nx run civ7-cli:test
nx run civ7-cli:check
nx run cli-game:test
nx run cli-game:check
nx run cli-game:build
```

Avoid app-local CLI tests such as `bun run --cwd apps/cli test` or
`bun run --cwd plugins/cli/topics/game test` unless the dependency graph has
already been built. The game topic imports compiled workspace control packages,
so package-local tests can otherwise read stale `dist/` output.

`nx run civ7-cli:link:global` follows the same rule: it builds the CLI package through Nx first,
including the oclif manifest generation in the package build, then registers the package binary as
the global `civ7` command.

Normal package-local `dev`, `build`, `check`, and `test` scripts must stay
leaf-local. They should not call `scripts/preflight`, run `bun --filter`, run
`bun --cwd` against sibling workspaces, or invoke Nx recursively. If a task
needs workspace dependency freshness, add the dependency edge in `nx.json`
(or the package's `"nx"` field) and expose a root script. Package-local deploy scripts follow the same
dependency-authority rule: they perform the deploy action only, while root
Nx tasks provide build prerequisites such as mod builds and the Civ7 CLI.
Explicit diagnostics may perform domain-specific setup when that setup is part
of the named diagnostic path, but not by hiding dependency freshness inside
normal app entrypoints.

### Publishing the SDK via tags (CI)
Prerequisite: In GitHub → Settings → Secrets and variables → Actions, add the
`NPM_TOKEN_SDK` publish token for GitHub Packages.

From the repo root, create and push one of the following tags:

```bash
# Publish the SDK
git tag vX.Y.Z && git push origin vX.Y.Z

# Equivalent SDK-only tag
git tag sdk-vX.Y.Z && git push origin sdk-vX.Y.Z
```

The publish workflow builds, checks, and publishes the SDK. The CLI is private
and workspace-only until the dependency-closure proof in
[`docs/system/DEFERRALS.md`](../system/DEFERRALS.md#def-020-publishable-civ7-cli-dependency-closure)
is resolved.

### Local publish (optional)
From repo root:
```bash
bunx --no-install nx run civ7-sdk:publish:npm   # publish SDK
```

## Coding style
- 2-space indentation (see `.editorconfig`)
- Biome owns formatting and ordinary lint hygiene.
- Habitat owns structural checks; ESLint is quarantined to
  `eslint.config.mjs` for Nx project-boundary enforcement.
- Prefer small, focused PRs

## Commit
```bash
git checkout -b feat/your-change
# make changes
bun run test
git commit
```

### Commit message conventions

Use Conventional Commits with an optional ticket prefix when a trackable ID exists (Linear or other):

```text
[LIN-123] feat(cli): add unzip progress output

Add a per-archive progress indicator and per-file counts so long extractions
are easier to monitor.

Notes:
- Default output stays stable for scripts; progress is opt-in via `--progress`.

References:
- Project: @civ7/cli
- Linear: LIN-123
- Docs: docs/system/sdk/overview.md
```

Rules:
- **Title:** `[TICKET] type(scope): summary` (ticket prefix optional if no ID).
- **Scope:** internal area of concern (package/app/subsystem), not the repo/project name.
- **Body:** explain intent + user-visible behavior and any operational/testing notes.
- **Footer references:** include the project/package being worked on and the ticket ID from the title (plus any other durable references).
