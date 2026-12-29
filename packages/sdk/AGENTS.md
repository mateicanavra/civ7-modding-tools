# Mod authoring SDK

`@mateicanavra/civ7-sdk` is a community-derived build library for Node and
Bun. It owns no Civ7 map-script entrypoint, engine adapter, official runtime
API or Swooper execution surface. Keep those in the deployable applications.

- Start with the [authoring guide](../../docs/system/sdk/overview.md) for
  builder, file and loader responsibilities. The [package README](README.md)
  supplies the examples tested against the public package root.
- A builder's `build()` returns files. Keep generated records, file paths,
  action groups and actions consistent. Test all expected contributions
  against the author's input, not just the generated manifest.
- Use a disposable output directory. `Mod.build` clears it by default,
  writes synchronously and can leave partial output on failure.
- Run `bunx --no-install nx run civ7-sdk:check` from the workspace root.
  See [Testing the SDK](../../docs/system/sdk/testing.md) for loader checks
  and the [Playground examples](../../apps/playground/src/examples/) for
  downstream usage.

The [archived change log](../../docs/_archive/system/libs/civ7-sdk/CHANGELOG.md)
describes historical releases, not the current API.
