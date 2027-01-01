# Install and customize a map pack

**Civ VII Map Pack** adds four choices to game setup with one mod.
The default maps are Swooper Earthlike, Swooper Desert Mountains, The
Sundered Archipelago and Orison: Heartlands. You only need the base
game to play the installed pack.

- **Play the default maps** — [check the destination](#check-the-destination) before installing.
- **Customize without installing** — [start with a Studio export or project map](#include-a-saved-variant).
- **Missing a map after an update?** [Check the installed pack](#check-a-pack-without-redeploying) before rebuilding.

Run commands from the root of a [prepared workspace](../../process/CONTRIBUTING.md#getting-started).

## Check the destination

The [game guide](../../../apps/docs/official/guides/getting-started.mdx)
and the [installer](../../../packages/plugin-mods/src/index.ts) don't always
point to the same directory. Find the folder containing your profile's
`AppOptions.txt`. Use the **Mods** folder there, not the game
installation or Steam library. If this is a new profile, let Civ VII
create it first.

| Platform | Look for Mods here first (game guide) | Installer without `CIV7_MODS_DIR` |
| --- | --- | --- |
| macOS | `~/Library/Application Support/Civilization VII/Mods` | Same |
| Windows | `%LOCALAPPDATA%\Firaxis Games\Sid Meier's Civilization VII\Mods` | `%USERPROFILE%\Documents\My Games\Sid Meier's Civilization VII\Mods` |
| Linux / Steam Deck | `~/My Games/Sid Meier's Civilization VII/Mods` | `~/.local/share/civ7/Mods` |

A redirected profile or compatibility layer can change these paths.
If needed, create **Mods** beside `AppOptions.txt`. Set `CIV7_MODS_DIR` in the
terminal you will use for deployment. Use the **absolute path** of the
folder the game reads. For example, after confirming the location:

```sh
# Linux or Steam Deck, in a POSIX shell
export CIV7_MODS_DIR="$HOME/My Games/Sid Meier's Civilization VII/Mods"
```

```powershell
# Windows, in PowerShell
$env:CIV7_MODS_DIR = Join-Path $env:LOCALAPPDATA "Firaxis Games\Sid Meier's Civilization VII\Mods"
```

The installer appends `civ7-map-pack` and replaces that entire folder.
**Copy any hand edits to a safe place before deploying.**
See [replacement and recovery](../cli/OPERATIONS.md#mod-replacement).

## Play a map

1. Run `bunx --no-install nx run map-releases:deploy-pack`. This builds
   the pack, checks its inventory and replaces only `civ7-map-pack` in Mods.
2. Let Civ VII discover the new add-on at startup. Enable **Civ VII Map
   Pack** under **Additional Content > Add-ons**.
3. In single-player setup, choose a map whose name starts with **Civ VII
   Map Pack**. Try **Orison: Heartlands** on Large in Antiquity. Leave
   the seed random for a new world.

The standalone releases can stay installed. A matching map name or
seed does not tell you which add-on ran. For example, the Heartlands
script in this pack is `{civ7-map-pack}/maps/orison-heartlands.js`.
The standalone script is `{orison-heartlands}/maps/orison-heartlands.js`.
For automation use [installed Start](../cli/OPERATIONS.md#start-an-installed-single-player-map)
with `--mod-id civ7-map-pack --map-id orison-heartlands`.

## Choose a release

See [build and install commands](../cli/OPERATIONS.md#map-releases) for
all three releases. Each can be built and deployed independently.

- To inspect the pack without installing, run `bunx --no-install nx run map-releases:build-pack`.
  The complete mod is in `apps/map-releases/dist/pack/`. Keep the adjacent
  `pack.json` inventory outside the mod.
- To try installation outside your game profile, use a fresh directory.
  This POSIX shell example keeps its path in `mods` for the [file check](#check-a-pack-without-redeploying).

  ```sh
  mods=$(mktemp -d) &&
    CIV7_MODS_DIR="$mods" bunx --no-install nx run map-releases:deploy-pack
  ```

- `map-releases:build` builds all three. The aggregate `map-releases:deploy`
  installs only Swooper and Heartlands, in sequence. It leaves the pack
  alone. An error on the second installation does not undo the first.

## Include a saved variant

A pack selects project files by recipe and ID. You can make a new one
from a download without changing anything in Mods.

**Starting with a draft?** Use Studio's [Export…](../../../apps/mapgen-studio/README.md#keep-a-portable-copy)
to download the current map. For a new variant, edit a copy. Give it a
unique lowercase, hyphenated `id` and a distinct display `name` at the top
level. Keep the `recipe` and complete `config`. A setup, a partial preset
or a [Heartlands study pin](orison-heartlands.md#raise-the-sea-on-the-same-continents)
cannot replace a playable map.

Save the copy as `<id>.config.json` beside the example for its recipe.
For example, a copy with `"id": "higher-sea-test"` goes in
`higher-sea-test.config.json`. Leave the original file intact.

| Recipe | Example in the project directory | New filename and display name |
| --- | --- | --- |
| `standard` | [Earthlike](../../../packages/swooper-physics/src/maps/configs/swooper-earthlike.config.json) | `dry-earth-test.config.json` · Dry Earth Test |
| `orison-heartlands` | [Heartlands](../../../packages/orison-heartlands/src/maps/configs/orison-heartlands.config.json) | `higher-sea-test.config.json` · Higher Sea Test |

**Already have a project map?** Use its existing `recipe` and `id` directly,
even if it has since left the installed catalog. Studio's [Save & Deploy As](../../../apps/mapgen-studio/README.md#save-a-map)
writes a project file and replaces that recipe's standalone installation.
You can skip that step for the pack.

1. Edit [`pack.members`](../../../apps/map-releases/src/products/releases.ts).
   Append one entry per new file. For example, adding both copies below
   brings the default four maps to six. For just those two, replace the list.

   ```ts
   { recipe: "standard", configId: "dry-earth-test" },
   { recipe: "orison-heartlands", configId: "higher-sea-test" },
   ```

   Match `configId` to the file's `id`. IDs and names must be distinct
   across the pack. Two recipes using the same ID would share a script path.
2. Run `bunx --no-install nx run map-releases:build-pack`. Compare the
   ordered `members` in `apps/map-releases/dist/pack.json` with your list.
   Under `pack/`, check that `maps/` contains exactly the selected scripts.
   For example, find `{civ7-map-pack}/maps/higher-sea-test.js` in `config.xml`,
   `maps/higher-sea-test.js` in `civ7-map-pack.modinfo` and **Civ VII Map
   Pack — Higher Sea Test** in `text.xml`. Removed members should be absent.
   To distinguish two edits with the same ID, compare the script's
   `__mapInput.config` with the complete project file.
3. **Stop here for a build only.** To update the installed pack, [check
   the destination](#check-the-destination) and follow [Play a map](#play-a-map).

Keep the standalone catalogs unchanged. Editing a shared file affects every
release that selects it on rebuild. Check in the selected project files
with the declaration so others can reproduce the pack.

## Check a pack without redeploying

Use the `pack.json` from the build you intended to install. Check its
`members` first. If a variant is missing there, check the project file and
`pack.members` before rebuilding. Studio's **Check installation** covers
the standalone catalog.

This POSIX shell check reads `mods` from the disposable install above first.
To check your game instead, run `unset mods` and [set `CIV7_MODS_DIR`](#check-the-destination).
Use an absolute path (`"$HOME/..."`, not `"~/..."`). The
[installer's file check](../../../packages/plugin-mods/src/staged-mod.ts)
reads both copies without writing to them.

```sh
CIV7_MODS_DIR="${mods:-${CIV7_MODS_DIR:?Set CIV7_MODS_DIR to the absolute Mods path}}" bun --no-install --cwd apps/map-releases -e '
  import { isAbsolute, join } from "node:path";
  import { readVerifiedMod } from "@civ7/plugin-mods";
  const mods = process.env.CIV7_MODS_DIR;
  if (!isAbsolute(mods)) throw Error("Use an absolute Mods path");
  const { files } = await Bun.file("dist/pack.json").json();
  readVerifiedMod("dist/pack", files, "build");
  readVerifiedMod(join(mods, "civ7-map-pack"), files, "installed pack");
  console.log("Both copies match pack.json");
'
```

A build error means the staged files need attention first. An installed
pack error points to a missing, extra or changed file or a wrong destination.
Preserve local changes before replacing anything. A match confirms paths
and SHA-256 digests on disk. To tell which map the game selected, check
the [module-qualified script](#play-a-map).

For release ownership, per-recipe contributions and the separate Studio
reference build, see [Map releases](../../projects/civ7-capability-realization/habitat-migration-design.md#map-releases).
