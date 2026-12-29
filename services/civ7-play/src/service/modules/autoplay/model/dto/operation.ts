import { NativeCall, AutoplayEvidence as Snapshot } from "@civ7/controller-wire";
import { type Static, Type } from "typebox";
import { OutcomeFields, PlayerId, RequestId } from "../../../../model/dto/index.js";

export const TurnLimit = Type.Integer({ minimum: 1, maximum: 50 });
const settings = {
  turns: Type.Optional(TurnLimit),
  observeAsPlayer: Type.Optional(PlayerId),
  returnAsPlayer: Type.Optional(PlayerId),
  pause: Type.Optional(Type.Boolean()),
};
export const StatusInput = Type.Object({ requestId: RequestId }, { additionalProperties: false });
export const SettingsInput = Type.Object(
  { requestId: RequestId, ...settings },
  { additionalProperties: false }
);
export const StopInput = Type.Object(
  {
    requestId: RequestId,
    returnAsPlayer: settings.returnAsPlayer,
    observeAsPlayer: settings.observeAsPlayer,
  },
  { additionalProperties: false }
);

export const CheckSettingsInput = Type.Object(
  {
    action: Type.Union([Type.Literal("start"), Type.Literal("configure"), Type.Literal("stop")]),
    // Check the whole candidate, including requestId, after checking the bound permissions.
    settings: Type.Unknown(),
  },
  { additionalProperties: false }
);
export const CheckSettingsOutcome = Type.Object(
  {
    status: Type.Union([
      Type.Literal("valid"),
      Type.Literal("invalid-settings"),
      Type.Literal("permission-denied"),
    ]),
  },
  { additionalProperties: false }
);

export { Snapshot };

export const Outcome = Type.Object(
  {
    ...OutcomeFields,
    before: Type.Optional(Snapshot),
    preActivation: Type.Optional(Snapshot),
    applied: Type.Optional(Type.Array(NativeCall)),
    attempted: Type.Optional(NativeCall),
    after: Type.Optional(Snapshot),
    configuration: Type.Union([
      Type.Literal("unchanged"),
      Type.Literal("changed"),
      Type.Literal("unknown"),
    ]),
  },
  { additionalProperties: false }
);

export type StatusInput = Static<typeof StatusInput>;
export type SettingsInput = Static<typeof SettingsInput>;
export type StopInput = Static<typeof StopInput>;
export type CheckSettingsInput = Static<typeof CheckSettingsInput>;
export type CheckSettingsOutcome = Static<typeof CheckSettingsOutcome>;
export type Outcome = Static<typeof Outcome>;
