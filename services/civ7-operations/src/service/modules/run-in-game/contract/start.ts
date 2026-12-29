import { standard } from "@habitat-ai/sdk/service/schema";
import { oc } from "@orpc/contract";
import { RunInput, RunReceipt } from "../../../model/dto/index.js";
import { admissionErrors } from "../../../model/errors/index.js";
export const start = oc
  .errors(admissionErrors)
  .input(standard(RunInput))
  .output(standard(RunReceipt));
