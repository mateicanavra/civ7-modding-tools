import { NotificationsEvidence } from "@civ7/controller-wire";
import { Effect } from "effect";
import { Value } from "typebox/value";
import {
  City,
  type CityInput,
  type Component,
  type NotificationsInput,
  Unit,
  type UnitInput,
} from "../dto/index.js";
import { correlated, type Player } from "./player.js";

export function received<T>(requestId: string, value: T) {
  return { requestId, status: "confirmed" as const, value };
}

function failure(requestId: string, reason: string, status: "refused" | "failed" = "failed") {
  return { requestId, status, reason };
}

function selected(
  playerId: number | undefined,
  actual: Component | null,
  requested: Component | undefined
) {
  if (!actual) return requested === undefined;
  return (
    actual.owner === playerId &&
    (!requested ||
      (requested.id === actual.id &&
        (requested.type === undefined || requested.type === actual.type)))
  );
}

export function readUnit(play: Player, input: UnitInput) {
  return Effect.gen(function* () {
    const { requestId, unitId } = input;
    if (!play.allows("read") || (unitId && unitId.owner !== play.playerId))
      return failure(requestId, "permission-denied", "refused");
    if (!play.game.unitReady) return failure(requestId, "unsupported");
    const call = play.observe(requestId);
    const read = yield* play.game.unitReady({ ...input, ...call });
    if (!correlated(call, read) || read.value.kind !== "observed")
      return failure(requestId, "unavailable");
    const value = read.value.evidence;
    if (
      !Value.Check(Unit, value) ||
      value.playerId !== play.playerId ||
      !selected(play.playerId, value.unitId, unitId)
    ) {
      return failure(requestId, "inconsistent-observation");
    }
    return received(requestId, value);
  });
}

export function readCity(play: Player, input: CityInput) {
  return Effect.gen(function* () {
    const { requestId, cityId } = input;
    if (!play.allows("read") || (cityId && cityId.owner !== play.playerId))
      return failure(requestId, "permission-denied", "refused");
    if (!play.game.cityReady) return failure(requestId, "unsupported");
    const call = play.observe(requestId);
    const read = yield* play.game.cityReady({ ...input, ...call });
    if (!correlated(call, read) || read.value.kind !== "observed")
      return failure(requestId, "unavailable");
    const value = read.value.evidence;
    if (
      !Value.Check(City, value) ||
      value.playerId !== play.playerId ||
      !selected(play.playerId, value.cityId, cityId)
    ) {
      return failure(requestId, "inconsistent-observation");
    }
    return received(requestId, value);
  });
}

export function readNotifications(play: Player, input: NotificationsInput) {
  return Effect.gen(function* () {
    const { requestId } = input;
    if (!play.allows("read")) return failure(requestId, "permission-denied", "refused");
    if (!play.game.notificationsObserve) return failure(requestId, "unsupported");
    const call = play.observe(requestId);
    const read = yield* play.game.notificationsObserve({ ...input, ...call });
    if (!correlated(call, read) || read.value.kind !== "observed")
      return failure(requestId, "unavailable");
    const value = read.value.evidence;
    if (
      !Value.Check(NotificationsEvidence, value) ||
      value.playerId !== play.playerId ||
      value.notifications.length > (input.maxNotifications ?? 100)
    )
      return failure(requestId, "inconsistent-observation");
    const notifications = value.notifications.map((notice) => ({
      ...notice,
      category: notice.typeName ?? "notification",
    }));
    return received(requestId, {
      ...value,
      notifications,
      nextDecision: notifications.find((n) => n.isEndTurnBlocking) ?? null,
    });
  });
}
