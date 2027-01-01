import { standard } from "@habitat-ai/sdk/service/schema";
import { oc } from "@orpc/contract";
import { Type } from "typebox";
import { RestartOutcome, RestartRequest } from "../../../model/dto/index.js";
import { recordErrors } from "../../../model/errors/index.js";

export const receipt = oc
  .errors(recordErrors)
  .input(standard(RestartRequest))
  .output(standard(Type.Union([RestartOutcome, Type.Null()])));
