import * as NodeFileSystem from "@effect/platform-node/NodeFileSystem";
import * as NodePath from "@effect/platform-node/NodePath";
import { Effect, FileSystem, Layer } from "effect";
import crawl from "../src/commands/data/crawl.js";
import explore from "../src/commands/data/explore.js";
import slice from "../src/commands/data/slice.js";

export const platform = Layer.merge(NodeFileSystem.layer, NodePath.layer);
export const Crawl = crawl(platform);
export const Explore = explore(platform);
export const Slice = slice(platform);

export function withFiles(change: (fs: FileSystem.FileSystem) => Partial<FileSystem.FileSystem>) {
  const files = Layer.effect(
    FileSystem.FileSystem,
    FileSystem.FileSystem.pipe(
      Effect.map((fs) => ({ ...fs, ...change(fs) })),
      Effect.provide(NodeFileSystem.layer)
    )
  );
  return Layer.merge(files, NodePath.layer);
}
