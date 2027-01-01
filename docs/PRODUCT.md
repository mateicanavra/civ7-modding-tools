# Product

Civ7 Modding Tools is a TypeScript platform for authoring, realizing,
inspecting, and operating Civilization VII products without hand-maintaining
game files or confusing local output with game behavior.

## Actors

- **Mod authors** express portable, type-safe Civ7 content.
- **Map authors and playtesters** generate, inspect, compare, realize, and
  validate procedural maps.
- **Operators and agents** observe a running Civ7 session and make lawful native
  game decisions through stable product surfaces.
- **Tool builders** consume public contracts, generated Civ7 policy, and
  owner-issued evidence.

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
from the repository root with `nx run mapgen-studio:dev --outputStyle=stream`.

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

1. [Start MapGen Studio](../apps/mapgen-studio/README.md#where-the-editor-is-served),
   choose a bundled map, edit it and select **Run**. The preview runs in
   the browser without a daemon or a running game. **Re-roll** changes
   the draft's map seed. It leaves the game seed alone. To try a known
   pair, [enter the seeds](../apps/mapgen-studio/README.md#choose-the-two-seeds)
   in the same draft.
2. [Save & Deploy](../apps/mapgen-studio/README.md#save-a-map) requires
   the authenticated local daemon and a writable Mods directory.
   It writes the project source and replaces the installed catalog with
   the current copies of the shipped maps plus the selected map.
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
or **Check original attempt** when there is only one.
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

## Capabilities

- **Official game knowledge:** extract an identified official resource corpus
  and deterministically derive public Civ7 types and policy.
- **Generic mod authoring:** admit one portable mod definition and render its
  exact expected tree and `.modinfo`.
- **Swooper Physics:** author and execute deterministic MapGen domains, recipes,
  diagnostics, metrics, trace, and visualization outside Civ7.
- **Mod realization:** materialize, install, replace, and separately prove
  loader and live behavior for an exact build.
- **Civ7 Controller:** execute closed TypeScript native operations inside the
  Civ7 shell and game realms through a dedicated controller mod.
- **Live access:** bind selected Tuner access to the controller's public client
  while preserving provider epoch and controller realm/boot identity.
- **Civ7 Play:** [inspect a turn](system/cli/OPERATIONS.md#game-commands),
  find blockers and preview a visible unit path. A preview does not move
  the unit. The end-turn command checks readiness without sending the turn.
- **Shared operations** let you match the Save request ID in Studio to
  [current operations in the CLI](system/cli/OPERATIONS.md#game-commands).
  If the reply is lost, keep the tab open and
  [check the original Save](../apps/mapgen-studio/README.md#recover-a-save).
  A matching ID alone cannot confirm the outcome.
- **Product surfaces:** project those capabilities through the CLI, Studio,
  public SDKs, APIs, docs, examples, and Civ7 loader entrypoints without
  duplicating semantic ownership.

## Product Laws

- Every durable fact, policy decision, transition, and correction has one
  authority. An actor outcome may traverse several owners, but no fact has
  shared writers.
- Portable definition differs from environment-qualified realization.
- Deterministic MapGen truth differs from engine-current observation.
- Admission, dispatch, observation, consumer acceptance, and product outcome
  are distinct facts.
- Generated, installed, loader, and live-behavior evidence are independent
  proof claims.
- Public surfaces preserve owner meaning and remain subject to explicit
  consumer gates.

The active normative models and the current-to-destination migration authority
live in [Civ7 Capability Realization](projects/civ7-capability-realization/).
Target paths in that project are not current behavior until their
constructibility, consumer, and proof gates close.

## Quick Links

- [System](SYSTEM.md)
- [Architecture](system/ARCHITECTURE.md)
- [Process](PROCESS.md)
- [Roadmap](ROADMAP.md)
