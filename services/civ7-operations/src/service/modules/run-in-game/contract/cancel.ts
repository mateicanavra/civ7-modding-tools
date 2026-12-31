import { standard } from "@habitat-ai/sdk/service/schema";
import { oc } from "@orpc/contract";
import { RunCancellation, RunReceipt } from "../../../model/dto/index.js";

import { lookupErrors } from "../../../model/errors/index.js";
export const cancel = oc
  .errors(lookupErrors)
  .input(standard(RunCancellation))
  .output(standard(RunReceipt));
