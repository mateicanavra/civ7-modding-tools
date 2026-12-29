import { standard } from "@habitat-ai/sdk/service/schema";
import { oc } from "@orpc/contract";
import { SaveLookup, SaveReceipt } from "../../../model/dto/index.js";

import { lookupErrors } from "../../../model/errors/index.js";
export const status = oc
  .errors(lookupErrors)
  .input(standard(SaveLookup))
  .output(standard(SaveReceipt));
