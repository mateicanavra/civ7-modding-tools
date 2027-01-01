import { type Static, Type } from "typebox";
import { OutcomeFields, RequestId } from "../../../../model/dto/index.js";

const closed = { additionalProperties: false };
export const DispatchInput = Type.Object({ requestId: RequestId }, closed);
export const DispatchOutcome = Type.Object(
  {
    requestId: RequestId,
    dispatch: OutcomeFields.dispatch,
    reason: Type.String({ minLength: 1, maxLength: 128 }),
  },
  closed
);

export type DispatchInput = Static<typeof DispatchInput>;
export type DispatchOutcome = Static<typeof DispatchOutcome>;
