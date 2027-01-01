import { ReturnToMenuEvidence } from "@civ7/controller-wire";
import { type Static, Type } from "typebox";
import { RequestId } from "../../../../model/dto/index.js";

export const Input = Type.Object(
  { requestId: RequestId, expectedTurn: ReturnToMenuEvidence.properties.turn },
  { additionalProperties: false }
);
export type Input = Static<typeof Input>;
