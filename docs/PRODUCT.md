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

## Play Heartlands

[Install Orison: Heartlands](system/mods/orison-heartlands.md) and enable
the mod in Civ VII. In single-player setup choose Antiquity, **Orison:
Heartlands** and Large. Leave the seed random for a new world. The game
runs the recipe directly, without Studio or the local daemon.

To [explore Heartlands in Studio](../apps/mapgen-studio/README.md#explore-heartlands-offline),
choose **Orison / Heartlands**, set the size and map seed, and run the
preview. Explore, Layers and Pipeline show the same result. Re-roll edits
the current draft. Export the settings to keep them. Forecasts estimate
placements; only Civ VII determines where players and resources appear.
Changing the preview does not update the installed map.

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

Only the [local Studio session](../apps/mapgen-studio/README.md#local-draft-session)
offers **Start**. First [install and enable the mods](process/CIV-DEVELOPMENT-HOST.md#install-the-studio-mods).
Use Standard with six players and the default setup. With Civ at the
main menu, choose **Start a new game with this draft**. Preview is optional.
If you edited the draft after previewing it, Start uses the edits.
Use **Connect to live game** to inspect the turn. Keep editing in the
same tab. Once the attempt settles, return to the menu and choose **Start**
for the revision. Start can change game setup. Each attempt uses its own
draft and seeds without saving over the named catalog.

If Studio loses the reply, check the exact attempt without resending it.
A current turn or an acknowledged Start cannot prove [which draft loaded](projects/civ7-capability-realization/native-execution.md#which-launch-produced-this-map).
Civ's **Restart** cannot pick up unsent edits. Ordinary and static Studio
keep **Run** for preview and offer no Start. Setup sync stays off.

### Keep the seeds Civ reports

While connected at a turn, request [both seeds](projects/civ7-capability-realization/habitat-migration-design.md#manual-map-summary)
and copy the labeled pair before returning to the menu. Check the turn
and observation time. Copying leaves the draft alone. Choose which
values to enter in [Studio](../apps/mapgen-studio/README.md#choose-the-two-seeds)
and use **Run** to inspect the result.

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
