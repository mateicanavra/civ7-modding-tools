import { standard } from "@habitat-ai/sdk/service/schema";
import { oc } from "@orpc/contract";
import { AutoplayOutcome, StopInput } from "../../../model/dto/index.js";
import { recordErrors } from "../../../model/errors/index.js";

export const stop = oc
  .errors(recordErrors)
  .input(standard(StopInput))
  .output(standard(AutoplayOutcome));
