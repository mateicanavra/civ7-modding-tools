import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

// The file and catalog enter through the real daemon readers. The saved choices
// deliberately disagree with every override the author will select.
export async function riverTrial(repoRoot: string) {
  const resources = join(repoRoot, ".civ7", "outputs", "resources");
  const savedConfigsRoot = join(repoRoot, "Saves", "Single");
  await mkdir(resources, { recursive: true });
  await mkdir(savedConfigsRoot, { recursive: true });
  await writeFile(
    join(resources, "leaders.xml"),
    `<Database>
      <Leaders>
        <Row LeaderType="LEADER_AMINA" Name="Amina" IsMajorLeader="true"/>
        <Row LeaderType="LEADER_AUGUSTUS" Name="Augustus" IsMajorLeader="true"/>
      </Leaders>
      <Civilizations>
        <Row CivilizationType="CIVILIZATION_EGYPT" Name="Egypt" StartingCivilizationLevelType="CIVILIZATION_LEVEL_FULL_CIV"/>
        <Row CivilizationType="CIVILIZATION_ROME" Name="Rome" StartingCivilizationLevelType="CIVILIZATION_LEVEL_FULL_CIV"/>
      </Civilizations>
      <Difficulties>
        <Row DifficultyType="DIFFICULTY_PRINCE" Name="Prince"/>
        <Row DifficultyType="DIFFICULTY_DEITY" Name="Deity"/>
      </Difficulties>
      <GameSpeeds>
        <Row GameSpeedType="GAMESPEED_QUICK" Name="Quick"/>
        <Row GameSpeedType="GAMESPEED_STANDARD" Name="Standard"/>
      </GameSpeeds>
    </Database>`
  );
  await writeFile(
    join(savedConfigsRoot, "River Trial.Civ7Cfg"),
    [
      "CIV7",
      "LEADER_AMINA",
      "CIVILIZATION_EGYPT",
      "DIFFICULTY_PRINCE",
      "GAMESPEED_QUICK",
      "MAPSIZE_SMALL",
    ].join("\0")
  );
  return savedConfigsRoot;
}

export function checkRiverTrialHost(hosted: unknown) {
  const script = "{civ7-controller}/maps/studio-run.js";
  // Inspect the simulated Network.hostGame boundary. A launch receipt
  // or a saved-file echo cannot establish what survived size defaults.
  assert.deepEqual(hosted, {
    server: 7,
    savedConfig: "River Trial.Civ7Cfg",
    map: { script, mapSize: 20, maxMajorPlayers: 10, mapSeed: -1486618096 },
    parameters: {
      Map: script,
      MapSize: "MAPSIZE_LARGE",
      MapRandomSeed: -1486618096,
      GameRandomSeed: -1486618097,
      Difficulty: "DIFFICULTY_DEITY",
      GameSpeeds: "GAMESPEED_STANDARD",
      StartPosition: "START_POSITION_STANDARD",
    },
    playerOptions: [
      {
        playerId: 0,
        options: {
          PlayerLeader: "LEADER_AUGUSTUS",
          PlayerCivilization: "CIVILIZATION_ROME",
        },
      },
    ],
    gameSeed: -1486618097,
    players: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
    human: [0],
    ai: [1, 2, 3, 4, 5, 6, 7, 8, 9],
    hidden: 0,
    slot: 3,
  });
}
