import { standard } from "@habitat-ai/sdk/service/schema";
import { oc } from "@orpc/contract";
import { MapInput, VisibilityOutcome } from "../model/dto/index.js";

export const visibility = oc.input(standard(MapInput)).output(standard(VisibilityOutcome));
