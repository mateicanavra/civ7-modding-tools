# Civ7 MapGen Adapter — Agent Router

Scope: `packages/civ7-adapter/**`

- Runtime-free shared package for the `EngineAdapter` contract, map metadata,
  deterministic headless simulation, test double, and adapter-owned outcomes.
- Offline hosts create a fresh `createHeadlessAdapter` per run and retain its
  execution evidence. Simulated readback is not native proof. Keep recording,
  overrides and fabricated responses in `MockAdapter` for tests only.
- It does not import Civ7 engine globals, `/base-standard/` modules, generated
  API declarations, host tooling, or a concrete runtime implementation.
- Concrete map adaptation and game script compilation belong to the shared
  game entrypoints in `packages/mapgen-game`. Keep its portable root free of native imports.
- Product consumers import `@civ7/adapter`. Only tests import the recording
  double from `@civ7/adapter/testing`. Keep shared simulation defaults on the
  product entry so loading them never loads the recorder.

Tooling: use `nx run civ7-adapter:build` and `nx run civ7-adapter:check`.

Docs:
- `docs/projects/engine-refactor-v1/architecture-normalization-packet.md` for MapGen / Swooper Maps truth/projection normalization.
- `docs/system/libs/mapgen/MAPGEN.md` and `docs/system/libs/mapgen/policies/TRUTH-VS-PROJECTION.md` for adapter-boundary context.
