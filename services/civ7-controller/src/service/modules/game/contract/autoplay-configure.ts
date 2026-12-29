import { standard } from "@habitat-ai/sdk/service/schema";
import { oc } from "@orpc/contract";
import { AutoplayReceipt, AutoplayRequest, refusal } from "../model/dto/index.js";

export const autoplayConfigure = oc
  .input(standard(AutoplayRequest))
  .output(standard(AutoplayReceipt))
  .errors(refusal);
