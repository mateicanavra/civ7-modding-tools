# Testing

## Choose a check

Start with the result a person should see. Run commands from the repository
root after [setting up the checkout](../process/CONTRIBUTING.md#getting-started).
If `nx` isn't on your path, use `bunx --no-install nx`.

| Question | Start with |
| --- | --- |
| Does the [first Heartlands preview](#does-the-first-heartlands-preview-show-the-right-hex) show the right hex? | `nx run mapgen-studio:verify:browser` (local Chrome) |
| Does Ctrl+Enter run the visible draft while the replacement loads? | [`nx run mapgen-studio:test`](studio/verification.md#check-a-react-change) |
| Will a [mod icon](#sdk-playground) ship with the right registration and bytes? | `nx run civ7-playground:check` |
| Does a [game command](#cli) parse the right flags? | `nx run cli-game:test` |
| Do the [game API declarations](game-api.md#check-the-generated-api-offline) match the pinned resources? | `nx run civ7-api-materializer:api:check` |
| Can callers use the declared APIs in their script contexts? | `nx run civ7-game-api:check:contract` |
| Is a file, export or dependency unused? | `nx run civ7-workspace:check:dead-code` (Knip) |
| Are hooks unconditional, dependencies complete and list keys present? | `nx run civ7-workspace:lint` (Biome) |
| Do formatting, imports and package ordering pass? | `nx run civ7-workspace:check:hygiene` |
| Does the Tuner contract discard an Effect? | `nx run resource-civ7-tuner:diagnostics:effect` |

For [Studio implementation](../../.agents/skills/civ7-ui/SKILL.md#studio-implementation),
check [import direction](#project-import-boundaries) with Biome. Use the
[browser checks](studio/verification.md#verify-the-browser-experience)
for keyboard focus, pointer interaction and the shipped worker.

For Markdown under `docs/`, [preview the guides](../DOCS.md#preview-the-guides)
and follow the changed links. For Mintlify MDX under `apps/docs/`,
`nx run civ7-docs:check` checks [navigation, snippets and images](../../apps/docs-authoring/test/site.test.ts).
It doesn't render the pages or follow links in your Markdown edits.

### Does the first Heartlands preview show the right hex?

Follow [Explore Heartlands offline](../../apps/mapgen-studio/README.md#explore-heartlands-offline).
For **Orison / Heartlands**
with default settings, **Large** and seed `-1486618096`, hex `53:32` (tile
`3125`) should have a minor river. Switch to **Woodland** and look for
`222/255` at that same hex. If the value differs,
[check the recipe, size and seed](../../apps/mapgen-studio/README.md#explore-heartlands-offline)
and run the draft again.

To check that result in the packaged editor, run this with local Chrome installed.

```sh
bunx --no-install nx run mapgen-studio:verify:browser
```

The [browser test](../../apps/mapgen-studio/src/tools/verify-browser.ts)
runs the worker and checks the selected tile in a fresh standalone preview.
The ordinary `mapgen-studio:check` includes a [bundle check](../../apps/mapgen-studio/src/tools/verify-browser-bundle.mjs)
that can detect a missing worker file and still pass with the wrong tile.
See [Preview without a game](studio/verification.md#preview-without-a-game)
for the browser checks and their limits. A preview cannot tell you what Civ VII loaded.

### Before pushing

[Install Gitleaks](../process/CONTRIBUTING.md#prerequisites) before
workspace checks. The [pre-push hook](../../.husky/pre-push) runs `bun run check`.
Run `bun run ci` locally for the build, check and test graph.
The [GitHub workflow](../../.github/workflows/ci.yml) calls the same command
when enabled. Check its status separately.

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

This selects projects with an Nx `test` target. Inspect the list with
`nx show projects --with-target test`. Run browser checks separately.

## Running a single workspace

Use the project's Nx target so it builds the dependencies the tests need.
Bun and Vitest transpile TypeScript. To catch type errors in a passing
suite, choose a TypeScript target that includes the test files.

| What to exercise | Command |
| --- | --- |
| [MapGen Core components](../../packages/mapgen-core/test/README.md) | `nx run mapgen-core:test` |
| [Swooper definitions](../../packages/swooper-physics/AGENTS.md) | `nx run swooper-physics:test` |
| [Standalone maps and optional pack](../../apps/map-releases/AGENTS.md) | `nx run map-releases:test` |
| Civ VII adapter | `nx run civ7-adapter:test` |

### Visualizing test runs

For Vitest projects with current dependencies, `bunx --no-install vitest --ui`
opens the interactive runner. Use `bunx --no-install vitest run` to run the
Vitest suites or `bunx --no-install vitest run --project mapgen-studio` to
select one. Find names such as `cli`, `cli-game` and `mapgen-studio` in the
[Vitest configuration](../../vitest.config.ts). Direct Vitest commands skip
Nx dependency preparation and suites run by Bun or Node.

### CLI

Run `nx run civ7-cli:check` from the repository root for the complete
[shell check](cli/OPERATIONS.md#proof). For the shell tests alone, use
`nx run civ7-cli:test`. Nx builds the manifests before Vitest compares
the command sources, plugin owners, aliases and both startup modes.

Command behavior belongs to the topic that implements it. For example,
run `nx run cli-game:test` for the game commands. The workspace resource
acquisition tests run separately with `bun run resources:test`.

### SDK playground

To [check the Scout icon](sdk/overview.md#check-a-scout-icon-before-installing),
run `nx run civ7-playground:check` at the repository root. Nx builds the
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
