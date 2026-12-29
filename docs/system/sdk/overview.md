# Civ7 mod authoring SDK

[`@mateicanavra/civ7-sdk`](../../../packages/sdk/README.md) is a
community-derived TypeScript library for building Civilization VII mods in
Node or Bun. It is not an official game API. Use the package root for both
ES modules and CommonJS. The README contains the examples checked against
the packed package.

**Build into a dedicated output directory.** By default,
`Mod.build(dist = "./dist", clear = true)` recursively clears the destination
before collecting files. It writes the manifest first, then the payloads,
and returns synchronously. There is no transaction. An exception can leave
a partial directory. Passing `false` skips cleanup and can leave stale files.

## From authoring to files

```mermaid
flowchart TD
    Author["Author selects builders and assets"] --> Add["Mod.add: builders"]
    Author --> Direct["Mod.addFiles: files"]
    Add --> Plan["Builder.build: files from nodes or assets"]
    Plan --> Files["Collect nonempty files"]
    Direct --> Files
    Files --> Info["1. Write modinfo with action groups"]
    Info --> Payload["2. Write XML and copy assets"]
    Payload --> Check["Compare registrations and bytes with the intended selection"]
    classDef author fill:#214f80,color:#fff,stroke:#83b9eb
    classDef output fill:#23614c,color:#fff,stroke:#72d3a6
    class Author,Add,Direct author
    class Info,Payload output
```

| Responsibility | Source |
| --- | --- |
| Select builders or direct files, group their registrations and write the mod | [Mod](../../../packages/sdk/src/core/Mod.ts) |
| Translate author inputs into related game rows and files | [Builders](../../../packages/sdk/src/builders/) |
| Represent database records and other XML elements | [Nodes](../../../packages/sdk/src/nodes/) |
| Derive English localization rows and tags | [Localizations](../../../packages/sdk/src/localizations/BaseLocalization.ts) |
| Declare identifiers and shell, game or age conditions | [Constants](../../../packages/sdk/src/constants/ACTION_GROUP_BUNDLE.ts) |
| Serialize XML or copy assets | [Files](../../../packages/sdk/src/files/) |

[BaseBuilder.fill](../../../packages/sdk/src/builders/BaseBuilder.ts) assigns
known properties and invokes the builder's `migrate()`. Use each builder's
constructor options, such as `unit: { unitType: "UNIT_CUSTOM_SCOUT" }`,
rather than assuming that every builder has the same setters.

**Binding is not inclusion.** A builder can refer to another entity without
adding that entity's files to the mod. Register builders with `Mod.add` and
direct files with `Mod.addFiles`. See the [Playground build](../../../apps/playground/src/build.ts)
for a complete example. Check the result against the author's list, not
only against the generated manifest. A missing contribution can be absent
from both the files and the manifest.

## What the loader sees

- A file's action groups determine **where and when** it loads. Its actions
  determine **how** the loader interprets it. A direct file with no action
  group can be written without being registered. Keep file paths relative
  to the mod in the manifest. Use directories such as `/units/` in the SDK:
  its writers concatenate the destination, directory and filename.
- [ImportFileBuilder](../../../packages/sdk/src/builders/ImportFileBuilder.ts)
  reads the input path from `content`. A missing input produces no file.
  Check required assets **before** calling `Mod.build`, as the
  [Playground](../../../apps/playground/src/asset.ts) does. An import with
  an age bundle defaults to `ImportFiles` in shell and game with the
  `always` criterion. The [SQL example](../../../apps/playground/src/examples/import-sql-file.ts)
  instead selects `UpdateText` for shell and current Antiquity.
- A unit's definition and ability bindings share a directory. Each binding
  has a separate file in its `abilities/` subdirectory. Preserve the ID
  of each unit in the actual XML rows, even when names differ only by
  repeated separators.

## Other owners

The SDK's `Mod` writer emits its own manifest with a fixed `base-standard`
dependency. It does not call [`@civ7/mod-format`](../../../packages/civ7-mod-format/src/index.ts).
For new manifest and English text rendering, use that package. It preserves
the supplied dependency and action item order. It rejects a missing
dependency ID or title, a self-dependency or a missing referenced payload.
The release app must compare dependencies with the referenced manifests
and check the completeness of the authored selection.

MapGen Core supplies recipe machinery. Swooper supplies the recipe and
catalog. The [map release app](../mods/swooper-maps/architecture.md)
binds game APIs, bundles map scripts and produces the installable tree.
None of these runtime dependencies belong in the authoring SDK.

See [Testing the SDK](testing.md) for the packed consumer checks and
[the loader format](../../../apps/docs/official/guides/modinfo-files-structure.mdx)
for mod identities and dependencies.

<!-- NOTE FOR AGENTS:
If this overview exceeds ~300 lines or you find yourself adding a major subsystem
(e.g., a new builder family), consider:
1. Splitting that subsystem into its own doc (e.g., `builders.md`)
2. Creating a dedicated `architecture.md` if structural decisions need deep explanation
3. Adding an ADR entry in `docs/system/ADR.md` if trade-offs were evaluated

Keep this overview focused on orientation ("how to work here") rather than deep dives.
-->
