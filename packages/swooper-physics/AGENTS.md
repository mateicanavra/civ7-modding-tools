# Swooper Physics Definition - Agent Router

Scope: `packages/swooper-physics/**`

- This Habitat `package@2` project (`kind:mod`) owns the reusable Swooper product definition: its six
  domains, Standard recipe, authored map configs and catalog, metrics,
  visualization authorship, diagnostics, and stable mod identity.
- Keep the public `src/authoring` entry portable. Private `src/tools` commands
  provide declaration compilation and apply file plans. The `test/semantics`
  proofs exercise the exported calculation and check the generated metadata.
- Keep the game program and file plans in `packages/swooper-map-realization`.
  The release app stages the shipped catalog. The daemon installs either
  a stable catalog from current sources (Save) or a separate temporary
  draft (Run). Keep filesystem and installation work out of the definition.
- Keep definition-internal imports relative so the source graph remains
  self-contained under ordinary TypeScript and Nx resolution. Consumers use
  only the finite package exports in `package.json`.
- Verify changes with `nx run swooper-physics:check` and the nearest focused
  `swooper-physics` test or build target.

Canonical authority:
- `docs/system/ADR.md` (ADR-016)
- `docs/projects/engine-refactor-v1/architecture-normalization-packet.md`
- `docs/system/mods/swooper-maps/architecture.md`
- `docs/system/libs/mapgen/MAPGEN.md`
