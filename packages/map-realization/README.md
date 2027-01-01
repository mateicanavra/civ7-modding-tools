# Map realization

`mapHosts` declares the project directory, installation ID, shipped members
and file plan for each map recipe. `project.plan(configs)` registers the selected
envelopes in their own module. `draft.plan(manifest)` authenticates one Run,
selects its complete envelope and renders only the script for the registered Studio map.
The editor catalog and `host.draft` expose the same size and player limits.
Callers check `supportsStudioDraftSetup` from `@civ7/mapgen-catalog/editor` before
preparing a launch. Operations and Civ validate the selected options and roster.
Callers own paths, writes, installation claims and cleanup.

The Swooper release app retains `buildSwooperCatalogModFilePlan({ configs })`
for filename validation. Its named maps remain independent releases.

The Controller app calls `buildStudioControllerModFilePlan({ shell, game })` once
at build time. The resulting `civ7-controller` add-on includes both UI modules and
a playable Earthlike starter at `maps/studio-run.js`. The starter uses the native
seed and carries no Run identity. Studio Play requires only this add-on.

`studioControllerRegistration()` supplies the exact static manifest, database
and localization files for installation checks. It lists the two UI paths so
the host can verify both files exist and contain bytes. Play replaces only
the registered script. Its digest covers the entire script, including the Run
header, input and compiled program.

The Controller registers its own three Standard hazard IDs and localization
tags. Its starter and Standard drafts translate the original keys at native
lookup. Named maps retain the original keys, so both add-ons can load in
either order without inserting duplicate rows. Vanilla effects and Heartlands
use their usual lookups.

After `swooper-physics:build:standard`, the renderer compiles one typed game entry for each
host in `src/declarations.ts`. Each host declares its definition, emitted input and receipt
keys alongside its module settings. The renderer embeds the resulting ESM programs as strings
in `dist/index.js`. The catalog supplies an admitted
configuration and catalog hashes. The game supplies the native seed. A Run authenticates the
manifest, repeats the selected recipe’s admission and supplies the requested seed and five correlation fields.
Each script starts with an optional Run header, then one line of JSON data and the selected program.
The game supplies the native imports. Offline checks substitute test bindings for them.

## When to restart Standard in Civ or return to Studio

**To try another seed with a saved recipe**, select its named map in Civ.
Each generation reads Civ’s current map and game seeds. Restart can change
both. The Controller starter also works this way before its first Studio Run.

**To try an edited draft or choose a new map seed**, return to the main
menu, change the draft in Studio, preview it and start a new Run when
available. Check an uncertain submission before starting another one.

A Studio Run embeds the draft and its map seed. If Restart uses that same
script, a different native map seed alone leaves Standard’s calculation
seed unchanged. The script still reads Civ’s game seed on each generation.
That seed affects resource placement and breaks ties between starting sites.
The same Run identifiers can therefore accompany a different opening.

Compare the preview’s map and game seeds with the generated plan’s
`initialSetup.value.map.mapSeed` and `initialSetup.value.gameSeed`.
Also check recipe settings, map size, latitudes, player order and setup
options. When an option is unavailable in both environments, the recorded
reasons can differ and change the plan fingerprint. Compare actual map
layers separately to assess the world.

## Offline qualification

`nx run civ7-daemon:test:installed-program` exercises the installed Earthlike
catalog entry, Controller starter and Run scripts on Tiny with one player. It changes
the native map seed, then the game seed, under the same registered hooks.
Inspection stops at the Standard plan, before native terrain generation.

Run the package build before the contract, semantic and type checks. The tests read the
emitted package through its public root. Each Bun suite runs separately to isolate module mocks.
The river and elevation probe builders use the shared `@civ7/mapgen-game/compiler` settings with test-only
instrumentation. Their outputs stay under the package’s own `dist` directory.

In an isolated qualification checkout, build the two real consumers with normal caching.
Keep the input fixtures fixed for three passes.

1. Record the baseline.
2. Pipe the jittered Delaunay [strategy](../swooper-physics/src/domain/foundation/modules/mesh/ops/compute-mesh/strategies/jittered-delaunay/index.ts)
   through `node test/controls/implementation.mjs mutate`. Save stdout separately and check the
   diff before applying it. Only the minimum normalized plate count changes from two to three.
   Rebuild both consumers and record the result.
3. Use `restore` on the changed source and compare stdout with the original before restoring
   the file. Rebuild and record the restored result.

For each pass, verify the Standard and renderer bytes against `dist/program.json`. Add
`schemaSha256` for Standard’s `dist/recipes/standard.schema.json` and
`catalogProgramSha256` and `runProgramSha256` for the actual shipped and temporarily installed
scripts. Hash all bytes after the input line’s LF, including the final newline.
Pass the three objects in order as a JSON array on stdin to
`node test/controls/implementation.mjs verify`. The control rejects stale consumers, schema drift,
unchanged implementation hashes and incomplete restoration. The receipt stays in the build tree.
This check establishes artifact identity. Activation and in-game behavior require separate evidence.
