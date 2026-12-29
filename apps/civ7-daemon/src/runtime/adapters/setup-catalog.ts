import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

type Civ7SetupCatalogOption = Readonly<{
  value: string;
  label: string;
}>;

type CatalogInput = Readonly<{
  repoRoot: string;
  appResourcesRoot?: string;
}>;

type CatalogMaps = {
  leaders: Map<string, Civ7SetupCatalogOption>;
  civilizations: Map<string, Civ7SetupCatalogOption>;
  difficulties: Map<string, Civ7SetupCatalogOption>;
  gameSpeeds: Map<string, Civ7SetupCatalogOption>;
};

type RowRecord = Readonly<Record<string, string>>;

const DIFFICULTY_ORDER = [
  "DIFFICULTY_SETTLER",
  "DIFFICULTY_PRINCE",
  "DIFFICULTY_KING",
  "DIFFICULTY_EMPEROR",
  "DIFFICULTY_IMMORTAL",
  "DIFFICULTY_DEITY",
  "DIFFICULTY_CUSTOM",
] as const;

const GAME_SPEED_ORDER = [
  "GAMESPEED_MARATHON",
  "GAMESPEED_EPIC",
  "GAMESPEED_STANDARD",
  "GAMESPEED_QUICK",
  "GAMESPEED_ONLINE",
] as const;

/** Loads and joins official setup resources into the catalog consumed by Studio selectors. */
export async function loadCiv7SetupCatalog(input: CatalogInput) {
  const mirror = join(input.repoRoot, ".civ7", "outputs", "resources");
  const maps: CatalogMaps = {
    leaders: new Map(),
    civilizations: new Map(),
    difficulties: new Map(),
    gameSpeeds: new Map(),
  };
  // Installed definitions take precedence, but only when the host selected an install.
  for (const root of [mirror, input.appResourcesRoot]) {
    if (!root) continue;
    const files = await listSetupXmlFiles(root);
    for (const file of files.sort()) {
      ingestSetupXml(await readFile(file, "utf8"), maps, root !== mirror);
    }
  }
  if (Object.values(maps).every((options) => options.size === 0)) {
    throw new Error("No Civ7 setup options found in configured resources");
  }

  return {
    observedAt: new Date().toISOString(),
    leaders: sortByLabel(Array.from(maps.leaders.values())),
    civilizations: sortByLabel(Array.from(maps.civilizations.values())),
    difficulties: sortByKnownOrder(Array.from(maps.difficulties.values()), DIFFICULTY_ORDER),
    gameSpeeds: sortByKnownOrder(Array.from(maps.gameSpeeds.values()), GAME_SPEED_ORDER),
  };
}

async function listSetupXmlFiles(root: string): Promise<string[]> {
  const files: string[] = [];
  try {
    await collectSetupXmlFiles(root, files);
  } catch (error) {
    if (
      !(
        error instanceof Error &&
        "code" in error &&
        error.code === "ENOENT" &&
        "path" in error &&
        error.path === root
      )
    )
      throw error;
  }
  return files;
}

async function collectSetupXmlFiles(directory: string, files: string[]): Promise<void> {
  const entries = await readdir(directory, { withFileTypes: true });
  for (const entry of entries) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      await collectSetupXmlFiles(path, files);
      continue;
    }
    if (!entry.isFile() || !entry.name.endsWith(".xml")) continue;
    if (!/(?:civilization|leader|difficult|game-speeds|gamespeed)/i.test(entry.name)) continue;
    files.push(path);
  }
}

function ingestSetupXml(text: string, maps: CatalogMaps, installed: boolean): void {
  for (const row of readXmlRows(text)) {
    const leader = row.LeaderType;
    if (leader && isMajorLeaderValue(leader) && isPlayableLeaderRow(row)) {
      addOption(maps.leaders, leader, row.Name, installed);
    }

    const civilization = row.CivilizationType;
    if (
      civilization &&
      isPlayableCivilizationValue(civilization) &&
      isPlayableCivilizationRow(row)
    ) {
      addOption(maps.civilizations, civilization, row.Name, installed);
    }

    const difficulty = row.DifficultyType;
    if (difficulty && /^DIFFICULTY_[A-Z0-9_]+$/.test(difficulty) && row.Name) {
      addOption(maps.difficulties, difficulty, row.Name, installed);
    }

    const gameSpeed = row.GameSpeedType;
    if (gameSpeed && /^GAMESPEED_[A-Z0-9_]+$/.test(gameSpeed) && row.Name) {
      addOption(maps.gameSpeeds, gameSpeed, row.Name, installed);
    }
  }
}

