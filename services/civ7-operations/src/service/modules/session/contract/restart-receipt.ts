import { standard } from "@habitat-ai/sdk/service/schema";
import { oc } from "@orpc/contract";
import { Type } from "typebox";
import { GameOutcome, RestartRequest } from "../../../model/dto/index.js";
import { recordErrors } from "../../../model/errors/index.js";

export const restartReceipt = oc
  .errors(recordErrors)
  .input(standard(RestartRequest))
  .output(standard(Type.Union([GameOutcome, Type.Null()])));
