import { closed, Id, ShellSessionEvidence } from "@civ7/controller-wire/values";
import { standard } from "@habitat-ai/sdk/service/schema";
import { oc } from "@orpc/contract";
import { Type } from "typebox";

export const sessionObserve = oc
  .input(standard(Type.Object({ expectedBoot: Id }, closed)))
  .output(standard(Type.Object({ boot: Id, evidence: ShellSessionEvidence }, closed)))
  .errors({
    WRONG_DOCUMENT: {},
    REPLACED: { data: standard(Type.Object({ actualBoot: Id }, closed)) },
    UNAVAILABLE: {},
  });
