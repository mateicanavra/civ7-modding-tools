# Roadmap

**Make it easy to try a map, understand the result and change it.** An
author should be able to reroll a world, inspect a promising valley,
adjust the recipe settings and try that draft in Civilization VII.
A reader should be able to follow the explanation without installing
the game or opening Studio.

See [Product](PRODUCT.md) for current behavior. The priorities below
describe what a reliable experience should look like.

```mermaid
flowchart TB
    A["Edit or reroll the draft"] --> B["Run the preview"]
    B --> C["Inspect layers and inputs"]
    C --> A
    A --> D["Start this draft in Civ VII"]
    C --> D
    D --> E["Inspect the actual turn"]
    E --> A
    C --> F["Explain the result in Atlas"]
    E --> F
    classDef studio fill:#155942,color:#fff,stroke:#57c999
    classDef study fill:#234f82,color:#fff,stroke:#83b8f4
    classDef game fill:#754810,color:#fff,stroke:#edbd6c
    class A,B,C studio
    class F study
    class D,E game
```

## Reach the first map

From a [fresh checkout](../README.md), follow the setup instructions
through CLI help and one rendered Studio preview. Neither should require
a running game or a separately started service. Local Studio starts its own
service. The standalone page can preview a draft entirely in the browser. A missing
resource snapshot should point to the command that initializes it.
For a change to an existing map, start with the [authoring guides](../.agents/skills/README.md)
before creating a new recipe.

## Explore the draft in Studio

The draft is the experiment. **Re-roll** changes its map seed. An author
can also [type either seed](../apps/mapgen-studio/README.md#choose-the-two-seeds).
There is no second version to adopt. Previewing does not save, deploy or
start a game.

- **Which map am I looking at?** Show when the visible result no longer
  represents the draft. With Auto-run off, a change to the number of plates
  matters even when neither seed changes. A failed or canceled run is not
  a finished preview. Let the author edit and run again.
- **Why did the openings change?** Check the config, both seeds, map size,
  setup and ordered roster before interpreting the result. The
  [start grid](system/libs/mapgen/how-to/diagnose-with-viz-dumps.md#did-the-starting-positions-change)
  identifies seats. Swapping two players can change their assignments
  without moving a marker.
- **What will Play use?** The [local session](../apps/mapgen-studio/README.md#local-draft-session)
  submits the current draft, not an earlier preview. A stale preview is
  useful information, not a reason to block Play.

## Inspect the game

Keep the three questions separate: what did Studio send, what settings
does Civ report, and [which world loaded](projects/civ7-capability-realization/native-execution.md#which-launch-produced-this-map)?
A native [Restart](projects/civ7-capability-realization/native-execution.md#the-local-authoring-loop)
can reuse an earlier script. If Studio loses a Play reply, [check the original
attempt](../apps/mapgen-studio/README.md#recover-a-play-request) instead of sending it again. A matching seed or a new turn alone
cannot identify the world. That limit need not stop an author from trying
a draft and returning to edit it.

## Explain the result in Atlas

Write a [book](../apps/civ7-atlas/README.md) in Markdown. Use a diagram,
a map or a game photo where it answers a question. Keep chapters readable
without a worker. A linked study can let readers try a seed on a phone or
desktop. Back should return to the illustration they opened, even if the
same image appears twice.

A study should say which details came from a generated model and which
were observed in the game. For instance, a water connection on a map
does not by itself establish that a unit can cross it. Authors can
publish findings without a Studio integration or a live game connection.

## Gameplay is a separate decision

Use the [CLI inventory](../apps/cli/test/pre-migration.json) to find the
need behind an old command, not as a porting list. Verified unit arrival
and a clean capture with camera restoration remain separate study needs.
Pursue each when a study needs it. Keep [turn readiness, automatic play
and ordinary turn completion](system/cli/OPERATIONS.md#game-commands)
distinct. A future [production choice](projects/civ7-live-play-support/topics/production-build-placement.md#live-proof)
does not gate map authoring.
