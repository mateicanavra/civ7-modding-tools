import { standard } from "@habitat-ai/sdk/service/schema";
import { oc } from "@orpc/contract";
import { InstallationCheck, InstallationObservation } from "../../../model/dto/index.js";

export const checkInstallation = oc
  .input(standard(InstallationCheck))
  .output(standard(InstallationObservation));
