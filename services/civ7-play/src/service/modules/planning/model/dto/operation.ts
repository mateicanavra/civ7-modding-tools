import { UnitPathEvidence, UnitPathQuery } from "@civ7/controller-wire";
import { type Static, Type } from "typebox";
import { RequestId, reading, Target } from "../../../../model/dto/index.js";

const { unitId, destination } = UnitPathQuery.properties;
export const PreviewPathInput = Type.Object(
  { requestId: RequestId, unitId, destination },
  { additionalProperties: false }
);
export const PreviewPathOutcome = reading(
  Type.Object({ target: Target, ...UnitPathEvidence.properties }, { additionalProperties: false })
);

export type PreviewPathInput = Static<typeof PreviewPathInput>;
