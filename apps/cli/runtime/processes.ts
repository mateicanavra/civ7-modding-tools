import { defineProcessCatalog } from "@habitat-ai/sdk/app";

export const harnessId = "civ7.oclif";
export const processes = defineProcessCatalog({
  cli: { id: "cli", roles: ["cli"], harness: harnessId },
});
