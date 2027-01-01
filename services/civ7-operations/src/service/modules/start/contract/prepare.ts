import { standard } from "@habitat-ai/sdk/service/schema";
import { oc } from "@orpc/contract";
import { Type } from "typebox";
import { InstalledStartInput, StartRefusal, StartRequest } from "../../../model/dto/index.js";

export const prepare = oc
  .input(standard(InstalledStartInput))
  .output(standard(Type.Union([StartRequest, StartRefusal, Type.Null()])));
