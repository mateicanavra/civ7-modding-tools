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
  /** Invalid evidence throws. A complete, well-formed inventory can differ. */
  readonly matches: (files: readonly ModFile[]) => boolean;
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
  function mismatch(files: readonly ModFile[]) {
    const actual = indexFiles(files);
    if (actual.size !== expected.size) return "The copied mod does not match the expected files.";
    for (const [path, digest] of expected) {
      if (actual.get(path) !== digest) {
        return `The copied mod does not match the expected files: ${path}`;
      }
    }
    return undefined;
  }
  return Object.freeze({
    modId,
    matches: (files: readonly ModFile[]) => mismatch(files) === undefined,
    verifyStaged(staged: readonly ModFile[]) {
      const error = mismatch(staged);
      if (error) throw new Error(error);
      return { modId, filesCopied: expected.size };
    },
  });
}
