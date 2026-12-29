import { standard } from "@habitat-ai/sdk/service/schema";
import { oc } from "@orpc/contract";
import { refusal, TurnReceipt, TurnRequest } from "../model/dto/index.js";

export const turnSend = oc
  .input(standard(TurnRequest))
  .output(standard(TurnReceipt))
  .errors(refusal);
