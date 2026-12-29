import { Id, MapSelectionEvidence } from "@civ7/controller-wire/values";
import { standard } from "@habitat-ai/sdk/service/schema";
import { oc } from "@orpc/contract";
import { Type } from "typebox";

const closed = { additionalProperties: false };
const Input = Type.Object({ expectedBoot: Id }, closed);
const Output = Type.Object({ boot: Id, evidence: MapSelectionEvidence }, closed);

export const mapSelection = oc
  .input(standard(Input))
  .output(standard(Output))
  .errors({
    WRONG_DOCUMENT: {},
    REPLACED: { data: standard(Type.Object({ actualBoot: Id }, closed)) },
    UNAVAILABLE: {},
  });
