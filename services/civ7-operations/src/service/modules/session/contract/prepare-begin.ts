import { standard } from "@habitat-ai/sdk/service/schema";
import { oc } from "@orpc/contract";
import { Type } from "typebox";
import { BeginRequest, GameActionInput } from "../../../model/dto/index.js";

export const prepareBegin = oc
  .input(standard(GameActionInput))
  .output(standard(Type.Union([BeginRequest, Type.Null()])));
