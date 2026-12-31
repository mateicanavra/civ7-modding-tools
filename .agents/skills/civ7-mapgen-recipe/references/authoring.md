# From a landscape question to a graph

## Worked example: which side receives the rain?

Windward raises a ridge and measures the positive difference between each
hex and its upwind neighbour on the same row. The first column must see the
last on a wrapping world. Flip the wind: the slope exposed to air should
change. Elevation must not. It deliberately computes **uplift of the air
over one edge**, not a rain shadow, a water budget or prevailing circulation.

A next experiment might carry a moisture store along each row, precipitate
only available water and refill it over the ocean. Check what happens on a
row with no ocean. Starting each row with a full reservoir at column zero
would create an artificial wet seam. Rotate the inputs, unrotate the
result and compare. This is a useful test before rendering even one tree.

## Build around the cause, not the picture

In a Heartlands-style world, the interesting question is why an opening
has fertile ground, few mineral deposits and several crossing points.
Work back from the opening. Which facts were generated? Which were
proposed? Which are only available in the game?

| Question | Possible representation | What would destroy the evidence? |
| --- | --- | --- |
| What made the rock? | Rock history and compression before erosion | Reconstructing geology from final peaks |
| Where did water go? | Receivers, contributing area and seasonal supply | Guessing direction from a drawn river line |
| Why is this valley fertile? | Deposited material, water and disturbance history | Inferring soil from a biome colour |
| What can trade support? | Overlapping mineral and ecological affinities | Replacing the scores with one winning district |
| Why this opening? | Reachable resources, water and expansion choices | Counting all nearby hexes as reachable |

These are examples, not required stages. A river model can change course
within a basin. A settlement model must read the resulting course, not
the earlier drainage sketch. Name both vintages if both matter. Keep a
record of a failed placement instead of rewriting the upstream field.

## Translate to the SDK

- The [authoring entry](../../../../packages/mapgen-core/src/authoring/index.ts)
  defines the public vocabulary. Use the SDK's setup, plan and execution
  context. In a headless harness, provide a real preset and a fresh adapter.
  Keep the seed, width, height and latitude bounds consistent across all
  consumers. Give stochastic processes independent stable labels.
- An artifact is a fact another step can read. Declare its field types,
  units, cardinality, orientation and missing-value semantics. Publish a
  completed value. Do not silently change an upstream array through an alias.
  Keep within-step scratch buffers private.
- A step declares reads, outputs and permitted effects. A stage groups a
  coherent part of the algorithm and its public controls. A reusable
  operation implements a calculation; strategies let authors choose how
  to compute the same contract. The example needs no operation registry.
  For a real product follow the [domain routers and recipe assembly](../../../../packages/swooper-physics/src/recipes/standard/recipe.ts),
  [manifest](../../../../packages/swooper-physics/src/recipes/standard/contract-manifest.ts)
  and [production scaffolds](../../civ7-mapgen-workstream/assets/recipe-scaffolds.md).
- Config belongs to the authored map. Admit controls whose effects authors
  can predict. Do not infer bounds from a single successful preset. A
  different value of sea level need not create a new recipe.
- Read back declared artifacts or approved diagnostic projections.
  Coordinates, summaries and viewer layers should refer to the same run.
  Keep camera state, filesystem access and mod packaging out of the model.
  Do not require a live game to inspect an independent physical field.
