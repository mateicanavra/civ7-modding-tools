import { standard } from "@habitat-ai/sdk/service/schema";
import { oc } from "@orpc/contract";
import { SaveInput, SaveReceipt } from "../../../model/dto/index.js";
import { admissionErrors } from "../../../model/errors/index.js";
export const start = oc
  .errors(admissionErrors)
  .input(standard(SaveInput))
  .output(standard(SaveReceipt));
