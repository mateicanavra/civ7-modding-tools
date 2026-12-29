import {
  type CityEvidence,
  type CityQuery,
  ComponentId,
  type NotificationsEvidence,
  type NotificationsQuery,
  type UnitEvidence,
  type UnitQuery,
} from "@civ7/controller-wire/values";
import { Check } from "typebox/value";
import type { Document } from "../../../../base.js";
import { field, method } from "./native.js";

function component(raw: unknown): ComponentId | null {
  const type = field(raw, "type");
  const id = {
    owner: field(raw, "owner"),
    id: field(raw, "id"),
    ...(type === undefined ? {} : { type }),
  };
  return Check(ComponentId, id) ? id : null;
}
function same(actual: ComponentId | null, requested: ComponentId) {
  return (
    actual !== null &&
    requested.id === actual.id &&
    requested.owner === actual.owner &&
    (requested.type === undefined || requested.type === actual.type)
  );
}
function position(document: Document) {
  const playerId = field(document.gameContext, "localPlayerID");
  const turn = field(document.game, "turn");
  if (
    typeof playerId !== "number" ||
    !Number.isSafeInteger(playerId) ||
    playerId < 0 ||
    playerId > 1024 ||
    typeof turn !== "number" ||
    !Number.isSafeInteger(turn) ||
    turn < 0
  )
    return;
  return { playerId, turn };
}
function location(entity: unknown) {
  const point = field(entity, "location");
  const x = field(point, "x");
  const y = field(point, "y");
  return typeof x === "number" &&
    Number.isInteger(x) &&
    typeof y === "number" &&
    Number.isInteger(y)
    ? { x, y }
    : null;
}
function text(value: unknown) {
  return typeof value === "string" ? value : null;
}
function flag(value: unknown) {
  return typeof value === "boolean" ? value : null;
}
function count(value: unknown) {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : null;
}

function selected(player: unknown, key: string, owner: number) {
  const id = component(method(player, key)?.());
  return id?.owner === owner ? id : null;
}

export function unitReady(document: Document, query: UnitQuery): UnitEvidence | undefined {
  try {
    const state = position(document);
    if (!state) return;
    const player = field(document.ui, "Player");
    const target =
      query.unitId ??
      selected(player, "getHeadSelectedUnit", state.playerId) ??
      selected(player, "getFirstReadyUnit", state.playerId);
    if (!target || target.owner !== state.playerId) return;
    const unit = method(document.units, "get")?.(target);
    const unitId = component(field(unit, "id"));
    if (!unitId || !same(unitId, target)) return;
    const type = field(unit, "type");
    const definition =
      type === undefined ? undefined : method(field(document.gameInfo, "Units"), "lookup")?.(type);
    return {
      ...state,
      unitId,
      truncated: true,
      unit: {
        typeName: text(field(definition, "UnitType")),
        location: location(unit),
        damage: count(field(field(unit, "Health"), "damage")),
        movesRemaining: count(field(field(unit, "Movement"), "movementMovesRemaining")),
      },
      legalOperations: null,
      nearby: null,
      promotionReadiness: null,
    };
  } catch {
    return;
  }
}

// The pinned core UI utilities-component-id.js distinguishes CITY (1) from DISTRICT (4).
const cityType = 1;
type CitySubject = {
  target: ComponentId;
  blocker?: { kind: number; id: ComponentId };
};

function implicitCity(document: Document, playerId: number): CitySubject | undefined {
  const head = method(field(document.ui, "Player"), "getHeadSelectedCity");
  if (!head) return;
  const selection = head();
  const empty =
    selection === null ||
    (field(selection, "owner") === -1 &&
      field(selection, "id") === -1 &&
      field(selection, "type") === 0);
  if (!empty) {
    const target = component(selection);
    if (target?.owner === playerId && target.type === cityType) return { target };
    return;
  }

  // The blocker identifies a notification. Only its Target can identify a city.
  const api = field(document.game, "Notifications");
  const none = count(field(document.blockingTypes, "NONE"));
  const kind = count(method(api, "getEndTurnBlockingType")?.(playerId));
  if (none === null || kind === null || kind === none) return;
  const id = component(method(api, "findEndTurnBlocking")?.(playerId, kind));
  if (!id || id.owner !== playerId || id.type === undefined || id.type <= 0) return;
  const notification = method(api, "find")?.({ ...id });
  const target = component(field(notification, "Target"));
  if (target?.owner !== playerId || target.type !== cityType) return;
  return { target, blocker: { kind, id } };
}

