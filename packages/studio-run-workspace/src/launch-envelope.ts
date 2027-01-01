import {
  Civ7GameOptionsSchema,
  Civ7MapOptionsSchema,
  Civ7PlayerSetupSchema,
  Civ7PlayerSetupsSchema,
  Civ7SignedIntSeedSchema,
} from "@civ7/map-policy/setup";
import {
  type DeepReadonly,
  freezeSnapshot,
  type MapConfigEnvelope,
  mapConfigEnvelopeSchema,
  snapshotMapConfigEnvelope,
} from "@civ7/mapgen-config";
import { type Static, Type } from "typebox";
import { Value } from "typebox/value";

/** Portable scalar or exclusion-list value carried by one authored Civ7 setup option. */
const setupOptionValue = Type.Union([
  Type.String(),
  Type.Number(),
  Type.Boolean(),
  Type.Array(Type.String(), { uniqueItems: true }),
]);
export type RunInGameSetupOptionValue = Static<typeof setupOptionValue>;

const savedSetupSingleLine = Type.String({
  minLength: 1,
  maxLength: 512,
  pattern: "^(?=.*\\S)[^\\r\\n\\0]+$",
});

// Only the selected setup fields and requested choices belong in an attempt
// receipt. A shell readback cannot identify the world that eventually loads.
const setupParameter = Type.String({ pattern: "^[a-zA-Z][a-zA-Z0-9_]{0,127}$" });
const setupSlot = Type.Integer({ minimum: 0, maximum: 63 });
/** Identify a failed shell setup check without recording file contents or arbitrary native values. */
export const setupIssue = Type.Object(
  {
    check: Type.String({ pattern: "^[a-z][a-z0-9-]{0,63}$" }),
    parameter: Type.Optional(setupParameter),
    playerId: Type.Optional(setupSlot),
  },
  { additionalProperties: false }
);
export type SetupIssue = Static<typeof setupIssue>;
/** Settings and requested choices read back before Host, not evidence of the world that loaded. */
export const preHostSetup = Type.Object(
  {
    mapSize: Type.String({ pattern: "^MAPSIZE_[A-Z0-9_]+$" }),
    playerCount: Type.Integer({ minimum: 2, maximum: 64 }),
    mapSeed: Civ7SignedIntSeedSchema,
    gameSeed: Civ7SignedIntSeedSchema,
    choices: Type.Array(
      Type.Object(
        {
          parameter: setupParameter,
          playerId: Type.Optional(setupSlot),
          value: setupOptionValue,
        },
        { additionalProperties: false }
      )
    ),
  },
  { additionalProperties: false }
);
export type PreHostSetup = Static<typeof preHostSetup>;

/** Stable reference to a provider-owned saved setup selected for launch. */
export const savedSetupConfigRef = Type.Object(
  {
    id: savedSetupSingleLine,
    displayName: savedSetupSingleLine,
    fileName: Type.String({
      minLength: 9,
      maxLength: 512,
      pattern: "^[^/\\\\\\r\\n\\0]+\\.[Cc][Ii][Vv]7[Cc][Ff][Gg]$",
    }),
  },
  { additionalProperties: false }
);
export type RunInGameSavedSetupConfigRef = Static<typeof savedSetupConfigRef>;

/** One unique initial Civ7 player slot and its closed official setup options. */
const playerSetupConfig = Civ7PlayerSetupSchema;
export type RunInGamePlayerSetupConfig = Static<typeof playerSetupConfig>;

/** Complete authored Civ7 launch setup grouped by official game, map, and player ownership. */
export const setupConfig = Type.Object(
  {
    savedConfig: Type.Optional(savedSetupConfigRef),
    mapScript: Type.Optional(Type.String({ minLength: 1, pattern: "^[^\\r\\n\\0]+$" })),
    gameOptions: Civ7GameOptionsSchema,
    mapOptions: Civ7MapOptionsSchema,
    playerOptions: Civ7PlayerSetupsSchema,
  },
  { additionalProperties: false }
);
export type RunInGameSetupConfig = DeepReadonly<Static<typeof setupConfig>>;

/** Runtime world settings needed in addition to the authored setup configuration. */
export const runInGameWorldSettings = Type.Object(
  {
    mapSize: Type.String({ minLength: 1 }),
    playerCount: Type.Optional(Type.Integer()),
    resources: Type.Optional(Type.String()),
  },
  { additionalProperties: false }
);
export type RunInGameWorldSettings = Readonly<{
  mapSize: string;
  playerCount?: number;
  resources?: string;
}>;

/** Complete immutable launch input retained after admission. */
export const launchEnvelope = Type.Object(
  {
    seed: Civ7SignedIntSeedSchema,
    gameSeed: Civ7SignedIntSeedSchema,
    worldSettings: runInGameWorldSettings,
    setupConfig,
    canonicalConfig: mapConfigEnvelopeSchema,
  },
  { additionalProperties: false }
);

/** One submission retained by the author before send and repeated verbatim on lookup. */
export const runAttempt = Type.Object(
  {
    ...launchEnvelope.properties,
    // A canonical UUID is a strict subset of the workspace storage-key grammar.
    requestId: Type.String({
      pattern: "^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$",
    }),
    origin: Type.Object(
      {
        serverInstanceId: Type.String({ minLength: 1 }),
        serverStartedAt: Type.String({ minLength: 1 }),
      },
      { additionalProperties: false }
    ),
  },
  { additionalProperties: false }
);

/** The withdrawal condition changes the command, never the identity of the attempt. */
export const runCancellation = Type.Object(
  {
    ...runAttempt.properties,
    condition: Type.Optional(Type.Literal("only-if-unadmitted")),
  },
  { additionalProperties: false }
);

