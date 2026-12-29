import { standard } from "@habitat-ai/sdk/service/schema";
import { oc } from "@orpc/contract";
import { Outcome, RequestInput } from "../model/dto/index.js";

export const request = oc.input(standard(RequestInput)).output(standard(Outcome));
