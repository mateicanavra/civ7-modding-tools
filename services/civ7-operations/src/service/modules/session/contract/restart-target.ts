import { standard } from "@habitat-ai/sdk/service/schema";
import { oc } from "@orpc/contract";
import { Type } from "typebox";
import { Empty, GameTarget } from "../../../model/dto/index.js";

export const restartTarget = oc
  .input(standard(Empty))
  .output(standard(Type.Union([GameTarget, Type.Null()])));
