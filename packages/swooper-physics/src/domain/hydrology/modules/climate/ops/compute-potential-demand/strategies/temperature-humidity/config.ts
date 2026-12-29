import { defineStrategy, Type } from "@civ7/mapgen-core/authoring/contracts";

/** Calibration arrives as admitted physical input, not a second configurable demand authority. */
export default defineStrategy({
  id: "temperature-humidity",
  config: Type.Object({}, {
    additionalProperties: false,
    description: "Computes potential demand from supplied temperature, normalized surface wetness, and baseline calibration.",
  }),
});
