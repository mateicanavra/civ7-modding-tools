import { type Static, Type } from "typebox";

const closed = { additionalProperties: false } as const;
const requestId = Type.String({ minLength: 1, maxLength: 128 });
export const RestartTarget = Type.Object(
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
export type RestartTarget = Static<typeof RestartTarget>;
export const RestartRequest = Type.Object({ requestId, expectedTarget: RestartTarget }, closed);
export type RestartRequest = Static<typeof RestartRequest>;
export const RestartOutcome = Type.Object(
  {
    requestId,
    dispatch: Type.Enum(["not-dispatched", "sent", "indeterminate"] as const),
    reason: Type.String({ minLength: 1, maxLength: 128 }),
  },
  closed
);
export type RestartOutcome = Static<typeof RestartOutcome>;
