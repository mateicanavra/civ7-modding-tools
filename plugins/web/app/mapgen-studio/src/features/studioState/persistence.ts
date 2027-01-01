import {
  freezeSnapshot,
  type MapConfigEnvelope,
  serializeMapConfigEnvelope,
  snapshotMapConfigEnvelope,
} from "@civ7/mapgen-config";
import type { WorldSettings } from "@civ7/mapgen-studio-ui/types";
import { setupConfig as setupConfigSchema } from "@civ7/studio-run-workspace/launch-envelope";
import { Value } from "typebox/value";
import { findRecipeArtifacts } from "../../recipes/catalog";
import { getCiv7MapSizePreset, normalizeCiv7WorldSettings } from "../civ7Setup/mapSizes";
import { parseCiv7StudioSeed } from "../civ7Setup/seedPolicy";
import {
  type Civ7StudioSetupConfig,
  migrateLegacyStudioSetupConfig,
  normalizeStudioSetupConfig,
} from "../civ7Setup/setupConfig";
import { admitCanonicalConfig, hasRecipePlaceholder } from "../configAuthoring/canonicalConfig";

/** One origin-wide snapshot pairs the working draft with its own project copy. */
export const STUDIO_AUTHORING_STATE_KEY = "mapgen-studio.authoring-state.v6";
const LEGACY_V5_STUDIO_AUTHORING_STATE_KEY = "mapgen-studio.authoring-state.v5";
const LEGACY_V4_STUDIO_AUTHORING_STATE_KEY = "mapgen-studio.authoring-state.v4";
const LEGACY_V3_STUDIO_AUTHORING_STATE_KEY = "mapgen-studio.authoring-state.v3";

export type StudioAuthoringStateSnapshot = Readonly<{
  schemaVersion: 6;
  savedAt: string;
  worldSettings: WorldSettings;
  seed: string;
  gameSeed: string;
  setupConfig: Civ7StudioSetupConfig;
  canonicalConfig: MapConfigEnvelope;
  /** Only an explicitly standalone draft can create a missing file with Current. */
  projectCopy: MapConfigEnvelope | "unnamed" | "standalone" | "unverified";
}>;

type KeyValueStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;
type StudioAuthoringData = Omit<StudioAuthoringStateSnapshot, "schemaVersion" | "savedAt">;

