import { standard } from "@habitat-ai/sdk/service/schema";
import { oc } from "@orpc/contract";
import { Type } from "typebox";
import { BeginRequest, GameOutcome } from "../../../model/dto/index.js";
import { recordErrors } from "../../../model/errors/index.js";

export const beginReceipt = oc
  .errors(recordErrors)
  .input(standard(BeginRequest))
  .output(standard(Type.Union([GameOutcome, Type.Null()])));
