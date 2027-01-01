import { mapConfigIdSchema } from "@civ7/mapgen-config";
import { type Static, Type } from "typebox";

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
export const InstalledStartInput = Type.Object(selection, closed);
export type InstalledStartInput = Static<typeof InstalledStartInput>;
export const StartRequest = Type.Object(
  {
    ...selection,
    action: Type.Literal("start"),
    inventoryDigest: Type.String({ pattern: "^[a-f0-9]{64}$" }),
    expectedTarget: StartTarget,
  },
  closed
);
export type StartRequest = Static<typeof StartRequest>;
export const StartRefusal = Type.Object(
  {
    kind: Type.Literal("refused"),
    requestId,
    reason: Type.String({ maxLength: 64, pattern: "^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$" }),
  },
  closed
);
export type StartRefusal = Static<typeof StartRefusal>;
export const InstalledStartOutcome = Type.Object(
  {
    requestId,
    mapScript: Type.Optional(Type.String({ minLength: 1 })),
    setupWrites: Type.Enum(["none", "possible", "observed"] as const),
    host: Type.Enum(["withheld", "returned-true", "returned-false", "unknown"] as const),
    reason: Type.String({ minLength: 1, maxLength: 128 }),
  },
  closed
);
export type InstalledStartOutcome = Static<typeof InstalledStartOutcome>;
