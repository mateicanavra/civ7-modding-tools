import { indexModPaths } from "@civ7/mod-format";

export interface ModFile {
  readonly path: string;
  readonly sha256: string;
}

/** A verified staging tree is not proof that the host promoted it. */
export interface VerifiedModTree {
  readonly modId: string;
  readonly filesCopied: number;
}

export interface ModInstallationPlan {
  readonly modId: string;
  readonly verifyStaged: (staged: readonly ModFile[]) => VerifiedModTree;
}

function indexFiles(files: readonly ModFile[]): Map<string, string> {
  indexModPaths(files.map((file) => file.path));
  const index = new Map<string, string>();
  for (const { path, sha256 } of files) {
    if (typeof sha256 !== "string" || !/^[a-f0-9]{64}$/.test(sha256)) {
      throw new Error(`Invalid SHA-256 digest for ${path}.`);
    }
    index.set(path, sha256);
  }
  return index;
}

/** Copy the evidence now so later changes to a caller's inventory cannot redefine success. */
export function planModInstallation(input: {
  readonly modId: string;
  readonly files: readonly ModFile[];
}): ModInstallationPlan {
  const { modId, files } = input;
  if (typeof modId !== "string" || !/^[A-Za-z0-9_-]+$/.test(modId)) {
    throw new Error(`Invalid mod id: ${modId}. Use alphanumeric, dash or underscore.`);
  }
  const expected = indexFiles(files);
  if (!expected.size) throw new Error("Cannot install an empty mod.");
  return Object.freeze({
    modId,
    verifyStaged(staged: readonly ModFile[]) {
      const actual = indexFiles(staged);
      if (actual.size !== expected.size)
        throw new Error("The copied mod does not match the expected files.");
      for (const [path, digest] of expected) {
        if (actual.get(path) !== digest) {
          throw new Error(`The copied mod does not match the expected files: ${path}`);
        }
      }
      return { modId, filesCopied: actual.size };
    },
  });
}
