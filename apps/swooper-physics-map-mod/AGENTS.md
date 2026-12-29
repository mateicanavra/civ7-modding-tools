# Swooper Physics Civ7 release app

This guide covers `apps/swooper-physics-map-mod/**`.

## Ownership

- Build the stable `swooper-maps` catalog, stage and install it, and verify the
  shipped files against the Civ7 loader. Keep live proof separate from builds.
- Read the catalog through the public `@swooper/swooper-physics/authoring`
  entrypoint. For a saved deployment, check the selected file against its
  saved SHA-256 and overlay only that revision. Preserve the `standard` recipe.
- Pass validated configs to `buildSwooperCatalogModFilePlan` from the built
  `@swooper/map-realization` package. That package owns script compilation and
  mod rendering. The daemon produces request-local Run mods independently.
  Parity tests can read a supplied Run manifest as evidence.

## Generated output

- `nx run swooper-physics-mod:build` stages the release under `dist/mod/`
  with its inventory at `dist/mod.json`.
- Studio stages a separate tree under `dist/studio-deploy/` with its inventory
  at `dist/studio-deploy.json`. An unselected build is for inspection only.
- Keep generated files out of the authored tree.

See [ADR-016 and ADR-019](../../docs/system/ADR.md) and the
[map realization design](../../docs/projects/civ7-capability-realization/habitat-migration-design.md#one-map-program-two-producers).
