# Swooper Physics

`packages/swooper-physics/**` owns the Swooper map definition, Standard
recipe, domain calculations, map configs, catalog, metrics, visualization
and diagnostics.

## Choose the owner

- To [tune an existing map](../../docs/system/libs/mapgen/tutorials/tune-a-preset-and-knobs.md),
  start with its [config](src/maps/configs/). Check [catalog membership](src/maps/catalog/membership.ts)
  and [shipped sources](src/maps/configs/shipped.ts) for bundled maps.
- For Standard behavior, follow the [recipe](src/recipes/standard/recipe.ts),
  [stage order](src/recipes/standard/contract-manifest.ts) and [domain implementations](src/domain/).
  Shared SDK changes belong in [MapGen Core](../mapgen-core/AGENTS.md).
- Keep the [authoring entry](src/authoring/index.ts) portable and
  [tools](src/tools/) private. Use relative imports within the definition.
  Consumers use only [package exports](package.json).
- [Map realization](../map-realization/README.md) owns the game program
  and file plans. [Map releases](../../apps/map-releases/AGENTS.md) stages
  the shipped catalog. Keep installation out of the definition.
  [Studio](../../apps/mapgen-studio/README.md) previews offline with **Run**.
  The daemon installs the catalog for **Save & Deploy** and updates the
  Controller's temporary draft script for **Play**.

## Verify

Use the [test guide](test/README.md) to choose a focused target, such as
`nx run swooper-physics:test:catalog` for the catalog and public package
proofs. Run `nx run swooper-physics:check` for the full package.

See [MapGen](../../docs/system/libs/mapgen/MAPGEN.md),
[Swooper runtime architecture](../../docs/system/mods/swooper-maps/architecture.md)
and [ADR-016](../../docs/system/ADR.md).
