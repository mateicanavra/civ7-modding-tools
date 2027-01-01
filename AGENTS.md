# AGENTS

This repo uses nested `AGENTS.md` files as lightweight domain routers: short, enduring rules plus links to canonical docs. Do not put implementation detail, task status, or temporal/refactor‑specific commentary in `AGENTS.md`.

## How To Use AGENTS

- Read this root router first, then the closest subtree `AGENTS.md` for any files you touch; deeper routers refine or override higher‑level guidance.
- Open linked docs on demand instead of restating volatile detail in routers.
- On resumption, at handoff and before taking the next implementation goal, read [Working with standing stewards](docs/process/STEWARDS.md#working-with-standing-stewards).

## Hygiene & Maintenance

- Before editing, skim `git status` for existing work and avoid undoing unrelated changes.
- Keep public code and runbooks portable; private machine identities, paths,
  deployment state and receipts belong outside Git. See `docs/DOCS.md`.
- When using `apply_patch`, always use absolute file paths. Do not use relative
  paths in patch headers; agents often run from different working directories,
  and absolute paths prevent accidental edits in the wrong checkout or worktree.
- When changing behavior or public contracts, update adjacent docs and tests in the same change; use templates in `docs/_templates/` when adding new docs.
- Treat generated artifacts (e.g., `dist/`, `mod/`) and lockfiles as read‑only; regenerate them via scripts instead of hand‑editing.
- Follow established directory conventions; consult the relevant `docs/system/**` overviews before introducing new domains or layouts.

## Project memory (Fluree)

Use the primary checkout's Fluree workspace from **every** worktree. Recall
by specific terms before substantial work. Record decisions with rationale,
stable facts with evidence, and constraints with severity as you go. Update
superseded entries instead of adding competing instructions. Keep private
paths, receipts, secrets and personal preferences out of repository memory.

```sh
primary=$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")
cfg="$primary/.fluree/config.toml"
fluree --config "$cfg" memory recall "controller tuner" --limit 5
fluree --config "$cfg" memory add --scope repo --kind decision --text "..." --rationale "..." --refs "..." --tags "..."
```

For a fresh clone, run `fluree init` once **in the primary checkout** if
the config is missing. Never initialize per worktree. Coordinate writers
before committing the shared `.fluree-memory/` TTL snapshot from the primary
checkout; review the entire diff. The local `.fluree/` index is derived.

Docs describe the system, its interfaces, diagrams and runbooks. Fluree
holds the decision log and concise recall material, not a second manual.
Linear tracks work. Keep historical ADR links intact.

## Docs Architecture (Where Things Go)

- Canonical, evergreen entrypoints live at `docs/` root (`PRODUCT.md`, `SYSTEM.md`, `PROCESS.md`, `ROADMAP.md`, `DOCS.md`).
- Use **ALL‑CAPS** filenames anywhere under `docs/` for canonical single‑source‑of‑truth docs at that directory’s scope.
- Use **lowercase** filenames for supporting, scoped, or implementation‑detail docs.
- Time‑bound specs, milestones, logs, and refactor notes belong under `docs/projects/<project‑slug>/...`.
- Evergreen domain docs belong under `docs/product/`, `docs/system/`, and `docs/process/`.
- Start new docs from `docs/_templates/` and copy into place; don’t edit templates in place.
- Move superseded docs to `docs/_archive/` and preserve names.

See `docs/DOCS.md` for the full docs layout and naming heuristics.

## Workflow (Graphite + Linear)

- Create Civ worktrees in `DEV/worktrees` **beside** `DEV/civ7` on the
  same volume as the primary checkout. This overrides the host skill's
  default root. On the Mini use `git civ7-wt agent-<owner>-<task> <parent>`,
  then run `gt track --parent <parent>` in the new checkout. The repository-local
  alias reads `git config --local civ7.worktreesRoot`. If unavailable, derive
  the directory from the physical primary path `DEV/civ7/civ7-modding-tools`
  and pass the full quoted path to `git worktree add`. Never fall back to
  the internal drive when the SSD is unavailable. Retire the checkout
  once the stack lands and its evidence has a durable home.

- Git work uses Graphite stacked PRs, not ad‑hoc branches/PRs. Stage changes as small, reviewable layers (one logical change per branch) and merge bottom → top of the stack using `gt`.
- Linear is the canonical task tracker. Keep issue descriptions durable (scope/objectives/acceptance), and keep status/progress in Linear fields or comments—not in docs or issue bodies.
- When a task needs durable context, add or update the appropriate doc under `docs/` and link it from Linear instead of duplicating.

See `docs/process/GRAPHITE.md` and `docs/process/LINEAR.md` for full conventions.

## Start Here (Evergreen Docs)

- [Product Overview](docs/PRODUCT.md)
- [System Architecture](docs/system/ARCHITECTURE.md)
- [How We Work](docs/PROCESS.md)
- [Contributing](docs/process/CONTRIBUTING.md)
- [Testing](docs/system/TESTING.md)

## Tooling Defaults

- Before installing dependencies or running Nx, Git or Graphite, select the
  [workspace runtimes](docs/process/CONTRIBUTING.md#prerequisites) in the
  parent shell. Check that both `node` and Node launched by Bun match
  `.nvmrc`, and that Bun matches `.bun-version`. A Bun shim alone can leave
  Git hooks or child processes on a different Node version.
- Use root `bun` workspace scripts only for durable repo-wide workflows:
  `build`, `check`, `lint`, `test`, `clean`, `ci`, `verify`, and operational
  root commands such as `resources:*`, `refresh:data`, and `openspec*`.
- Use Nx directly for project tasks and graph execution:
  `nx run <project>:<target>` or `nx run-many -t <target>`. Root package
  scripts are not aliases for package-specific targets. For ad hoc terminal Nx
  commands, use `nx <args>` so the repo-local pinned Nx package is used through
  standard Nx local override behavior. An Nx-owned Habitat target must not start
  another Nx scheduler; project graph-backed work belongs in `dependsOn`.
  Package scripts may still call non-Nx local tools such as `biome` through the
  script PATH.
- Put all output-materializing targets for one proof in one Nx invocation so
  Nx owns ordering, deduplication, caching, and parallelism. Do not manufacture
  parallel graphs or temporary worktrees for routine proof; compose the task
  graph instead.
- Use direct Habitat CLI commands as `bun habitat <subcommand>`. Graph-owned
  Habitat execution is `nx run-many -t check:policy`.
- Habitat is consumed only through the pinned `@habitat-ai/cli` development
  dependency. Its exact SDK dependency owns shared blueprint law; do not copy
  shared packets into this repository. Local `.habitat` authority is limited
  to qualified Civ7 Grit and structure rules described in
  `.habitat/AUTHORITY.md`.
- Husky pre-push runs `bun run check` and CI runs `bun run ci`. Both use Nx
  to run Habitat policy checks. Keep Codex turn completion independent of
  the working directory. After Habitat initialization, follow the hook
  removal instructions in `.habitat/AUTHORITY.md`. Publish resources only
  through the explicit workflow in `docs/process/resources-submodule.md`.
- Project-plane import boundaries are enforced by
  `check:boundaries` per Nx project and at the workspace root. The
  `bun run check` and `bun run ci` entrypoints verify the reviewed owners,
  required dependencies and source placement through Habitat. A direct
  `habitat:check` target or a partial Nx run does not prove that coverage. See
  `docs/projects/habitat-harness/taxonomy.md` before changing `kind:*` tags or
  boundary constraints.
- For unfamiliar structure, inspect `habitat.toml`, run `bun habitat resolve`,
  and inspect the owning Nx project's inferred `check:policy` target. The
  installed CLI owns supported generators; inspect their dry runs before
  adopting a new blueprint. After
  authoring a qualified local rule, run its focused Habitat target plus the
  nearest package-local checks.
- Use package scripts (`bun run --cwd <path> <script>`) for leaf-local debugging
  when dependency freshness is already established. Use root Nx-orchestrated
  scripts for proof.
- Route Civ7 capabilities through the accepted realization model in
  `docs/projects/civ7-capability-realization/`: resource contracts own
  provider-neutral external capability, providers own concrete acquisition and
  release, services own semantic policy and operations, plugins own caller
  projection, and apps own selection, binding, mounting, and process lifetime.
  `services/civ7-controller` owns typed native operations executed inside Civ7
  and runs in the Controller mod alongside the draft map registration. The
  daemon changes only the draft script on Play. Host apps bind the public
  client through selected Tuner access without regenerating operation bodies.
  `services/civ7-play` owns actor-facing gameplay over that public client. Raw
  JavaScript is an explicit app-owned diagnostic escape hatch only.
  `packages/civ7-direct-control`, `services/civ7-control`, aggregate facades,
  private contract picking, service routers exposed over the wire, and
  service-owned resource acquisition have no destination shape.
- Global `dev:orpc`, `dev:effect-orpc`, `dev:effect-ts`, `dev:inngest`, and
  `dev:effect-inngest` skills own generic vendor guidance. Repo-local skills may
  add Civ7 product and boundary law only; they must not freeze or copy vendor
  syntax. Claims about the installed prerelease tuple require exact installed
  declarations, source, or discriminating fixtures.

## Civ7 Resources

- Official game resources are maintained as a git submodule at `.civ7/outputs/resources` (published at `mateicanavra/civ7-official-resources`).
- One-time + recurring workflow: see `docs/process/resources-submodule.md`.

## Effect Source

- Target Effect 4 only. Before v1, preserve required product behavior, not
  legacy implementation compatibility. Do not add Effect 3 adapters or test
  matrices.

- `.repos/effect` is a source-only reference submodule; the Effect skill is
  supplied globally by RAWR HQ and must not be copied into Civ7.
- Initialize it only for exact source-level vendor work, then verify with
  `bun run effect:init` and `bun run effect:status`; see
  `docs/process/effect-source-submodule.md`.

## Domain Routers

- Find a [Civ 7 skill by request](.agents/skills/README.md). Open its
  `SKILL.md` directly if the host catalog does not list it.
- Atlas and Studio React design, state, client boundaries and browser verification:
  [Bulletproof React](.agents/skills/bulletproof-react/SKILL.md).
- MapGen / Swooper Physics definition: `packages/swooper-physics/AGENTS.md`;
  shared game program and file plans: `packages/map-realization/README.md`;
  standalone maps and mixed packs: `apps/map-releases/AGENTS.md`. The Civ 7 daemon
  installs temporary drafts under Civ 7 Operations. Canonical docs:
  `docs/system/mods/map-releases.md`, `docs/system/mods/swooper-maps/` and
  `docs/system/libs/mapgen/`.
- Platform realization and migration authority:
  `docs/projects/civ7-capability-realization/`. MapGen-internal normalization
  evidence remains in
  `docs/projects/engine-refactor-v1/architecture-normalization-packet.md`;
  `openspec/changes/README.md` owns the downstream change train.
- CLI and projections: `apps/cli/AGENTS.md`, `plugins/cli/topics/*/AGENTS.md`,
  the nearest `plugins/**/AGENTS.md`, and `docs/system/cli/`.
- SDK: `packages/sdk/AGENTS.md`, `docs/system/sdk/`.

## Repo Policy

- Open PRs against `origin`; details in `docs/process/CONTRIBUTING.md`.
- Active work lives under `docs/projects/`.
