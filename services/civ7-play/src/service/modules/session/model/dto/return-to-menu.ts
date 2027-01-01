import { ReturnToMenuEvidence } from "@civ7/controller-wire";
import { type Static, Type } from "typebox";
import { RequestId } from "../../../../model/dto/index.js";

export const ReturnToMenuInput = Type.Object(
  { requestId: RequestId, expectedTurn: ReturnToMenuEvidence.properties.turn },
  { additionalProperties: false }
);
export type ReturnToMenuInput = Static<typeof ReturnToMenuInput>;
