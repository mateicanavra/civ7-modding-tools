import { Id, ReturnToMenuEvidence } from "@civ7/controller-wire/values";
import { standard } from "@habitat-ai/sdk/service/schema";
import { oc } from "@orpc/contract";
import { Type } from "typebox";
import { refusal } from "../model/dto/index.js";

const Input = Type.Object({ expectedBoot: Id }, { additionalProperties: false });
const Output = Type.Object(
  { boot: Id, evidence: ReturnToMenuEvidence },
  { additionalProperties: false }
);
export const returnToMenuObserve = oc
  .input(standard(Input))
  .output(standard(Output))
  .errors(refusal);
