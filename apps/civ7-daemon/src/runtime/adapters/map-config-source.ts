import { createHash } from "node:crypto";
import {
  type BigIntStats,
  closeSync,
  constants,
  fstatSync,
  linkSync,
  lstatSync,
  openSync,
  readSync,
  realpathSync,
  renameSync,
  unlinkSync,
} from "node:fs";
import {
  chmod,
  link,
  lstat,
  mkdtemp,
  open,
  readdir,
  realpath,
  rm,
  rmdir,
  writeFile,
} from "node:fs/promises";
import { isAbsolute, join, relative, resolve } from "node:path";
import { mapHosts } from "@civ7/map-realization";
import { canonicalMapConfigDigest } from "@civ7/mapgen-catalog/digest";
import { mapCatalog } from "@civ7/mapgen-catalog/editor";
import {
  isMapConfigId,
  type MapConfigEnvelope,
  serializeMapConfigEnvelope,
} from "@civ7/mapgen-config";
import type { MapRealization } from "./target-ownership.js";

type Revision = { bytes: Buffer; dev: bigint; ino: bigint; mode: number };

/** Resolve the single release host declared for an authored recipe. */
export function mapHost(recipe: string) {
  const matches = mapHosts.filter((entry) => entry.recipeId === recipe);
  if (matches.length !== 1) throw new Error("Expected one declared map host.");
  return matches[0];
}

/** Resolve that host's configuration directory within the selected repository. */
export function mapConfigDirectory(repoRoot: string, recipe: string) {
  const { directory } = mapHost(recipe).project;
  const path = resolve(repoRoot, directory);
  if (
    isAbsolute(directory) ||
    relative(repoRoot, path) !== directory ||
    !directory ||
    directory.split("/").includes("..")
  )
    throw new Error("Invalid map source directory.");
  return path;
}

function fileNameForConfigId(id: string) {
  if (!isMapConfigId(id)) throw new Error("Invalid map configuration id.");
  return id + ".config.json";
}

function admit(recipe: string, fileName: string, raw: unknown) {
  const config = mapCatalog.admit(raw);
  if (config.recipe !== recipe || fileName !== fileNameForConfigId(config.id))
    throw new Error("Map source identity changed.");
  return config;
}

async function checkDirectory(directory: string) {
  if ((await realpath(directory)) !== directory) {
    throw new Error("The map source directory must not redirect.");
  }
}

const readFlags = constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK;

function checkRegular(info: BigIntStats, expected?: Pick<Revision, "dev" | "ino">) {
  if (!info.isFile() || info.nlink !== 1n) throw new Error("Expected a regular map source.");
  if (expected && (info.dev !== expected.dev || info.ino !== expected.ino))
    throw new Error("Map source changed during Save & Deploy.");
}

/** Open the observed regular file without following a replacement link or blocking on a pipe. */
async function readSource(path: string) {
  const before = await lstat(path, { bigint: true });
  checkRegular(before);
  if ((await realpath(path)) !== path) throw new Error("Map source must not redirect.");
  const file = await open(path, readFlags);
  try {
    const actual = await file.stat({ bigint: true });
    checkRegular(actual, before);
    return {
      bytes: await file.readFile(),
      mode: Number(actual.mode & 0o777n),
      dev: actual.dev,
      ino: actual.ino,
    };
  } finally {
    await file.close();
  }
}

function parseSource({ bytes }: Revision): unknown {
  return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
}

// The installer cannot yield between staging and moving the previous install.
// Bound the last read to the admitted bytes plus one byte to detect growth.
function assertCurrent(path: string, expected: Revision, checkMode = false) {
  checkRegular(lstatSync(path, { bigint: true }), expected);
  if (realpathSync.native(path) !== path) throw new Error("Map source must not redirect.");
  const fd = openSync(path, readFlags);
  try {
    const actual = fstatSync(fd, { bigint: true });
    checkRegular(actual, expected);
    if (checkMode && Number(actual.mode & 0o777n) !== expected.mode)
      throw new Error("Map source permissions changed during Save & Deploy.");
    const bytes = Buffer.alloc(expected.bytes.length + 1);
    const size = readSync(fd, bytes);
    if (!bytes.subarray(0, size).equals(expected.bytes))
      throw new Error("Map source changed during Save & Deploy.");
  } finally {
    closeSync(fd);
  }
}

