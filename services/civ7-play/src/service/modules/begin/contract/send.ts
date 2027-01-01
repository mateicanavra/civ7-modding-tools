import { standard } from "@habitat-ai/sdk/service/schema";
import { oc } from "@orpc/contract";
import { DispatchInput, DispatchOutcome } from "../../../model/dto/index.js";

export const send = oc.input(standard(DispatchInput)).output(standard(DispatchOutcome));
