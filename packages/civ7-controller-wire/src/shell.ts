import { type Static, Type } from "typebox";
import { Check } from "typebox/value";
import { closed, Id, MapSelectionEvidence } from "./values.js";

const header = {
  version: Type.Literal(1),
  requestId: Id,
  realm: Type.Literal("shell"),
  operation: Type.Literal("shell.mapSelection"),
};
const Request = Type.Object(
  { ...header, expectedBoot: Id, input: Type.Object({}, closed) },
  closed
);
const Reply = Type.Object(
  {
    ...header,
    boot: Id,
    result: Type.Union([
      Type.Object({ kind: Type.Literal("observed"), evidence: MapSelectionEvidence }, closed),
      Type.Object({ kind: Type.Literal("refused"), reason: Type.Literal("unavailable") }, closed),
      Type.Object({ kind: Type.Literal("replaced") }, closed),
    ]),
  },
  closed
);

export type ShellRequest = Static<typeof Request>;
export type ShellReply = Static<typeof Reply>;

export function parseShellRequest(raw: unknown): ShellRequest {
  if (!Check(Request, raw)) throw new Error("Invalid shell selection request");
  return raw;
}

export function parseShellReply(original: unknown, raw: unknown): ShellReply {
  const request = parseShellRequest(original);
  if (
    !Check(Reply, raw) ||
    raw.requestId !== request.requestId ||
    (raw.boot !== request.expectedBoot) !== (raw.result.kind === "replaced")
  )
    throw new Error("Uncorrelated shell selection reply");
  if (raw.result.kind === "observed") {
    const { matchingRowCount, rowCount } = raw.result.evidence;
    if (matchingRowCount > rowCount) throw new Error("Inconsistent map row counts");
  }
  return raw;
}
