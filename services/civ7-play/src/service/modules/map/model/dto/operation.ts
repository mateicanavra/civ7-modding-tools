import { MapGridEvidence, VisibilityBounds, VisibilityEvidence } from "@civ7/controller-wire";
import { type Static, Type } from "typebox";
import { RequestId, reading, Target } from "../../../../model/dto/index.js";

export const MapInput = Type.Object(
  { requestId: RequestId, bounds: VisibilityBounds },
  { additionalProperties: false }
);
export const VisibilityOutcome = reading(
  Type.Object({ target: Target, ...VisibilityEvidence.properties }, { additionalProperties: false })
);

export const GridOutcome = reading(
  Type.Object({ target: Target, ...MapGridEvidence.properties }, { additionalProperties: false })
);

export type MapInput = Static<typeof MapInput>;
