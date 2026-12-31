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
- `nx run swooper-physics-mod:build:studio-deploy` stages a standalone reference
  under `dist/studio-deploy/` with its inventory at `dist/studio-deploy.json`.
  An unselected build is for inspection only. The standalone `deploy:studio`
  target requires a saved revision and an explicit Mods directory.
- Only `build:studio-map` and `deploy:studio-map` stage the optional first-use
  Studio map. Keep `dist/studio-map/` and its inventory separate. Verify the
  selected catalog and refuse any existing Studio map destination.
- Interactive Save installs independently and leaves the build trees alone.
  The verifier's `--studio-deploy` flag compares one installed script with
  the standalone reference. A match cannot establish which Save ran or
  whether any sibling script matches.
- Keep generated files out of the authored tree.

See [ADR-016 and ADR-019](../../docs/system/ADR.md) and the
[map realization design](../../docs/projects/civ7-capability-realization/habitat-migration-design.md#one-map-program-two-producers).
