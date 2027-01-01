# Civ VII map releases

This guide covers `apps/map-releases/**`. See the [operator guide](../../docs/system/mods/map-releases.md)
for the release targets and the difference between Studio Save and pack membership.

- Keep the named Swooper and Heartlands releases independently buildable and
  installable. The exact `deploy` target installs those two serially. Adding a
  release must never opt users into its installation.
- Declare pack membership as ordered recipe and project config ID pairs in
  `src/products/releases.ts`. Only read those files, using the recipe host’s
  project directory. Keep file access outside `src/plans` and recipe settings
  in their source projects. Use the public `@civ7/map-realization` renderer.
- Read the Swooper catalog through `@swooper/swooper-physics/authoring`.
  The Studio reference pins its selected file by SHA-256 and overlays just that
  revision. Keep the `standard` recipe and the original install folder.
- Give each producer its own tree and adjacent inventory under `dist/`.
  Use `@civ7/plugin-mods` for staging, selection checks and installation.
  Test with disposable Mods directories. Keep generated output out of source.
- Group tests by the claim they prove: rendered contents in `test/artifact`,
  installation in `test/deployment`, emitted programs and their fixtures in
  `test/runtime`, and opt-in game checks in `test/live`. Adding a recipe does
  not add another test layout.
- Keep Controller registration and Studio Run separate. The daemon updates the
  Controller script. Neither named nor pack installs may replace it. Offline
  checks can consume supplied evidence. Live verification requires separate
  authorization.

See [ADR-016 and ADR-019](../../docs/system/ADR.md) and the
[map realization design](../../docs/projects/civ7-capability-realization/habitat-migration-design.md#one-map-program-two-producers).
