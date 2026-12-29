import { standard } from "@habitat-ai/sdk/service/schema";
import { oc } from "@orpc/contract";
import { CheckInput, Outcome } from "../model/dto/index.js";

export const check = oc.input(standard(CheckInput)).output(standard(Outcome));