function readXmlRows(text: string): RowRecord[] {
  const rows: RowRecord[] = [];
  const rowPattern = /<Row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/Row>)/g;
  let match: RegExpExecArray | null;
  while ((match = rowPattern.exec(text)) !== null) {
    rows.push({
      ...readXmlAttributes(match[1] ?? ""),
      ...readXmlChildren(match[2] ?? ""),
    });
  }
  return rows;
}

function readXmlAttributes(text: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const attrPattern = /([A-Za-z0-9_:-]+)="([^"]*)"/g;
  let match: RegExpExecArray | null;
  while ((match = attrPattern.exec(text)) !== null) {
    attrs[match[1]!] = decodeXml(match[2] ?? "");
  }
  return attrs;
}

function readXmlChildren(text: string): Record<string, string> {
  const children: Record<string, string> = {};
  const childPattern = /<([A-Za-z0-9_:-]+)>([^<]*)<\/\1>/g;
  let match: RegExpExecArray | null;
  while ((match = childPattern.exec(text)) !== null) {
    children[match[1]!] = decodeXml(match[2]?.trim() ?? "");
  }
  return children;
}

function addOption(
  map: Map<string, Civ7SetupCatalogOption>,
  value: string,
  name: string | undefined,
  installed: boolean
): void {
  if (installed || !map.has(value)) {
    map.set(value, { value, label: labelForCiv7Value(value, name) });
  }
}

function isMajorLeaderValue(value: string): boolean {
  return (
    /^LEADER_[A-Z0-9_]+$/.test(value) &&
    value !== "LEADER_DEFAULT" &&
    value !== "LEADER_INDEPENDENT" &&
    !value.startsWith("LEADER_MINOR_CIV_")
  );
}

function isPlayableLeaderRow(row: RowRecord): boolean {
  if (!row.Name) return false;
  if (row.IsIndependentLeader === "true") return false;
  if (row.IsMajorLeader !== undefined) return row.IsMajorLeader === "true";
  return true;
}

function isPlayableCivilizationValue(value: string): boolean {
  return (
    /^CIVILIZATION_[A-Z0-9_]+$/.test(value) &&
    value !== "CIVILIZATION_NONE" &&
    value !== "CIVILIZATION_INDEPENDENT" &&
    !value.startsWith("CIVILIZATION_PLACEHOLDER")
  );
}

function isPlayableCivilizationRow(row: RowRecord): boolean {
  if (!row.Name) return false;
  if (row.StartingCivilizationLevelType !== undefined) {
    return row.StartingCivilizationLevelType === "CIVILIZATION_LEVEL_FULL_CIV";
  }
  return true;
}

function labelForCiv7Value(value: string, name: string | undefined): string {
  if (name && !name.startsWith("LOC_")) return name;
  const source = name && name.startsWith("LOC_") ? name : value;
  return source
    .replace(/^LOC_/, "")
    .replace(/_NAME$/, "")
    .replace(/^(?:LEADER_|CIVILIZATION_|DIFFICULTY_|GAMESPEED_)/, "")
    .replace(/^(?:LEADER_|CIVILIZATION_|DIFFICULTY_|GAMESPEED_)/, "")
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (match) => match.toUpperCase());
}

function decodeXml(value: string): string {
  return value
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&gt;/g, ">")
    .replace(/&lt;/g, "<")
    .replace(/&amp;/g, "&");
}

function sortByLabel(options: Civ7SetupCatalogOption[]): Civ7SetupCatalogOption[] {
  return options.sort((a, b) => a.label.localeCompare(b.label) || a.value.localeCompare(b.value));
}

function sortByKnownOrder(
  options: Civ7SetupCatalogOption[],
  order: ReadonlyArray<string>
): Civ7SetupCatalogOption[] {
  const positions = new Map(order.map((value, index) => [value, index]));
  return options.sort((a, b) => {
    const aPosition = positions.get(a.value) ?? Number.MAX_SAFE_INTEGER;
    const bPosition = positions.get(b.value) ?? Number.MAX_SAFE_INTEGER;
    return (
      aPosition - bPosition || a.label.localeCompare(b.label) || a.value.localeCompare(b.value)
    );
  });
}
