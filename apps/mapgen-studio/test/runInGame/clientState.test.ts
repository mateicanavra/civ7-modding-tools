import { serializeMapConfigEnvelope } from "@swooper/mapgen-config";
import { describe, expect, it } from "vitest";
import { getRecipeDefaultCanonicalConfig } from "@/features/configAuthoring/canonicalConfig";
import {
  relationForRunInGameOperation,
  snapshotRunInGameInputs,
} from "@/features/runInGame/clientState";
import type { RunInGameOperationStatus } from "@/features/runInGame/status";

const worldSettings = {
  mapSize: "MAPSIZE_STANDARD" as const,
  playerCount: 8,
  resources: "balanced" as const,
};
const setupConfig = {
  gameOptions: {},
  mapOptions: {},
  playerOptions: [{ playerId: 0, options: {} }],
};
const status: RunInGameOperationStatus = {
  requestId: "studio-run-in-game-test",
  diagnosticsId: "details",
  phase: "completed",
  status: "completed",
  recoveryActions: ["copy-diagnostics"],
};

describe("Run in Game client state", () => {
  it("correlates only a server request id and local authoring revision", () => {
    const canonicalConfig = serializeMapConfigEnvelope(getRecipeDefaultCanonicalConfig("standard"));
    const snapshot = {
      requestId: status.requestId,
      ...snapshotRunInGameInputs({
        authoringRevision: 4,
        seed: "123",
        gameSeed: "456",
        worldSettings,
        setupConfig,
        canonicalConfig,
      }),
    };

    expect(relationForRunInGameOperation({ status, snapshot, authoringRevision: 4 })).toBe(
      "current"
    );
    expect(relationForRunInGameOperation({ status, snapshot, authoringRevision: 5 })).toBe("stale");
    expect(
      relationForRunInGameOperation({
        status: { ...status, requestId: "different-server-request" },
        snapshot,
        authoringRevision: 4,
      })
    ).toBe("unknown");
    expect(snapshot).not.toHaveProperty("fingerprint");
    expect(snapshot).not.toHaveProperty("canonicalConfigDigest");
    expect(snapshot).not.toHaveProperty("launchEnvelopeDigest");
  });

  it("retains an immutable snapshot of the complete configuration that was admitted", () => {
    const canonicalConfig = serializeMapConfigEnvelope(getRecipeDefaultCanonicalConfig("standard"));
    const launchedName = canonicalConfig.name;
    const snapshot = snapshotRunInGameInputs({
      authoringRevision: 1,
      seed: "123",
      gameSeed: "456",
      worldSettings,
      setupConfig,
      canonicalConfig,
    });

    canonicalConfig.name = "Edited after submission";

    expect(snapshot.launchEnvelope.canonicalConfig.name).toBe(launchedName);
    expect(snapshot.launchEnvelope.canonicalConfig).not.toBe(canonicalConfig);
    expect(Object.isFrozen(snapshot.launchEnvelope.canonicalConfig)).toBe(true);
    expect(snapshot.launchEnvelope.seed).toBe("123");
    expect(snapshot.launchEnvelope.gameSeed).toBe("456");
    expect(snapshot.launchEnvelope.worldSettings).toEqual(worldSettings);
  });
});
