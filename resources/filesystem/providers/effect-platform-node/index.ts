import { filesystem } from "@civ7/filesystem/runtime";
import { defineRuntimeProvider } from "@habitat-ai/sdk/runtime/providers";
import { providerFx } from "@habitat-ai/sdk/runtime/providers/effect";
import { Effect } from "effect";
import { nodePlatform, nodeReads } from "./reads.js";

export function nodeFileProvider() {
  return defineRuntimeProvider({
    id: "filesystem-effect-platform-node",
    title: "Local file observations",
    provides: filesystem,
    requires: [],
    build: () =>
      providerFx.acquireRelease({
        acquire: nodeReads.pipe(Effect.provide(nodePlatform)),
        // No handles survive the scope of an individual read.
        release: () => Effect.void,
      }),
  });
}
