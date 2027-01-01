import { standard } from "@habitat-ai/sdk/service/schema";
import { oc } from "@orpc/contract";
import { Type } from "typebox";
import { ExitRequest, GameActionInput } from "../../../model/dto/index.js";

export const prepare = oc
  .input(standard(GameActionInput))
  .output(standard(Type.Union([ExitRequest, Type.Null()])));
