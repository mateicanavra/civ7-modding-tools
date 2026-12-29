import { type Static, Type } from "typebox";

const closed = { additionalProperties: false } as const;
const requestId = Type.String({ minLength: 1, maxLength: 128 });
const decision = Type.Object({ requestId, revision: Type.String({ minLength: 1 }) }, closed);

// Preserve the original submission for exact recovery. Only a fresh, matched
// game observation can authorize a new command.
export const ObservedTarget = Type.Object(
  {
    serverInstanceId: Type.String({ minLength: 1 }),
    target: Type.Object(
      {
        realm: Type.Union([Type.Literal("game"), Type.Literal("shell")]),
        boot: Type.String({ minLength: 1 }),
        epoch: Type.Integer({ minimum: 0 }),
      },
      closed
    ),
  },
  closed
);
export type ObservedTarget = Static<typeof ObservedTarget>;

const player = Type.Optional(Type.Integer({ minimum: 0, maximum: 1024 }));
const selection = {
  requestId,
  expectedTarget: Type.Optional(ObservedTarget),
  observeAsPlayer: player,
  returnAsPlayer: player,
};
const options = {
  ...selection,
  turns: Type.Optional(Type.Integer({ minimum: 1, maximum: 50 })),
  pause: Type.Optional(Type.Boolean()),
};
export const StatusInput = Type.Object({ requestId }, closed);
export const ConfigureInput = Type.Object(options, closed);
export const StopInput = Type.Object(selection, closed);
export const StartInput = Type.Object(
  { ...options, newDecisionAfter: Type.Optional(decision) },
  closed
);
export type StartInput = Static<typeof StartInput>;

// These fields are the historical evidence promised to operators. Observed
// values include the unassigned player and are independent of today's settings.
const count = { minimum: 0, maximum: 2147483647 };
const reported = Type.Integer({ ...count, minimum: -1 });
const observation = Type.Object(
  {
    turn: Type.Integer(count),
    playerId: reported,
    turns: reported,
    observeAsPlayer: reported,
    returnAsPlayer: reported,
    isActive: Type.Boolean(),
    isPaused: Type.Boolean(),
    isPausedOrPending: Type.Boolean(),
  },
  closed
);
const setting = Type.Union([
  Type.Object(
    { field: Type.Literal("turns"), value: Type.Integer({ ...count, minimum: 1 }) },
    closed
  ),
  Type.Object(
    {
      field: Type.Union([Type.Literal("observeAsPlayer"), Type.Literal("returnAsPlayer")]),
      value: Type.Integer(count),
    },
    closed
  ),
  Type.Object(
    { field: Type.Union([Type.Literal("pause"), Type.Literal("active")]), value: Type.Boolean() },
    closed
  ),
]);
const evidence = {
  requestId,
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
  configuration: Type.Union([
    Type.Literal("unchanged"),
    Type.Literal("changed"),
    Type.Literal("unknown"),
  ]),
  noRepeat: Type.Boolean(),
  next: Type.Union([
    Type.Literal("refresh"),
    Type.Literal("reconcile"),
    Type.Literal("check-permissions"),
    Type.Literal("inspect-target"),
    Type.Literal("inspect-configuration"),
  ]),
  before: Type.Optional(observation),
  preActivation: Type.Optional(observation),
  after: Type.Optional(observation),
  applied: Type.Optional(Type.Array(setting, { maxItems: 5 })),
  attempted: Type.Optional(setting),
};
export const AutoplayOutcome = Type.Object(evidence, closed);
export type AutoplayOutcome = Static<typeof AutoplayOutcome>;

export const StartOutcome = Type.Object(
  {
    ...evidence,
    priorStart: Type.Optional(AutoplayOutcome),
    decisionAfter: Type.Optional(decision),
    refusedSuccessor: Type.Optional(AutoplayOutcome),
  },
  closed
);
export type StartOutcome = Static<typeof StartOutcome>;

export const StartLookup = Type.Object({ requestId: Type.Optional(requestId) }, closed);
export const StartReceipt = Type.Object(
  {
    receipt: Type.Union([AutoplayOutcome, Type.Null()]),
    decisionAfter: Type.Union([decision, Type.Null()]),
    refusedSuccessor: Type.Optional(AutoplayOutcome),
  },
  closed
);
export type StartReceipt = Static<typeof StartReceipt>;
