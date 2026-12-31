import { standard } from "@habitat-ai/sdk/service/schema";
import { oc } from "@orpc/contract";
import { RunInput, RunReceipt } from "../../../model/dto/index.js";
import { admissionErrors, recordErrors } from "../../../model/errors/index.js";
export const start = oc
  .errors({ ...admissionErrors, ...recordErrors })
  .input(standard(RunInput))
  .output(standard(RunReceipt));
