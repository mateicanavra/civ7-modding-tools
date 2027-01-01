import { standard } from "@habitat-ai/sdk/service/schema";
import { oc } from "@orpc/contract";
import { RestartOutcome, RestartRequest } from "../../../model/dto/index.js";
import { recordErrors } from "../../../model/errors/index.js";

export const send = oc
  .errors(recordErrors)
  .input(standard(RestartRequest))
  .output(standard(RestartOutcome));
