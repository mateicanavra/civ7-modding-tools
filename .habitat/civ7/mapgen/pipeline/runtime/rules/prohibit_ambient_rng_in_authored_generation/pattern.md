---
level: error
---
# Prohibit Ambient RNG In Authored Generation

Each rule application selects the authored domains, recipes or model kernels
it owns. Derive randomness from the admitted seed. Only a declared step
engine capability can invoke game generators. Keep the RNG implementation
private to MapGen.

```grit
language js(typescript)

or {
  `$receiver.getRandomNumber($args)`,
  `Math.random`,
  `$receiver.$method($args)` where {
    $method <: r"^(?:generateLakes|designateBiomes|addFeatures|generateSnow|generateResources|generateOfficialResources|generateDiscoveries|generateOfficialDiscoveries|assignStartPositions|chooseStartSectors)$",
    ! $receiver <: `deps.engine`
  },
  import_statement(source=$source) where {
    $source <: r"^[\"']?@civ7/mapgen-core/lib/rng[\"']?$"
  }
}
```

## Matches fixture

```typescript
// @filename: packages/orison-heartlands/src/model/geology.mjs
const noise = Math.random();
const draw = Math.random;

// @filename: packages/swooper-physics/src/domain/example/operation.ts
engine.getRandomNumber(8);
```

## Ignores fixture

```typescript
// @filename: packages/orison-heartlands/src/model/plates.mjs
const draw = stream(setup.mapSeed);

// @filename: packages/swooper-physics/src/recipes/example/stages/map/step.ts
deps.engine.generateLakes();
```
