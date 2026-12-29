import { defineConfig } from "tsup";

/** Build the portable run format and its narrow launch and evidence entries. */
export default defineConfig({
  entry: [
    "src/index.ts",
    "src/launch-envelope.ts",
    "src/materialization-evidence.ts",
    "src/authorship-evidence.ts",
  ],
  format: ["esm"],
  target: "es2022",
  dts: true,
  clean: true,
});
