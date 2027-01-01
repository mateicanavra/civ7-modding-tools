import { Id, LifecycleDispatch, RestartEvidence } from "@civ7/controller-wire/values";
import { standard } from "@habitat-ai/sdk/service/schema";
import { oc } from "@orpc/contract";
import { Type } from "typebox";
import { refusal } from "../model/dto/index.js";

const Input = Type.Object(
  { expectedBoot: Id, requestId: Id, expected: RestartEvidence },
  { additionalProperties: false }
);
const Output = Type.Object(
  { boot: Id, receipt: LifecycleDispatch },
  { additionalProperties: false }
);
export const restartSend = oc.input(standard(Input)).output(standard(Output)).errors(refusal);
