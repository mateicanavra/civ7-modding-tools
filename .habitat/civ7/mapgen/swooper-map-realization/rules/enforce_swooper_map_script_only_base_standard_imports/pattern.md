---
level: error
---
# Restrict base-standard imports to map scripts

Only the game loads `/base-standard/` modules. Keep these imports inside
the map-script runtime of a map release. Generated `@civ7/game-api` declarations
record the game surface but do not run it. Habitat excludes generated
sources before running Grit. Grit receives absolute paths. A matching map
runtime nested inside another source or test tree is not a release app.

```grit
language js(typescript)

or {
  `import $imports from $source`,
  `import $source`,
  `export { $exports } from $source`,
  `export type { $exports } from $source`,
  `export * from $source`,
  `import($source)`
} where {
  $source <: r".*/base-standard/.+",
  or {
    ! $filename <: r"^(?:.*/)?apps/[^/]+-map-mod/src/runtime/map-script/.*\.tsx?$",
    $filename <: r"^(?:.*/)?(?:apps|packages|plugins)/.+/(?:src|test|tools)/(?:.*/)?apps/.*"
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
// @filename: apps/example-map-mod/src/runtime/map-script/demo.ts
import "/base-standard/maps/map-globals.js";

// @filename: plugins/cli/topics/example/test/commands/example/runtime.test.ts
const source = "/base-standard/maps/map-globals.js";

// @filename: packages/example/src/source-lookalike.ts
import "base-standard/maps/map-globals.js";

// @filename: packages/example/src/string-lookalike.ts
const source = "/base-standard/maps/map-globals.js";

```
