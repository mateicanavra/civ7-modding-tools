import { standard } from "@habitat-ai/sdk/service/schema";
import { oc } from "@orpc/contract";
import { City, CityInput, reading } from "../../../model/dto/index.js";

const Outcome = reading(City);
export const ready = oc.input(standard(CityInput)).output(standard(Outcome));
