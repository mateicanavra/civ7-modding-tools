import { type Static, Type } from "typebox";
import { Check } from "typebox/value";
import { VisibilityEvidence, VisibilityQuery } from "./visibility.js";

export const closed = { additionalProperties: false };
export const Id = Type.String({
  minLength: 1,
  maxLength: 128,
  description: "Opaque correlation or document identity.",
});
const count = { minimum: 0, maximum: 2147483647 };
// One shell sample can cover the Controller, map dependency and temporary module.
const moduleId = Type.String({ minLength: 1, maxLength: 128, pattern: "^[^\\s\\0]+$" });
const moduleList = { minItems: 1, maxItems: 3 };
export const ModuleStatusQuery = Type.Object(
  { moduleIds: Type.Array(moduleId, { ...moduleList, uniqueItems: true }) },
  closed
);
export const ModuleStatusEvidence = Type.Array(
  Type.Object(
    {
      moduleId,
      configuredCount: Type.Integer(count),
      installedCount: Type.Integer(count),
      enabledCount: Type.Integer(count),
      activeCount: Type.Integer(count),
    },
    closed
  ),
  moduleList
);
export type ModuleStatusEvidence = Static<typeof ModuleStatusEvidence>;
export const MapSelectionEvidence = Type.Object(
  {
    mapScript: Type.String({
      minLength: 1,
      pattern: "\\S",
      description: "Exact map script selected in this shell document.",
    }),
    rowCount: Type.Integer({
      ...count,
      description: "Raw configuration Maps rows before filtering.",
    }),
    matchingRowCount: Type.Integer({
      ...count,
      description: "Rows whose File exactly equals the selected script.",
    }),
  },
  closed
);
export type MapSelectionEvidence = Static<typeof MapSelectionEvidence>;
const script = Type.String({ minLength: 1, pattern: "^(?=.*\\S)[^\\r\\n\\0]+$" });
export const MapEligibilityQuery = Type.Object({ desiredScript: script }, closed);
export const MapEligibilityEvidence = Type.Object(
  {
    selectedScript: script,
    desiredScript: script,
    rowCount: Type.Integer(count),
    matchingRowCount: Type.Integer({
      ...count,
      description: "Exact desired File across all domains.",
    }),
    standardRowCount: Type.Integer({
      ...count,
      description: "Matching ordinary StandardMaps rows.",
    }),
    matchingChoiceCount: Type.Integer({
      ...count,
      description: "Exact desired values in the effective Map menu.",
    }),
    eligibleChoiceCount: Type.Integer({
      ...count,
      description: "Valid matching choices backed by one ordinary StandardMaps row.",
    }),
  },
  closed
);
export type MapEligibilityEvidence = Static<typeof MapEligibilityEvidence>;

const seed = Type.Integer({ minimum: -2147483648, maximum: 2147483647 });
const seeds = { mapSeed: seed, gameSeed: seed };
export const MapSummaryQuery = Type.Object(
  { expectedPlayerId: VisibilityQuery.properties.expectedPlayerId },
  closed
);
export type MapSummaryQuery = Static<typeof MapSummaryQuery>;
/** The current game configuration cannot identify the map script's effective inputs. */
export const MapSummaryEvidence = Type.Object(
  {
    playerId: VisibilityEvidence.properties.playerId,
    observerId: VisibilityEvidence.properties.observerId,
    turn: VisibilityEvidence.properties.turn,
    mapSize: VisibilityEvidence.properties.mapSize,
    mapScript: script,
    loadingState: Type.Union([
      Type.Literal("WaitingForUIReady"),
      Type.Literal("WaitingToStart"),
      Type.Literal("GameStarted"),
    ]),
    ...seeds,
  },
  closed
);
export type MapSummaryEvidence = Static<typeof MapSummaryEvidence>;
export function matchesMapSummary(query: MapSummaryQuery, evidence: MapSummaryEvidence) {
  return (
    Check(MapSummaryEvidence, evidence) &&
    evidence.playerId === query.expectedPlayerId &&
    evidence.observerId === evidence.playerId
  );
}

export const BeginEvidence = Type.Object(
  {
    playerId: VisibilityEvidence.properties.playerId,
    observerId: VisibilityEvidence.properties.observerId,
    turn: VisibilityEvidence.properties.turn,
    mapScript: script,
    loadingState: Type.Literal("WaitingForUIReady"),
  },
  closed
);
export type BeginEvidence = Static<typeof BeginEvidence>;

