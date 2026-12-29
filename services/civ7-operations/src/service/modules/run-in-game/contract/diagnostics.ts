import { standard } from "@habitat-ai/sdk/service/schema";
import { oc } from "@orpc/contract";
import { Diagnostics, DiagnosticsLookup } from "../../../model/dto/index.js";

export const diagnostics = oc.input(standard(DiagnosticsLookup)).output(standard(Diagnostics));
