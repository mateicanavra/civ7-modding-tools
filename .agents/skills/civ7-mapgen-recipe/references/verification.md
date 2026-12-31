# Test the world you promised

Start with the lowest-level comparison that can distinguish explanations.
Use [the existing evidence guide](../../civ7-mapgen-workstream/references/facet-verification.md)
for diagnostic and game-facing checks.

## Reproducible experiments

1. Run the same admitted setup twice with fresh state, once after another
   seed. Compare relevant artifacts, not just counts. Exercise seed zero,
   accepted negative values, a wrap boundary and an inconvenient size.
   Reject invalid inputs at the actual admission boundary.
2. Make a controlled change. With wind reversed, require matching ridge
   arrays and changed windward slopes. With different deposition rules,
   compare the same basin and report any change at its outlet.
3. Choose a cohort before tuning. Keep other seeds for confirmation.
   Report failures and denominator; show a bad world and a representative
   world as well as a beautiful one. An average can hide a blocked opening,
   an isolated capital or a dry continent.
4. Check a structural property and a player consequence. Examples:
   downstream neighbours must be adjacent and drain to an allowed sink;
   count reachable fresh-water expansion sites, not all tiles in a radius.
   Run the definition's own checks in addition to the focused experiment.
   For example, see [Swooper's checks](../../../../packages/swooper-physics/AGENTS.md).

## Claim only the layer you reached

| Claim | Evidence | Not enough |
| --- | --- | --- |
| The model runs | Compiled plan, fresh context, expected artifacts, declared effects available | A config that parses |
| A browser can explore it | Same inputs and inspected fields, working layer and hex selection, second seed, failed request recovery | A screenshot or a matching histogram |
| It can be delivered | Realized files, selected map and verified payload identity | Output directory exists |
| It is playable | Authorized launch, intended loaded map, playable turn and observations of the feature | A start request, preview or same seed |

**A second recipe needs its own identity.** The [Swooper build](../../../../packages/swooper-map-realization/README.md)
realizes Standard. Neither a working headless graph nor an Atlas study
registers a recipe in Studio. For a [second product](../../../../docs/projects/civ7-capability-realization/habitat-architecture.md#map-authoring-contract),
check these paths separately:

- **Studio:** Match the [catalog](../../../../plugins/web/app/mapgen-studio/src/recipes/catalog.ts)
  schema, defaults and graph to the [worker's recipe and setup](../../../../plugins/web/app/mapgen-studio/src/browser-runner/recipeRuntime.ts).
  Reject a mismatched graph. Check the actual emitted layer at a known hex
  against the headless field. A successful run can emit no layers at all.
- **Game:** Check the recipe's own release application and first-step inputs.
  Do not route a new product through Standard to make the loader accept it.

If a worker and CLI agree under one headless policy, that is evidence of
repeatability, not two independent tests of the game. Report unsupported
operations. Distinguish proposed sites, accepted placements and a
subsequent native read. For a live run, coordinate the operator first
and follow [operational debugging](../../civ7-operational-debugging/SKILL.md).
Do not launch or change someone's installation merely to complete a book.

For a guide, send the author the admissible subset of the
[experiment record](../assets/experiment.md), along with named locations,
field units and known discrepancies. Hand off the evidence, not private
profiles or raw unreviewed captures.
