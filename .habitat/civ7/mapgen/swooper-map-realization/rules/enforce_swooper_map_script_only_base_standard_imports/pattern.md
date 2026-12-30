---
level: error
---
# Keep official imports inside the embedded Swooper adapter

Only the game resolves these modules. The host renderer and both
producers consume the program as bytes. Grit receives absolute paths
and skips generated game declarations. A nested copy of the package
inside another project cannot acquire the adapter's permission.

```grit
language js(typescript)

$node where {
  $node <: includes "/base-standard/",
  $node <: or {
    `import $imports from $source`,
    `import $source`,
    `export { $exports } from $source`,
    `export type { $exports } from $source`,
    `export * from $source`,
    `import($source)`,
    `require($source)`
  } where {
    $source <: r".*/base-standard/.+",
    or {
      ! $filename <: r"^(?:.*/)?packages/swooper-map-realization/src/map-script/adapter\.ts$",
      $filename <: r"^(?:.*/)?(?:apps|packages|plugins|services|resources)/.+/(?:src|test|tools)/(?:.*/)?packages/.*"
    }
  }
}
```

## Matches fixture

```typescript
// @filename: packages/example/src/apps/demo-map-mod/src/runtime/map-script/demo.ts
import "/base-standard/maps/map-globals.js";

// @filename: apps/example-map-mod/src/runtime/map-script-extra/demo.ts
import "/base-standard/maps/map-globals.js";

// @filename: apps/example/src/runtime/map-script/demo.ts
import "/base-standard/maps/map-globals.js";

// @filename: apps/example-map-mod/src/build.ts
import "/base-standard/maps/map-globals.js";

// @filename: packages/example/src/runtime.ts
import { GameplayMap } from "/base-standard/maps/map-globals.js";

// @filename: packages/example/src/demo.ts
import "/base-standard/maps/map-globals.js";

// @filename: apps/example/src/demo.ts
import "/base-standard/maps/map-globals.js";

// @filename: packages/civ7-adapter/src/demo.ts
import "/base-standard/maps/map-globals.js";

// @filename: packages/example/src/types.ts
import type { GameplayMap } from "/base-standard/maps/map-globals.js";

// @filename: packages/example/src/runtime.d.ts
import { GameplayMap } from "/base-standard/maps/map-globals.js";

// @filename: packages/civ7-game-api/src/catalog.ts
import { GameplayMap } from "/base-standard/maps/map-globals.js";

// @filename: packages/example/src/source-prefix.ts
import { TerrainBuilder } from "Base/modules/base-standard/maps/map-globals.js";

// @filename: plugins/cli/topics/example/src/commands/example/runtime.ts
import { GameplayMap } from "/base-standard/maps/map-globals.js";

// @filename: packages/example/src/demo.tsx
import "/base-standard/maps/map-globals.js";

// @filename: packages/example/src/export-from.ts
export { GameplayMap } from "/base-standard/maps/map-globals.js";

// @filename: packages/example/src/dynamic.ts
await import("/base-standard/maps/map-globals.js");
```

## Ignores fixture

```typescript
// @filename: packages/swooper-map-realization/src/map-script/adapter.ts
import "/base-standard/maps/map-globals.js";

// @filename: plugins/cli/topics/example/test/commands/example/runtime.test.ts
const source = "/base-standard/maps/map-globals.js";

// @filename: packages/example/src/source-lookalike.ts
import "base-standard/maps/map-globals.js";

// @filename: packages/example/src/string-lookalike.ts
const source = "/base-standard/maps/map-globals.js";

```
