import { createHash, randomUUID } from "node:crypto";
import { closeSync, openSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { planModInstallation } from "@civ7/mod-install";
import type { GeneratedFilePlan } from "@civ7/plugin-files/generated-file-plan";
import { readInstalledTree } from "./installed-tree.js";
import { plannedInventory, readVerifiedMod } from "./staged-mod.js";

export type Registration = Readonly<{
  modId: string;
  files: GeneratedFilePlan["files"];
  uiPaths: readonly string[];
  scriptPath: string;
}>;

type ScriptInput = Readonly<{ inputDir: string; sha256: string }>;
export type ScriptBinding =
  | { status: "missing" | "mismatch" }
  | {
      status: "ready";
      assertCurrent(): void;
      replace(input: ScriptInput): string;
    };

const emptyDigest = createHash("sha256").digest("hex");

/** Bind a complete host installation. Only the script may change after this observation. */
export function bindRegisteredScript(
  mods: { path: string; dev: bigint; ino: bigint },
  verify: () => void,
  staging: string,
  { modId, files, uiPaths, scriptPath }: Registration
): ScriptBinding {
  try {
    const required = new Set([...uiPaths, scriptPath]);
    if (!scriptPath.endsWith(".js") || required.size !== uiPaths.length + 1)
      return { status: "mismatch" };
    // The renderer owns registration bytes. UI and script bytes belong to the installation.
    const fixed = planModInstallation({
      modId,
      files: plannedInventory({ files, exclusiveSets: [] }),
    });
    const observe = () => {
      const { revisions, files, emptyDirectory } = readInstalledTree(mods, verify, modId);
      return { revisions, files, emptyDirectory };
    };
    const before = observe();
    if (!isDeepStrictEqual(before, observe())) return { status: "mismatch" };
    if (!before.revisions.length) return { status: "missing" };
    const observed = before.files.filter((file) => required.has(file.path));
    if (
      before.emptyDirectory ||
      observed.length !== required.size ||
      observed.some((file) => file.sha256 === emptyDigest) ||
      !fixed.matches(before.files.filter((file) => !required.has(file.path)))
    )
      return { status: "mismatch" };

    let promoted: string | undefined;
    function assertCurrent() {
      const current = observe();
      if (promoted) {
        // Atomic replacement changes the script inode and the containing directory timestamps.
        const parent = dirname(scriptPath).replaceAll("\\", "/");
        const script = current.files.find((file) => file.path === scriptPath);
        if (script?.sha256 !== promoted)
          throw new Error("Installed script changed after promotion.");
        const stable = (tree: typeof before) => ({
          files: tree.files.filter((file) => file.path !== scriptPath),
          revisions: tree.revisions
            .filter((entry) => entry.path !== scriptPath)
            .map((entry) =>
              entry.path === parent ? { path: entry.path, dev: entry.dev, ino: entry.ino } : entry
            ),
        });
        if (isDeepStrictEqual(stable(before), stable(current))) return;
      } else if (isDeepStrictEqual(before, current)) return;
      throw new Error("Installed script registration changed.");
    }

    return {
      status: "ready",
      assertCurrent,
      replace({ inputDir, sha256 }) {
        if (promoted) throw new Error("Script already promoted.");
        verify();
        const inventory = [{ path: scriptPath, sha256 }];
        const [script] = readVerifiedMod(inputDir, inventory, "generated script");
        if (!script.content.length) throw new Error("Empty registered script.");
        const name = randomUUID();
        const temporary = join(staging, name);
        const target = join(mods.path, modId);
        const fd = openSync(temporary, "wx");
        try {
          try {
            writeFileSync(fd, script.content);
          } finally {
            closeSync(fd);
          }
          readVerifiedMod(staging, [{ path: name, sha256 }], "staged script");
          assertCurrent();
          renameSync(temporary, join(target, scriptPath));
          promoted = sha256;
          return target;
        } finally {
          if (!promoted) {
            verify();
            unlinkSync(temporary);
          }
        }
      },
    };
  } catch {
    return { status: "mismatch" };
  }
}
