import { standard } from "@habitat-ai/sdk/service/schema";
import { oc } from "@orpc/contract";
import { Outcome, StatusInput } from "../model/dto/index.js";

export const status = oc.input(standard(StatusInput)).output(standard(Outcome));
