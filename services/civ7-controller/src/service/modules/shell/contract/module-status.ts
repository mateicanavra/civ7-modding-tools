import { Id, ModuleStatusEvidence, ModuleStatusQuery } from "@civ7/controller-wire/values";
import { standard } from "@habitat-ai/sdk/service/schema";
import { oc } from "@orpc/contract";
import { Type } from "typebox";

const closed = { additionalProperties: false };

export const moduleStatus = oc
  .input(standard(Type.Object({ expectedBoot: Id, query: ModuleStatusQuery }, closed)))
  .output(standard(Type.Object({ boot: Id, evidence: ModuleStatusEvidence }, closed)))
  .errors({
    WRONG_DOCUMENT: {},
    REPLACED: { data: standard(Type.Object({ actualBoot: Id }, closed)) },
    UNAVAILABLE: {},
  });
