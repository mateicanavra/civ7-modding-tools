import { mapConfigEnvelopeSchema, mapConfigIdSchema } from "@civ7/mapgen-config";
import {
  preHostSetup,
  runAttempt,
  runCancellation,
  setupIssue,
} from "@civ7/studio-run-workspace/launch-envelope";
import { standard } from "@habitat-ai/sdk/service/schema";
import { oc } from "@orpc/contract";
import { type TSchema, Type } from "typebox";

const closed = { additionalProperties: false } as const;
const id = Type.String({ pattern: "^(?!\\.{1,2}$)[A-Za-z0-9._:-]{1,191}$" });

// The editor freezes the verified hello/current identity before sending the draft.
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
const installationCheck = Type.Object(
  { recipe: Type.Optional(Type.String({ minLength: 1 })), configId: mapConfigIdSchema, digest },
  closed
);
const installationObservation = Type.Object(
  {
    serverInstanceId: Type.String({ minLength: 1 }),
    serverStartedAt: Type.String({ minLength: 1 }),
    observedAt: Type.String({ minLength: 1 }),
    result: Type.Enum(["matches", "differs", "source-changed", "unavailable"] as const),
  },
  closed
);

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
const saveInput = Type.Union([
  Type.Object({ requestId: id, ...createDraft }, closed),
  Type.Object({ requestId: id, ...currentDraft }, closed),
]);

const recoveryActions = Type.Array(
  Type.Enum([
    "retry-status",
    "edit-config",
    "copy-diagnostics",
    "inspect-deploy-output",
    "check-dev-server",
    "retry-run",
    "retry-save-deploy",
  ] as const)
);
const failures = [
  "request-validation",
  "ownership",
  "dependency-unavailable",
  "deployment",
  "cleanup",
  "internal-defect",
] as const;
const saveFailure = Type.Enum([...failures, "save", "config-exists"] as const);
const runFailure = Type.Enum([
  ...failures,
  "artifact-generation",
  "runtime-control",
  "runtime-observation",
  "attribution",
  "operation-cancelled",
] as const);

// Only a declared refusal can tell a caller that no write began.
const refusal = standard(
  Type.Object(
    {
      requestId: id,
      beforeWrite: Type.Literal(true),
      safeFailureCategory: saveFailure,
      recoveryActions,
    },
    closed
  )
);
const start = oc.errors({
  BAD_REQUEST: { status: 400, data: refusal },
  CONFLICT: { status: 409, data: refusal },
  SERVICE_UNAVAILABLE: { status: 503, data: refusal },
});
const recordErrors = {
  INTERNAL_SERVER_ERROR: { status: 500, message: "Operation records are unavailable." },
} as const;
export const recordRead = oc.errors(recordErrors);
const byId = recordRead.errors({
  NOT_FOUND: { status: 404, message: "Operation receipt not found." },
  GONE: { status: 410, message: "Operation receipt expired." },
});

const save = { requestId: id, recoveryActions };
const progress = { saved: Type.Optional(Type.Boolean()), deployed: Type.Optional(Type.Boolean()) };
const saveReceipt = Type.Union([
  Type.Object(
    {
      ...save,
      ...progress,
      ok: Type.Literal(true),
      status: Type.Literal("running"),
      phase: Type.Enum(["queued", "saving", "deploying"] as const),
    },
    closed
  ),
  Type.Object(
    {
      ...save,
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
      ...save,
      ...progress,
      ok: Type.Literal(false),
      status: Type.Literal("failed"),
      phase: Type.Literal("failed"),
      safeFailureCategory: Type.Union([saveFailure, Type.Literal("source-conflict")]),
    },
    closed
  ),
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
]);

// Missing fields on earlier receipts carry no evidence of execution or settlement.
const run = {
  requestId: id,
  diagnosticsId: id,
  recoveryActions,
  setupIssue: Type.Optional(setupIssue),
  preHostSetup: Type.Optional(preHostSetup),
  setupWrites: Type.Optional(Type.Enum(["none", "possible", "observed"] as const)),
  host: Type.Optional(
    Type.Enum(["withheld", "returned-true", "returned-false", "unknown"] as const)
  ),
};
const terminalRun = { ...run, settled: Type.Optional(Type.Literal(true)) };
const runReceipt = Type.Union([
  Type.Object(
    {
      ...run,
      canCancel: Type.Optional(Type.Boolean()),
      status: Type.Literal("running"),
      phase: Type.Enum([
        "admitting-config",
        "generating-artifacts",
        "deploying",
        "starting-game",
        "observing-runtime",
      ] as const),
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
      safeFailureCategory: runFailure,
    },
    closed
  ),
  Type.Object(
    {
      ...terminalRun,
      status: Type.Literal("uncertain"),
      phase: Type.Literal("uncertain"),
      safeFailureCategory: runFailure,
      recoveryActions: Type.Array(Type.Enum(["copy-diagnostics", "retry-status"] as const)),
    },
    closed
  ),
]);

// Keep paths, manifests and raw runtime observations out of downloadable diagnostics.
const sections = Type.Object(
  {
    operation: runReceipt,
    dispatch: Type.Optional(Type.Enum(["sent", "refused", "indeterminate"] as const)),
  },
  closed
);
const diagnostics = Type.Object(
  {
    diagnosticsId: id,
    requestId: id,
    createdAt: Type.String(),
    updatedAt: Type.String(),
    sections,
  },
  closed
);
const report = Type.Union([
  Type.Object({ ok: Type.Literal(true), diagnostics }, closed),
  Type.Object(
    {
      ok: Type.Literal(false),
      diagnosticsId: id,
      reason: Type.Enum(["not-found", "unavailable"] as const),
    },
    closed
  ),
]);

function activity<S extends TSchema>(receipt: S) {
  return Type.Object(
    { active: Type.Union([receipt, Type.Null()]), recent: Type.Array(receipt) },
    closed
  );
}
const current = Type.Object(
  {
    ok: Type.Literal(true),
    serverInstanceId: Type.String(),
    serverStartedAt: Type.String(),
    observedAt: Type.String(),
    saveDeploy: activity(saveReceipt),
    runInGame: activity(runReceipt),
  },
  closed
);

const saveResult = standard(saveReceipt);
const runResult = standard(runReceipt);
const attempt = standard(runAttempt);
export const saveDeploy = {
  checkInstallation: oc
    .input(standard(installationCheck))
    .output(standard(installationObservation)),
  start: start.input(standard(saveInput)).output(saveResult),
  status: byId
    .input(
      standard(
        Type.Object(
          {
            requestId: id,
            expected: Type.Optional(expected),
          },
          closed
        )
      )
    )
    .output(saveResult),
};
export const runInGame = {
  start: start.errors(recordErrors).input(attempt).output(runResult),
  status: byId.input(attempt).output(runResult),
  cancel: byId.input(standard(runCancellation)).output(runResult),
  diagnostics: oc
    .input(standard(Type.Object({ diagnosticsId: id }, closed)))
    .output(standard(report)),
};
export const operations = {
  current: recordRead.input(standard(Type.Object({}, closed))).output(standard(current)),
};
