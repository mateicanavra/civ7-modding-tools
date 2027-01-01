<toc>
  <item id="domain-index" title="Domain index"/>
  <item id="trace-a-resource" title="Trace a resource"/>
  <item id="ground-truth-anchors" title="Ground truth anchors"/>
</toc>

# Domains in the Standard recipe

Standard draws its calculations from six domains. A domain owns operations.
A [stage](../STANDARD-RECIPE.md#stage-order-current) decides when to use
them. They do not have to share a name.

## Domain index

| Where does the question start? | Domain |
| --- | --- |
| Plates, boundaries and tectonic history | [Foundation](FOUNDATION.md) |
| Coasts, relief and exposed landforms | [Morphology](MORPHOLOGY.md) |
| Rain, drainage, lakes and rivers | [Hydrology](HYDROLOGY.md) · [Water and relief glossary](water-and-relief-glossary.md) |
| Soil, biomes and vegetation | [Ecology](ECOLOGY.md) |
| Resource demand, habitat, sites and support for starts | [Resources](../../../../../../packages/swooper-physics/src/domain/resources/router.ts) |
| Natural wonders, player starts and how the plans reach the game | [Placement](PLACEMENT.md) |

## Trace a resource

A resource missing near a starting position could reflect two different
decisions. Check the [resource plan and adjustment](PLACEMENT.md#key-artifacts)
to see which site the recipe intended. Check [placement](PLACEMENT.md#stage-shape-standard-recipe)
to see when the adapter tried to place it. For the game's static rules,
look up [Civ VII map policy](../CIV7-MAP-POLICY.md). A planned site is
not evidence of what the game accepted.

Earlier designs grouped parts of this work under [Gameplay](GAMEPLAY.md)
or [Narrative](NARRATIVE.md). Neither is a seventh domain to register.

## Ground truth anchors

- `collectOperations` in [`packages/swooper-physics/src/recipes/standard/recipe.ts`](../../../../../../packages/swooper-physics/src/recipes/standard/recipe.ts)
- [`packages/swooper-physics/src/domain/resources/router.ts`](../../../../../../packages/swooper-physics/src/domain/resources/router.ts)
- [`packages/swooper-physics/src/domain/placement/router.ts`](../../../../../../packages/swooper-physics/src/domain/placement/router.ts)
