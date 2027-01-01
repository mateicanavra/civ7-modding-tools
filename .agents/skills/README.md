# Repo-Local Skills

Use the local guides for Civ7 decisions. Check the accepted
[capability model](../../docs/projects/civ7-capability-realization/),
owning source and tests for the behavior in question.

## Find the first action

If the host lists only global skills, open the local file below. For Studio,
use this repository's `bulletproof-react` even if a global skill shares its name.

| Request | Start here |
|---|---|
| “Make Earthlike drier” or “change how Standard turns uplift into rain” | [MapGen workstream](civ7-mapgen-workstream/SKILL.md#route-the-request) distinguishes an existing control from a change to the calculation. |
| “Why is this valley dry?” | [Investigate the map](civ7-mapgen-workstream/SKILL.md#route-the-request). Check the run and the fields at that hex before proposing a change. |
| “Raise the sea on the same Heartlands continent and save it” | [Keep continents in Studio](civ7-mapgen-recipe/SKILL.md#raise-the-sea-in-heartlands) before editing. Pin the preview to measure changes at a hex. |
| “Why can’t I see changes after a reroll?” | [Check the pinned preview](bulletproof-react/SKILL.md#compare-previews). Different seeds allow a visual comparison on matching grids. |
| “Try my own rain shadow model” | [Author a recipe](civ7-mapgen-recipe/SKILL.md#build-one-complete-path). Run Windward. |
| “Put two saved maps from different recipes in one mod” | [Build a mixed map pack](civ7-mapgen-workstream/SKILL.md#build-a-mixed-map-pack). Select the files explicitly and keep the standalone releases separate. |
| “Why is my map missing from the installed pack?” | [Check the release and installation](civ7-operational-debugging/references/debugging-workflow.md#a-mod-looks-stale) before deploying anything. |
| “Show players the valley with photos and an interactive plate” | [Compose a recipe book](civ7-recipe-book/SKILL.md). Publishing an edition is separate. |
| “Back takes me to the wrong photo” | [Atlas React](bulletproof-react/SKILL.md). Check the opened occurrence in the reader. |
| “Did Re-roll use my edit?” or “fix the Studio worker” | [Studio React](bulletproof-react/SKILL.md). Check the draft revision and completed browser run. |
| “Run works but Save and Play are missing” or “the CLI can’t find Studio” | [Check the local Studio session](civ7-operational-debugging/references/debugging-workflow.md#find-the-local-studio-session) before changing any installation. |
| “Which add-on do I need to play an unsaved draft?” | [Studio Play setup](civ7-operational-debugging/references/debugging-workflow.md#studio-play-is-unavailable). Enable the Controller. Offline **Run** needs no mods. |
| “Which map did Civ select after Restart? I only have logs.” | [Inspect the latest logged selection](civ7-operational-debugging/references/operational-paths.md#files-and-logs) before attributing a completion to it. |
| “Did Civ load that draft?” or “I lost the reply to Save, Play, autoplay Start or Return to Menu” | [Operational debugging](civ7-operational-debugging/SKILL.md). Recover the original request and check independent evidence. |
| “Can this CLI launch Civ?”, “restart this map” or “quit to desktop” | [Choose the game action](civ7-operational-debugging/references/graceful-exit.md). Use `civ7 game launch --help` for discovery only. |
| “Can I end this turn?” | [Play](civ7-play-game/SKILL.md). The CLI can check readiness only. |
| “What should the CLI promise after a failed Save?” | [Product authority](civ7-product-authority/SKILL.md). Identify the actor, outcome and evidence. |
| “Where should the shared map compiler live?” | [Architecture authority](civ7-architecture-authority/SKILL.md). Follow the package and app boundaries. |
| “Does this service need a new module?” or “add a route to this plugin” | [Architecture](civ7-architecture-authority/SKILL.md#services-and-plugins). Compare sibling operations and the caller before adding files. |
| “Which Play methods can the Local API call?” | [Trace the bound client](civ7-architecture-authority/references/service-callers.md#check-the-grant) and the methods it excludes. |
| “Could a lost ticket collection cause a second send?” | [Trace submission and recovery](civ7-architecture-authority/references/service-callers.md#recover-a-lost-reply). |

## Global Skills

The following guidance is published by RAWR HQ. Load it from the global
provider under its exact skill name rather than recreating it locally:

- `habitat:workstream-runner`
- `habitat:systematic-workstream`
- `habitat:dual-role-workstream`
- `habitat:workstream-review-loops`
- `habitat:dra-structural-watcher`
- `dev:graphite`
- `dev:orpc`
- `dev:effect-orpc`
- `dev:effect-ts`
- `dev:inngest`
- `dev:effect-inngest`
- `dev:refactor-typescript`

## Operating Rules

- Read the root `AGENTS.md` first, then the closest subtree `AGENTS.md` for files being touched.
- Load the smallest skill set that covers the work.
- Create or retain a local skill only when it contributes Civ7-specific durable authority. Compose global skills for vendor, language, tooling, or Habitat substrate/workstream guidance instead of copying them.
- Keep `SKILL.md` files lean. Put deeper rules in `references/` and copy-forward templates in `assets/`.
- Do not store temporary workstream state in these skills. Use `docs/projects/<project>/...` for project state and phase artifacts.
- Use `openspec/` for implementation change records once a project slice becomes an OpenSpec workstream.
- Fix stale examples and ambiguous routes against the owning source.
