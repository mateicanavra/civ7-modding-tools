import { standard } from "@habitat-ai/sdk/service/schema";
import { oc } from "@orpc/contract";
import { Type } from "typebox";
import { GameActionInput, ReturnToMenuRequest } from "../../../model/dto/index.js";

export const prepareReturnToMenu = oc
  .input(standard(GameActionInput))
  .output(standard(Type.Union([ReturnToMenuRequest, Type.Null()])));