function sameSubject(before: CitySubject, after: CitySubject | undefined) {
  if (!after || !same(after.target, before.target)) return false;
  if (!before.blocker) return !after.blocker;
  return after.blocker?.kind === before.blocker.kind && same(after.blocker.id, before.blocker.id);
}

function stillCurrent(
  document: Document,
  state: { playerId: number; turn: number },
  current: () => Document | undefined
) {
  const next = current();
  if (next?.realm !== "game" || next.boot !== document.boot) return;
  const after = position(next);
  if (after?.playerId === state.playerId && after.turn === state.turn) return next;
}

export function cityReady(
  document: Document,
  query: CityQuery,
  current: () => Document | undefined
): CityEvidence | undefined {
  try {
    const state = position(document);
    if (!state) return;
    const subject = query.cityId
      ? { target: query.cityId }
      : implicitCity(document, state.playerId);
    if (!subject) return;
    const { target } = subject;
    if (target.owner !== state.playerId || (target.type !== undefined && target.type !== cityType))
      return;
    const city = method(document.cities, "get")?.({ ...target });
    const cityId = component(field(city, "id"));
    const owner = field(city, "owner");
    if (owner !== undefined && owner !== state.playerId) return;
    if (cityId?.type !== cityType || !same(cityId, target)) return;
    const evidence: CityEvidence = {
      ...state,
      cityId,
      truncated: true,
      city: {
        name: text(field(city, "name")),
        location: location(city),
        population: count(field(city, "population")),
        isTown: flag(field(city, "isTown")),
      },
      legalOperations: null,
      productionCandidates: null,
      townFocusOptions: null,
      populationPlacement: null,
    };
    if (!query.cityId) {
      const next = stillCurrent(document, state, current);
      if (!next || !sameSubject(subject, implicitCity(next, state.playerId))) return;
    }
    if (stillCurrent(document, state, current)) return evidence;
  } catch {
    return;
  }
}

export function notificationsObserve(
  document: Document,
  query: NotificationsQuery,
  current: () => Document | undefined
): NotificationsEvidence | undefined {
  try {
    const state = position(document);
    if (!state) return;
    const { playerId } = state;
    const api = field(document.game, "Notifications");
    const filter = field(document.ignoreNotificationType, "DISMISSED");
    const none = field(document.blockingTypes, "NONE");
    const blocker = method(api, "getEndTurnBlockingType")?.(playerId);
    if (filter == null || none == null || blocker == null) return;
    const ids = method(api, "getIdsForPlayer")?.(playerId, filter);
    if (!Array.isArray(ids)) return;
    const blockingId =
      blocker === none ? null : component(method(api, "findEndTurnBlocking")?.(playerId, blocker));
    if (blocker !== none && !blockingId) return;
    const limit = query.maxNotifications ?? 100;
    const selectedIds: ComponentId[] = blockingId ? [blockingId] : [];
    for (const raw of ids) {
      const id = component(raw);
      if (!id) return;
      if (!selectedIds.some((other) => same(other, id))) selectedIds.push(id);
      if (selectedIds.length > limit) break;
    }
    const notifications: NotificationsEvidence["notifications"] = [];
    for (const notificationId of selectedIds.slice(0, limit)) {
      const value = method(api, "find")?.(notificationId);
      if (!value) return;
      const type = method(api, "getType")?.(notificationId);
      notifications.push({
        notificationId,
        typeName: type == null ? null : text(method(api, "getTypeName")?.(type)),
        summary: text(field(value, "Summary")),
        message: text(field(value, "Message")),
        target: component(field(value, "Target")),
        canUserDismiss: flag(field(value, "CanUserDismiss")),
        isEndTurnBlocking: blockingId !== null && same(notificationId, blockingId),
      });
    }
    const player = field(document.ui, "Player");
    const evidence: NotificationsEvidence = {
      ...state,
      notifications,
      truncated: selectedIds.length > limit,
      turnDate: text(method(document.game, "getTurnDate")?.()),
      blocker: blocker === none ? null : String(blocker),
      blockingNotificationId: blockingId,
      selectedUnitId: selected(player, "getHeadSelectedUnit", playerId),
      firstReadyUnitId: selected(player, "getFirstReadyUnit", playerId),
      selectedCityId: selected(player, "getHeadSelectedCity", playerId),
    };
    if (stillCurrent(document, state, current)) return evidence;
  } catch {
    return;
  }
}
