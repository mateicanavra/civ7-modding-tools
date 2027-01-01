# Repo-Local Skills

Start with the outcome. The same task guide serves a person and an agent.
If the host has no skills plugin, open the linked file directly from this
checkout. Use the nearest `AGENTS.md` and the owning source or test to
check behavior before changing it.

## Find the first action

| Request | Start here |
|---|---|
| “Make Earthlike drier” | [Try a Standard setting](../../docs/system/libs/mapgen/tutorials/tune-a-preset-and-knobs.md) on a copy. |
| “Try my rain shadow model in Standard” | [Trace the existing calculation](civ7-mapgen-workstream/SKILL.md#route-the-request) before adding a strategy. |
| “Why is this valley dry?” | [Investigate the map](civ7-mapgen-workstream/SKILL.md#route-the-request). Check the run and the fields at that hex before proposing a change. |
| “Raise the sea on the same Heartlands continent” | [Keep continents in Studio](civ7-ui/SKILL.md#compare-previews) before editing. Pin the preview to measure changes at a hex. |
| “What gets saved while I’m looking at Pinned?” | [Check the draft](civ7-ui/SKILL.md#compare-previews). A pin changes only the view. |
| “Why can’t I see changes after a reroll?” | [Check the pinned preview](civ7-ui/SKILL.md#compare-previews). Different seeds allow a visual comparison on matching grids. |
| “Build a new generator for my rain shadow model” | [Author a recipe](civ7-mapgen-recipe/SKILL.md#build-one-complete-path). Run Windward. |
| “Put two saved maps from different recipes in one mod” | [Build a mixed map pack](civ7-mapgen-workstream/SKILL.md#build-a-mixed-map-pack). Select the files explicitly and keep the standalone releases separate. |
| “Why is my map missing from the installed pack?” | [Check the release and installation](civ7-operational-debugging/references/debugging-workflow.md#a-mod-looks-stale) before deploying anything. |
| “Will my renamed Scout icon ship?” | [Check the SDK output](../../docs/system/sdk/overview.md#check-a-scout-icon-before-installing) before installing. |
| “Is this silver placement call available here?” | [Look up the pinned Game API](../../docs/system/game-api.md) in the caller’s script context. |
| “Why is my Atlas shelf empty?” | [Check the book index](../../apps/civ7-atlas/README.md#add-a-book). The reader ships without books. |
| “Open an Atlas study” or “verify its river density” | [Read the book](../../apps/civ7-atlas/README.md) or [repeat the comparison](../../docs/process/LOCAL-VIEWERS.md#compare-river-density). |
| “Show players the valley with photos and an interactive plate” | [Compose a recipe book](civ7-recipe-book/SKILL.md). Publishing an edition is separate. |
| “Back takes me to the wrong photo” | [Atlas React](civ7-ui/SKILL.md). Check the opened occurrence in the reader. |
| “Did Re-roll use my edit?” or “fix the Studio worker” | [Studio React](civ7-ui/SKILL.md). Check the draft revision and completed browser run. |
| “Run works but Save and Play are missing” or “the CLI can’t find Studio” | [Check the local Studio session](civ7-operational-debugging/references/debugging-workflow.md#find-the-local-studio-session) before changing any installation. |
| “Which add-on do I need to play an unsaved draft?” | [Studio Play setup](civ7-operational-debugging/references/debugging-workflow.md#studio-play-is-unavailable). Enable the Controller. Offline **Run** needs no mods. |
| “Which map did Civ select after Restart? I only have logs.” | [Inspect the latest logged selection](civ7-operational-debugging/references/operational-paths.md#files-and-logs) before attributing a completion to it. |
| “Did Civ load that draft?” or “I lost the reply to Save, Play, autoplay Start or Return to Menu” | [Operational debugging](civ7-operational-debugging/SKILL.md). Recover the original request and check independent evidence. |
| “Can this CLI launch Civ?”, “restart this map” or “quit to desktop” | [Choose the game action](civ7-operational-debugging/references/graceful-exit.md). Use `civ7 game launch --help` for discovery only. |
| “Can I end this turn?” or “Did it already send my end turn?” | [Check readiness](civ7-play-game/SKILL.md#inspect-a-turn). A read can report a previous send. Never repeat it to check. |
| “What should the CLI promise after a failed Save?” | [Product authority](civ7-product-authority/SKILL.md). Identify the actor, outcome and evidence. |
| “Where should the shared map compiler live?” | [Architecture authority](civ7-architecture-authority/SKILL.md). Follow the package and app boundaries. |
| “Does this service need a new module?” or “add a route to this plugin” | [Architecture](civ7-architecture-authority/SKILL.md#services-and-plugins). Compare sibling operations and the caller before adding files. |
| “Which Play methods can the Local API call?” | [Trace the bound client](civ7-architecture-authority/references/service-callers.md#check-the-grant) and the methods it excludes. |
| “Could a lost ticket collection cause a second send?” | [Trace submission and recovery](civ7-architecture-authority/references/service-callers.md#recover-a-lost-reply). |

## When the host offers other skills

Choose [Civ 7 UI](civ7-ui/SKILL.md) for draft state and Atlas navigation.
`dev:bulletproof-react` covers general React boundaries. For a Habitat project,
[match the installed SDK to the owner](civ7-architecture-authority/references/source-map.md#find-the-installed-guidance)
before using a framework example. For a contribution, follow the
[repository workflow](../../docs/process/GRAPHITE.md) even when a global
Graphite skill is available.
