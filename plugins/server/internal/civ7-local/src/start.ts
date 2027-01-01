import { mapConfigIdSchema } from "@civ7/mapgen-config";
import { standard } from "@habitat-ai/sdk/service/schema";
import { oc } from "@orpc/contract";
import { Type } from "typebox";
import { recordRead } from "./actions.js";

const closed = { additionalProperties: false } as const;
const requestId = Type.String({ minLength: 1, maxLength: 128 });
const StartTarget = Type.Object(
  {
    mapScript: Type.String({ minLength: 1 }),
    serverInstanceId: Type.String({ minLength: 1 }),
    target: Type.Object(
      {
        realm: Type.Literal("shell"),
        boot: Type.String({ minLength: 1, maxLength: 128 }),
        epoch: Type.Integer({ minimum: 1, maximum: Number.MAX_SAFE_INTEGER }),
      },
      closed
    ),
  },
  closed
);

const seed = Type.Integer({ minimum: -2147483648, maximum: 2147483647 });
const reserved = ["mod-swooper-studio-run", "civ7-controller"]
  .map((id) => id.replace(/[a-z]/g, (c) => "[" + c + c.toUpperCase() + "]"))
  .join("|");
const selection = {
  requestId,
  modId: Type.String({ pattern: "^(?!(?:" + reserved + ")$)[A-Za-z0-9][A-Za-z0-9_-]{0,127}$" }),
  mapId: Type.Optional(mapConfigIdSchema),
  mapSize: Type.String({ pattern: "^MAPSIZE_[A-Z0-9_]{1,64}$" }),
  mapSeed: seed,
  gameSeed: seed,
};
const StartInput = Type.Object(selection, closed);
const StartRequest = Type.Object(
  {
    ...selection,
    action: Type.Literal("start"),
    inventoryDigest: Type.String({ pattern: "^[a-f0-9]{64}$" }),
    expectedTarget: StartTarget,
  },
  closed
);
const StartRefusal = Type.Object(
  {
    kind: Type.Literal("refused"),
    requestId,
    reason: Type.String({ maxLength: 64, pattern: "^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$" }),
  },
  closed
);
const StartOutcome = Type.Object(
  {
    requestId,
    mapScript: Type.Optional(Type.String({ minLength: 1 })),
    setupWrites: Type.Enum(["none", "possible", "observed"] as const),
    host: Type.Enum(["withheld", "returned-true", "returned-false", "unknown"] as const),
    reason: Type.String({ minLength: 1, maxLength: 128 }),
  },
  closed
);

export const start = {
  prepare: oc
    .input(standard(StartInput))
    .output(standard(Type.Union([StartRequest, StartRefusal, Type.Null()]))),
  send: recordRead.input(standard(StartRequest)).output(standard(StartOutcome)),
  receipt: recordRead
    .input(standard(StartRequest))
    .output(standard(Type.Union([StartOutcome, Type.Null()]))),
};
