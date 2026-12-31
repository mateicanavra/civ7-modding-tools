import { defineProcessCatalog } from "@habitat-ai/sdk/app";

export const harnessId = "civ7-atlas.vite";
export const processes = defineProcessCatalog({
  web: { id: "web", roles: ["web"], harness: harnessId },
});
