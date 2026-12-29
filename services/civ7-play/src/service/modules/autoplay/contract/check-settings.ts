import { standard } from "@habitat-ai/sdk/service/schema";
import { oc } from "@orpc/contract";
import { CheckSettingsInput, CheckSettingsOutcome } from "../model/dto/index.js";

export const checkSettings = oc
  .input(standard(CheckSettingsInput))
  .output(standard(CheckSettingsOutcome));
