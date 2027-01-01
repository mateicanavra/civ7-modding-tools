# Testing

This repository routes project test suites through Nx. Projects use Vitest or
Bun according to their runtime and package contract.

## One graph per output namespace

Nx orders and deduplicates tasks inside one invocation. Put related targets in
one graph whenever they materialize or consume build output in the same
worktree:

```bash
nx run-many -t check,test --projects=swooper-physics,map-releases
```

Do not run independent output-producing Nx graphs concurrently in one
worktree, and do not create temporary worktrees for routine proof. Express the
dependency edges and let one native Nx graph schedule, deduplicate, cache, and
parallelize the work.

Nx-owned Habitat targets never invoke Nx recursively. Owner-local Habitat work
and concrete graph-backed rules are sibling leaves under dependency-only
`check:policy` owner targets. Public `check` targets compose `typecheck`,
`check:policy`, and upstream `check` targets; Nx chooses concurrency and restores
cached outputs once per graph.

## Choose a check

Run commands from the workspace root after [setup](../process/CONTRIBUTING.md#prerequisites).
Use the project target first. The [pre-push hook](../../.husky/pre-push) runs
`bun run check`. Run `bun run ci` locally for the build, check and test graph.
The [GitHub workflow](../../.github/workflows/ci.yml) calls the same command
when enabled. A local result does not mean a hosted check ran.

| Question | Command |
| --- | --- |
| Is a file, export or dependency unused? | `nx run civ7-workspace:check:dead-code` (Knip) |
| Are hooks unconditional, dependencies complete and list keys present? | `nx run civ7-workspace:lint` (Biome) |
| Do formatting, imports and package ordering pass? | `nx run civ7-workspace:check:hygiene` |
| Does the Tuner contract discard an Effect? | `nx run resource-civ7-tuner:diagnostics:effect` |
| Does the editor dispatch a shortcut to the visible draft? | `nx run mapgen-studio:test` |

[Bulletproof React](../../.agents/skills/bulletproof-react/SKILL.md#studio-implementation)
guides design. Biome checks the [Studio import direction](#project-import-boundaries).
Use the [browser check](../../apps/mapgen-studio/README.md#verify-the-browser-experience)
for focus, pointer interaction and the shipped worker. A passing lint run
cannot establish those behaviors.

## Effect diagnostics

For editor feedback, run `bun run --silent lsp:effect` as the language
server from the workspace root instead of stock TypeScript-Go. The editor
starts and stops the process. Alternatively, point the editor at the
absolute path to `node_modules/.bin/effect-tsgo` with arguments
`tsc@7.1.2 --lsp --stdio`. In Zed, set `lsp.typescript-ls.binary` in the
worktree's ignored `.zed/settings.json` for the TypeScript Language Server
extension.

Nx runs the same compiler without a language server. The
[required policy](../../scripts/habitat/required-policy.json) lists
`diagnostics:effect` and, for projects with a separate test program,
`diagnostics:effect:test`. The [target defaults](../../nx.json) select
the compiler. A project can include tests in its main program.

To check the editor, open the [Tuner contract test](../../resources/civ7-tuner/test/contract/contract.typecheck.ts)
and add `export function probe(n: number) { Effect.succeed(n); }` without saving.
Expect `TS377001`. Return the Effect and check that the diagnostic clears.
Remove the probe.

## TypeScript checks

TypeScript checks are observation-only. When the effective project config is
composite or incremental, invoke `tsc --noEmit` with `--composite false
--incremental false` so the check does not read or write shared build state.

Project `typecheck` targets own every authored TypeScript environment. Keep the
production compiler program source-only, and add owner-local `check:test` or
`check:tools` programs when tests or build tooling need different ambient types.
Nx composes those programs into `typecheck`, then `check`. A passing runtime
test does not prove the test file was type-checked.

## Project import boundaries

Run `nx run civ7-workspace:check:boundaries` at the root. The workspace and
project checks use `eslint.config.mjs`. Habitat rejects a missing Nx graph;
Nx enforces imports against the projects' tags.

Within [Studio](../../plugins/web/app/mapgen-studio/src/), the app
composes features. Features can use shared utilities. Keep `shared/`
and `lib/` independent of features and the app, and keep features
independent of the app. For example, pass bounds into `clampNumber`
instead of importing a particular feature's seed limits there.
[Biome](../../biome.json) checks relative and `@/` imports for these
layers. This is a check on import paths, not a resolver for arbitrary aliases.

When changing exclusions, name the authored paths explicitly after the Nx
check, in the same shell. ESLint skips ignored files during traversal but
warns when they are named individually.

```sh
git ls-files -z -- ':(glob)packages/swooper-physics/**/*.ts' \
  ':(glob)plugins/cli/topics/git-mod/**/mod/**/*.ts' \
  ':(glob)packages/*/src/types/**/*.ts' |
  xargs -0 bunx --no-install eslint --max-warnings 0
```

The release apps write to `dist/`; Playground writes to
`apps/playground/example-generated-mod/`. Neither `mod` nor `types`
identifies generated output on its own.

## Running all tests

```bash
bun run test
```

This runs every project that currently exposes an Nx `test` target. Use
`nx show projects --with-target test` to inspect the current set.

To run only the Vitest projects:

```bash
bunx vitest run
```

To run only the mapgen-core Bun tests:

```bash
nx run mapgen-core:test
```

To run only the reusable Swooper definition tests:

```bash
nx run swooper-physics:test
```

The map release tests cover the standalone maps and optional pack.

```bash
nx run map-releases:test
```

To run only the Civ7 adapter tests:

```bash
nx run civ7-adapter:test
```

See the [Swooper Physics definition router](../../packages/swooper-physics/AGENTS.md)
and [map releases guide](../../apps/map-releases/AGENTS.md)
for the current ownership split and focused project verification targets.

See the [MapGen Core test corpus guide](../../packages/mapgen-core/test/README.md)
for the generic component ownership tree.

## Visualizing test runs

```bash
bunx vitest --ui
```

Opens the interactive Vitest UI for all workspaces.

## Running a single workspace

```bash
bunx vitest run --project <name>
```

Use the name from [the Vitest configuration](../../vitest.config.ts), such as
`cli`, `cli-game` or `mapgen-studio`. Prefer the Nx target when a suite
needs generated files or a built dependency.

Test ownership and execution are declared by each project's Nx targets and its
nearest test-corpus guide. Bun and Vitest execute transpiled TypeScript; a
passing runtime suite does not substitute for a TypeScript target whose file
set includes that suite.

### CLI

Run `nx run civ7-cli:check` from the repository root for the complete
[shell check](cli/OPERATIONS.md#proof). For the shell tests alone, use
`nx run civ7-cli:test`. Nx builds the manifests before Vitest compares
the command sources, plugin owners, aliases and both startup modes.

Command behavior belongs to the topic that implements it. For example,
run `nx run cli-game:test` for the game commands. The workspace resource
acquisition tests run separately with `bun run resources:test`.

### SDK playground

Run `nx run civ7-playground:check` at the repository root. Nx builds the
public SDK and the example mod before the suite checks the result under
`apps/playground/example-generated-mod`. For just the playground suite, use
`nx run civ7-playground:test`. The tests inspect the loader registrations,
icon paths and copied bytes, run the SQL example, and remove and restore
a required icon in an isolated fixture. They never install a mod.

The example scripts choose inputs from their own `src/assets` directory.
They write relative to the current working directory. Run individual
examples only in disposable output directories: the SDK clears the target
directory before writing a build.

## Physics Guardrails (Swooper Maps)

For `packages/swooper-physics`, run `nx run swooper-physics:check`. It includes the full test suite, not only the two package proofs:

- The public calculation and authoring plans in `test/semantics` are selected by
  `habitat.toml`. Run `nx run swooper-physics:test:catalog` for these proofs and the map catalog.

- Placement domain suites (`test/domains/placement/**`, `test/domains/resources/**`) validating direct planning behavior, plus the concrete placement stage suite (`test/recipes/swooper-physics-standard/stages/placement/**`) validating projections and composition.
- Hydrology domain suite (`test/domains/hydrology/**`) validating direct hydrology behavior, plus concrete recipe and stage cases under `test/recipes/swooper-physics-standard/**` validating runtime fill and projection behavior.
- Habitat policy checks from `nx run swooper-physics:check:policy`. Structural and import invariants belong to Habitat rather than
  package tests that scan source text.
- RNG authority guards (`packages/mapgen-core/test/core/rng.test.ts`,
  `.habitat/civ7/mapgen/pipeline/runtime/rules/prohibit_ambient_rng_in_authored_generation/pattern.md`, and
  `packages/swooper-physics/test/recipes/swooper-physics-standard/rng-authority.test.ts`)
  ensuring authored MapGen entropy comes from `env.seed`, not Civ7 adapter RNG
  or official generators.

When these fail, treat them as architecture regressions rather than tuning noise.
