import assert from "node:assert/strict";
import { lstatSync, realpathSync } from "node:fs";
import { join } from "node:path";

// Bun can resolve a .js specifier to TypeScript. Require the actual emitted files.
function built(name: string) {
  const file = join(import.meta.dir, "../../dist", name);
  assert(lstatSync(file).isFile());
  assert.equal(realpathSync(file), file);
  return file;
}

export const { startDaemon }: typeof import("../../server.js") = await import(built("server.js"));
// Observe the same modules as the built server when counting desktop effects.
export const maps: typeof import("../../src/runtime/adapters/map-realization.js") = await import(
  built("src/runtime/adapters/map-realization.js")
);
export const storage: typeof import("../../src/runtime/adapters/operation-records.js") =
  await import(built("src/runtime/adapters/operation-records.js"));
export const targets: typeof import("../../src/runtime/adapters/target-ownership.js") =
  await import(built("src/runtime/adapters/target-ownership.js"));
