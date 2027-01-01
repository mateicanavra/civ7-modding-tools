import { defineRuntimeResource } from "@habitat-ai/sdk/runtime/resources";
import type { ReadFiles } from "./contract.js";

export const filesystem = defineRuntimeResource<"filesystem", ReadFiles>({
  id: "filesystem",
  title: "Read-only filesystem",
  purpose: "Inspect directories, file metadata and bounded byte ranges",
  defaultLifetime: "process",
  allowedLifetimes: ["process"],
});
