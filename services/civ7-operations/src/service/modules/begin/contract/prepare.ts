import { standard } from "@habitat-ai/sdk/service/schema";
import { oc } from "@orpc/contract";
import { Type } from "typebox";
import { BeginInput, BeginRequest } from "../../../model/dto/index.js";

export const prepare = oc
  .input(standard(BeginInput))
  .output(standard(Type.Union([BeginRequest, Type.Null()])));
