import { promises as fs } from "node:fs";
import { homedir } from "node:os";
import * as path from "node:path";
import { graphSeedDirectory, parseResourceConfig, resolveResourceProfile } from "@civ7/config";
import { findProjectRoot } from "@civ7/plugin-files";

function expandPath(value: string): string {
  return value === "~" || value.startsWith("~/") || value.startsWith("~\\")
    ? path.join(homedir(), value.slice(1))
    : value;
}

async function readConfig(cwd: string, root: string, explicit?: string) {
  const name = "civ.config.jsonc";
  const candidates =
    explicit === undefined
      ? new Set([path.join(cwd, name), path.join(root, name)])
      : [path.resolve(cwd, expandPath(explicit))];
  for (const file of candidates) {
    let text: string;
    try {
      text = await fs.readFile(file, "utf8");
    } catch (error) {
      if (explicit === undefined && (error as NodeJS.ErrnoException).code === "ENOENT") continue;
      throw error;
    }
    try {
      return { file, config: parseResourceConfig(text) };
    } catch (error) {
      throw new Error(`${file}: ${error instanceof Error ? error.message : String(error)}`, {
        cause: error,
      });
    }
  }
  return { file: undefined, config: {} };
}

/** Bind one profile to the command's filesystem. All paths share the same input snapshot. */
export async function loadResourcePaths(options: {
  config?: string;
  profile?: string;
  installDir?: string;
}) {
  const cwd = process.cwd();
  const projectRoot = findProjectRoot(cwd);
  const { file, config } = await readConfig(cwd, projectRoot, options.config);
  const profile = resolveResourceProfile(config, {
    profile: options.profile,
    platform: process.platform,
    installDir: options.installDir,
  });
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
}
