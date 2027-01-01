import type { MapDefinition } from "@civ7/mapgen-game";
import { register } from "@civ7/mapgen-game/loader";
import type { MapScriptInput } from "./input.js";

/** The same native entry receives one authored definition and its exact selected envelope. */
export function registerMap(definition: MapDefinition, input: MapScriptInput, logPrefix?: string) {
  const product = definition.select(input.config);
  return register(product, {
    ...(input.plotEffectAliases ? { plotEffectAliases: input.plotEffectAliases } : {}),
    sourceConfigId: product.id,
    ...(logPrefix ? { logPrefix } : {}),
    ...(input.kind === "run"
      ? { seed: input.seed, runCorrelation: input.runCorrelation }
      : { configHash: input.configHash, envelopeHash: input.envelopeHash }),
  });
}
