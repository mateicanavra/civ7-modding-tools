import { standard } from "@habitat-ai/sdk/service/schema";
import { oc } from "@orpc/contract";
import { Type } from "typebox";

const Realm = Type.Union([Type.Literal("shell"), Type.Literal("game")], {
  description: "App UI document in which this Controller runs.",
});
const Boot = Type.String({
  minLength: 1,
  maxLength: 128,
  description: "Identity assigned when this document installed its Controller.",
});
const Input = Type.Object({ realm: Realm, expectedBoot: Boot }, { additionalProperties: false });
const Output = Type.Object(
  {
    realm: Realm,
    boot: Boot,
    gameActive: Type.Optional(
      Type.Boolean({
        description: "The native game activity flag. Shell documents have no activity reading.",
      })
    ),
  },
  { additionalProperties: false }
);
const Replacement = Type.Object({ actualBoot: Boot }, { additionalProperties: false });
const Unavailable = Type.Object({ observedBoot: Boot }, { additionalProperties: false });

/** Read one specific document. The host cannot choose a native method. */
export const ping = oc
  .input(standard(Input))
  .output(standard(Output))
  .errors({
    WRONG_DOCUMENT: {},
    REPLACED: { data: standard(Replacement) },
    ACTIVITY_UNAVAILABLE: { data: standard(Unavailable) },
  });
