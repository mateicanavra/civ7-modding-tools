import { Data, type Effect } from "effect";

export class FileReadFailure extends Data.TaggedError("FileReadFailure")<{
  readonly reason: "changed" | "unavailable";
  readonly message: string;
}> {}

/** A suffix from one observed file. Revisions are opaque and comparable only at the same path. */
export type FileTail = {
  readonly revision: string;
  readonly truncated: boolean;
  readonly bytes: Uint8Array;
};

export type DirectoryEntry = {
  readonly name: string;
  readonly kind: "file" | "directory";
};

export type FileMetadata = {
  readonly sizeBytes: number;
  readonly mtimeMs: number;
  /** Only local providers may offer a path to a separately selected native reader. */
  readonly nativePath?: string;
};

/** Missing or inapplicable paths return null. Access failures stay in the error channel. */
export interface ReadFiles {
  readonly list: (
    directory: string
  ) => Effect.Effect<readonly DirectoryEntry[] | null, FileReadFailure>;
  readonly metadata: (file: string) => Effect.Effect<FileMetadata | null, FileReadFailure>;
  readonly tail: (file: string, limit: number) => Effect.Effect<FileTail | null, FileReadFailure>;
}
