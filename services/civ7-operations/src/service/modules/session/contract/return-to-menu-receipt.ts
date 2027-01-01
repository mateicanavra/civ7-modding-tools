import { standard } from "@habitat-ai/sdk/service/schema";
import { oc } from "@orpc/contract";
import { Type } from "typebox";
import { GameOutcome, ReturnToMenuRequest } from "../../../model/dto/index.js";
import { recordErrors } from "../../../model/errors/index.js";

export const returnToMenuReceipt = oc
  .errors(recordErrors)
  .input(standard(ReturnToMenuRequest))
  .output(standard(Type.Union([GameOutcome, Type.Null()])));
