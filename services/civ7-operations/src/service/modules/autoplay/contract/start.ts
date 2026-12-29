import { standard } from "@habitat-ai/sdk/service/schema";
import { oc } from "@orpc/contract";
import { StartInput, StartOutcome } from "../../../model/dto/index.js";
import { recordErrors } from "../../../model/errors/index.js";

export const start = oc
  .errors(recordErrors)
  .input(standard(StartInput))
  .output(standard(StartOutcome));
