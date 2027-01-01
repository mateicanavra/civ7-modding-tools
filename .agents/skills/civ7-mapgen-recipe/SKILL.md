---
name: civ7-mapgen-recipe
description: |
  Use in Civ7 for "author a new map recipe", "build a world generator", "prototype a recipe with MapGen Core", "try my own rain shadow model", "raise the sea on the same Heartlands continent in Studio", "pin a candidate for a study", "make this procedural across seeds" or "take a headless recipe to a playable map". Use civ7-mapgen-workstream for Standard presets, investigations and strategy changes. Use civ7-recipe-book for an illustrated guide.
---

# Author a MapGen recipe

Start from a place a player could recognize. Decide what should produce it
and what a different seed should change. The first working example should
answer one question about a landscape.

## Choose the change

| Intent | Where to work |
| --- | --- |
| A drier Earthlike, a different Standard landmask strategy or an unexplained valley | [Change or investigate Standard](../civ7-mapgen-workstream/SKILL.md#route-the-request). |
| Assemble saved maps from existing recipes | [Select a map pack](../civ7-mapgen-workstream/SKILL.md#build-a-mixed-map-pack). |
| A new generator where drainage and erosion co-evolve in place of Standard’s stage sequence | Define the shared state and its first producer and consumer. Continue here. |
| Inspect a flooded coast and save a rerollable map | [Raise the sea in Heartlands](#raise-the-sea-in-heartlands). |
| Replay a numbered Heartlands candidate on one setup | [Pin it for a study](references/verification.md#hold-the-continent-fixed). Studio and playable maps reject numbered study pins. |
| Explain a documented result to readers | [Compose a recipe book](../civ7-recipe-book/SKILL.md). |

An algorithm can be pure, portable and used in three hosts without becoming
part of the SDK. Keep the product's rules with its definition. Read
[MapGen Core](../../../packages/mapgen-core/AGENTS.md) and the instructions
for the definition you are changing.
If ownership itself is changing, use
[civ7-architecture-authority](../civ7-architecture-authority/SKILL.md) first.

## Raise the sea in Heartlands

1. Keep your current setup and both seeds. In **Config**, turn on
   **Keep continents** at the original **Sea datum**, then **Run**.
   If you already raised the sea, turn the switch off, restore the
   original datum and turn it back on before running.
2. In **Explore**, choose **Pin preview** to keep this finished run as
   a reference. Raise only **Sea datum** and **Run** again.
3. With **Show changes** on, choose **Land and water** under **Compare field**.
   Select a hex and switch between **Pinned** and **Draft**. The markers
   show changes from pin to draft on either map. Choose **River channels**
   to check the river class.

Try the [coastline example](../../../docs/projects/civ7-capability-realization/controlled-geography.md#inspect-a-coastline-in-studio)
with **Orison / Heartlands** defaults, **Large**, map seed `-315697329`.
Raise the sea from `0.38` to `0.60` with **Held at 0.38**. Expect 204
land/water changes. Hex `71:43` shows **Land → Water** and
**Minor river → No river**. With **Keep continents** off (`"auto"`), the same hex floods
but Explore warns **Continental candidate changed**. Ranking at `0.60`
switches continents and 2,059 hexes change land status.

**File → Export…** downloads the map. **Keep continents** saves the ranking
datum in `config.anchor` (here, `{ "referenceSea": 0.38 }`). **Re-roll**
ranks a new seed’s continents at that datum and applies the edited sea level.
[Preview pins](../bulletproof-react/SKILL.md#compare-previews) stay in memory.
Record setup and seeds separately to reproduce the preview.

For an authorized local install, [Save & Deploy As…](../../../apps/mapgen-studio/README.md#save-a-map)
under a distinct name. To ship in a pack, [select the project map](../civ7-mapgen-workstream/SKILL.md#build-a-mixed-map-pack)
by recipe and saved ID.

## Build one complete path

1. **Pick one contrast.** A wet side and a dry side of one range, or two
   viable openings on the same river. Predict one change, one invariant and
   one plausible failure. [Look up existing primitives](references/authoring.md#find-the-primitive)
   and decide what stays fixed. Use the [design sheet](assets/experiment.md)
   for comparisons and handoffs.
2. **Run Windward.** The [recipe](../../../packages/mapgen-catalog/test/fixtures/windward.ts)
   raises two ridges and carries moisture inland. The
   [experiment](assets/windward.mjs.template) adds that definition to a
   test catalog and reverses the wind over the same terrain.
   [Prepare the workspace](../../../docs/process/CONTRIBUTING.md#getting-started)
   including pinned resources. From the root, build the public dependencies.
   No game or installation is needed.

   ```sh
   nx run-many -p mapgen-core mapgen-config civ7-map-policy civ7-adapter -t build
   bun --cwd packages/mapgen-catalog - < .agents/skills/civ7-mapgen-recipe/assets/windward.mjs.template
   ```

   On seed 0, read the two rain indices on row 30. The wetter side should
   switch from x=12 to x=36. Check the entire elevation grid and match
   the rain layer and proposed plots to the model field.

3. **Substitute your model.** Start with a field another step needs.
   [Declare its producer and consumers](references/authoring.md#build-the-graph)
   and inspect the result before tuning it. When extending Standard, use
   its [production scaffolds](../civ7-mapgen-workstream/assets/recipe-scaffolds.md).
4. **Try to disprove it.** Compare paired worlds, boundaries and unused
   seeds. Check the same spatial feature and a player-facing consequence.
   Use [the evidence guide](references/verification.md) to separate
   computation, display, installation and actual game behavior.
5. **Deliver what was requested.** For a model, return the reproducible
   run and limits. For a playable product, [declare the map and its effects](references/authoring.md#declare-the-map)
   and follow the release path. A request for a book is a separate publication decision.
   Keep enough of the experiment to make that later step possible.
