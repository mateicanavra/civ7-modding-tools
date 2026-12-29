import { standard } from "@habitat-ai/sdk/service/schema";
import { oc } from "@orpc/contract";
import { AutoplayOutcome, ConfigureInput } from "../../../model/dto/index.js";
import { recordErrors } from "../../../model/errors/index.js";

export const configure = oc
  .errors(recordErrors)
  .input(standard(ConfigureInput))
  .output(standard(AutoplayOutcome));
