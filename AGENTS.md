# Working on Civ7 Modding Tools

Start with the [result the player wants](docs/PRODUCT.md). Follow the
[README](README.md) for a first run. The [task guides](.agents/skills/README.md)
cover both using and changing the tools. Before changing what a caller
can promise, [trace the outcome](.agents/skills/civ7-product-authority/SKILL.md#trace-the-outcome)
to the project that decides it.

## Find the owner

Read this file, then the `AGENTS.md` files on the path to the change.
A deeper guide refines the rules here. For each affected project:

1. Check `git status --short --branch`. Keep unrelated changes intact.
   [Select the pinned Node and Bun](docs/process/CONTRIBUTING.md#prerequisites)
   in the shell used for setup, Nx and Git hooks, including Node launched by Bun.
2. Use `nx show projects` and `nx show project <name> --json` for project
   roots, dependencies and checks. After [setup](docs/process/CONTRIBUTING.md#getting-started),
   `bunx --no-install nx` works without a global Nx. Use the local guides
   below for ownership. Check actual exports, registration and tests for
   what a caller can use.
3. Follow the change to a caller. For example, if an edited map looks
   wrong, check which preview finished before changing the recipe. If only
   the game differs, check which script ran before tuning the model.

| What needs to change? | Start here |
| --- | --- |
| A map calculation, recipe, configuration or reusable SDK | [Packages](packages/AGENTS.md) |
| Studio controls, Atlas navigation, CLI commands or Local API routes | [Plugins](plugins/AGENTS.md) |
| An empty Atlas shelf or a missing book | [Add a book](apps/civ7-atlas/README.md#add-a-book) |
| A player decision, native game call or shared write | [Services](services/AGENTS.md) |
| File reads, Tuner access or window capture | [Resources and providers](resources/AGENTS.md) |
| What starts, gets connected, builds or installs | [Applications](apps/AGENTS.md) |
| A manual, example, runbook or historical note | [Documentation](docs/AGENTS.md) |

[System](docs/SYSTEM.md) connects these responsibilities. Use local
[skills by request](.agents/skills/README.md) even if the host catalog
omits them: open the relevant `SKILL.md` directly. Keep Civ-specific
decisions here. Use the [installed Habitat guides](.agents/skills/civ7-architecture-authority/references/source-map.md#find-the-installed-guidance)
for project structure and shared skills for general tools. Check the actual
version's declarations or a focused test when behavior can differ.

On resumption, at handoff and before taking the next goal, read [Working with standing stewards](docs/process/STEWARDS.md#working-with-standing-stewards).

## Make and verify a change

- Change the owner, its tests and the guide people use together.
  Follow [documentation conventions](docs/DOCS.md).
  Keep machine identities, local paths, credentials and receipts out of Git.
  Regenerate locks, derived source and build outputs with their tools.
- Use Effect 4. Preserve required behavior, not old Effect 3 compatibility.
  Use the [pinned game data](docs/process/resources-submodule.md) for a build.
  The optional [Effect source](docs/process/effect-source-submodule.md) is
  for source-level investigation only. Initialization is not a refresh,
  publication, deployment or permission to operate a game.
- Use `nx run <project>:<target>` for focused work. Put tasks sharing outputs
  in [one graph](docs/system/TESTING.md#one-graph-per-output-namespace).
- For project shape, inspect `habitat.toml`, `bun habitat resolve`, generator
  previews and the owner's `check:policy` and `check:boundaries`. The pinned
  Habitat CLI supplies shared blueprints. Follow [local authority](.habitat/AUTHORITY.md)
  for Civ rules and post-initialization hook removal. Check the
  [project taxonomy](docs/projects/habitat-harness/taxonomy.md) before
  changing tags or import boundaries.
- [Choose checks](docs/system/TESTING.md#choose-a-check) that would catch
  the wrong result. Use root Bun scripts for repository-wide work.
  `bun run check` runs before push. `bun run ci` also selects build and
  test. Both check workspace ownership and required dependencies. A focused
  project or Habitat check does not establish that coverage.

## Workflow (Graphite + Linear)

Use [Graphite](docs/process/GRAPHITE.md) for reviewable branches targeting
`origin`, base first. Start independent work in independent checkouts.
Keep the primary checkout on `main` when sharing it.

Use the [shared checkout procedure](docs/process/GRAPHITE.md#first-pull-request)
when working alongside others. Follow any configured worktree location.
Keep host-specific aliases and drive layouts in local configuration, not
in this repository. [Retire finished checkouts](docs/process/GRAPHITE.md#merging-and-cleanup)
once the changes have landed and the evidence is preserved.

[Linear](docs/process/LINEAR.md) tracks outcomes, status and dependencies.
Keep progress in fields or comments. Link a project record for time-bound
work or an owning guide for lasting behavior instead of copying either.

## Project memory (Fluree)

No Fluree installation is needed to use the tools or contribute. Start
with the [decision record](docs/system/ADR.md) and the owning guide.
When Fluree is available, use the primary checkout's workspace from every
worktree. Recall by topic before substantial work. Record decisions with
rationale, facts with evidence and constraints with severity. Update
superseded entries. Keep private details and personal preferences out of
repository memory.

```sh
primary=$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")
cfg="$primary/.fluree/config.toml"
fluree --config "$cfg" memory recall "controller tuner" --limit 5
fluree --config "$cfg" memory add --scope repo --kind decision --text "..." --rationale "..." --refs "..." --tags "..."
```

For a fresh clone with Fluree, initialize once in the primary checkout
with `fluree init` if the config is missing. Never initialize per worktree.
Coordinate writers and review the full `.fluree-memory/` TTL diff before
committing a snapshot from the primary. The `.fluree/` index is derived.
Keep historical [decision links](docs/system/ADR.md) intact.
