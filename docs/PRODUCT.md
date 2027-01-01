# What you can do with Civ7 Modding Tools

Start with a map. Explore it in [Studio](../apps/mapgen-studio/README.md),
change the settings and try the result in Civilization VII. You can also
[install a pack](#choose-a-map-release) and play without using the editor.

| I want to | Choose | What changes |
| --- | --- | --- |
| See the world | [Run](../apps/mapgen-studio/README.md#try-a-map) | Studio previews the draft in your browser. |
| Try another world | [Re-roll](../apps/mapgen-studio/README.md#choose-the-two-seeds) | Studio changes the map seed and runs again. The game seed stays put. |
| Keep a portable copy | [Export](../apps/mapgen-studio/README.md#keep-a-portable-copy) | You get a configuration file. Record the setup and seeds separately. |
| Play without saving | [Play](#try-an-unsaved-revision-in-civ-vii) | Local Studio replaces the Controller's temporary script and requests a game. |
| Give a map a name | [Save & Deploy As](../apps/mapgen-studio/README.md#save-a-map) | Local Studio writes a project file and updates the recipe's standalone mod. The pack stays unchanged. |

## Choose a map release

[Install the Civ VII Map Pack](system/mods/map-releases.md) to get Swooper
Earthlike, Swooper Desert Mountains, The Sundered Archipelago and Orison:
Heartlands in one add-on. Each map runs its own recipe with the game's seed.
Authors can [include a saved variant](system/mods/map-releases.md#include-a-saved-variant)
without adding it to either standalone catalog.

## Play Heartlands

[Install Orison: Heartlands](system/mods/orison-heartlands.md) and enable
the mod in Civ VII. In single-player setup choose Antiquity, **Orison:
Heartlands** and Large. Leave the seed random for a new world. The game
runs the recipe directly, without Studio or the local daemon.

## Inspect a changed hex in Heartlands

You can [explore Heartlands offline](../apps/mapgen-studio/README.md#explore-heartlands-offline)
without Civ VII or an installed map. To play the draft later in the same tab,
start [local Studio](../apps/mapgen-studio/README.md#local-draft-session)
from the repository root.

For the [coastline example](projects/civ7-capability-realization/controlled-geography.md#inspect-a-coastline-in-studio),
use **Orison / Heartlands** defaults on **Large** with map seed `-315697329`.
Turn on **Keep continents** to hold the sea level used to rank continents.
Run the preview and choose **Pin preview** in **Explore**. Raise only
**Sea datum** from 0.38 to 0.60 and run again. At hex `71:43`, dry land
with a minor river becomes coast.

Switching between **Pinned** and **Draft** leaves your edits in place.
[Try the current draft in Civ VII](#try-an-unsaved-revision-in-civ-vii)
to see where players and resources actually appear. Preview changes
leave the installed map alone.

## Author a Standard map

1. [Start MapGen Studio](../apps/mapgen-studio/README.md#local-draft-session),
   [choose Standard](../apps/mapgen-studio/README.md#try-a-map), edit
   it and select **Run**. The preview runs in the browser without Civ.
   **Re-roll** changes only the map seed. To try a known
   pair, [enter the seeds](../apps/mapgen-studio/README.md#choose-the-two-seeds)
   in the same draft.
2. [Save & Deploy](../apps/mapgen-studio/README.md#save-a-map) requires
   the local service and a writable Mods directory. Choose **Save & Deploy As**
   for a new map. Saving writes the project file and replaces the installed
   catalog with the shipped maps plus the selected map.
3. [Open project maps](../apps/mapgen-studio/README.md#open-a-map) reads
   the project sources through the daemon. You can reopen an earlier
   custom map by ID even after another map replaces it in the installation.
   Restore the same setup and seeds to compare previews.
4. [Check installation](../apps/mapgen-studio/README.md#check-installation)
   compares the saved project's full catalog with the installed files.
   It ignores unsaved edits. If a Save reply was lost, use
   [Check status](../apps/mapgen-studio/README.md#recover-a-save) for
   that request instead.

**A saved map is a recipe configuration, not a saved preview.** To
[repeat a preview](../apps/mapgen-studio/README.md#compare-a-preview-with-a-diagnostic-dump)
on the same build, keep the config, both seeds, size, ordered players
and setup options together. A different game seed can move starting
positions even if the exported file and map seed are identical.

## Try an unsaved revision in Civ VII

[Set up Civ VII Controller and local Tuner access](process/CIV-DEVELOPMENT-HOST.md#install-the-controller).
Controller is the only add-on required. Open or keep using
[local Studio](../apps/mapgen-studio/README.md#local-draft-session).
If you started in the standalone web editor, export the map settings,
import them locally and restore both seeds and the game setup separately.

1. [Configure the current Standard or Heartlands draft](../apps/mapgen-studio/README.md#configure-a-draft-for-play).
   To start from a saved setup, select it first, then edit the seeds, world
   size, roster and choices you want to override.
2. At Civ's main menu, choose **Play** once in Studio. Play uses
   the current draft, even if you edited it after the last preview. It
   replaces only the temporary map script, not the named maps.
3. Use **Watch Civ VII** to inspect the turn. Keep editing in the same tab.
   To try the changes, return to the main menu and choose **Play** again.
   Civ's **Restart** cannot pick up changes still in the editor.

If Studio loses the reply, [check the submitted Play](../apps/mapgen-studio/README.md#recover-a-play-request)
in the Game bar. Choose **Check latest attempt** when two attempts appear
and check the earlier request under **History and diagnostics**.
For one request, choose **Check original attempt**.
Do not send **Play** again to recover the result.
The setup before Start, the game's acknowledgement and a current turn are
different observations. None alone proves [which draft loaded](projects/civ7-capability-realization/native-execution.md#which-launch-produced-this-map).

### Keep the seeds Civ reports

At a turn, choose **Read Civ seeds** in the Game bar. Check the [reported
pair](projects/civ7-capability-realization/habitat-migration-design.md#manual-map-summary)
and turn before leaving the game. Copying the values leaves the draft
unchanged. Choose **Use both seeds** to apply them together. If you edited
the draft after the read, read again first. Choose **Run** to preview.

These are Civ's settings. A draft can keep its embedded map seed while
Civ's game seed changes on Restart. The pair alone cannot tell you which
inputs generated the world.

## Read a map study

[Civ VII Atlas](../apps/civ7-atlas/README.md) is a separate phone and
desktop reader. Open a book, follow a chapter link, inspect a full-size
plate and use Back to return to the text. Books are Markdown documents
with relative links to illustrations, photos and optional interactive
studies. An interactive study may generate worlds from a seed. Its
results are previews, not observations of the game. Reading the book
needs neither the editor nor a live game.

## Investigate a result

- **In the browser:** [inspect preview changes](../apps/mapgen-studio/README.md#inspect-preview-changes).
  A setting can feed a step even when none of the measured fields change.
- **In the game:** [inspect a visible area](system/cli/OPERATIONS.md#inspect-one-plot-or-a-small-area)
  or [preview a route](system/cli/OPERATIONS.md#preview-a-visible-unit-path).
  A route preview doesn't move the unit. The end-turn command only checks readiness.
- **After a lost reply:** keep the submitting tab and check the original
  [Save](../apps/mapgen-studio/README.md#recover-a-save) or
  [Play](../apps/mapgen-studio/README.md#recover-a-play-request).
  The [CLI](system/cli/OPERATIONS.md#game-commands) shows shared activity,
  which may belong to a different request.

## Build on the tools

[Write a recipe](system/libs/mapgen/MAPGEN.md), [build a mod](../packages/sdk/README.md)
or [inspect game data](system/cli/xml-graph.md). See [System](SYSTEM.md) for
how the parts fit together, [Process](PROCESS.md) for contributing and
[Roadmap](ROADMAP.md) for the next product questions.
