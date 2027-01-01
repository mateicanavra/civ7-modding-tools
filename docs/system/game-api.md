# Look up a Civ VII game call

Use `@civ7/game-api` to find a script in a particular build of Civ VII
and see what TypeScript knows about it. You can do this without installing
the game. For live actions, Studio sends requests through the
[Local API](ARCHITECTURE.md#studio-and-map-deployment).
[Controller](direct-control/GAME-DOOR-INVARIANT.md)
checks what the running game allows.

## Why does Civ use a call that TypeScript cannot find?

Suppose you want to place silver on a hex. Civ's map script calls
`ResourceBuilder.canHaveResource`, but TypeScript cannot find
`ResourceBuilder`. First identify the build and the declaration for the
script that makes the call. Run this from the repository root with
[the workspace version of Bun](../process/CONTRIBUTING.md#prerequisites).

```sh
git rev-parse HEAD:.civ7/outputs/resources
(cd packages/civ7-game-api && bun -e '
import { provenance } from "@civ7/game-api/provenance";
import config from "@civ7/game-api/map-resolution" with { type: "json" };
const { applicationVersion, steamBuildId } = provenance.receipt.sourceSnapshot;
console.log(applicationVersion, steamBuildId);
console.log(config.compilerOptions.paths["/base-standard/maps/resource-placement-common.js"]);
')
```

Git prints the resource commit pinned by this checkout. Bun prints the build
recorded in the [generation receipt](../../packages/civ7-game-api/src/provenance.ts) and a path relative
to `packages/civ7-game-api/src`. To look up another map helper, replace the
script ID with a key from [the map module list](../../packages/civ7-game-api/src/map-resolution.json).

The [placement helper declaration](../../packages/civ7-game-api/src/generated/modules/Base__modules__base-standard__maps__resource-placement-common.d.ts)
exports `placeResourcesWithBlueNoise`. The game supplies the
`ResourceBuilder` object that the helper uses internally.

If you only know a method name, [check out the pinned resources](../process/resources-submodule.md#daily-usage)
and search the shipped map scripts.

```sh
git -C .civ7/outputs/resources grep -n -F 'ResourceBuilder.canHaveResource' HEAD -- 'Base/modules/*/maps/*.js'
```

Take the path between `HEAD:Base/modules` and the line number as the
script ID. In
`/base-standard/maps/resource-placement-common.js`, the helper passes
`true` as the fourth argument. The
[map adapter](../../packages/mapgen-game/src/adapter.ts) checks for the method and
passes `false` in its own `canHaveResource`. Copying one caller would lose
that distinction. The [map type test](../../packages/civ7-game-api/test/contract/map-script.typecheck.ts)
deliberately expects the native method to be undeclared. Use the adapter
for placement. Leave the generated declaration alone.

For a placement result, follow `placeResourceIntent` in the adapter.
It can reject the candidate before writing. After writing, it reads the
resource back and reports `mismatch` if the hex contains the wrong type.
It reports `placed` only when the types match.

## Choose the script context

The [package root](../../packages/civ7-game-api/src/index.ts) exports metadata. Type-check each script
against its own [declaration entry](../../packages/civ7-game-api/package.json). These entries have no
JavaScript to load at runtime.

| Where the script runs | TypeScript entry | Example to check |
| --- | --- | --- |
| Map generation | `@civ7/game-api/map-script` | [Map scripts exclude UI elements](../../packages/civ7-game-api/test/contract/map-script.typecheck.ts) |
| Main menu and setup | `@civ7/game-api/app-ui/shell` | [The shell includes `fxs-button` and excludes `screen-benchmark`](../../packages/civ7-game-api/test/contract/app-ui-shell.typecheck.ts) |
| In-game UI | `@civ7/game-api/app-ui/game` | [The game includes `screen-benchmark`](../../packages/civ7-game-api/test/contract/app-ui-game.typecheck.ts) |

For a UI action, [search shipped callers in the catalog](direct-control/MAP-START-EVIDENCE.md#find-related-controls-in-the-pinned-build).
That query reads the shipped JavaScript observations. The catalog keeps
source map observations separate. A missing result can mean the scan
skips that call form. A match identifies a caller without promising a
return type or a live binding. The [Game API type test](../../packages/civ7-game-api/test/contract/civ7-v8.typecheck.ts)
shows how to check a selector without bundling the catalog.

## Check the generated API offline

After [checkout setup](../process/resources-submodule.md#one-time-setup-per-checkout),
run these from the repository root.

```sh
bunx --no-install nx run civ7-api-materializer:api:check
bunx --no-install nx run civ7-game-api:check:contract
```

The first check validates the snapshot receipt and compares the generated
tree with what the materializer would produce. Look for `"status": "current"`.
The second checks [each TypeScript context separately](../../packages/civ7-game-api/project.json),
including the names that must stay unavailable.

If the first check fails, [compare the checked-out revision with the pin](../process/resources-submodule.md#daily-usage)
before changing anything. If your installed game has a newer patch, these
checks still describe the pin. [Comparing an installation](../process/resources-submodule.md#compare-or-refresh-an-installed-build)
is a separate maintenance task.
