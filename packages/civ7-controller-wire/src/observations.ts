import { type Static, Type } from "typebox";

const closed = { additionalProperties: false };
const count = Type.Integer({ minimum: 0, maximum: 2147483647 });
const nullableCount = Type.Union([count, Type.Null()]);
const text = Type.Union([Type.String(), Type.Null()]);
const flag = Type.Union([Type.Boolean(), Type.Null()]);
const location = Type.Union([
  Type.Object({ x: Type.Integer(), y: Type.Integer() }, closed),
  Type.Null(),
]);
export const ComponentId = Type.Object(
  {
    owner: Type.Integer({ minimum: 0, maximum: 1024 }),
    id: count,
    type: Type.Optional(Type.Integer()),
  },
  closed
);
export type ComponentId = Static<typeof ComponentId>;
const selection = Type.Union([ComponentId, Type.Null()]);
const maxOperations = Type.Optional(Type.Integer({ minimum: 1, maximum: 256 }));
export const UnitQuery = Type.Object(
  {
    unitId: Type.Optional(ComponentId),
    radius: Type.Optional(Type.Integer({ minimum: 0, maximum: 5 })),
    maxOperations,
  },
  closed
);
export const CityQuery = Type.Object({ cityId: Type.Optional(ComponentId), maxOperations }, closed);
export const NotificationsQuery = Type.Object(
  { maxNotifications: Type.Optional(Type.Integer({ minimum: 1, maximum: 100 })) },
  closed
);
const base = {
  playerId: Type.Integer({ minimum: 0, maximum: 1024 }),
  turn: count,
  truncated: Type.Boolean(),
};
export const UnitEvidence = Type.Object(
  {
    ...base,
    unitId: ComponentId,
    unit: Type.Object(
      { typeName: text, location, damage: nullableCount, movesRemaining: nullableCount },
      closed
    ),
    legalOperations: Type.Null(),
    promotionReadiness: Type.Null(),
    nearby: Type.Null(),
  },
  closed
);
export const CityEvidence = Type.Object(
  {
    ...base,
    cityId: ComponentId,
    city: Type.Object({ name: text, location, population: nullableCount, isTown: flag }, closed),
    legalOperations: Type.Null(),
    productionCandidates: Type.Null(),
    townFocusOptions: Type.Null(),
    populationPlacement: Type.Null(),
  },
  closed
);
const Notification = Type.Object(
  {
    notificationId: ComponentId,
    typeName: text,
    summary: text,
    message: text,
    isEndTurnBlocking: Type.Boolean(),
    target: selection,
    canUserDismiss: flag,
  },
  closed
);
export const NotificationsEvidence = Type.Object(
  {
    ...base,
    turnDate: text,
    blocker: text,
    blockingNotificationId: selection,
    selectedUnitId: selection,
    selectedCityId: selection,
    firstReadyUnitId: selection,
    notifications: Type.Array(Notification, { maxItems: 100 }),
  },
  closed
);
export type UnitEvidence = Static<typeof UnitEvidence>;
export type CityEvidence = Static<typeof CityEvidence>;
export type NotificationsEvidence = Static<typeof NotificationsEvidence>;
export type UnitQuery = Static<typeof UnitQuery>;
export type CityQuery = Static<typeof CityQuery>;
export type NotificationsQuery = Static<typeof NotificationsQuery>;
