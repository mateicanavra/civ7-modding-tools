import {
  AutoplayDispatch,
  AutoplayEvidence,
  AutoplayOptions,
  Id,
  TurnDispatch,
  TurnEvidence,
} from "@civ7/controller-wire/values";
import { standard } from "@habitat-ai/sdk/service/schema";
import { Type } from "typebox";

const closed = { additionalProperties: false };
export const Target = Type.Object({ expectedBoot: Id }, closed);
export const TurnRequest = Type.Object({ expectedBoot: Id, expected: TurnEvidence }, closed);
export const AutoplayRequest = Type.Object(
  { expectedBoot: Id, expected: AutoplayEvidence, options: AutoplayOptions },
  closed
);
export const TurnRead = Type.Object({ boot: Id, evidence: TurnEvidence }, closed);
export const AutoplayRead = Type.Object({ boot: Id, evidence: AutoplayEvidence }, closed);

export const TurnReceipt = Type.Object({ boot: Id, receipt: TurnDispatch }, closed);
export const AutoplayReceipt = Type.Object({ boot: Id, receipt: AutoplayDispatch }, closed);
export const refusal = {
  WRONG_DOCUMENT: {},
  REPLACED: { data: standard(Type.Object({ actualBoot: Id }, closed)) },
  UNAVAILABLE: {},
  CHANGED: {},
  BLOCKED: {},
};
