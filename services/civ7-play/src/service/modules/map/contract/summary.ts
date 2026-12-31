import { standard } from "@habitat-ai/sdk/service/schema";
import { oc } from "@orpc/contract";
import { SummaryInput, SummaryOutcome } from "../model/dto/index.js";

export const summary = oc.input(standard(SummaryInput)).output(standard(SummaryOutcome));
