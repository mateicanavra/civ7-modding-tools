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
// Bound the generic module probe independently of the modules required by Start.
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
// A session can be observed before a player or map exists. Omit unknown facts.
const partialSession = { ...closed, minProperties: 1 };
export const ShellSessionEvidence = Type.Object(
  {
    foregroundMainMenu: Type.Optional(Type.Boolean()),
    interactiveMainMenu: Type.Optional(Type.Boolean()),
    inLoading: Type.Optional(Type.Boolean()),
  },
  partialSession
);
export type ShellSessionEvidence = Static<typeof ShellSessionEvidence>;
export const GameSessionEvidence = Type.Object(
  {
    inLoading: Type.Optional(Type.Boolean()),
    loadingState: Type.Optional(MapSummaryEvidence.properties.loadingState),
    viewer: Type.Optional(
      Type.Union([
        Type.Object({ kind: Type.Literal("observer") }, closed),
        Type.Object(
          {
            kind: Type.Literal("participant"),
            playerId: VisibilityEvidence.properties.playerId,
            turn: VisibilityEvidence.properties.turn,
          },
          closed
        ),
      ])
    ),
    manualBegin: Type.Optional(Type.Literal(true)),
  },
  partialSession
);
export type GameSessionEvidence = Static<typeof GameSessionEvidence>;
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

export const ReturnToMenuEvidence = Type.Object(
  {
    playerId: VisibilityEvidence.properties.playerId,
    observerId: VisibilityEvidence.properties.observerId,
    turn: VisibilityEvidence.properties.turn,
    loadingState: Type.Literal("GameStarted"),
  },
  closed
);
export type ReturnToMenuEvidence = Static<typeof ReturnToMenuEvidence>;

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
  Type.Object(
    { kind: Type.Literal("dispatched"), returned: Type.Optional(Type.Literal(true)) },
    closed
  ),
  Type.Object({ kind: Type.Literal("indeterminate") }, closed),
]);
export type LifecycleDispatch = Static<typeof LifecycleDispatch>;

const parameter = Type.String({ pattern: "^[A-Z][a-zA-Z0-9_]{0,95}$" });
const optionText = Type.String({ maxLength: 512, pattern: "^[^\\r\\n\\0]*$" });
export const ChoiceValue = Type.Union([
  optionText,
  Type.Boolean(),
  Type.Integer({ minimum: -2147483648, maximum: 2147483647 }),
  Type.Array(optionText, { uniqueItems: true, maxItems: 128 }),
]);
export type ChoiceValue = Static<typeof ChoiceValue>;
const options = Type.Record(parameter, ChoiceValue, { ...closed, maxProperties: 64 });
const playerId = Type.Integer({ minimum: 0, maximum: 63 });
const savedName = Type.String({
  minLength: 1,
  maxLength: 512,
  pattern: "^(?=.*\\S)[^\\r\\n\\0]+$",
});
export const controllerModId = "civ7-controller";
export const StudioSetup = Type.Object(
  {
    ...seeds,
    mapScript: Type.Literal(`{${controllerModId}}/maps/studio-run.js` as const),
    mapSize: Type.String({ pattern: "^MAPSIZE_[A-Z0-9_]+$" }),
    playerCount: Type.Optional(Type.Integer({ minimum: 2, maximum: 64 })),
    gameOptions: options,
    mapOptions: options,
    playerOptions: Type.Array(Type.Object({ playerId, options }, closed), { maxItems: 64 }),
    savedConfig: Type.Optional(
      Type.Object(
        {
          id: savedName,
          displayName: savedName,
          fileName: Type.String({
            maxLength: 512,
            pattern: "^[^/\\\\:\\r\\n\\0]+\\.[Cc][Ii][Vv]7[Cc][Ff][Gg]$",
          }),
        },
        closed
      )
    ),
  },
  closed
);
export type StudioSetup = Static<typeof StudioSetup>;
export const NamedSetupCheck = Type.Union([
  Type.Literal("bindings"),
  Type.Literal("modules"),
  Type.Literal("module-civ7-controller"),
  Type.Literal("map-eligibility"),
  Type.Literal("map-parameter"),
  Type.Literal("map-size-choice"),
  Type.Literal("map-seed-parameter"),
  Type.Literal("game-seed-parameter"),
  Type.Literal("configuration"),
  Type.Literal("participating-slots"),
  Type.Literal("player-slots"),
  Type.Literal("size-defaults"),
  Type.Literal("size-range"),
  Type.Literal("player-slot"),
  Type.Literal("option-unavailable"),
  Type.Literal("option-read-only"),
  Type.Literal("option-choice"),
  Type.Literal("saved-config"),
  Type.Literal("saved-storage"),
  Type.Literal("saved-events"),
  Type.Literal("saved-constants"),
  Type.Literal("saved-load"),
  Type.Literal("saved-query-id"),
  Type.Literal("saved-timeout"),
  Type.Literal("saved-empty"),
  Type.Literal("saved-location"),
  Type.Literal("saved-category"),
  Type.Literal("saved-type"),
  Type.Literal("saved-content"),
  Type.Literal("saved-filename"),
  Type.Literal("saved-stem-only"),
  Type.Literal("saved-ambiguous"),
  Type.Literal("saved-entry"),
  Type.Literal("saved-mod-incompatible"),
  Type.Literal("saved-unverified"),
  Type.Literal("setup-evidence"),
  Type.Literal("setup-changed"),
  Type.Literal("native-read"),
]);
export type NamedSetupCheck = Static<typeof NamedSetupCheck>;
export const SetupIssue = Type.Object(
  {
    check: NamedSetupCheck,
    parameter: Type.Optional(parameter),
    playerId: Type.Optional(playerId),
  },
  closed
);
export type SetupIssue = Static<typeof SetupIssue>;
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
    modId.toLowerCase() === controllerModId ||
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
export const PlayerCount = Type.Integer({ minimum: 1, maximum: 1024 });
const common = {
  ...seeds,
  revision: Type.Integer(count),
  mapScript: script,
  mapSize: script,
  human: Type.Boolean(),
  playerCount: PlayerCount,
  defaultPlayers: PlayerCount,
};
const step = Type.Union([Type.Literal("settings"), Type.Literal("human"), Type.Literal("ready")]);
export const NamedSetupEvidence = Type.Object({ ...common, step }, closed);
export type NamedSetupEvidence = Static<typeof NamedSetupEvidence>;
export const NamedSetupChange = Type.Object(
  { setup: NamedSetup, expected: NamedSetupEvidence },
  closed
);

