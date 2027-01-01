import type {
  DirectoryEntry,
  FileMetadata,
  FileReadFailure,
  FileTail,
  ReadFiles,
} from "@civ7/filesystem";
import type { Effect } from "effect";

declare const files: ReadFiles;
const listing: Effect.Effect<readonly DirectoryEntry[] | null, FileReadFailure> =
  files.list("directory");
const metadata: Effect.Effect<FileMetadata | null, FileReadFailure> = files.metadata("file");
const tail: Effect.Effect<FileTail | null, FileReadFailure> = files.tail("file", 1024);
void [listing, metadata, tail];
// @ts-expect-error The caller must bound every read.
const unbounded = files.tail("file");
void unbounded;
// @ts-expect-error Read access never grants writes.
files.writeFile("file", new Uint8Array());
