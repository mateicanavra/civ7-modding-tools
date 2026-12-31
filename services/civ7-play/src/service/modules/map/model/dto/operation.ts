import {
  MapGridEvidence,
  MapSummaryEvidence,
  VisibilityBounds,
  VisibilityEvidence,
} from "@civ7/controller-wire";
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

export const SummaryInput = Type.Object({ requestId: RequestId }, { additionalProperties: false });
export const SummaryOutcome = reading(
  Type.Object({ target: Target, ...MapSummaryEvidence.properties }, { additionalProperties: false })
);

export type SummaryInput = Static<typeof SummaryInput>;
export type MapInput = Static<typeof MapInput>;
