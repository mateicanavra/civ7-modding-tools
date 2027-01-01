# Local Civ Development

Use this guide for the tooling platform on one development machine with an
existing Civilization VII installation. It covers workspace builds, Studio,
studies and local game diagnostics. One-time machine setup, migration and
recovery records are private operational material, not product documentation.

## Prepare The Workspace

Use the Bun version in `packageManager` and Node version in `engines.node`
from [package.json](../../package.json). Install Gitleaks 8.28.0 from its official
release or a trusted package manager for the existing privacy check.

From the repository root:

```sh
node --version
bun --version
git status --short --branch
git submodule update --init .civ7/outputs/resources
bun install --frozen-lockfile
```

The pinned resource mirror supplies the current game contracts. Initialize
optional reference submodules only when the selected work needs them. Follow
[Graphite](GRAPHITE.md) and preserve unrelated local changes.

For the editor, start with [Studio and studies](#studio-and-studies).
Local Play and CLI exit need the [Controller](#install-the-controller).
For general development, inspect the targets and build the projects you need.

```sh
nx show project civ7-cli --json
nx show project map-releases --json
nx show project mapgen-studio --json
nx run-many -t build -p civ7-cli,map-releases,mapgen-studio
```

After building, use `bun apps/cli/bin/run.js <args>` from the repository root.
The optional `civ7-cli:link:global` target makes the `civ7` command available.
The launcher is Bun-owned, not a Node entrypoint. See the
[CLI execution matrix](../system/cli/OPERATIONS.md#execution-matrix).

## Install the Controller

**Local Play needs one add-on: Civ VII Controller.** It supplies the
shell and game controls and registers one draft script for every recipe.
You do not have to save a map or install a catalog first. Browser preview
needs no mod. To play a named map manually in Civ, install just its
[standalone release](../PRODUCT.md) instead.

From the repository root, set `CIV7_MODS_DIR` to your existing Mods
directory. [Close Civ](#deploy-and-restart) before updating the add-on.
Inspect the destination first. [Mod replacement](../system/cli/OPERATIONS.md#mod-replacement)
replaces the entire Controller folder, including the last playtest script.
Keep your edits in Studio or export them before reinstalling.

```sh
export CIV7_MODS_DIR='/absolute/path/to/Mods'
nx run-many -t build -p civ7-cli,civ7-controller-mod
bun apps/cli/bin/run.js mod manage list --dir "$CIV7_MODS_DIR"
bun apps/cli/bin/run.js mod manage deploy --dir "$CIV7_MODS_DIR" \
  --input apps/civ7-controller-mod/dist/mod --id civ7-controller
```

1. Enable [local Tuner access](#local-game-diagnostics). [Open Civ](#deploy-and-restart) and
   check **Additional Content > Add-ons > Civ VII Controller**. Enable it
   if necessary. An earlier **Swooper Studio Map** add-on can stay disabled.
2. Leave Civ at the main menu. Start [local Studio](../../apps/mapgen-studio/README.md#local-draft-session)
   with the same Mods directory. Pick a recipe, configure the draft and
   choose **Play** once.
3. To try another draft, return to the main menu and choose **Play** again.
   The daemon updates only `maps/studio-run.js` inside Controller.
   Do not redeploy the mod, relaunch Civ or save a named map for each edit.

A new registration or a Controller UI update can require reopening Civ.
If Studio reports a missing or mismatched installation, check the selected
Mods directory and Controller build. A matching folder proves installation,
not that the current shell has loaded it.

## Studio And Studies

Start or reopen the local editor and its Local API from the same checkout:

```sh
nx run mapgen-studio:dev --outputStyle=stream
```

Open the printed URL (default `http://127.0.0.1:5173/`). Choose **Run** and
check for a completed preview and a nonblank map. Preview needs no mod or game.
For **Play**, [install the Controller](#install-the-controller).

The [editor and CLI](../../apps/mapgen-studio/README.md#where-the-editor-is-served)
use the same host. For a different port, set `STUDIO_DEV_PORT` in both
shells. Keep the submitting tab and address for any pending Save or Play.
When operations finish, stop the first launcher with Ctrl+C.

For a bounded physical-network comparison, select a new output directory outside
Git and run the definition-owned study:

```sh
: "${STUDY_OUTPUT:?Set STUDY_OUTPUT to a new output directory outside Git}"
/usr/bin/time -l bun packages/swooper-physics/src/tools/compare-coherence.ts \
  --output "$STUDY_OUTPUT" --size huge --seed 1018 --variants baseline
```

Retain configuration, source/resource identity, completion status, timing,
memory and output digests with the study. Keep physical model results,
generated diagnostic views, native screenshots and gameplay witnesses distinct.
See [MapGen workstreams](../../.agents/skills/civ7-mapgen-workstream/SKILL.md)
for the existing owner and verification boundaries.

## Local Game Diagnostics

For CLI diagnostics, enable `EnableTuner 1` in the installed game's existing
`AppOptions.txt` `[Debug]` section while Civ is stopped, preserving unrelated
settings. Enable development modules or panels only when the selected workflow
needs them. See the
[operational debugging skill](../../.agents/skills/civ7-operational-debugging/SKILL.md)
for configuration and scripting-state selection.

The [Tuner reads](../system/cli/OPERATIONS.md#game-commands) use
`127.0.0.1`. Set `CIV7_TUNER_PORT` if your local listener uses a port
other than 4318. Use the built workspace CLI on the game machine.

```sh
bun apps/cli/bin/run.js game health --state "App UI" --json
```

Require `ok: true` and the intended state. Discovery can succeed at the
main menu without an active game. It does not verify Controller activation.

In the English desktop menu, **Additional Content > Add-ons** owns mod
enable/disable choices. To load a saved map setup, open **New Game**, advance
to **Game Setup > Advanced Settings**, and use the **Load Configuration** icon
in **Advanced Options**, then **Local > Load**. The completed setup hub also
offers that icon. Inspect the map script, size and seeds before launching;
loading a configuration does not prove map generation.

## Deploy And Restart

Check the [installed files](../system/cli/OPERATIONS.md#mod-replacement)
before reopening Civ. A new [standalone map or pack](../system/mods/map-releases.md)
is discovered at startup. If Civ is stopped on macOS,
[`civ7 game launch`](../system/cli/OPERATIONS.md#launch-civ-vii-on-macos)
asks Steam to open it without Studio or Tuner. Check the main menu
separately.

Save progress before leaving a match. If you replaced an already registered
map script, use
[Restart](../system/cli/OPERATIONS.md#request-one-single-player-restart)
in the current match. For an edited Studio draft, use **Play** from the
main menu. Restart can reuse the old draft.

To close Civ from the main menu, choose **Exit** or use
[`civ7 game exit --now`](../system/cli/OPERATIONS.md#exit-civ-vii-from-the-main-menu)
through the Local API and Controller. Both request the same action. If the
menu stays open after `sent`, do not send another request. The macOS Quit
dialog belongs to a different action. It is not a missing confirmation
for **Exit**.

Before updating the Controller, settings or databases, verify that the
original process stopped and no replacement is running. A Tuner disconnect
is inconclusive. See the [game action guide](../../.agents/skills/civ7-operational-debugging/references/graceful-exit.md)
to recover a lost reply or distinguish a clean shutdown from a crash.

## Inspect Results

Use [Local Study Viewers](LOCAL-VIEWERS.md) for retained images, physical flow
views and milestone publication. Serve only the intended static artifact root,
not repository source, Studio RPC or game-control endpoints. Keep actual
addresses, service state and instance records outside Git.

## Store Civ7 Work

- Keep product code and its durable documentation in this repository. Keep
  admitted notebook source and historical research source packets in the
  private notebook source repository under its source admission rules.
- Keep original art assets, delivery bundles, and accepted human-facing
  receipts in the Civ7 folder in iCloud Drive. Follow the asset's redistribution
  terms. Keep third-party packages and restricted inputs in private local
  custody when the applicable terms or access boundary are unverified.
- Keep raw native evidence, sealed runtime artifacts, unpublished numerical
  results, and viewer rollback records in their private local evidence homes.
  Record exact destinations, identities, and verification in the private
  host ledger. Preserve distinct receipts for product source, installed build,
  and published output.
- Use task folders for scratch. Before retiring a task folder, verify the
  kept bytes and record their destination. When consolidating a viewer staging
  tree, preserve the exact relative path set, differing bytes, and source
  revision. Verify reconstruction and current reader and rollback dependencies
  before treating the staged copy as disposable.
