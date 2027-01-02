# Follow a recipe from an idea to a playable map

For the [MapGen Authoring Experience steward](../../.codex/agents/civ7-authoring-experience-steward.toml)
and [peers](STEWARDS.md#authors-and-researchers).
To write a recipe, start with [Windward](../system/libs/mapgen/tutorials/write-a-recipe.md).
To resume stewardship, start with the author's next decision:
**What can they change, how will they know it worked, and what can another
person do with the result?**

## Start where the recipient starts

An author sends a friend the east-wind map. The file works in the author's
experiment. The friend's editor says the recipe is unknown. Both can be right.

| What crossed the boundary? | What the recipient can do | Check before promising more |
| --- | --- | --- |
| A settings file | Select a configuration of a known recipe. | Match the complete file to the recipient's catalog. Seeds and setup are separate. |
| A TypeScript generator | Run it with the dependencies and host it was written for. | Try its public imports from the supported starting environment. Check emitted types as well as execution. |
| A preview or saved run | Inspect the observations it contains. | Match the run, setup, phase, field and units. Missing observations are not zeros. |
| A staged mod | Inspect what the release would deliver. | Match registration, script and settings. Installation, activation and play each need separate evidence. |

[Windward](../../packages/mapgen-catalog/test/fixtures/windward.ts) constructs
an entry for a [local catalog](../../packages/mapgen-catalog/src/factory.ts).
Its two named maps share one generator. Adding the second map needs no new
generator. Conversely, importing either file cannot install Windward into
the [shipped editor](../../packages/mapgen-catalog/src/editor.ts).
Check the [registration points](../system/libs/mapgen/tutorials/write-a-recipe.md#where-the-recipe-runs)
before changing validation. A public export in a workspace is not evidence
of a separately installable package.

```mermaid
flowchart TB
    M["Recipe definition"] --> A["Metadata and presets"]
    M --> E["Executable recipe"]
    A --> V["Editor: choose and edit"]
    V --> F["Complete settings"]
    E --> S["Select settings for a known recipe"]
    F --> S
    S --> C["Core plan for this setup"]
    C --> H["Headless execution"]
    C --> G["Game execution"]
    H --> P["Accepted preview or diagnostic dump"]
    G --> O["Observed game state at a named phase"]
    P --> Q["What should the author change?"]
    O --> Q
    classDef author fill:#204e76,stroke:#8cc5f3,color:#fff
    classDef shared fill:#185d4b,stroke:#8bd2bc,color:#fff
    classDef evidence fill:#713e16,stroke:#ecbd87,color:#fff
    class M,A,E,V,F author
    class S,C shared
    class H,P,G,O evidence
```

Each host compiles for the setup it actually receives. The diagram shows
shared contracts, not a preview sent to the game. The [game program](../../packages/map-realization/README.md)
must be built and loaded before its generation can be observed.

## Make one change that could prove you wrong

1. **Choose a place.** Predict a visible difference, an invariant and a
   plausible false explanation. In Windward, reverse the wind. The wetter
   slope should move; the entire ridge should not. Remove the moisture
   source and the signal should disappear. A mean rainfall cannot tell
   you which slope got wet.
2. **Follow the decision.** Find the [existing primitive](../../.agents/skills/civ7-mapgen-recipe/references/authoring.md#find-the-primitive).
   Trace one authored setting through the resolved plan to the producing
   step and the first consumer that could expose a mistake. A graph shows
   possible effects. Only aligned observations show what changed.
3. **Grow the same example.** When the calculation needs multiple strategies,
   [promote that calculation](../system/libs/mapgen/reference/STAGE-AND-STEP-AUTHORING.md#growing-a-model-into-a-map).
   Keep the ridge step, field contracts and terminal projection. A knob
   changes several operation values once at compilation. Save the authored
   inputs, not the adjusted values plus the adjustment. Try a throwing
   strategy: the run must stop before the host receives a proposal.
4. **Check the real recipient.** Does a new caller need private imports,
   a copied schema, a hard-coded recipe branch or another generation just
   to read a result? Try the supported route first. If the gap remains,
   return a minimal failing consumer. Test the repair against an existing
   recipe and a caller that lacks the optional capability.

The [growth experiment](../../.agents/skills/civ7-mapgen-recipe/references/authoring.md#extend-a-recipe)
checks the compact and staged calculations, the knob against exact rates,
and the actual rain layer and proposed cells. The [consumer tests](../../packages/mapgen-catalog/test/semantics/windward.test.ts)
also challenge operation dispatch and failed projections. These are
different checks. Equivalent numbers alone can hide a bypassed strategy.

## Decide what changed

Try [the same coast in Heartlands](../projects/civ7-capability-realization/controlled-geography.md)
and [a saved-run comparison](../system/libs/mapgen/how-to/diagnose-with-viz-dumps.md#match-a-saved-dump-to-a-preview).
Keep the recipe revision, other settings, both seeds, grid, latitude bounds,
ordered players and effective options fixed for a single-control claim.
Check the recorded continental choice where relevant. Equal seeds do not
prove the same candidate won.

- **Pin preview** retains a completed observation. Switching views must
  not edit the draft, reroll, allocate again or change what gets exported.
- **Keep continents** records a ranking datum in a rerollable Heartlands
  configuration. A [numbered study candidate](../../.agents/skills/civ7-mapgen-recipe/references/verification.md#hold-the-continent-fixed)
  instead belongs to one setup. Neither is a generic requirement for maps.
- **Compare the same place.** If a region splits or merges, count the
  original cells to answer what happened there. Evaluate a regional rule
  on each run's actual regions. If the last eligible deposit site disappears,
  a conditional target can cease to apply while an independent promise of
  supply fails. Report a forecast as a forecast.

Show the author one actionable difference first. Keep the location,
baseline and units available. Offer detail when it changes the next
decision. A different recipe can omit an inspection or expose a different
layer. Do not make its author implement another recipe's UI to participate.

## Who changes what?

| First disputed fact | Who decides | What Authoring Experience brings back |
| --- | --- | --- |
| A knob compiles to the wrong input or a step reads the wrong field. | MapGen | The shortest reproducer and a regression in a real consumer. |
| The SDK works but the author cannot take the example to the next tool. | Authoring Experience with the receiving owner | A supported path, a smaller contract or a precise missing capability. |
| The selected preview is stale or the CLI loses the result. | Studio or CLI | The same edit and the evidence that must survive cancellation or reopen. |
| A claim depends on a game rule or a physical comparison. | Game Knowledge or Map Studies | The applicable source, conditions and limits, separate from the author's promise. |
| A declared product does not reach the game. | Mod Authoring, Delivery, Operations and Live Control at their respective boundaries | The last matching configuration, artifact or observation. Don't retune the recipe to hide a host defect. |
| The supported route works, but nobody can find it. | Documentation and Skills | A verified example and the nearest request that needs a different route. |

For an assigned change, agree on the writer with the affected owner and
carry the author outcome through repair. Return a runnable example, the
counterexample, what still needs another host and the next decision. The
director owns prioritization and integration. Follow [commission and
continuity](STEWARDS.md#commission-and-continuity) before resuming work.
