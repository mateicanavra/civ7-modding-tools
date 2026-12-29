import { defineRuntimeResource } from "@habitat-ai/sdk/runtime/resources";
import type { Civ7Tuner } from "./contract.js";

/** One logical Tuner session shared by callers of the selected process binding. */
export const civ7Tuner = defineRuntimeResource<"civ7-tuner", Civ7Tuner>({
  id: "civ7-tuner",
  title: "Civilization VII Tuner",
  purpose: "Discover named Tuner states and execute commands in a selected state.",
  defaultLifetime: "process",
  allowedLifetimes: ["process"],
});
