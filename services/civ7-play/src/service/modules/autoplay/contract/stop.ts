import { standard } from "@habitat-ai/sdk/service/schema";
import { oc } from "@orpc/contract";
import { Outcome, StopInput } from "../model/dto/index.js";

export const stop = oc.input(standard(StopInput)).output(standard(Outcome));
