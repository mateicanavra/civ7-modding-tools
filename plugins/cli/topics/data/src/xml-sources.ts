import { pathToFileURL } from "node:url";
import type { DescribeSource } from "@civ7/xml-graph";
import { Cause, Effect, FileSystem, type Layer, Path, PlatformError, Stream } from "effect";
import { ResourceFailure, resourceFailure } from "./resource-failure.js";

export type XmlPlatform = Layer.Layer<FileSystem.FileSystem | Path.Path>;

export function xmlFailure(operation: "crawl" | "explore" | "slice", error: unknown) {
  if (error instanceof ResourceFailure) return error;
  // Keep native file errors (including the failing path and ENOENT) at the CLI boundary.
  const cause = PlatformError.isPlatformError(error)
    ? error.reason.cause
    : Cause.isUnknownError(error)
      ? error.cause
      : error;
  return resourceFailure(operation, cause instanceof Error ? cause : error);
}

// The logical filename is the graph identifier, even when the selected root is an alias.
export const xmlInput = Effect.fnUntraced(function* (operation: "crawl" | "explore", root: string) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const files: string[] = [];
  const directories: string[] = [];
  const stat = yield* fs.stat(root);
  if (stat.type === "File" && /\.xml$/i.test(root)) files.push(root);
  else if (stat.type === "Directory") directories.push(root);
  else
    return yield* Effect.fail(
      resourceFailure(operation, new Error(`Expected an XML file or directory: ${root}`))
    );

  for (const dir of directories) {
    for (const entry of yield* fs.readDirectoryEntries(dir)) {
      const file = path.join(dir, entry.name);
      const type = entry.type === "Unknown" ? (yield* fs.lstat(file)).type : entry.type;
      if (type === "Directory") directories.push(file);
      else if (type === "File" && /\.xml$/i.test(entry.name)) files.push(file);
    }
  }

  // Sort globally before pulling one layer at a time. Later rows can replace or delete earlier ones.
  files.sort((a, b) => a.localeCompare(b, "en"));
  const utf8 = new TextDecoder("utf-8", { ignoreBOM: true });
  const sources = yield* Stream.fromIterable(files).pipe(
    Stream.mapEffect((file) =>
      fs.readFile(file).pipe(Effect.map((bytes) => ({ file, text: utf8.decode(bytes) })))
    ),
    Stream.toAsyncIterableEffect
  );
  const cwd = process.cwd();
  const describeSource: DescribeSource = (file) => ({
    label: path.relative(cwd, file),
    url: pathToFileURL(file).href,
  });
  return { sources, describeSource };
});
