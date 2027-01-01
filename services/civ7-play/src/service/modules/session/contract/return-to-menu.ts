import { standard } from "@habitat-ai/sdk/service/schema";
import { oc } from "@orpc/contract";
import { DispatchOutcome, ReturnToMenuInput } from "../model/dto/index.js";

export const returnToMenu = oc.input(standard(ReturnToMenuInput)).output(standard(DispatchOutcome));
