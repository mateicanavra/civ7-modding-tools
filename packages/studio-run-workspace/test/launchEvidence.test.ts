import { describe, expect, it } from "vitest";
import { snapshotRunInGameExactAuthorshipEvidence } from "../src/authorship-evidence.js";
import { snapshotLaunchEnvelope } from "../src/launch-envelope.js";
import {
  createRunArtifactId,
  STUDIO_RUN_MAP_ROW_ID,
  STUDIO_RUN_MAP_SCRIPT_PATH,
  STUDIO_RUN_MOD_ID,
} from "../src/paths.js";

function launchInput() {
  return {
    seed: 43,
    gameSeed: 47,
    worldSettings: { mapSize: "MAPSIZE_STANDARD" },
    setupConfig: {
      gameOptions: {},
      mapOptions: {},
      playerOptions: [{ playerId: 0, options: {} }],
    },
    canonicalConfig: {
      id: "studio-current",
      name: "Studio Current",
      description: "Current Studio editor configuration.",
      recipe: "standard" as const,
      sortIndex: 9999,
      latitudeBounds: { topLatitude: 80, bottomLatitude: -80 },
      config: {},
    },
  };
}

describe("Run in Game launch envelope seed admission", () => {
  it("accepts and owns the signed 32-bit seed boundaries", () => {
    const snapshot = snapshotLaunchEnvelope({
      ...launchInput(),
      seed: -0x8000_0000,
      gameSeed: 0x7fff_ffff,
    });

    expect(snapshot.seed).toBe(-0x8000_0000);
    expect(snapshot.gameSeed).toBe(0x7fff_ffff);
    expect(Object.isFrozen(snapshot)).toBe(true);
    expect(Object.isFrozen(snapshot.setupConfig)).toBe(true);
    expect(Object.isFrozen(snapshot.canonicalConfig)).toBe(true);
  });

  it("preserves and freezes array options without admitting duplicate player slots", () => {
    const snapshot = snapshotLaunchEnvelope({
      ...launchInput(),
      setupConfig: {
        gameOptions: { Crises: ["CRISIS_A", "CRISIS_B"] },
        mapOptions: { StartPosition: "START_POSITION_STANDARD" },
        playerOptions: [
          { playerId: 0, options: { PlayerLeader: "LEADER_HATSHEPSUT" } },
          { playerId: 1, options: { PlayerLeader: "LEADER_ASHOKA" } },
        ],
      },
    });

    expect(snapshot.setupConfig.gameOptions.Crises).toEqual(["CRISIS_A", "CRISIS_B"]);
    expect(Object.isFrozen(snapshot.setupConfig.gameOptions.Crises)).toBe(true);
    expect(() =>
      snapshotLaunchEnvelope({
        ...launchInput(),
        setupConfig: {
          gameOptions: {},
          mapOptions: {},
          playerOptions: [
            { playerId: 0, options: {} },
            { playerId: 0, options: { PlayerLeader: "LEADER_ASHOKA" } },
          ],
        },
      })
    ).toThrow("unique playerOptions");
  });

  it.each([
    ["map fractional", "seed", 1.5],
    ["game fractional", "gameSeed", -1.5],
    ["map underflow", "seed", -0x8000_0001],
    ["game overflow", "gameSeed", 0x8000_0000],
  ] as const)("rejects %s before freezing a launch envelope", (_label, field, value) => {
    expect(() => snapshotLaunchEnvelope({ ...launchInput(), [field]: value })).toThrow(
      "signed 32-bit map and game seeds"
    );
  });
});

describe("Run in Game exact Civ7 setup seed evidence", () => {
  it("admits and freezes both signed seed boundaries", () => {
    const evidence = snapshotRunInGameExactAuthorshipEvidence(
      unresolvedExactAuthorship({
        mapSeed: -0x8000_0000,
        gameSeed: 0x7fff_ffff,
      })
    );

    expect(evidence?.civSetup).toEqual({
      mapSeed: -0x8000_0000,
      gameSeed: 0x7fff_ffff,
    });
    expect(Object.isFrozen(evidence)).toBe(true);
    expect(Object.isFrozen(evidence?.civSetup)).toBe(true);
  });

  it.each([
    ["map fractional", { mapSeed: 1.5, gameSeed: 47 }],
    ["game fractional", { mapSeed: 43, gameSeed: -1.5 }],
    ["map underflow", { mapSeed: -0x8000_0001, gameSeed: 47 }],
    ["game overflow", { mapSeed: 43, gameSeed: 0x8000_0000 }],
  ] as const)("rejects %s from exact Civ7 setup evidence", (_label, civSetup) => {
    expect(snapshotRunInGameExactAuthorshipEvidence(unresolvedExactAuthorship(civSetup))).toBe(
      undefined
    );
  });
});

