import { standard } from "@habitat-ai/sdk/service/schema";
import { oc } from "@orpc/contract";
import { AutoplayRead, refusal, Target } from "../model/dto/index.js";

export const autoplayObserve = oc
  .input(standard(Target))
  .output(standard(AutoplayRead))
  .errors(refusal);
