# Roadmap

**Help a map author choose a better revision.** Can I keep this valley,
try a change, see what happened to the other starts and play the version
I prefer? The [current product](PRODUCT.md) can generate and playtest a
draft. Reconstructing an earlier experiment still falls to the author.

These are proposed outcomes, not release commitments. See the
[system responsibilities](projects/civ7-capability-realization/habitat-architecture.md#system-who-decides)
for the boundaries each workflow crosses.

```mermaid
flowchart TB
    A["Keep a finished preview"] --> B["Compare a change at the same hex"]
    A --> C["Explore seeds without editing"]
    B --> D["Choose a revision"]
    C --> D
    D --> E["Try it in Civ VII"]
    D --> F["Test it across seeds"]
    E --> G["Inspect and revise"]
    F --> G
    G --> A
    F --> H["Share a study in Atlas"]
    classDef studio fill:#155942,color:#fff,stroke:#57c999
    classDef study fill:#234f82,color:#fff,stroke:#83b8f4
    classDef game fill:#754810,color:#fff,stroke:#edbd6c
    class A,B,C,D,G studio
    class F,H study
    class E game
```

## First: keep one preview

Pin a completed desktop Studio preview, change one input and compare the
same place. Keep the original inputs, final layers and limitations together.
A failed or canceled run must not replace the pin. Going back must leave
the newer edit, saved map and any game request untouched. This should
work offline without a history service.

- **What changed?** Compare the same layer and hex on compatible maps.
  Show which inputs differ: recipe build, config, both seeds, size,
  ordered players and setup options. If an input is missing, do not
  claim only one thing changed.
- **Who moved?** The [start grid](system/libs/mapgen/how-to/diagnose-with-viz-dumps.md#did-the-starting-positions-change)
  encodes seats. A roster swap can exchange two players' starts without
  moving any markers. Count each assignment once. Studio can use its
  existing layers without waiting for the CLI to support more formats.
- **Can I get back to A?** Hold both seeds fixed, vary river density and
  revisit the original valley. Recover the original river class and
  projected mask, then return to the changed draft without rerunning the
  game. A map export alone does not preserve the experiment.

## Next: explore without changing the draft

Use the same worker and map view with fewer controls. Try a specified or
random map seed while holding the game seed and setup fixed. Vary the
game seed separately to examine different openings. Only **Use in editor**
should change the draft. Back, a failed generation or a late result should
not do so. The existing Re-roll edits the draft and is not a substitute.

A submitted Start is another source of inputs. Let the author preview
what they submitted without resending it. Label a reconstruction made
with today's build separately from the original preview. To take an
experiment to another tool, include those inputs without any credentials
or permission to launch a game. Keep map config export useful on its own.

## Work that can proceed independently

**Does the improvement hold across seeds?** MapGen and Map Studies can
compare existing runs. For example, a single coastal tile across a map's
wrap boundary can join two regions while the total area of ocean stays
constant. Find the connection and measure how it affects starting areas.
Modeled connectivity does not prove unit passage. Share selected results
in [Atlas](../apps/civ7-atlas/README.md) with enough context to read the
plates without running the experiment.

**What did Civ generate?** Map Operations, MapGen and Live Control can
compare the submitted script, the settings Civ reports and the generation
record after [Restart](projects/civ7-capability-realization/native-execution.md#the-local-authoring-loop).
Withhold the match if more than one generation fits. Separately, qualify a
visible plot through Controller and Play: distinguish no river, a minor
river and a navigable river. Never read hidden tiles for this comparison
or turn missing data into "no river".

A claim about [which world loaded](projects/civ7-capability-realization/native-execution.md#which-launch-produced-this-map)
needs the original Start, generation and first live load linked together.
An unrelated reload with the same seeds must not pass. This stronger proof
does not gate offline comparison or an explicitly requested local attempt.

**Can another author ship a recipe?** MapGen, Mod Authoring and Studio
can [preview and package a second recipe](projects/civ7-capability-realization/habitat-architecture.md#map-authoring-contract)
under its own identity without importing Swooper. Compare setup at the
first step. Only then extract shared loader code. A book link, a seed
or a working mod does not register a new recipe in the Studio worker.

## Gameplay is a separate decision

Use the [CLI inventory](../apps/cli/test/pre-migration.json) to find
the need behind an old command, not as a porting list. The two retained
study needs are a verified unit arrival and a clean window capture with
the camera restored. Pursue each when a study needs that evidence.

For player assistance, start with one blocked city. Show legal production
choices, costs and placements for that city. A later write would need to
[verify the queue and the blocker](projects/civ7-live-play-support/topics/production-build-placement.md#live-proof)
after one request. This need not wait on map work, nor should it gate it.
Keep [turn readiness, automatic play and ordinary turn completion](system/cli/OPERATIONS.md#game-commands)
distinct.
