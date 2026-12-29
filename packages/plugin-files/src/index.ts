import { execFileSync, spawn } from "node:child_process";
import type { Dirent } from "node:fs";
import * as fsSync from "node:fs";
import * as path from "node:path";

function dirIsWorkspaceRoot(dir: string): boolean {
  // Workspace root = nearest package.json declaring workspaces.
  const pkgPath = path.join(dir, "package.json");
  if (fsSync.existsSync(pkgPath)) {
    try {
      const raw = fsSync.readFileSync(pkgPath, "utf8");
      const parsed = JSON.parse(raw) as { workspaces?: unknown };
      if (parsed && typeof parsed === "object" && "workspaces" in parsed) return true;
    } catch {
      // Ignore invalid manifests and keep looking in the parent directory.
    }
  }

  return false;
}

export function findProjectRoot(startDir: string): string {
  let currentDir = path.resolve(startDir);
  while (currentDir !== path.parse(currentDir).root) {
    if (dirIsWorkspaceRoot(currentDir)) {
      return currentDir;
    }
    currentDir = path.dirname(currentDir);
  }
  throw new Error("Could not find project root. Are you in the monorepo?");
}

export interface ZipOptions {
  projectRoot: string;
  srcDir: string;
  out: string;
  verbose?: boolean;
  include: readonly string[];
  exclude: readonly string[];
}

export interface UnzipOptions {
  projectRoot: string;
  zip: string;
  dest: string;
}

export interface OperationSummary {
  archiveSizeBytes: number;
  uncompressedSizeBytes: number;
  outputPath: string;
}

export interface CopySummary {
  copiedFiles: number;
  skippedEntries: number;
  errors: number;
}

export interface DirectoryCopyOptions {
  filter?: (relativePath: string, dirent: Dirent) => boolean;
  preserveSymlinks?: boolean;
  onCopy?: (fromPath: string, toPath: string) => void;
}

function execSpawn(cmd: string, args: string[], cwd?: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { cwd, stdio: ["ignore", "inherit", "inherit"] });
    p.on("close", (code) => {
      if (code !== 0) return reject(new Error(`${cmd} exited with code ${code}`));
      resolve();
    });
    p.on("error", (err) => reject(err));
  });
}

async function readUncompressedSize(zipPath: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const p = spawn("unzip", ["-l", zipPath], { stdio: ["ignore", "pipe", "ignore"] });
    let out = "";
    // Only the final summary is needed, even for a large game installation.
    p.stdout.on("data", (d) => {
      out = (out + d.toString()).slice(-1024);
    });
    p.on("error", reject);
    p.on("close", (code) => {
      if (code !== 0) return reject(new Error("The ZIP archive is empty or unreadable."));
      const last = out.trim().split("\n").pop() ?? "";
      const size = last ? parseInt(last.trim().split(/\s+/)[0] ?? "0", 10) : 0;
      resolve(Number.isFinite(size) ? size : 0);
    });
  });
}

/** Resolve aliases before comparing a future output with an existing input. */
function canonicalPath(file: string): string {
  const absolute = path.resolve(file);
  let ancestor = absolute;
  while (!fsSync.lstatSync(ancestor, { throwIfNoEntry: false })) {
    const parent = path.dirname(ancestor);
    if (parent === ancestor) throw new Error("No existing parent for " + file);
    ancestor = parent;
  }
  return path.resolve(fsSync.realpathSync.native(ancestor), path.relative(ancestor, absolute));
}

function contains(directory: string, candidate: string): boolean {
  const rel = path.relative(directory, candidate);
  return !path.isAbsolute(rel) && rel !== ".." && !rel.startsWith(`..${path.sep}`);
}

// Git records a submodule before it is initialized. Never rely on a .git marker alone.
function archiveDestination(projectRoot: string, output: string): string {
  if (!path.isAbsolute(projectRoot) || !path.isAbsolute(output)) {
    throw new Error("Archive operations require absolute paths.");
  }
  const dest = canonicalPath(output);
  const root = canonicalPath(projectRoot);
  if (contains(dest, root) || dest.split(path.sep).some((name) => name.toLowerCase() === ".git")) {
    throw new Error("Cannot replace the project or its Git metadata.");
  }
  const modules = path.join(root, ".gitmodules");
  if (fsSync.existsSync(modules)) {
    const config = execFileSync(
      "git",
      ["config", "--file", modules, "--no-includes", "--null", "--list"],
      {
        encoding: "utf8",
      }
    );
    for (const entry of config.split("\0")) {
      const [key, value] = entry.split("\n");
      if (!/^submodule\..+\.path$/.test(key) || !value) continue;
      const submodule = canonicalPath(path.resolve(root, value));
      if (contains(dest, submodule) || contains(submodule, dest)) {
        throw new Error("Archive output overlaps a configured Git submodule: " + value);
      }
    }
  }
  if (fsSync.existsSync(path.join(dest, ".git"))) {
    throw new Error("Refusing to replace a Git checkout.");
  }
  if (fsSync.lstatSync(path.resolve(output), { throwIfNoEntry: false })?.isSymbolicLink()) {
    throw new Error("Refusing to replace a symlink destination.");
  }
  return dest;
}

