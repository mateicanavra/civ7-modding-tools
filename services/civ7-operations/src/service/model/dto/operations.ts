import { mapConfigEnvelopeSchema, mapConfigIdSchema } from "@civ7/mapgen-config";
import {
  preHostSetup,
  runAttempt,
  runCancellation,
  setupIssue,
} from "@civ7/studio-run-workspace/launch-envelope";
import { type Static, type TSchema, Type } from "typebox";

const closed = { additionalProperties: false } as const;
const id = Type.String({ pattern: "^(?!\\.{1,2}$)[A-Za-z0-9._:-]{1,191}$" });
export const Invocation = Type.Object({ actor: Type.String({ pattern: "\\S" }) }, closed);
export type Invocation = Static<typeof Invocation>;
export const Empty = Type.Object({}, closed);
export const DiagnosticsLookup = Type.Object({ diagnosticsId: id }, closed);
const draft = {
  origin: Type.Object(
    {
      serverInstanceId: Type.String({ minLength: 1 }),
      serverStartedAt: Type.String({ minLength: 1 }),
    },
    closed
  ),
  canonicalConfig: mapConfigEnvelopeSchema,
};
const digest = Type.String({ pattern: "^[a-f0-9]{64}$" });
export const InstallationCheck = Type.Object(
  { recipe: Type.Optional(Type.String({ minLength: 1 })), configId: mapConfigIdSchema, digest },
  closed
);
export const InstallationObservation = Type.Object(
  {
    serverInstanceId: Type.String({ minLength: 1 }),
    serverStartedAt: Type.String({ minLength: 1 }),
    observedAt: Type.String({ minLength: 1 }),
    result: Type.Enum(["matches", "differs", "source-changed", "unavailable"] as const),
  },
  closed
);
export type InstallationCheck = Static<typeof InstallationCheck>;
export type InstallationObservation = Static<typeof InstallationObservation>;

const createDraft = { ...draft, intent: Type.Literal("create") };
const currentDraft = {
  ...draft,
  intent: Type.Literal("current"),
  startingCopy: Type.Object(
    {
      digest,
      mustExist: Type.Boolean(),
    },
    closed
  ),
};
const expected = Type.Union([Type.Object(createDraft, closed), Type.Object(currentDraft, closed)]);
export const SaveInput = Type.Union([
  Type.Object({ requestId: id, ...createDraft }, closed),
  Type.Object({ requestId: id, ...currentDraft }, closed),
]);
export type SaveInput = Static<typeof SaveInput>;
// ID-only reads support display. Send the original submission before adopting
// a recovered receipt as the baseline for an edited draft.
export const SaveLookup = Type.Object(
  {
    requestId: id,
    expected: Type.Optional(expected),
  },
  closed
);
export type SaveLookup = Static<typeof SaveLookup>;
export const RunInput = runAttempt;
export type RunInput = Static<typeof RunInput>;
export const RunCancellation = runCancellation;
export type RunCancellation = Static<typeof RunCancellation>;

