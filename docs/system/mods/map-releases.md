# Install and customize a map pack

**Civ VII Map Pack** adds four choices to game setup with one mod:
Swooper Earthlike, Swooper Desert Mountains, The Sundered Archipelago
and Orison: Heartlands. It needs the base game, not Studio, Controller
or either standalone release.

## Check the destination

The [installer](../../../packages/plugin-mods/src/index.ts) uses the player's
Mods folder, not the directory containing the game executable.

| Platform | Default destination |
| --- | --- |
| macOS | `~/Library/Application Support/Civilization VII/Mods` |
| Windows | `%USERPROFILE%\Documents\My Games\Sid Meier's Civilization VII\Mods` |
| Other | `~/.local/share/civ7/Mods` |

If your profile is elsewhere, set `CIV7_MODS_DIR` to the absolute path of
the **Mods folder**, not the map pack inside it. Check that the game uses
that path, especially with redirected Documents or a compatibility layer.

## Play a map

1. From a [prepared workspace](../../process/CONTRIBUTING.md#getting-started),
   run `bunx --no-install nx run map-releases:deploy-pack`. This builds the pack, checks
   its inventory and replaces only the `civ7-map-pack` folder in Mods.
   Keep any hand edits outside that folder.
2. Let Civ VII discover the new add-on at startup. Enable **Civ VII Map
   Pack** under **Additional Content > Add-ons**.
3. In single-player setup, choose a map whose name starts with **Civ VII
   Map Pack**. Try **Orison: Heartlands** on Large in Antiquity. Leave
   the seed random for a new world.

The standalone releases can stay installed. A matching map name or
seed does not tell you which add-on ran. For example, the Heartlands
script in this pack is `{civ7-map-pack}/maps/orison-heartlands.js`.
The standalone script starts with `{orison-heartlands}/`. For automation
use [installed Start](../cli/OPERATIONS.md#start-an-installed-single-player-map)
with `--mod-id civ7-map-pack --map-id orison-heartlands`.

## Choose a release

See [build and install commands](../cli/OPERATIONS.md#map-releases) for
all three releases. Each can be built and deployed independently.
Use `bunx --no-install nx` below if `nx` is not on your path.

- To inspect the pack without installing, run `nx run map-releases:build-pack`.
  The complete mod is in `apps/map-releases/dist/pack/`. The adjacent
  `pack.json` records the selected members, paths and file digests. Do
  not ship the inventory inside the mod.
- To check installation outside your game profile, point `CIV7_MODS_DIR`
  at a fresh absolute directory. For example, in a POSIX shell:

  ```sh
  mods=$(mktemp -d) &&
    CIV7_MODS_DIR="$mods" bunx --no-install nx run map-releases:deploy-pack
  ```
- `nx run map-releases:build` builds all three. The aggregate `deploy`
  target installs only Swooper and Heartlands, in sequence. It leaves
  the pack alone. An error on the second installation does not undo
  the first. See [replacement and recovery](../cli/OPERATIONS.md#mod-replacement).

## Include a saved variant

A recipe defines how a world is generated. A project file gives one
playable configuration a name and ID. A pack chooses those files. The
game supplies the seeds and runs only the selected map.

For a Heartlands variant, choose how sea level affects the map before saving.
With `"anchor": "auto"`, the current sea level affects both the choice of
continents and the shoreline. To keep the same continents while raising the
water, turn on **Keep continents** when the sea datum is 0.38, then raise
the datum to 0.60. The saved `config` contains `"anchor": { "referenceSea": 0.38 }`
and `"sea": 0.60`. Each new seed still gets its own continents, chosen at 0.38.
The standalone release and the pack both reject a study pin tied to one seed
and grid.

1. In local Studio, use [Save & Deploy As](../../../apps/mapgen-studio/README.md#save-a-map)
   to create a project file. This deploys to that recipe's own mod, not
   to the pack. A draft or browser download alone is not a project file.
2. In [the release declaration](../../../apps/map-releases/src/products/releases.ts),
   add the recipe and configuration ID to `pack.members`. For example,
   if you saved two variants with these IDs, append:

   ```ts
   { recipe: "standard", configId: "dry-earth-test" },
   { recipe: "orison-heartlands", configId: "higher-sea-test" },
   ```

3. Run `nx run map-releases:build-pack`. Check the members in
   `apps/map-releases/dist/pack.json` and the matching `maps/<id>.js`
   files. Run `nx run map-releases:deploy-pack` when ready to replace
   the installed pack.

Each pair selects a complete `<id>.config.json` from that recipe's
project directory: [Standard](../../../packages/swooper-physics/src/maps/configs/)
or [Heartlands](../../../packages/orison-heartlands/src/maps/configs/).
Use a distinct ID and display name for each map in the pack. Two
recipes can save the same ID separately, but both files would need
the same script path inside one mod.

Keep the standalone catalogs unchanged. Check in the selected sources
with the declaration if others need to reproduce your pack. Editing a
selected config changes the next build. Saving another file does not add
it, and building does not update the installed pack.

For release ownership, per-recipe contributions and the separate Studio
reference build, see [Map releases](../../projects/civ7-capability-realization/habitat-migration-design.md#map-releases).
