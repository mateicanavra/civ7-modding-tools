# Civ7 Modding Tools

Generate a world, inspect its rivers and terrain, then try it in Civilization VII.
[MapGen Studio](apps/mapgen-studio/README.md) runs **Swooper Physics** and
**Orison: Heartlands** in your browser. You can preview maps without the game,
or [install four maps as one add-on](#play-the-map-pack) without opening Studio.

![MapGen Studio showing a river at hex 53:32 in Orison: Heartlands](docs/product/studio-heartlands.png)

## Installation and setup

From a Git checkout, [select Node and Bun](docs/process/CONTRIBUTING.md#prerequisites)
using [`.nvmrc`](.nvmrc) and [`.bun-version`](.bun-version).
Run these commands at the repository root:

```sh
bun install --frozen-lockfile
bun run resources:init
```

The second command fetches the [game data snapshot](docs/process/resources-submodule.md)
used by the build. Run it again if the pinned revision changes.
Choose a task below. Each command builds what it needs.

## Preview a world

```sh
bunx --no-install nx run mapgen-studio:dev --outputStyle=stream
```

Open the printed URL in a desktop browser with WebGL. Leave the terminal open.

1. If you already have a draft, [export it](apps/mapgen-studio/README.md#keep-a-portable-copy).
   In **Recipe**, choose **Orison / Heartlands**. Confirm **Replace draft** if prompted.
2. Set **Size** to **Large** and **Seed** to `-1486618096`. Choose **Run**.
3. When the preview says **Ready**, [explore the map](apps/mapgen-studio/README.md#explore-heartlands-offline).
   With default settings, hex `53:32` has a minor river. Switch to **Woodland**
   to see the same hex with a woodland index of 222/255.

**Re-roll** changes the draft's map seed. Neither Run nor Re-roll installs a mod.
[Export your settings](apps/mapgen-studio/README.md#keep-a-portable-copy),
[try a Standard map](apps/mapgen-studio/README.md#try-a-map) or
[play an unsaved draft in Civ VII](docs/PRODUCT.md#try-an-unsaved-revision-in-civ-vii).

## Play the map pack

This replaces only `civ7-map-pack` in your Civ VII Mods directory.
[Check the destination or customize the pack](docs/system/mods/map-releases.md#check-the-destination)
before installing if you use a different folder or have local edits.

```sh
bunx --no-install nx run map-releases:deploy-pack
```

Start Civ VII, enable **Civ VII Map Pack** in **Additional Content > Add-ons**
and choose a map with that prefix in single-player setup. The pack includes
Heartlands and three Swooper maps. You don't need Controller.
[Heartlands is also available on its own](docs/system/mods/orison-heartlands.md).

## Using the CLI

```sh
bunx --no-install nx run civ7-cli:build
bun apps/cli/bin/run.js --help
```

[Find a command](docs/system/cli/overview.md) or [check a result](docs/system/cli/OPERATIONS.md).

## Go further

- [Explore the authoring workflow](docs/PRODUCT.md) or [read illustrated studies in Atlas](apps/civ7-atlas/README.md).
- [Write a MapGen recipe](docs/system/libs/mapgen/MAPGEN.md) or [build a mod with the SDK](packages/sdk/README.md).
- [Contribute](docs/PROCESS.md), [understand the system](docs/SYSTEM.md) or [choose a check](docs/system/TESTING.md#choose-a-check).

This independent project began as a fork of [izica/civ7-modding-tools](https://github.com/izica/civ7-modding-tools).
