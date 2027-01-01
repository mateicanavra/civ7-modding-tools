<toc>
  <item id="current-owners" title="Current owners"/>
  <item id="earlier-design" title="Earlier design"/>
  <item id="ground-truth-anchors" title="Ground truth anchors"/>
</toc>

# Gameplay in Standard (legacy router)

## Current owners

There is no Gameplay module in [Standard's domain registry](DOMAINS.md).
Use [Placement](PLACEMENT.md) for natural wonders, player starts and
the call to Civ VII's discovery generator. [Resources](DOMAINS.md#trace-a-resource)
owns how the recipe chooses resource sites and adjusts support near starts.

Looking for a **player action during a game**? Use the
[CLI guide](../../../../cli/overview.md) instead.

## Earlier design

The [Gameplay proposal](../../../../../projects/engine-refactor-v1/resources/workflow/domain-refactor/plans/gameplay/APPENDIX-SCOPE-AND-ABSORPTION.md)
grouped placement and narrative concerns together. It did not transfer
[resource planning](../../../../ADR.md#adr-008-domainresources-owns-resource-planning)
or create a new stage.

## Ground truth anchors

- `packages/swooper-physics/src/recipes/standard/recipe.ts`
- `packages/swooper-physics/src/domain/placement/contract.ts`
- `packages/swooper-physics/src/domain/resources/contract.ts`
