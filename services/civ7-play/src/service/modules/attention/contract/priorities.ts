import { standard } from "@habitat-ai/sdk/service/schema";
import { oc } from "@orpc/contract";
import { Priorities, PrioritiesInput, reading } from "../../../model/dto/index.js";

const Outcome = reading(Priorities);
export const priorities = oc.input(standard(PrioritiesInput)).output(standard(Outcome));
