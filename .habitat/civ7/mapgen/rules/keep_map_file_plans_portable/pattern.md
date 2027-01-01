---
level: error
---
# Keep map file plans portable

A map author or renderer returns file data. The command that receives the
output root applies the plan. Both may use the same plan type, but only
the command can load the writer or the filesystem. Keep the game program
and compiler out of the planner's runtime imports. Build tools can supply
the compiled program as data.

This check covers direct module references in the selected roles.
Registration and setup are portable data contracts, not game entry points.
Artifact tests inspect the emitted host and the resulting mod.

```grit
language js(typescript)

pattern map_file_plan_runtime_binding() {
  or { import_specifier(), export_specifier() } as $item where {
    ! $item <: r"^type\s+[\s\S]*"
  }
}

or {
  import_statement(source=$source) as $edge,
  export_statement(source=$source) as $edge where { $source <: string() },
  `import($source)` as $edge,
  `require($source)` as $edge
} where {
  $source <: r"^[\x60\"']?(?:@civ7/plugin-files(?:/generated-file-plan)?|(?:node:)?fs(?:/promises)?|esbuild(?:/.+)?|@civ7/mapgen-game/.+|\./(?:adapter|compiler|hooks|loader|official)(?:\.js|\.ts)?|(?:[^\"\x27]*/)?(?:map-script|tools|base-standard)/.+)[\x60\"']?$",
  ! $source <: r"^[\x60\"']?@civ7/mapgen-game/(?:registration|setup)[\x60\"']?$",
  ! $edge <: r"^(?:import|export)\s+type\b[\s\S]*",
  ! $edge <: within type_query(),
  ! $edge <: `import type { $items } from $source`,
  or {
    $edge <: contains map_file_plan_runtime_binding(),
    ! $edge <: contains or { import_specifier(), export_specifier() },
    $edge <: r"^import\s+[\w$]+\s*,[\s\S]*"
  }
}
```

## Matches Fixture

```typescript
// @filename: packages/mapgen-game/src/index.ts
export { register } from "./loader.js";

// @filename: packages/orison-heartlands/src/map.ts
import { register } from "@civ7/mapgen-game/loader";
import { buildMapProgram } from "@civ7/mapgen-game/compiler";

// @filename: packages/example-map/src/authoring/catalog.ts
import { applyGeneratedFilePlan as emit } from "@civ7/plugin-files/generated-file-plan";

// @filename: apps/example-map-mod/src/runtime/file-plan.ts
export { writeFile } from "node:fs/promises";

// @filename: packages/map-realization/src/index.ts
import "./map-script/program.js";
import { createMap } from "./map-script/entrypoint.js";
export { build } from "./tools/build.js";
export * from "./map-script/adapter.js";
const compiler = require("./tools/compiler.js");
const bundler = await import("esbuild");

// @filename: packages/example-map/src/authoring/plan.ts
import { build } from "esbuild";
```

## Ignores Fixture

```typescript
// @filename: packages/orison-heartlands/src/map.ts
import { map, type Proposal } from "@civ7/mapgen-game";

// @filename: packages/example-map/src/authoring/catalog.ts
import type { GeneratedFilePlan as Plan } from "@civ7/plugin-files/generated-file-plan";

export const emptyCatalog: Plan = { files: [], exclusiveSets: [] };

// @filename: packages/map-realization/src/index.ts
import type { MapScriptInput } from "./map-script/input.js";
import { buildMapModFilePlan } from "@civ7/mapgen-game/registration";
import { studioDraftSetup } from "@civ7/mapgen-game/setup";
import { renderModInfo } from "@civ7/mod-format";
const source = 'import "/base-standard/maps/map-globals.js";';

// @filename: apps/example-map-mod/src/runtime/file-plan.ts
import { type GeneratedFilePlanFile } from "@civ7/plugin-files/generated-file-plan";

export function render(content: string): GeneratedFilePlanFile {
  return { relativePath: "map.js", content };
}
```