export const RestartQuery = Type.Object(
  { expectedPlayerId: VisibilityQuery.properties.expectedPlayerId },
  closed
);
export const RestartEvidence = Type.Object(
  {
    playerId: VisibilityEvidence.properties.playerId,
    observerId: VisibilityEvidence.properties.observerId,
    turn: VisibilityEvidence.properties.turn,
    mapScript: script,
    loadingState: Type.Literal("GameStarted"),
    previousAgeCount: Type.Integer(count),
    isSavedGame: Type.Boolean(),
    isNetworkMultiplayer: Type.Boolean(),
    isHotseat: Type.Boolean(),
    isMultiplayer: Type.Boolean(),
  },
  closed
);
export type RestartEvidence = Static<typeof RestartEvidence>;
export const LifecycleDispatch = Type.Union([
  Type.Object({ kind: Type.Literal("dispatched") }, closed),
  Type.Object({ kind: Type.Literal("indeterminate") }, closed),
]);
export type LifecycleDispatch = Static<typeof LifecycleDispatch>;

export const StudioSetup = Type.Object(
  {
    ...seeds,
    mapScript: Type.Literal("{mod-swooper-studio-run}/maps/studio-run.js"),
    mapSize: Type.Literal("MAPSIZE_STANDARD"),
    playerIds: Type.Tuple([
      Type.Literal(0),
      Type.Literal(1),
      Type.Literal(2),
      Type.Literal(3),
      Type.Literal(4),
      Type.Literal(5),
    ]),
  },
  closed
);
export type StudioSetup = Static<typeof StudioSetup>;
export const NamedSetupCheck = Type.Union([
  Type.Literal("bindings"),
  Type.Literal("modules"),
  Type.Literal("map-eligibility"),
  Type.Literal("map-parameter"),
  Type.Literal("map-size-choice"),
  Type.Literal("map-seed-parameter"),
  Type.Literal("game-seed-parameter"),
  Type.Literal("configuration"),
  Type.Literal("participating-slots"),
  Type.Literal("player-slots"),
  Type.Literal("size-defaults"),
  Type.Literal("setup-evidence"),
  Type.Literal("setup-changed"),
  Type.Literal("native-read"),
]);
export type NamedSetupCheck = Static<typeof NamedSetupCheck>;
export const NamedSetup = Type.Object(
  {
    ...seeds,
    modId: Type.String({ maxLength: 128, pattern: "^[A-Za-z0-9][A-Za-z0-9_.-]*$" }),
    mapScript: script,
    mapSize: Type.String({ pattern: "^MAPSIZE_[A-Z0-9_]+$" }),
  },
  closed
);
export type NamedSetup = Static<typeof NamedSetup>;
export function isNamedMap({ modId, mapScript }: NamedSetup) {
  const prefix = "{" + modId + "}/";
  if (
    modId.toLowerCase() === "mod-swooper-studio-run" ||
    modId.toLowerCase() === "civ7-controller" ||
    !mapScript.startsWith(prefix)
  )
    return false;
  const file = mapScript.slice(prefix.length);
  return (
    file.endsWith(".js") &&
    !/[{}:?#%\\]/.test(file) &&
    file
      .split("/")
      .every((part) => part.trim() === part && part !== "" && part !== "." && part !== "..")
  );
}
export const SetupEvidence = Type.Object(
  {
    ...seeds,
    revision: Type.Integer(count),
    mapScript: script,
    mapSize: script,
    human: Type.Boolean(),
    step: Type.Union([Type.Literal("settings"), Type.Literal("human"), Type.Literal("ready")]),
  },
  closed
);
export type SetupEvidence = Static<typeof SetupEvidence>;
export const PlayerCount = Type.Integer({ minimum: 1, maximum: 1024 });
export const NamedSetupEvidence = Type.Object(
  { ...SetupEvidence.properties, playerCount: PlayerCount, defaultPlayers: PlayerCount },
  closed
);
export type NamedSetupEvidence = Static<typeof NamedSetupEvidence>;
export const NamedSetupChange = Type.Object(
  { setup: NamedSetup, expected: NamedSetupEvidence },
  closed
);
export function setupStep(
  setup: StudioSetup | NamedSetup,
  read: Omit<SetupEvidence, "step"> | Omit<NamedSetupEvidence, "step">
) {
  if ("modId" in setup && (!("playerCount" in read) || read.playerCount !== read.defaultPlayers))
    return "settings";
  if (
    read.mapScript !== setup.mapScript ||
    read.mapSize !== setup.mapSize ||
    read.mapSeed !== setup.mapSeed ||
    read.gameSeed !== setup.gameSeed
  )
    return "settings";
  return read.human ? "ready" : "human";
}
export const SetupChange = Type.Object({ setup: StudioSetup, expected: SetupEvidence }, closed);
export const SetupReceipt = Type.Union([
  Type.Object({ kind: Type.Literal("applied"), revision: Type.Integer(count) }, closed),
  Type.Object(
    {
      kind: Type.Literal("partial"),
      setupWrites: Type.Union([Type.Literal("possible"), Type.Literal("observed")]),
    },
    closed
  ),
]);
export type SetupReceipt = Static<typeof SetupReceipt>;
export const HostReceipt = Type.Union([
  Type.Object({ kind: Type.Literal("returned"), accepted: Type.Boolean() }, closed),
  Type.Object({ kind: Type.Literal("unknown") }, closed),
]);
export type HostReceipt = Static<typeof HostReceipt>;
const player = Type.Integer({ ...count, description: "An explicitly selected player." });
const reportedPlayer = Type.Integer({
  ...count,
  minimum: -1,
  description: "Native player ID, including the unassigned sentinel.",
});
const position = {
  playerId: reportedPlayer,
  turn: Type.Integer({ ...count, description: "Current native turn number." }),
};
export const TurnEvidence = Type.Object(
  {
    ...position,
    hasSentTurnComplete: Type.Boolean({
      description: "The game already received a local turn-complete request.",
    }),
    canUnreadyTurn: Type.Boolean({ description: "The action panel would unready this player." }),
    endTurnDisabled: Type.Boolean({ description: "The ordinary action button is disabled." }),
    autoplayActive: Type.Boolean({ description: "Autoplay has control." }),
    canEndTurn: Type.Boolean({ description: "Action panel permits an end-turn request." }),
  },
  closed
);
export const AutoplayEvidence = Type.Object(
  {
    ...position,
    isActive: Type.Boolean({ description: "Autoplay currently active." }),
    turns: Type.Integer({ ...count, minimum: -1, description: "Native autoplay turn counter." }),
    isPaused: Type.Boolean({ description: "Autoplay currently paused." }),
    isPausedOrPending: Type.Boolean({ description: "Pause active or pending." }),
    observeAsPlayer: reportedPlayer,
    returnAsPlayer: reportedPlayer,
  },
  closed
);
const turns = Type.Integer({ ...count, minimum: 1, description: "Requested autoplay turn limit." });
export const AutoplayOptions = Type.Object(
  {
    turns: Type.Optional(turns),
    observeAsPlayer: Type.Optional(player),
    returnAsPlayer: Type.Optional(player),
    pause: Type.Optional(Type.Boolean({ description: "Requested pause state." })),
  },
  closed
);
export const NativeCall = Type.Union([
  Type.Object({ field: Type.Literal("turns"), value: turns }, closed),
  Type.Object(
    {
      field: Type.Union([Type.Literal("observeAsPlayer"), Type.Literal("returnAsPlayer")]),
      value: player,
    },
    closed
  ),
  Type.Object(
    { field: Type.Union([Type.Literal("pause"), Type.Literal("active")]), value: Type.Boolean() },
    closed
  ),
  Type.Object({ field: Type.Literal("endTurn"), value: Type.Literal(true) }, closed),
]);
export type NativeCall = Static<typeof NativeCall>;
export type TurnEvidence = Static<typeof TurnEvidence>;
export type AutoplayEvidence = Static<typeof AutoplayEvidence>;
export type AutoplayOptions = Static<typeof AutoplayOptions>;

const applied = Type.Array(NativeCall, { maxItems: 5 });
const preActivation = Type.Optional(AutoplayEvidence);
export const TurnDispatch = Type.Union([
  Type.Object({ kind: Type.Literal("dispatched"), before: TurnEvidence, applied }, closed),
  Type.Object(
    { kind: Type.Literal("indeterminate"), before: TurnEvidence, applied, attempted: NativeCall },
    closed
  ),
]);
export const AutoplayDispatch = Type.Union([
  Type.Object(
    { kind: Type.Literal("dispatched"), before: AutoplayEvidence, applied, preActivation },
    closed
  ),
  Type.Object(
    {
      kind: Type.Literal("indeterminate"),
      before: AutoplayEvidence,
      applied,
      attempted: NativeCall,
      preActivation,
    },
    closed
  ),
  Type.Object(
    {
      kind: Type.Literal("partial"),
      before: AutoplayEvidence,
      applied,
      reason: Type.Union([Type.Literal("changed"), Type.Literal("unavailable")]),
      observed: Type.Union([AutoplayEvidence, Type.Null()]),
    },
    closed
  ),
]);
export type TurnDispatch = Static<typeof TurnDispatch>;
export type AutoplayDispatch = Static<typeof AutoplayDispatch>;
export {
  CityEvidence,
  CityQuery,
  ComponentId,
  NotificationsEvidence,
  NotificationsQuery,
  UnitEvidence,
  UnitQuery,
} from "./observations.js";
export { matchesUnitPath, maxPathPlots, UnitPathEvidence, UnitPathQuery } from "./unit-path.js";
export {
  containsVisibilityBounds,
  isVisibilityBounds,
  MapGridEvidence,
  VisibilityBounds,
  VisibilityEvidence,
  VisibilityQuery,
} from "./visibility.js";
