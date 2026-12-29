import { standard } from "@habitat-ai/sdk/service/schema";
import { oc } from "@orpc/contract";
import { GridOutcome, MapInput } from "../model/dto/index.js";

export const grid = oc.input(standard(MapInput)).output(standard(GridOutcome));
