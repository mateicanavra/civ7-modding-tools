import { filesystem } from "@civ7/filesystem/runtime";
import * as NodeFileSystem from "@effect/platform-node/NodeFileSystem";
import { defineRuntimeProvider } from "@habitat-ai/sdk/runtime/providers";
import { providerFx } from "@habitat-ai/sdk/runtime/providers/effect";
import { Effect, FileSystem } from "effect";
import { nodeReads } from "./reads.js";

export function nodeFileProvider() {
  return defineRuntimeProvider({
    id: "filesystem-effect-platform-node",
    title: "Local file observations",
    provides: filesystem,
    requires: [],
    build: () =>
      providerFx.acquireRelease({
        acquire: FileSystem.FileSystem.pipe(
          Effect.map(nodeReads),
          Effect.provide(NodeFileSystem.layer)
        ),
        // No handles survive the scope of an individual read.
        release: () => Effect.void,
      }),
  });
}
