import { standard } from "@habitat-ai/sdk/service/schema";
import { oc } from "@orpc/contract";
import { Type } from "typebox";
import { InstalledStartOutcome, StartRequest } from "../../../model/dto/index.js";
import { recordErrors } from "../../../model/errors/index.js";

export const receipt = oc
  .errors(recordErrors)
  .input(standard(StartRequest))
  .output(standard(Type.Union([InstalledStartOutcome, Type.Null()])));
