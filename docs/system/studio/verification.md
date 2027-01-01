# Verify a Studio change

To edit a map, [start local Studio](../../../apps/mapgen-studio/README.md#local-draft-session).
To test a change, use the workspace [runtimes and resource snapshot](../../process/CONTRIBUTING.md#prerequisites)
and run the relevant commands from the repository root. Use
`bunx --no-install nx` for `nx` if it isn't on your path.

## Check a React change

Start with the action an author takes and the result they should see.
The [app](../../../apps/mapgen-studio/mapgen-studio.app.ts) selects the [Studio web plugin](../../../plugins/web/app/mapgen-studio/src/).
Keep draft state, the Local API client and the preview worker in the plugin.
Pass the [reusable UI](../../../packages/mapgen-studio-ui/) values and callbacks.
See the [design guide](../../../plugins/web/app/mapgen-studio/src/design/system.md).

| Change | Focused command | What to look for |
| --- | --- | --- |
| Editor behavior | `nx run mapgen-studio:test` | Add a [regression](../../../apps/mapgen-studio/test/) for the visible outcome, including transitions. |
| Shared control | `nx run mapgen-studio-ui:test` | Check keyboard activation and focus after dismissal. |
| Hooks or JSX | `nx run civ7-workspace:lint` | Check hook order, dependencies and list keys with Biome. |
| Worker imports | `nx run web-mapgen-studio:check:worker` | Type-check with worker globals and without page or Node globals. |
| Built editor | `nx run mapgen-studio:verify` | Verify the shipped worker and browser bundle. |

For example, the [keyboard test](../../../apps/mapgen-studio/test/controllers/useKeyboardShortcuts.test.tsx)
presses Ctrl+Enter while React is preparing another draft. Only the visible
editor should handle Run until the replacement commits. For Play, the
[transport tests](../../../apps/mapgen-studio/test/controllers/runInGameTransport.test.tsx) restore two
attempts and finish the latest first. Check that the Game bar directs the
author to the earlier request in **History and diagnostics**.

CI checks project imports, types, tests and the built worker. Check real
keyboard focus, canvas behavior and worker loading separately.

## UI components and Storybook

Run `nx run mapgen-studio-ui:storybook` to open the component workbench on
loopback port 6006. Exercise changed stories with the keyboard. For the
info card, dismiss it with Escape and reopen it with Enter and Space.
Check that Tab reaches the link. Run `nx run mapgen-studio-ui:build-storybook`
for the static workbench under `packages/mapgen-studio-ui/dist/storybook`.

Stories live beside the UI source. See the [app host exclusions](../../../packages/mapgen-studio-ui/test/storybook/EXCLUSIONS.md).
The package builds its own styles and declarations. Its theme and fonts
feed [Studio's stylesheet](../../../plugins/web/app/mapgen-studio/src/index.css).
For design sync, run `nx run 'mapgen-studio-ui:"design-sync:check"'`
and follow the [converter notes](../../../scripts/mapgen-studio/.design-sync/NOTES.md).

## Verify the browser experience

These explicit, uncached targets need local Chrome. The ordinary Studio
check doesn't run them. They use isolated fixtures and can't establish
what a live game loaded.

### Preview without a game

Run `nx run mapgen-studio:verify:browser`. The [Stagehand check](../../../apps/mapgen-studio/src/tools/verify-browser.ts)
builds on the packaged editor and Storybook. It starts loopback previews
with a fresh browser profile. No model key, running service or game is required.

- Toggle and restore **Show grid** in Storybook. The connected story without
  launch support must withhold Play. In the uncertain Run story, a newer
  successful Save must leave the Run's ID, diagnostics and **Draft edited** intact.
- The static editor must send no Local API requests and show standalone
  preview. Check a changed and restored seed, a Run during Export notices,
  a binary grid, **Ready** and agreement between the worker and displayed
  preview limits. Import the exported Standard file over Heartlands.
- Open Pipeline twice. Expect one graph load and the same seed, canvas,
  selection and expanded steps. Both views must remain usable when the
  proxy refuses requests. Missing worker and RPC paths must never return HTML.
- Verify that changing river density on Earthlike Tiny changes the river
  class and projected mask grids. Restoring normal density must restore
  both grids. Check [Heartlands](../../../apps/mapgen-studio/README.md#explore-heartlands-offline)
  for layer changes and camera retention.

<a name="recover-save-and-stop-autoplay-from-the-cli"></a>

### Verify Studio Save recovery and CLI activity

Run `nx run mapgen-studio:test:shared`. The [shared check](../../../apps/mapgen-studio/test/acceptance/studio-save.ts)
uses copies of project maps, an empty Mods directory and a proxy that
can delay requests.

1. Start with an unnamed draft. Expect only Save As for writing, a blank
   name and one create request for “River Trial”. While the catalog read
   waits, the CLI must see that request and the daemon must refuse a
   conflicting autoplay start.
2. Interrupt the event stream and restart the daemon on the same address.
   While Studio waits for the original Save receipt, the replacement
   daemon already lists the request as complete. Studio must keep the
   previous selection and withhold **Saved** until the exact lookup matches.
   Then expect River Trial and an enabled Save. The CLI reads shared
   activity with `game operations current --json`. Seeing the same ID there
   cannot settle the submission. Save must open zero Tuner connections.
3. Compare installed scripts with the shipped catalog plus River Trial.
   Check the new script against the saved config and built program.
4. With the built Controller and simulated game globals, review autoplay
   without starting it. Lose the reply to one explicit start, reconnect
   without the turn action panel, check the receipt and activity in the CLI
   and stop there. Studio should retain the same Start ID.

### Verify Play and lost replies

Run `nx run mapgen-studio:test:run`. The [desktop check](../../../apps/mapgen-studio/test/acceptance/studio-run.ts)
uses a disposable installation, the built editor and Controller, simulated
game bindings and the authenticated Local API.

- Change eight plates to nine without saving. At two cells per plate,
  expect 16 then 18 mesh sites. Compare worker inputs, submitted draft,
  installed script inputs and compiled program digest. A matching manifest
  header alone can hide a stale recipe.
- On one listener, drop a Play reply, edit and restart on the same port.
  Check the original Play after reload, then interrupt and recover Save.
  An independent tab at `/maps/draft` should see the draft and theme without
  either submission record. Count admissions and installed effects separately
  from HTTP deliveries. Chrome can redeliver after a socket closes.
- Distinguish a missing browser reply from a finished operation with no
  answer from Civ. Simulate a turn, preview a revision and drop the reading.
  Only an explicit Play may submit the revision. After another edit and reload,
  [check both attempts](../../../apps/mapgen-studio/README.md#recover-a-play-request) without losing the edit.

## Editor and daemon

The [local launcher](../../../apps/mapgen-studio/project.json) serves a private build so a concurrent
build cannot replace the active worker. The browser reads the host marker
in HTML and uses same-origin `/rpc`. The host checks origin. A private Unix
socket under `.mapgen-studio` introduces the CLI to that same daemon.
The bearer token stays out of the browser and files. The
[API-only daemon](../../../apps/civ7-daemon/src/runtime/composition.ts) doesn't offer draft Play.

Keep receipt checks separate from [current installation](../../../apps/mapgen-studio/README.md#check-installation).
The daemon stores receipts under `.local/state/civ7` in the account home.
The [Save recovery tests](../../../apps/mapgen-studio/test/controllers/saveRecovery.test.tsx) exercise
the tab's submission record. Match the original instance and start time,
request ID, create or update intent, submitted map and update baseline.
A replacement daemon must still match caller, endpoint, source and installation.
Reject the wrong target even with a matching ID. Leave later edits, replacement
documents and concurrent operations intact.

For Vite source reloads use `nx run mapgen-studio:hmr`. Without
`CIV7_LOCAL_API_TOKEN` it serves browser-only Studio. For a separate
Local API use the same explicit host token with HMR and
`nx run civ7-daemon:start`. This proxy doesn't offer draft Play.
Never put a daemon token in a Vite client variable.

## Static hosting

The [Railway configuration](../../../apps/mapgen-studio/src/railway.json) uses the repository root
and runs `bun run nx run mapgen-studio:build --outputStyle=static`.
[Caddy](../../../apps/mapgen-studio/src/Caddyfile) serves `dist` from `apps/mapgen-studio`.
This gives standalone preview without project or game access.

To check routing, load and refresh a nested document path such as
`/studio/world/43`. Compare JS, CSS and the worker with the build and
run an offline preview. This tests fallback routing only. An absent asset,
an unknown RPC path or a JSON request for that path must never receive
the editor HTML.