/** Create a new archive without reading a profile or destroying the previous one on failure. */
export async function zipResources(options: ZipOptions): Promise<OperationSummary> {
  const { srcDir, out, include, exclude } = options;
  if (!srcDir || !fsSync.existsSync(srcDir)) {
    throw new Error(`Source directory not found: ${srcDir}`);
  }
  const target = archiveDestination(options.projectRoot, out);
  if (contains(canonicalPath(srcDir), target)) {
    throw new Error("Use an absolute archive path outside the source directory.");
  }
  if ([...include, ...exclude].some((pattern) => pattern.startsWith("-") || pattern === "@")) {
    throw new Error("Expected ZIP file patterns, not options.");
  }
  const outputDir = path.dirname(out);
  fsSync.mkdirSync(outputDir, { recursive: true });
  const staging = fsSync.mkdtempSync(path.join(outputDir, ".civ7-zip-"));
  const archive = path.join(staging, "resources.zip");
  try {
    const args = ["-r", "-X", "-D"];
    if (!options.verbose) args.push("-q");
    args.push(archive, ".");
    if (include.length) args.push("-i", ...include);
    else if (exclude.length) args.push("-x", ...exclude);
    await execSpawn("zip", args, srcDir);
    const archiveSizeBytes = fsSync.statSync(archive).size;
    const uncompressedSizeBytes = await readUncompressedSize(archive);
    fsSync.renameSync(archive, out);
    return { archiveSizeBytes, uncompressedSizeBytes, outputPath: out };
  } finally {
    fsSync.rmSync(staging, { recursive: true, force: true });
  }
}

// The ZIP or source directory can depend on a link inside the old output even
// when its final real path is outside. Keep the old tree until both outputs commit.
async function replaceResources(
  dest: string,
  source: string,
  prepare: (files: string, stage: string) => Promise<void>,
  publishDownload?: (stage: string) => void
): Promise<void> {
  const input = fsSync.statSync(source);
  const output = () => fsSync.lstatSync(dest, { throwIfNoEntry: false });
  const existing = output();
  if (existing && !existing.isDirectory()) throw new Error("Expected a resource output directory.");
  const parent = path.dirname(dest);
  fsSync.mkdirSync(parent, { recursive: true });
  const stage = fsSync.mkdtempSync(path.join(parent, ".civ7-stage-"));
  const files = path.join(stage, "files");
  const previous = path.join(stage, "previous");
  let preserve = false;
  try {
    await prepare(files, stage);
    const incoming = fsSync.lstatSync(files);
    const current = output();
    if (existing?.dev !== current?.dev || existing?.ino !== current?.ino) {
      throw new Error("The resource destination changed during staging.");
    }
    if (existing) fsSync.renameSync(dest, previous);
    let promoted = false;
    try {
      const next = fsSync.statSync(source, { throwIfNoEntry: false });
      if (next?.dev !== input.dev || next.ino !== input.ino) {
        throw new Error("Keep the source path outside the extraction destination.");
      }
      fsSync.renameSync(files, dest);
      promoted = true;
      publishDownload?.(stage);
    } catch (error) {
      try {
        if (promoted) {
          const installed = output();
          if (installed?.dev !== incoming.dev || installed.ino !== incoming.ino) {
            throw new Error("Resource output replaced during publication.");
          }
          fsSync.renameSync(dest, files);
        }
        if (existing) {
          if (output()) throw new Error("Target occupied.");
          fsSync.renameSync(previous, dest);
        }
      } catch (rollback) {
        preserve = true;
        throw new AggregateError(
          [error, rollback],
          existing
            ? "Could not restore resources. Recover the previous directory from " + previous
            : "Resource output changed during rollback. Inspect " + stage
        );
      }
      throw error;
    }
  } finally {
    if (!preserve) fsSync.rmSync(stage, { recursive: true, force: true });
  }
}

async function extractResources(zip: string, files: string): Promise<void> {
  fsSync.mkdirSync(files, { mode: 0o700 });
  await execSpawn("unzip", ["-q", "-o", zip, "-d", files]);
  if (fsSync.readdirSync(files).some((name) => name.toLowerCase() === ".git")) {
    throw new Error("A resource archive must not supply Git metadata.");
  }
}

export async function unzipResources(options: UnzipOptions): Promise<OperationSummary> {
  const { projectRoot, zip: sourceZip, dest: destDir } = options;
  if (!fsSync.existsSync(sourceZip)) {
    throw new Error(`Source zip not found: ${sourceZip}`);
  }
  const target = archiveDestination(projectRoot, destDir);
  if (!path.isAbsolute(sourceZip) || contains(target, canonicalPath(sourceZip))) {
    throw new Error("Use an absolute archive path outside the extraction destination.");
  }

  // Do not clear a working resource set until the entire archive has extracted.
  const uncompressedSizeBytes = await readUncompressedSize(sourceZip);
  const archiveSizeBytes = fsSync.statSync(sourceZip).size;
  await replaceResources(target, sourceZip, (files) => extractResources(sourceZip, files));
  return { archiveSizeBytes, uncompressedSizeBytes, outputPath: destDir };
}

