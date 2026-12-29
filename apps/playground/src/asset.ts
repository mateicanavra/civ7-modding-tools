import { statSync } from "node:fs";
import { join } from "node:path";

// Resolve required inputs before Mod.build clears the caller's output directory.
export function exampleAsset(name: string): string {
  const path = join(import.meta.dirname, "assets", name);
  if (!statSync(path, { throwIfNoEntry: false })?.isFile()) {
    throw new Error(`Missing playground asset: ${name}`);
  }
  return path;
}
