import { homedir } from "node:os";
import { graphSeedDirectory, parseResourceConfig, resolveResourceProfile } from "@civ7/config";
import { findProjectRoot } from "@civ7/plugin-files";
import { Effect, FileSystem, type Layer, Path } from "effect";

export type DataPlatform = Layer.Layer<FileSystem.FileSystem | Path.Path>;

/** Bind one profile to the command's filesystem. All paths share the same input snapshot. */
export const loadResourcePaths = Effect.fnUntraced(function* (options: {
  config?: string;
  profile?: string;
  installDir?: string;
}) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const cwd = process.cwd();
  // Workspace discovery stays with plugin-files, including its marker and precedence rules.
  const projectRoot = yield* Effect.try(() => findProjectRoot(cwd));
  const expandPath = (value: string) =>
    value === "~" || value.startsWith("~/") || value.startsWith("~\\")
      ? path.join(homedir(), value.slice(1))
      : value;

  const name = "civ.config.jsonc";
  const candidates =
    options.config === undefined
      ? new Set([path.join(cwd, name), path.join(projectRoot, name)])
      : [path.resolve(cwd, expandPath(options.config))];
  let file: string | undefined;
  let config: ReturnType<typeof parseResourceConfig> = {};
  for (const candidate of candidates) {
    const text = yield* fs.readFileString(candidate).pipe(
      Effect.catchIf(
        (error) => options.config === undefined && error.reason._tag === "NotFound",
        () => Effect.succeed(undefined)
      )
    );
    if (text === undefined) continue;
    file = candidate;
    config = yield* Effect.try(() => {
      try {
        return parseResourceConfig(text);
      } catch (error) {
        throw new Error(`${candidate}: ${error instanceof Error ? error.message : String(error)}`, {
          cause: error,
        });
      }
    });
    break;
  }
  const profile = yield* Effect.try(() =>
    resolveResourceProfile(config, {
      profile: options.profile,
      platform: process.platform,
      installDir: options.installDir,
    })
  );
  const projectPath = (value: string) => path.resolve(projectRoot, expandPath(value));
  return {
    projectRoot,
    projectPath,
    file,
    profile,
    installDir: profile.installDir ? path.resolve(cwd, expandPath(profile.installDir)) : "",
    archive: (override?: string) =>
      projectPath(override || path.join(profile.baseDir, profile.zipDir, profile.zipName)),
    extraction: (override?: string) =>
      projectPath(override || path.join(profile.baseDir, profile.unzipDir)),
    resources: (override?: string) =>
      projectPath(override || path.join(profile.baseDir, profile.resourceDir)),
    graph: (seed: string, override?: string) =>
      projectPath(
        override || path.join(profile.baseDir, profile.graphDir, graphSeedDirectory(seed))
      ),
  };
});
