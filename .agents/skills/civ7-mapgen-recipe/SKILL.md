---
name: civ7-mapgen-recipe
description: |
  Use in Civ7 for "author a new map recipe", "build a world generator", "prototype a recipe with MapGen Core", "turn my landscape model into a recipe", "make this procedural across seeds" or "take a headless recipe to a playable map". For a new generator, not a preset, a defect in an existing map or an illustrated Atlas book.
---

# Author a MapGen recipe

Start from a place a player could recognize. Decide what should produce it
and what a different seed should change. The first working example should
answer one question about a landscape, not merely compile a graph.

## Choose the change

| Intent | Where to work |
| --- | --- |
| Another balance of existing inputs | An authored map using the same recipe, such as a [Standard preset](../../../packages/swooper-physics/src/maps) |
| Diagnose a result or change a strategy in Standard | Trace the first differing field in [the MapGen workstream](../civ7-mapgen-workstream/SKILL.md). |
| A different causal sequence, state, or portable product | A new authored recipe. Continue here. |
| Explain a world, including one you did not implement | [Compose a recipe book](../civ7-recipe-book/SKILL.md) |

An algorithm can be pure, portable and used in three hosts without becoming
part of the SDK. Keep the product's rules with its definition. Read
[MapGen Core](../../../packages/mapgen-core/AGENTS.md) and the instructions
for the definition you are changing. [Swooper](../../../packages/swooper-physics/AGENTS.md)
is the example, not the home of every recipe.
If ownership itself is changing, use
[civ7-architecture-authority](../civ7-architecture-authority/SKILL.md) first.

## Build one complete path

1. **Pick one contrast.** A wet side and a dry side of one range, or two
   viable openings on the same river. Predict one change, one invariant and
   one plausible failure. Use the [design sheet](assets/experiment.md) when
   comparing versions or handing the work on.
2. **Run a thin graph.** The [Windward example](assets/windward.mjs.template)
   passes an elevation field between two steps and tests the response to wind.
   It is a runnable experiment, not a playable map or a production file layout.
   From the [prepared repository root](../../../docs/process/CONTRIBUTING.md#prerequisites),
   build the public dependencies. Run from the definition package so Bun
   resolves those dependencies. The example does not import Standard.

   ```sh
   nx run-many -p mapgen-core civ7-adapter civ7-map-policy -t build
   bun --cwd packages/swooper-physics - < .agents/skills/civ7-mapgen-recipe/assets/windward.mjs.template
   ```

3. **Replace the example with real dependencies.** Define artifacts at
   meaningful handoffs. Derive order from the required inputs. Add a way
   to see the changed field before tuning it. Follow
   [the design guide](references/authoring.md) and use the existing
   [scaffolds](../civ7-mapgen-workstream/assets/recipe-scaffolds.md) for
   production contracts, strategies and registration.
4. **Try to disprove it.** Compare paired worlds, boundaries and unused
   seeds. Check the same spatial feature and a player-facing consequence.
   Use [the evidence guide](references/verification.md) to separate
   computation, display, installation and actual game behavior.
5. **Deliver what was requested.** For a model, return the reproducible
   run and limits. For a playable product, follow the real realization and
   loading path. A request for a book is a separate publication decision.
   Keep enough of the experiment to make that later step possible.
