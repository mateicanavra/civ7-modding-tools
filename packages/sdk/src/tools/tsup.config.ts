import { defineConfig } from "tsup";

const shared = {
  tsconfig: "tsconfig.json",
  target: "esnext",
  clean: false,
} as const;

/** Build both loaders from the same public API and emit its shared declarations only once. */
export default defineConfig([
  {
    ...shared,
    entry: {
      index: "src/index.ts",
    },
    format: ["esm"],
    dts: true,
  },
  {
    ...shared,
    entry: {
      index: "src/index.ts",
    },
    format: ["cjs"],
    dts: false,
  },
]);
