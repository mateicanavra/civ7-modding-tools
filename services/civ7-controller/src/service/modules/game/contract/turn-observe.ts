import { standard } from "@habitat-ai/sdk/service/schema";
import { oc } from "@orpc/contract";
import { refusal, Target, TurnRead } from "../model/dto/index.js";

export const turnObserve = oc.input(standard(Target)).output(standard(TurnRead)).errors(refusal);
