import { standard } from "@habitat-ai/sdk/service/schema";
import { oc } from "@orpc/contract";
import { Type } from "typebox";
import { Empty, RestartTarget } from "../../../model/dto/index.js";

export const target = oc
  .input(standard(Empty))
  .output(standard(Type.Union([RestartTarget, Type.Null()])));
