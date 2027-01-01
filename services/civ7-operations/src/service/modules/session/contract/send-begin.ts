import { standard } from "@habitat-ai/sdk/service/schema";
import { oc } from "@orpc/contract";
import { BeginRequest, GameOutcome } from "../../../model/dto/index.js";
import { recordErrors } from "../../../model/errors/index.js";

export const sendBegin = oc
  .errors(recordErrors)
  .input(standard(BeginRequest))
  .output(standard(GameOutcome));
