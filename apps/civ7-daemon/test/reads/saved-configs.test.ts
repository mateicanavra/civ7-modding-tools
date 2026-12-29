import { mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, onTestFinished, test } from "vitest";
import { createHostReads } from "../../src/runtime/adapters/host-reads.js";

async function fixture() {
  const directory = await mkdtemp(join(tmpdir(), "civ7-saved-config-"));
  onTestFinished(() => rm(directory, { recursive: true, force: true }));
  const reads = createHostReads({ repoRoot: directory, savedConfigsRoot: directory });
  return { directory, reads };
}

function civ7CfgRandomSeedRecord(seed: number, type: 8 | 9): Buffer {
  const record = Buffer.alloc(24);
  Buffer.from([0x33, 0x13, 0xe5, 0x0d]).copy(record, 0);
  record.writeUInt32LE(type, 4);
  record.writeUInt32LE(0, 8);
  record.writeUInt32LE(1, 12);
  record.writeUInt32LE(4, 16);
  record.writeInt32LE(seed, 20);
  return record;
}

function civ7CfgMaxMajorPlayersRecord(playerCount: number, hash = 0x0f9f_225c): Buffer {
  const record = Buffer.alloc(24);
  record.writeUInt32LE(hash, 0);
  record.writeUInt32LE(9, 4);
  record.writeUInt32LE(0, 8);
  record.writeUInt32LE(1, 12);
  record.writeUInt32LE(4, 16);
  record.writeInt32LE(playerCount, 20);
  return record;
}

function civ7CfgFixture(
  records: readonly Buffer[],
  maxMajorPlayers = civ7CfgMaxMajorPlayersRecord(6)
): Buffer {
  const [mapSeed, ...laterSeeds] = records;
  return Buffer.concat([
    Buffer.from(["CIV7", "3507297712", "MAPSIZE_SMALL"].join("\0")),
    Buffer.from([0]),
    ...(mapSeed ? [mapSeed, maxMajorPlayers] : []),
    ...laterSeeds,
  ]);
}

describe("daemon saved configurations", () => {
  test("keeps saved-config difficulty under game authority without inferring player difficulty", async () => {
    const { directory, reads } = await fixture();
    await writeFile(
      join(directory, "difficulty.Civ7Cfg"),
      Buffer.from(["CIV7", "DIFFICULTY_DEITY", "GAMESPEED_STANDARD"].join("\0"))
    );

    const result = await reads.savedConfigs({});

    expect(result.configurations).toHaveLength(1);
    expect(result.configurations[0]).toMatchObject({
      summary: {
        difficulty: "DIFFICULTY_DEITY",
        gameSpeed: "GAMESPEED_STANDARD",
      },
      gameOptions: {
        Difficulty: "DIFFICULTY_DEITY",
        GameSpeeds: "GAMESPEED_STANDARD",
      },
      playerOptions: [],
    });
  });

  test("reads exact Civ7Cfg setup scalars without reinterpreting numeric metadata", async () => {
    const { directory, reads } = await fixture();
    await writeFile(
      join(directory, "exact-seeds.Civ7Cfg"),
      civ7CfgFixture([
        civ7CfgRandomSeedRecord(-978_072_323, 8),
        civ7CfgRandomSeedRecord(-978_072_324, 9),
      ])
    );

    const result = await reads.savedConfigs({});

    expect(result.configurations).toHaveLength(1);
    expect(result.configurations[0]?.summary).toMatchObject({
      mapSeed: -978_072_323,
      gameSeed: -978_072_324,
      playerCount: 6,
    });
  });

  test("omits Civ7Cfg seed evidence for malformed or non-exact record cardinality", async () => {
    const { directory, reads } = await fixture();
    const malformed = civ7CfgRandomSeedRecord(-123, 8);
    malformed.writeUInt32LE(8, 16);
    await Promise.all([
      writeFile(join(directory, "one.Civ7Cfg"), civ7CfgFixture([civ7CfgRandomSeedRecord(-1, 8)])),
      writeFile(
        join(directory, "three.Civ7Cfg"),
        civ7CfgFixture([
          civ7CfgRandomSeedRecord(-1, 8),
          civ7CfgRandomSeedRecord(-2, 9),
          civ7CfgRandomSeedRecord(-3, 8),
        ])
      ),
      writeFile(
        join(directory, "malformed.Civ7Cfg"),
        civ7CfgFixture([malformed, civ7CfgRandomSeedRecord(-2, 9)])
      ),
      writeFile(
        join(directory, "wrong-map-key.Civ7Cfg"),
        civ7CfgFixture(
          [civ7CfgRandomSeedRecord(-1, 8), civ7CfgRandomSeedRecord(-2, 9)],
          civ7CfgMaxMajorPlayersRecord(6, 0xdead_beef)
        )
      ),
      writeFile(
        join(directory, "invalid-player-count.Civ7Cfg"),
        civ7CfgFixture(
          [civ7CfgRandomSeedRecord(-1, 8), civ7CfgRandomSeedRecord(-2, 9)],
          civ7CfgMaxMajorPlayersRecord(0)
        )
      ),
    ]);

    const result = await reads.savedConfigs({});

    expect(result.configurations).toHaveLength(5);
    for (const configuration of result.configurations) {
      expect(configuration.summary).not.toHaveProperty("mapSeed");
      expect(configuration.summary).not.toHaveProperty("gameSeed");
      expect(configuration.summary).not.toHaveProperty("playerCount");
    }
  });

  test("scans regular files only, returning grouped setup without paths or stat metadata", async () => {
    const { directory, reads } = await fixture();
    await writeFile(
      join(directory, "Test map.Civ7Cfg"),
      [
        "CIV7",
        "LEADER_INDEPENDENT",
        "LEADER_ALEXANDER",
        "CIVILIZATION_LEVEL_FULL_CIV",
        "CIVILIZATION_GREECE",
        "MAPSIZE_SMALL",
        "LOC_MAP_TEST_NAME",
      ].join("\0")
    );
    await writeFile(join(directory, "notes.txt"), "unrelated");
    await symlink(join(directory, "notes.txt"), join(directory, "link.Civ7Cfg"));
    const result = await reads.savedConfigs({});
    expect(result).toEqual({
      ok: true,
      observedAt: expect.any(String),
      configurations: [
        {
          id: "test-map",
          fileName: "Test map.Civ7Cfg",
          displayName: "Test map",
          summary: {
            leader: "LEADER_ALEXANDER",
            civilization: "CIVILIZATION_GREECE",
            mapSize: "MAPSIZE_SMALL",
            mapName: "LOC_MAP_TEST_NAME",
          },
          gameOptions: {},
          mapOptions: {},
          playerOptions: [
            {
              playerId: 0,
              options: {
                PlayerLeader: "LEADER_ALEXANDER",
                PlayerCivilization: "CIVILIZATION_GREECE",
              },
            },
          ],
        },
      ],
    });
  });

  test("distinguishes an empty configured directory from unavailable or malformed evidence", async () => {
    const { directory, reads } = await fixture();
    expect((await reads.savedConfigs({})).configurations).toEqual([]);
    await writeFile(join(directory, "invalid.Civ7Cfg"), "not a save");
    await expect(reads.savedConfigs({})).rejects.toThrow("header");
    const unbound = createHostReads({ repoRoot: directory });
    await expect(unbound.savedConfigs({})).rejects.toThrow("unavailable");
    await expect(unbound.setupConfig({})).rejects.toThrow("unavailable");
    await expect(unbound.setupCatalog({})).rejects.toThrow("No Civ7 setup options");
  });
});
