import {
  closed,
  HostReceipt,
  Id,
  SetupChange,
  SetupEvidence,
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
  .input(standard(Type.Object({ expectedBoot: Id, setup: StudioSetup }, closed)))
  .output(standard(Type.Object({ boot: Id, evidence: SetupEvidence }, closed)))
  .errors(errors);
export const setupApply = oc
  .input(change)
  .output(standard(Type.Object({ boot: Id, receipt: SetupReceipt }, closed)))
  .errors(errors);
export const hostStart = oc
  .input(change)
  .output(standard(Type.Object({ boot: Id, receipt: HostReceipt }, closed)))
  .errors(errors);
