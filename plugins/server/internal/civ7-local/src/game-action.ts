import { standard } from "@habitat-ai/sdk/service/schema";
import { oc } from "@orpc/contract";
import { Type } from "typebox";
import { recordRead } from "./actions.js";

const closed = { additionalProperties: false } as const;
const requestId = Type.String({ minLength: 1, maxLength: 128 });
const target = Type.Object(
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
const request = standard(Type.Object({ requestId, expectedTarget: target }, closed));
const outcome = Type.Object(
  {
    requestId,
    dispatch: Type.Enum(["not-dispatched", "sent", "indeterminate"] as const),
    reason: Type.String({ minLength: 1, maxLength: 128 }),
  },
  closed
);

// A target observation is separate from the explicit send. Receipt never touches the game.
export const restart = {
  target: oc
    .input(standard(Type.Object({}, closed)))
    .output(standard(Type.Union([target, Type.Null()]))),
  send: recordRead.input(request).output(standard(outcome)),
  receipt: recordRead.input(request).output(standard(Type.Union([outcome, Type.Null()]))),
};

const prepared = Type.Object(
  { requestId, action: Type.Literal("begin"), expectedTarget: target },
  closed
);
const beginRequest = standard(prepared);
export const begin = {
  prepare: oc
    .input(standard(Type.Object({ requestId }, closed)))
    .output(standard(Type.Union([prepared, Type.Null()]))),
  send: recordRead.input(beginRequest).output(standard(outcome)),
  receipt: recordRead.input(beginRequest).output(standard(Type.Union([outcome, Type.Null()]))),
};

const confirmedMenu = Type.Object(
  {
    requestId,
    action: Type.Literal("returnToMenu"),
    expectedTarget: Type.Object(
      {
        ...target.properties,
        playerId: Type.Integer({ minimum: 0, maximum: 1024 }),
        turn: Type.Integer({ minimum: 0, maximum: 2147483647 }),
      },
      closed
    ),
  },
  closed
);
const menuRequest = standard(confirmedMenu);
export const returnToMenu = {
  prepare: oc
    .input(standard(Type.Object({ requestId }, closed)))
    .output(standard(Type.Union([confirmedMenu, Type.Null()]))),
  send: recordRead.input(menuRequest).output(standard(outcome)),
  receipt: recordRead.input(menuRequest).output(standard(Type.Union([outcome, Type.Null()]))),
};

const exitRequest = Type.Object(
  {
    requestId,
    action: Type.Literal("exit"),
    expectedTarget: Type.Object(
      {
        ...target.properties,
        target: Type.Object(
          { ...target.properties.target.properties, realm: Type.Literal("shell") },
          closed
        ),
      },
      closed
    ),
  },
  closed
);
export const exit = {
  prepare: oc
    .input(standard(Type.Object({ requestId }, closed)))
    .output(standard(Type.Union([exitRequest, Type.Null()]))),
  send: recordRead.input(standard(exitRequest)).output(standard(outcome)),
  receipt: recordRead
    .input(standard(exitRequest))
    .output(standard(Type.Union([outcome, Type.Null()]))),
};
