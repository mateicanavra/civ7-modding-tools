import { defineStrategy, Type } from "@swooper/mapgen-core/authoring/contracts";

/** Provisional model rates, not Earth-unit conversions or fitted climate coefficients. */
export default defineStrategy({
  id: "source-limited",
  config: Type.Object(
    {
      marineSourceRate: Type.Number({
        default: 900,
        minimum: 0,
        maximum: 1800,
        description: "Provisional marine model-water supply per unit tile area per interval (E0).",
      }),
      backgroundExtractionRate: Type.Number({
        default: 1.2,
        minimum: 0,
        maximum: 2.4,
        description: "Provisional background fractional rainout rate per interval (k0).",
      }),
      ascentExtractionRate: Type.Number({
        default: 4,
        minimum: 0,
        maximum: 8,
        description: "Provisional maximum additional land-ascent rainout rate per interval (k1).",
      }),
      transportSpeed: Type.Number({
        default: 80,
        minimum: 0,
        maximum: 80,
        description:
          "Provisional reference projected edge lengths per interval at maximum encoded wind (V0), with fixed spacing h=84/width.",
      }),
      terrainGradientReference: Type.Number({
        default: 300,
        minimum: 150,
        maximum: 600,
        description:
          "Provisional model-relief units per reference projected edge length (G0), independent of source amplitude.",
      }),
      wetnessScale: Type.Number({
        default: 1,
        minimum: 0,
        maximum: 2.3, // Includes the wet preset applied to the authored maximum of 2.
        description: "Marine supply multiplier applied once, never to extraction or publication.",
      }),
    },
    {
      additionalProperties: false,
      description:
        "Source-limited provisional model rates over fixed H=1; numerical passes are derived privately, not an authored climate mode.",
    }
  ),
});
