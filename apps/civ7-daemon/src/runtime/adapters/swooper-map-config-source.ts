import { createHash } from "node:crypto";
import { constants } from "node:fs";
import {
  chmod,
  link,
  lstat,
  mkdtemp,
  open,
  readdir,
  readFile,
  realpath,
  rename,
  rm,
  writeFile,
} from "node:fs/promises";
import { join } from "node:path";
import { serializeMapConfigEnvelope, snapshotMapConfigEnvelope } from "@civ7/mapgen-config";
import {
  fileNameForConfigId,
  type SerializedSwooperMapConfig,
} from "@swooper/swooper-physics/authoring";
import { validateStandardMapConfigSnapshotForSchema } from "@swooper/swooper-physics/catalog";
import { STANDARD_RECIPE_CONFIG_SCHEMA } from "@swooper/swooper-physics/standard/artifacts";

type Revision = { bytes: Buffer; dev: bigint; ino: bigint };

/** Both Save and explicit authoring reads use the daemon's resolved checkout. */
export function mapConfigDirectory(repoRoot: string) {
  return join(repoRoot, "packages/swooper-physics/src/maps/configs");
}

async function checkDirectory(directory: string) {
  if ((await realpath(directory)) !== directory) {
    throw new Error("The map source directory must not redirect.");
  }
}

/** Open the observed regular file without following a replacement link or blocking on a pipe. */
async function readSource(path: string): Promise<unknown> {
  const before = await lstat(path, { bigint: true });
  if (!before.isFile() || before.nlink !== 1n) throw new Error("Expected a regular map source.");
  const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const actual = await file.stat({ bigint: true });
    if (!actual.isFile() || actual.dev !== before.dev || actual.ino !== before.ino) {
      throw new Error("Map source changed while opening.");
    }
    const bytes = await file.readFile();
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } finally {
    await file.close();
  }
}

/** Admit every candidate by its filename and content. Never substitute bundled maps. */
export async function readMapConfigs(directory: string) {
  await checkDirectory(directory);
  const configs = [];
  let incomplete = false;
  for (const name of await readdir(directory)) {
    if (!name.endsWith(".config.json")) continue;
    try {
      const source = snapshotMapConfigEnvelope(await readSource(join(directory, name)));
      if (!source || name !== fileNameForConfigId(source.id)) {
        incomplete = true;
        continue;
      }
      const admitted = validateStandardMapConfigSnapshotForSchema(
        source,
        STANDARD_RECIPE_CONFIG_SCHEMA
      );
      configs.push(serializeMapConfigEnvelope(admitted));
    } catch {
      // A failed candidate must neither hide its siblings nor disclose its path.
      incomplete = true;
    }
  }
  await checkDirectory(directory);
  configs.sort((a, b) => a.id.localeCompare(b.id, "en"));
  return { configs, incomplete };
}

/** The daemon binds the directory once. Only Swooper-admitted config identities reach this port. */
export function createSwooperMapConfigSource(directory: string) {
  return async (
    { configId, content }: SerializedSwooperMapConfig,
    intent: "create" | "current"
  ) => {
    const target = join(directory, fileNameForConfigId(configId));
    const bytes = Buffer.from(content);

    async function read() {
      await checkDirectory(directory);
      const info = await lstat(target, { bigint: true }).catch((error: NodeJS.ErrnoException) => {
        if (error.code === "ENOENT") return null;
        throw error;
      });
      if (!info) return null;
      if (!info.isFile()) throw new Error("Expected a regular map configuration file");
      return {
        bytes: await readFile(target),
        mode: Number(info.mode & 0o777n),
        dev: info.dev,
        ino: info.ino,
      };
    }

    const before = intent === "current" ? await read() : null;
    let written: Revision | undefined;

    // An editor may replace the file with the same bytes. Rollback belongs
    // only to the file we actually published.
    async function checkUnchanged(expected: Revision) {
      const current = await read();
      if (
        !current ||
        current.dev !== expected.dev ||
        current.ino !== expected.ino ||
        !current.bytes.equals(expected.bytes)
      ) {
        throw new Error("The map configuration changed during Save & Deploy");
      }
    }

    async function publish(next: Buffer, expected: Revision | null) {
      await checkDirectory(directory);
      const temp = await mkdtemp(join(directory, ".save-"));
      const staged = join(temp, "config");
      try {
        await writeFile(staged, next);
        if (before) await chmod(staged, before.mode);
        const { dev, ino } = await lstat(staged, { bigint: true });
        if (expected) {
          await checkUnchanged(expected);
          await rename(staged, target);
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
        written = { bytes: next, dev, ino };
        return "written" as const;
      } finally {
        await rm(temp, { recursive: true, force: true });
      }
    }

    return {
      configId,
      sourceSha256: createHash("sha256").update(bytes).digest("hex"),
      write: () => publish(bytes, before),
      async rollback() {
        if (!written) return {};
        if (before) {
          await publish(before.bytes, written);
          written = undefined;
          return { restored: true } as const;
        }
        await checkUnchanged(written);
        await rm(target);
        written = undefined;
        return { deleted: true } as const;
      },
    };
  };
}
