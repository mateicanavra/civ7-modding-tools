import { standard } from "@habitat-ai/sdk/service/schema";
import { oc } from "@orpc/contract";
import { DispatchOutcome } from "../../../model/dto/index.js";
import { Input } from "../model/dto/index.js";

export const send = oc.input(standard(Input)).output(standard(DispatchOutcome));