/** Save needs every release member plus the saved map, all from this checkout. */
export async function readDeploymentCatalog(
  directory: string,
  revision: Parameters<MapRealization["deployStable"]>[0]
) {
  await checkDirectory(directory);
  const { memberIds } = mapHost(revision.recipe).project;
  const ids = new Set(memberIds);
  if (ids.size !== memberIds.length) throw new Error("Duplicate map membership.");
  ids.add(revision.configId);
  const sources = new Map<string, Revision>();
  const configs: MapConfigEnvelope[] = [];
  for (const id of ids) {
    const path = join(directory, fileNameForConfigId(id));
    const source = await readSource(path);
    if (
      id === revision.configId &&
      createHash("sha256").update(source.bytes).digest("hex") !== revision.sourceSha256
    )
      throw new Error("Saved map source no longer matches the requested revision.");
    sources.set(path, source);
    configs.push(admit(revision.recipe, fileNameForConfigId(id), parseSource(source)));
  }

  return {
    configs,
    assertFresh(): undefined {
      for (const [path, source] of sources) assertCurrent(path, source);
    },
  };
}

/** Check the opening digest against validated data. Only a stable change can
 * invalidate that copy. Read or validation failures leave the answer unknown. */
export async function readProjectCatalog(
  repoRoot: string,
  configId: string,
  digest: string,
  selected?: string
) {
  const owners = selected ? [mapHost(selected)] : mapHosts;
  const fileName = fileNameForConfigId(configId);
  function locate() {
    let found: { recipe: string; directory: string } | undefined;
    let readable = false;
    for (const { recipeId: recipe } of owners) {
      const directory = mapConfigDirectory(repoRoot, recipe);
      const info = lstatSync(directory, { throwIfNoEntry: false });
      if (!selected && !info) continue;
      if (!info?.isDirectory() || realpathSync.native(directory) !== directory)
        throw new Error("Project source unavailable.");
      readable = true;
      if (!lstatSync(join(directory, fileName), { throwIfNoEntry: false })) continue;
      if (found) throw new Error("Map ID requires a recipe.");
      found = { recipe, directory };
    }
    if (!readable) throw new Error("Project source unavailable.");
    return found;
  }
  const found = locate();
  if (!found) return null;
  const { recipe, directory } = found;
  const path = join(directory, fileName);
  // Legacy callers supply no recipe. A second owner appearing while the
  // installer compares bytes must invalidate that unqualified answer too.
  function assertOwner() {
    if (locate()?.recipe !== recipe) throw new Error("Map owner changed.");
  }
  const source = await readSource(path);
  const canonicalConfig = admit(recipe, fileName, parseSource(source));
  if (canonicalMapConfigDigest(canonicalConfig) !== digest) {
    assertCurrent(path, source);
    assertOwner();
    return null;
  }
  // Save protects the exact file bytes, including insignificant JSON formatting.
  const catalog = await readDeploymentCatalog(directory, {
    recipe,
    configId,
    sourceSha256: createHash("sha256").update(source.bytes).digest("hex"),
  });
  assertCurrent(path, source);
  assertOwner();
  return {
    configs: catalog.configs,
    project: mapHost(recipe).project,
    assertFresh(): undefined {
      catalog.assertFresh();
      assertOwner();
    },
  };
}

/** Admit every candidate by its filename and content. Never substitute bundled maps. */
export async function readMapConfigs(repoRoot: string) {
  let readable = false;
  const configs = [];
  let incomplete = false;
  for (const { recipeId: recipe } of mapHosts) {
    const directory = mapConfigDirectory(repoRoot, recipe);
    if (!lstatSync(directory, { throwIfNoEntry: false })) continue;
    await checkDirectory(directory);
    readable = true;
    for (const name of await readdir(directory)) {
      if (!name.endsWith(".config.json")) continue;
      try {
        const canonicalConfig = admit(
          recipe,
          name,
          parseSource(await readSource(join(directory, name)))
        );
        configs.push(serializeMapConfigEnvelope(canonicalConfig));
      } catch {
        // A failed candidate must neither hide its siblings nor disclose its path.
        incomplete = true;
      }
    }
    await checkDirectory(directory);
  }
  if (!readable) throw new Error("Project source unavailable.");
  configs.sort((a, b) => a.id.localeCompare(b.id, "en") || a.recipe.localeCompare(b.recipe, "en"));
  return { configs, incomplete };
}

type StartingCopy = Extract<
  Parameters<MapRealization["prepareSource"]>[0],
  { intent: "current" }
>["startingCopy"];

