import { cpSync, mkdirSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import packageJson from "../../package.json";

export function linkWithFakeHost(home: string) {
  const root = fileURLToPath(new URL("../../", import.meta.url));
  // Physically omit both real host adapters, even when running the linked binary.
  const app = join(home, "checkout/apps/cli");
  mkdirSync(app, { recursive: true });
  const adapter = "dist/src/runtime/adapters/launch.js";
  const processAdapter = "dist/src/runtime/adapters/game-process.js";
  for (const part of ["bin", "dist", "package.json", "oclif.manifest.json"]) {
    cpSync(join(root, part), join(app, part), {
      recursive: true,
      filter: (path) => path !== join(root, adapter) && path !== join(root, processAdapter),
    });
  }
  symlinkSync(join(root, "node_modules"), join(app, "node_modules"), "dir");
  writeFileSync(
    join(app, adapter),
    String.raw`
      import { appendFileSync, existsSync } from "node:fs";
      export async function launchGame() {
        const status = existsSync("calls") ? "already-running" : "requested";
        appendFileSync("calls", status + "\n");
        return { status };
      }
    `,
    { flag: "wx" }
  );
  writeFileSync(
    join(app, processAdapter),
    `
      import { appendFileSync } from "node:fs";
      export async function observeGameProcess() {
        appendFileSync("probes", "count\\n");
        return { status: "observed", count: 1 };
      }
    `,
    { flag: "wx" }
  );
  const linked = join(home, "fixture-cli");
  symlinkSync(join(app, packageJson.bin.civ7), linked);
  return linked;
}
