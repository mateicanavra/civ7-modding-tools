import { nodeFileProvider } from "@civ7/filesystem/providers/effect-platform-node";
import { filesystem } from "@civ7/filesystem/runtime";
import { localSocketCiv7TunerProvider } from "@civ7/tuner/providers/local-socket";
import { civ7Tuner } from "@civ7/tuner/runtime";
import { defineRuntimeProfile, providerSelection } from "@habitat-ai/sdk/runtime/profiles";
import { tunerConfigForCli } from "../../src/runtime/adapters/tuner.js";
import { harnessId } from "../processes.js";

export const local = defineRuntimeProfile({
  id: "local",
  providers: [
    providerSelection({ resource: filesystem, provider: nodeFileProvider() }),
    providerSelection({
      resource: civ7Tuner,
      provider: localSocketCiv7TunerProvider(tunerConfigForCli.options),
    }),
  ],
  configSources: [],
  harnesses: [harnessId],
});
