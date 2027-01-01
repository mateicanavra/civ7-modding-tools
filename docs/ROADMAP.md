# Roadmap

**Make it easy to try a map, understand the result and change it.** An
author should be able to reroll a world, inspect a promising valley,
adjust the recipe settings and try that draft in Civilization VII.
A reader should be able to follow the explanation without installing
the game or opening Studio.

[Product](PRODUCT.md) describes what works now. Use these questions to
evaluate a change. They aren't a schedule of promised features.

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

Can a new player [start a map](../README.md) without a daemon, and a new
author reach a preview without installing Civ? Keep the setup for those
paths distinct. Verify a visible result before asking for extra tools.

## Explore the draft in Studio

Can the author tell what caused a change? A [fixed-seed comparison](../apps/mapgen-studio/README.md#compare-two-heartlands-previews)
should distinguish a changed coast from a different selection of continents.
A [starting-position check](system/libs/mapgen/how-to/diagnose-with-viz-dumps.md#did-the-starting-positions-change)
should distinguish moved locations from players trading seats.

## Inspect the game

Can the author try an edit, inspect the turn and return to Studio without
losing work? Keep the [submitted request, observed game and draft](system/ARCHITECTURE.md#studio-and-map-deployment)
distinct. Better observations should help someone decide what to do next,
not require an exact match to a previous preview before they can play.

## Explain the result in Atlas

Can a reader open a [study](process/LOCAL-VIEWERS.md) on a phone without
running either Studio or Civ? Keep the chapter useful without the
interactive illustration. Distinguish what a model predicts from what a
player observed. A channel on a map, for example, doesn't establish that a
unit can cross it.

## Gameplay is a separate decision

Choose new game controls for the action a player or author needs. The
[old CLI inventory](../apps/cli/test/pre-migration.json) is historical,
not a porting list. [Readiness](system/cli/OPERATIONS.md#check-end-turn-readiness)
is not ordinary turn completion. A path preview isn't verified arrival.
For known limits and the evidence needed to revisit them, see
[deferrals](system/DEFERRALS.md).
