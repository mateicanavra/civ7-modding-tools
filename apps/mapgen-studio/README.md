# mapgen-studio

The Habitat app selects the [Studio web plugin](../../plugins/web/app/mapgen-studio/src/)
and mounts its editor through Vite. The plugin owns React state, the Local API
client and a dedicated offline preview worker. See [the design guide](../../plugins/web/app/mapgen-studio/src/design/system.md).

Start [local Studio](#local-draft-session) from the repository root with
`nx run mapgen-studio:dev --outputStyle=stream`. You can edit and preview without running Civ VII.

## Choose the two seeds

In **World**, **Seed** controls the map. Open **Game setup** with the gear
and edit **Game seed** independently. Both accept whole numbers from
`-2147483648` to `2147483647`. **Re-roll** changes only the map seed
and runs the preview once, even with **Auto-run** off.

While the game seed is incomplete or out of range, Studio pauses preview
and re-roll. Correct the value to continue. Reload restores the last valid
game seed along with your other saved local edits.

**Ready** means the preview finished for the current draft. With **Auto-run**
off, editing the draft leaves the previous result visible as **Modified**.
Choose **Run** to refresh it. If you cancel a run or it fails, Studio drops
the partial result and keeps your edits. Run again when ready.
In a [local draft session](#local-draft-session), **Play** uses the current
draft even if the preview is out of date.

## Explore Heartlands offline

Choose **Orison / Heartlands** under **Recipe**. Export any map edits you
want to keep before choosing **Replace draft**. This changes the recipe
and its settings in the current draft. Your seeds and World size stay put.
All recipes use the same file import and export controls. In a local authoring
session, open project maps or save a named copy. **Play** uses the draft map
registered by Civ VII Controller. After switching recipes, **Check original
attempt** still checks the submitted draft. It leaves the new draft untouched.

Heartlands stores sea datum, compression, tropical vapor, forest recovery
and a continental ranking rule. The default `"anchor": "auto"` ranks
continents at the current sea level. Turn on **Keep continents** before
editing **Sea datum** to keep ranking at the original level. The draft
stores that value in `config.anchor`, for example `{ "referenceSea": 0.38 }`.
**Re-roll** ranks the new seed’s candidates at that level. Turn the switch
off to rank at the current level again.

To import a map, choose **File → Import…** and select the complete
`.config.json` file. Studio rejects incomplete settings, extra fields
and study pins. Both automatic and held ranking work with [named saves](#save-a-map).

Steps that share a model input use its value directly. For example, changing
compression affects both mountain formation and glaciation. Standard’s river
density knob works differently. Its stage translates one choice into two
river thresholds when compiling the recipe.

1. Set **Size** to **Large**, enter map seed `-1486618096` and choose **Run**.
2. In **Explore**, select a hex. Drag to pan, scroll to zoom or choose
   **Fit to view**. With the map focused, use the arrow keys to move the selection.
   Coordinates start at the southwest. Hex `53:32` is tile 3125.
3. Under **Map layer**, switch from **Terrain** to **Woodland**. With the default settings,
   that tile has a minor river and a woodland index of 222/255.
   **Forecast** estimates resources and possible starting sites. The game
   determines actual placements. The preview uses map seed, dimensions,
   latitude bounds and recipe controls. Game settings and player choices
   do not determine the forecast.
4. Open **Layers** for the sediment field or **Pipeline** for the recipe
   graph. Return to **Explore** to continue at the same hex and zoom.
   These views share one run. Adjust a control and choose **Run** again,
   or **Re-roll** to edit the map seed and generate once.

## Compare two Heartlands previews

1. Start with the defaults on **Large**, map seed `-315697329`. Turn on
   **Keep continents** at 0.38 and choose **Run**. This holds the ranking
   level for future runs, including rerolls.
2. In **Explore**, choose **Pin preview** beside the map name. Raise
   **Sea datum** to 0.60 and run again. Switch between **Pinned** and
   **Draft** to inspect the same hex on either map.
3. With **Show changes** on, choose **Land and water** under **Compare field**.
   Markers show the transition from pin to draft on both maps. Hex `71:43`
   is one of 204 hexes that changed land status. Choose **River channels**
   to see the minor river disappear. Turn off **Show changes** to see the
   underlying map layer.

Hover over the map name to see the seed. Use **Pin preview** on another
finished draft to keep it too. **Pinned preview** chooses a reference by seed
and run number. Switch to **Pinned** to **Unpin** it. Up to four pins stay
in memory until you reload or replace the draft. Choosing a pin never changes
the editable draft or starts a run.

A draft edit hides the comparison until a successful run. Different seeds
or setups allow visual comparison on matching grids. To measure changes,
restore the pinned setup including both seeds and run again.
[Controlled geography](../../docs/projects/civ7-capability-realization/controlled-geography.md)
explains how to interpret a different continental candidate.

## Inspect preview changes

After a completed run, choose **Inspect preview changes** in the **Config**
header. The first result shows the baseline and any declared shared controls.
Expand a control to see its direct readers and the steps that consume their
outputs. This is a list of possible effects, not a prediction.

Keep the same draft and setup, change one setting and run again. Expand a
changed step to see its full compiled inputs. Without a pin, the tile counts
compare the current and previous completed previews. A selected pin supplies
the reference for a compatible new preview. Counts cover visible scalar tile
layers. They cannot verify placements in the game.

Multiple edits share one comparison. Changing either seed prevents measurement
against the old setup. Replacing the draft clears the references. Canceled
runs never become references.

For example, on Large map seed `-315697329` with Heartlands defaults, raising
**Sea datum** from `0.38` to `0.60` switches continental candidates from 2 to
0. The 2,059 land/water differences include that change of continent. With
the original sea datum, raising only **Forest recovery** from `1` to `1.5`
keeps candidate 2. The rainforest layer changes on 14 tiles while growth
potential and river channels stay fixed.

## Configure a draft for Play

Choose a recipe, then use **Game setup** to edit the game seed, leader,
civilization, difficulty, speed and start position. Set the map seed, size
and player count in the footer. **Run** previews the map. **Play** sends
the current draft, even if the last preview used different settings.

In local Studio, selecting a **Saved config** replaces earlier setup choices
and applies valid seeds and supported world settings. If Studio doesn’t
support the saved map size, it shows the size and player count your draft
keeps. You can edit both before choosing **Play**. The map you are editing
stays selected. Civ loads the file itself. Studio leaves game, map and
player choices inherited until you edit them. Make your overrides after selecting the file. For
example, change difficulty, start position and leader. The selector shows
**Custom**. The saved file remains unchanged. Reapply it to undo those edits.
If the roster is smaller than a configured player's slot, increase the player
count or choose a compatible setup. Civ checks which choices can be used
together when applying the draft.

From Civ’s main menu, choose **Play** once in the Game bar. If you lose
the reply, [check the submitted attempt](#recover-a-play-request).
Keep editing while you check. **Watch Civ VII** can show a turn without
identifying the loaded map. Return to the main menu before playing a
revision. Civ’s own Restart can reuse the previous draft’s map seed.

If Civ refuses a setting, check the attempt in the Game bar for the
affected choice or player. When available, **Setup confirmed before Start**
shows the size, player count, seeds and choices Civ reported for that request.
It cannot tell you which world loaded. Your current edits stay in Studio.

If Civ cannot use an add-on the file requires, Studio reports the problem
before loading the saved setup. Choose a file that uses available add-ons.
If the Controller check fails after loading, check the file’s add-ons
even if Civ VII Controller was enabled at the main menu. That check alone
cannot identify a missing add-on.

### Recover a Play request

Keep the submitting tab open. You can keep editing. In the Game bar,
check the request you sent, even if Civ already shows a turn.

- For one attempt, choose **Check original attempt**.
- For two, choose **Check latest attempt** for the most recent Play.
  After reload, also open **History and diagnostics** and choose
  **Check original attempt** for the earlier request. Studio needs a
  final result for both before you can start another game. Studio can
  finish a request even when Civ never confirms Start.

Checking never sends Play again. A missing receipt leaves the outcome
unknown. If **Withdraw pending request** appears, you can block a delayed
request that Studio has not yet accepted. An accepted request continues.
Check the same attempt if you lose the withdrawal reply.

If the local Studio host restarts, it can read a matching receipt but
cannot withdraw the old request. If the original host stopped without recording a final
result, checking cannot resolve the attempt. Play stays unavailable in
that tab. Keep the request history and your draft. Do not repeat Play to
recover a result.

## Clear game setup options

**No saved config** deselects the file but keeps its options. To remove
those options, open **Game setup**, choose **Clear options…** and confirm.
This clears the saved selection, map script and game, map and player
overrides from this draft only. It leaves both seeds, World settings,
the map recipe and saved files alone.

**Undo clear** restores the setup without reverting later seed or World
edits. It remains available until you change setup options, replace the
draft or reload. Neither action starts a preview. Choose **Run** to
refresh it.

## Compare a preview with a diagnostic dump

**File → Export…** downloads the current map config. Setup stays in Studio.
After **Run** finishes, open **Preview inputs and limits** beside the World
status. Copy the map ID, both seeds, map size ID and player IDs in order.
History copies just the map seed.

For example, start with a fresh **Studio Current** draft, Standard size and
six players. Set **Seed** to `-456` and **Game seed** to `123`. Run and
check both values, then export without editing. From the download directory,
run the linked CLI with the values shown for that preview. Choose an unused
filename for the JSON receipt.

```sh
civ7 mapgen diagnostics dump --config-file ./studio-current.config.json \
  --map-size MAPSIZE_STANDARD --map-seed=-456 --game-seed=123 \
  --players 0,1,2,3,4,5 --output-root ./runs > preview-123.json
```

For an unedited shipped preset you can use `--map-id` in place of
`--config-file`. Use the file for edits. Compare `inputs.recipeId`, `inputs.mapId`,
`inputs.effectiveConfigDigest` and `receipt.planFingerprint`. For a file,
`inputs.configFileSha256` identifies the bytes you supplied.

To [check which starts moved](../../docs/system/libs/mapgen/how-to/diagnose-with-viz-dumps.md#did-the-starting-positions-change),
change only **Game seed** to `789` and run again. Use the same exported
file for both dumps. The grid marks seats, so keep the player IDs in order.

Use your displayed game seed even if the map seed matches this example.
Changing setup or opening another draft with the same ID clears the input
readout. Run again and export the new draft.

If Studio warns about option overrides, the dump command cannot supply them.
Empty player option records are fine.
The two simulations can report different reasons for unavailable values.
Matching inputs alone cannot establish identical results or a live game outcome.

## Open a map

**Map** shows your current draft. Select it to see bundled maps, available
offline. In a [local draft session](#local-draft-session), choose **Open project maps**
to read the daemon’s map sources once. If some files cannot be read,
Studio shows a warning and lists the maps it could load. Check the source,
recipe and ID before choosing. Two recipes can use the same map ID, and
a bundled map can differ from its project copy.

**Replace draft** opens the displayed copy and discards unsaved map edits.
Setup and seeds stay the same. Cancel to keep editing. Open the list again
to see newer files. Opening a copy writes nothing. Studio remembers the
version you opened, including the name and description. If an earlier
Save timed out, use **Check status** for that request before saving again.

**Import…** replaces the draft with a complete config file and keeps your
seeds and setup. If you select another file while the first is loading,
only the latest selection can open. Cancelling the file picker leaves a
pending import alone. If you edit the draft, change a seed or open another
map during the read, Studio keeps your newer work. Select the file again
if you still want to replace the draft.

## Check installation

After opening or saving a project map, select **Check installation** under
**Map**. Studio compares the installed files with the full catalog the saved
project would produce, including the menu and other maps. You can keep
editing. The check excludes unsaved changes and writes nothing.

- **Matched** means the files agreed at the displayed time. It does not
  confirm a particular Save or tell you what a running game loaded.
- **Differed** can mean another map or the menu changed. Your map may still
  be present.
- If the **project copy changed or was removed**, open the project list
  again to review it. Replacing your draft discards unsaved changes.
- If the check was **unavailable**, try again later.

The result clears when you replace the map, submit a Save, reconnect or
receive an operation update. For an unresolved Save, use **Check status**
to look up the original request.

## UI components and Storybook

The studio's presentational surface is
**`@civ7/mapgen-studio-ui`** (`packages/mapgen-studio-ui`) — a real workspace
package with a compiled dist, generated `.d.ts`, and a compiled stylesheet. The
app imports it like any dependency; its theme/fonts seams feed this app's
Tailwind compile (`plugins/web/app/mapgen-studio/src/index.css`).

- **Storybook workbench** — package-hosted, stories co-located in the package
  `src/`: `nx run mapgen-studio-ui:storybook`. The app has zero story files;
  `packages/mapgen-studio-ui/test/storybook/EXCLUSIONS.md` records which app-side
  hosts (StudioShell, StudioProviders, DeckCanvas, CanvasStage) deliberately
  stay unstoried.
- **Design sync** uses the private converter and configuration under
  `scripts/mapgen-studio/`. Run `nx run 'mapgen-studio-ui:"design-sync:check"'`
  for the local check. See the [operator notes](../../scripts/mapgen-studio/.design-sync/NOTES.md).

## Check a React change

Start with the action an author takes and the result they should see.
Keep draft and operation state in the [web plugin](../../plugins/web/app/mapgen-studio/src/).
Pass the reusable UI its values and callbacks.

- For editor behavior, add a regression under [the Studio tests](test/) and
  run `nx run mapgen-studio:test`. For example, the [shortcut test](test/controllers/useKeyboardShortcuts.test.tsx)
  presses Ctrl+Enter while React is preparing another draft. Only the
  visible editor should handle Run until the replacement commits.
- For a reusable control, run `nx run mapgen-studio-ui:test` and exercise its
  story with the keyboard. Check what keeps focus after Escape and whether
  the user can reopen the control without a pointer.
- Run `nx run civ7-workspace:lint` for Biome checks such as hook order,
  dependencies and list keys. CI also checks project imports, types, tests
  and the built worker. For changes to focus, canvas interaction or worker
  loading, run the [browser check](#verify-the-browser-experience) separately.

## Verify the browser experience

Run from the workspace root after a frozen Bun install. Use the repository
Node version and a local Chrome installation.

| Command | What it exercises |
| --- | --- |
| `bunx nx run mapgen-studio-ui:storybook` | Interactive component workbench on loopback port 6006. |
| `nx run mapgen-studio-ui:build-storybook` | Packaged stories under `packages/mapgen-studio-ui/dist/storybook`. |
| `bunx nx run web-mapgen-studio:check:worker` | Check the preview with Web Worker types, without page or Node globals. Included in `check`. |
| `bunx nx run mapgen-studio:verify:browser` | Build Studio and Storybook, check the worker bundle, then use Stagehand to exercise the stories and run an offline preview while repeated Export notifications are visible. Import the exported file over a different draft. |
| `nx run mapgen-studio:test:shared` | Recover a named Save across a daemon restart in the open editor, then start autoplay in the Game bar and stop it through the built CLI. |
| `nx run mapgen-studio:test:run` | Try and revise a draft through the authenticated Local API and compiled Controller. Uses the built editor, a disposable Mods directory and simulated game bindings. No game or player profile is required. |

The desktop check serves the built editor in [local authoring mode](#local-draft-session).
It changes the mantle mesh from eight to nine plates
without saving. With two cells per plate, the completed previews must have
16 and 18 mesh sites. The check compares the worker inputs with the draft,
then checks the Start request, the installed script's embedded input and
the compiled program digest. A matching manifest header alone cannot
detect a stale recipe.

The desktop check opens the built editor on the same listener as the Local
API. It drops a Play reply, edits the draft and restarts the host on the
same port. It checks the original Play after reload, then interrupts a
Save and recovers it in the submitting tab. A separate tab opened at
`/maps/draft` sees the draft and theme without inheriting either request.
The fixture counts admissions and verifies installed scripts for both writes.

Separate fault tests use a Vite proxy to simulate two different lost replies.
If the browser loses the Start response, [check the submitted attempt](#recover-a-play-request)
even if a turn is visible.

If the operation finished without a reply from the game and Studio sees
a live turn, keep editing and use **Run** to preview your changes. The Game
bar shows **Map unverified**. Open **History and diagnostics** to inspect
the missing reply or check again. To start a new game, return to Civ’s main
menu first. If Studio loses the turn, the warning returns. Check Civ
directly before choosing **Play**. A missing
reading cannot tell you whether Civ is at the menu.

The test simulates a turn while the author previews the second draft.
It then drops the reading and checks that only an explicit Start sends
the new draft. **In progress** means the daemon received the request.
After a further edit and reload, both attempts must still be recoverable
without losing the edit. Neither preview nor a Start reply proves which
world loaded in Civ.

The shared check verifies that a new draft offers only **Save & Deploy As**
for writing, starts with a blank name and sends one create request for
“River Trial” through a test proxy that can delay specific requests.
While the test holds the catalog read open, the CLI sees the same
request. The daemon refuses a conflicting autoplay start, closes its event
stream, finishes the Save and shuts down. A replacement daemon listens
at the same address.

The test holds the editor’s status request until it checks that the old
selection remains and the Game bar has withheld **Saved**. After the exact
lookup succeeds, Studio selects “River Trial” and enables Save again.
The CLI confirms the same request. Save opens zero Tuner connections.

The fixture contains copies of the authored maps and an empty Mods
directory. The daemon renders the catalog and installs it under its own
claim. The check verifies that the installed scripts match the shipped
catalog plus River Trial. It also compares the River Trial script with
the saved config and the built map program. The test uses a disposable
installation and never loads the mod in Civ VII.

The Game bar then connects to a loopback fixture running the built Controller
with simulated game globals. Reviewing Start makes no changes. One explicit
Start survives a reconnect with the turn action panel absent. The CLI checks
the receipt and current activity, then stops autoplay. Studio shows the same
Start ID after Stop. This explicit Chrome check runs outside the ordinary
check and does not verify a live game or use a game profile.

The offline browser check owns short-lived loopback previews and a fresh headless
Chrome profile. It needs no model key, running game, daemon or dev server.
It toggles and restores Show grid in Storybook, then edits and restores
the generation seed in Studio. The static preview checks that the editor
sends no Local API requests. The connected Game bar and the offline
editor must show Run in Game as unavailable with no launch action. A
second Game bar story pairs an uncertain Run with a later successful Save.
The check verifies that the Run still shows its own request and diagnostics
with **Draft edited** visible. In Studio, the check runs the built preview,
verifies that a binary grid reaches the editor and waits for the editor
to return to Ready. It compares the displayed preview limits with the
worker's report. Opening **Pipeline** twice must load the graph once and
preserve the edited seed, map canvas, selected stage and expanded steps.
The check repeats this switch with a proxy that refuses requests locally
to verify the connection error leaves both tabs usable.
The same shipped worker
must change both river-class and projected-mask grids for Earthlike Tiny at
dense river settings, then recover the original grids at normal density.
This tests the offline path, not native equivalence. Missing worker and RPC
paths must not serve the app shell. These are offline checks, not evidence
for a deployed server or game communication. The browser target is
explicit and uncached; it is not a dependency of the ordinary check.

### Editor and daemon

Use **Run** in the footer to preview the map offline. In **Standalone preview**,
use **File** to import or export a complete config. Studio keeps local setup
and seed controls and makes no Local API requests. Project maps, saved game
configurations, Save & Deploy and live controls require the Local API.

Open **Pipeline** to inspect the authored dependencies of the selected
recipe, including its stages, steps and artifact diagnostics. Studio loads
the graph shipped with the preview worker on first use, even when
the Local API is unavailable. If that graph is missing or belongs to another recipe, Pipeline
reports it as unavailable. Switch back to **Map** to continue with the same
draft and preview.

A step can use a single setting, several settings or none. When the settings
share a top-level field, Studio can focus that field. Choose **Show All Steps**
to edit the remaining settings. Otherwise the full form stays available.
**Explore** appears when the finished run supplies an inspection view.
Layers come from the run’s published data. A recipe can finish without
publishing a visual layer.

For **Play**, use a [local draft session](#local-draft-session). The
[API-only daemon](../civ7-daemon/src/runtime/composition.ts) started by
`nx run civ7-daemon:start` does not offer draft Start, even with a live
connection and a Mods directory.

Expand the Game bar to see the live turn and the latest run. Open
**History and diagnostics** to recheck an acknowledged Start, check an
earlier attempt or copy the shared run’s diagnostics. The Save & Deploy
request ID is also there. When Studio receives a running receipt, it follows
that request and its diagnostics ID in shared activity. A matching final
result updates the attempt automatically. If the reply was lost or the tab
reloaded, use **Check** to verify the saved attempt. **Check** also retrieves
the setup details recorded before Start.
**Run outcome uncertain** means Studio has a receipt
but cannot confirm the outcome. Check the request ID. Shared activity can
show another caller’s run. If the game acknowledged Start, it may already
have started. Checking the attempt only reads its status. Starting a new
game sends a separate request. A live turn, a saved config and a finished browser
preview cannot establish which map loaded. Failed and cancelled requests
keep their own labels. Studio reads the current snapshot after the
initial handshake and each operation invalidation. It never retries the
launch. Copying diagnostics includes only public receipt details for a
matching record.

Use **Watch Civ VII** in the Game bar to request observations.
Choose **Stop watching Civ VII** to release that subscription and clear any reported seeds. The passive
operation stream never starts live reads. The Game bar shows the observed
turn. The game view can reload or the connection can change on the same turn. Studio
announces the change and keeps the notice visible for that turn. Expand the
bar for details. **Draft unchanged** and **Draft edited** compare the editor
revision with a past Run. They cannot identify the map loaded in the game,
even if the seeds match.

At a turn, expand the Game bar and choose **Read Civ seeds** for one
observation. **Copy Civ seeds** copies both signed values with their labels,
turn and UTC time. Copy before leaving the game. Studio keeps the reading
as turns advance and clears it on another read, a disconnect or a change
of game or connection. If either value is unavailable, neither is shown.

These are Civ settings. On a native Restart of a Studio draft, Civ can
display a new map seed while the script [uses the original one](../../docs/projects/civ7-capability-realization/native-execution.md#the-local-authoring-loop).
To preview that combination, keep the submitted draft's map seed and use
the new game seed. Reading or copying never changes the draft.
**Use both seeds** applies the displayed pair together. If you edited or
replaced the draft since the read, Studio keeps your edits. Read again
before applying. Choose **Run** to preview when ready.

Use **Review autoplay start** in the Game bar or **Check autoplay start**
under **History and diagnostics** to read the previous autoplay request.
A confirmed start can already have finished. Check the live game separately. **Start new autoplay** uses the
current game settings and the exact decision you reviewed. If the game
changes or another caller acts first, review again. Losing a reading,
disconnecting or observing active autoplay also cancels a pending review
and removes the Start offer. Check again after recovery, even if the same
game returns. **Stop Civ7 autoplay**
uses the current live game and needs no start review.

Before sending a start, Studio keeps its request ID in this tab's session
storage. If the reply is lost, use **Check autoplay start** after reconnecting or
reloading. A missing receipt leaves the request unresolved. A historical
receipt identifies that attempt only. Check again for the current decision.
Studio never sends another start on its own.

### Save a map

Studio waits for the daemon’s greeting and current operations to identify
the same instance before it sends a Save. You can keep editing offline.

For a new recipe draft, open **Save & Deploy** and choose **Save &
Deploy As…**. Enter a name and select **Save**. The initial “Studio Current”
label is for preview. Studio keeps the draft unnamed across edits and reloads
until you choose a name and the Save succeeds. Cancel leaves the draft alone.

After the first Save, **Save & Deploy** uses the current map ID.
An existing project map must still match the copy you opened or last
saved, including its metadata.
If you opened a project map or confirmed a Save, deleting that source
also blocks replacement, even after a reload. Bundled maps and named
imports can create a missing file under their existing ID.

Export includes only the working map. If you export an unnamed draft
from offline Studio, the connected editor asks for a name on first Save.
A portable file or restored standalone draft with the recipe’s original
ID, name and description has no evidence of a chosen name. Studio keeps
the edits and asks you to name it. You can deliberately enter the same
name. A map opened from the project or confirmed by Save keeps its identity.

Studio keeps the draft and its starting copy together in browser storage.
Open tabs keep their own edits. Reloading restores the last draft stored
by any tab at this address. Save checks the currently connected project.
The browser copy cannot identify which project you originally opened.

If Studio restores an older draft or cannot verify its starting copy,
the Save menu shows **Save & Deploy As** as the only save option. You
can still edit, preview and export the draft. Save a new map to keep
your edits, or reopen the project map to start over.

If another author saves first, Studio keeps your edits. Use **Save &
Deploy As** to keep both versions before reopening the other author's
map. Choose a distinct name. "My Map" and "My Map!" produce the same
ID. Within the selected recipe, choose an ID distinct from the current
named draft, shipped maps and saved files.

Each deployment replaces the installed catalog with the current project
copies of the shipped maps plus the selected map if it is not one of
them. Saving a second custom map leaves the first in **Open project maps**,
not in that installation. To install the first again, reopen it and choose
**Save & Deploy**. You do not need to change it first. Installation does
not tell you which map a running game loaded.

### Recover a Save

Before sending a Save, Studio records the request in the submitting tab's
session storage. If it cannot record the request, it sends nothing.
The record includes the request
ID, the original daemon instance and start time, whether you chose to create
or update, the draft you sent and, for an update, the version you
started from. A matching ID in the active or recent
list can belong to another submission. Studio checks the original details
against the stored receipt before adopting a recovered result, even when
the same daemon responds. A replacement daemon can confirm the original
receipt for the same caller, game endpoint, source and installation.
That receipt records what the original Save installed. Another writer may
have changed the files since then.

In the original editor, a confirmed Save can update the baseline without overwriting later
edits, renaming an imported file or displacing another active operation.
If Studio cannot confirm a match, the outcome stays unknown. Use **Check
status** when available. Studio never resubmits a Save automatically.

A failed Save can leave either result unknown. Before saving again, check
the parts Studio could not confirm.

- **Save status unknown** means the project copy needs review. Choose
  **Export…** from the Save menu (**File** during review) to keep your
  edits. Export keeps only the current draft. Use **Open project maps**
  to look for the submitted map ID, shown in **Previous Save** when
  available. Replacing the draft discards unsaved edits. The list cannot
  show private recovery copies. Ask the checkout owner to
  [preserve and compare all copies](../../docs/projects/civ7-capability-realization/habitat-architecture.md#if-another-editor-saves-during-publication-or-recovery)
  for that ID before staging files or cleaning up.
- **Deployment status unknown** means you should check the deployment
  output and installed files separately, even if the project copy was
  restored. Once you open a project copy, [Check installation](#check-installation)
  compares the current files with the project catalog. It cannot confirm
  what that Save installed.

After a reload, the current draft may come from another tab. **Previous
Save** checks the submitted map separately. It never renames the draft,
changes its starting copy or repeats the write. Open a project map to
edit that copy, or choose **Keep draft for Save As** to keep editing
without updating the old file. This choice survives reloads and failed
saves until you open a project copy or successfully save the draft as a new map.

A damaged record cannot confirm a result. Closing the tab or clearing
browser storage can discard the record altogether. Neither cancels a
Save. Check the project and installation before deciding what to do next.

### Local draft session

From the repository root, run

```sh
nx run mapgen-studio:dev --outputStyle=stream
```

Use `--outputStyle=stream` so Nx prints the URL even when the terminal
captures output. Open [Studio on this computer](http://127.0.0.1:5173/)
unless the command prints a different address. Nx builds the
editor and starts its Local API. Keep that terminal open while editing.
Stop the session with Ctrl+C after pending operations finish. Opening
Studio never launches Civ VII or installs a mod.

Run the same command again from this checkout to find the running editor.
The second command checks the editor and daemon, prints the existing URL
and exits. The original terminal owns shutdown. Keep the original tab to
check a pending Save or Play after reload. A new tab can see shared activity
but has no submission record of its own.

Choose a recipe and edit your draft. **Run** generates a browser preview.
To play an unsaved draft, [install Civ VII Controller](../../docs/process/CIV-DEVELOPMENT-HOST.md#install-the-controller)
and enable it in **Additional Content > Add-ons**. This is the only add-on
**Play** requires. Leave Civ VII at the main menu with local Tuner access
enabled. **Play** replaces only the Controller’s registered draft script,
`{civ7-controller}/maps/studio-run.js`. Its UI and registration stay in place.
To try an edit, return to Civ's main menu and choose **Play** in Studio
again. Leave Civ running. In-game **Restart** uses the installed script;
it does not fetch new edits from the editor.
**Save & Deploy** updates a named map separately. If a reply is lost,
check the original attempt before making another request.

On macOS, Studio looks under `~/Library/Application Support/Civilization VII`
for `Mods` and `Saves/Single`. If the installation directory is missing,
the editor and preview still work. The daemon leaves the directory absent
and withholds draft Start. Correct the path and restart Studio after
installing the Controller. The game still has to accept the setup.

### Where the editor is served

**Local host.** One loopback listener serves the built editor and its
`/rpc` route at `http://127.0.0.1:5173`. If another process owns that port,
startup fails and leaves the process alone. To choose a different port,
set `STUDIO_DEV_PORT` and leave `CIV7_STUDIO_API_PORT` unset.

Studio stores the editable draft and theme per browser origin. Export
your map config before changing origins. Keep the submitting tab open
to recover a pending Save or Play. After a restart, reload that tab at
the same address. Studio checks the original Save automatically. For
Play, [check each restored attempt](#recover-a-play-request). Checking either request leaves
later edits intact. Shared activity alone cannot identify your submission.

For a nonstandard installation, set absolute paths before starting Nx.
`CIV7_MODS_DIR` selects an existing Mods directory and
`CIV7_SAVED_CONFIGS_DIR` selects saved configurations.
`CIV7_APP_RESOURCES_DIR` supplies installed setup definitions in addition
to the repository resource mirror.
Keep these settings consistent for repeat invocations and the CLI.
Leave `CIV7_LOCAL_API_URL` and `CIV7_LOCAL_API_TOKEN` unset for discovery.

Nx shares the daemon across invocations. Only the first launcher builds
the editor, in a private session directory so another build cannot replace
the active worker. A private Unix socket under `.mapgen-studio` introduces
the [CLI](../../docs/system/cli/OPERATIONS.md) to the daemon in memory.
Discovery checks the OS account, physical checkout, installation,
selected roots and port. If any of those change, finish pending work and
restart Studio. The browser reads the route from the editor’s HTML and
sends same-origin requests to `/rpc`. The host checks their origin.
The bearer token stays out of browser code and files. The daemon's
authenticated greeting reports whether it offers draft Start.

The daemon keeps receipts under the OS account home in `.local/state/civ7`.
Check a pending operation against its original request. Restarting Studio
or changing checkouts does not make a retry safe.

**Frontend development.** Use `nx run mapgen-studio:hmr` for Vite source
reloads. Without `CIV7_LOCAL_API_TOKEN`, it serves the browser-only editor.
For a separately managed Local API, supply the same explicit host token
to HMR and `nx run civ7-daemon:start`. This development proxy does not
advertise draft Start. Never put a daemon token in a Vite client variable.

**Static Railway build.** Use the repository root as the build directory
and [`apps/mapgen-studio/src/railway.json`](src/railway.json) as the
project configuration. The root pins are [Node 26.15.1](../../.nvmrc)
and [Bun 1.5.0](../../.bun-version). The configured build runs
`bun run nx run mapgen-studio:build --outputStyle=static` from that root.
The start command changes to `apps/mapgen-studio` and runs
[Caddy](src/Caddyfile) to serve `dist`. This gives the editor and offline
preview only. It provides no Local API, installation or game access.

To check a hosting change, load and refresh a nested document path such as
`/studio/world/43`. Check the JS, CSS and worker resolved by that page
against the built files, then run an offline preview. This checks hosting,
not a promise of a saved-world route. An absent asset, an unknown RPC path
or a JSON request for that same path must never receive the editor HTML.
