import {
  CityEvidence as City,
  CityQuery,
  ComponentId,
  NotificationsEvidence,
  NotificationsQuery,
  UnitEvidence as Unit,
  UnitQuery,
} from "@civ7/controller-wire";
import { type Static, type TSchema, Type } from "typebox";
import { PlayerId, RequestId, Turn } from "./authority.js";

const closed = { additionalProperties: false };
const maybe = <T extends TSchema>(schema: T) => Type.Union([schema, Type.Null()]);
const text = maybe(Type.String());
const limit = Type.Optional(Type.Integer({ minimum: 1, maximum: 256 }));
const { maxNotifications } = NotificationsQuery.properties;

export { City, Unit };
export type Component = ComponentId;
export const UnitInput = Type.Object({ requestId: RequestId, ...UnitQuery.properties }, closed);
export const CityInput = Type.Object({ requestId: RequestId, ...CityQuery.properties }, closed);
export const NotificationsInput = Type.Object({ requestId: RequestId, maxNotifications }, closed);
const notification = Type.Object(
  { ...NotificationsEvidence.properties.notifications.items.properties, category: Type.String() },
  closed
);
export const Notifications = Type.Object(
  {
    ...NotificationsEvidence.properties,
    notifications: Type.Array(notification),
    nextDecision: maybe(notification),
  },
  closed
);

export const PrioritiesInput = Type.Object(
  {
    requestId: RequestId,
    maxNotifications,
    includeBattlefield: Type.Optional(Type.Boolean()),
    battlefieldRadius: Type.Optional(Type.Integer({ minimum: 1, maximum: 16 })),
    maxBattlefieldUnits: limit,
    readyUnitRadius: Type.Optional(Type.Integer({ minimum: 0, maximum: 5 })),
    maxReadyUnitOperations: limit,
  },
  closed
);

const priority = Type.Object(
  {
    priority: Type.Integer(),
    kind: Type.String(),
    summary: Type.String(),
    blocking: Type.Boolean(),
    reason: Type.String(),
    nextStep: Type.String(),
  },
  closed
);

export const Priorities = Type.Object(
  {
    playerId: PlayerId,
    turn: Turn,
    turnDate: text,
    canEndTurn: Type.Boolean(),
    truncated: Type.Boolean(),
    priorities: Type.Array(priority),
    readyUnit: maybe(Unit),
    readyCity: maybe(City),
    sourceStatus: Type.Object(
      {
        notifications: Type.Literal("read"),
        unit: Type.Boolean(),
        city: Type.Boolean(),
        turn: Type.Boolean(),
        battlefield: Type.Union([Type.Literal("unavailable"), Type.Literal("not-requested")]),
      },
      closed
    ),
  },
  closed
);

export function reading<T extends TSchema>(value: T) {
  return Type.Union([
    Type.Object({ requestId: RequestId, status: Type.Literal("confirmed"), value }, closed),
    Type.Object(
      {
        requestId: RequestId,
        status: Type.Union([Type.Literal("failed"), Type.Literal("refused")]),
        reason: Type.String(),
      },
      closed
    ),
  ]);
}

export type Notifications = Static<typeof Notifications>;
export type Priorities = Static<typeof Priorities>;
export type UnitInput = Static<typeof UnitInput>;
export type CityInput = Static<typeof CityInput>;
export type NotificationsInput = Static<typeof NotificationsInput>;
export type PrioritiesInput = Static<typeof PrioritiesInput>;
