# Civ7 Modding Tools

Play four new maps in Civilization VII, or make your own in **MapGen Studio**.
Run a recipe in a desktop browser, inspect a river down to one hex and
change how the world forms. You can preview without the game and
[play a draft](docs/PRODUCT.md#try-an-unsaved-revision-in-civ-vii) without saving it first.

**[Play the map pack](#play-the-map-pack)** · **[Try Studio](#preview-a-world)** · **[Write a recipe](docs/system/libs/mapgen/tutorials/write-a-recipe.md)**

[![Orison: Heartlands in MapGen Studio. Hex 53:32 has a minor river and a woodland index of 222 out of 255.](docs/product/studio-heartlands.png)](apps/mapgen-studio/README.md#explore-heartlands-offline)

## Installation and setup

Use [Node 26.15.1 and Bun 1.5.0](docs/process/CONTRIBUTING.md#prerequisites).
From a terminal, clone the repository and prepare the checkout:

```sh
git clone https://github.com/mateicanavra/civ7-modding-tools.git
cd civ7-modding-tools
bun install --frozen-lockfile
bun run resources:init
```

`resources:init` checks out [the game data used by the build](docs/process/resources-submodule.md).
It doesn't read or change your installation. Choose either path below.
Each builds what it needs.

## Play the map pack

[Check which Mods folder the game reads](docs/system/mods/map-releases.md#check-the-destination)
before installing. On Windows and Linux the installer can default to a
different folder. Back up any edits inside `civ7-map-pack`: this command
replaces it.

```sh
bunx --no-install nx run map-releases:deploy-pack
```

Start Civ VII and enable **Civ VII Map Pack** in **Additional Content > Add-ons**.
In single-player setup, look for **Civ VII Map Pack**. Try **Orison: Heartlands**
on **Large** in **Antiquity**, or pick one of the three Swooper maps.
You don't need Studio, Controller or a second map mod.

## Preview a world

```sh
bunx --no-install nx run mapgen-studio:dev --outputStyle=stream
```

Leave the terminal open. Visit the printed address in a desktop browser
with WebGL. [Recreate the picture above](apps/mapgen-studio/README.md#explore-heartlands-offline)
or try this experiment on a different seed.

1. [Export any edits first](apps/mapgen-studio/README.md#keep-a-portable-copy).
   Choose **Recipe > Orison / Heartlands** with default settings. Confirm
   **Replace draft** if prompted. Turn off **Auto-run** (the lightning bolt).
2. Set **Size** to **Large**, **Players** to `10` and **Seed** to `-315697329`.
   In **Game setup**, set **Game seed** to `123`.
3. Open **Config**. Choose **Enable Overrides** if locked. At **Sea datum**
   `0.38`, turn on **Keep continents**. Check for **Held at 0.38** and choose **Run**.
4. When the map is **Ready**, choose **Explore > Pin preview**. Change only
   **Sea datum** to `0.60` and run again. Turn on **Show changes** and
   compare **Land and water**.

**204 hexes change.** At `71:43`, land with a minor river becomes coast.
[Compare both views](apps/mapgen-studio/README.md#compare-two-heartlands-previews)
and check **River channels** at the same hex. **Pinned** changes the view, not
the draft. Neither run installs a map. Stop Studio with Ctrl+C in its terminal.

## Where next?

| I want to… | Start here |
| --- | --- |
| Keep a world or try it in the game | [Export, Save or Play](docs/PRODUCT.md) |
| Customize the pack without installing it | [Select a saved variant](docs/system/mods/map-releases.md#include-a-saved-variant) |
| Understand a map | [Try a sample Atlas book](apps/civ7-atlas/README.md#add-a-book) or [inspect a result with the CLI](docs/system/cli/overview.md) |
| Change how a world forms | [Tune Earthlike](docs/system/libs/mapgen/tutorials/tune-a-preset-and-knobs.md) or [use MapGen Core](docs/system/libs/mapgen/MAPGEN.md) |
| Build a different kind of mod | [Check a Scout and its icon](docs/system/sdk/overview.md#check-a-scout-icon-before-installing) |
| Work on the tools | [How the parts fit](docs/SYSTEM.md) · [Contribute](docs/PROCESS.md) · [Find a task by request](.agents/skills/README.md) |

This independent project began as a fork of
[izica/civ7-modding-tools](https://github.com/izica/civ7-modding-tools).
