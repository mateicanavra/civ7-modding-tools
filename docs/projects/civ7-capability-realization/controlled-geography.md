# Controlled geography in MapGen

To see how a rising sea changes the coast of a particular continent, keep
the seed, grid and continental ranking level fixed. In Heartlands, turn on
**Keep continents** before editing **Sea datum**. This records the ranking
level in the map settings. The new sea level still affects relief, coasts,
drainage and settlement.

## How Heartlands chooses continents

Heartlands ranks up to eight candidates. In automatic mode it ranks them
at the current sea datum. A held datum keeps the ranking level across
edits and rerolls. Each new seed supplies its own candidates. A study pin
selects one candidate for one setup and cannot ship in a playable map.

```mermaid
flowchart LR
  A[Seed and grid] --> B[Generate candidate terranes]
  R[Reference or current sea] --> C[Rank]
  B --> C
  C --> D[Winning terranes]
  S[Current sea] --> E[Project crust]
  D --> E
  E --> F[Landscape and climate]
  P[Physical controls] --> F
  F --> G[Ecology and homelands]
  G --> H[Studio preview]
  G --> I[Game projection]
  H --> J[Compare accepted grids]
```

## Inspect a coastline in Studio

1. Start with **Orison / Heartlands** defaults, **Large** and map seed
   `-315697329`. Turn on **Keep continents** with **Sea datum** at 0.38.
   Choose **Run** and wait for **Ready**.
2. In **Explore**, choose **Pin preview** beside the map name. This keeps
   the completed preview for inspection. The ranking level belongs to the
   editable draft and travels with its saved configuration.
3. Set **Sea datum** to 0.60 and run again. On **Draft**, leave **Show
   changes** on and choose **Land and water** under **Compare field**.
   Of 5,760 hexes, 191 became water and 13 became land.
4. Select hex `71:43` and switch between **Pinned** and **Draft**. Dry land
   with a minor river becomes coast. Select **River channels** to see the
   change from **Minor river** to **No river**. The markers read from pin
   to draft on either map. Turn them off to inspect the underlying terrain.

### What caused the change?

Holding the ranking level keeps candidate 2 for this example. The sea edit
changes 204 land classifications. Turn off **Keep continents** and rerun
at 0.60. Automatic ranking switches from candidate 2 to 0. The 2,059
land changes now include a different continent. To compare the two edits
directly, pin the held result before switching back to automatic ranking.
Subtracting the two counts loses the location and direction of each change.

With the initial defaults, raising only **Forest recovery** from 1 to 1.5
leaves the coastline unchanged. **Vegetation cover** changes on 87 hexes.
The initial overlay follows the first changed field in the recipe’s
optional `layerHints.comparisonOrder`, then other aligned fields by label.
You can select an unchanged field and see zero. Missing evidence cannot
establish a zero count.

### Change the reference

Hover over the map name to see its seed. Pin another finished draft and use
**Pinned preview** to choose by seed and run number. While viewing a pin,
choose **Unpin** to remove it. Studio keeps up to four pins in memory for
the open draft. Reloading or replacing the draft clears them. Switching
references keeps the current draft, camera and selected hex and starts no run.

An edit hides comparisons until a preview finishes. Canceled runs cannot
become references. Different seeds or setups allow a visual comparison
on matching grids. Measurements require the same setup, both seeds, the
same recipe and graph, and aligned observations. **Explore** and **Layers**
have independent layer choices. Without a pin, **Config** can still show
[changes from the previous run](../../../apps/mapgen-studio/README.md#inspect-preview-changes).

See [Heartlands](../../system/mods/orison-heartlands.md) for named saves
and the [fieldbook checks](../../../packages/orison-heartlands/test/semantics/parity.test.ts)
for the underlying observations. Browser previews cannot verify native placements.
