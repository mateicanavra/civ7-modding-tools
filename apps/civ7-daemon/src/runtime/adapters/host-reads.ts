import { readdir, readFile, stat } from "node:fs/promises";
import { basename, extname, join } from "node:path";
import {
  type RunInGameSavedSetupConfigRef,
  savedSetupConfigRef,
  type setupConfig,
} from "@civ7/studio-run-workspace/launch-envelope";
import type { Static } from "typebox";
import { Check } from "typebox/value";
import { readRecipeDag } from "./recipe-dag.js";
import { loadCiv7SetupCatalog } from "./setup-catalog.js";
import { mapConfigDirectory, readMapConfigs } from "./swooper-map-config-source.js";

type HostReadRoots = Readonly<{
  repoRoot: string;
  appResourcesRoot?: string;
  savedConfigsRoot?: string;
}>;

type SavedSetupSummary = {
  gameSpeed?: string;
  mapSize?: string;
  mapName?: string;
  leader?: string;
  civilization?: string;
  difficulty?: string;
  mapSeed?: number;
  gameSeed?: number;
  playerCount?: number;
};

type SavedSetup = RunInGameSavedSetupConfigRef &
  Pick<Static<typeof setupConfig>, "gameOptions" | "mapOptions" | "playerOptions"> & {
    summary: SavedSetupSummary;
  };

/** Only the daemon composition selects the filesystem roots. No read implicitly opens a game connection. */
export function createHostReads({ repoRoot, appResourcesRoot, savedConfigsRoot }: HostReadRoots) {
  return {
    mapConfigs() {
      return readMapConfigs(mapConfigDirectory(repoRoot));
    },
    async recipeDag({ recipeId }: { recipeId: string }) {
      return readRecipeDag(recipeId);
    },
    async setupCatalog(_input: Record<string, never>) {
      const catalog = await loadCiv7SetupCatalog({ repoRoot, appResourcesRoot });
      return { ok: true as const, catalog };
    },
    async savedConfigs(_input: Record<string, never>) {
      if (!savedConfigsRoot) throw new Error("Civ7 saved configuration root is unavailable");
      const configurations = await readSavedConfigs(savedConfigsRoot);
      return { ok: true as const, observedAt: new Date().toISOString(), configurations };
    },
    async setupConfig(_input: Record<string, never>): Promise<never> {
      throw new Error("Live Civ7 setup observation is unavailable");
    },
  };
}

async function readSavedConfigs(root: string): Promise<SavedSetup[]> {
  const entries = await readdir(root, { withFileTypes: true });
  const configs: { modifiedAt: number; setup: SavedSetup }[] = [];
  for (const file of entries) {
    if (!file.isFile() || extname(file.name).toLowerCase() !== ".civ7cfg") continue;
    const path = join(root, file.name);
    const info = await stat(path);
    const setup = parseSavedConfig(file.name, await readFile(path));
    configs.push({ modifiedAt: info.mtimeMs, setup });
    if (configs.length === 200) break;
  }
  configs.sort(
    (a, b) => b.modifiedAt - a.modifiedAt || a.setup.displayName.localeCompare(b.setup.displayName)
  );
  return configs.map(({ setup }) => setup);
}

function parseSavedConfig(fileName: string, bytes: Buffer): SavedSetup {
  if (!bytes.subarray(0, 4).equals(Buffer.from("CIV7"))) {
    throw new Error("Invalid Civ7 saved configuration header");
  }
  const displayName = basename(fileName, extname(fileName));
  const ref = {
    id:
      displayName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "") || fileName,
    displayName,
    fileName,
  };
  if (!Check(savedSetupConfigRef, ref)) throw new Error("Invalid Civ7 saved configuration name");
  const strings = bytes.toString("latin1").match(/[\x20-\x7e]{3,}/g) ?? [];
  const summary = { ...summarizeCiv7CfgStrings(strings), ...readCiv7CfgSetupScalars(bytes) };
  const options = {
    ...(summary.leader ? { PlayerLeader: summary.leader } : {}),
    ...(summary.civilization ? { PlayerCivilization: summary.civilization } : {}),
  };
  return {
    ...ref,
    summary,
    gameOptions: {
      ...(summary.difficulty ? { Difficulty: summary.difficulty } : {}),
      ...(summary.gameSpeed ? { GameSpeeds: summary.gameSpeed } : {}),
    },
    mapOptions: {},
    playerOptions: Object.keys(options).length ? [{ playerId: 0, options }] : [],
  };
}

