import { standard } from "@habitat-ai/sdk/service/schema";
import { oc } from "@orpc/contract";
import { StartLookup, StartReceipt } from "../../../model/dto/index.js";
import { recordErrors } from "../../../model/errors/index.js";
export const startReceipt = oc
  .errors(recordErrors)
  .input(standard(StartLookup))
  .output(standard(StartReceipt));
