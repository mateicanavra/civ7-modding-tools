import { standard } from "@habitat-ai/sdk/service/schema";
import { oc } from "@orpc/contract";
import { Type } from "typebox";
import { recordRead } from "./actions.js";

const closed = { additionalProperties: false } as const;
const requestId = Type.String({ minLength: 1, maxLength: 128 });
const decision = Type.Object({ requestId, revision: Type.String({ minLength: 1 }) }, closed);

// The original target must round-trip for exact recovery. A fresh live observation
// has stricter requirements than this submitted identity.
const expectedTarget = Type.Object(
  {
    serverInstanceId: Type.String({ minLength: 1 }),
    target: Type.Object(
      {
        realm: Type.Enum(["game", "shell"] as const),
        boot: Type.String({ minLength: 1 }),
        epoch: Type.Integer({ minimum: 0 }),
      },
      closed
    ),
  },
  closed
);
const player = Type.Optional(Type.Integer({ minimum: 0, maximum: 1024 }));
const stop = {
  requestId,
  expectedTarget: Type.Optional(expectedTarget),
  returnAsPlayer: player,
  observeAsPlayer: player,
};
const configure = {
  ...stop,
  turns: Type.Optional(Type.Integer({ minimum: 1, maximum: 50 })),
  pause: Type.Optional(Type.Boolean()),
};
const start = Type.Object({ ...configure, newDecisionAfter: Type.Optional(decision) }, closed);

// Reported counters and players can include the unassigned sentinel. The
// narrower bounds on new requests must never invalidate historical evidence.
const count = Type.Integer({ minimum: 0, maximum: 2147483647 });
const reported = Type.Integer({ minimum: -1, maximum: 2147483647 });
const sample = Type.Object(
  {
    playerId: reported,
    turn: count,
    isActive: Type.Boolean(),
    turns: reported,
    isPaused: Type.Boolean(),
    isPausedOrPending: Type.Boolean(),
    observeAsPlayer: reported,
    returnAsPlayer: reported,
  },
  closed
);
const setter = Type.Union([
  Type.Object(
    { field: Type.Literal("turns"), value: Type.Integer({ minimum: 1, maximum: 2147483647 }) },
    closed
  ),
  Type.Object(
    { field: Type.Enum(["observeAsPlayer", "returnAsPlayer"] as const), value: count },
    closed
  ),
  Type.Object({ field: Type.Enum(["pause", "active"] as const), value: Type.Boolean() }, closed),
]);

// A thrown setter can attest an attempted change after a known prefix. A lost
// reply supplies neither fact. Preserve the distinction for every receipt.
const result = {
  requestId,
  status: Type.Enum(["confirmed", "refused", "guarded", "uncertain", "failed"] as const),
  reason: Type.String({ minLength: 1 }),
  dispatch: Type.Enum(["not-dispatched", "sent", "indeterminate"] as const),
  noRepeat: Type.Boolean(),
  next: Type.Enum([
    "refresh",
    "reconcile",
    "check-permissions",
    "inspect-target",
    "inspect-configuration",
  ] as const),
  configuration: Type.Enum(["unchanged", "changed", "unknown"] as const),
  before: Type.Optional(sample),
  preActivation: Type.Optional(sample),
  after: Type.Optional(sample),
  applied: Type.Optional(Type.Array(setter, { maxItems: 5 })),
  attempted: Type.Optional(setter),
};
const outcome = Type.Object(result, closed);
const reply = standard(outcome);
const refusedSuccessor = Type.Optional(outcome);
const startReply = Type.Object(
  {
    ...result,
    priorStart: Type.Optional(outcome),
    decisionAfter: Type.Optional(decision),
    refusedSuccessor,
  },
  closed
);
const history = Type.Object(
  {
    receipt: Type.Union([outcome, Type.Null()]),
    decisionAfter: Type.Union([decision, Type.Null()]),
    refusedSuccessor,
  },
  closed
);

export const autoplay = {
  status: oc.input(standard(Type.Object({ requestId }, closed))).output(reply),
  // Each mutation first looks for a matching receipt. An unreadable record
  // must leave the caller's pending request unresolved.
  configure: recordRead.input(standard(Type.Object(configure, closed))).output(reply),
  start: recordRead.input(standard(start)).output(standard(startReply)),
  startReceipt: recordRead
    .input(standard(Type.Object({ requestId: Type.Optional(requestId) }, closed)))
    .output(standard(history)),
  stop: recordRead.input(standard(Type.Object(stop, closed))).output(reply),
};
