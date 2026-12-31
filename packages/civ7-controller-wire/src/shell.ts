import { type Static, Type } from "typebox";
import { Check } from "typebox/value";
import {
  closed,
  HostReceipt,
  Id,
  MapEligibilityEvidence,
  MapEligibilityQuery,
  MapSelectionEvidence,
  ModuleStatusEvidence,
  ModuleStatusQuery,
  SetupChange,
  SetupEvidence,
  SetupReceipt,
  StudioSetup,
  setupStep,
} from "./values.js";

const header = {
  version: Type.Literal(1),
  requestId: Id,
  realm: Type.Literal("shell"),
};
const selection = Type.Literal("shell.mapSelection");
const eligibility = Type.Literal("shell.mapEligibility");
const modules = Type.Literal("shell.moduleStatus");
const inspect = Type.Literal("shell.setupInspect");
const apply = Type.Literal("shell.setupApply");
const host = Type.Literal("shell.hostStart");
const target = { ...header, expectedBoot: Id };
const Request = Type.Union([
  Type.Object(
    { ...target, operation: inspect, input: Type.Object({ setup: StudioSetup }, closed) },
    closed
  ),
  Type.Object({ ...target, operation: apply, input: SetupChange }, closed),
  Type.Object({ ...target, operation: host, input: SetupChange }, closed),
  Type.Object({ ...target, operation: selection, input: Type.Object({}, closed) }, closed),
  Type.Object({ ...target, operation: eligibility, input: MapEligibilityQuery }, closed),
  Type.Object({ ...target, operation: modules, input: ModuleStatusQuery }, closed),
]);
const unavailable = Type.Object(
  { kind: Type.Literal("refused"), reason: Type.Literal("unavailable") },
  closed
);
const replaced = Type.Object({ kind: Type.Literal("replaced") }, closed);
const observed = Type.Literal("observed");
const Reply = Type.Union([
  Type.Object(
    {
      ...header,
      boot: Id,
      operation: inspect,
      result: Type.Union([
        Type.Object({ kind: observed, evidence: SetupEvidence }, closed),
        unavailable,
        replaced,
      ]),
    },
    closed
  ),
  Type.Object(
    {
      ...header,
      boot: Id,
      operation: apply,
      result: Type.Union([SetupReceipt, unavailable, replaced]),
    },
    closed
  ),
  Type.Object(
    {
      ...header,
      boot: Id,
      operation: host,
      result: Type.Union([HostReceipt, unavailable, replaced]),
    },
    closed
  ),
  Type.Object(
    {
      ...header,
      boot: Id,
      operation: modules,
      result: Type.Union([
        Type.Object({ kind: observed, evidence: ModuleStatusEvidence }, closed),
        unavailable,
        replaced,
      ]),
    },
    closed
  ),
  Type.Object(
    {
      ...header,
      boot: Id,
      operation: selection,
      result: Type.Union([
        Type.Object({ kind: observed, evidence: MapSelectionEvidence }, closed),
        unavailable,
        replaced,
      ]),
    },
    closed
  ),
  Type.Object(
    {
      ...header,
      boot: Id,
      operation: eligibility,
      result: Type.Union([
        Type.Object({ kind: observed, evidence: MapEligibilityEvidence }, closed),
        unavailable,
        replaced,
      ]),
    },
    closed
  ),
]);

export type ShellRequest = Static<typeof Request>;
export type ShellReply = Static<typeof Reply>;

export function parseShellRequest(raw: unknown): ShellRequest {
  if (!Check(Request, raw)) throw new Error("Invalid shell request");
  if (raw.operation === "shell.hostStart" || raw.operation === "shell.setupApply") {
    const { setup, expected } = raw.input;
    if (
      setupStep(setup, expected) !== expected.step ||
      (raw.operation === "shell.hostStart") !== (expected.step === "ready")
    )
      throw new Error("Invalid setup step");
  }
  return raw;
}

export function parseShellReply(original: unknown, raw: unknown): ShellReply {
  const request = parseShellRequest(original);
  if (
    !Check(Reply, raw) ||
    raw.operation !== request.operation ||
    raw.requestId !== request.requestId ||
    (raw.boot !== request.expectedBoot) !== (raw.result.kind === "replaced")
  )
    throw new Error("Uncorrelated shell reply");
  if (raw.operation === "shell.setupInspect") {
    if (
      raw.result.kind === "observed" &&
      (request.operation !== raw.operation ||
        setupStep(request.input.setup, raw.result.evidence) !== raw.result.evidence.step)
    )
      throw new Error("Inconsistent setup observation");
    return raw;
  }
  if (raw.operation === "shell.moduleStatus") {
    if (raw.result.kind === "observed") {
      const rows = raw.result.evidence;
      if (
        request.operation !== raw.operation ||
        rows.length !== request.input.moduleIds.length ||
        rows.some(
          (row, i) =>
            row.moduleId !== request.input.moduleIds[i] || row.enabledCount > row.installedCount
        )
      )
        throw new Error("Inconsistent shell module evidence");
    }
    return raw;
  }
  if (raw.result.kind === "observed") {
    const { matchingRowCount, rowCount } = raw.result.evidence;
    if (matchingRowCount > rowCount) throw new Error("Inconsistent map row counts");
    if (raw.operation === "shell.mapEligibility") {
      const { desiredScript, standardRowCount, matchingChoiceCount, eligibleChoiceCount } =
        raw.result.evidence;
      if (
        request.operation !== raw.operation ||
        desiredScript !== request.input.desiredScript ||
        standardRowCount > matchingRowCount ||
        eligibleChoiceCount > matchingChoiceCount ||
        (eligibleChoiceCount > 0 && standardRowCount !== 1)
      )
        throw new Error("Inconsistent map eligibility");
    }
  }
  return raw;
}
