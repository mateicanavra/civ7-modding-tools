import { CityEvidence, CityQuery, Id } from "@civ7/controller-wire/values";
import { standard } from "@habitat-ai/sdk/service/schema";
import { oc } from "@orpc/contract";
import { Type } from "typebox";
import { refusal } from "../model/dto/index.js";

const Input = Type.Object({ expectedBoot: Id, query: CityQuery }, { additionalProperties: false });
const Output = Type.Object({ boot: Id, evidence: CityEvidence }, { additionalProperties: false });
export const cityReady = oc.input(standard(Input)).output(standard(Output)).errors(refusal);
