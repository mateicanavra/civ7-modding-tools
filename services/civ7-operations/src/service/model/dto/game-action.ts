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

export const BeginInput = Type.Object({ requestId }, closed);
export type BeginInput = Static<typeof BeginInput>;
export const BeginRequest = Type.Object(
  { requestId, action: Type.Literal("begin"), expectedTarget: GameTarget },
  closed
);
export type BeginRequest = Static<typeof BeginRequest>;
