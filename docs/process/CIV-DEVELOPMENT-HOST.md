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

For a local draft session, go directly to [Install the Studio mods](#install-the-studio-mods).
For general development, inspect the targets and build the projects you need.

```sh
nx show project civ7-cli --json
nx show project swooper-physics-mod --json
nx show project mapgen-studio --json
nx run-many -t build -p civ7-cli,swooper-physics-mod,mapgen-studio
```

After building, use `bun apps/cli/bin/run.js <args>` from the repository root.
The optional `civ7-cli:link:global` target makes the `civ7` command available.
The launcher is Bun-owned, not a Node entrypoint. See the
[CLI execution matrix](../system/cli/OPERATIONS.md#execution-matrix).

## Install the Studio mods

Browser preview needs no mods. [Saving a named map](../../apps/mapgen-studio/README.md#save-a-map)
installs the catalog without adding a permanent draft row. To try an unsaved
draft, prepare the catalog, Controller and optional Studio map before the
local session. No running game or Tuner connection is needed to install them.

After [workspace setup](#prepare-the-workspace), run these commands from
the repository root. Set `CIV7_MODS_DIR` to the absolute path of the
existing Mods directory you intend to use with the daemon.

```sh
export CIV7_MODS_DIR='/absolute/path/to/Mods'
nx run-many -t build -p civ7-cli,civ7-controller-mod,swooper-physics-mod
bun apps/cli/bin/run.js mod manage list --dir "$CIV7_MODS_DIR"
```

**On an empty installation**, run the following commands in order.
Stop on any failure. **On an existing installation**, read the update
instructions below first. Each `mod manage deploy` replaces its entire
target directory.

```sh
bun apps/cli/bin/run.js mod manage deploy --dir "$CIV7_MODS_DIR" \
  --input apps/swooper-physics-map-mod/dist/mod --id mod-swooper-maps
bun apps/cli/bin/run.js mod manage deploy --dir "$CIV7_MODS_DIR" \
  --input apps/civ7-controller-mod/dist/mod --id civ7-controller
SWOOPER_STUDIO_DEPLOY_MODS_DIR="$CIV7_MODS_DIR" nx run swooper-physics-mod:deploy:studio-map
```

The last command stages, checks and installs the starter once. It refuses
a missing or mismatched catalog and any existing Studio map destination.
Never use generic deployment to reset that folder over a draft.

### Complete or update an installation

- **Catalog** (`mod-swooper-maps`). Skip the first command if the catalog
  is current. A stock deployment removes a selected custom map from the
  installation. To keep it selected when updating, reopen that map in
  **Open project maps** and choose **Save & Deploy**. Earlier saved
  sources remain available in the project.
- **Controller** (`civ7-controller`). Run just the second command to
  install or refresh it. After an update, reopen Civ to load the new UI
  scripts.
- **Studio map** (`mod-swooper-studio-run`). Skip the third command if
  the map is already installed. The next explicit Studio Start supplies
  the edited script. If the folder exists but the map is missing in
  Add-Ons, check the directory and activation before changing any files.

If the Studio map is absent and the installed catalog includes a saved
map, use this **instead of the third command**. Replace `river-trial`
with the installed map ID. The installer reads the project source and
checks the entire installed catalog before adding the starter. If the
files differ, [check the installation](../../apps/mapgen-studio/README.md#check-installation)
before deciding whether to redeploy.

```sh
SWOOPER_STUDIO_DEPLOY_CONFIG_ID=river-trial \
SWOOPER_STUDIO_DEPLOY_MODS_DIR="$CIV7_MODS_DIR" nx run swooper-physics-mod:deploy:studio-map
```

### Check the three entries

Run `bun apps/cli/bin/run.js mod manage list --dir "$CIV7_MODS_DIR"` again
to confirm the three folders. In Civ, open **Additional Content > Add-ons**
and enable **Swooper's Physics-Based Maps**, **Civ VII Controller** and
**Swooper Studio Map**. Reopen Civ if needed for discovery. The starter
plays Earthlike with the game's seed. Seeing the row does not establish
which draft ran. Use the same `CIV7_MODS_DIR` for the
[local Studio session](../../apps/mapgen-studio/README.md).

## Studio And Studies

Inspect existing listeners before starting another Studio instance:

```sh
nx run mapgen-studio:dev
```

The frontend defaults to `http://127.0.0.1:5173` and its daemon to loopback port
`5174`. Generate a small case and check stage completion and a nonblank rendered
layer. An HTTP response alone does not verify browser generation. For a
local draft session, [prepare the mods](#install-the-studio-mods) first.
Stop the foreground server with Ctrl-C.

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

The [game commands](../system/cli/OPERATIONS.md#game-commands) use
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

For a new Studio draft, return to setup and use Studio to start it.
An in-game Restart uses the selected script. It does not send edits from
Studio. The CLI cannot restart Civ. If an application exit is required,
save your progress, use the game's Quit control and confirm the exit.
Verify the original process has exited before replacing settings or
databases. A Tuner disconnect alone cannot establish exit.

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
