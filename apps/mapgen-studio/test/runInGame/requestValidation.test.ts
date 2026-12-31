import type { JsonWireObject, MapConfigEnvelope } from "@civ7/mapgen-config";
import { describe, expect, it } from "vitest";
import { snapshotRunInGameInputs } from "@/features/runInGame/clientState";
import { createRunAttempt } from "@/features/runInGame/session";
import type { orpcClient } from "@/lib/orpc";

describe("Run in Game browser handoff", () => {
  it("builds the public oRPC start input from the browser handoff shape", async () => {
    const setupConfig = {
      savedConfig: {
        id: "tot-basic-mods",
        displayName: "Test of Time Basic Mods",
        fileName: "ToT_BasicModsEnabled.Civ7Cfg",
      },
      gameOptions: { GameSpeeds: "GAMESPEED_STANDARD" },
      mapOptions: {},
      playerOptions: [{ playerId: 0, options: { PlayerLeader: "LEADER_HATSHEPSUT" } }],
    };

    const { launchEnvelope: request } = snapshotRunInGameInputs({
      authoringRevision: 1,
      canonicalConfig: canonicalConfig({ continents: { targetLandRatio: 0.42 } }),
      seed: 1538316415,
      gameSeed: 1538316416,
      worldSettings: {
        mapSize: "MAPSIZE_HUGE",
        playerCount: 10,
        resources: "balanced",
      },
      setupConfig,
    });

    const origin = { serverInstanceId: "first", serverStartedAt: "now" };
    const wire: Parameters<typeof orpcClient.runInGame.start>[0] = createRunAttempt(
      request,
      origin
    );
    expect(wire.origin).not.toBe(origin);
    expect(wire.setupConfig).not.toBe(request.setupConfig);
    expect(wire).toEqual({
      requestId: expect.any(String),
      origin,
      canonicalConfig: canonicalConfig({ continents: { targetLandRatio: 0.42 } }),
      seed: 1538316415,
      gameSeed: 1538316416,
      worldSettings: {
        mapSize: "MAPSIZE_HUGE",
        playerCount: 10,
        resources: "balanced",
      },
      setupConfig,
    });
    setupConfig.playerOptions.splice(0, 1);
    expect(request.setupConfig.playerOptions[0]?.options.PlayerLeader).toBe("LEADER_HATSHEPSUT");
  });
});

function canonicalConfig(config: JsonWireObject): MapConfigEnvelope {
  return {
    id: "studio-current",
    name: "Studio Current",
    description: "Current Studio editor configuration.",
    recipe: "standard" as const,
    sortIndex: 9999,
    latitudeBounds: { topLatitude: 80, bottomLatitude: -80 },
    config,
  };
}
