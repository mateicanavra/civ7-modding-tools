# Change the tools

[Prepare a checkout](process/CONTRIBUTING.md#getting-started) and pick
one result to verify. Running Studio or installing the map pack instead?
Start with [the first map](../README.md#installation-and-setup).

## Find the right project

Use [System](SYSTEM.md) for ownership and [the nearest project guide](../AGENTS.md)
for local conventions. For example, `mapgen-studio` launches the editor.
The web plugin owns what a click does, the recipe owns how a world forms
and Operations owns a shared write. Changing the button and changing the
effect of saving it are different jobs.

| Task | Guide |
| --- | --- |
| Edit Studio controls or its worker | [Browser and integration checks](system/studio/verification.md) |
| Write a map or tune an existing one | [MapGen](system/libs/mapgen/MAPGEN.md) |
| Check a game call without a live installation | [Game API](../packages/civ7-game-api/README.md) |
| Try a draft on a machine with Civ VII | [Controller and local setup](process/CIV-DEVELOPMENT-HOST.md#install-the-controller) |
| Check a claim from a map study | [Local viewers](process/LOCAL-VIEWERS.md) |
| Change a guide or preview a site | [Write and preview a guide](DOCS.md) |
| Use Codex desktop actions | [Local environment and toolbar](process/codex.md) |

## Verify and contribute

1. [Choose a focused check](system/TESTING.md#choose-a-check). A passing
   build does not show that a map rendered or a running game loaded it.
   For editor feedback, see [Effect diagnostics](system/TESTING.md#effect-diagnostics).
2. Update the guide people use and the tests that would catch the wrong
   outcome. Use [Graphite](process/GRAPHITE.md) for a checked change.
   [Contributing](process/CONTRIBUTING.md) covers the workspace and hooks.
3. For shared work, find [the owner](process/STEWARDS.md) and record the
   result in [Linear](process/LINEAR.md). Keep long-term decisions in
   [project memory](../AGENTS.md#project-memory-fluree).

## Maintain source snapshots

Normal setup [checks out the pinned game data](process/resources-submodule.md).
`bun run refresh:data` can replace it from an installed game and change
generated source. Use it only for an intentional update. The optional
[Effect checkout](process/effect-source-submodule.md) is for inspecting
vendor source, not a build input.