/**
 * The runtime snapshot is deliberately separate from TypeBox's mutable wire
 * static type. TypeBox owns structural validation; this type owns the frozen
 * value that crosses the process boundary.
 */
export type LaunchEnvelope = Readonly<{
  seed: number;
  gameSeed: number;
  worldSettings: RunInGameWorldSettings;
  setupConfig: RunInGameSetupConfig;
  canonicalConfig: MapConfigEnvelope;
}>;

export type LaunchEnvelopeDigest = string;

/** Creates an immutable launch envelope from one admitted complete config. */
export function snapshotLaunchEnvelope(
  args: Readonly<{
    seed: number;
    gameSeed: number;
    worldSettings: RunInGameWorldSettings;
    setupConfig: RunInGameSetupConfig;
    canonicalConfig: MapConfigEnvelope;
  }>
): LaunchEnvelope {
  const canonicalConfig = snapshotMapConfigEnvelope(args.canonicalConfig);
  if (canonicalConfig === undefined) {
    throw new TypeError("Run in Game requires a complete portable config envelope.");
  }
  const setupConfig = validateRunInGameSetupConfig(args.setupConfig);
  if (!setupConfig.ok) throw new TypeError(setupConfig.message);
  const snapshot = {
    seed: args.seed,
    gameSeed: args.gameSeed,
    worldSettings: {
      mapSize: args.worldSettings.mapSize,
      ...(args.worldSettings.playerCount === undefined
        ? {}
        : { playerCount: args.worldSettings.playerCount }),
      ...(args.worldSettings.resources === undefined
        ? {}
        : { resources: args.worldSettings.resources }),
    },
    setupConfig: setupConfig.value,
    canonicalConfig,
  };
  if (!Value.Check(launchEnvelope, snapshot)) {
    throw new TypeError("Run in Game requires signed 32-bit map and game seeds.");
  }
  freezeSnapshot(snapshot);
  return snapshot;
}

function snapshotRunInGameSetupConfig(
  value: RunInGameSetupConfig
): DeepReadonly<RunInGameSetupConfig> {
  return freezeSnapshot({
    ...(value.savedConfig === undefined
      ? {}
      : {
          savedConfig: {
            id: value.savedConfig.id,
            displayName: value.savedConfig.displayName,
            fileName: value.savedConfig.fileName,
          },
        }),
    ...(value.mapScript === undefined ? {} : { mapScript: value.mapScript }),
    gameOptions: Value.Clone(value.gameOptions),
    mapOptions: Value.Clone(value.mapOptions),
    playerOptions: value.playerOptions.map((player) => {
      return { playerId: player.playerId, options: Value.Clone(player.options) };
    }),
  });
}

export type RunInGameSetupConfigValidation =
  | Readonly<{ ok: true; value: RunInGameSetupConfig }>
  | Readonly<{
      ok: false;
      message: string;
      diagnostics:
        | Readonly<{
            code: "run-in-game-setup-config-invalid";
            field: "setupConfig";
          }>
        | Readonly<{
            code: "run-in-game-map-script-invalid";
            field: "setupConfig.mapScript";
          }>
        | Readonly<{
            code: "run-in-game-saved-config-invalid";
            field: "setupConfig.savedConfig";
          }>;
    }>;

/** Admits one complete launch setup without inventing missing groups or dropping invalid options. */
export function validateRunInGameSetupConfig(value: unknown): RunInGameSetupConfigValidation {
  if (!isRecord(value)) return invalidSetupConfig();
  const mapScript = normalizeSetupMapScript(value.mapScript);
  if (!mapScript.ok) {
    return {
      ok: false,
      message: "Run in Game setupConfig.mapScript must be a non-empty single-line string.",
      diagnostics: {
        code: "run-in-game-map-script-invalid",
        field: "setupConfig.mapScript",
      },
    };
  }
  const savedConfig = normalizeSavedConfigRef(value.savedConfig);
  if (!savedConfig.ok) {
    return {
      ok: false,
      message: "Run in Game setupConfig.savedConfig must identify one Civ7Cfg file.",
      diagnostics: {
        code: "run-in-game-saved-config-invalid",
        field: "setupConfig.savedConfig",
      },
    };
  }
  if (!Value.Check(setupConfig, value)) {
    return invalidSetupConfig();
  }
  return {
    ok: true,
    value: snapshotRunInGameSetupConfig(Value.Parse(setupConfig, Value.Clone(value))),
  };
}

function invalidSetupConfig(): RunInGameSetupConfigValidation {
  return {
    ok: false,
    message:
      "Run in Game setupConfig must contain closed gameOptions, mapOptions, and unique playerOptions groups.",
    diagnostics: {
      code: "run-in-game-setup-config-invalid",
      field: "setupConfig",
    },
  };
}

type MapScriptNormalization =
  Readonly<{ ok: true; value: string | undefined }> | Readonly<{ ok: false }>;

function normalizeSetupMapScript(value: unknown): MapScriptNormalization {
  if (value === undefined || value === null) return { ok: true, value: undefined };
  if (typeof value !== "string") return { ok: true, value: undefined };
  if (value.trim().length === 0 || /[\n\r\0]/.test(value)) return { ok: false };
  return { ok: true, value };
}

type SavedConfigNormalization =
  | Readonly<{ ok: true; value: RunInGameSetupConfig["savedConfig"] | undefined }>
  | Readonly<{ ok: false }>;

function normalizeSavedConfigRef(value: unknown): SavedConfigNormalization {
  if (value === undefined) return { ok: true, value: undefined };
  if (!Value.Check(savedSetupConfigRef, value)) return { ok: false };
  return {
    ok: true,
    value: {
      id: value.id,
      displayName: value.displayName,
      fileName: value.fileName,
    },
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}
