import { FileReadFailure, type ReadFiles } from "@civ7/filesystem";
import * as NodeFileSystem from "@effect/platform-node/NodeFileSystem";
import * as NodePath from "@effect/platform-node/NodePath";
import { Effect, FileSystem, Layer, Option, Path, type PlatformError } from "effect";

const changed = () =>
  new FileReadFailure({ reason: "changed", message: "File changed during inspection." });
const unavailable = () =>
  new FileReadFailure({ reason: "unavailable", message: "Could not inspect local files." });

function optional<A>(read: Effect.Effect<A, PlatformError.PlatformError | FileReadFailure>) {
  return read.pipe(
    Effect.catch((error) => {
      if (error instanceof FileReadFailure) return Effect.fail(error);
      return error.reason._tag === "NotFound" ? Effect.succeed(null) : Effect.fail(unavailable());
    })
  );
}

function afterObservation(error: PlatformError.PlatformError) {
  return error.reason._tag === "NotFound" ? changed() : unavailable();
}

function revision(info: FileSystem.File.Info) {
  return [
    info.dev,
    Option.getOrNull(info.ino),
    info.size,
    Option.getOrNull(info.mtime)?.getTime(),
  ].join(":");
}

export const nodePlatform = Layer.merge(NodeFileSystem.layer, NodePath.layer);

export const nodeReads = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const files: ReadFiles = {
    list: (directory) =>
      optional(
        Effect.gen(function* () {
          if ((yield* fs.lstat(directory)).type !== "Directory") return null;
          const entries = yield* fs.readDirectoryEntries(directory);
          return entries
            .filter(({ type }) => type === "Directory" || type === "File")
            .map(({ type, name }) => ({
              name,
              kind: type === "Directory" ? ("directory" as const) : ("file" as const),
            }));
        })
      ),
    metadata: (file) =>
      optional(
        Effect.gen(function* () {
          const info = yield* fs.lstat(file);
          if (info.type !== "File") return null;
          if (Option.isNone(info.mtime)) return yield* unavailable();
          return {
            sizeBytes: Number(info.size),
            mtimeMs: info.mtime.value.getTime(),
            nativePath: file,
          };
        })
      ),
    tail: (file, limit) =>
      optional(
        Effect.scoped(
          Effect.gen(function* () {
            if (!Number.isSafeInteger(limit) || limit < 1 || limit > 2 ** 20)
              return yield* unavailable();
            if ((yield* fs.lstat(path.dirname(file))).type !== "Directory") return null;
            const leaf = yield* fs.lstat(file);
            if (leaf.type !== "File") return null;
            const handle = yield* fs
              .open(file, { flag: "r", noFollow: true })
              .pipe(Effect.mapError(afterObservation));
            const info = yield* handle.stat;
            const key = revision(info);
            if (info.type !== "File" || revision(leaf) !== key) return yield* changed();
            const length = info.size > BigInt(limit) ? limit : Number(info.size);
            const bytes = new Uint8Array(length);
            const position = info.size - BigInt(length);
            if (length && (yield* handle.read(bytes, { position })) !== length)
              return yield* changed();
            if (
              revision(yield* handle.stat) !== key ||
              revision(yield* fs.lstat(file).pipe(Effect.mapError(afterObservation))) !== key
            )
              return yield* changed();
            return { revision: key, bytes, truncated: position > 0n };
          })
        )
      ),
  };
  return files;
});
