import { type Static, Type } from "typebox";
import { Check } from "typebox/value";

const closed = { additionalProperties: false };
const token = Type.String({ minLength: 1, maxLength: 128 });
const header = {
  version: Type.Literal(1),
  operation: Type.Literal("instance.ping"),
  requestId: token,
  realm: Type.Union([Type.Literal("game"), Type.Literal("shell")]),
};
const Request = Type.Union([
  Type.Object({ ...header, discover: Type.Literal(true) }, closed),
  Type.Object({ ...header, expectedBoot: token }, closed),
]);
const Reply = Type.Object(
  {
    ...header,
    boot: token,
    result: Type.Union([
      Type.Object({ kind: Type.Literal("observed"), gameActive: Type.Boolean() }, closed),
      Type.Object({ kind: Type.Literal("shell") }, closed),
      Type.Object({ kind: Type.Literal("unavailable") }, closed),
      Type.Object({ kind: Type.Literal("replaced") }, closed),
    ]),
  },
  closed
);

export type PingRequest = Static<typeof Request>;
export type PingReply = Static<typeof Reply>;

// Only decoded JSON enters these functions. The host checks its own delivery epoch separately.
export function parseRequest(raw: unknown): PingRequest {
  if (!Check(Request, raw)) throw new Error("Invalid ping request");
  return raw;
}

export function parseReply(original: unknown, raw: unknown): PingReply {
  const request = parseRequest(original);
  if (!Check(Reply, raw) || raw.realm !== request.realm || raw.requestId !== request.requestId) {
    throw new Error("Invalid ping reply");
  }
  const changed = "expectedBoot" in request && request.expectedBoot !== raw.boot;
  if (changed !== (raw.result.kind === "replaced")) throw new Error("Inconsistent ping target");
  if (!changed && (raw.realm === "shell") !== (raw.result.kind === "shell"))
    throw new Error("Inconsistent ping realm");
  return raw;
}