const CIV7_CFG_RANDOM_SEED_HASH = Buffer.from([0x33, 0x13, 0xe5, 0x0d]);
const CIV7_CFG_SCALAR_RECORD_BYTES = 24;
const CIV7_CFG_MAX_MAJOR_PLAYERS_HASH = 0x0f9f_225c;
const CIV7_CFG_INTEGER_TYPE = 9;

/**
 * Reads the typed Map/Game RandomSeed scalars and Map MaxMajorPlayers value observed in Civ7Cfg
 * section order.
 * This is intentionally not a general file parser: unexpected shape or cardinality returns no
 * evidence rather than guessing from unrelated numeric strings or partially understood records.
 */
function readCiv7CfgSetupScalars(
  bytes: Buffer
): Pick<SavedSetupSummary, "mapSeed" | "gameSeed" | "playerCount"> | undefined {
  const seeds: number[] = [];
  let playerCount: number | undefined;
  let offset = bytes.indexOf(CIV7_CFG_RANDOM_SEED_HASH);
  while (offset >= 0) {
    const end = offset + CIV7_CFG_SCALAR_RECORD_BYTES;
    if (
      end > bytes.length ||
      !isCiv7CfgSeedType(bytes.readUInt32LE(offset + 4)) ||
      bytes.readUInt32LE(offset + 8) !== 0 ||
      bytes.readUInt32LE(offset + 12) !== 1 ||
      bytes.readUInt32LE(offset + 16) !== 4
    ) {
      return undefined;
    }
    if (seeds.length === 0) {
      playerCount = readCiv7CfgMaxMajorPlayers(bytes, end);
      if (playerCount === undefined) return undefined;
    }
    seeds.push(bytes.readInt32LE(offset + 20));
    offset = bytes.indexOf(CIV7_CFG_RANDOM_SEED_HASH, end);
  }

  return seeds.length === 2 && playerCount !== undefined
    ? { mapSeed: seeds[0]!, gameSeed: seeds[1]!, playerCount }
    : undefined;
}

function readCiv7CfgMaxMajorPlayers(bytes: Buffer, offset: number): number | undefined {
  const end = offset + CIV7_CFG_SCALAR_RECORD_BYTES;
  if (
    end > bytes.length ||
    bytes.readUInt32LE(offset) !== CIV7_CFG_MAX_MAJOR_PLAYERS_HASH ||
    bytes.readUInt32LE(offset + 4) !== CIV7_CFG_INTEGER_TYPE ||
    bytes.readUInt32LE(offset + 8) !== 0 ||
    bytes.readUInt32LE(offset + 12) !== 1 ||
    bytes.readUInt32LE(offset + 16) !== 4
  ) {
    return undefined;
  }
  const value = bytes.readInt32LE(offset + 20);
  return value >= 1 && value <= 64 ? value : undefined;
}

function isCiv7CfgSeedType(type: number): boolean {
  return type === 8 || type === 9;
}

function summarizeCiv7CfgStrings(strings: ReadonlyArray<string>): SavedSetupSummary {
  const civilization = strings.find(
    (value) =>
      /^CIVILIZATION_[A-Z0-9_]+$/.test(value) &&
      !value.startsWith("CIVILIZATION_LEVEL_") &&
      value !== "CIVILIZATION_INDEPENDENT" &&
      value !== "CIVILIZATION_NONE"
  );
  const leader = strings.find(
    (value) =>
      /^LEADER_[A-Z0-9_]+$/.test(value) &&
      value !== "LEADER_DEFAULT" &&
      !value.startsWith("LEADER_MINOR_CIV_") &&
      value !== "LEADER_INDEPENDENT"
  );
  const summary: SavedSetupSummary = {};
  const gameSpeed = strings.find((value) => /^GAMESPEED_[A-Z0-9_]+$/.test(value));
  const mapSize = strings.find((value) => /^MAPSIZE_[A-Z0-9_]+$/.test(value));
  const mapName = strings.find((value) => /^LOC_MAP_[A-Z0-9_]+_NAME$/.test(value));
  const difficulty = strings.find((value) => /^DIFFICULTY_[A-Z0-9_]+$/.test(value));
  if (gameSpeed !== undefined) summary.gameSpeed = gameSpeed;
  if (mapSize !== undefined) summary.mapSize = mapSize;
  if (mapName !== undefined) summary.mapName = mapName;
  if (leader !== undefined) summary.leader = leader;
  if (civilization !== undefined) summary.civilization = civilization;
  if (difficulty !== undefined) summary.difficulty = difficulty;
  return summary;
}
