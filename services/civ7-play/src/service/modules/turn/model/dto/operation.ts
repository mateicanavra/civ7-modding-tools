import { TurnEvidence as Snapshot } from "@civ7/controller-wire";
import { type Static, Type } from "typebox";
import { OutcomeFields, RequestId, Turn } from "../../../../model/dto/index.js";

export const CheckInput = Type.Object({ requestId: RequestId }, { additionalProperties: false });
export const RequestInput = Type.Object(
  {
    requestId: RequestId,
    expectedTurn: Type.Optional(Turn),
  },
  { additionalProperties: false }
);

export { Snapshot };

export const Outcome = Type.Object(
  {
    ...OutcomeFields,
    available: Type.Boolean(),
    before: Type.Optional(Snapshot),
    after: Type.Optional(Snapshot),
  },
  { additionalProperties: false }
);

export type CheckInput = Static<typeof CheckInput>;
export type RequestInput = Static<typeof RequestInput>;
export type Outcome = Static<typeof Outcome>;
