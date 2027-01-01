# Use Studio with a local game

For a [preview](../../README.md#preview-a-world), you don't need a Civ VII
installation. For [regular single-player setup](../system/mods/map-releases.md#play-a-map),
install a map pack or standalone map. The steps here let you send
**unsaved edits** to a running copy of Civ or inspect it with the CLI.

## Prepare the workspace

[Prepare a checkout](CONTRIBUTING.md#getting-started) on the game machine.
Use the same [profile](../system/mods/map-releases.md#check-the-destination)
for the installer and the editor. Set the relevant
[Studio paths](../../apps/mapgen-studio/README.md#where-the-editor-is-served)
before starting the editor.

## Install the Controller

**Local Play needs one add-on: Civ VII Controller.** It supplies the
shell and game controls and registers one temporary script shared by all recipes.
You do not have to save a map or install a catalog first. Browser preview
needs no mod. To play a named map manually in Civ, install just its
[standalone release](../system/mods/map-releases.md#choose-a-release) instead.

From a [prepared checkout](#prepare-the-workspace), set `CIV7_MODS_DIR`
to the [absolute path of the game's Mods folder](../system/mods/map-releases.md#check-the-destination). [Close Civ](#deploy-and-restart) before updating the add-on.
Inspect the destination first. [Mod replacement](../system/cli/OPERATIONS.md#mod-replacement)
replaces the entire Controller folder, including the last playtest script.
Keep your edits in Studio or export them before reinstalling.

In a POSIX shell with `CIV7_MODS_DIR` set, run the following from the repository
root. In PowerShell use `$env:CIV7_MODS_DIR` for the path and put the deploy
command on one line without the backslash.

```sh
bunx --no-install nx run-many -t build -p civ7-cli,civ7-controller-mod
bun apps/cli/bin/run.js mod manage list --dir "$CIV7_MODS_DIR"
bun apps/cli/bin/run.js mod manage deploy --dir "$CIV7_MODS_DIR" \
  --input apps/civ7-controller-mod/dist/mod --id civ7-controller
```

1. Enable [local Tuner access](#local-game-diagnostics). [Open Civ](#deploy-and-restart) and
   check **Additional Content > Add-ons > Civ VII Controller**. Enable it
   if necessary. You don't need the old Swooper Studio Map add-on.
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

## Studio and studies

[Start the editor and Local API](../../apps/mapgen-studio/README.md#local-draft-session)
from the same checkout. For a custom port set `STUDIO_DEV_PORT` in
both shells. If another terminal can't find the session, check the
[host and installation](../../apps/mapgen-studio/README.md#where-the-editor-is-served).
Keep the original tab and address until pending operations finish.

Use [Local viewers](LOCAL-VIEWERS.md#compare-river-density) for a repeatable
study outside the game. To inspect a running game, continue below.

## Local game diagnostics

Studio **Play** and CLI calls to the running game need Tuner. Preview,
building and installing a mod do not. With Civ closed, open the existing
`AppOptions.txt` in the [game profile](../system/mods/map-releases.md#check-the-destination),
beside `Mods`. Under `[Debug]` set `EnableTuner 1` without a leading
semicolon. Leave other settings alone. See the
[game guide](../../apps/docs/official/guides/getting-started.mdx#settings)
for the setting and [operational debugging](../../.agents/skills/civ7-operational-debugging/SKILL.md)
for scripting states.

The [Tuner reads](../system/cli/OPERATIONS.md#game-commands) use
`127.0.0.1`. Set `CIV7_TUNER_PORT` if your local listener uses a port
other than 4318. Use the [built workspace CLI](../system/cli/overview.md#run-your-first-command) on the game machine.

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

## Deploy and restart

Check the [installed files](../system/cli/OPERATIONS.md#mod-replacement)
before reopening Civ. A new [standalone map or pack](../system/mods/map-releases.md)
is discovered at startup. If Civ is stopped on macOS,
[`bun apps/cli/bin/run.js game launch`](../system/cli/session-actions.md#launch-civ-vii-on-macos)
asks Steam to open it without Studio or Tuner. Check the main menu
separately.

Save progress before leaving a match. If you replaced an already registered
map script, use
[Restart](../system/cli/session-actions.md#request-one-single-player-restart)
in the current match. For an edited Studio draft, use **Play** from the
main menu. Restart can reuse the old draft.

To close Civ from the main menu, choose **Exit** or use
[`bun apps/cli/bin/run.js game exit --now`](../system/cli/session-actions.md#exit-civ-vii-from-the-main-menu)
through the Local API and Controller. Both request the same action. If the
menu stays open after `sent`, do not send another request. The macOS Quit
dialog belongs to a different action. It is not a missing confirmation
for **Exit**.

Before updating the Controller, settings or databases, verify that the
original process stopped and no replacement is running. A Tuner disconnect
is inconclusive. See the [game action guide](../../.agents/skills/civ7-operational-debugging/references/graceful-exit.md)
to recover a lost reply or distinguish a clean shutdown from a crash.

## Inspect results

Use [Local Study Viewers](LOCAL-VIEWERS.md) for retained images, physical flow
views and milestone publication. Serve only the intended static artifact root,
not repository source, Studio RPC or game-control endpoints. Keep actual
addresses, service state and instance records outside Git.

## Store Civ7 work

Keep the reproducible method, inputs that can be shared and tests with
the project. Store raw native evidence, private notebook sources, captures,
delivery bundles and deployment records outside Git. Follow the source's
redistribution terms. Keep product source, installed files and published
results distinguishable. Before discarding staging files, verify the
retained copy and check that a reader or recovery task doesn't need them.
See the [publication boundary](../DOCS.md#public-content-boundary).