const recoveryActions = Type.Array(
  Type.Union([
    Type.Literal("retry-status"),
    Type.Literal("edit-config"),
    Type.Literal("copy-diagnostics"),
    Type.Literal("inspect-deploy-output"),
    Type.Literal("check-dev-server"),
    Type.Literal("retry-run"),
    Type.Literal("retry-save-deploy"),
  ])
);
const shared = { requestId: id, recoveryActions };
const failures = [
  Type.Literal("request-validation"),
  Type.Literal("ownership"),
  Type.Literal("dependency-unavailable"),
  Type.Literal("deployment"),
  Type.Literal("cleanup"),
  Type.Literal("internal-defect"),
] as const;
const saveCategory = Type.Union([...failures, Type.Literal("save"), Type.Literal("config-exists")]);
export const Refusal = Type.Object(
  {
    requestId: id,
    beforeWrite: Type.Literal(true),
    safeFailureCategory: saveCategory,
    recoveryActions,
  },
  closed
);
export const SaveReceipt = Type.Union([
  Type.Object(
    {
      requestId: id,
      ok: Type.Literal(false),
      status: Type.Literal("uncertain"),
      phase: Type.Literal("unknown"),
      safeFailureCategory: Type.Literal("ownership"),
      recoveryActions: Type.Tuple([Type.Literal("retry-status")]),
    },
    closed
  ),
  Type.Object(
    {
      ...shared,
      ok: Type.Literal(true),
      status: Type.Literal("running"),
      phase: Type.Union([
        Type.Literal("queued"),
        Type.Literal("saving"),
        Type.Literal("deploying"),
      ]),
      saved: Type.Optional(Type.Boolean()),
      deployed: Type.Optional(Type.Boolean()),
    },
    closed
  ),
  Type.Object(
    {
      ...shared,
      ok: Type.Literal(true),
      status: Type.Literal("complete"),
      phase: Type.Literal("complete"),
      saved: Type.Literal(true),
      deployed: Type.Literal(true),
    },
    closed
  ),
  Type.Object(
    {
      ...shared,
      ok: Type.Literal(false),
      status: Type.Literal("failed"),
      phase: Type.Literal("failed"),
      saved: Type.Optional(Type.Boolean()),
      deployed: Type.Optional(Type.Boolean()),
      safeFailureCategory: Type.Union([saveCategory, Type.Literal("source-conflict")]),
    },
    closed
  ),
]);
export type SaveReceipt = Static<typeof SaveReceipt>;
// Missing fields on earlier receipts carry no evidence of execution or settlement.
const run = {
  ...shared,
  diagnosticsId: id,
  setupIssue: Type.Optional(setupIssue),
  preHostSetup: Type.Optional(preHostSetup),
  setupWrites: Type.Optional(Type.Enum(["none", "possible", "observed"] as const)),
  host: Type.Optional(
    Type.Enum(["withheld", "returned-true", "returned-false", "unknown"] as const)
  ),
};
const terminalRun = { ...run, settled: Type.Optional(Type.Literal(true)) };
const runCategory = Type.Union([
  ...failures,
  Type.Literal("artifact-generation"),
  Type.Literal("runtime-control"),
  Type.Literal("runtime-observation"),
  Type.Literal("attribution"),
  Type.Literal("operation-cancelled"),
]);
export const RunReceipt = Type.Union([
  Type.Object(
    {
      ...run,
      canCancel: Type.Optional(Type.Boolean()),
      status: Type.Literal("running"),
      phase: Type.Union([
        Type.Literal("admitting-config"),
        Type.Literal("generating-artifacts"),
        Type.Literal("deploying"),
        Type.Literal("starting-game"),
        Type.Literal("observing-runtime"),
      ]),
    },
    closed
  ),
  // Only a positive Host reply acknowledges dispatch. It cannot identify a loaded world.
  Type.Object(
    {
      ...terminalRun,
      status: Type.Literal("acknowledged"),
      phase: Type.Literal("acknowledged"),
      host: Type.Literal("returned-true"),
      recoveryActions: Type.Tuple([]),
    },
    closed
  ),
  Type.Object(
    {
      ...terminalRun,
      status: Type.Literal("cancelled"),
      phase: Type.Literal("cancelled"),
      safeFailureCategory: Type.Literal("operation-cancelled"),
    },
    closed
  ),
  Type.Object(
    {
      ...terminalRun,
      status: Type.Literal("failed"),
      phase: Type.Literal("failed"),
      safeFailureCategory: runCategory,
    },
    closed
  ),
  Type.Object(
    {
      ...terminalRun,
      recoveryActions: Type.Array(
        Type.Union([Type.Literal("copy-diagnostics"), Type.Literal("retry-status")])
      ),
      status: Type.Literal("uncertain"),
      phase: Type.Literal("uncertain"),
      safeFailureCategory: runCategory,
    },
    closed
  ),
]);
export type RunReceipt = Static<typeof RunReceipt>;
function registry<S extends TSchema>(schema: S) {
  return Type.Object(
    { active: Type.Union([schema, Type.Null()]), recent: Type.Array(schema) },
    closed
  );
}
export const Current = Type.Object(
  {
    ok: Type.Literal(true),
    serverInstanceId: Type.String(),
    serverStartedAt: Type.String(),
    observedAt: Type.String(),
    saveDeploy: registry(SaveReceipt),
    runInGame: registry(RunReceipt),
  },
  closed
);
export type Current = Static<typeof Current>;

export const Diagnostics = Type.Union([
  Type.Object(
    {
      ok: Type.Literal(true),
      diagnostics: Type.Object(
        {
          diagnosticsId: id,
          requestId: id,
          createdAt: Type.String(),
          updatedAt: Type.String(),
          sections: Type.Object(
            {
              operation: RunReceipt,
              dispatch: Type.Optional(
                Type.Union([
                  Type.Literal("sent"),
                  Type.Literal("refused"),
                  Type.Literal("indeterminate"),
                ])
              ),
            },
            closed
          ),
        },
        closed
      ),
    },
    closed
  ),
  Type.Object(
    {
      ok: Type.Literal(false),
      diagnosticsId: id,
      reason: Type.Union([Type.Literal("not-found"), Type.Literal("unavailable")]),
    },
    closed
  ),
]);
export type Diagnostics = Static<typeof Diagnostics>;