function browserStorage(): KeyValueStorage | null {
  try {
    return typeof window === "undefined" ? null : (window.localStorage ?? null);
  } catch {
    return null;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function hasExactlyKeys(value: Record<string, unknown>, keys: ReadonlyArray<string>): boolean {
  const actual = Object.keys(value).sort();
  return (
    actual.length === keys.length && actual.every((key, index) => key === [...keys].sort()[index])
  );
}

function parseWorldSettings(value: unknown): WorldSettings | undefined {
  if (!isRecord(value) || !hasExactlyKeys(value, ["mapSize", "playerCount", "resources"])) {
    return undefined;
  }
  const resources: readonly WorldSettings["resources"][] = ["balanced", "strategic"];
  const resourceMode = resources.find((entry) => entry === value.resources);
  if (
    typeof value.mapSize !== "string" ||
    resourceMode === undefined ||
    typeof value.playerCount !== "number" ||
    !Number.isInteger(value.playerCount)
  ) {
    return undefined;
  }
  try {
    const mapSize = value.mapSize as WorldSettings["mapSize"];
    if (value.playerCount < getCiv7MapSizePreset(mapSize).minPlayers) return undefined;
    return normalizeCiv7WorldSettings({
      mapSize,
      playerCount: value.playerCount,
      resources: resourceMode,
    });
  } catch {
    return undefined;
  }
}

function admitPersistedSeed(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const parsed = parseCiv7StudioSeed(value);
  return parsed.ok ? String(parsed.value) : undefined;
}

function parseStudioAuthoringData(
  parsed: Record<string, unknown>,
  seed: string,
  gameSeed: string,
  recoverRecipeConfig = false
): Omit<StudioAuthoringData, "projectCopy"> | null {
  const worldSettings = parseWorldSettings(parsed.worldSettings);
  const canonicalConfig = recoverRecipeConfig
    ? snapshotMapConfigEnvelope(parsed.canonicalConfig)
    : admitCanonicalConfig(parsed.canonicalConfig);
  if (
    worldSettings === undefined ||
    canonicalConfig === undefined ||
    findRecipeArtifacts(canonicalConfig.recipe) === null ||
    !Value.Check(setupConfigSchema, parsed.setupConfig)
  ) {
    return null;
  }
  return {
    worldSettings,
    seed,
    gameSeed,
    setupConfig: freezeSnapshot(Value.Parse(setupConfigSchema, Value.Clone(parsed.setupConfig))),
    canonicalConfig,
  };
}

function recoverProjectCopy(
  value: unknown,
  draft: MapConfigEnvelope
): StudioAuthoringData["projectCopy"] {
  if (value === "unnamed") return value;
  if (value === "standalone") return hasRecipePlaceholder(draft) ? "unnamed" : "standalone";
  const copy = admitCanonicalConfig(value);
  return copy && copy.id === draft.id && copy.recipe === draft.recipe ? copy : "unverified";
}

/** Recover a damaged opening copy as an editable draft without permitting Current. */
export function parseStudioAuthoringState(
  value: string | null,
  version: 5 | 6 = 6
): StudioAuthoringStateSnapshot | null {
  if (value === null) return null;
  try {
    const parsed: unknown = JSON.parse(value);
    if (
      !isRecord(parsed) ||
      !hasExactlyKeys(parsed, [
        "schemaVersion",
        "savedAt",
        "worldSettings",
        "seed",
        "gameSeed",
        "setupConfig",
        "canonicalConfig",
        ...(version === 6 && Object.hasOwn(parsed, "projectCopy") ? ["projectCopy"] : []),
      ]) ||
      parsed.schemaVersion !== version ||
      typeof parsed.savedAt !== "string"
    ) {
      return null;
    }
    const seed = admitPersistedSeed(parsed.seed);
    const gameSeed = admitPersistedSeed(parsed.gameSeed);
    if (seed === undefined || gameSeed === undefined) return null;
    // Recipe admission still gates save/import/run; recovery keeps unsupported values exportable.
    const data = parseStudioAuthoringData(parsed, seed, gameSeed, true);
    if (data === null) return null;
    return {
      schemaVersion: 6,
      savedAt: parsed.savedAt,
      ...data,
      projectCopy:
        version === 5 ? "unverified" : recoverProjectCopy(parsed.projectCopy, data.canonicalConfig),
    };
  } catch {
    return null;
  }
}

function parseLegacyStudioAuthoringState(
  value: string | null,
  version: 3 | 4
): Omit<StudioAuthoringData, "projectCopy"> | null {
  if (value === null) return null;
  try {
    const parsed: unknown = JSON.parse(value);
    if (
      !isRecord(parsed) ||
      !hasExactlyKeys(
        parsed,
        version === 3
          ? ["schemaVersion", "savedAt", "worldSettings", "seed", "setupConfig", "canonicalConfig"]
          : [
              "schemaVersion",
              "savedAt",
              "worldSettings",
              "seed",
              "gameSeed",
              "setupConfig",
              "canonicalConfig",
            ]
      ) ||
      parsed.schemaVersion !== version ||
      typeof parsed.savedAt !== "string"
    ) {
      return null;
    }
    const seed = admitPersistedSeed(parsed.seed);
    const gameSeed = version === 3 ? seed : admitPersistedSeed(parsed.gameSeed);
    if (seed === undefined || gameSeed === undefined) return null;
    const setupConfig = migrateLegacyStudioSetupConfig(parsed.setupConfig);
    return setupConfig === undefined
      ? null
      : parseStudioAuthoringData({ ...parsed, setupConfig }, seed, gameSeed);
  } catch {
    return null;
  }
}

/** Reads current authoring state or migrates supported setup-only snapshot versions. */
export function loadStudioAuthoringState(
  storage: KeyValueStorage | null = browserStorage()
): StudioAuthoringStateSnapshot | null {
  if (storage === null) return null;
  try {
    const current = storage.getItem(STUDIO_AUTHORING_STATE_KEY);
    if (current !== null) return parseStudioAuthoringState(current);
    // Read v5 in place until the next edit, including retired values kept for export.
    const previous = storage.getItem(LEGACY_V5_STUDIO_AUTHORING_STATE_KEY);
    if (previous !== null) return parseStudioAuthoringState(previous, 5);
    const legacy =
      parseLegacyStudioAuthoringState(storage.getItem(LEGACY_V4_STUDIO_AUTHORING_STATE_KEY), 4) ??
      parseLegacyStudioAuthoringState(storage.getItem(LEGACY_V3_STUDIO_AUTHORING_STATE_KEY), 3);
    if (legacy === null) return null;
    saveStudioAuthoringState({ ...legacy, projectCopy: "unverified" }, storage);
    const migrated = parseStudioAuthoringState(storage.getItem(STUDIO_AUTHORING_STATE_KEY));
    if (migrated !== null) {
      storage.removeItem(LEGACY_V4_STUDIO_AUTHORING_STATE_KEY);
      storage.removeItem(LEGACY_V3_STUDIO_AUTHORING_STATE_KEY);
    }
    return migrated;
  } catch {
    return null;
  }
}

/** Retires every persisted authoring-state version so cleared state cannot remigrate. */
export function retireStudioAuthoringState(
  storage: KeyValueStorage | null = browserStorage()
): void {
  if (storage === null) return;
  try {
    storage.removeItem(STUDIO_AUTHORING_STATE_KEY);
    storage.removeItem(LEGACY_V5_STUDIO_AUTHORING_STATE_KEY);
    storage.removeItem(LEGACY_V4_STUDIO_AUTHORING_STATE_KEY);
    storage.removeItem(LEGACY_V3_STUDIO_AUTHORING_STATE_KEY);
  } catch {
    // Refresh recovery removal is best effort.
  }
}

/** Persists an immutable current-schema snapshot of the user-authored launch state. */
export function saveStudioAuthoringState(
  args: Omit<StudioAuthoringStateSnapshot, "schemaVersion" | "savedAt">,
  storage: KeyValueStorage | null = browserStorage()
): void {
  if (storage === null) return;
  const seed = admitPersistedSeed(args.seed);
  const gameSeed = admitPersistedSeed(args.gameSeed);
  if (seed === undefined || gameSeed === undefined) return;
  const canonicalConfig = admitCanonicalConfig(args.canonicalConfig);
  if (canonicalConfig === undefined) return;
  try {
    storage.setItem(
      STUDIO_AUTHORING_STATE_KEY,
      JSON.stringify({
        schemaVersion: 6,
        savedAt: new Date().toISOString(),
        worldSettings: normalizeCiv7WorldSettings(args.worldSettings),
        seed,
        gameSeed,
        setupConfig: normalizeStudioSetupConfig(args.setupConfig),
        canonicalConfig: serializeMapConfigEnvelope(canonicalConfig),
        projectCopy:
          typeof args.projectCopy === "string"
            ? args.projectCopy
            : serializeMapConfigEnvelope(args.projectCopy),
      })
    );
  } catch {
    // Refresh recovery must not break live authoring.
  }
}
