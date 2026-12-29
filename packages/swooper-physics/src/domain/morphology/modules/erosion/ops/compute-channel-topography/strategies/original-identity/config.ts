import { defineStrategy, Type } from "@civ7/mapgen-core/authoring/contracts";

/** Declares the identity strategy, which accepts no terrain adjustments. */
export default defineStrategy({
  id: "original-identity",
  config: Type.Object({}, { additionalProperties: false }),
});
