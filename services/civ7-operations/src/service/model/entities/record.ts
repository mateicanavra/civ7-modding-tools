import { type Static, Type } from "typebox";
import { Check } from "typebox/value";
import {
  AutoplayOutcome,
  GameOutcome,
  InstalledStartOutcome,
  RunReceipt,
  SaveReceipt,
} from "../dto/index.js";
import type { OperationKey, StoredOperation } from "../ports/index.js";

const closed = { additionalProperties: false } as const;
const common = {
  actor: Type.String({ minLength: 1 }),
  // Player actions and old map records have no source. Only scoped map records can match.
  target: Type.Object(
    {
      game: Type.String(),
      installation: Type.Optional(Type.String()),
      source: Type.Optional(Type.String({ minLength: 1 })),
    },
    closed
  ),
  serverInstanceId: Type.String(),
  serverStartedAt: Type.String(),
  createdAt: Type.Integer(),
  updatedAt: Type.Integer(),
  fingerprint: Type.String(),
};
const Snapshot = Type.Union([
  Type.Object({ ...common, kind: Type.Literal("save-deploy"), receipt: SaveReceipt }, closed),
  Type.Object(
    {
      ...common,
      kind: Type.Literal("run-in-game"),
      receipt: RunReceipt,
      sections: Type.Record(Type.String(), Type.Unknown()),
    },
    closed
  ),
  Type.Object(
    {
      ...common,
      kind: Type.Union([
        Type.Literal("exit"),
        Type.Literal("restart"),
        Type.Literal("begin"),
        Type.Literal("returnToMenu"),
      ]),
      receipt: Type.Object(
        {
          requestId: Type.String(),
          status: Type.Union([
            Type.Literal("running"),
            Type.Literal("settled"),
            Type.Literal("uncertain"),
          ]),
          outcome: Type.Optional(GameOutcome),
        },
        closed
      ),
    },
    closed
  ),
  Type.Object(
    {
      ...common,
      kind: Type.Literal("start"),
      receipt: Type.Object(
        {
          requestId: Type.String(),
          status: Type.Union([
            Type.Literal("running"),
            Type.Literal("settled"),
            Type.Literal("uncertain"),
          ]),
          outcome: InstalledStartOutcome,
        },
        closed
      ),
    },
    closed
  ),
  Type.Object(
    {
      ...common,
      kind: Type.Literal("autoplay"),
      // Existing unversioned receipts used this evidence shape and carried
      // an installation path. Keep their bytes readable without Play.
      version: Type.Optional(Type.Literal(1)),
      start: Type.Optional(
        Type.Object(
          {
            playerId: Type.Integer({ minimum: 0, maximum: 1024 }),
            realm: Type.Union([Type.Literal("game"), Type.Literal("shell")]),
            boot: Type.String({ minLength: 1 }),
            previous: Type.Optional(Type.String({ minLength: 1 })),
          },
          closed
        )
      ),
      receipt: Type.Object(
        {
          requestId: Type.String(),
          status: Type.Union([
            Type.Literal("running"),
            Type.Literal("settled"),
            Type.Literal("uncertain"),
          ]),
          action: Type.Union([
            Type.Literal("start"),
            Type.Literal("stop"),
            Type.Literal("configure"),
          ]),
          outcome: Type.Optional(AutoplayOutcome),
        },
        closed
      ),
    },
    closed
  ),
]);
export type Snapshot = Static<typeof Snapshot>;
export type Entry = { revision: string; snapshot: Snapshot };
const retention = 30 * 60_000;

export function keyOf(snapshot: Snapshot): OperationKey {
  return { kind: snapshot.kind, requestId: snapshot.receipt.requestId };
}
export function sameKey(a: OperationKey, b: OperationKey) {
  return a.kind === b.kind && a.requestId === b.requestId;
}
export function decode(record: StoredOperation): Entry {
  const snapshot: unknown = JSON.parse(record.content);
  if (
    !record.revision ||
    !Check(Snapshot, snapshot) ||
    !sameKey(record.key, keyOf(snapshot)) ||
    ((snapshot.kind === "save-deploy" ||
      snapshot.kind === "run-in-game" ||
      snapshot.kind === "start") &&
      snapshot.target.installation === undefined) ||
    ((snapshot.kind === "autoplay" ||
      snapshot.kind === "exit" ||
      snapshot.kind === "restart" ||
      snapshot.kind === "begin" ||
      snapshot.kind === "returnToMenu" ||
      snapshot.kind === "start") &&
      snapshot.receipt.outcome !== undefined &&
      snapshot.receipt.outcome.requestId !== record.key.requestId) ||
    snapshot.updatedAt < snapshot.createdAt
  ) {
    throw new Error("Invalid operation record");
  }
  return { revision: record.revision, snapshot };
}
export function expired(snapshot: Snapshot, now: number) {
  return (
    snapshot.receipt.status !== "running" &&
    snapshot.receipt.status !== "uncertain" &&
    // Preserve the same discovery lifetime as legacy positive Host receipts.
    snapshot.receipt.status !== "acknowledged" &&
    now - snapshot.updatedAt >= retention
  );
}

// The writer may still be active in another daemon or may have stopped.
// Project only for this read. A later lookup can observe the writer's result.
export function withoutLocalOwner(snapshot: Snapshot): Snapshot {
  if (snapshot.kind === "run-in-game" && snapshot.receipt.status === "running") {
    const { canCancel: _localOnly, ...receipt } = snapshot.receipt;
    return {
      ...snapshot,
      receipt: {
        ...receipt,
        status: "uncertain",
        phase: "uncertain",
        safeFailureCategory: "ownership",
        recoveryActions: ["copy-diagnostics", "retry-status"],
      },
    };
  }
  if (snapshot.kind === "save-deploy" && snapshot.receipt.status === "running") {
    return {
      ...snapshot,
      receipt: {
        requestId: snapshot.receipt.requestId,
        ok: false,
        status: "uncertain",
        phase: "unknown",
        safeFailureCategory: "ownership",
        recoveryActions: ["retry-status"],
      },
    };
  }
  if (snapshot.kind === "start" && snapshot.receipt.status === "running") {
    return { ...snapshot, receipt: { ...snapshot.receipt, status: "uncertain" } };
  }
  if (
    (snapshot.kind === "exit" ||
      snapshot.kind === "restart" ||
      snapshot.kind === "begin" ||
      snapshot.kind === "returnToMenu") &&
    snapshot.receipt.status === "running"
  ) {
    return { ...snapshot, receipt: { ...snapshot.receipt, status: "uncertain" } };
  }
  if (snapshot.kind === "autoplay" && snapshot.receipt.status === "running") {
    return { ...snapshot, receipt: { ...snapshot.receipt, status: "uncertain" } };
  }
  return snapshot;
}