const choice = Type.Object(
  { parameter, playerId: Type.Optional(playerId), value: ChoiceValue },
  closed
);
export type SetupChoice = Static<typeof choice>;
export const SetupEvidence = Type.Object(
  {
    ...common,
    step: Type.Union([step, Type.Literal("saved"), Type.Literal("rules"), Type.Literal("options")]),
    saved: Type.Optional(Type.Boolean()),
    choices: Type.Optional(Type.Array(choice, { maxItems: 512 })),
  },
  closed
);
export type SetupEvidence = Static<typeof SetupEvidence>;

export function setupChoices(setup: StudioSetup): SetupChoice[] {
  const result: SetupChoice[] = [];
  function add(options: Record<string, ChoiceValue>, playerId?: number) {
    for (const [parameter, value] of Object.entries(options))
      result.push({ parameter, value, ...(playerId === undefined ? {} : { playerId }) });
  }
  add(setup.gameOptions);
  add(setup.mapOptions);
  for (const player of setup.playerOptions) add(player.options, player.playerId);
  // A leader constrains the civilization domain. Ruleset and age precede the map domain.
  const priority = (x: SetupChoice) =>
    x.playerId === undefined
      ? x.parameter === "Ruleset"
        ? 0
        : x.parameter === "Age"
          ? 1
          : 2
      : x.parameter === "PlayerLeader"
        ? 3
        : 4;
  return result.sort((a, b) => priority(a) - priority(b));
}
export function isRule(choice: SetupChoice) {
  return (
    choice.playerId === undefined && (choice.parameter === "Ruleset" || choice.parameter === "Age")
  );
}
export function equalChoice(a: ChoiceValue, b: ChoiceValue) {
  return (
    a === b ||
    (Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((v) => b.includes(v)))
  );
}
export function matchesChoices(wanted: SetupChoice[], actual: SetupChoice[]) {
  return (
    wanted.length === actual.length &&
    wanted.every(
      ({ parameter, playerId, value }, i) =>
        parameter === actual[i].parameter &&
        playerId === actual[i].playerId &&
        equalChoice(value, actual[i].value)
    )
  );
}
export function setupStep(setup: StudioSetup | NamedSetup, read: Omit<SetupEvidence, "step">) {
  const studio = "modId" in setup ? undefined : setup;
  const wanted = studio ? setupChoices(studio) : [];
  const actual = read.choices ?? [];
  if (studio?.savedConfig && !read.saved) return "saved";
  if (!matchesChoices(wanted.filter(isRule), actual.filter(isRule))) return "rules";
  if (
    read.playerCount !== (studio?.playerCount ?? read.defaultPlayers) ||
    read.mapScript !== setup.mapScript ||
    read.mapSize !== setup.mapSize ||
    read.mapSeed !== setup.mapSeed ||
    read.gameSeed !== setup.gameSeed
  )
    return "settings";
  if (!read.human) return "human";
  return matchesChoices(wanted, actual) ? "ready" : "options";
}
export const SetupChange = Type.Object({ setup: StudioSetup, expected: SetupEvidence }, closed);
export const SetupReceipt = Type.Union([
  Type.Object({ kind: Type.Literal("applied"), revision: Type.Integer(count) }, closed),
  Type.Object(
    {
      kind: Type.Literal("partial"),
      ...Type.Partial(SetupIssue).properties,
      setupWrites: Type.Union([Type.Literal("possible"), Type.Literal("observed")]),
    },
    closed
  ),
]);
export type SetupReceipt = Static<typeof SetupReceipt>;
export const HostReceipt = Type.Union([
  Type.Object({ kind: Type.Literal("returned"), accepted: Type.Boolean() }, closed),
  Type.Object(
    { kind: Type.Literal("unknown"), returned: Type.Optional(Type.Literal("void")) },
    closed
  ),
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
