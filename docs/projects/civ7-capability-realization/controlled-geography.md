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
```

## Check a coastline

Choose Orison / Heartlands, Large and map seed `-315697329`. Run with
the default sea datum of 0.38. Enable **Keep continents** at 0.38,
raise the sea to 0.60 and run again. Candidate 2 remains selected and 204
hexes change between land and water. With automatic ranking, the same
edit switches from candidate 2 to 0 and 2,059 hexes change land status.

See [Heartlands](../../system/mods/orison-heartlands.md) for named saves
and the [fieldbook checks](../../../packages/orison-heartlands/test/semantics/parity.test.ts)
for the underlying observations.
