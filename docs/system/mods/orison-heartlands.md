# Orison: Heartlands

Choose **Orison: Heartlands** in Civilization VII to generate a world of
winding rivers, ancient ore belts and distinct homelands. The map runs
with the base game. You can play without Studio, the Controller or any
other map mod. To install Heartlands and the three Swooper maps
as one add-on, use the [Civ VII Map Pack](map-releases.md) instead.

## Build the map

From the root of a [prepared workspace](../../process/CONTRIBUTING.md#getting-started),
build the map. Use `bunx --no-install nx` for the workspace copy of `nx`.

```sh
bunx --no-install nx run map-releases:build-heartlands
```

The build checks every file in `apps/map-releases/dist/heartlands` against
the release plan. It records the destination ID, file paths and SHA-256 digests
beside that directory in `dist/heartlands.json`. Keep the inventory outside the mod.
A manual installation needs all four files directly under one
`orison-heartlands` directory in Mods.

```text
orison-heartlands/
  orison-heartlands.modinfo
  config.xml
  text.xml
  maps/orison-heartlands.js
```

## Install or update Heartlands

Back up any local changes outside Mods. From the
workspace root, run this command to build and install Heartlands in the
[Civ VII Mods directory](map-releases.md#check-the-destination) for your local profile.

```sh
bunx --no-install nx run map-releases:deploy-heartlands
```

To install elsewhere, set `CIV7_MODS_DIR` to the absolute path of your
chosen Mods directory. In a POSIX shell, set it for one command as follows.

```sh
CIV7_MODS_DIR="/absolute/path/to/Mods" bunx --no-install nx run map-releases:deploy-heartlands
```

An empty or relative override stops deployment. The installer checks
the release identity, paths and digests against the staged inventory
before replacing the **entire** `orison-heartlands` folder. The standalone
Heartlands release uses the same ID. Move any second copy outside Mods
before starting the game.

`nx run map-releases:deploy-swooper` follows the same destination rules.
Neither command installs Controller or enables mods in the game.
The workspace task `bun run deploy:mods` deploys both map releases and Dacia
in sequence, not the opt-in pack. Dacia uses its own CLI destination, so use the individual
map commands when testing with `CIV7_MODS_DIR`.

Stop on a build or installation error. See [mod replacement and recovery](../cli/OPERATIONS.md#mod-replacement)
before retrying an interrupted update. To check a particular release,
compare the four installed paths and their bytes against `dist/heartlands`.

## Play and reroll

1. On first install, open Civ VII with the new mod present and enable
   **Orison: Heartlands** under **Additional Content > Add-ons**.
2. Start a **Single Player** game in **Antiquity**. In game setup, select
   **Orison: Heartlands** and **Large**. Leave the map seed random for
   a new world.
3. Use **Restart** to reroll with the selected script. Restart can change
   both seeds. To try a specific pair, enter both in a new game setup.

For automated checks with Controller, use [Start](../cli/OPERATIONS.md#start-an-installed-single-player-map)
from the main menu and [Restart](../cli/OPERATIONS.md#request-one-single-player-restart)
from the active game. These tools are optional; the release loads its
own map script.

To investigate a particular opening, record
the selected script `{orison-heartlands}/maps/orison-heartlands.js`, size,
both seeds and player roster. Check `Logs/Scripting.log` for a fresh
`[MapGen] generation complete` entry matching the map ID and map seed.
Check for script errors and for `lacks a starting location` in
`Logs/GameCore.log` from that attempt, even if the game shows turn one.
Repeat these checks after Restart, using the new attempt's timestamps.

## Try a different climate

The [authored map](../../../packages/orison-heartlands/src/map.ts) reads
the [shipped selection](../../../packages/orison-heartlands/src/maps/configs/orison-heartlands.config.json).
To try a wetter climate, save a copy of that selection outside the config
directory. Replace only its `config` object with the complete contents of
[Monsoon](../../../packages/orison-heartlands/src/presets/monsoon.json).
Keep the ID, recipe and other metadata intact.

Run `nx run map-releases:deploy-heartlands` again to try the increased
tropical moisture and forest recovery. To return to the defaults used by the
regression tests, restore your original selection and run the command again.

## Raise the sea on the same continents

In [Studio](../../../apps/mapgen-studio/README.md#explore-heartlands-offline),
turn on **Keep continents** before changing **Sea datum**. For example,
`"anchor": { "referenceSea": 0.38 }` with `"sea": 0.60` ranks the
continents at 0.38 and raises the water to 0.60. The default
`"anchor": "auto"` ranks at the edited level and can select a different
continent. Both settings let the game reroll. A study pin selects a
candidate for one setup and cannot ship.

To keep the variant as a project map, use [Save & Deploy As…](../../../apps/mapgen-studio/README.md#save-a-map)
in local Studio. This saves and deploys the named map to its recipe’s
mod. To include it in a [mixed pack](map-releases.md#include-a-saved-variant),
select its saved configuration ID with recipe `orison-heartlands` in
`pack.members` and rebuild the pack. Saving a variant leaves the pack
membership unchanged.

See [Controlled geography](../../projects/civ7-capability-realization/controlled-geography.md)
for a repeatable coastline check.
