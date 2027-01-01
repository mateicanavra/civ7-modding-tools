import { type Static, Type } from "typebox";
import { Check } from "typebox/value";
import {
  CityEvidence,
  CityQuery,
  type ComponentId,
  NotificationsEvidence,
  NotificationsQuery,
  UnitEvidence,
  UnitQuery,
} from "./observations.js";
import { matchesUnitPath, UnitPathEvidence, UnitPathQuery } from "./unit-path.js";
import {
  AutoplayDispatch,
  AutoplayEvidence,
  AutoplayOptions,
  BeginEvidence,
  closed,
  GameSessionEvidence,
  Id,
  LifecycleDispatch,
  MapSummaryEvidence,
  MapSummaryQuery,
  matchesMapSummary,
  type NativeCall,
  RestartEvidence,
  RestartQuery,
  ReturnToMenuEvidence,
  TurnDispatch,
  TurnEvidence,
} from "./values.js";
import {
  isVisibilityBounds,
  MapGridEvidence,
  matchesMapGrid,
  matchesVisibility,
  VisibilityEvidence,
  VisibilityQuery,
} from "./visibility.js";

const header = { version: Type.Literal(1), realm: Type.Literal("game"), requestId: Id };
const target = { ...header, expectedBoot: Id };
const empty = Type.Object({}, closed);
const autoplayWrite = Type.Union([
  Type.Literal("game.autoplayConfigure"),
  Type.Literal("game.autoplayStart"),
  Type.Literal("game.autoplayStop"),
]);
const Request = Type.Union([
  Type.Object({ ...target, operation: Type.Literal("game.sessionObserve"), input: empty }, closed),
  Type.Object({ ...target, operation: Type.Literal("game.beginObserve"), input: empty }, closed),
  Type.Object(
    {
      ...target,
      operation: Type.Literal("game.beginSend"),
      input: Type.Object({ expected: BeginEvidence }, closed),
    },
    closed
  ),
  Type.Object(
    { ...target, operation: Type.Literal("game.returnToMenuObserve"), input: empty },
    closed
  ),
  Type.Object(
    {
      ...target,
      operation: Type.Literal("game.returnToMenuSend"),
      input: Type.Object({ expected: ReturnToMenuEvidence }, closed),
    },
    closed
  ),
  Type.Object(
    { ...target, operation: Type.Literal("game.restartObserve"), input: RestartQuery },
    closed
  ),
  Type.Object(
    {
      ...target,
      operation: Type.Literal("game.restartSend"),
      input: Type.Object({ expected: RestartEvidence }, closed),
    },
    closed
  ),
  Type.Object(
    { ...target, operation: Type.Literal("game.mapSummary"), input: MapSummaryQuery },
    closed
  ),
  Type.Object(
    { ...target, operation: Type.Literal("game.mapGrid"), input: VisibilityQuery },
    closed
  ),
  Type.Object(
    { ...target, operation: Type.Literal("game.unitPath"), input: UnitPathQuery },
    closed
  ),
  Type.Object(
    { ...target, operation: Type.Literal("game.mapVisibility"), input: VisibilityQuery },
    closed
  ),
  Type.Object({ ...target, operation: Type.Literal("game.unitReady"), input: UnitQuery }, closed),
  Type.Object({ ...target, operation: Type.Literal("game.cityReady"), input: CityQuery }, closed),
  Type.Object(
    { ...target, operation: Type.Literal("game.notificationsObserve"), input: NotificationsQuery },
    closed
  ),

  Type.Object({ ...target, operation: Type.Literal("game.turnObserve"), input: empty }, closed),
  Type.Object({ ...target, operation: Type.Literal("game.autoplayObserve"), input: empty }, closed),
  Type.Object(
    {
      ...target,
      operation: Type.Literal("game.turnSend"),
      input: Type.Object({ expected: TurnEvidence }, closed),
    },
    closed
  ),
  Type.Object(
    {
      ...target,
      operation: autoplayWrite,
      input: Type.Object({ expected: AutoplayEvidence, options: AutoplayOptions }, closed),
    },
    closed
  ),
]);
const refusal = Type.Union([
  Type.Object({ kind: Type.Literal("replaced") }, closed),
  Type.Object(
    {
      kind: Type.Literal("refused"),
      reason: Type.Union([
        Type.Literal("blocked"),
        Type.Literal("changed"),
        Type.Literal("unavailable"),
      ]),
    },
    closed
  ),
]);
const response = { ...header, boot: Id };
const Reply = Type.Union([
  Type.Object(
    {
      ...response,
      operation: Type.Literal("game.sessionObserve"),
      result: Type.Union([
        refusal,
        Type.Object({ kind: Type.Literal("observed"), evidence: GameSessionEvidence }, closed),
      ]),
    },
    closed
  ),
  Type.Object(
    {
      ...response,
      operation: Type.Literal("game.beginObserve"),
      result: Type.Union([
        refusal,
        Type.Object({ kind: Type.Literal("observed"), evidence: BeginEvidence }, closed),
      ]),
    },
    closed
  ),
  Type.Object(
    {
      ...response,
      operation: Type.Literal("game.beginSend"),
      result: Type.Union([refusal, LifecycleDispatch]),
    },
    closed
  ),
  Type.Object(
    {
      ...response,
      operation: Type.Literal("game.returnToMenuObserve"),
      result: Type.Union([
        refusal,
        Type.Object({ kind: Type.Literal("observed"), evidence: ReturnToMenuEvidence }, closed),
      ]),
    },
    closed
  ),
  Type.Object(
    {
      ...response,
      operation: Type.Literal("game.returnToMenuSend"),
      result: Type.Union([refusal, LifecycleDispatch]),
    },
    closed
  ),
  Type.Object(
    {
      ...response,
      operation: Type.Literal("game.restartObserve"),
      result: Type.Union([
        refusal,
        Type.Object({ kind: Type.Literal("observed"), evidence: RestartEvidence }, closed),
      ]),
    },
    closed
  ),
  Type.Object(
    {
      ...response,
      operation: Type.Literal("game.restartSend"),
      result: Type.Union([refusal, LifecycleDispatch]),
    },
    closed
  ),
  Type.Object(
    {
      ...response,
      operation: Type.Literal("game.mapSummary"),
      result: Type.Union([
        refusal,
        Type.Object({ kind: Type.Literal("observed"), evidence: MapSummaryEvidence }, closed),
      ]),
    },
    closed
  ),
  Type.Object(
    {
      ...response,
      operation: Type.Literal("game.mapGrid"),
      result: Type.Union([
        refusal,
        Type.Object({ kind: Type.Literal("observed"), evidence: MapGridEvidence }, closed),
      ]),
    },
    closed
  ),
  Type.Object(
    {
      ...response,
      operation: Type.Literal("game.unitPath"),
      result: Type.Union([
        refusal,
        Type.Object({ kind: Type.Literal("observed"), evidence: UnitPathEvidence }, closed),
      ]),
    },
    closed
  ),
  Type.Object(
    {
      ...response,
      operation: Type.Literal("game.mapVisibility"),
      result: Type.Union([
        refusal,
        Type.Object({ kind: Type.Literal("observed"), evidence: VisibilityEvidence }, closed),
      ]),
    },
    closed
  ),
  Type.Object(
    {
      ...response,
      operation: Type.Literal("game.unitReady"),
      result: Type.Union([
        refusal,
        Type.Object({ kind: Type.Literal("observed"), evidence: UnitEvidence }, closed),
      ]),
    },
    closed
  ),
  Type.Object(
    {
      ...response,
      operation: Type.Literal("game.cityReady"),
      result: Type.Union([
        refusal,
        Type.Object({ kind: Type.Literal("observed"), evidence: CityEvidence }, closed),
      ]),
    },
    closed
  ),
  Type.Object(
    {
      ...response,
      operation: Type.Literal("game.notificationsObserve"),
      result: Type.Union([
        refusal,
        Type.Object({ kind: Type.Literal("observed"), evidence: NotificationsEvidence }, closed),
      ]),
    },
    closed
  ),

  Type.Object(
    {
      ...response,
      operation: Type.Literal("game.turnObserve"),
      result: Type.Union([
        refusal,
        Type.Object({ kind: Type.Literal("observed"), evidence: TurnEvidence }, closed),
      ]),
    },
    closed
  ),
  Type.Object(
    {
      ...response,
      operation: Type.Literal("game.autoplayObserve"),
      result: Type.Union([
        refusal,
        Type.Object({ kind: Type.Literal("observed"), evidence: AutoplayEvidence }, closed),
      ]),
    },
    closed
  ),
  Type.Object(
    {
      ...response,
      operation: Type.Literal("game.turnSend"),
      result: Type.Union([refusal, TurnDispatch]),
    },
    closed
  ),
  Type.Object(
    {
      ...response,
      operation: autoplayWrite,
      result: Type.Union([refusal, AutoplayDispatch]),
    },
    closed
  ),
]);
export type GameRequest = Static<typeof Request>;
export type GameReply = Static<typeof Reply>;

