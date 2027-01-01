import { type Static, Type } from "typebox";

export const RequestId = Type.String({ minLength: 1, maxLength: 128 });
export const PlayerId = Type.Integer({ minimum: 0, maximum: 1024 });
export const Turn = Type.Integer({ minimum: 0 });
export const Target = Type.Object(
  {
    realm: Type.Union([Type.Literal("game"), Type.Literal("shell")]),
    boot: Type.String({ minLength: 1 }),
    epoch: Type.Integer({ minimum: 0 }),
  },
  { additionalProperties: false }
);

export const Invocation = Type.Object(
  {
    actor: Type.String({ pattern: "\\S" }),
    playerId: PlayerId,
    target: Target,
    permissions: Type.Array(
      Type.Union([
        Type.Literal("read"),
        Type.Literal("turn"),
        Type.Literal("autoplay"),
        Type.Literal("restart"),
        Type.Literal("begin"),
        Type.Literal("returnToMenu"),
      ])
    ),
  },
  { additionalProperties: false }
);

export type Invocation = Static<typeof Invocation>;
export type Target = Static<typeof Target>;

export const OutcomeFields = {
  requestId: RequestId,
  status: Type.Union([
    Type.Literal("confirmed"),
    Type.Literal("refused"),
    Type.Literal("guarded"),
    Type.Literal("uncertain"),
    Type.Literal("failed"),
  ]),
  reason: Type.String({ minLength: 1 }),
  dispatch: Type.Union([
    Type.Literal("not-dispatched"),
    Type.Literal("sent"),
    Type.Literal("indeterminate"),
  ]),
  noRepeat: Type.Boolean(),
  next: Type.Union([
    Type.Literal("refresh"),
    Type.Literal("reconcile"),
    Type.Literal("check-permissions"),
    Type.Literal("inspect-target"),
    Type.Literal("inspect-configuration"),
  ]),
};
