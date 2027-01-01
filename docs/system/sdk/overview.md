# Civ7 mod authoring SDK

Use the workspace copy of `@mateicanavra/civ7-sdk` to build Civilization VII
content mods in Node or Bun. For a separate project, see the
[package README](../../../packages/sdk/README.md) for installation and
TypeScript examples. The SDK is a community library.
See the [modding reference](../../../apps/docs/index.mdx) for the game’s file formats.

## Check a Scout icon before installing

The Playground gives its Scout a local icon. A missing source can disappear
from **both** the manifest and the output directory. Start with the file
the author chose, then follow its name through the build.

1. Open the [Playground build](../../../apps/playground/src/build.ts).
   `unitIcon` takes [unit-icon.png](../../../apps/playground/src/assets/unit-icon.png)
   and names the copy `scout.png`.
   The Scout refers to that name. The final `mod.add` includes **both** `unit`
   and `unitIcon`. A reference alone does not copy the file.
2. From the [prepared repository root](../../process/CONTRIBUTING.md#getting-started),
   run `nx run civ7-playground:check`. This builds the workspace SDK and example,
   then checks the output without installing a mod.
3. Inspect `apps/playground/example-generated-mod/`. Compare the following
   entries with the source you chose. The [Playground test](../../../apps/playground/test/sdk.test.ts)
   checks these relationships automatically.

| Where to look | What to verify |
| --- | --- |
| `imports/scout.png` | Its bytes match `apps/playground/src/assets/unit-icon.png`. |
| `mod-test.modinfo` → `ImportFiles` | Shell and game both list `imports/scout.png` with criterion `always`. |
| `mod-test.modinfo` → `UpdateIcons` | Both list `units/gondor-scout/icons.xml`. Shell uses `always` and game uses `age-antiquity-current`. |
| `units/gondor-scout/icons.xml` | The icon path is `fs://game/mod-test/scout.png`. It uses the mod ID and the copy’s name. |

**If the icon is missing**, check the [source path](../../../apps/playground/src/asset.ts)
and the `mod.add` list first. [ImportFileBuilder](../../../packages/sdk/src/builders/ImportFileBuilder.ts)
returns an empty list for a missing source. The Playground checks that each
required input is a file before `Mod.build` can clear the old output.

**If the copy exists**, check the two actions and the XML path independently.
After a rename, an old path can still point to the wrong icon. Update the
source declaration and the test’s expected name, then rebuild. A passing check
establishes what the mod ships. Installation and in-game display need separate
evidence. For game-provided `blp:` icons, see [Dacia](../mods/dacia.md#content-selection).

## From authoring to files

**Build into a dedicated output directory.** By default,
`Mod.build(dist = "./dist", clear = true)` recursively clears the destination
before collecting files. It writes the manifest first, then the payloads,
and returns synchronously. There is no transaction. An exception can leave
a partial directory. Passing `false` skips cleanup and can leave stale files.

```mermaid
flowchart TD
    Author["Author selects builders and assets"] --> Add["Mod.add registers builders"]
    Author --> Direct["Mod.addFiles registers files"]
    Add --> Plan["Builder.build returns files"]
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
known properties and invokes the builder's `migrate()`. Constructor options
vary by builder. For example, `UnitBuilder` takes
`unit: { unitType: "UNIT_CUSTOM_SCOUT" }`.

Register each selected builder with `Mod.add` and direct files with
`Mod.addFiles`. For example, [Dacia’s assembly](../../../apps/dacia-civ-mod/src/mod.ts)
collects imports and abilities separately from the units that use them.

## What the loader sees

- A file's action groups determine **where and when** it loads. Its actions
  determine **how** the loader interprets it. A direct file with no action
  group can be written without being registered. Keep file paths relative
  to the mod in the manifest. Use directories such as `/units/` in the SDK because
  its writers concatenate the destination, directory and filename.
- `ImportFileBuilder` reads the input path from `content`. An import with an
  age bundle defaults to `ImportFiles` in shell and game with the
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

For maps, [map realization](../../../packages/map-realization/README.md) compiles
each recipe’s game program and plans the files for selected configurations.
The [map release app](../mods/map-releases.md) chooses the members, stages
the files and handles installation.

See [Testing the SDK](testing.md) for the packed consumer checks, the
[manifest example](../../../apps/docs/official/guides/modinfo-files-overview.mdx)
for a complete file and the [loader format](../../../apps/docs/official/guides/modinfo-files-structure.mdx)
for mod identities and dependencies.
