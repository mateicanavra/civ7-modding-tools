import { Id, UnitEvidence, UnitQuery } from "@civ7/controller-wire/values";
import { standard } from "@habitat-ai/sdk/service/schema";
import { oc } from "@orpc/contract";
import { Type } from "typebox";
import { refusal } from "../model/dto/index.js";

const Input = Type.Object({ expectedBoot: Id, query: UnitQuery }, { additionalProperties: false });
const Output = Type.Object({ boot: Id, evidence: UnitEvidence }, { additionalProperties: false });
export const unitReady = oc.input(standard(Input)).output(standard(Output)).errors(refusal);
