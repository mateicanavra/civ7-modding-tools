# Mod authoring SDK

`@mateicanavra/civ7-sdk` is a community-derived build library for Node and
Bun. For compiled map scripts, start with [map realization](../map-realization/README.md).
For release selection and installation, see [map releases](../../docs/system/mods/map-releases.md).

- Start with the [authoring guide](../../docs/system/sdk/overview.md) for
  builder, file and loader responsibilities. The [package README](README.md)
  supplies examples that must compile against the packed package root.
- A builder's `build()` returns files. Keep generated records, file paths,
  action groups and actions consistent. Compare both the manifest and
  emitted files with the author's intended contributions.
- Use a disposable output directory. `Mod.build` clears it by default,
  writes synchronously and can leave partial output on failure.
- For SDK changes, run `nx run civ7-sdk:check` from the workspace root.
  See [Testing the SDK](../../docs/system/sdk/testing.md) for packed consumers.
  For a required asset, [check the Scout icon](../../docs/system/sdk/overview.md#check-a-scout-icon-before-installing)
  in the [Playground build](../../apps/playground/src/build.ts).

The [archived change log](../../docs/_archive/system/libs/civ7-sdk/CHANGELOG.md)
describes historical releases, not the current API.
