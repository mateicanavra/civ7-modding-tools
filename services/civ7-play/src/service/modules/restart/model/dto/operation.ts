import { type Static, Type } from "typebox";
import { OutcomeFields, RequestId } from "../../../../model/dto/index.js";

const closed = { additionalProperties: false };
export const Input = Type.Object({ requestId: RequestId }, closed);
export const Outcome = Type.Object(
  {
    requestId: RequestId,
    dispatch: OutcomeFields.dispatch,
    reason: Type.String({ minLength: 1, maxLength: 128 }),
  },
  closed
);

export type Input = Static<typeof Input>;
export type Outcome = Static<typeof Outcome>;
