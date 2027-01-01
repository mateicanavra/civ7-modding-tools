import { standard } from "@habitat-ai/sdk/service/schema";
import { oc } from "@orpc/contract";
import { GameOutcome, ReturnToMenuRequest } from "../../../model/dto/index.js";
import { recordErrors } from "../../../model/errors/index.js";

export const sendReturnToMenu = oc
  .errors(recordErrors)
  .input(standard(ReturnToMenuRequest))
  .output(standard(GameOutcome));