/** Publish caller-selected resource files, never an entire checkout or its metadata. */
export async function stageResourceFiles(options: {
  projectRoot: string;
  source: string;
  archive: string;
  siteRoot: string;
  publicDir: string;
}): Promise<"archive" | "directory" | "missing"> {
  const { projectRoot, source, archive, siteRoot, publicDir } = options;
  const stat = (file: string) => fsSync.lstatSync(file, { throwIfNoEntry: false });
  const zipped = stat(archive);
  if (zipped && !zipped.isFile()) throw new Error("Expected a resource ZIP file.");
  if (!zipped) {
    const directory = stat(source);
    if (!directory) return "missing";
    if (!directory.isDirectory()) throw new Error("Expected a resource directory.");
    // A configured but uninitialized Git submodule can be an empty directory.
    if (!fsSync.readdirSync(source).some((name) => !name.startsWith("."))) return "missing";
  }

  const site = canonicalPath(siteRoot);
  const base = canonicalPath(publicDir);
  if (!contains(site, base) || base !== path.resolve(site, path.relative(siteRoot, publicDir))) {
    throw new Error("Resource output must stay under the selected site without symlinks.");
  }
  const dest = archiveDestination(projectRoot, path.join(base, "resources"));
  const input = canonicalPath(source);
  if (contains(input, base) || contains(dest, input) || contains(dest, canonicalPath(archive))) {
    throw new Error("Resource output overlaps its input.");
  }
  const download = archiveDestination(projectRoot, path.join(base, path.basename(archive)));
  const current = stat(download);
  if (canonicalPath(archive) === download || (current && !current.isFile())) {
    throw new Error("Expected a separate resource download file.");
  }

  await replaceResources(
    dest,
    zipped ? archive : source,
    async (files, stage) => {
      if (zipped) {
        const published = path.join(stage, "download");
        fsSync.copyFileSync(archive, published);
        await readUncompressedSize(published);
        await extractResources(published, files);
        // An archive is also downloadable, so do not silently filter private entries.
        for (const item of fsSync.readdirSync(files, { recursive: true, withFileTypes: true })) {
          // Empty Perforce placeholders are present in ordinary game archives.
          if (
            item.name === ".p4keep" &&
            item.isFile() &&
            fsSync.statSync(path.join(item.parentPath, item.name)).size === 0
          )
            continue;
          if (item.name.startsWith(".") || item.isSymbolicLink()) {
            throw new Error("Resource archive contains a hidden file or symlink.");
          }
        }
      } else {
        await fsSync.promises.cp(source, files, {
          recursive: true,
          filter: (file) => {
            if (file === source) return true;
            if (path.basename(file).startsWith(".")) return false;
            const entry = fsSync.lstatSync(file);
            if (!entry.isFile() && !entry.isDirectory())
              throw new Error("Expected regular resource files.");
            return true;
          },
        });
      }
    },
    (stage) => {
      if (zipped) fsSync.renameSync(path.join(stage, "download"), download);
      else fsSync.rmSync(download, { force: true });
    }
  );
  return zipped ? "archive" : "directory";
}

function ensureDir(dirPath: string): void {
  if (!fsSync.existsSync(dirPath)) {
    fsSync.mkdirSync(dirPath, { recursive: true });
  }
}

export function ensureDirectory(pathToEnsure: string): void {
  ensureDir(pathToEnsure);
}

export function copyDirectoryRecursive(
  sourceDir: string,
  destDir: string,
  options?: DirectoryCopyOptions
): CopySummary {
  const summary: CopySummary = { copiedFiles: 0, skippedEntries: 0, errors: 0 };
  const root = sourceDir;
  ensureDir(destDir);

  function recurse(currentSrc: string, currentDest: string, relBase: string) {
    const entries = fsSync.readdirSync(currentSrc, { withFileTypes: true });
    for (const entry of entries) {
      const from = path.join(currentSrc, entry.name);
      const to = path.join(currentDest, entry.name);
      const rel = path.join(relBase, entry.name);
      try {
        if (entry.isDirectory()) {
          ensureDir(to);
          recurse(from, to, rel);
          continue;
        }
        if (entry.isSymbolicLink()) {
          if (options?.preserveSymlinks) {
            try {
              const target = fsSync.readlinkSync(from);
              fsSync.symlinkSync(target, to);
              options?.onCopy?.(from, to);
              summary.copiedFiles++;
            } catch (e) {
              summary.errors++;
            }
          } else {
            // Skip symlinks by default
            summary.skippedEntries++;
          }
          continue;
        }
        // Files
        if (options?.filter && !options.filter(rel, entry)) {
          summary.skippedEntries++;
          continue;
        }
        ensureDir(path.dirname(to));
        fsSync.copyFileSync(from, to);
        options?.onCopy?.(from, to);
        summary.copiedFiles++;
      } catch (err) {
        summary.errors++;
      }
    }
  }

  recurse(sourceDir, destDir, ".");
  return summary;
}
