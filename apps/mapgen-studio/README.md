# MapGen Studio

[Start local Studio](#local-draft-session) and preview a world without
opening Civ VII. In a standalone browser tab you can go straight to
[Heartlands](#explore-heartlands-offline) or [Standard](#try-a-map).

| I want to… | Next step |
| --- | --- |
| See what one edit changes | [Raise the sea on the same continents](#compare-two-heartlands-previews) |
| Keep my edits | [Export a file](#keep-a-portable-copy) or [save and install a named map](#save-a-map) |
| Try the draft in Civ VII | [Configure and play](#configure-a-draft-for-play) without saving first |
| Recover a lost reply | Keep the submitting tab. [Check Save](#recover-a-save) or [check Play](#recover-a-play-request) |
| Investigate a result | [Inspect changes](#inspect-preview-changes) or [check a CLI dump](#compare-a-preview-with-a-diagnostic-dump) |
| Work on Studio | [Development and verification](../../docs/system/studio/verification.md) |

## Local draft session

From the repository root, [select the workspace versions of Node and Bun](../../docs/process/CONTRIBUTING.md#prerequisites).
For a fresh checkout, run these once to install dependencies and get the
[pinned game resources](../../docs/process/resources-submodule.md).

```sh
bun install --frozen-lockfile
bun run resources:init
```

For Save or Play, [check the profile paths](#where-the-editor-is-served)
first. Start the editor and its local service together.

```sh
bunx --no-install nx run mapgen-studio:dev --outputStyle=stream
```

Open the printed URL in a desktop browser with WebGL. The default is
`http://127.0.0.1:5173/`. Leave the terminal open. The first start builds
Studio. Repeating the command from the same checkout with the same settings
prints the existing address and exits. After pending operations finish,
press Ctrl+C in the original terminal to stop the session.

**Which editor did I open?** Look at the top of the window.

- **Game bar** means the editor has a route to the local service. Expand
  its status to check the connection. You can edit and choose **Run**
  without installing a mod, [watching Civ](#watch-a-game) or starting a game.
- **Standalone preview · Open local Studio to play** means you can edit,
  import, export and preview here. To save into a project or play the
  draft, [export the map and record the setup](#keep-a-portable-copy).
  Open the printed local URL and import the map there.

**Using multiple tabs or checkouts?** Studio stores the draft and theme
per browser origin, not per checkout. Reloading restores the last draft
stored by any tab at that address. Keep the submitting tab open until
pending operations finish. [Export your edits](#keep-a-portable-copy)
before switching addresses or reusing a port for another checkout.

For a port conflict or custom installation, see [host settings](#where-the-editor-is-served).

## Explore Heartlands offline

If Studio restored work you want to keep, [export it](#keep-a-portable-copy)
before switching recipes. **Replace draft** discards unsaved map edits.
It keeps your seeds and World settings.

1. Under **Recipe**, choose **Orison / Heartlands**. Confirm **Replace draft**
   if prompted. Start with the default settings and leave **Auto-run** off.
2. In the footer choose **Size → Large**, set **Seed** to `-1486618096`
   and choose **Run**. Wait for **Ready**.
3. In **Explore**, select hex `53:32` (tile 3125). Coordinates start in the
   southwest. Click near the center, then use the arrow keys with the map
   focused to reach the hex. Drag to pan, scroll to zoom or choose **Fit to view**.
4. Look for **Minor river**. Under **Map layer**, switch from **Terrain**
   to **Woodland**. The same hex should read **Woodland index 222/255**.

**Layers** shows fields such as sediment. [Pipeline](#read-the-pipeline)
shows the recipe graph. Return to **Explore** at the same hex and zoom.
**Forecast** estimates resources and possible starts from map seed, size,
latitude bounds and recipe controls. Civ determines actual placements.

Next, [raise the sea and measure the change](#compare-two-heartlands-previews).

## Compare two Heartlands previews

Raise the sea around one set of continents and watch a river tile turn
into coast. This example uses a different seed. If you
want to keep the [first preview](#explore-heartlands-offline),
[export its config and record its setup](#keep-a-portable-copy) first.

1. Choose **Orison / Heartlands** under **Recipe**. Turn **Auto-run** off.
   Set **Size** to **Large**, **Players** to `10` and **Seed** to `-315697329`. Open the
   **Game setup** gear and set **Game seed** to `123`. Use the same setup
   for both runs.
2. Expand **Config**. Choose **Enable Overrides** if locked and **Show All
   Steps** if a field is hidden. Start with **Compression** `1.12`,
   **Tropical vapor** `1.18` and **Forest recovery** `1`. With **Keep
   continents** off, set **Sea datum** to `0.38`. Turn **Keep continents**
   on and look for **Held at 0.38**.
3. Choose **Run**. At **Ready**, choose **Pin preview** beside the map
   name in **Explore**. Look for **Pinned for comparison**. To keep a
   copy beyond this session, [export the draft](#keep-a-portable-copy) now.
4. Change only **Sea datum** to `0.60`. Check that **Held at 0.38** remains
   visible. Choose **Run** again. With **Show changes** on, select
   **Land and water** under **Compare field**.
5. Look for **204 hexes** in the field selector. The legend should show
   **191 to Water** and **13 to Land**.
   Select hex `71:43` (tile 4199). Look for **Land → Water**. Switch
   **Compare field** to **River channels** for **Minor river → No river**.
   Switch between **Pinned** and **Draft** to see the original land and
   the new coast. The arrows always point from pin to draft.

### Hold the ranking level while changing sea level

Check the count as well as the hex. With **Keep continents** off, the
same hex floods but **2,059** hexes change land status. Ranking at the
new sea level switches the continental candidate from 2 to 0.

Turning on **Keep continents** at `0.38` saves the ranking level in
`config.anchor` as
`{ "referenceSea": 0.38 }`. **Re-roll** ranks a new seed’s
candidates at that level. Turn off **Keep continents** to rank at the
current sea level again (`"anchor": "auto"`).
See [Controlled geography](../../docs/projects/civ7-capability-realization/controlled-geography.md)
for the effect of changing candidates.

### Keep the version you want

**Pinned** changes only the view. With the draft still at `0.60`,
[Export](#keep-a-portable-copy), [Save & Deploy As](#save-a-map) and
[Play](#configure-a-draft-for-play) all use `0.60` even while you see
the original river. To keep both versions, export the `0.60` draft first.
Then select **Draft**, restore **Sea datum** to `0.38` and **Run**.
With all other inputs unchanged, **Land and water** should show zero
changed hexes. Export that draft under a different filename.

Finish comparing before using Save As. When Studio adopts a new map ID,
the next completed preview starts a fresh comparison. Reloading or replacing
the draft also clears pins. You can keep up to four in memory. Hover over
the map name to check the seed. With several pins, use **Pinned preview**
to choose by seed and run number. Switch to **Pinned** to **Unpin** one.

**Missing Show changes?** Run after each edit. Different seeds or setups
allow visual comparison on matching grids. To measure changes, restore
the pinned setup including both seeds and run again. Turn off **Show
changes** to see the underlying map layer.

## Try a map

1. If Studio restored work you want to keep, [export it](#keep-a-portable-copy)
   and record the setup first. Choose **Swooper Maps / Standard** under
   **Recipe**. Confirm **Replace draft** if prompted. You can also
   [explore Heartlands](#explore-heartlands-offline).
2. Turn **Auto-run** off. In the footer choose **Size → Standard**, set
   **Players** to six and enter `-456` in **Seed**. Open **Game setup**
   with the gear and set **Game seed** to `789`.
3. Choose **Run**. Wait for **Ready** and a map. Open **Preview inputs and
   limits** beside the World status. Check the two seeds, `MAPSIZE_STANDARD`
   and players `0,1,2,3,4,5`. The history button copies only the map seed.
4. Edit **Seed**. **Modified** means the displayed map is still the previous
   result. Run again to see the change. Or choose **Re-roll** to pick a
   new map seed and generate once, even with Auto-run off.
5. [Edit a Standard recipe setting](../../docs/system/libs/mapgen/tutorials/run-standard-recipe-in-studio.md#change-one-value)
   or [open another map](#open-a-map). If you just changed the seed,
   run again before comparing edits.

**Ctrl+Enter** (Mac **⌘+Enter**) runs the draft visible in the editor.
If Studio is still preparing a replacement, wait until you see it before
using the shortcut. Add **Shift** to re-roll instead. Neither shortcut
sends anything to Civ. If a run fails or you cancel it, Studio discards
the partial result and keeps your edits.

### Choose the two seeds

Set **Seed** in the footer for map generation. Open the gear for **Game setup**.
**Game seed** can change starting positions even with the same map seed.
Re-rolling leaves the game seed alone. Both take whole numbers from
`-2147483648` to `2147483647`. An incomplete or invalid game seed pauses Run
and Re-roll. Reload restores the last valid value. You can also
[read the seeds Civ reports](#watch-a-game).

If a saved setup has a player outside the roster, increase **Players** or
[clear its options](#clear-game-setup-options) before running.

## Keep a portable copy

At the bottom of the recipe panel choose **Export…** under **File** in
standalone preview or during Save review. In local Studio look under
**Save & Deploy** or **Save & Deploy As**.

The `.config.json` contains the editable map, including a held sea level.
It omits setup, preview pins and results. To repeat a run, choose **Run**
and open **Preview inputs and limits**. Keep both seeds, size and ordered
player IDs with the file. Record any game, map and player options separately.
Export before making another edit. Even when viewing a pin or an older
preview, Studio exports the current draft.

Use **Import…** in the same menu to replace the map. Studio keeps the
receiving draft's setup and seeds. Select a complete map config. Partial
settings, extra fields and study pins are invalid. If you edit or replace
the draft during the read, Studio keeps the newer work. Only the latest
selected file can open. Canceling the file picker leaves a pending read alone.

## Open a map

Choose **Map** to browse bundled copies offline. In local Studio choose
**Open project maps** to read the project files. Check the source, recipe
and ID. A bundled copy can differ from the project copy, and two recipes
can share an ID. If a file is unreadable, Studio warns you and lists the
copies it could load. Reopen the list to refresh it.

[Export unsaved edits](#keep-a-portable-copy) before choosing **Replace draft**.
This opens the displayed version without writing files. Your setup and seeds
stay in place. Studio remembers the starting copy, including its name and
description, to check for changes when you save.

## Save a map

Use [local Studio](#local-draft-session) with a writable Mods directory.
**Save & Deploy** writes the project map and replaces the installed catalog.
It includes the project's copies of the shipped maps plus the selected map.
Saving a second custom map leaves the first in **Open project maps**.
Reopen it and save it again to put it back in the installation.

1. On a new draft open **Save & Deploy**, choose **Save & Deploy As…**,
   enter a distinct name and choose **Save**. This names the editable draft,
   even when viewing a pin. “Studio Current” is a preview label. Until a
   Save succeeds, a new draft stays unnamed across reloads. Cancel leaves it alone.
2. For later updates choose **Save & Deploy** to use the same ID. If the
   reply goes missing, [check the original Save](#recover-a-save).
3. To compare the saved catalog with the installed files, use
   [Check installation](#check-installation). To try an unsaved edit in
   Civ, use [Play](#configure-a-draft-for-play).

### Keep both versions

If someone changed or deleted the project copy you opened or last saved,
Studio protects your edits and refuses replacement. Use **Save & Deploy As…**
before reopening their version. Choose a new ID within this recipe, distinct
from your named draft, shipped maps and project files. “My Map” and “My Map!”
produce the same ID.

If Studio cannot verify the starting copy, it offers only Save As for writing.
An import with the original recipe ID, name and description can also need a
name. Bundled maps and named imports can create a missing project file with
their existing ID. A previously opened or saved project map cannot do that.

## Recover a Save

Keep the submitting tab at its original address. Choose **Check status**
when available. If the host restarted, [reopen the same session](#where-the-editor-is-served)
and reload that tab. Studio checks the Save automatically. Checking never
repeats the write.

- **Still in the original editor?** A confirmed Save can update the starting
  copy while preserving later edits. It cannot replace another map you
  opened or displace another operation.
- **Reloaded?** Compare **Submitted** with **Editing** under **Previous Save**.
  The draft may come from another tab. Checking the submitted map leaves
  the open draft and its starting copy alone. Wait for the result before
  leaving this review. Leaving clears the tab’s record. Reopen a project copy to
  update it, or choose **Keep draft for Save As** to keep editing separately.
  That choice persists until you open a project copy or save a new map.
- **Save status unknown?** [Export your edits](#keep-a-portable-copy). Check
  **Open project maps** for the submitted ID. The list omits private recovery
  copies. Ask the checkout owner to [preserve and compare all copies](../../docs/system/studio/save-recovery.md)
  before staging files or cleaning up.
- **Deployment status unknown?** Check the deployment output and installed
  files separately, even if the project copy was restored. Once you open a
  project copy, [check the installation](#check-installation).

If **Save and deployment status unknown** appears, check both parts. An ID
in shared activity alone cannot confirm the submission. If Studio can’t record
a Save in the tab, it won’t send it. Closing the tab or clearing storage
can lose that record without canceling a write. Inspect both copies before
deciding what to do next.

## Check installation

After opening or saving a project map choose **Map → Check installation**.
This reads the entire installed catalog, including the menu and other maps.
It ignores unsaved edits. **Matched** means the files agreed at the displayed
time. **Differed** can reflect a change elsewhere in the catalog. Neither
result identifies what a past Save installed or what Civ loaded.

If the project copy changed or disappeared, export edits before reopening
the list. If the check was **Unavailable**, check again later. Replacing
the map, submitting a Save, reconnecting or receiving an operation update
clears the result.

## Configure a draft for Play

1. [Install and enable Civ VII Controller and local Tuner access](../../docs/process/CIV-DEVELOPMENT-HOST.md#install-the-controller).
   Leave Civ at the main menu. Open [local Studio](#local-draft-session)
   with the same Mods directory. You don't need a named map or an installed
   map catalog.
2. Choose the recipe and edit the map. To use a **Saved config**, select it
   in **Config** beside the gear *before* making overrides. It replaces
   earlier setup choices and imports valid seeds and supported world settings. Your draft
   map stays selected. If the file's size is unsupported, check the retained
   size and player count.
3. Set **Size**, **Players** and **Seed** in the footer. Use **Game setup**
   for game seed, leader, civilization, difficulty, speed and start position.
   Civ loads the saved file and inherits choices you leave alone. Editing
   options shows **Custom** and leaves the file unchanged.
4. Expand the Game bar to review your inputs. At the main menu choose
   **Play** once. It uses your current edits, even if the preview is stale
   or you're viewing a pin. You don't need to turn on **Watch Civ VII**.
   If the reply goes missing, [check that request](#recover-a-play-request).

Play replaces only Controller's registered draft script,
`{civ7-controller}/maps/studio-run.js`. To try a revision after the previous
request finishes, return to Civ's main menu and choose Play again. Leave Civ
running. In-game **Restart** can reuse the previous map seed and won't fetch
your edits.

**Play missing?** While Studio sees a turn, it hides Play. Return to the main
menu. If the connection doesn’t offer Play, check the [Mods directory](#where-the-editor-is-served)
and restart local Studio after correcting the path.

**Setting refused?** Check the affected choice or player in the Game bar.
Increase **Players** if a configured slot falls outside the roster.
Civ checks which options work together. If a saved file needs unavailable
add-ons, select a compatible file. Check the file's add-ons if Controller
fails after loading, even if it was enabled at the menu. When available,
**Setup confirmed before Start** shows what Civ reported before launch.

### Clear game setup options

Choose **Re-apply** to undo overrides. **No saved config** deselects the
file but keeps its options. To remove them, choose **Game setup → Clear
options…** and confirm. This clears the selection, map script and game,
map and player overrides. It preserves both seeds, World settings, recipe
and saved files.

**Undo clear** restores the setup while keeping later seed and World edits.
It expires when you change options, replace the draft or reload. Neither
action runs a preview.

## Recover a Play request

**Keep the tab that sent Play. Don't press Play again to find out what
happened.** Expand the Game bar by clicking its status. If the host
restarted, reload the original tab at the same address first.

| What you see | What to check |
| --- | --- |
| One attempt | Choose **Check original attempt**. |
| Two attempts | Choose **Check latest attempt** for the most recent Play. Look in **History and diagnostics** for the earlier one. |
| **Check earlier attempt** even after the latest finished | Expand **History and diagnostics** and choose **Check original attempt**. The earlier request still needs a result. |

After a reload, check both if present. If a check has moved out of the main
panel, open **History and diagnostics**. Match the request ID and inputs.
Shared activity can belong to another caller. Checking reads the submitted
request and keeps your edits. Even a visible turn can’t resolve a missing reply.
Use **Copy Run in Game diagnostics** only after matching the shared request.

- **In progress** means the service received the request. Check again.
  **Withdraw pending request**, when offered, blocks a late request only
  before acceptance. An accepted request continues. If the withdrawal
  reply goes missing, check that same attempt.
- **No matching receipt** leaves the outcome unknown. A restarted host
  can read a matching receipt but can't withdraw the old request. If the
  original host stopped before recording a final result, checking again
  can't recover it. Keep the history and draft. Play stays unavailable
  in that tab until every outstanding request has a final result.
- **Map unverified** can remain even after the service finishes. If Civ
  didn’t answer Start, the game may have started anyway. An acknowledgement,
  matching inputs or a visible turn can’t identify the loaded map. Keep
  editing and previewing. Check Civ directly before starting a new game.
  A lost reading doesn’t mean you’re back at the main menu.

## Where the editor is served

[Start local Studio](#local-draft-session) from the same checkout and OS
account each time. The editor and its local service share one loopback
address. If the port is busy, Studio leaves the other process alone. Set
`STUDIO_DEV_PORT` to a free port and leave `CIV7_STUDIO_API_PORT` unset.
Use the same settings for the [CLI](../../docs/system/cli/OPERATIONS.md).
Leave `CIV7_LOCAL_API_URL` and `CIV7_LOCAL_API_TOKEN` unset for discovery.

[Check your game profile](../../docs/system/mods/map-releases.md#check-the-destination).
Only macOS has automatic defaults for `Mods` and `Saves/Single`. On other
platforms, or for a different profile, set the relevant absolute paths
before starting Studio. You can preview without these paths.

| Setting | What to select |
| --- | --- |
| `CIV7_MODS_DIR` | Existing writable Mods directory. Without it you can preview, but Play is unavailable. |
| `CIV7_SAVED_CONFIGS_DIR` | Directory containing saved game configurations. |
| `CIV7_APP_RESOURCES_DIR` | Installed setup definitions to supplement the repository resource snapshot. |

**Restarting after a disconnect?** Keep the submitting tab. Restart Studio
with the original paths and port, then reload that tab at the same URL.
[Check Save](#recover-a-save) or [check Play](#recover-a-play-request).
A new tab can show shared activity but lacks the original submission record.
For Vite or static hosting, see [development hosts](../../docs/system/studio/verification.md#editor-and-daemon).

## Watch a game

Choose **Watch Civ VII** to start live reads. A game view or connection can
change on the same turn. Expand the Game bar to see what changed.
**Stop watching Civ VII** ends the subscription and clears reported seeds.
Operation updates alone don’t start live reads.

At a turn, choose **Read Civ seeds** in the expanded bar. **Copy Civ seeds**
copies the pair, turn and UTC time. If either value is unavailable, Studio
shows neither. The reading survives turn changes but clears on another read,
a disconnect or a change of game or connection.

**Use both seeds** applies the pair together. If you edited or replaced the
draft since the read, Studio protects your edits. Read again before applying.
After a native Restart, Civ can display a new map seed while the script
[uses the original one](../../docs/projects/civ7-capability-realization/native-execution.md#the-local-authoring-loop).
To preview that combination, keep the submitted map seed and enter the new
game seed manually.

### Autoplay

Choose **Review autoplay start**. **Start new autoplay** uses the current
settings and the decision you reviewed. If the game changes, another caller
acts, the reading drops or autoplay starts, review again. **Stop Civ7 autoplay**
acts on the current game without a start review.

For a lost reply, keep the submitting tab. After reconnecting or reloading,
open **History and diagnostics → Check autoplay start**. Studio stores the
request ID before sending and never automatically starts again. A missing
receipt leaves the outcome unknown. A confirmed start can already have
finished. Check the live game separately.

## Inspect preview changes

After a completed run, choose **Inspect preview changes** in the **Config**
header. The first result shows the baseline and any declared shared controls.
Expand a control to see its direct readers and the steps that consume
their outputs. For example, compression feeds mountain formation and glaciation.
Compare runs to see what actually changed.

Keep the same draft and setup, change one setting and run again. Expand a
changed step to see its full compiled inputs. Without a pin, the tile counts
compare the current and previous completed previews. A selected pin supplies
the reference for a compatible new preview. Counts cover visible scalar tile
layers. They cannot verify placements in the game.

Multiple edits share one comparison. Changing either seed prevents measurement
against the old setup. Replacing the draft clears the references. Canceled
runs never become references.

Try a smaller change on the [Heartlands comparison](#compare-two-heartlands-previews)
seed. Start with the defaults on **Large** and **Keep continents** off.
Leave **Sea datum** at `0.38` and raise only **Forest recovery** from `1`
to `1.5`. Candidate 2 stays selected. The rainforest layer changes on 14
tiles while growth potential and river channels stay fixed.

## Read the pipeline

Open **Pipeline** to inspect the authored dependencies of the selected
recipe, including its stages, steps and artifact diagnostics. Studio loads
the graph on first use, even offline. Pipeline flags a missing graph or a
graph for a different recipe. Switch back to **Map** to keep working with
the same draft and preview.

A step can use one setting, several or none. Standard’s river density
control compiles into two river thresholds. When the settings
share a top-level field, Studio can focus that field. Choose **Show All Steps**
to edit the remaining settings. Otherwise the full form stays available.
**Explore** appears when the finished run supplies an inspection view.
Layers come from the run’s published data. A recipe can finish without
publishing a visual layer.

## Compare a preview with a diagnostic dump

1. After **Run**, open **Preview inputs and limits**. Copy the map ID,
   both seeds, map size ID and player IDs in order. [Export the map](#keep-a-portable-copy)
   without editing. If the readout clears, run again before exporting.
2. Follow [Match a saved dump to a preview](../../docs/system/libs/mapgen/how-to/diagnose-with-viz-dumps.md#match-a-saved-dump-to-a-preview)
   with the [linked CLI](../../docs/system/cli/OPERATIONS.md). Substitute
   your file and displayed inputs. The example starts with game seed
   `123`. The [Standard example](#try-a-map) uses `789`. Use
   `--config-file` for edits and reserve `--map-id` for unedited presets.
3. To [check which starts moved](../../docs/system/libs/mapgen/how-to/diagnose-with-viz-dumps.md#did-the-starting-positions-change),
   keep the same file, map seed and roster order. Vary only the game seed.
   Capture a separate receipt for each dump.

If Studio warns about option overrides, the command cannot reproduce them.
Empty player option records are fine. The simulations can report different
limits. Compare the grids before drawing conclusions about results.

## Verify the browser experience

For manual use, [start Studio](#local-draft-session) and [run a preview](#try-a-map).
For automated checks, choose [offline preview](../../docs/system/studio/verification.md#preview-without-a-game),
[shared Save](../../docs/system/studio/verification.md#verify-studio-save-recovery-and-cli-activity)
or [Play recovery](../../docs/system/studio/verification.md#verify-play-and-lost-replies).
