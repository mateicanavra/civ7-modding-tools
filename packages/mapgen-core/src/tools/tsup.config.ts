import { defineConfig } from "tsup";

/** Build the public SDK and declarations without embedding the game runtime. */
export default defineConfig({
  tsconfig: "tsconfig.json",
  // Named entries bypass tsup's unordered glob expansion, which changes bundled map bytes.
  entry: {
    index: "src/index.ts",
    "engine/index": "src/engine/index.ts",
    "authoring/index": "src/authoring/index.ts",
    "authoring/contracts": "src/authoring/contracts.ts",
    "authoring/schema/index": "src/authoring/schema/index.ts",
    "authoring/recipe/dag": "src/authoring/recipe/dag.ts",
    "compiler/normalize": "src/compiler/normalize.ts",
    "trace/index": "src/trace/index.ts",
    "testing/index": "src/testing/index.ts",
    "lib/math/index": "src/lib/math/index.ts",
    "lib/hash/index": "src/lib/hash/index.ts",
    "lib/log/index": "src/lib/log/index.ts",
    "lib/grid/index": "src/lib/grid/index.ts",
    "lib/plates/index": "src/lib/plates/index.ts",
    "lib/rng/index": "src/lib/rng/index.ts",
    "lib/noise/index": "src/lib/noise/index.ts",
    "lib/collections/index": "src/lib/collections/index.ts",
    "lib/mesh/index": "src/lib/mesh/index.ts",
  },
  format: ["esm"],
  target: "esnext",
  dts: true,
  clean: true,
  // Core stays runtime-neutral. Final Civ7 map bundlers own embedded-V8 compatibility.
  external: [/^\/base-standard\/.*/],
});
