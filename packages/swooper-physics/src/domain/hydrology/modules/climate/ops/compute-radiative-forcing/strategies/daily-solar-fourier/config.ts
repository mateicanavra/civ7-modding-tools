import { defineStrategy, Type } from "@civ7/mapgen-core/authoring/contracts";

/** Circular-orbit daily solar geometry; quadrature resolution is numerical policy, not tuning. */
export default defineStrategy({
  id: "daily-solar-fourier",
  config: Type.Object({}, {
    additionalProperties: false,
    description: "Parameter-free circular-orbit daily solar harmonics using fixed numerical quadrature.",
  }),
});
