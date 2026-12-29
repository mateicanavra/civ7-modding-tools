import { standard } from "@habitat-ai/sdk/service/schema";
import { oc } from "@orpc/contract";
import { Outcome, SettingsInput } from "../model/dto/index.js";

export const configure = oc.input(standard(SettingsInput)).output(standard(Outcome));
