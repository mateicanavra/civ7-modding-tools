import { cpSync, symlinkSync } from "node:fs";
import * as NodeFileSystem from "@effect/platform-node/NodeFileSystem";
import * as NodePath from "@effect/platform-node/NodePath";
import { Effect, FileSystem, Layer, Path, type Scope } from "effect";
import packageJson from "../../package.json";

const platform = Layer.merge(NodeFileSystem.layer, NodePath.layer);

export function runScoped<A, E>(
  program: Effect.Effect<A, E, FileSystem.FileSystem | Path.Path | Scope.Scope>
) {
  return Effect.runPromise(program.pipe(Effect.scoped, Effect.provide(platform)));
}

export const cliHome = Effect.fnUntraced(function* (directory?: string) {
  const fs = yield* FileSystem.FileSystem;
  const raw = yield* fs.makeTempDirectoryScoped({ directory, prefix: "civ7-managed-cli-" });
  // The child sees a physical cwd even when TMPDIR goes through a symlink.
  return yield* fs.realPath(raw);
});

export const linkWithFakeHost = Effect.fnUntraced(function* (home: string) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const root = yield* path.fromFileUrl(new URL("../../", import.meta.url));
  const app = path.join(home, "checkout/apps/cli");
  yield* fs.makeDirectory(app, { recursive: true });
  // Node's copy filter excludes both native adapters before the fixture becomes executable.
  const adapter = "dist/src/runtime/adapters/launch.js";
  const processAdapter = "dist/src/runtime/adapters/game-process.js";
  const excluded = new Set([path.join(root, adapter), path.join(root, processAdapter)]);
  for (const part of ["bin", "dist", "package.json", "oclif.manifest.json"]) {
    cpSync(path.join(root, part), path.join(app, part), {
      recursive: true,
      filter: (source) => !excluded.has(source),
    });
  }
  symlinkSync(path.join(root, "node_modules"), path.join(app, "node_modules"), "dir");
  yield* fs.writeFileString(
    path.join(app, adapter),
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
  yield* fs.writeFileString(
    path.join(app, processAdapter),
    `
      import { appendFileSync } from "node:fs";
      export async function observeGameProcess() {
        appendFileSync("probes", "count\\n");
        return { status: "observed", count: 1 };
      }
    `,
    { flag: "wx" }
  );
  const linked = path.join(home, "fixture-cli");
  yield* fs.symlink(path.join(app, packageJson.bin.civ7), linked);
  return linked;
});
