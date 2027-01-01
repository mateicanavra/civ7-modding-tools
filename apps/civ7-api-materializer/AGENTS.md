# Civ7 API Materializer

For a [game call or declaration](../../packages/civ7-game-api/README.md),
start with the pinned snapshot. The [offline checks](../../packages/civ7-game-api/README.md#check-the-generated-api-offline)
need no game installation. For a patch comparison or an authorized
refresh, follow the [installed build instructions](../../docs/process/resources-submodule.md#compare-or-refresh-an-installed-build).

This app generates the Game API from the snapshot. During a refresh it
stages the admitted `Base` and `DLC` files from an identified installation,
records provenance and replaces the snapshot and API together after validation.

- Keep filesystem, process, installation discovery, and replacement effects in
  this app.
- Keep the extraction profile explicit and fail closed. Source maps are
  evidence and must not be discarded.
- Do not author Civ7 API declarations here by hand. Projection code may only
  emit facts derived from the admitted snapshot or a separately identified
  runtime capture.
- `packages/civ7-game-api` is the generated authority; this app is never imported by
  in-engine code.
