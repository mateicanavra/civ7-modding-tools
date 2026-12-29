import { createHash } from "node:crypto";
import {
  chmod,
  link,
  lstat,
  mkdtemp,
  readFile,
  realpath,
  rename,
  rm,
  writeFile,
} from "node:fs/promises";
import { join } from "node:path";
import {
  fileNameForConfigId,
  type SerializedSwooperMapConfig,
} from "@swooper/swooper-physics/authoring";

type Revision = { bytes: Buffer; dev: bigint; ino: bigint };

/** The daemon binds the directory once. Only Swooper-admitted config identities reach this port. */
export function createSwooperMapConfigSource(directory: string) {
  return async (
    { configId, content }: SerializedSwooperMapConfig,
    intent: "create" | "current"
  ) => {
    const target = join(directory, fileNameForConfigId(configId));
    const bytes = Buffer.from(content);

    async function checkDirectory() {
      if ((await realpath(directory)) !== directory) {
        throw new Error("The catalog directory must not redirect writes");
      }
    }

    async function read() {
      await checkDirectory();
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
      await checkDirectory();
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
          await checkDirectory();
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
