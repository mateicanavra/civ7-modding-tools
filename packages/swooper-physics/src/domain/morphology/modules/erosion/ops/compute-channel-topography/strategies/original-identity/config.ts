import { defineStrategy, Type } from "@swooper/mapgen-core/authoring/contracts";

/** Declares the identity strategy, which accepts no terrain adjustments. */
export default defineStrategy({
  id: "original-identity",
  config: Type.Object({}, { additionalProperties: false }),
});
