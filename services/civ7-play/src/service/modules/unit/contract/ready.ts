import { standard } from "@habitat-ai/sdk/service/schema";
import { oc } from "@orpc/contract";
import { reading, Unit, UnitInput } from "../../../model/dto/index.js";

const Outcome = reading(Unit);
export const ready = oc.input(standard(UnitInput)).output(standard(Outcome));
