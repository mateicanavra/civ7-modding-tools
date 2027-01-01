import {
  closed,
  HostReceipt,
  Id,
  NamedSetup,
  NamedSetupChange,
  NamedSetupCheck,
  NamedSetupEvidence,
  SetupChange,
  SetupEvidence,
  SetupIssue,
  SetupReceipt,
  StudioSetup,
} from "@civ7/controller-wire/values";
import { standard } from "@habitat-ai/sdk/service/schema";
import { oc } from "@orpc/contract";
import { Type } from "typebox";

const errors = {
  WRONG_DOCUMENT: {},
  REPLACED: { data: standard(Type.Object({ actualBoot: Id }, closed)) },
  UNAVAILABLE: {},
};
const change = standard(
  Type.Object({ expectedBoot: Id, requestId: Id, ...SetupChange.properties }, closed)
);
export const setupInspect = oc
  .input(standard(Type.Object({ expectedBoot: Id, requestId: Id, setup: StudioSetup }, closed)))
  .output(standard(Type.Object({ boot: Id, evidence: SetupEvidence }, closed)))
  .errors({ ...errors, UNAVAILABLE: { data: standard(SetupIssue) } });
export const setupApply = oc
  .input(change)
  .output(standard(Type.Object({ boot: Id, receipt: SetupReceipt }, closed)))
  .errors(errors);
export const hostStart = oc
  .input(change)
  .output(standard(Type.Object({ boot: Id, receipt: HostReceipt }, closed)))
  .errors(errors);
const namedChange = standard(
  Type.Object({ expectedBoot: Id, requestId: Id, ...NamedSetupChange.properties }, closed)
);
export const namedInspect = oc
  .input(standard(Type.Object({ expectedBoot: Id, setup: NamedSetup }, closed)))
  .output(standard(Type.Object({ boot: Id, evidence: NamedSetupEvidence }, closed)))
  .errors({
    ...errors,
    UNAVAILABLE: { data: standard(Type.Object({ check: NamedSetupCheck }, closed)) },
  });
export const namedApply = oc
  .input(namedChange)
  .output(standard(Type.Object({ boot: Id, receipt: SetupReceipt }, closed)))
  .errors(errors);
export const namedHost = oc
  .input(namedChange)
  .output(standard(Type.Object({ boot: Id, receipt: HostReceipt }, closed)))
  .errors(errors);
