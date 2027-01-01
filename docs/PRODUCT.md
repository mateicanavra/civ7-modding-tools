# Which map do you want to play?

If you're here to start a game, [choose an add-on](#choose-a-map-release).
To see what changes when you raise the sea or dry out a continent, start
with [Studio](../README.md#preview-a-world). You can try a map in the game
before deciding whether to keep it.

## Choose a map release

The [Civ VII Map Pack](system/mods/map-releases.md#play-a-map) puts Swooper
Earthlike, Swooper Desert Mountains, The Sundered Archipelago and Orison:
Heartlands in one add-on. Each choice runs a recipe with the game's
seed. You don't need the editor or Controller.

### Play Heartlands

For Heartlands alone, [install the standalone map](system/mods/orison-heartlands.md).
If you also have the pack, use the entry with the pack prefix to play the
pack's copy. The two installations are independent. [Choose a size, start
a game or reroll](system/mods/orison-heartlands.md#play-and-reroll).

## Work with one draft

| To… | Choose | What changes |
| --- | --- | --- |
| See a world | [Run](../apps/mapgen-studio/README.md#try-a-map) | The browser generates a preview. |
| Try a different world | [Re-roll](../apps/mapgen-studio/README.md#choose-the-two-seeds) | The draft gets a new map seed. The game seed stays put. |
| Compare a change | [Pin preview](../apps/mapgen-studio/README.md#compare-two-heartlands-previews) | A finished preview stays available for comparison in this tab. The draft remains editable. |
| Keep a configuration file | [Export](../apps/mapgen-studio/README.md#keep-a-portable-copy) | You get the settings. Keep the seeds and setup separately. |
| Test without saving | [Play](#try-an-unsaved-revision-in-civ-vii) | Local Studio replaces the Controller's temporary map script and requests a game. |
| Install a named map | [Save & Deploy As](../apps/mapgen-studio/README.md#save-a-map) | Local Studio writes a project file and replaces that recipe's standalone catalog with the shipped maps plus this one. Earlier custom maps stay in **Open project maps**, not in the installation. The pack stays unchanged. |

### Inspect a changed hex in Heartlands

[Raise the sea on the same continents](../apps/mapgen-studio/README.md#compare-two-heartlands-previews).
Compare the land and river layers at the same hex. Switching to **Pinned**
doesn't restore the old settings. Export, Save and Play use the editable
draft even when you're looking at the reference.

### Author a Standard map

To [make Earthlike drier](system/libs/mapgen/tutorials/tune-a-preset-and-knobs.md),
start with the named map, not a blank Standard draft. Keep both seeds
fixed. Check the compiled setting and the rainfall field before
[saving a variant](../apps/mapgen-studio/README.md#save-a-map).
You can also [include an exported copy in a pack](system/mods/map-releases.md#include-a-saved-variant)
without deploying the standalone map.

## Try an unsaved revision in Civ VII

You need the [Controller add-on and Tuner](process/CIV-DEVELOPMENT-HOST.md#install-the-controller)
and [local Studio](../apps/mapgen-studio/README.md#local-draft-session).
You don't need a separate draft mod, a named map or a pack.

[Configure the draft](../apps/mapgen-studio/README.md#configure-a-draft-for-play)
and choose **Play** once from Studio with Civ at the main menu.
[Watch the game](../apps/mapgen-studio/README.md#watch-a-game), edit again,
then return to the main menu to try the next change. Civ's **Restart**
can't see unsent changes in the editor.

**Lost the reply?** Keep the submitting tab. Check the original
[Play](../apps/mapgen-studio/README.md#recover-a-play-request) or
[Save](../apps/mapgen-studio/README.md#recover-a-save) instead of sending
again. [Shared activity](system/cli/OPERATIONS.md#check-shared-activity)
can belong to a different request.

### Keep the seeds Civ reports

At a turn, choose **Read Civ seeds** in the Game bar. Check the turn and
the pair. Copying them leaves the draft alone. **Use both seeds** applies
them together. If you edited the draft after the read, read again first.

A draft can keep its embedded map seed while Civ changes the game seed
on Restart. Matching seeds alone don't identify the loaded world.

## Investigate a result

- [Inspect preview changes](../apps/mapgen-studio/README.md#inspect-preview-changes).
  A setting can feed a step even when none of the measured fields change.
- [Inspect visible plots](system/cli/game-observations.md#inspect-one-plot-or-a-small-area)
  or [preview a route](system/cli/game-observations.md#preview-a-visible-unit-path)
  in the game. A path preview doesn't move a unit.
- [Compare diagnostic dumps](system/libs/mapgen/how-to/diagnose-with-viz-dumps.md)
  to see whether starting sites moved or players changed seats.

## Read a map study

[Atlas](../apps/civ7-atlas/README.md) opens illustrated books on a phone or
desktop. The reader ships without books. [Stage an example](../apps/civ7-atlas/README.md#add-a-book)
to try it locally. An interactive study may generate worlds from a seed. Those are
previews. A claim about what the game did needs an observation in Civ.
[Check the evidence behind a study](process/LOCAL-VIEWERS.md).

## Build on the tools

[Write a recipe](system/libs/mapgen/tutorials/write-a-recipe.md),
[build a mod](system/sdk/overview.md) or [inspect game data](system/cli/xml-graph.md).
See [System](SYSTEM.md) for how the parts fit together,
[Process](PROCESS.md) for contributing and [Roadmap](ROADMAP.md) for direction.