// Compare the editor's starting envelope with the very preimage protected
// by publication and rollback. A fresh read at Save cannot supply that baseline.
function matchesStartingCopy(
  recipe: string,
  fileName: string,
  before: Revision | null,
  copy: StartingCopy
) {
  if (!before) return copy.mustExist === false;
  try {
    const canonicalConfig = admit(recipe, fileName, parseSource(before));
    return canonicalMapConfigDigest(canonicalConfig) === copy.digest;
  } catch {
    // An existing file that cannot be admitted is never an empty slot.
    return false;
  }
}

// An editor can replace the path after the last read. Move that entry to a
// fresh private name, then decide whether we may discard what actually moved.
// Both publication and recovery must lose to a new occupant of the public name.
function displaceSource(target: string, previous: string, expected: Revision, staged?: string) {
  renameSync(target, previous);
  try {
    assertCurrent(previous, expected, true);
    if (staged) linkSync(staged, target);
    else if (lstatSync(target, { throwIfNoEntry: false }))
      throw new Error("Map source changed during Save & Deploy.");
  } catch (error) {
    // If a successor has arrived or this is not a safe file, keep previous
    // for recovery. Never move it back with an overwriting rename.
    checkRegular(lstatSync(previous, { bigint: true }));
    linkSync(previous, target);
    unlinkSync(previous);
    throw error;
  }
  unlinkSync(previous);
}

/** The daemon binds the directory once. Only catalog-admitted config identities reach this port. */
export function createMapConfigSource(directory: string, recipe: string) {
  return async (
    { configId, content }: { configId: string; content: string },
    condition: "create" | StartingCopy
  ) => {
    const fileName = fileNameForConfigId(configId);
    const target = join(directory, fileName);
    const bytes = Buffer.from(content);

    async function read() {
      await checkDirectory(directory);
      return readSource(target).catch((error: NodeJS.ErrnoException) => {
        if (error.code === "ENOENT") return null;
        throw error;
      });
    }

    const before = condition === "create" ? null : await read();
    const conflict =
      condition !== "create" && !matchesStartingCopy(recipe, fileName, before, condition);
    let written: Revision | undefined;

    // An editor may replace the file with the same bytes. Rollback belongs
    // only to the file we actually published.
    async function checkUnchanged(expected: Revision) {
      const current = await read();
      if (
        !current ||
        current.dev !== expected.dev ||
        current.ino !== expected.ino ||
        current.mode !== expected.mode ||
        !current.bytes.equals(expected.bytes)
      ) {
        throw new Error("The map configuration changed during Save & Deploy");
      }
    }

    async function withStage<T>(use: (staged: string, previous: string) => Promise<T>) {
      await checkDirectory(directory);
      const temp = await mkdtemp(join(directory, `.save-${configId}-`));
      const staged = join(temp, "config");
      const previous = join(temp, "previous");
      try {
        return await use(staged, previous);
      } finally {
        // Never recursively remove a directory that can contain a displaced edit.
        await rm(staged, { force: true });
        if (!lstatSync(previous, { throwIfNoEntry: false })) await rmdir(temp);
      }
    }

    function publish(next: Buffer, expected: Revision | null) {
      return withStage(async (staged, previous) => {
        await writeFile(staged, next);
        if (before) await chmod(staged, before.mode);
        const { dev, ino, mode } = await lstat(staged, { bigint: true });
        if (expected) {
          // Verify hard-link support before moving an existing source.
          // Restoration needs the same no-overwrite primitive as publication.
          const probe = staged + ".probe";
          linkSync(staged, probe);
          unlinkSync(probe);
          await checkUnchanged(expected);
          displaceSource(target, previous, expected, staged);
        } else {
          // Publish complete bytes only if the name is still free. A check
          // followed by rename would overwrite a competing creator.
          await checkDirectory(directory);
          try {
            await link(staged, target);
          } catch (err) {
            if ((err as NodeJS.ErrnoException).code === "EEXIST") return "exists" as const;
            throw err;
          }
        }
        written = { bytes: next, dev, ino, mode: Number(mode & 0o777n) };
        return "written" as const;
      });
    }

    return {
      configId,
      recipe,
      sourceSha256: createHash("sha256").update(bytes).digest("hex"),
      async write() {
        if (conflict) return "source-conflict" as const;
        const result = await publish(bytes, before);
        return result === "exists" && condition !== "create"
          ? ("source-conflict" as const)
          : result;
      },
      async rollback() {
        if (!written) return {};
        if (before) {
          await publish(before.bytes, written);
          written = undefined;
          return { restored: true } as const;
        }
        const publication = written;
        await withStage(async (_, previous) => {
          await checkUnchanged(publication);
          displaceSource(target, previous, publication);
        });
        written = undefined;
        return { deleted: true } as const;
      },
    };
  };
}
