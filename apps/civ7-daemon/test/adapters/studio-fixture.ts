import type { createStudioStart } from "../../src/runtime/adapters/studio-start.js";

type Attempt = ReturnType<ReturnType<typeof createStudioStart>["forAttempt"]>;
type Request = Parameters<Attempt["prepare"]>[0];

export const requestId = "draft-A";
export const desiredScript = "{mod-swooper-studio-run}/maps/studio-run.js";
export const request: Request = {
  correlation: {
    requestId,
    runArtifactId: "run-a",
    generationManifestDigest: "manifest",
    launchEnvelopeDigest: "envelope",
    canonicalConfigDigest: "config",
  },
  desiredScript,
  playerIds: [0, 1, 2, 3, 4, 5],
  launchEnvelope: {
    seed: -456,
    gameSeed: 789,
    worldSettings: { mapSize: "MAPSIZE_STANDARD", playerCount: 6 },
    setupConfig: { gameOptions: {}, mapOptions: {}, playerOptions: [] },
    canonicalConfig: {
      id: "studio-current",
      name: "Current",
      description: "Draft",
      recipe: "standard",
      sortIndex: 0,
      latitudeBounds: { topLatitude: 80, bottomLatitude: -80 },
      config: {},
    },
  },
};
export const installed = {
  correlation: request.correlation,
  deployedModId: "mod-swooper-studio-run",
  deployedModDigest: "tree",
  materialization: { mapScript: desiredScript },
};