export function parseGameRequest(raw: unknown): GameRequest {
  if (!Check(Request, raw)) throw new Error("Invalid Controller game request");
  if (
    (raw.operation === "game.restartSend" ||
      raw.operation === "game.beginSend" ||
      raw.operation === "game.returnToMenuSend") &&
    raw.input.expected.playerId !== raw.input.expected.observerId
  )
    throw new Error("Inconsistent game viewer");
  if (raw.operation === "game.unitPath" && raw.input.expectedPlayerId !== raw.input.unitId.owner)
    throw new Error("Inconsistent path owner");
  if (
    (raw.operation === "game.mapVisibility" || raw.operation === "game.mapGrid") &&
    !isVisibilityBounds(raw.input.bounds)
  )
    throw new Error("Invalid visibility bounds");
  if (raw.operation === "game.autoplayConfigure" && Object.keys(raw.input.options).length === 0)
    throw new Error("No settings requested");
  return raw;
}

function expectedCalls(request: GameRequest): NativeCall[] {
  if (request.operation === "game.turnSend") return [{ field: "endTurn", value: true }];
  if (!("options" in request.input)) return [];
  const { options } = request.input;
  const calls: NativeCall[] = [];
  if (options.turns !== undefined) calls.push({ field: "turns", value: options.turns });
  if (options.observeAsPlayer !== undefined)
    calls.push({ field: "observeAsPlayer", value: options.observeAsPlayer });
  if (options.returnAsPlayer !== undefined)
    calls.push({ field: "returnAsPlayer", value: options.returnAsPlayer });
  if (options.pause !== undefined) calls.push({ field: "pause", value: options.pause });
  if (request.operation !== "game.autoplayConfigure")
    calls.push({ field: "active", value: request.operation === "game.autoplayStart" });
  return calls;
}

