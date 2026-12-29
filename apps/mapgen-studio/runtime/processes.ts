import { defineProcessCatalog } from "@habitat-ai/sdk/app";

export const harnessId = "mapgen-studio.vite";
export const processes = defineProcessCatalog({
  web: { id: "web", roles: ["web"], harness: harnessId },
});