it("copies and deeply freezes a complete packet for offline comparison", () => {
  const { seed, gameSeed, worldSettings } = launchInput();
  const { mapSize } = worldSettings;
  const requestId = "run-standard";
  const createdAt = "2026-07-27T00:00:00.000Z";
  const canonicalConfigDigest = "a".repeat(64);
  const launchEnvelopeDigest = "b".repeat(64);
  const mapScript = `{${STUDIO_RUN_MOD_ID}}/${STUDIO_RUN_MAP_SCRIPT_PATH}`;
  const identity = { requestId, canonicalConfigDigest, launchEnvelopeDigest };
  const script = (root: string) => {
    const path = `${root}/${STUDIO_RUN_MAP_SCRIPT_PATH}`;
    return {
      file: {
        path,
        sha256: "c".repeat(64),
        sizeBytes: 512,
        mtimeMs: Date.parse(createdAt),
        mtimeIso: createdAt,
      },
      content: {
        path,
        markers: [
          { id: "run-request-id", marker: requestId, present: true },
          { id: "run-canonical-config-digest", marker: canonicalConfigDigest, present: true },
          { id: "run-launch-envelope-digest", marker: launchEnvelopeDigest, present: true },
        ],
      },
    };
  };
  const local = script("generated-mod");
  const deployed = script(`Mods/${STUDIO_RUN_MOD_ID}`);
  const dimensions = { width: 84, height: 54 };
  const payload = () => ({ ...identity, seed, dimensions: { ...dimensions } });
  const packet = {
    status: "complete",
    ...identity,
    createdAt,
    request: { recipeId: "standard", seed, gameSeed, mapSize },
    materialization: {
      mapScript,
      canonicalConfigDigest,
      launchEnvelopeDigest,
      generationManifestDigest: "d".repeat(64),
      runArtifactId: createRunArtifactId(requestId),
      generatedModRoot: "generated-mod",
      generatedModFileCount: 1,
      generatedModDigest: local.file.sha256,
      mapRowId: STUDIO_RUN_MAP_ROW_ID,
      localModScript: local.file,
      localModScriptContent: local.content,
      deployedModScript: deployed.file,
      deployedModScriptContent: deployed.content,
    },
    civSetup: { mapScript, mapSize, mapSeed: seed, gameSeed, rowCount: 1 },
    runtime: {
      seed,
      ...dimensions,
      plotCount: dimensions.width * dimensions.height,
      turn: 1,
      gameHash: 123456,
      sourceSnapshotId: "runtime-1",
      snapshotHash: "f".repeat(64),
    },
    log: {
      ...payload(),
      evidencePayload: payload(),
      completionPayload: payload(),
      matched: ["[mapgen-evidence]", "[mapgen-complete]"],
    },
    unresolvedLinks: [],
  };
  const evidence = snapshotRunInGameExactAuthorshipEvidence(packet);
  if (evidence?.status !== "complete") throw new Error("Expected a complete packet");
  expect(evidence).toEqual(packet);
  expect(
    snapshotRunInGameExactAuthorshipEvidence({ ...packet, unresolvedLinks: ["runtime.seed"] })
  ).toBeUndefined();
  const markers = evidence.materialization.deployedModScriptContent.markers;
  for (const part of [
    evidence,
    evidence.request,
    evidence.materialization,
    markers,
    markers[0],
    evidence.civSetup,
    evidence.runtime,
    evidence.log,
    evidence.log.dimensions,
    evidence.log.evidencePayload,
    evidence.log.completionPayload,
    evidence.log.matched,
    evidence.unresolvedLinks,
  ]) {
    expect(Object.isFrozen(part)).toBe(true);
  }

  deployed.content.markers.pop();
  packet.log.evidencePayload.dimensions.width = 1;
  expect(markers).toHaveLength(3);
  expect(evidence.log.evidencePayload).toEqual(payload());
});

function unresolvedExactAuthorship(civSetup: Readonly<Record<string, unknown>>) {
  return {
    status: "unresolved",
    requestId: "run-exact-seeds",
    createdAt: "2026-07-27T00:00:00.000Z",
    request: {},
    materialization: {},
    civSetup,
    runtime: {},
    unresolvedLinks: ["runtime.map-surface"],
  } as const;
}
