# Swooper map realization

The release app calls `buildSwooperCatalogModFilePlan({ configs })` for the shipped catalog or
a selected save. For the optional **Swooper Studio Map** companion, the release app calls
`buildSwooperStudioMapModFilePlan()`. The daemon calls `buildSwooperRunGeneratedModFilePlan(manifest)`
for a Studio Run. Each function synchronously returns a file plan. Callers own paths, writes,
installation claims and cleanup.

The companion depends on `swooper-maps`. It starts with the shipped Earthlike script at
`maps/studio-run.js`, uses the native seed and carries no Run request identity. A Run replaces
only the script bytes. The Add-Ons label, map name, description and sort order stay fixed
across drafts. The companion’s localization tags live outside the catalog’s `LOC_MAP_*`
namespace so custom maps can coexist with it.

The package builds after `swooper-physics:build:standard`. It compiles the typed game entry once
and embeds its ESM bytes as a string in `dist/index.js`. The catalog supplies an admitted
configuration and catalog hashes. The game supplies the native seed. A Run authenticates the
manifest, repeats Standard admission and supplies the requested seed and five correlation fields.
Each script starts with an optional Run header, then one line of JSON data and the shared program.
Only the game evaluates the program and its static Civ7 imports.

## Offline qualification

Run the package build before the contract, semantic and type checks. The tests read the
emitted package through its public root. Each Bun suite runs separately to isolate module mocks.
The river and elevation probe builders use the same private compiler settings with test-only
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
