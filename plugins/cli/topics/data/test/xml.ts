import * as NodeFileSystem from "@effect/platform-node/NodeFileSystem";
import * as NodePath from "@effect/platform-node/NodePath";
import { Effect, FileSystem, Layer, Path } from "effect";
import crawl from "../src/commands/data/crawl.js";
import explore from "../src/commands/data/explore.js";
import render from "../src/commands/data/render.js";
import slice from "../src/commands/data/slice.js";
import unzip from "../src/commands/data/unzip.js";
import { run } from "./run";

export const nativePath = Path.Path.pipe(Effect.provide(NodePath.layer), Effect.runSync);
export const platform = Layer.merge(NodeFileSystem.layer, NodePath.layer);
export const Unzip = unzip(platform);
export const Render = render(platform);
export const Crawl = crawl(platform);
export const Explore = explore(platform);
export const Slice = slice(platform);

export function withFiles(
  change: (fs: FileSystem.FileSystem) => Partial<FileSystem.FileSystem>,
  paths = NodePath.layer
) {
  const files = Layer.effect(
    FileSystem.FileSystem,
    FileSystem.FileSystem.pipe(
      Effect.map((fs) => ({ ...fs, ...change(fs) })),
      Effect.provide(NodeFileSystem.layer)
    )
  );
  return Layer.merge(files, paths);
}

export const directory = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const dir = yield* fs.makeTempDirectoryScoped({ prefix: "civ7 xml-" });
  return { fs, dir, path, join: path.join };
});

export const invoke = (...args: Parameters<typeof run>) => Effect.tryPromise(() => run(...args));
export const rejection = (...args: Parameters<typeof run>) =>
  invoke(...args).pipe(
    Effect.flip,
    Effect.map((failure) => failure.cause)
  );