function checkSelection(playerId: number, selected: ComponentId, requested?: ComponentId) {
  if (
    selected.owner !== playerId ||
    (requested &&
      (requested.owner !== playerId ||
        requested.id !== selected.id ||
        (requested.type !== undefined && requested.type !== selected.type)))
  )
    throw new Error("Unexpected native selection");
}

export function parseGameReply(original: unknown, raw: unknown): GameReply {
  const request = parseGameRequest(original);
  if (
    !Check(Reply, raw) ||
    request.requestId !== raw.requestId ||
    request.operation !== raw.operation
  )
    throw new Error("Invalid Controller game reply");
  const { result } = raw;
  if ((request.expectedBoot !== raw.boot) !== (result.kind === "replaced"))
    throw new Error("Inconsistent Controller boot");
  if (raw.operation === "game.sessionObserve") {
    if (raw.result.kind === "observed") {
      const { manualBegin, loadingState, viewer } = raw.result.evidence;
      if (manualBegin && (loadingState !== "WaitingForUIReady" || viewer?.kind !== "participant"))
        throw new Error("Inconsistent manual Begin observation");
    }
    return raw;
  }
  if (result.kind === "observed") {
    const evidence = result.evidence;
    if (
      (request.operation === "game.beginObserve" ||
        request.operation === "game.returnToMenuObserve") &&
      (!("observerId" in evidence) || evidence.playerId !== evidence.observerId)
    )
      throw new Error("Inconsistent game participant");
    if (
      request.operation === "game.restartObserve" &&
      (!("previousAgeCount" in evidence) ||
        evidence.playerId !== request.input.expectedPlayerId ||
        evidence.observerId !== evidence.playerId)
    )
      throw new Error("Inconsistent Restart observation");
    if (
      request.operation === "game.mapSummary" &&
      (!("mapSeed" in evidence) || !matchesMapSummary(request.input, evidence))
    )
      throw new Error("Inconsistent map summary");
    if (
      request.operation === "game.unitPath" &&
      (!("plots" in evidence) ||
        !("unitId" in evidence) ||
        !matchesUnitPath(request.input, evidence))
    )
      throw new Error("Inconsistent unit path");
    if (
      request.operation === "game.mapGrid" &&
      (!("plots" in evidence) ||
        !("bounds" in evidence) ||
        !matchesMapGrid(request.input, evidence))
    )
      throw new Error("Inconsistent map grid");
    if (
      request.operation === "game.mapVisibility" &&
      (!("counts" in evidence) || !matchesVisibility(request.input, evidence))
    )
      throw new Error("Inconsistent visibility sample");
    if (request.operation === "game.unitReady" && "unitId" in evidence)
      checkSelection(evidence.playerId, evidence.unitId, request.input.unitId);
    if (request.operation === "game.cityReady" && "cityId" in evidence)
      checkSelection(evidence.playerId, evidence.cityId, request.input.cityId);
    if (
      request.operation === "game.notificationsObserve" &&
      "notifications" in evidence &&
      evidence.notifications.length > (request.input.maxNotifications ?? 100)
    )
      throw new Error("Notification limit exceeded");
  }
  if ("applied" in result) {
    if (!("expected" in request.input)) throw new Error("Unexpected Controller write");
    for (const [key, value] of Object.entries(request.input.expected)) {
      if (Reflect.get(result.before, key) !== value)
        throw new Error("Wrong Controller precondition");
    }
    if (request.operation === "game.turnSend" && request.input.expected.playerId < 0) {
      throw new Error("Invalid turn actor");
    }
    const calls = expectedCalls(request);
    const actual =
      result.kind === "indeterminate" ? [...result.applied, result.attempted] : result.applied;
    const activating =
      request.operation === "game.autoplayStart" && actual.at(-1)?.field === "active";
    const proof = "preActivation" in result ? result.preActivation : undefined;
    if (activating && request.operation === "game.autoplayStart") {
      const { expected, options } = request.input;
      if (
        !proof ||
        expected.isActive ||
        proof.isActive ||
        expected.playerId < 0 ||
        proof.turn !== expected.turn ||
        proof.playerId !== expected.playerId ||
        proof.turns !== (options.turns ?? expected.turns) ||
        proof.observeAsPlayer !== (options.observeAsPlayer ?? expected.observeAsPlayer) ||
        proof.returnAsPlayer !== (options.returnAsPlayer ?? expected.returnAsPlayer) ||
        proof.isPaused !== (options.pause ?? expected.isPaused) ||
        proof.isPausedOrPending !== (options.pause ?? expected.isPausedOrPending)
      ) {
        throw new Error("Missing or mismatched pre-activation readback");
      }
    } else if (proof) throw new Error("Unexpected pre-activation readback");
    if (
      actual.some((call, i) => calls[i]?.field !== call.field || calls[i]?.value !== call.value) ||
      (result.kind === "dispatched" && calls.length !== actual.length) ||
      (result.kind === "partial" &&
        (actual.length === 0 ||
          actual.some((call) => call.field === "active") ||
          (result.reason === "unavailable") !== (result.observed === null)))
    ) {
      throw new Error("Inconsistent Controller operands");
    }
  }
  return raw;
}
