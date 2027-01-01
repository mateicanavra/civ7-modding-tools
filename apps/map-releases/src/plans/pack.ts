import { buildMapPackFilePlan } from "@civ7/map-realization";
import { snapshotMapConfigEnvelope } from "@civ7/mapgen-config";
import type { Pack } from "../products/releases.js";

/** Bind each source to its declared member before the renderer admits the recipe settings. */
export function packFiles(pack: Pack, inputs: readonly unknown[]) {
  if (inputs.length !== pack.members.length) throw new Error("Incomplete pack membership.");
  const configs = pack.members.map(({ recipe, configId }, index) => {
    const envelope = snapshotMapConfigEnvelope(inputs[index]);
    if (!envelope || envelope.recipe !== recipe || envelope.id !== configId) {
      throw new Error(`Expected ${recipe}/${configId} in the selected project file.`);
    }
    return envelope;
  });
  return buildMapPackFilePlan({ module: pack.module, configs });
}
