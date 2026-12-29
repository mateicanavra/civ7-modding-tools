import { TurnEvidence } from "@civ7/controller-wire";
import { Effect } from "effect";
import { Value } from "typebox/value";
import type { Priorities, PrioritiesInput } from "../../../../model/dto/index.js";
import {
  available,
  correlated,
  type Player,
  readCity,
  readNotifications,
  readUnit,
  received,
} from "../../../../model/policy/index.js";

export function rank(play: Player, input: PrioritiesInput) {
  return Effect.gen(function* () {
    const { requestId } = input;
    const notices = yield* readNotifications(play, {
      requestId,
      ...(input.maxNotifications && { maxNotifications: input.maxNotifications }),
    });
    if (notices.status !== "confirmed") return notices;
    const {
      playerId,
      turn,
      turnDate,
      firstReadyUnitId,
      selectedCityId,
      notifications,
      nextDecision,
    } = notices.value;
    const unit =
      firstReadyUnitId &&
      (yield* readUnit(play, {
        requestId,
        ...(firstReadyUnitId && { unitId: firstReadyUnitId }),
        ...(input.readyUnitRadius !== undefined && { radius: input.readyUnitRadius }),
        ...(input.maxReadyUnitOperations && { maxOperations: input.maxReadyUnitOperations }),
      }));
    const city =
      selectedCityId &&
      (yield* readCity(play, {
        requestId,
        ...(selectedCityId && { cityId: selectedCityId }),
      }));
    const call = play.observe(requestId);
    const state = yield* play.game.turnObserve(call);
    // The final probe fences the observations. A turn change invalidates the aggregate.
    const evidence =
      correlated(call, state) &&
      state.value.kind === "observed" &&
      Value.Check(TurnEvidence, state.value.evidence) &&
      state.value.evidence.playerId === playerId &&
      state.value.evidence.turn === turn
        ? state.value.evidence
        : undefined;
    const readyUnit = unit?.status === "confirmed" && unit.value.turn === turn ? unit.value : null;
    const readyCity = city?.status === "confirmed" && city.value.turn === turn ? city.value : null;
    const truncated = notices.value.truncated || !!readyUnit?.truncated || !!readyCity?.truncated;
    const priorities: Priorities["priorities"] = [];
    const decision = notifications.find((n) => n.isEndTurnBlocking) ?? nextDecision;
    if (decision)
      priorities.push({
        kind: "hud:" + decision.category,
        blocking: decision.isEndTurnBlocking,
        priority: decision.isEndTurnBlocking ? 100 : 70,
        reason: "notification",
        summary: decision.summary ?? decision.message ?? decision.category,
        nextStep: "inspect-notification",
      });
    if (
      !decision?.isEndTurnBlocking &&
      (notices.value.blocker || notices.value.blockingNotificationId)
    ) {
      priorities.push({
        kind: "blocker",
        priority: 100,
        blocking: true,
        reason: "blocker",
        summary: notices.value.blocker ?? "Blocking notification",
        nextStep: "inspect-notification",
      });
    }
    const incomplete =
      !evidence ||
      (!!firstReadyUnitId && !readyUnit) ||
      (!!selectedCityId && !readyCity) ||
      truncated ||
      !!input.includeBattlefield;
    if (incomplete)
      priorities.push({
        kind: "runtime-state-error",
        priority: 95,
        blocking: false,
        reason: truncated ? "truncated" : "unavailable",
        summary: "Incomplete attention evidence",
        nextStep: "observe",
      });
    if (readyUnit?.unit)
      priorities.push({
        kind: "ready-unit",
        priority: 85,
        blocking: false,
        reason: "unit",
        summary: readyUnit.unit.typeName ?? "Ready unit",
        nextStep: "inspect-ready-unit",
      });
    if (readyCity?.city)
      priorities.push({
        kind: "ready-city",
        priority: 80,
        blocking: false,
        reason: "city",
        summary: readyCity.city.name ?? "Ready city",
        nextStep: "inspect-ready-city",
      });
    const canEndTurn =
      !!evidence && available(evidence) && !incomplete && !priorities.some((p) => p.blocking);
    if (!priorities.length)
      priorities.push({
        kind: canEndTurn ? "clean-read" : "turn-completion-unavailable",
        priority: 10,
        blocking: false,
        reason: "turn",
        summary: canEndTurn ? "No outstanding decisions" : "Turn completion unavailable",
        nextStep: canEndTurn ? "end-turn" : "observe",
      });
    return received<Priorities>(requestId, {
      playerId,
      turn,
      turnDate,
      canEndTurn,
      truncated,
      priorities: priorities.sort((a, b) => b.priority - a.priority),
      readyUnit,
      readyCity,
      sourceStatus: {
        notifications: "read",
        unit: !!readyUnit,
        city: !!readyCity,
        turn: !!evidence,
        battlefield: input.includeBattlefield ? "unavailable" : "not-requested",
      },
    });
  });
}
