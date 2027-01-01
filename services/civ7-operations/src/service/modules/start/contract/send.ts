import { standard } from "@habitat-ai/sdk/service/schema";
import { oc } from "@orpc/contract";
import { InstalledStartOutcome, StartRequest } from "../../../model/dto/index.js";
import { recordErrors } from "../../../model/errors/index.js";

export const send = oc
  .errors(recordErrors)
  .input(standard(StartRequest))
  .output(standard(InstalledStartOutcome));
