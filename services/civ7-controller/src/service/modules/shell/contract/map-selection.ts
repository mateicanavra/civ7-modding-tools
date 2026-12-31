import {
  Id,
  MapEligibilityEvidence,
  MapEligibilityQuery,
  MapSelectionEvidence,
} from "@civ7/controller-wire/values";
import { standard } from "@habitat-ai/sdk/service/schema";
import { oc } from "@orpc/contract";
import { Type } from "typebox";

const closed = { additionalProperties: false };
const Input = Type.Object({ expectedBoot: Id }, closed);
const Output = Type.Object({ boot: Id, evidence: MapSelectionEvidence }, closed);

const errors = {
  WRONG_DOCUMENT: {},
  REPLACED: { data: standard(Type.Object({ actualBoot: Id }, closed)) },
  UNAVAILABLE: {},
};
export const mapSelection = oc.input(standard(Input)).output(standard(Output)).errors(errors);
export const mapEligibility = oc
  .input(standard(Type.Object({ expectedBoot: Id, query: MapEligibilityQuery }, closed)))
  .output(standard(Type.Object({ boot: Id, evidence: MapEligibilityEvidence }, closed)))
  .errors(errors);
