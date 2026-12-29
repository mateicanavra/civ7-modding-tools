import standardRecipe, {
  projectStandardInitialSetup,
  STANDARD_INITIAL_GAME_OPTION_DESCRIPTORS,
  STANDARD_INITIAL_MAP_OPTION_DESCRIPTORS,
  STANDARD_INITIAL_PLAYER_OPTION_DESCRIPTORS,
} from "@swooper/swooper-physics/standard";
import { createMap } from "./entrypoint.js";
import type { SwooperMapInput } from "./input.js";

/** Register the same Standard calculation and physical setup projection for both producers. */
export function registerSwooperMap(input: SwooperMapInput) {
  return createMap({
    ...input.config,
    recipe: standardRecipe,
    sourceConfigId: input.config.id,
    ...(input.kind === "run"
      ? { runCorrelation: input.runCorrelation, seed: input.seed }
      : { configHash: input.configHash, envelopeHash: input.envelopeHash }),
    initialSetup: {
      requestedMapOptions: STANDARD_INITIAL_MAP_OPTION_DESCRIPTORS,
      requestedGameOptions: STANDARD_INITIAL_GAME_OPTION_DESCRIPTORS,
      requestedPlayerOptions: STANDARD_INITIAL_PLAYER_OPTION_DESCRIPTORS,
      project: projectStandardInitialSetup,
    },
  });
}
