import { standard } from "@habitat-ai/sdk/service/schema";
import { oc } from "@orpc/contract";
import { PreviewPathInput, PreviewPathOutcome } from "../model/dto/index.js";

export const previewPath = oc
  .input(standard(PreviewPathInput))
  .output(standard(PreviewPathOutcome));
