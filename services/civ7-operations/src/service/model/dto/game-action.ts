import { type Static, Type } from "typebox";

const closed = { additionalProperties: false } as const;
const requestId = Type.String({ minLength: 1, maxLength: 128 });
export const GameTarget = Type.Object(
  {
    serverInstanceId: Type.String({ minLength: 1 }),
    target: Type.Object(
      {
        realm: Type.Literal("game"),
        boot: Type.String({ minLength: 1, maxLength: 128 }),
        epoch: Type.Integer({ minimum: 1, maximum: Number.MAX_SAFE_INTEGER }),
      },
      closed
    ),
  },
  closed
);
export type GameTarget = Static<typeof GameTarget>;
export const RestartRequest = Type.Object({ requestId, expectedTarget: GameTarget }, closed);
export type RestartRequest = Static<typeof RestartRequest>;
export const GameOutcome = Type.Object(
  {
    requestId,
    dispatch: Type.Enum(["not-dispatched", "sent", "indeterminate"] as const),
    reason: Type.String({ minLength: 1, maxLength: 128 }),
  },
  closed
);
export type GameOutcome = Static<typeof GameOutcome>;

export const GameActionInput = Type.Object({ requestId }, closed);
export type GameActionInput = Static<typeof GameActionInput>;
export const BeginRequest = Type.Object(
  { requestId, action: Type.Literal("begin"), expectedTarget: GameTarget },
  closed
);
export type BeginRequest = Static<typeof BeginRequest>;

export const ReturnToMenuRequest = Type.Object(
  {
    requestId,
    action: Type.Literal("returnToMenu"),
    expectedTarget: Type.Object(
      {
        ...GameTarget.properties,
        playerId: Type.Integer({ minimum: 0, maximum: 1024 }),
        turn: Type.Integer({ minimum: 0, maximum: 2147483647 }),
      },
      closed
    ),
  },
  closed
);
export type ReturnToMenuRequest = Static<typeof ReturnToMenuRequest>;

export const ExitRequest = Type.Object(
  {
    requestId,
    action: Type.Literal("exit"),
    expectedTarget: Type.Object(
      {
        ...GameTarget.properties,
        target: Type.Object(
          { ...GameTarget.properties.target.properties, realm: Type.Literal("shell") },
          closed
        ),
      },
      closed
    ),
  },
  closed
);
export type ExitRequest = Static<typeof ExitRequest>;
